import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const shift = require('../src/server/attendance-shift.cjs');
const geofence = require('../src/server/wh-geofence.cjs');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');

// 19:00 Bangkok on 8 Dec = 12:00 UTC.
const nightCheckIn = { id: 'A1', userId: 'u1', date: '2026-12-08', checkInTime: '2026-12-08T12:00:00.000Z', checkInLat: 13.7, checkInLon: 100.7 };
const at = (iso: string) => Date.parse(iso);

test('a 19:00 check-in is found for check-out at 07:00 the next morning', () => {
    const now = at('2026-12-09T00:00:00.000Z'); // 07:00 Bangkok, 9 Dec
    assert.equal(shift.bangkokDate(now), '2026-12-09');
    assert.equal(shift.openShift([nightCheckIn], 'u1', { nowMs: now }), nightCheckIn);
    assert.deepEqual(shift.todayRecords([nightCheckIn], now), [nightCheckIn], 'the phone still sees the shift as open');
});

test('a check-in left open longer than the window is not checked out', () => {
    const now = at('2026-12-09T06:00:00.000Z'); // 13:00 Bangkok, 18 h after check-in
    assert.equal(shift.openShift([nightCheckIn], 'u1', { nowMs: now }), null);
    assert.deepEqual(shift.todayRecords([nightCheckIn], now), []);
});

test('after the morning check-out the next evening is a fresh check-in', () => {
    const closed = { ...nightCheckIn, checkOutTime: '2026-12-09T00:05:00.000Z' };
    const now = at('2026-12-09T12:00:00.000Z');
    assert.equal(shift.openShift([closed], 'u1', { nowMs: now }), null);
    assert.deepEqual(shift.todayRecords([closed], now), []);
});

test('today\'s own check-in wins, and other people or simulations are ignored', () => {
    const today = { id: 'B', userId: 'u1', date: '2026-12-09', checkInTime: '2026-12-09T01:00:00.000Z' };
    const other = { ...nightCheckIn, id: 'C', userId: 'u2' };
    const sim = { ...nightCheckIn, id: 'D', isSimulation: true };
    const now = at('2026-12-09T02:00:00.000Z');
    assert.equal(shift.openShift([nightCheckIn, today], 'u1', { nowMs: now }), today);
    assert.equal(shift.openShift([other, sim], 'u1', { nowMs: now }), null);
    assert.equal(shift.openShift([sim], 'u1', { nowMs: now, isSimulation: true }), sim);
});

test('the server uses the open shift for check-out, the today list and the check-in guard', () => {
    assert.match(api, /attendanceShift\.todayRecords\(hrSecurity\.scoped\(db, sessionUser\(db, req\), db\.attendance, 'userId'\)\)/);
    assert.match(api, /\|\| attendanceShift\.openShift\(db\.attendance, userId, \{ isSimulation \}\);/, 'no second check-in while a night shift is open');
    assert.match(api, /\|\| attendanceShift\.openShift\(db\.attendance, userId, \{ isSimulation: false \}\)/, 'check-out finds the night shift');
});

test('warehouse scanning at 03:00 accepts the check-in made at 19:00', () => {
    const db = {
        attendance: [nightCheckIn],
        hr: { checkInLocations: [{ id: 'L', latitude: 13.7, longitude: 100.7 }] },
        meetingSafety: { warehouseScanGeofence: true, warehouseScanRadiusMeters: 100 }
    };
    const actor = { id: 'u1', role: 'WH_Staff' };
    assert.deepEqual(geofence.enforce(db, actor, '2026-12-08T20:00:00.000Z'), { distanceMeters: 0, radiusMeters: 100 });
    assert.throws(() => geofence.enforce({ ...db, attendance: [] }, actor, '2026-12-08T20:00:00.000Z'), /ต้องลงเวลาเข้างาน/);
});
