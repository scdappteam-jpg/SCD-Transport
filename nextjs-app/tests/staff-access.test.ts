import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const staffAccess=require('../src/server/staff-access.cjs');
const deviceAuth=require('../src/server/attendance-device-auth.cjs');
const admin={id:'u_admin',code:'SCD999',role:'Admin',status:'Active'};

function sampleDb(){
  return {users:[
    admin,
    {id:'u_exec',code:'SCD001',name:'ผู้บริหาร',role:'Executive',status:'Active'},
    {id:'u_wh',code:'SCD010',name:'คลัง หนึ่ง',role:'WH_Staff',status:'Active'},
    {id:'u_drv',code:'SCD011',name:'ขับ รถ',role:'Driver',status:'Active',passwordHash:'x',passwordChangedAt:'2026-12-01',initialCredentialRequired:true},
    {id:'u_emp',code:'SCD012',name:'พนักงาน ทั่วไป',role:'Employee',status:'Active',passwordHash:'y',passwordChangedAt:'2026-12-01'},
    {id:'u_view',code:'SCD232',name:'ยุ้ย',role:'People_Viewer',status:'Active'},
    {id:'u_old',code:'SCD050',name:'ลาออก',role:'WH_Staff',status:'Inactive'},
    {id:'sit-role-driver',code:'SIT005',name:'SIT ทดสอบ Driver',role:'Driver',status:'Active',isTestAccount:true}
  ],hr:{settings:{},employeeProfiles:{u_wh:{supervisorId:'u_drv'}},auditLogs:[] as any[]},authSessions:[{userId:'u_wh'},{userId:'u_emp'}]} as any;
}
const by=(db:any,id:string)=>db.users.find((u:any)=>u.id===id);
const hasCredential=(u:any)=>Boolean(u.passwordHash);

test('Employee is always limited; work roles only while HR-only mode is on; Admin, Executive and register editors never',()=>{
  const db=sampleDb();
  assert.equal(staffAccess.isLimited(db,by(db,'u_emp')),true);
  assert.equal(staffAccess.isLimited(db,by(db,'u_wh')),false);
  staffAccess.setMode(db,{actor:admin,hrOnly:true,at:'2026-12-04T01:00:00Z'});
  for(const id of ['u_wh','u_drv','u_emp'])assert.equal(staffAccess.isLimited(db,by(db,id)),true,id);
  for(const id of ['u_admin','u_exec','u_view'])assert.equal(staffAccess.isLimited(db,by(db,id)),false,id);
  assert.equal(staffAccess.isLimited(db,null),false);
  assert.equal(db.hr.auditLogs.at(-1).action,'StaffHrOnlyMode');
  staffAccess.setMode(db,{actor:admin,hrOnly:false,at:'2026-12-04T02:00:00Z'});
  assert.equal(staffAccess.isLimited(db,by(db,'u_wh')),false);
  assert.throws(()=>staffAccess.setMode(db,{actor:by(db,'u_exec'),hrOnly:true}),/Admin/);
  assert.throws(()=>staffAccess.setMode(db,{actor:admin,hrOnly:'yes'}),/เปิดหรือปิด/);
});

test('limited accounts reach only HR, attendance and PIN change paths',()=>{
  for(const path of ['/api/bootstrap','/api/hr/bootstrap','/api/hr/leave','/api/attendance/checkin','/api/auth/change-password'])assert.ok(staffAccess.allows(path),path);
  for(const path of ['/api/jobs/pending-cs','/api/contacts','/api/people-directory','/api/loadplan/latest','/api/hr/profile','/api/hr/payroll-run','/api/billing/generate','/api/warehouse/map','/api/admin/staff-access'])assert.equal(staffAccess.allows(path),false,path);
});

