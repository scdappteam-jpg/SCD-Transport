import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const require=createRequire(import.meta.url);
const eiScope=require('../src/server/ei-scope.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const cut=(s:string,a:string,b:string)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
const block=cut(api,'    if (req.method === "POST" && pathname === "/api/outbound/ei-approve")','    if (req.method === "POST" && pathname === "/api/outbound/aot-booking")');

function fixture(role:string){
    const db={jobs:[{houseNumber:'TEST-H1',customerId:'c1',status:'Picked',outboundPickedAt:'2026-12-17T01:00:00.000Z'} as Record<string,unknown>],files:[] as unknown[],logs:[] as Record<string,unknown>[]};
    const ctx:Record<string,unknown>={db,payload:{},req:{method:'POST'},res:{},pathname:'/api/outbound/ei-approve',eiScope,
        parseBody:async()=>ctx.payload,
        requireSessionRole:(_d:unknown,_r:unknown,roles:string[])=>roles.includes(role)?{id:'u_test',role}:null,
        findJob:(d:typeof db,h:string)=>d.jobs.find(j=>j.houseNumber===h),
        sendJson:(_r:unknown,code:number,body:unknown)=>({code,body}),
        saveBase64File:(d:typeof db,f:unknown)=>d.files.push(f),
        nowIso:()=>'2026-12-17T02:00:00.000Z',normalizeJob:(j:unknown)=>j,mutationDashboard:()=>({}),
        logActivity:(d:typeof db,e:Record<string,unknown>)=>d.logs.push(e),writeDb:()=>{}};
    vm.createContext(ctx);
    vm.runInContext(`async function run(){${block}}`,ctx);
    return{db,call:async(payload:Record<string,unknown>)=>{ctx.payload=payload;return vm.runInContext('run()',ctx);}};
}

test('WH3 can finish the EI step by attaching the paper EI signed',async()=>{
    for(const role of ['WH3_TeamLeader','WH_Staff']){
        const f=fixture(role);
        const r=await f.call({houseNumber:'TEST-H1',imageBase64:'dGVzdA==',mimeType:'image/jpeg'});
        assert.equal(r.code,200);
        const job=f.db.jobs[0];
        assert.equal(job.eiApproved,true);
        assert.equal(job.eiApprovalSource,'signed-paper');
        assert.equal(job.eiApprovedBy,'u_test');
        assert.equal(f.db.files.length,1);
        assert.equal((f.db.files[0] as {fileType:string}).fileType,'EISignProof');
        assert.equal(f.db.logs[0].note,'แนบเอกสารที่ EI เซ็นแล้ว');
    }
});

test('EI step still needs the signed paper, and other roles stay out',async()=>{
    const f=fixture('WH3_TeamLeader');
    assert.equal((await f.call({houseNumber:'TEST-H1'})).code,422);
    assert.equal(f.db.jobs[0].eiApproved,undefined);
    for(const role of ['Driver','Terminal','Tagging_Staff']){
        const g=fixture(role);
        assert.equal((await g.call({houseNumber:'TEST-H1',imageBase64:'dGVzdA=='})).code,403);
        assert.equal(g.db.jobs[0].eiApproved,undefined);
    }
    const e=fixture('EI_Customer');
    assert.equal((await e.call({houseNumber:'TEST-H1',imageBase64:'dGVzdA=='})).code,200);
    assert.equal(e.db.jobs[0].eiApprovalSource,'ei-account');
});

test('Phone and web show the EI button to WH3',()=>{
    const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
    assert.match(mobile,/ids: \[ "eiApproveBtn", "eiProofImage" \], roles: \[[^\]]*"WH3_TeamLeader", "WH_Staff" \]/);
});
