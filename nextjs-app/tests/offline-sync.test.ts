import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const OfflineSync=require('../public/legacy/offline-sync.js');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
type Item={id:string,path:string,payload:Record<string,unknown>,userId:string};
type Result={ok:boolean,status:number,error?:string};
function memory(){const m=new Map<string,string>();return{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);},removeItem:(k:string)=>{m.delete(k);},m};}
function make(responses:(item:Item)=>Result|Promise<Result>,user='u1',storage=memory()){
    const sent:Item[]=[];let me=user;
    const q=OfflineSync.create({storageKey:'q',storage,currentUserId:()=>me,send:async(item:Item)=>{sent.push(item);return responses(item);}});
    return {q,sent,storage,setUser:(u:string)=>{me=u;}};
}

test('queued saves survive a reload and are resent in order, then removed',async()=>{
    const t=make(()=>({ok:true,status:200}));
    t.q.enqueue('/api/a',{n:1});t.q.enqueue('/api/b',{n:2});
    const reloaded=OfflineSync.create({storageKey:'q',storage:t.storage,currentUserId:()=>'u1',send:async(item:Item)=>{t.sent.push(item);return{ok:true,status:200};}});
    assert.equal(reloaded.pending().length,2);
    const r=await reloaded.sync();
    assert.deepEqual(t.sent.map(i=>i.path),['/api/a','/api/b']);
    assert.equal(r.sent,2);assert.equal(reloaded.pending().length,0);
});

test('network errors, 5xx and expired login keep the work for later; nothing is lost',async()=>{
    for(const outcome of ['throw',503,401]){
        const t=make(()=>{if(outcome==='throw')throw new TypeError('Failed to fetch');return{ok:false,status:outcome as number};});
        t.q.enqueue('/api/a',{});t.q.enqueue('/api/b',{});
        const r=await t.q.sync();
        assert.equal(t.q.pending().length,2,String(outcome));
        assert.equal(t.sent.length,1,'stops at the first failure to keep order');
        assert.equal(r.sent,0);
    }
});

test('a business refusal moves the item to "ส่งไม่ผ่าน" with the server message; retry and discard work',async()=>{
    let refuse=true;
    const t=make(item=>item.path==='/api/bad'&&refuse?{ok:false,status:409,error:'ต้องเริ่มรอบก่อน'}:{ok:true,status:200});
    t.q.enqueue('/api/bad',{});t.q.enqueue('/api/good',{});
    const r=await t.q.sync();
    assert.equal(r.refused,1);assert.equal(r.sent,1,'later items still go through');
    assert.equal(t.q.failed()[0].error,'ต้องเริ่มรอบก่อน');
    refuse=false;
    await t.q.retry(t.q.failed()[0].id);
    assert.equal(t.q.failed().length,0);assert.equal(t.q.pending().length,0);
    t.q.enqueue('/api/bad',{});refuse=true;await t.q.sync();
    t.q.discard(t.q.failed()[0].id);
    assert.equal(t.q.failed().length,0);
});

test('work saved by one account is never sent while another account is signed in',async()=>{
    const t=make(()=>({ok:true,status:200}),'driver-a');
    t.q.enqueue('/api/a',{});
    t.setUser('driver-b');
    await t.q.sync();
    assert.equal(t.sent.length,0);assert.equal(t.q.pending().length,1);
    t.setUser('');await t.q.sync();assert.equal(t.sent.length,0,'not signed in: wait');
    t.setUser('driver-a');await t.q.sync();
    assert.equal(t.sent.length,1);assert.equal(t.q.pending().length,0);
});

test('old shared queue entries are adopted once with their owner',()=>{
    const storage=memory();
    storage.setItem('offlineQueue',JSON.stringify([{path:'/api/pickup/checkin',payload:{userId:'d1',houseNumber:'H'},createdAt:'2026-11-29T00:00:00Z'}]));
    const q=OfflineSync.create({storageKey:'q',storage,currentUserId:()=>'d1',send:async()=>({ok:true,status:200})});
    assert.equal(q.adopt('offlineQueue',(e:{path:string,payload:{userId:string}})=>({path:e.path,payload:e.payload,userId:e.payload.userId})),1);
    assert.equal(storage.getItem('offlineQueue'),null);
    assert.equal(q.pending()[0].userId,'d1');
});

test('apps use separate queues, send with the session, and never queue reads',()=>{
    assert.match(mobile,/storageKey: "scdMobileOfflineQueue"/);
    assert.match(app,/storageKey: "scdWebOfflineQueue"/);
    assert.match(mobile,/\.\.\.mobileSessionHeaders\(\) \},\n\s*body: JSON\.stringify\(item\.payload\)/);
    assert.match(app,/if \(token\) headers\.Authorization = `Bearer \$\{token\}`;/);
    assert.match(mobile,/if \(method === "GET" \|\| !mobileOfflineQueue\) throw/);
    assert.match(app,/if \(\(method \|\| "POST"\) === "GET"\) throw/);
    assert.doesNotMatch(mobile+app,/state\.offlineQueue/);
});
