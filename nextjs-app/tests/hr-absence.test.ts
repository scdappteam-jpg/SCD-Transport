import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const abs=require('../src/server/hr-absence.cjs');
const wf=require('../src/server/hr-workflows.cjs');
type Row=Record<string,unknown>;
const ADMIN={id:'u_admin',role:'Admin',status:'Active'};
// 2026-12-07 is a Monday. Workdays Mon–Fri, calendar confirmed.
function sample(){
  return {users:[ADMIN,
    {id:'u_a',code:'SCD100',name:'มาทำงาน',role:'WH_Staff',status:'Active'},
    {id:'u_b',code:'SCD101',name:'ขาดงาน',role:'Driver',status:'Active'},
    {id:'u_c',code:'SCD102',name:'ลาแล้ว',role:'WH_Staff',status:'Active'},
    {id:'u_d',code:'SCD103',name:'ขอแก้เวลา',role:'WH_Staff',status:'Active'},
    {id:'u_sit',code:'SIT005',name:'ทดสอบ',role:'Driver',status:'Active'},
    {id:'u_gone',code:'SCD104',name:'ลาออก',role:'Driver',status:'Inactive'},
    {id:'u_lead',code:'SCD020',name:'หัวหน้า',role:'WH_Staff',status:'Active'}],
    attendance:[{userId:'u_a',date:'2026-12-07',checkInTime:'2026-12-07T01:00:00Z'},{userId:'u_lead',date:'2026-12-07',checkInTime:'2026-12-07T01:00:00Z'},{userId:'u_b',date:'2026-12-07',checkInTime:'x',isSimulation:true}],
    hr:{settings:{calendar:{workdays:[1,2,3,4,5],holidays:[],confirmed:true},firstApproverIds:['u_lead']},
      employeeProfiles:{u_b:{supervisorId:'u_lead'}},
      leaveRequests:[{id:'L1',employeeId:'u_c',status:'pendingLead',startDate:'2026-12-07',endDate:'2026-12-07',dayEntries:[{day:'2026-12-07',amount:1}]}],
      otRequests:[],attendanceCorrections:[{id:'C1',employeeId:'u_d',targetDate:'2026-12-07',status:'pendingLead'}],auditLogs:[]}} as any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

test('off until Admin turns it on with a start date, and only after the company calendar is confirmed',()=>{
  const db=sample();
  assert.deepEqual(abs.scan(db,'2026-12-08T02:00:00Z'),[],'off by default');
  assert.throws(()=>abs.saveSettings(db,{id:'u_lead',role:'WH_Staff'},{enabled:true,startDate:'2026-12-07'},'t'),/เฉพาะผู้ดูแลระบบ/);
  const unconfirmed=sample();unconfirmed.hr.settings.calendar.confirmed=false;
  assert.throws(()=>abs.saveSettings(unconfirmed,ADMIN,{enabled:true,startDate:'2026-12-07'},'t'),/ยืนยันวันทำงาน/);
  assert.throws(()=>abs.saveSettings(db,ADMIN,{enabled:true},'t'),/วันที่เริ่มนับ/);
});

test('the next morning: only staff with no check-in, no leave and no time-correction request are flagged, and both sides are told',()=>{
  const db=sample();abs.saveSettings(db,ADMIN,{enabled:true,startDate:'2026-12-07'},'t');
  assert.deepEqual(abs.scan(db,'2026-12-07T23:00:00Z'),[],'06:00 Bangkok is too early');
  const told:Row[]=[];
  const made=abs.scan(db,'2026-12-08T02:00:00Z',(r:Row)=>told.push(r));
  assert.deepEqual(made.map((r:Row)=>r.employeeId),['u_b'],'a simulated check-in does not count; SIT and closed accounts are skipped');
  assert.equal(made[0].date,'2026-12-07');assert.equal(made[0].status,'pendingReview');assert.equal(told.length,1);
  assert.deepEqual(abs.scan(db,'2026-12-08T05:00:00Z'),[],'each day is checked once');
  assert.equal(abs.settings(db).checkedThrough,'2026-12-07');
});

test('weekends and company holidays are not working days',()=>{
  const db=sample();db.hr.settings.calendar.holidays=['2026-12-10'];
  abs.saveSettings(db,ADMIN,{enabled:true,startDate:'2026-12-10'},'t');
  const made=abs.scan(db,'2026-12-14T02:00:00Z');
  assert.deepEqual([...new Set(made.map((r:Row)=>r.date))],['2026-12-11'],'Thu holiday, Sat and Sun skipped');
});

test('the employee explains, the supervisor confirms or excuses, and history is kept',()=>{
  const db=sample();abs.saveSettings(db,ADMIN,{enabled:true,startDate:'2026-12-07'},'t');
  const [r]=abs.scan(db,'2026-12-08T02:00:00Z');
  const b=db.users.find((u:Row)=>u.id==='u_b'),lead=db.users.find((u:Row)=>u.id==='u_lead'),other=db.users.find((u:Row)=>u.id==='u_a');
  assert.throws(()=>abs.act(db,other,{id:r.id,action:'explain',note:'x'},'t'),/เฉพาะรายการของตัวเอง/);
  abs.act(db,b,{id:r.id,action:'explain',note:'รถเสีย โทรบอกแล้ว'},'t1');
  assert.throws(()=>abs.act(db,b,{id:r.id,action:'excused',note:'x'},'t'),/เฉพาะหัวหน้างาน/);
  assert.throws(()=>abs.act(db,other,{id:r.id,action:'violation'},'t'),/เฉพาะหัวหน้างาน/);
  assert.throws(()=>abs.act(db,lead,{id:r.id,action:'excused'},'t'),/เหตุผลที่ยกเว้น/);
  assert.equal(abs.list(db,lead)[0].canDecide,true);assert.equal(abs.list(db,b)[0].canExplain,true);assert.deepEqual(abs.list(db,other),[]);
  abs.act(db,lead,{id:r.id,action:'violation',note:'ไม่ได้โทรแจ้ง'},'t2');
  assert.equal(r.status,'violation');assert.deepEqual(r.trail.map((t:Row)=>t.action),['detected','explained','violation']);
  assert.throws(()=>abs.act(db,lead,{id:r.id,action:'excused',note:'x'},'t'),/ตัดสินแล้ว/);
});

test('timed leave: one day, hours / 8, and overlapping times are refused',()=>{
  const db=sample();
  const ok=wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'time',startDate:'2026-12-08',endDate:'2026-12-08',startTime:'13:00',endTime:'16:00'});
  assert.equal(ok.days,0.375);
  db.hr.leaveRequests.push({id:'T1',employeeId:'u_a',type:'other',status:'pendingLead',part:'time',startTime:'13:00',endTime:'16:00',startDate:'2026-12-08',endDate:'2026-12-08',dayEntries:ok.dayEntries});
  assert.throws(()=>wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'time',startDate:'2026-12-08',endDate:'2026-12-08',startTime:'15:00',endTime:'17:00'}),/ช่วงเวลาเดียวกัน/);
  assert.equal(wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'am',startDate:'2026-12-08',endDate:'2026-12-08'}).days,0.5,'a morning half-day does not overlap 13:00–16:00');
  assert.throws(()=>wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'time',startDate:'2026-12-08',endDate:'2026-12-09',startTime:'09:00',endTime:'10:00'}),/วันเดียวกัน/);
  assert.throws(()=>wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'time',startDate:'2026-12-09',endDate:'2026-12-09',startTime:'10:00',endTime:'09:00'}),/หลังเวลาเริ่ม/);
  assert.equal(wf.checkLeave(db,{employeeId:'u_a',type:'other',reason:'ธุระ',part:'time',startDate:'2026-12-09',endDate:'2026-12-09',startTime:'06:00',endTime:'20:00'}).days,1,'at most one day');
});

