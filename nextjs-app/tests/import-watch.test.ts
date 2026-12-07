import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const w=require('../src/server/import-watch.cjs');
const AT='2026-12-04T03:00:00Z'; // 10:00 Bangkok
type Job={id:string;houseNumber:string;source:string;status:string;mawbNumber?:string;customerName?:string;flightNo?:string;flightTime?:string;pieceCount?:string;weight?:string;readyTime?:string;csConfirmed?:boolean;driverId?:string;fileChangeReview?:{status:string;changes:{field:string;from:string;to:string}[]};fileMissingSince?:string;[k:string]:unknown};
const job=(n:number,extra:Partial<Job>={}):Job=>({id:'J'+n,houseNumber:'48408159'+n,source:'GlobalConsolCSV',status:'Pending',mawbNumber:'160-19207930',customerName:'ANALOG',flightNo:'CX754',flightTime:'2026-12-05T23:55:00+07:00',pieceCount:'52',weight:'283.5',...extra});
const db=(jobs:Job[])=>({jobs,importChanges:[] as {changes:string[];houseNumber:string}[]});
// Run one "import": copy the jobs the file contains, change them, and compare.
function importFile(d:ReturnType<typeof db>,kind:'consol'|'pickup',inFile:string[],edit:(j:Job)=>void=()=>{},added:Job[]=[]){
  const before=w.before(d);
  const imported=d.jobs.filter(j=>inFile.includes(j.id));imported.forEach(edit);
  d.jobs.push(...added);
  return w.after(d,kind,before,[...imported,...added],{at:AT,fileName:'Consol Planning.xlsx'});
}

test('new jobs and field changes are found; formatting differences are not changes',()=>{
  const d=db([job(1),job(2)]);
  const r=importFile(d,'consol',['J1','J2'],j=>{if(j.id==='J1'){j.flightNo='CX750';j.weight='283.50';}if(j.id==='J2')j.pieceCount=' 52 ';},[job(3,{id:'J3',houseNumber:'4840815999'})]);
  assert.deepEqual(r.newJobs.map((x:{houseNumber:string})=>x.houseNumber),['4840815999']);
  assert.equal(r.changed.length,1,'283.5 vs 283.50 and spaces are the same value');
  assert.deepEqual(r.changed[0].changes.map((c:{field:string})=>c.field),['flightNo']);
  assert.equal(r.changed[0].inProgress,false);
  assert.deepEqual(d.importChanges.map(c=>c.changes[0]).sort(),['FILE_CHANGED','NEW_JOB']);
});

test('a change on a job already in progress asks CS to review, keeping the first value until accepted',()=>{
  const d=db([job(1,{csConfirmed:true,driverId:'u_driver'})]);
  importFile(d,'consol',['J1'],j=>{j.flightNo='CX750';});
  assert.deepEqual(d.jobs[0].fileChangeReview?.changes.map(c=>[c.field,c.from,c.to]),[['flightNo','CX754','CX750']]);
  importFile(d,'consol',['J1'],j=>{j.flightNo='CX700';j.pieceCount='50';});
  assert.deepEqual(d.jobs[0].fileChangeReview?.changes.map(c=>[c.field,c.from,c.to]).sort(),[['flightNo','CX754','CX700'],['pieceCount','52','50']]);
  importFile(d,'consol',['J1'],j=>{j.flightNo='CX754';j.pieceCount='52';});
  assert.equal(d.jobs[0].fileChangeReview,undefined,'changed back to what CS already had: nothing to review');
  importFile(d,'consol',['J1'],j=>{j.weight='300';});
  assert.throws(()=>w.acceptReview(d,{actor:{id:'d',role:'Driver'},houseNumber:d.jobs[0].houseNumber,at:AT}),/เฉพาะ CS/);
  assert.equal(w.acceptReview(d,{actor:{id:'c',role:'CS'},houseNumber:d.jobs[0].houseNumber,at:AT}).status,'Accepted');
  assert.throws(()=>w.acceptReview(d,{actor:{id:'c',role:'CS'},houseNumber:d.jobs[0].houseNumber,at:AT}),/ไม่มีการเปลี่ยน/);
  assert.equal(d.jobs[0].status,'Pending','status is never changed by an import');
});

test('a waiting House that drops out of the file is flagged once, and cleared when it comes back',()=>{
  const past=job(4,{id:'J4',flightTime:'2026-12-01T10:00:00+07:00'});
  const started=job(5,{id:'J5',driverId:'u_driver'});
  const pickup=job(6,{id:'J6',source:'PickupReportXlsx'});
  const d=db([job(1),job(2),job(3,{id:'J3'}),past,started,pickup]);
  const r=importFile(d,'consol',['J1','J2']);
  assert.deepEqual(r.missing.map((m:{houseNumber:string})=>m.houseNumber),[d.jobs[2].houseNumber],'not the old flight, the started job or the other file');
  assert.equal(d.jobs[2].fileMissingSince,AT);
  assert.equal(importFile(d,'consol',['J1','J2']).missing.length,0,'only alerted once');
  const back=importFile(d,'consol',['J1','J2','J3']);
  assert.deepEqual(back.returned,[d.jobs[2].houseNumber]);assert.equal(d.jobs[2].fileMissingSince,undefined);
});