test('limited accounts see themselves and the people they supervise only',()=>{
  const db=sampleDb();
  assert.deepEqual(staffAccess.visibleUsers(db,by(db,'u_emp')).map((u:any)=>u.id),['u_emp']);
  assert.deepEqual(staffAccess.visibleUsers(db,by(db,'u_drv')).map((u:any)=>u.id).sort(),['u_drv','u_wh']);
});

test('preview lists active real staff with their PIN state, skipping Admin, closed and test accounts',()=>{
  const db=sampleDb();
  const r=staffAccess.preview(db,{actor:admin,hasCredential});
  assert.deepEqual(r.people.map((p:any)=>p.code),['SCD001','SCD010','SCD011','SCD012','SCD232']);
  assert.equal(r.people.find((p:any)=>p.id==='u_wh').state,'none');
  assert.equal(r.people.find((p:any)=>p.id==='u_drv').state,'issued');
  assert.equal(r.people.find((p:any)=>p.id==='u_emp').state,'ready');
  assert.deepEqual(r.counts,{none:3,issued:1,ready:1});
  assert.throws(()=>staffAccess.preview(db,{actor:by(db,'u_exec'),hasCredential}),/Admin/);
});

test('bulk issue gives each person a different valid PIN, forces a change, ends their sessions and never logs the PIN',()=>{
  const db=sampleDb();
  const items=staffAccess.prepareIssue(db,{actor:admin,userIds:['u_wh','u_emp','u_wh'],hasCredential});
  assert.equal(items.length,2);
  const r=staffAccess.applyIssue(db,{actor:admin,items,at:'2026-12-04T03:00:00Z'});
  assert.equal(r.issued.length,2);
  for(const row of r.issued){
    assert.match(row.pin,/^\d{6}$/);
    const user=by(db,row.id);
    assert.doesNotThrow(()=>deviceAuth.validatePin(row.pin,user));
    assert.ok(deviceAuth.pinMatches(row.pin,user.passwordHash));
    assert.ok(deviceAuth.pinMatches(row.pin,user.pinHash));
    assert.equal(user.initialCredentialRequired,true);
    assert.equal(user.mustChangePassword,true);
    assert.equal(user.passwordChangedAt,'2026-12-04T03:00:00Z');
  }
  assert.equal(db.authSessions.length,0);
  const log=db.hr.auditLogs.at(-1);
  assert.equal(log.action,'AdminBulkPinIssue');
  assert.deepEqual(log.detail.codes,['SCD010','SCD012']);
  for(const row of r.issued)assert.doesNotMatch(JSON.stringify(log),new RegExp(row.pin));
});

test('bulk issue rejects the whole list when any account is not eligible, and changes nothing',()=>{
  const db=sampleDb();
  const before=JSON.stringify(db);
  for(const id of ['u_old','u_admin','sit-role-driver','nope'])
    assert.throws(()=>staffAccess.prepareIssue(db,{actor:admin,userIds:['u_wh',id],hasCredential}),/ออก PIN ให้บัญชีเหล่านี้ไม่ได้/);
  assert.throws(()=>staffAccess.prepareIssue(db,{actor:admin,userIds:[],hasCredential}),/อย่างน้อย 1 คน/);
  assert.throws(()=>staffAccess.prepareIssue(db,{actor:by(db,'u_exec'),userIds:['u_wh'],hasCredential}),/Admin/);
  assert.equal(JSON.stringify(db),before);
});

test('server wires the gate, scoped bootstraps and Admin endpoints',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/staffAccess\.isLimited\(db, restrictedViewer\) && !staffAccess\.allows\(pathname\)/);
  const gate=api.indexOf('staffAccess.isLimited(db, restrictedViewer)');
  assert.ok(gate>0 && gate<api.indexOf('pathname === "/api/bootstrap"'),'gate runs before the bootstrap handler');
  const scoped=api.slice(api.indexOf('pathname === "/api/bootstrap" && staffAccess.isLimited'),api.indexOf('    if (req.method === "GET" && pathname === "/api/bootstrap") {'));
  assert.match(scoped,/customers: \[\]/);
  assert.match(scoped,/jobs: \[\]/);
  assert.match(scoped,/visibleUsers/);
  assert.match(api,/pathname === "\/api\/admin\/users\/issue-pins"[\s\S]{0,900}updateSupabaseAuthPassword\(item\.user, item\.pin\)/);
  assert.match(api,/dashboard: buildMobileDashboard\(db, \{ \.\.\.viewer, role: "Employee" \}\)/);
});

