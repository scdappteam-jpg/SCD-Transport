import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const auth = require('../src/server/attendance-device-auth.cjs');
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the device-change approval flow is gone from server, attendance page and admin web', () => {
  const server = read('src/server/attendance-device-auth.cjs');
  const api = read('src/server/legacy-api.cjs');
  const page = read('src/app/attendance-auth/page.tsx');
  const app = read('public/legacy/app.js');
  for (const name of ['listRequests', 'decideRequest', 'decideRequests']) assert.equal(name in auth, false, `${name} removed`);
  assert.doesNotMatch(server, /DEVICE_CHANGE_APPROVAL_REQUIRED|DEVICE_ALREADY_BOUND/);
  assert.doesNotMatch(api, /\/api\/attendance\/device-change\//);
  assert.doesNotMatch(page, /device-change|รอหัวหน้าหรือ Admin อนุมัติ/);
  assert.doesNotMatch(app, /device-change\/decide|data-device-bulk/);
  assert.doesNotMatch(read('src/server/staff-access.cjs'), /device-change/);
});

test('the admin web shows the device log to the same roles the server accepts', () => {
  const html = read('public/legacy/index.html');
  const app = read('public/legacy/app.js');
  const server = read('src/server/attendance-device-auth.cjs');
  assert.match(html, /id="deviceChangePanel"[\s\S]*ประวัติอุปกรณ์ลงเวลา[\s\S]*id="deviceChangeList"/);
  assert.match(html, /app\.js\?v=[^"]*devicechange=20261208-log[^"]*"/);
  const roles = (src: string, re: RegExp) => JSON.stringify([...(src.match(re)![1].matchAll(/['"]([A-Za-z_0-9]+)['"]/g))].map(m => m[1]).sort());
  assert.equal(roles(app, /DEVICE_LOG_ROLES = new Set\(\[([^\]]+)\]/), roles(server, /DEVICE_LOG_ROLES = new Set\(\[([^\]]+)\]/));
  assert.match(app, /api\("\/api\/attendance\/device-events", null, "GET"\)/);
  assert.match(read('src/server/legacy-api.cjs'), /pathname === "\/api\/attendance\/device-events"[\s\S]{0,120}attendanceDeviceAuth\.listDeviceEvents\(/);
  assert.match(read('src/server/staff-access.cjs'), /'\/api\/attendance\/device-events'/);
});

test('a shared phone sign-in notifies the first approvers and Admins once a day, never the person', () => {
  const api = read('src/server/legacy-api.cjs');
  assert.match(api, /if\(result\.sharedWith\.length\)notifySharedDevice\(db,user,result\.sharedWith,nowIso\(\)\);/);
  const body = api.slice(api.indexOf('function notifySharedDevice('), api.indexOf('function notifyHrApprover('));
  assert.match(body, /DEVSHARE-\$\{user\.id\}-\$\{bangkokDate\(at\)\}/);
  assert.match(body, /hrSecurity\.approvalRecipients\(db, user\.id\)/);
  assert.match(body, /item\.role === "Admin"/);
  assert.match(body, /recipients\.delete\(user\.id\)/);
});
