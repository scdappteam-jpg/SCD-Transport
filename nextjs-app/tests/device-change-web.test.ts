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
  assert.match(html, /app\.js\?v=[^"]*devicechange=20261205"/);
  const roles = (src: string, re: RegExp) => JSON.stringify([...(src.match(re)![1].matchAll(/['"]([A-Za-z_0-9]+)['"]/g))].map(m => m[1]).sort());
  assert.equal(roles(app, /DEVICE_CHANGE_APPROVER_ROLES = new Set\(\[([^\]]+)\]/), roles(server, /APPROVER_ROLES = new Set\(\[([^\]]+)\]/));
  assert.match(app, /api\("\/api\/attendance\/device-change\/requests", null, "GET"\)/);
  assert.match(app, /api\("\/api\/attendance\/device-change\/decide", \{ requestId: request\.id, decision: button\.dataset\.deviceDecision \}\)/);
  assert.match(app, /window\.confirm\(message\)/);
});
