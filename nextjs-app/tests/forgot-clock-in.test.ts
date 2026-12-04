import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const hr=require('../src/server/hr-workflows.cjs');
const staffAccess=require('../src/server/staff-access.cjs');
// 2026-12-04 10:00 in Bangkok
const NOW='2026-12-04T03:00:00Z';

test('forgot-to-clock requests: today or up to 31 days back, never ahead',()=>{
  assert.equal(hr.correctionWindow({targetDate:'2026-12-04',requestedCheckIn:'08:00'},NOW),'2026-12-04');
  assert.equal(hr.correctionWindow({targetDate:'2026-11-03',requestedCheckOut:'17:00'},NOW),'2026-11-03');
  assert.throws(()=>hr.correctionWindow({targetDate:'2026-12-05',requestedCheckIn:'08:00'},NOW),/ล่วงหน้า/);
  assert.throws(()=>hr.correctionWindow({targetDate:'2026-11-02',requestedCheckIn:'08:00'},NOW),/31 วัน/);
  assert.throws(()=>hr.correctionWindow({targetDate:'2026-12-04',requestedCheckOut:'17:00'},NOW),/ยังมาไม่ถึง/,'cannot clock out later today in advance');
  assert.equal(hr.correctionWindow({targetDate:'2026-12-04',requestedCheckIn:'00:30'},'2026-12-03T17:45:00Z'),'2026-12-04','Bangkok day, not UTC day');
});

test('approved request fills in the missing time and keeps the one already there',()=>{
  const db:any={users:[{id:'u1',name:'ก'}],attendance:[{id:'A1',userId:'u1',date:'2026-12-03',checkInTime:'2026-12-03T07:58:00+07:00',checkOutTime:null,status:'checkin'}],hr:{attendanceCorrections:[]}};
  const rec=hr.applyCorrection(db,{id:'ATC-1',employeeId:'u1',targetDate:'2026-12-03',requestedCheckOut:'17:05',reason:'ลืมกดออก'},NOW);
  assert.equal(rec.checkInTime,'2026-12-03T07:58:00+07:00');
  assert.equal(rec.checkOutTime,'2026-12-03T17:05:00+07:00');
  assert.equal(rec.attendanceStatus,'approved_correction');
  const fresh=hr.applyCorrection(db,{id:'ATC-2',employeeId:'u1',targetDate:'2026-12-02',requestedCheckIn:'08:00',requestedCheckOut:'17:00',reason:'ลืมทั้งวัน'},NOW);
  assert.equal(db.attendance.length,2,'a day with no record gets one');
  assert.equal(fresh.checkOutTime,'2026-12-02T17:00:00+07:00');
  assert.throws(()=>hr.applyCorrection(db,{id:'ATC-3',employeeId:'u1',targetDate:'2026-12-01',requestedCheckOut:'17:00',reason:'x y'},NOW),/ยังไม่มีเวลาเข้างาน/);
});

test('server checks the window and the phone has the button, form and history',()=>{
  assert.ok(staffAccess.allows('/api/hr/attendance-correction'));
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/hrWorkflows\.correctionWindow\(payload, nowIso\(\)\); checkedCorrection = hrWorkflows\.checkCorrection\(db, \{ \.\.\.payload, employeeId: user\.id \}\)/);
  const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
  assert.match(html,/data-mhr="fix" onclick="switchMHr\('fix'\)">ลืมลงเวลา</);
  assert.match(html,/class="att-forgot-link" onclick="mhrOpenFix\(\)"/);
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/if \(mhrState\.tab === "fix"\) return renderMHrFixForm\(box\);/);
  assert.match(mobile,/\$\{foForgotLink\(\)\}/);
  assert.match(mobile,/api\("\/api\/hr\/attendance-correction", \{/);
  assert.match(mobile,/mhrMine\(mhrState\.data\?\.attendanceCorrections\)/);
  assert.match(mobile,/action: "cancel"/);
});