test('server wiring: phone accounts may use the absence pages, settings are Admin/Executive only, morning timer runs it',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/pathname === "\/api\/hr\/absences"/);assert.match(api,/pathname === "\/api\/hr\/absence-action"/);assert.match(api,/pathname === "\/api\/hr\/absence-settings"/);
  assert.match(api,/try \{ absenceTick\(readDb\(\)\); \}/);
  assert.match(api,/startTime: String\(payload\.startTime \|\| ""\), endTime: String\(payload\.endTime \|\| ""\)/);
  const staff=require('../src/server/staff-access.cjs');assert.ok(staff.allows('/api/hr/absences'));assert.ok(staff.allows('/api/hr/absence-action'));
});

test('supervisors see no-shows in the phone approvals; staff explain on the phone; web has settings and history',()=>{
  const ap=require('../src/server/hr-approvals.cjs');
  const db=sample();abs.saveSettings(db,ADMIN,{enabled:true,startDate:'2026-12-07'},'t');abs.scan(db,'2026-12-08T02:00:00Z');
  const lead=db.users.find((u:Row)=>u.id==='u_lead');
  const item=ap.inbox(db,lead).items.find((i:Row)=>i.kind==='absence');
  assert.equal(item.name,'ขาดงาน');assert.equal(item.date,'2026-12-07');assert.equal(item.reason,'ยังไม่ได้ชี้แจง');
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/onclick="mhrAbsenceDecide\(/);assert.match(mobile,/api\("\/api\/hr\/absence-action", \{ id: id, action: "explain", note: note\.trim\(\) \}\)/);
  assert.match(mobile,/data-part="time">ระบุเวลา<\/button>/);
  assert.match(readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8'),/<div id="mhrAbsence" hidden><\/div>/);
  const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(web,/api\("\/api\/hr\/absence-settings", \{ enabled: !!\$\("#hrAbsenceOn"\)\?\.checked/);
  assert.match(readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8'),/<option value="time">ระบุเวลา \/ Set hours<\/option>/);
});
