import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),events=require('../src/server/driver-dock-events.cjs'),core=require('../public/legacy/driver-dock-core.js');
const H='SIT-WH3-DOCK-20261028-A1',actor={id:'driver',role:'Driver'};
const assignedAt='2026-10-28T01:00:00Z';
type Job=Record<string,unknown>&{houseNumber:string;driverId:string;status:string;driverDockHistory:Record<string,unknown>[]};
const fixture=()=>({jobs:[{houseNumber:H,driverId:'driver',status:'InboundOpened',csConfirmed:true,cargoIssuedAt:'2026-10-28T00:00:00Z',arrivedWh3At:'2026-10-28T00:30:00Z',releaseDocumentReceivedAt:'2026-10-28T00:40:00Z',inboundReceipt:{counts:{CTN:3},revision:1,confirmedAt:'2026-10-28T00:50:00Z'},driverDockHistory:[]} as Job],dock:{bays:[{id:'D9',status:'Occupied',houseNumber:H,assignedAt,queueNumber:5}]},meetingSafety:{geofencingEnabled:false}});
const payload=(event='arrive',expectedRevision=0)=>({houseNumber:H,bayId:'D9',assignedAt,event,expectedRevision,simulation:true,requestId:'request-'+event});
const proof={mimeType:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1cAAAAASUVORK5CYII='};
test('three steps preserve WH receipt, business status, assignment, policy and first timestamps',()=>{
 const db=fixture(),before=structuredClone(db);
 for(const [index,event] of ['arrive','unload-start','unload-complete'].entries()){
  const p={...payload(event,index),evidence:proof};const plan=events.prepare(db,actor,p,`2026-10-28T01:0${index+1}:00Z`);
  events.apply(plan,event==='unload-complete'?[{fileId:'SIT-PROOF'}]:[]);
 }
 assert.equal(core.progress(db.jobs[0],db.dock.bays[0]).revision,3);
 assert.deepEqual(db.jobs[0].inboundReceipt,before.jobs[0].inboundReceipt);assert.equal(db.jobs[0].status,'InboundOpened');assert.deepEqual(db.dock,before.dock);assert.deepEqual(db.meetingSafety,before.meetingSafety);
 assert.equal(db.jobs[0].driverRouteStatus,'Available');assert.equal(db.jobs[0].driverCompletedAt,'2026-10-28T01:03:00Z');assert.equal(db.jobs[0].vehicleAvailableAt,'2026-10-28T01:03:00Z');
 const old=structuredClone(db);const replay=events.prepare(db,actor,{...payload(),requestId:'new-arrive-request'},'2026-10-28T03:00:00Z');assert.equal(replay.replayed,true);events.apply(replay);assert.deepEqual(db,old);
});
test('a multi-House vehicle becomes available only after every House in its round is unloaded',()=>{
 const db=fixture(),first=db.jobs[0];first.transportRoundId='ROUND-1';
 const second=structuredClone(first);Object.assign(second,{houseNumber:'SIT-WH3-DOCK-20261028-A2',transportRoundId:'ROUND-1',driverDockHistory:[]});db.jobs.push(second);
 (db.dock.bays[0] as Record<string,unknown>).houseNumbers=[first.houseNumber,second.houseNumber];
 const complete=(house:string,bayId:string)=>{for(const [index,event] of ['arrive','unload-start','unload-complete'].entries()){const p={...payload(event,index),houseNumber:house,bayId,requestId:`${house}-${event}`,evidence:proof};events.apply(events.prepare(db,actor,p,`2026-10-28T01:${bayId==='D9'?'1':'2'}${index}:00Z`),event==='unload-complete'?[{fileId:`${house}-PROOF`}]:[]);}};
 complete(first.houseNumber,'D9');assert.notEqual(first.driverRouteStatus,'Available');assert.notEqual(second.driverRouteStatus,'Available');
 complete(second.houseNumber,'D9');assert.equal(first.driverRouteStatus,'Available');assert.equal(second.driverRouteStatus,'Available');assert.equal(first.driverCompletedAt,second.driverCompletedAt);
});
test('Driver ownership is mandatory including outside the SIT allowlist',()=>{
 for(const a of [null,{id:'driver',role:'Admin'},{id:'other',role:'Driver'}])assert.throws(()=>events.prepare(fixture(),a,payload()),/คนขับ|มอบหมาย/);
});

test('vehicle Dock events advance all Houses in the same assigned bay and replay without changing times',()=>{
 const db=fixture();db.jobs[0].transportRoundId='ROUND-ALL';
 const second=structuredClone(db.jobs[0]);second.houseNumber='SIT-WH3-DOCK-20261028-A2';db.jobs.push(second);
 (db.dock.bays[0] as Record<string,unknown>).houseNumbers=db.jobs.map(j=>j.houseNumber);
 for(const [revision,event] of ['arrive','unload-start','unload-complete'].entries()){
  const round=events.prepareRound(db,actor,{...payload(event,revision),evidence:proof},`2026-10-28T01:0${revision+1}:00Z`);
  for(const p of round.plans)events.apply(p,event==='unload-complete'?[{fileId:p.job.houseNumber+'-PROOF'}]:[]);
 }
 assert.ok(db.jobs.every(j=>core.progress(j,db.dock.bays[0]).revision===3));
 assert.ok(db.jobs.every(j=>j.driverRouteStatus==='Available'));
 assert.equal(db.jobs[0].driverCompletedAt,second.driverCompletedAt);
 const before=structuredClone(db);
 for(const p of events.prepareRound(db,actor,{...payload(),requestId:'vehicle-replay'},'2026-10-28T02:00:00Z').plans)events.apply(p);
 assert.deepEqual(db,before);
});

test('vehicle Dock validation rejects another driver or a House missing its previous step before any mutation',()=>{
 const db=fixture();const second=structuredClone(db.jobs[0]);second.houseNumber='SIT-WH3-DOCK-20261028-A2';second.driverId='OTHER';db.jobs.push(second);
 (db.dock.bays[0] as Record<string,unknown>).houseNumbers=db.jobs.map(j=>j.houseNumber);
 const before=structuredClone(db);assert.throws(()=>events.prepareRound(db,actor,payload()),/มอบหมาย/);assert.deepEqual(db,before);
 second.driverId='driver';events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));
 const partial=structuredClone(db);assert.throws(()=>events.prepareRound(db,actor,payload('unload-start',1)),/เข้าท่า/);assert.deepEqual(db,partial);
 // Repeating the arrival for the vehicle fills only the missing House.
 for(const p of events.prepareRound(db,actor,payload('arrive',1),'2026-10-28T01:02:00Z').plans)events.apply(p);
 assert.equal(core.progress(db.jobs[0],db.dock.bays[0]).arrivedAt,'2026-10-28T01:01:00Z');
 assert.equal(core.progress(second,db.dock.bays[0]).arrivedAt,'2026-10-28T01:02:00Z');
});
test('missing arrival, documents, CS, cancelled work, stale bay and uncalled Dock reject without writes',()=>{
 for(const change of [(d:ReturnType<typeof fixture>)=>{d.jobs[0].arrivedWh3At='';},(d:ReturnType<typeof fixture>)=>{d.jobs[0].releaseDocumentReceivedAt='';},(d:ReturnType<typeof fixture>)=>{d.jobs[0].csConfirmed=false;},(d:ReturnType<typeof fixture>)=>{d.jobs[0].status='Cancelled';},(d:ReturnType<typeof fixture>)=>{d.dock.bays[0].assignedAt='2026-10-28T02:00:00Z';},(d:ReturnType<typeof fixture>)=>{d.dock.bays[0].status='Available';}]){
  const db=fixture();change(db);const old=structuredClone(db);assert.throws(()=>events.prepare(db,actor,payload()));assert.deepEqual(db,old);
 }
});
test('cannot start before arrival or finish before start, including forged revision',()=>{
 const db=fixture();assert.throws(()=>events.prepare(db,actor,payload('unload-start')),/เข้าท่า/);assert.throws(()=>events.prepare(db,actor,payload('unload-complete')),/เริ่มลง/);
 events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));
 assert.throws(()=>events.prepare(db,actor,payload('unload-start',0)),/รีเฟรช/);
});
test('SIT flags cannot be used for real Houses and real receipt cannot be backdated as arrival',()=>{
 assert.throws(()=>events.prepare(fixture(),actor,{...payload(),simulation:false}),/SIT/);
 const db=fixture();db.jobs[0].houseNumber=db.dock.bays[0].houseNumber='4840001';
 assert.throws(()=>events.prepare(db,actor,{...payload(),houseNumber:'4840001'}),/งานจริง/);
 assert.throws(()=>events.prepare(db,actor,{...payload(),houseNumber:'4840001',simulation:false}),/ยอดรับแล้ว/);
});
test('evidence is required on completion and wrong MIME cannot advance events',()=>{
 const db=fixture();events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));events.apply(events.prepare(db,actor,payload('unload-start',1),'2026-10-28T01:02:00Z'));
 const old=structuredClone(db);
 assert.throws(()=>events.prepare(db,actor,payload('unload-complete',2),'2026-10-28T01:03:00Z'),/ถ่ายรูป/);
 assert.throws(()=>events.prepare(db,actor,{...payload('unload-complete',2),evidence:{...proof,mimeType:'application/pdf'}},'2026-10-28T01:03:00Z'));
 assert.deepEqual(db,old);
});
test('unload proof takes several photos, checks each one, and caps at 10',()=>{
 const db=fixture();events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));events.apply(events.prepare(db,actor,payload('unload-start',1),'2026-10-28T01:02:00Z'));
 const done=payload('unload-complete',2);
 assert.equal(events.unloadEvidence({...done,evidenceList:[proof,proof,proof]}).length,3);
 assert.doesNotThrow(()=>events.prepare(db,actor,{...done,evidence:undefined,evidenceList:[proof,proof]},'2026-10-28T01:03:00Z'));
 assert.throws(()=>events.prepare(db,actor,{...done,evidence:undefined,evidenceList:[proof,{...proof,mimeType:'application/pdf'}]},'2026-10-28T01:03:00Z'));
 assert.throws(()=>events.unloadEvidence({...done,evidenceList:Array(11).fill(proof)}),/ไม่เกิน 10/);
 const plan=events.prepare(db,actor,{...done,evidenceList:[proof,proof]},'2026-10-28T01:03:00Z');
 assert.deepEqual(events.apply(plan,[{fileId:'F1'},{fileId:'F2'}]).evidenceFileIds,['F1','F2']);
});
test('driver phone takes unload proof with the live camera, not a file picker',()=>{
 const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
 assert.doesNotMatch(mobile,/data-dock-proof accept=/);
 assert.match(mobile,/data-dock-proof-capture/);
 assert.match(mobile,/LivePhoto\.capture\(\{title:'รูปยืนยันลงสินค้าเสร็จ'\}\)/);
 assert.match(mobile,/evidenceList:files/);
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
 assert.equal((api.match(/requireLivePhotos\(db,[^;]*'รูปยืนยันลงสินค้าเสร็จ',30\]\]\)/g)||[]).length,2);
});
test('assignment generation isolates old progress and preserves original history',()=>{
 const db=fixture();events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));db.dock.bays[0].assignedAt='2026-10-28T02:00:00Z';
 assert.equal(core.progress(db.jobs[0],db.dock.bays[0]).revision,0);
 assert.throws(()=>events.prepare(db,actor,{...payload('unload-start',0),assignedAt:'2026-10-28T02:00:00Z'},'2026-10-28T02:01:00Z'),/เข้าท่า/);
 assert.equal(db.jobs[0].driverDockHistory.length,1);
});
test('request identity and server time cannot be reused to change a step or reorder timestamps',()=>{
 const db=fixture();events.apply(events.prepare(db,actor,payload(),'2026-10-28T01:01:00Z'));
 assert.throws(()=>events.prepare(db,actor,{...payload('unload-start',1),requestId:'request-arrive'},'2026-10-28T01:02:00Z'),/รหัสคำขอ/);
 assert.throws(()=>events.prepare(db,actor,payload('unload-start',1),'2026-10-28T00:59:00Z'),/เวลา/);
});
test('actual mobile controls enforce ordering, label SIT and never expose Driver actions to Admin',()=>{
 const source=fs.readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
 const ctx=vm.createContext({isTestEvidenceHouse:(h:string)=>/^SIT(?:UI)?[-A-Z0-9]/i.test(h),mobileDockBusy:false,currentUser:()=>({role:'Driver'}),escapeHtmlMobile:(v:unknown)=>String(v),formatBangkokMobile:(v:unknown)=>String(v)});
 vm.runInContext(source.slice(source.indexOf('function driverDockControls('),source.indexOf('function driverDockStep(')),ctx);
 const render=vm.runInContext('driverDockControls',ctx),html=render({bay:{id:'D9'},progress:{}},H);
 assert.match(html,/ยืนยันเข้าท่า D9/);assert.match(html,/data-driver-dock-event="unload-start" disabled/);assert.match(html,/data-driver-dock-event="unload-complete" disabled/);assert.match(html,/SIT ONLY/);
 vm.runInContext("currentUser=()=>({role:'Admin'})",ctx);assert.equal(render({bay:{id:'D9'}},H),'');
});