test('web and mobile show only HR when the server says hrOnly',()=>{
  const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(app,/state\.hrOnly && ![^)]*\)\) return \["hr"\];/);
  assert.match(app,/state\.hrOnly = data\.hrOnly === true;/);
  assert.match(mobile,/state\.hrOnly\) return \[ "attendance" \];/);
});

test('a shared temporary PIN goes to everyone selected, still forces a change, and is never logged',()=>{
  const db=sampleDb();
  const items=staffAccess.prepareIssue(db,{actor:admin,userIds:['u_wh','u_emp'],hasCredential,sharedPin:'135790'});
  const r=staffAccess.applyIssue(db,{actor:admin,items,at:'2026-12-04T04:00:00Z'});
  assert.deepEqual(r.issued.map((x:any)=>x.pin),['135790','135790']);
  for(const id of ['u_wh','u_emp']){
    const user=by(db,id);
    assert.ok(deviceAuth.pinMatches('135790',user.passwordHash));
    assert.equal(user.initialCredentialRequired,true);
  }
  const log=db.hr.auditLogs.at(-1);
  assert.equal(log.detail.sharedPin,true);
  assert.doesNotMatch(JSON.stringify(db.hr.auditLogs),/135790/);
  for(const bad of ['12345','abcdef','1234567'])
    assert.throws(()=>staffAccess.prepareIssue(sampleDb(),{actor:admin,userIds:['u_wh'],hasCredential,sharedPin:bad}),/6 หลัก/);
  assert.equal(staffAccess.prepareIssue(sampleDb(),{actor:admin,userIds:['u_wh'],hasCredential,sharedPin:''})[0].shared,false);
});

test('the issue dialog sends the shared PIN only when one is typed',()=>{
  const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(app,/id="staffSharedPin"/);
  assert.match(app,/sharedPin \? \{ userIds, sharedPin \} : \{ userIds \}/);
});

test('attendance-only phones can open leave/OT and the check-in zone list is allowed',()=>{
  assert.ok(staffAccess.allows('/api/warehouse/zones'));
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
  assert.match(mobile,/tabs\[0\] === "attendance" && nav !== "hr"/);
  assert.match(html,/id="attEntrySwitch"[\s\S]{0,300}showMnav\('hr'\)/);
});

test('HR-only mode keeps SIT test accounts on their work menus; real staff and SIT Employee stay limited',()=>{
  const db=sampleDb();
  db.users.push({id:'u_team_transport_1',code:'SIT_TRANSPORT_02',name:'SIT_Transport_02',role:'Team_Transport',status:'Active'});
  db.users.push({id:'u_sit_term',code:'SIT010',name:'SIT ทดสอบ Terminal',role:'Terminal',status:'Active'});
  db.users.push({id:'u_term',code:'SCD003',name:'เทอร์มินัล',role:'Terminal',status:'Active'});
  db.users.push({id:'u_sit_emp',code:'SIT020',name:'SIT พนักงาน',role:'Employee',status:'Active'});
  staffAccess.setMode(db,{actor:admin,hrOnly:true,at:'2026-12-15T04:00:00Z'});
  for(const id of ['sit-role-driver','u_team_transport_1','u_sit_term'])assert.equal(staffAccess.isLimited(db,by(db,id)),false,id);
  for(const id of ['u_term','u_wh','u_drv','u_sit_emp'])assert.equal(staffAccess.isLimited(db,by(db,id)),true,id);
});
