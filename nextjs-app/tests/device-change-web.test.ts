import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const auth = require('../src/server/attendance-device-auth.cjs');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PHONE_A = 'phone_a_'.padEnd(48, 'a');
const PHONE_B = 'phone_b_'.padEnd(48, 'b');

function dbWithRequest() {
  const db = {users: [{id: 'u1', code: 'SCD999', name: 'Admin One', role: 'Admin', status: 'Active', pinHash: auth.pinHash('482913')}, {id: 'boss', code: 'SCD001', name: 'Boss', role: 'Executive', status: 'Active'}, {id: 'w', code: 'SCD005', name: 'Worker', role: 'Employee', status: 'Active'}], attendanceDeviceBindings: [] as unknown[]};
  auth.authenticate(db, {login: 'SCD999', pin: '482913', deviceToken: PHONE_A, deviceLabel: 'Phone A', at: new Date().toISOString()});
  assert.throws(() => auth.authenticate(db, {login: 'SCD999', pin: '482913', deviceToken: PHONE_B, deviceLabel: 'MacIntel · Browser', at: new Date().toISOString()}), /ส่งคำขอให้หัวหน้าอนุมัติแล้ว/);
  return db;
}

test('the request list carries the employee code so the web page can show who is asking', () => {
  const db = dbWithRequest();
  const [request] = auth.listRequests(db, db.users[1]);
  assert.equal(request.userCode, 'SCD999');
  assert.equal(request.deviceLabel, 'MacIntel · Browser');
  assert.equal('requestedDeviceHash' in request, false, 'the device fingerprint is never sent to the page');
  assert.throws(() => auth.listRequests(db, db.users[2]), /ไม่มีสิทธิ์/);
});

test('approving from the web binds the new device and the old one stops working', () => {
  const db = dbWithRequest();
  const [request] = auth.listRequests(db, db.users[1]);
  auth.decideRequest(db, db.users[1], request.id, 'Approved', '', new Date().toISOString());
  assert.equal(auth.authenticate(db, {login: 'SCD999', pin: '482913', deviceToken: PHONE_B, at: new Date().toISOString()}).user.id, 'u1');
  assert.equal(auth.listRequests(db, db.users[1]).length, 0);
  assert.throws(() => auth.authenticate(db, {login: 'SCD999', pin: '482913', deviceToken: PHONE_A, at: new Date().toISOString()}), /ส่งคำขอ/);
});

