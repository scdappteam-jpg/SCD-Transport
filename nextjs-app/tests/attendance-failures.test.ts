import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const fails = createRequire(import.meta.url)('../src/server/attendance-failures.cjs');

const db = () => ({ users: [{ id: 'u1', code: 'SCD005', role: 'WH_Staff' }], attendanceFailures: [] as { reason: string; source: string }[] });

test('server refusals get a plain reason', () => {
  assert.equal(fails.serverReason(403, '', 'อยู่นอกจุดลงเวลาที่กำหนด หรือยังไม่ได้กำหนดจุด'), 'outside');
  assert.equal(fails.serverReason(428, 'DEVICE_REAUTH_REQUIRED', 'กรุณายืนยัน PIN'), 'device');
  assert.equal(fails.serverReason(422, 'LIVE_PHOTO_REQUIRED', 'รูปเช็คเอาท์ถ่ายไว้นานเกิน 10 นาที'), 'photo');
  assert.equal(fails.serverReason(404, '', 'ไม่พบการเช็คอินที่ยังไม่เช็คเอาต์'), 'no_open');
  assert.equal(fails.serverReason(500, '', 'boom'), 'network');
});

test('phone problems get a plain reason, LINE first', () => {
  assert.equal(fails.clientReason('camera', 'NotAllowedError', 'line', ''), 'inapp');
  assert.equal(fails.clientReason('camera', 'NotAllowedError', '', ''), 'camera_denied');
  assert.equal(fails.clientReason('camera', 'NotReadableError', '', ''), 'camera_busy');
  assert.equal(fails.clientReason('camera', '', '', 'CANCELLED'), 'camera_cancelled');
  assert.equal(fails.clientReason('geofence', '', '', ''), 'outside');
  assert.equal(fails.clientReason('gps', '', '', ''), 'gps');
});

test('records keep no photo or coordinates, and one phone cannot flood the log', () => {
  const d = db();
  const row = fails.recordServer(d, { userId: 'u1', kind: 'checkout', status: 403, message: 'อยู่นอกจุดลงเวลา', at: '2026-12-09T10:00:00Z' });
  assert.equal(row.reason, 'outside');
  assert.ok(!('photo' in row) && !('gpsLat' in row));
  assert.equal(fails.recordServer(d, { userId: 'nobody', kind: 'checkout', status: 403 }), null);
  for (let i = 0; i < 35; i++) fails.recordClient(d, { id: 'u1' }, { kind: 'checkin', stage: 'camera', errorName: 'NotAllowedError', photo: 'x' }, '2026-12-09T10:0' + (i % 10) + ':00Z');
  assert.equal(d.attendanceFailures.filter(r => r.source === 'phone').length, 30);
  assert.throws(() => fails.recordClient(d, null, { kind: 'checkin', stage: 'camera' }), /เข้าสู่ระบบ/);
});

test('list uses Bangkok dates and labels', () => {
  const d = db();
  fails.recordServer(d, { userId: 'u1', kind: 'checkin', status: 403, message: 'นอกพื้นที่', at: '2026-12-08T18:30:00Z' });
  const rows = fails.list(d, d.attendanceFailures, { from: '2026-12-09', to: '2026-12-09' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, '2026-12-09');
  assert.equal(rows[0].reasonLabel, 'อยู่นอกพื้นที่ลงเวลา');
});

test('phone reports camera/GPS failures; HR report has the failure view', () => {
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /reportAttFailure\("checkin", stage, err\)/);
  assert.match(mobile, /reportAttFailure\("checkout", stage, err\)/);
  const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
  assert.match(app, /<option value="attfail"/);
  const access = readFileSync(new URL('../src/server/staff-access.cjs', import.meta.url), 'utf8');
  assert.match(access, /'\/api\/attendance\/client-failure'/);
});
