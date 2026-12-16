import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const shift = require('../src/server/attendance-shift.cjs');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');

// 07:20 Bangkok on 15 Dec = 00:20 UTC.  "Now" is 07:40 Bangkok on 16 Dec.
const now = Date.parse('2026-12-16T00:40:00.000Z');
const forgot = { id: 'A1', userId: 'u1', date: '2026-12-15', checkInTime: '2026-12-15T00:20:00.000Z' };
const today = { id: 'A2', userId: 'u1', date: '2026-12-16', checkInTime: '2026-12-16T00:06:00.000Z' };

test('a day checked in but never checked out shows once the window has passed', () => {
    assert.deepEqual(shift.missedCheckOuts([forgot, today], [], 'u1', { nowMs: now }),
        [{ id: 'A1', date: '2026-12-15', checkInTime: forgot.checkInTime, closedBySystem: false }]);
});

test('an overnight shift still inside its 18-hour window is not missed', () => {
    const night = { id: 'N1', userId: 'u1', date: '2026-12-15', checkInTime: '2026-12-15T12:00:00.000Z' };
    assert.deepEqual(shift.missedCheckOuts([night], [], 'u1', { nowMs: now }), []);
});

test('checked-out days, other people, test check-ins and very old days are left out', () => {
    const records = [
        { ...forgot, checkOutTime: '2026-12-15T09:00:00.000Z' },
        { ...forgot, id: 'B', userId: 'u2' },
        { ...forgot, id: 'S', isSimulation: true },
        { ...forgot, id: 'OLD', date: '2026-10-01', checkInTime: '2026-10-01T00:20:00.000Z' }
    ];
    assert.deepEqual(shift.missedCheckOuts(records, [], 'u1', { nowMs: now }), []);
});

test('a day Admin closed without check-out still needs a fix', () => {
    const [row] = shift.missedCheckOuts([{ ...forgot, missingCheckOut: true }], [], 'u1', { nowMs: now });
    assert.equal(row.closedBySystem, true);
});

test('a waiting or approved fix request hides the day; a rejected one does not', () => {
    const ask = (status: string) => [{ employeeId: 'u1', targetDate: '2026-12-15', status }];
    assert.deepEqual(shift.missedCheckOuts([forgot], ask('pendingLead'), 'u1', { nowMs: now }), []);
    assert.deepEqual(shift.missedCheckOuts([forgot], ask('approved'), 'u1', { nowMs: now }), []);
    assert.equal(shift.missedCheckOuts([forgot], ask('rejected'), 'u1', { nowMs: now }).length, 1);
});

test('the phone gets the list and warns with a fix button', () => {
    assert.match(api, /myMissedCheckOut: viewer \? attendanceShift\.missedCheckOuts\(/);
    assert.match(mobile, /attState\.missedOut = Array\.isArray\(res\.myMissedCheckOut\)/);
    assert.match(mobile, /function attFixMissed\(date\) \{\s*mhrFix\.missed = "checkOut";/);
    assert.doesNotMatch(mobile, /r\.missingCheckOut \? "ไม่ได้เช็คเอาต์" : "ทำงานอยู่"/);
});
