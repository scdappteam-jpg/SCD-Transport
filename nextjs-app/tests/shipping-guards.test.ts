import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const require=createRequire(import.meta.url);
const guards=require('../src/server/shipping-guards.cjs');
const receipts=require('../src/server/inbound-receipts.cjs');
const operations=require('../src/server/operations-control.cjs');
const source=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
type Job=Record<string,unknown> & {houseNumber:string;flightNo:string;status:string};
function fixture(): Job[] {
    return ['4840805485','4840805589','4840805590'].map((houseNumber,i)=>{
        const j:Job={houseNumber,onhandNumber:`F${i}`,mawbNumber:'205-86393230',terminalInspection:{master:'20586393230',opened:false},flightNo:'NH850/20',status:'XRayPassed',csConfirmed:true,packageCounts:{CTN:[216,10,9][i]},aotApprovedAt:'approved',goodsLoadedAt:'loaded',terminalArrivedAt:'arrived',weighEndedAt:'weighed',terminalWeight:'12',terminalDimension:'10 x 20 x 30',xrayStatus:'Passed',requiresRescan:false};
        receipts.receiveCounts(j,{counts:j.packageCounts,expectedRevision:0,requestId:`shipping-fixture-${i}`},'test');return j;
    });
}
function route(jobs=fixture(), role='Terminal') {
    const start=source.indexOf('    if (req.method === "POST" && pathname === "/api/outbound/load-bay")');
    const end=source.indexOf('    if (req.method === "POST" && pathname === "/api/billing/review-batch")',start);
    const db={jobs,attachments:[] as unknown[],alerts:[] as string[]},io={writes:0,files:0,logs:0};
    const ctx=vm.createContext({terminalInspection:require("../src/server/terminal-inspection.cjs"),bangkokDate:()=>'2026-12-31',outboundActionAccess:require("../src/server/outbound-action-access.cjs"),mutationDashboard:()=>({}),outboundTiming:require("../src/server/outbound-timing.cjs"),outboundDriverLeg:require("../src/server/outbound-driver-leg.cjs"),db,payload:{},pathname:'',req:{method:'POST'},res:{},shippingGuards:guards,parseBody:async()=>ctx.payload,requireSessionRole:(_db:unknown,_req:unknown,roles:string[])=>roles.includes(role)?{id:'test',role}:null,findJob:(d:typeof db,h:string)=>d.jobs.find(j=>j.houseNumber===h),sendJson:(_r:unknown,code:number,body:unknown)=>({code,body}),normalizeTerminal:()=> 'TG',TERMINAL_PROFILES:{TG:{}},normalizeJob:(j:Job)=>j,buildDashboard:()=>({}),nowIso:()=>new Date().toISOString(),writeDb:()=>io.writes++,logActivity:()=>io.logs++,saveBase64File:()=>{io.files++;db.attachments.push({});},createAlert:async()=>db.alerts.push('test')});
    vm.runInContext(`async function run(){${source.slice(start,end)}}`,ctx);
    return{db,io,call:async(name:string,p:Record<string,unknown>)=>{ctx.pathname=`/api/outbound/${name}`;ctx.payload={houseNumber:jobs[0].houseNumber,...p};return vm.runInContext('run()',ctx);}};
}
test('load requires CS and every receipt unit; arrival requires previous load',()=>{
    const j=fixture()[0];j.csConfirmed=false;assert.throws(()=>guards.load(j,{}),/CS/);
    j.csConfirmed=true;j.inboundReceipt={counts:{CTN:215},revision:2};assert.throws(()=>guards.load(j,{}),/ยอดรับ/);
    const complete=fixture()[0];delete complete.goodsLoadedAt;assert.throws(()=>guards.load(complete,{arrived:true}),/โหลดออก/);
});
test('XRay requires terminal arrival and complete measurements and rejects contradictory result flags',()=>{
    const j=fixture()[0];delete j.terminalArrivedAt;assert.throws(()=>guards.xray(j,{passed:true}),/Terminal/);
    j.terminalArrivedAt='arrived';j.terminalDimension=' ';assert.throws(()=>guards.xray(j,{passed:true}),/Dimension/);
    j.terminalDimension='1 x 2 x 3';assert.throws(()=>guards.xray(j,{passed:true,requiresRescan:true}),/พร้อมกัน/);
    assert.throws(()=>guards.xray(j,{passed:true,hold:true}),/พร้อมกัน/);
    assert.doesNotThrow(()=>guards.xray(j,{passed:true,requiresRescan:false}));
});
test('any active rescan or Hold in current Flight blocks all closing before evidence',()=>{
    for(const flags of [{requiresRescan:true},{status:'XRayHold'},{status:'ReXRayRequired'},{xrayStatus:'Hold'}]){
        const jobs=fixture();Object.assign(jobs[2],flags);const before=structuredClone(jobs);
        assert.throws(()=>guards.loading({jobs},jobs[0],{imageBase64:png,mimeType:'image/png'}),/X-Ray/);assert.deepEqual(jobs,before);
    }
});
test('closing requires a nonempty valid upload and validates every file',()=>{
    const jobs=fixture();for(const payload of [{},{imageBase64:' '},{imageBase64:'abcd',mimeType:'image/png'},{imageBase64:png,mimeType:'image/png',loadingImage2Base64:'bad',loadingImage2MimeType:'image/png'}]) assert.throws(()=>guards.loading({jobs},jobs[0],payload));
    assert.equal(guards.loading({jobs},jobs[0],{palletPhotos:[{base64:png,mimeType:'image/png'}]}).length,3);
});
test('four failed scenarios reject in actual routes without files logs writes or House mutation',async()=>{
    for(const name of ['cs','receipt','pending-xray','rescan','missing-file','second-file']){
        const f=route(),j=f.db.jobs[0];let endpoint='loading-detail',payload:Record<string,unknown>={imageBase64:png,mimeType:'image/png'};
        if(name==='cs'){j.csConfirmed=false;endpoint='load-bay';}
        if(name==='receipt'){delete j.inboundReceipt;endpoint='load-bay';}
        if(name==='pending-xray'){j.status='Pending';delete j.terminalArrivedAt;endpoint='xray';payload={passed:true};}
        if(name==='rescan')f.db.jobs[2].requiresRescan=true;
        if(name==='missing-file')payload={};
        if(name==='second-file')payload.loadingImage2Base64='bad';
        const before=structuredClone(f.db),result=await f.call(endpoint,payload);
        assert.ok([409,422].includes(result.code),name);assert.deepEqual(f.db,before,name);assert.deepEqual(f.io,{writes:0,files:0,logs:0},name);
    }
});
test('valid close changes only current Flight; references quantities and other Flights stay intact',async()=>{
    const f=route();f.db.jobs[0].flightNo='NH850/21';const before=structuredClone(f.db.jobs);
    const result=await f.call('loading-detail',{imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'});
    assert.equal(result.code,200);assert.equal(f.db.jobs[0].status,'ReadyForBilling');assert.equal(f.io.files,1);assert.equal(f.io.writes,1);
    assert.deepEqual(f.db.jobs.slice(1),before.slice(1));for(const key of ['houseNumber','onhandNumber','mawbNumber','packageCounts','inboundReceipt','csConfirmed','flightNo'])assert.deepEqual(f.db.jobs[0][key],before[0][key]);
});
test('valid same-Flight close still closes all three, while repeated load preserves later status',async()=>{
    const f=route();let r=await f.call('load-bay',{arrived:false});assert.equal(r.body.idempotent,true);assert.equal(f.db.jobs[0].status,'XRayPassed');
    r=await f.call('loading-detail',{imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'});assert.equal(r.code,200);assert.ok(f.db.jobs.every(j=>j.status==='ReadyForBilling'));
});

test('Terminal cannot close before the inspection question is answered for the Master',async()=>{
    const f=route();f.db.jobs.forEach(j=>delete j.terminalInspection);const before=structuredClone(f.db),close={imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'};
    let r=await f.call('loading-detail',close);assert.equal(r.code,409);assert.match(r.body.error,/เปิดตรวจ/);assert.deepEqual(f.db,before);assert.deepEqual(f.io,{writes:0,files:0,logs:0});
    r=await f.call('terminal-inspection',{opened:true,scope:'all',pallets:10,pricePerPallet:500});assert.equal(r.code,200);assert.equal(r.body.inspection.amount,5000);
    r=await f.call('loading-detail',close);assert.equal(r.code,200);assert.ok(f.db.jobs.every(j=>j.status==='ReadyForBilling'));
    assert.equal((f.db as unknown as {serviceRecords:unknown[]}).serviceRecords.length,1);
});
test('repeated Terminal close preserves original close time and creates no extra evidence or audit events',async()=>{
    const f=route();const p={imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'};await f.call('loading-detail',p);
    const before=JSON.stringify(f.db),io={...f.io};const r=await f.call('loading-detail',p);
    assert.equal(r.code,200);assert.equal(r.body.idempotent,true);assert.equal(JSON.stringify(f.db),before);assert.deepEqual(f.io,io);
});

test('any invoiced House blocks Master close before files writes alerts or mutations',async()=>{
    for(const status of ['InvoiceDrafted','InvoiceSent','Billed']){
        const f=route();Object.assign(f.db.jobs[2],{status,invoiceId:'INV-SIT'});const before=structuredClone(f.db);
        const r=await f.call('loading-detail',{imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'});
        assert.equal(r.code,409);assert.deepEqual(f.db,before);assert.deepEqual(f.io,{writes:0,files:0,logs:0});
    }
});

test('canonical TGINT remains TG Inter and all aliases retain the additional checklist',()=>{
    const ctx=vm.createContext({terminalInspection:require("../src/server/terminal-inspection.cjs"),bangkokDate:()=>'2026-12-31',});vm.runInContext(source.match(/^function normalizeTerminal\([\s\S]*?^}/m)![0],ctx);
    for(const value of ['TGINT','TG Inter','TG International'])assert.equal(ctx.normalizeTerminal(value),'TGINT');
    assert.equal(ctx.normalizeTerminal('TG'),'TG');assert.equal(ctx.normalizeTerminal('BFS'),'BFS');
});

test('retrying an active weighing preserves start timer without a second audit event',async()=>{
    const start=source.indexOf('    if (req.method === "POST" && pathname === "/api/outbound/weigh-start")');
    const end=source.indexOf('    if (req.method === "POST" && pathname === "/api/outbound/weight-dimension")',start);
    const job={houseNumber:'SIT-WEIGH',weighStartedAt:'2026-11-23T01:00:00Z'};let effects=0;
    const ctx=vm.createContext({terminalInspection:require("../src/server/terminal-inspection.cjs"),bangkokDate:()=>'2026-12-31',req:{method:'POST'},res:{},pathname:'/api/outbound/weigh-start',parseBody:async()=>({houseNumber:job.houseNumber}),readDb:()=>({}),requireSessionRole:()=>({id:'SIT'}),findJob:()=>job,workflowIntegrity:{terminal(){}},sendJson:(_r:unknown,code:number,body:unknown)=>({code,body}),nowIso:()=>{effects++;return 'changed';},writeDb:()=>{effects++;}});
    const result=await vm.runInContext('(async()=>{'+source.slice(start,end)+'})()',ctx);
    assert.equal(result.code,200);assert.equal(result.body.idempotent,true);assert.equal(job.weighStartedAt,'2026-11-23T01:00:00Z');assert.equal(effects,0);
});

test('Master weighing flows into legacy XRay without copying the total into House weights',async()=>{
    const f=route();for(const j of f.db.jobs){delete j.terminalWeight;delete j.terminalDimension;delete j.weighEndedAt;j.status='TerminalArrived';}
    for(const phase of ['start','complete'])operations.apply(operations.prepare(f.db,{action:'terminal',master:'205-86393230',flightNo:'NH850/20',stage:'weigh',phase,...(phase==='complete'?{weight:500,dimension:'Master total only',proof:{base64:png,mimeType:'image/png'}}:{})},{id:'test-terminal',role:'Terminal'}));
    const r=await f.call('xray',{passed:true,requiresRescan:false});assert.equal(r.code,200);assert.equal(f.db.jobs[0].status,'XRayPassed');
    for(const j of f.db.jobs){assert.equal(j.terminalMasterWeight,500);assert.equal(j.terminalWeight,undefined);assert.equal(j.terminalDimension,undefined);}
});

test('measurement pairs cannot mix scopes or accept blank zero negative or nonfinite weight',()=>{
    for(const weight of ['',0,-1,'NaN',Infinity]){const j=fixture()[0];delete j.terminalWeight;delete j.terminalDimension;j.terminalMasterWeight=weight;j.terminalMasterDimension='Master';assert.throws(()=>guards.xray(j,{passed:true}),/Dimension/);}
    const j=fixture()[0];delete j.terminalDimension;j.terminalMasterDimension='Master';assert.throws(()=>guards.xray(j,{passed:true}),/Dimension/);delete j.weighEndedAt;j.terminalMasterWeight=500;assert.throws(()=>guards.xray(j,{passed:true}),/Dimension/);
});

test('legacy close excludes a different Master on the same Flight including unready foreign jobs',async()=>{
    const f=route(),foreign={...structuredClone(f.db.jobs[0]),houseNumber:'OTHER-HOUSE',mawbNumber:'999-99999999',status:'Pending',csConfirmed:false};f.db.jobs.push(foreign);const before=structuredClone(foreign);
    const r=await f.call('loading-detail',{imageBase64:png,mimeType:'image/png',trayNumber:'SIT-ULD-1'});assert.equal(r.code,200);assert.deepEqual(foreign,before);assert.ok(f.db.jobs.slice(0,3).every(j=>j.status==='ReadyForBilling'));
});

test('missing Master and stale Master Flight or House scope reject before any file or write',async()=>{
    for(const scenario of ['missing-master','master','flight','houses']){const f=route();const p:Record<string,unknown>={imageBase64:png,mimeType:'image/png'};if(scenario==='missing-master')delete f.db.jobs[0].mawbNumber;if(scenario==='master')p.master='999-99999999';if(scenario==='flight')p.flightNo='CHANGED';if(scenario==='houses')p.expectedHouses=[f.db.jobs[0].houseNumber];const before=structuredClone(f.db);const r=await f.call('loading-detail',p);assert.equal(r.code,409);assert.deepEqual(f.db,before);assert.deepEqual(f.io,{writes:0,files:0,logs:0});}
});

test('Master scope normalizes separators and supports masterNumber fallback without changing stored references',()=>{
    const jobs=fixture();jobs[1].mawbNumber='20586393230';delete jobs[2].mawbNumber;jobs[2].masterNumber='205-86393230';const before=structuredClone(jobs);assert.equal(guards.loading({jobs},jobs[0],{imageBase64:png,mimeType:'image/png',expectedHouses:jobs.map(j=>j.houseNumber)}).length,3);assert.deepEqual(jobs,before);
});


test('actual load handler lets WH Staff complete loading but refuses Terminal milestones before any writes',async()=>{
    const f=route(fixture(),'WH_Staff'),j=f.db.jobs[0];
    delete j.goodsLoadedAt;delete j.terminalArrivedAt;delete j.cargoTransferIssuedAt;j.status='AOTQueueApproved';
    let r=await f.call('load-bay',{phase:'wh3-load-start'});assert.equal(r.code,409,'no loading without a Warehouse driver');assert.ok(!j.wh3LoadingStartedAt);
    j.outboundDriverId='d1';
    r=await f.call('load-bay',{phase:'wh3-load-start'});assert.equal(r.code,200);
    r=await f.call('load-bay',{arrived:false,imageBase64:png,mimeType:'image/png'});
    assert.equal(r.code,409,'leaving WH3 needs the Cargo Transfer, like Operations Control');assert.ok(!j.goodsLoadedAt);
    j.cargoTransferIssuedAt='2026-12-10T08:00:00.000Z';
    r=await f.call('load-bay',{arrived:false,imageBase64:png,mimeType:'image/png'});
    assert.equal(r.code,200);assert.equal(j.status,'GoodsLoaded');assert.ok(j.goodsLoadedAt);
    for(const p of [{phase:'queue'},{arrived:true}]){
        const before=structuredClone(f.db),io={...f.io};
        r=await f.call('load-bay',p);assert.equal(r.code,403);assert.equal(JSON.stringify(f.db),JSON.stringify(before));assert.deepEqual(f.io,io);
    }
});
