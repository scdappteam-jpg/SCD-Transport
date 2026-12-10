import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const mc=require('../src/server/sick-certificate.cjs');
const staffAccess=require('../src/server/staff-access.cjs');
const AT='2026-12-04T03:00:00Z';

function sampleDb(){
  return {users:[
    {id:'u_admin',code:'SCD999',name:'แอดมิน',role:'Admin',status:'Active'},
    {id:'u_lead',code:'SCD020',name:'หัวหน้า ทีม',role:'WH_Staff',status:'Active'},
    {id:'u_a',code:'SCD021',name:'ลูกทีม เอ',role:'WH_Staff',status:'Active'},
    {id:'u_b',code:'SCD022',name:'คนอื่น บี',role:'Driver',status:'Active'}
  ],hr:{employeeProfiles:{u_a:{supervisorId:'u_lead'}},leaveRequests:[
    {id:'LV-1',employeeId:'u_a',type:'sick',certificateRequired:true,medicalCertificate:null,startDate:'2026-12-03',endDate:'2026-12-03',days:1,status:'approved',trail:[]},
    {id:'LV-2',employeeId:'u_a',type:'personal',startDate:'2026-12-05',endDate:'2026-12-05',days:1,status:'pendingLead',trail:[]},
    {id:'LV-3',employeeId:'u_a',type:'sick',certificateRequired:true,medicalCertificate:null,startDate:'2026-11-20',endDate:'2026-11-20',days:.5,status:'cancelled',trail:[]},
    {id:'LV-OLD',employeeId:'u_a',type:'sick',startDate:'2026-10-01',endDate:'2026-10-01',days:1,status:'approved',trail:[]}
  ]}} as any;
}
const by=(db:any,id:string)=>db.users.find((u:any)=>u.id===id);
const jpeg=()=>'data:image/jpeg;base64,'+Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(800,1)]).toString('base64');
const pdf=()=>'data:application/pdf;base64,'+Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(800,32)]).toString('base64');

test('every new sick leave needs a certificate (even one day); others and old records do not',()=>{
  const db=sampleDb();
  assert.equal(mc.status(db.hr.leaveRequests[0]),'missing');
  assert.equal(mc.status(db.hr.leaveRequests[1]),'notRequired');
  assert.equal(mc.status(db.hr.leaveRequests[3]),'notRequired','sick leaves from before this rule are not flagged');
});

test('files are checked: JPG/PNG/PDF only, real content, not too big',()=>{
  assert.equal(mc.decode(jpeg()).ext,'jpg');
  assert.equal(mc.decode(pdf()).mimeType,'application/pdf');
  assert.throws(()=>mc.decode('data:text/html;base64,PGh0bWw+'),/JPG, PNG หรือไฟล์ PDF/);
  assert.throws(()=>mc.decode('data:image/jpeg;base64,'+Buffer.alloc(800,1).toString('base64')),/ไม่ตรง/,'magic bytes must match');
  assert.throws(()=>mc.decode('data:image/png;base64,iVBORw0KGgo='),/ไม่สมบูรณ์/);
  assert.throws(()=>mc.decode('data:application/pdf;base64,'+Buffer.concat([Buffer.from('%PDF'),Buffer.alloc(mc.MAX_BYTES)]).toString('base64')),/8 MB/);
  const name=mc.newFilename('pdf',Date.parse('2026-12-31T20:00:00Z'));
  assert.ok(mc.validFilename(name));
  assert.match(mc.objectPath(name),/^hr-medical\/2027\/01\/MC-/,'folders follow Bangkok time');
  assert.equal(mc.validFilename('../../etc/passwd'),false);
  assert.equal(mc.objectPath('../x.pdf'),'');
});

test('the employee (or Admin/Executive) attaches; that closes the sick leave',()=>{
  const db=sampleDb();
  assert.throws(()=>mc.attach(db,{actor:by(db,'u_b'),id:'LV-1',file:'x',at:AT}),/ของตัวเอง/);
  assert.throws(()=>mc.attach(db,{actor:by(db,'u_lead'),id:'LV-1',file:'x',at:AT}),/ของตัวเอง/,'a supervisor views but does not attach');
  assert.throws(()=>mc.attach(db,{actor:by(db,'u_a'),id:'LV-2',file:'x',at:AT}),/เฉพาะใบลาป่วย/);
  assert.throws(()=>mc.attach(db,{actor:by(db,'u_a'),id:'LV-3',file:'x',at:AT}),/ยกเลิก/);
  assert.throws(()=>mc.attach(db,{actor:null,id:'LV-1',file:'x',at:AT}),/เข้าสู่ระบบ/);
  const r=mc.attach(db,{actor:by(db,'u_a'),id:'LV-1',file:'MC-1764817200000-aaaaaaaaaaaaaaaaaaaaaaaa.jpg',mimeType:'image/jpeg',size:900,at:AT});
  assert.equal(mc.status(r),'attached');
  assert.equal(r.status,'approved','approval is unchanged');
  assert.equal(r.trail.at(-1).action,'attached');
  mc.attach(db,{actor:by(db,'u_admin'),id:'LV-1',file:'MC-1764817200001-bbbbbbbbbbbbbbbbbbbbbbbb.pdf',mimeType:'application/pdf',size:900,at:AT});
  assert.equal(r.trail.at(-1).action,'replaced');
  assert.equal(r.medicalCertificate.uploadedBy,'u_admin');
});

