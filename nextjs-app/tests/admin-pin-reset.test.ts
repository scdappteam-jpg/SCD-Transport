import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const reset=require('../src/server/admin-pin-reset.cjs');
const deviceAuth=require('../src/server/attendance-device-auth.cjs');
const admin={id:'u_admin_01',role:'Admin'};

function sampleDb(){
  return {users:[
    {id:'u_admin_01',code:'ADMIN',name:'Admin',role:'Admin',status:'Active'},
    {id:'u_viewer_yui',code:'SCD232',name:'คุณยุ้ย',role:'People_Viewer',status:'Active',passwordHash:'old',pinHash:'old',passwordChangedAt:'2026-01-01',pinFailedAttempts:4,pinLockedUntil:'2099-01-01'},
    {id:'u_old',code:'SCD090',name:'เก่า',role:'Driver',status:'Inactive'}
  ],authSessions:[{id:'s1',userId:'u_viewer_yui'},{id:'s2',userId:'u_viewer_yui'},{id:'s3',userId:'u_admin_01'}],hr:{auditLogs:[] as any[]}} as any;
}

test('admin sets a temporary PIN, forces a change, ends sessions and audits without the PIN',()=>{
  const db=sampleDb();
  const {target,pin}=reset.prepare(db,{actor:admin,userId:'SCD232',pin:'123456'});
  const r=reset.apply(db,{actor:admin,target,pin,reason:'ลืม PIN',at:'2026-12-03T10:00:00Z'});
  const yui=db.users[1];
  assert.equal(r.userId,'u_viewer_yui');
  assert.equal(r.sessionsEnded,2);
  assert.ok(deviceAuth.pinMatches('123456',yui.passwordHash));
  assert.ok(deviceAuth.pinMatches('123456',yui.pinHash));
  assert.equal(yui.mustChangePassword,true);
  assert.equal(yui.mustChangePin,true);
  assert.equal(yui.initialCredentialRequired,true);
  assert.equal(yui.passwordChangedAt,'2026-12-03T10:00:00Z');
  assert.equal(yui.pinFailedAttempts,0);
  assert.equal(yui.pinLockedUntil,'');
  assert.deepEqual(db.authSessions.map((s:any)=>s.id),['s3']);
  const log=db.hr.auditLogs.at(-1);
  assert.equal(log.action,'AdminPinReset');
  assert.equal(log.actorId,'u_admin_01');
  assert.equal(log.detail.employeeId,'u_viewer_yui');
  assert.ok(!JSON.stringify(log).includes('123456'));
  // the person still has to choose a strong PIN of their own
  assert.throws(()=>deviceAuth.validatePin('123456',yui),/เดาง่าย/);
});

test('only Admin, only active accounts, not self, and only 6 digits',()=>{
  assert.throws(()=>reset.prepare(sampleDb(),{actor:{id:'x',role:'Executive'},userId:'SCD232',pin:'123456'}),/Admin/);
  assert.throws(()=>reset.prepare(sampleDb(),{actor:{id:'u_viewer_yui',role:'People_Viewer'},userId:'SCD232',pin:'123456'}),/Admin/);
  assert.throws(()=>reset.prepare(sampleDb(),{actor:admin,userId:'u_old',pin:'123456'}),/ปิดใช้งาน/);
  assert.throws(()=>reset.prepare(sampleDb(),{actor:admin,userId:'u_admin_01',pin:'123456'}),/ตัวเอง/);
  assert.throws(()=>reset.prepare(sampleDb(),{actor:admin,userId:'NOPE',pin:'123456'}),/ไม่พบ/);
  for(const bad of ['12345','1234567','abcdef','',null])assert.throws(()=>reset.prepare(sampleDb(),{actor:admin,userId:'SCD232',pin:bad}),/6 หลัก/);
});