test('a file missing most waiting Houses is treated as cut short, not as cancellations',()=>{
  const jobs=Array.from({length:10},(_,i)=>job(i,{id:'K'+i,houseNumber:'H'+i}));
  const d=db(jobs);
  const r=importFile(d,'consol',['K0','K1']);
  assert.equal(r.partialFile,true);assert.equal(r.missing.length,0);assert.ok(d.jobs.every(j=>!j.fileMissingSince));
  assert.equal(importFile(db([job(1)]),'consol',[]).missing.length,0,'an empty file flags nothing');
});

test('alerts go to CS, Transport and Admin: grouped by Master, one per started job',()=>{
  const d=db([job(1),job(2,{csConfirmed:true}),job(3,{id:'J3'})]);
  const r=importFile(d,'consol',['J1','J2'],j=>{j.flightNo='CX750';},[job(9,{id:'J9',houseNumber:'4840816064',mawbNumber:'618-69592692'})]);
  const a=w.alerts(r);
  assert.deepEqual(a.map((x:{kind:string})=>x.kind),['Import-NewJobs','Import-ChangedInProgress','Import-Changed','Import-MissingFromFile']);
  for(const x of a)assert.deepEqual(x.roles,['CS','Team_Transport','Admin']);
  assert.match(a[0].message,/Master 618-69592692 \(1 House\)/);
  assert.match(a[1].message,/ไฟลท์ CX754 → CX750/);assert.equal(a[1].severity,'danger');assert.equal(a[1].houseNumber,d.jobs[1].houseNumber);
  assert.deepEqual(w.alerts({newJobs:[],changed:[],missing:[],returned:[],partialFile:false}),[]);
});

test('import alerts say what to do, stay short and open the list when several Houses are involved',()=>{
  const rows=(n:number,m:string)=>Array.from({length:n},(_,i)=>({houseNumber:m+'-'+i,mawbNumber:m,customerName:'C'}));
  const missing=[...rows(1,'A'),...rows(26,'B'),...rows(7,'C'),...rows(3,'D'),...rows(2,'E')];
  const waiting=rows(4,'F').map(r=>({...r,inProgress:false,changes:[{field:'weight',label:'น้ำหนัก',from:'1',to:'2'}]}));
  const a=w.alerts({kind:'consol',fileName:'Consol_Planning___New.xlsx',newJobs:rows(1,'N'),changed:waiting,missing,returned:[],partialFile:false});
  const byKind=(k:string)=>a.find((x:{kind:string})=>x.kind===k);
  const miss=byKind('Import-MissingFromFile');
  assert.equal(miss.title,'39 House ไม่อยู่ใน Consol Planning ล่าสุด');
  assert.match(miss.message,/ต้องทำ: เช็กกับลูกค้า/);
  assert.match(miss.message,/^อาจถูกยกเลิกหรือเลื่อน\n.*\nMaster B \(26 House\) · Master C \(7 House\) · Master D \(3 House\) · และอีก 2 Master$/s,'biggest Masters first, three at most');
  assert.equal(miss.extra.houseCount,39);
  const changed=byKind('Import-Changed');
  assert.equal(changed.severity,'info','jobs not started were already updated: nothing to do');
  assert.match(changed.message,/ไม่ต้องทำอะไร/);
  assert.equal(byKind('Import-NewJobs').extra,undefined,'one House opens that job directly');
  assert.doesNotMatch(JSON.stringify(a),/Consol_Planning___New/);
  const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(web,/alert\.houseCount > 1 \? `<button type="button" data-open-house="">ดูรายการงาน/);
  assert.match(readFileSync(new URL('../public/legacy/system-ui.css',import.meta.url),'utf8'),/\.role-alert p\{[^}]*white-space:pre-line/);
});

test('importing over every job is refused while a SIT test is running',()=>{
  assert.throws(()=>w.blockReplaceAll(db([job(1,{driverId:'sit-role-driver'})])),/งานทดสอบ SIT/);
  assert.doesNotThrow(()=>w.blockReplaceAll(db([job(1,{driverId:'u_real'})])));
});

test('email and manual imports, the CS accept route and the round timer are wired',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/summary\.reports\.push\(importWatch\.after\(db, kind === "pickup" \? "pickup" : "consol", beforeImport, result\.imported/);
  assert.match(api,/importWatch\.after\(db, "consol", beforeImport, result\.imported/);
  assert.match(api,/importWatch\.after\(db, "pickup", beforeImport, result\.imported/);
  assert.match(api,/importWatch\.blockReplaceAll\(db\)/);
  assert.match(api,/pathname === "\/api\/import\/file-change-accept"/);
  assert.match(api,/setInterval\(importRoundTick, 60000\);\n\s+globalThis\.__scdImportRoundTimer\.unref\?\.\(\);/);
  assert.match(api,/if \(\(db\.importInbox \|\| \[\]\)\.length\) await runDueImportRound\(db\);/);
});