test('only the employee, their supervisor and Admin/Executive can open the file; HR sees what is still open',()=>{
  const db=sampleDb();
  assert.throws(()=>mc.checkView(db,{actor:by(db,'u_a'),id:'LV-1'}),/ยังไม่ได้แนบ/);
  assert.deepEqual(mc.openList(db,{actor:by(db,'u_lead')}).map((l:any)=>l.id),['LV-1']);
  assert.deepEqual(mc.openList(db,{actor:by(db,'u_admin')}).map((l:any)=>l.id),['LV-1']);
  assert.deepEqual(mc.openList(db,{actor:by(db,'u_b')}),[],'other staff see nothing');
  mc.attach(db,{actor:by(db,'u_a'),id:'LV-1',file:'MC-1764817200000-aaaaaaaaaaaaaaaaaaaaaaaa.jpg',mimeType:'image/jpeg',size:900,at:AT});
  for(const id of ['u_a','u_lead','u_admin'])assert.equal(mc.checkView(db,{actor:by(db,id),id:'LV-1'}).id,'LV-1',id);
  assert.throws(()=>mc.checkView(db,{actor:by(db,'u_b'),id:'LV-1'}),/ไม่มีสิทธิ์/);
  assert.deepEqual(mc.openList(db,{actor:by(db,'u_admin')}),[]);
});

test('server, phone and web are wired; files stay out of the public /storage folder',()=>{
  assert.ok(staffAccess.allows('/api/hr/leave-certificate'));
  assert.ok(staffAccess.allows('/api/hr/leave-certificates/open'));
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/path\.join\(DATA_DIR, "hr-medical"\)/);
  assert.doesNotMatch(api,/STORAGE_DIR, "hr-medical"/);
  assert.match(api,/if \(request\.type === "sick"\) \{\n\s+request\.certificateRequired = true;/);
  assert.match(api,/'Cache-Control': 'private, no-store'/);
  assert.match(api,/\{ morning: "am", afternoon: "pm" \}\[payload\.part\]/,'old phones that sent morning/afternoon are saved as half a day');
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/data-part="am">ครึ่งเช้า<\/button><button type="button" data-part="pm">ครึ่งบ่าย/);
  assert.match(mobile,/ยังไม่สิ้นสุด · รอใบรับรองแพทย์/);
  assert.match(mobile,/ต้องแนบใบรับรองแพทย์ แม้ลาเพียง 1 วัน/);
  const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(web,/\/api\/hr\/leave-certificates\/open/);
  assert.match(readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8'),/openOpenSickCertificates\(\)/);
});

test('phone Back/Forward moves between the staff tabs instead of leaving the page',()=>{
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/function showMnav\(nav, opts\)/);
  assert.match(mobile,/mnavHistory\(nav === "hr" \? \{ mnav: nav, mhr: mhrState\.tab \} : \{ mnav: nav \}, opts\);/);
  assert.match(mobile,/history\.pushState\(entry, "", location\.href\)/,'same address: keeps ?verified=device');
  assert.match(mobile,/window\.addEventListener\("popstate", event => \{\n\s+const entry = event\.state;/);
  assert.match(mobile,/function switchMHr\(tab, opts\) \{\n\s+mhrState\.tab = tab;\n\s+mnavHistory\(\{ mnav: "hr", mhr: tab \}, opts\);/);
  assert.match(readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8'),/back=20261204&amp;forgot=20261204&amp;approve=20261204&amp;newbadge=20261204&amp;photostamp=20261204&amp;absence=20261204&amp;drivercheckin=20261204&amp;wizard=20261204&amp;noeagle=20261204&amp;daydone=20261204b&amp;waitpopup=20261204&amp;staysigned=20261206&amp;nosign=20261207&amp;fixe2e=20261207&amp;gpsfallback=20261208&amp;pickupunits=20261208b&amp;rcorr=20261208&amp;sitephoto=20261208&amp;shift=20261209&amp;teams=20261209&amp;wh3approve=1&amp;qcwait=9&amp;camhelp=1&amp;attfail=1&amp;simple=1&amp;lochelp=1&amp;postqa=1[^"]*"><\/script>/);
});