test('the admin web shows a device-change approval panel to the same roles the server accepts', () => {
  const html = read('public/legacy/index.html');
  const app = read('public/legacy/app.js');
  const server = read('src/server/attendance-device-auth.cjs');
  assert.match(html, /id="deviceChangePanel"[\s\S]*id="deviceChangeList"/);
  assert.match(html, /app\.js\?v=[^"]*devicechange=20261206[^"]*timesheet=20261207"/);
  const roles = (src: string, re: RegExp) => JSON.stringify([...(src.match(re)![1].matchAll(/['"]([A-Za-z_0-9]+)['"]/g))].map(m => m[1]).sort());
  assert.equal(roles(app, /DEVICE_CHANGE_APPROVER_ROLES = new Set\(\[([^\]]+)\]/), roles(server, /APPROVER_ROLES = new Set\(\[([^\]]+)\]/));
  assert.match(app, /api\("\/api\/attendance\/device-change\/requests", null, "GET"\)/);
  assert.match(app, /api\("\/api\/attendance\/device-change\/decide", \{ requestId: request\.id, decision: button\.dataset\.deviceDecision \}\)/);
  assert.match(app, /window\.confirm\(message\)/);
});

const PHONE_C = 'phone_c_'.padEnd(48, 'c');
const at = (min: number) => new Date(Date.UTC(2026, 11, 6, 1, min)).toISOString();

function teamWithRequests() {
  const pin = auth.pinHash('482913');
  const db = {
    users: [
      {id: 'boss', code: 'SCD001', name: 'Boss', role: 'Executive', status: 'Active'},
      {id: 'a', code: 'SCD010', name: 'Driver A', role: 'Driver', status: 'Active', pinHash: pin},
      {id: 'b', code: 'SCD020', name: 'Loader B', role: 'Employee', status: 'Active', pinHash: pin},
      {id: 'c', code: 'SCD030', name: 'Loader C', role: 'Employee', status: 'Active', pinHash: pin},
    ],
    hr: {employeeProfiles: {a: {department: 'ขนส่ง'}, b: {department: 'คลังสินค้า WH3'}}},
    attendanceDeviceBindings: [] as unknown[],
  };
  const login = (code: string, token: string, minute: number) => { try { auth.authenticate(db, {login: code, pin: '482913', deviceToken: token, deviceLabel: token.slice(0, 7), at: at(minute)}); } catch { /* request created */ } };
  login('SCD010', PHONE_A, 0); login('SCD010', PHONE_B, 1); login('SCD010', PHONE_C, 2);
  login('SCD020', PHONE_B.replace('b', 'x'), 0); login('SCD020', PHONE_C.replace('c', 'y'), 3);
  login('SCD030', PHONE_A.replace('a', 'z'), 0); login('SCD030', PHONE_C, 4);
  return db;
}

test('each request says which department the person is in, for the filter', () => {
  const db = teamWithRequests();
  const byCode = Object.fromEntries(auth.listRequests(db, db.users[0]).map((r: {userCode: string; department: string}) => [r.userCode, r.department]));
  assert.equal(byCode.SCD010, 'ขนส่ง');
  assert.equal(byCode.SCD020, 'คลังสินค้า WH3');
  assert.equal(byCode.SCD030, 'ไม่ระบุแผนก');
});

test('approving many at once saves them together, keeps each person on their newest phone, and reports what failed', () => {
  const db = teamWithRequests();
  const pending = auth.listRequests(db, db.users[0]);
  assert.equal(pending.length, 4, 'Driver A has two pending phones, B and C one each');
  const result = auth.decideRequests(db, db.users[0], [...pending].sort((x: {userCode: string}, y: {userCode: string}) => x.userCode.localeCompare(y.userCode)).map((r: {id: string}) => r.id), 'Approved', '', at(10));
  assert.equal(auth.listRequests(db, db.users[0]).length, 1, "the failed one stays waiting so it can be looked at");
  const approved = result.done.filter((r: {status: string}) => r.status === 'Approved');
  assert.equal(approved.length, 2);
  assert.equal(result.done.filter((r: {status: string}) => r.status === 'Rejected').length, 1, "Driver A's older phone is closed");
  assert.equal(result.failed.length, 1, "Loader C asked for the same phone Driver A just got");
  assert.match(result.failed[0].error, /ถูกผูกกับพนักงานอื่น/);
  assert.equal(auth.authenticate(db, {login: 'SCD010', pin: '482913', deviceToken: PHONE_C, at: at(11)}).user.id, 'a');
  assert.throws(() => auth.decideRequests(db, db.users[1], ['x'], 'Approved', '', at(12)), /ไม่มีสิทธิ์/);
  assert.throws(() => auth.decideRequests(db, db.users[0], [], 'Approved', '', at(12)), /ยังไม่ได้เลือก/);
});

test('the web panel has a department filter, tick boxes and bulk buttons that call the one-save endpoint', () => {
  const app = read('public/legacy/app.js');
  const api = read('src/server/legacy-api.cjs');
  assert.match(app, /id="deviceChangeDept"/);
  assert.match(app, /data-device-pick-all/);
  assert.match(app, /data-device-bulk="Approved"/);
  assert.match(app, /api\("\/api\/attendance\/device-change\/decide-many", \{ requestIds: chosen\.map\(item => item\.id\), decision: button\.dataset\.deviceBulk \}\)/);
  assert.match(api, /pathname === "\/api\/attendance\/device-change\/decide-many"[\s\S]{0,200}attendanceDeviceAuth\.decideRequests\(/);
  assert.match(read('src/server/staff-access.cjs'), /'\/api\/attendance\/device-change\/decide-many'/);
});
