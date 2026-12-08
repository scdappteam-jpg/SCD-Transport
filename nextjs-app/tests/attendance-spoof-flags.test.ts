import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const spoof = require('../src/server/attendance-spoof-flags.cjs');

type Rec = Record<string, any>;
const base = (over: Rec): Rec => ({ id: 'R' + Math.random(), userId: 'u1', role: 'WH_Staff', date: '2026-12-04', checkInTime: '2026-12-04T01:00:00Z', checkInLat: 13.704709288547605, checkInLon: 100.7511589438108, checkInDistanceMeters: 37, locationTrail: [], ...over });
const flags = (record: Rec, all: Rec[]) => spoof.flagsFor(record, spoof.index(all));

test('a normal fix has no flags', () => {
    const r = base({});
    assert.deepEqual(flags(r, [r]), []);
});

test('typed coordinates (4 decimals or fewer) is the strong sign', () => {
    const r = base({ checkInLat: 13.704796, checkInLon: 100.751 });
    assert.deepEqual(flags(r, [r]), ['typed_coords']);
    assert.ok(spoof.HIGH.has('typed_coords'));
});

test('the exact same fix on another day or from another person is flagged (weak sign)', () => {
    const a = base({ id: 'A' }), b = base({ id: 'B', date: '2026-12-05' }), c = base({ id: 'C', userId: 'u2' });
    assert.deepEqual(flags(b, [a, b]), ['repeat_fix']);
    assert.deepEqual(flags(c, [a, c]), ['shared_fix']);
    assert.ok(!spoof.HIGH.has('repeat_fix'), 'indoors a phone can get the same Wi-Fi position again');
    const d = base({ id: 'D', date: '2026-12-06', checkInLat: 1.123456789, checkOutLat: 13.704709288547605, checkOutLon: 100.7511589438108 });
    assert.deepEqual(flags(a, [a, d]).includes('repeat_fix'), true, 'a check-out on another day counts too');
});

test('a day of pings on one point and a fix on the centre are flagged', () => {
    const point = { latitude: 13.704709288547605, longitude: 100.7511589438108 };
    assert.deepEqual(flags(base({ locationTrail: [point, point, point] }), []), ['static_trail']);
    assert.deepEqual(flags(base({ checkInDistanceMeters: 0 }), []), ['exact_center']);
});

test('drivers and SIT check-ins are never flagged', () => {
    assert.deepEqual(flags(base({ role: 'Driver', checkInLon: 100.751 }), []), []);
    assert.deepEqual(flags(base({ isSimulation: true, checkInLon: 100.751 }), []), []);
});

test('list and review: reviewers only, a "fake" mark needs evidence', () => {
    const r = base({ id: 'X', checkInLon: 100.751, date: new Date().toISOString().slice(0, 10) });
    const db: Rec = { users: [{ id: 'u1', code: 'SCD1', name: 'One', role: 'WH_Staff' }, { id: 'a', role: 'Admin' }], attendance: [r], hr: {} };
    const admin = { id: 'a', role: 'Admin' };
    const items = spoof.list(db, admin, { days: 60 });
    assert.equal(items.length, 1);
    assert.deepEqual(items[0].labels, ['พิกัดสั้นผิดปกติ (พิมพ์เอง)']);
    assert.throws(() => spoof.list(db, { id: 'u1', role: 'WH_Staff' }), /ไม่มีสิทธิ์/);
    assert.throws(() => spoof.review(db, admin, { recordId: 'X', result: 'fake', note: '' }, 'T'), /ระบุหลักฐาน/);
    spoof.review(db, admin, { recordId: 'X', result: 'fake', note: 'พื้นหลังเป็นบ้าน' }, 'T');
    assert.equal(r.spoofReview.result, 'fake');
    assert.equal(spoof.list(db, admin)[0].review.result, 'fake');
});

test('wiring: check-in stores flags, routes, Telegram group, camera hint', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /record\.spoofFlags = isSimulation \? \[\] : attendanceSpoof\.forNewCheckIn\(db, record\)/);
    assert.ok(api.includes('"/api/attendance/suspicious"') && api.includes('"/api/attendance/suspicious/review"'));
    assert.equal(require('../src/server/telegram-notify.cjs').categoryOf('Attendance-Suspicious'), 'people');
    const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
    assert.match(mobile, /ต้องถ่ายให้เห็นหน้าคุณ และเห็นหน้าคลังด้านหลังเท่านั้น/);
    assert.match(mobile, /hint: attSelfieHint\(user, title\)/);
    assert.match(readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8'), /id="spoofPanel"/);
});
