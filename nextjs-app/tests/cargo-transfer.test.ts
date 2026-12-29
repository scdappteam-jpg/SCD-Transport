import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const require=createRequire(import.meta.url);
const cargoTransfer=require('../src/server/cargo-transfer.cjs');
const receipts=require('../src/server/inbound-receipts.cjs');
const ctf=require('../public/legacy/ctf-core/index.js');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const cut=(s:string,a:string,b:string)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
const png={base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',mimeType:'image/png'};
type Job=Record<string,unknown>&{houseNumber:string;status:string;flightNo:string};
function jobs():Job[]{return ['4840805485','4840805589','4840805590'].map((houseNumber,i)=>{
    const job:Job={houseNumber,onhandNumber:`F${842089695+i}`,mawbNumber:'205-86393230',flightNo:'NH850/20',status:'Stored',csConfirmed:true,packageCounts:{CTN:[216,10,9][i]},pieceCount:[216,10,9][i],productType:'General'};
    receipts.receiveCounts(job,{counts:job.packageCounts,expectedRevision:0,requestId:`transfer-fixture-${i}`},'test');return job;
});}
function request(){return{action:'issue',houses:jobs().map(j=>j.houseNumber),transferDate:'2026-10-19',transferTime:'14:00',transferFrom:'WH3',transferTo:'TG',driverName:'test-driver',vehiclePlate:'test-plate',vehicleType:'6W',releaseBy:'test-admin',permitFiles:[png]};}
function fixture(){
    const db={jobs:jobs(),attachments:[] as unknown[],logs:[] as unknown[]},io={writes:0,files:0};
    const ctx=vm.createContext({outboundDriverLeg:require('../src/server/outbound-driver-leg.cjs'),db,payload:{},req:{method:'POST'},res:{},pathname:'/api/outbound/transfer-form',cargoTransfer,parseBody:async()=>ctx.payload,requireSessionRole:()=>({id:'test'}),findJob:(d:typeof db,h:string)=>d.jobs.find(j=>j.houseNumber===h),sendJson:(_r:unknown,code:number,body:unknown)=>({code,body}),nowIso:()=> '2026-10-19T07:00:00.000Z',normalizeJob:(j:Job)=>j,buildDashboard:()=>({}),mutationDashboard:()=>({}),saveBase64File:(_d:unknown,p:unknown)=>{io.files++;db.attachments.push(p);},saveBase64Files:(_d:unknown,p:{files?:unknown[]})=>{for(const file of p.files||[]){io.files++;db.attachments.push(file);}},logActivity:(_d:unknown,p:unknown)=>db.logs.push(p),writeDb:()=>io.writes++});
    vm.runInContext(`async function run(){${cut(api,'    if (req.method === "POST" && pathname === "/api/outbound/transfer-form")','    if (req.method === "POST" && pathname === "/api/outbound/picking")')}}`,ctx);
    return{db,io,call:async(payload:Record<string,unknown>)=>{ctx.payload=payload;return vm.runInContext('run()',ctx);}};
}
async function rejectsWithoutMutation(f:ReturnType<typeof fixture>,p:Record<string,unknown>,code:number){const before=structuredClone(f.db),io={...f.io};const r=await f.call(p);assert.equal(r.code,code);assert.deepEqual(structuredClone(f.db),before);assert.deepEqual(f.io,io);return r;}

test('Cargo Transfer rejects CS pending and 2/3 actual receipt before any file or job mutation',async()=>{
    for(const kind of ['cs','missing','partial','unconfirmed','over']){
        const f=fixture(),j=f.db.jobs[2];
        if(kind==='cs')j.csConfirmed=false;
        if(kind==='missing')delete j.inboundReceipt;
        if(kind==='partial')j.inboundReceipt={counts:{CTN:8},revision:2,confirmedAt:'test',confirmedBy:'test'};
        if(kind==='unconfirmed')j.inboundReceipt={counts:{CTN:9}};
        if(kind==='over')j.inboundReceipt={counts:{CTN:10},revision:2,confirmedAt:'test',confirmedBy:'test'};
        await rejectsWithoutMutation(f,request(),409);
    }
});
test('Cargo Transfer validates all selected Houses and rejects unknown without partial issue',async()=>{
    const f=fixture();await rejectsWithoutMutation(f,{...request(),houses:[f.db.jobs[0].houseNumber,'UNKNOWN']},404);
    for(const houses of [[],[''],[null],'4840805485'])await rejectsWithoutMutation(f,{...request(),houses},422);
});
test('Cargo Transfer requires real permit contents and validates every attachment before writes',async()=>{
    for(const permitFiles of [[],[{}],[png,{}],[{base64:'abcd',mimeType:'image/png'}],[{...png,mimeType:'application/pdf'}],[{base64:'!@#$',mimeType:'image/png'}]]) await rejectsWithoutMutation(fixture(),{...request(),permitFiles},422);
});
test('Cargo Transfer Lithium documents required for flag or product and validated before writes',async()=>{
    for(const key of ['requiresLithiumDocs','productType']){
        const f=fixture();f.db.jobs[2][key]=key==='productType'?'Lithium battery':true;
        await rejectsWithoutMutation(f,request(),422);await rejectsWithoutMutation(f,{...request(),lithiumFiles:[{}]},422);
        const r=await f.call({...request(),lithiumFiles:[png]});assert.equal(r.code,200);
    }
});
test('Cargo Transfer rejects return before issue and return with missing or invalid evidence',async()=>{
    let f=fixture();await rejectsWithoutMutation(f,{action:'return',houses:request().houses,imageBase64:png.base64,mimeType:png.mimeType},409);
    f=fixture();await f.call(request());
    for(const payload of [{},{imageBase64:' '},{imageBase64:'abcd',mimeType:'image/png'}])await rejectsWithoutMutation(f,{action:'return',houses:request().houses,...payload},422);
});
test('Cargo Transfer rejects unsupported or missing action without mutation',async()=>{
    for(const action of ['TYPO','',undefined])await rejectsWithoutMutation(fixture(),{...request(),action},422);
});
test('Cargo Transfer requires dispatch metadata and valid calendar date time and Terminal',async()=>{
    const p=request();for(const key of ['transferDate','transferTime','transferFrom','transferTo','driverName','vehiclePlate','vehicleType','releaseBy'])await rejectsWithoutMutation(fixture(),{...p,[key]:' '},422);
    for(const data of [{transferDate:'2026-02-30'},{transferTime:'24:10'},{transferTo:'ATL'},{transferTo:'อื่นๆ'},{transferTo:'อื่นๆ:  '}])await rejectsWithoutMutation(fixture(),{...p,...data},422);
});
test('Cargo Transfer 3/3 issue and return preserve references latest Flight receipts CS and status',async()=>{
    const f=fixture();f.db.jobs[0].flightNo='NH851/21';const before=structuredClone(f.db.jobs);
    const r=await f.call(request());assert.equal(r.code,200);assert.equal(f.io.writes,1);assert.equal(f.io.files,3);assert.equal(f.db.logs.length,3);
    for(const [i,j] of f.db.jobs.entries()){
        assert.ok(j.cargoTransferIssuedAt);assert.equal(j.aotDriverName,'test-driver');assert.equal(j.aotVehiclePlate,'test-plate');assert.equal(j.cargoTransferPermitAttached,true);assert.deepEqual(Array.from(j.cargoTransferGroup as string[]),request().houses);
        for(const key of ['houseNumber','mawbNumber','onhandNumber','flightNo','packageCounts','csConfirmed','inboundReceipt','status'])assert.deepEqual(j[key],before[i][key]);
    }
    const returned=await f.call({action:'return',houses:request().houses,imageBase64:png.base64,mimeType:png.mimeType});assert.equal(returned.code,200);assert.equal(f.io.files,6);assert.ok(f.db.jobs.every(j=>j.cargoTransferReturnedAt));
});
test('Cargo Transfer may issue only selected ready Houses without moving outstanding House',async()=>{
    const f=fixture();delete f.db.jobs[2].inboundReceipt;const outstanding=structuredClone(f.db.jobs[2]);
    const r=await f.call({...request(),houses:request().houses.slice(0,2)});assert.equal(r.code,200);assert.deepEqual(f.db.jobs[2],outstanding);assert.equal(f.io.files,2);
});
test('Cargo Transfer preview includes House Onhand Master separate latest Flight planned units and escapes text',()=>{
    const rows=jobs();rows[0].flightNo='NH851/21';rows[0].customerName='<script>alert(1)</script>';rows[1].packageCounts={CTN:10,PLT:2};rows[1].inboundReceipt={counts:{CTN:10,PLT:2},confirmedAt:'2026-10-19T07:00:00Z'};
    const fields:Record<string,{value:string}>={'#transferHouseList':{value:rows.map(j=>j.houseNumber).join('\n')},'#terminalHouse':{value:rows[0].houseNumber}};
    const ctx=vm.createContext({CargoTransferDocument:ctf,buildCtfPreviewHtml:ctf.render,state:{dashboard:{jobs:rows}},$: (id:string)=>fields[id],InboundReceipts:receipts});
    vm.runInContext(cut(front,'function normalizeHouseBarcode(','function money(')+cut(front,'function jobPackingLabel(','let receiptJobs =')+cut(front,'function safeHtml(','function alertActionItems(')+cut(front,'function transferHouseNumbers(','function renderTransferPreview('),ctx);
    const html=vm.runInContext('transferSheetHtml()',ctx);
    assert.ok(html.includes('<th>MAWB / FLIGHT</th>'));assert.ok(html.includes('205-86393230'));assert.ok(html.includes('NH851/21'));assert.ok(html.includes('10 CTN / 2 PLT'));assert.ok(!html.includes('<script>'));assert.ok(rows.every(j=>html.includes(j.houseNumber)&&html.includes(j.onhandNumber as string)));
    fields['#transferHouseList'].value+='\nUNKNOWN';assert.ok(vm.runInContext('transferSheetHtml()',ctx).includes('ไม่พบ House'));
    assert.throws(()=>vm.runInContext('validateTransferSelection("issue")',ctx),/ไม่พบ House/);
    fields['#transferHouseList'].value=rows[0].houseNumber;rows[0].csConfirmed=false;assert.throws(()=>vm.runInContext('validateTransferSelection("issue")',ctx),/CS/);
    assert.throws(()=>vm.runInContext('validateTransferSelection("return")',ctx),/ยังไม่ออก/);
});

test('Issued CTF snapshot preserves date time IC quantities and vehicle after later edits',async()=>{
 const f=fixture();f.db.jobs[0].icNumber='BKK1208517';await f.call(request());
 const j=f.db.jobs[0],saved=structuredClone(j.cargoTransferDocument);
 j.aotVehiclePlate='CHANGED';j.customerName='CHANGED';j.icNumber='CHANGED';j.inboundReceipt={counts:{CTN:999},confirmedAt:'later'};
 const html=ctf.render({rows:f.db.jobs.map(j=>({houseNumber:j.houseNumber,customerName:'STALE IMPORT'})),jobs:f.db.jobs,driver:'WRONG',date:'2099-01-01'});
 assert.ok(html.includes('19/10/2026'));assert.ok(html.includes('14:00'));assert.ok(html.includes('BKK1208517'));assert.ok(html.includes('216 CTN'));assert.ok(html.includes('test-plate'));assert.ok(!html.includes('CHANGED'));assert.ok(!html.includes('STALE IMPORT'));assert.deepEqual(j.cargoTransferDocument,saved);
 await rejectsWithoutMutation(f,request(),409);
});
test('CTF draft escapes untrusted data and never generates time pass marks or signatures',()=>{
 const j={houseNumber:'SIT-01',customerName:'<img src=x onerror=alert(1)>',packageCounts:{CTN:4,PLT:2},icNumber:'BKK-1',qaVerified:false};
 const html=ctf.render({rows:[{houseNumber:'SIT-01'}],jobs:[j]});
 assert.ok(html.includes('DRAFT'));assert.ok(html.includes('4 CTN / 2 PLT'));assert.ok(!html.includes('<img'));assert.ok(!html.includes('<td>✓</td>'));assert.ok(!html.includes('Invalid Date'));
 const unknown=ctf.render({rows:[{houseNumber:'UNKNOWN'}],jobs:[]});assert.ok(unknown.includes('ไม่พบ House'));
});
test('CTF separates documents and paginates without silently combining different trucks',()=>{
 const rows=Array.from({length:20},(_,i)=>({houseNumber:`H${i}`,cargoTransferIssuedAt:'2026-11-22T08:00:00Z',cargoTransferGroup:Array.from({length:20},(_,i)=>`H${i}`),aotVehiclePlate:'A'}));
 const html=ctf.render({rows,jobs:rows});assert.equal((html.match(/<article /g)||[]).length,2);assert.ok(html.includes('1/2'));assert.ok(html.includes('2/2'));
 const mixed=[rows[0],{...rows[1],cargoTransferIssuedAt:'2026-11-22T09:00:00Z',aotVehiclePlate:'B'}];assert.equal(ctf.models({rows:mixed,jobs:mixed}).length,2);
 assert.ok(ctf.render({rows:[rows[0]],jobs:rows}).includes('รายการที่เลือกไม่ครบใบเดิม'));
});
test('CTF footer uses recorded events, Bangkok time and does not infer TMO receipt',()=>{
 const j={houseNumber:'H1',cargoTransferIssuedAt:'2026-11-22T08:00:00Z',cargoTransferDate:'2026-11-22',unloadingStartedAt:'2026-11-22T08:15:00Z',unloadingCompletedAt:'2026-11-22T08:30:00Z',terminalArrivedAt:'2026-11-22T08:00:00Z',xrayStatus:'Passed',qaVerified:true,cargoTransferPermitAttached:true};
 const model=ctf.models({rows:[j],jobs:[j]})[0];assert.equal(model.tmoReceivedAt,'');assert.equal(model.unloadStart,j.unloadingStartedAt);assert.equal(ctf.localDate(model.unloadEnd),'22/11/2026, 15:30');
 const html=ctf.render({rows:[j],jobs:[j]});assert.equal((html.match(/<td>✓<\/td>/g)||[]).length,3);assert.ok(html.includes('ยังไม่บันทึก'));
});
test('CTF record saves all Houses with audit and rejects stale cross-document and invalid details atomically',async()=>{
 const f=fixture();await f.call(request());
 const p={action:'record',houses:request().houses,expectedUpdatedAt:'',details:{unloadBy:'SIT unload',tmoReceivedBy:'SIT receiver',unloadStartedAt:'2026-10-19T14:00:00+07:00',unloadFinishedAt:'2026-10-19T14:15:00+07:00',damage:'no',supervisorContact:'SIT only'}};
 const r=await f.call(p);assert.equal(r.code,200);assert.ok(f.db.jobs.every(j=>(j.cargoTransferDetails as Record<string,unknown>).unloadBy==='SIT unload'));assert.ok(f.db.jobs.every(j=>j.status==='Stored'));
 await rejectsWithoutMutation(f,p,409);
 await rejectsWithoutMutation(f,{...p,houses:p.houses.slice(0,1)},409);
 for(const details of [{damage:'maybe'},{unloadBy:null},{unloadStartedAt:'today'},{damage:'yes'},{unloadStartedAt:'2026-10-19T15:00:00+07:00',unloadFinishedAt:'2026-10-19T14:00:00+07:00'}])await rejectsWithoutMutation(f,{...p,expectedUpdatedAt:'2026-10-19T07:00:00.000Z',details},422);
 const before=structuredClone(f.db.jobs[0].cargoTransferDocument);await f.call({...p,expectedUpdatedAt:'2026-10-19T07:00:00.000Z',details:{damage:'yes',issueCause:'SIT damaged corner'}});assert.deepEqual(f.db.jobs[0].cargoTransferDocument,before);assert.equal((f.db.jobs[0].cargoTransferDetailsHistory as unknown[]).length,2);
});

test('CTF footer rejects impossible calendar dates and completion before an existing actual unload',async()=>{
 const f=fixture();await f.call(request());
 for(const value of ['2026-02-30T14:00:00+07:00','2026-10-19T24:00:00+07:00'])await rejectsWithoutMutation(f,{action:'record',houses:request().houses,expectedUpdatedAt:'',details:{unloadStartedAt:value}},422);
 f.db.jobs.forEach(j=>{j.unloadingStartedAt='2026-10-19T08:00:00Z';});
 await rejectsWithoutMutation(f,{action:'record',houses:request().houses,expectedUpdatedAt:'',details:{unloadFinishedAt:'2026-10-19T14:00:00+07:00'}},422);
});

test('Cargo Transfer takes driver, plate and vehicle type from the AOT booking when left blank', () => {
    const db = { jobs: jobs(), attachments: [] as unknown[] };
    Object.assign(db.jobs[0], { aotDriverName: 'aot-driver', aotVehiclePlate: 'aot-plate', vehiclePlate: 'job-plate', vehicleType: '4W' });
    const payload = { ...request(), driverName: '', vehiclePlate: '', vehicleType: '' };
    cargoTransfer.prepare(db, payload, (d: typeof db, h: string) => d.jobs.find(j => j.houseNumber === h));
    assert.equal(payload.driverName, 'aot-driver');
    assert.equal(payload.vehiclePlate, 'aot-plate');
    assert.equal(payload.vehicleType, '4W');
    const typed = { ...request(), driverName: 'typed-driver' };
    cargoTransfer.prepare({ jobs: jobs(), attachments: [] }, typed, (d: { jobs: Job[] }, h: string) => d.jobs.find(j => j.houseNumber === h));
    assert.equal(typed.driverName, 'typed-driver', 'a typed value wins');
});

test('Lithium document is not asked again on the Cargo Transfer when the House already has it', () => {
    const find = (d: { jobs: Job[] }, h: string) => d.jobs.find(j => j.houseNumber === h);
    const db = { jobs: jobs(), attachments: [] as unknown[] };
    Object.assign(db.jobs[0], { requiresLithiumDocs: true });
    assert.throws(() => cargoTransfer.prepare(db, { ...request(), lithiumFiles: [] }, find), /Lithium/);
    Object.assign(db.jobs[0], { lithiumDocumentFileIds: ['file-1'] });
    assert.doesNotThrow(() => cargoTransfer.prepare(db, { ...request(), lithiumFiles: [] }, find));
});

test('locate needs the label scan, Terminal reuses WH3 ticks, timers start themselves, review is timed', () => {
    const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
    assert.ok(!/outboundFoundScan"\)\.value \|\|/.test(front), 'web never falls back to the typed House');
    assert.ok(!/outboundFoundScan"\)\.value \|\|/.test(mobile), 'phone never falls back to the typed House');
    assert.match(mobile, /function prefillTerminalDocChecks\(job\)/);
    assert.match(mobile, /if \(lithiumDocStillNeeded\(job\) && !\$\("#lithiumDoc"\)\.files\.length\)/);
    for (const key of ['outbound_locate', 'outbound_picking', 'outbound_delivery', 'outbound_terminal']) assert.ok(api.includes(`autoStartStep(job, "${key}"`), key);
    assert.equal((api.match(/job\.billingReviewedAt = job\.updatedAt;/g) || []).length, 2);
    assert.ok(api.includes('!lithiumControl.hasDocument(db, job)'));
});

test('sticker colour is gone from every phone and web form', () => {
    for (const file of ['mobile.html', 'index.html', 'mobile.js', 'app.js', 'driver-wizard.js', 'mobile-quality.js', 'warehouse-inbound-page.js']) {
        const text = readFileSync(new URL(`../public/legacy/${file}`, import.meta.url), 'utf8');
        assert.ok(!/StickerColor|stickerNotice|mqColor|wiColor|stickerInfo/.test(text), file);
    }
});
