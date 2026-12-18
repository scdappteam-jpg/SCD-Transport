import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const rc = require('../src/server/attendance-recheckin.cjs');
const rec = (inAt: string, outAt: string | null, extra: Record<string, unknown> = {}) => ({ id: 'A', userId: 'u', date: '2026-12-17', checkInTime: inAt, checkOutTime: outAt, ...extra });

test('only completed real records under 30 minutes count as a mis-tap', () => {
    assert.equal(rc.isShort(rec('2026-12-16T20:21:31.000Z', '2026-12-16T20:21:45.000Z')), true);
    assert.equal(rc.isShort(rec('2026-12-16T20:00:00.000Z', '2026-12-16T20:29:59.000Z')), true);
    assert.equal(rc.isShort(rec('2026-12-16T20:00:00.000Z', '2026-12-16T20:30:00.000Z')), false);
    assert.equal(rc.isShort(rec('2026-12-16T20:00:00.000Z', null)), false, 'still open');
    assert.equal(rc.isShort(rec('2026-12-16T20:00:00.000Z', '2026-12-16T19:00:00.000Z')), false, 'out before in');
    assert.equal(rc.isShort(rec('2026-12-16T20:00:00.000Z', '2026-12-16T20:01:00.000Z', { isSimulation: true })), false);
    assert.equal(rc.isShort(null), false);
});

test('voiding moves the record aside with who and why', () => {
    const short = rec('2026-12-16T20:21:31.000Z', '2026-12-16T20:21:45.000Z');
    const other = { ...rec('2026-12-16T01:00:00.000Z', '2026-12-16T10:00:00.000Z'), id: 'B' };
    const db: { attendance: unknown[], attendanceVoided?: Record<string, unknown>[] } = { attendance: [short, other] };
    const v = rc.voidForRecheckin(db, short, { by: 'u', at: '2026-12-17T13:58:00.000Z' });
    assert.equal(v.id, 'A');
    assert.deepEqual(db.attendance, [other]);
    assert.equal(db.attendanceVoided?.[0].voidReason, 'short-record-recheckin');
    assert.equal(db.attendanceVoided?.[0].voidedAt, '2026-12-17T13:58:00.000Z');
    assert.equal(rc.voidForRecheckin(db, other, {}), null, 'a real shift is never voided');
    assert.deepEqual(db.attendance, [other]);
});

test('the phone uses the same 30-minute rule and reopens check-in', () => {
    const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
    assert.equal(rc.SHORT_MS, 30 * 60 * 1000);
    assert.match(mobile, /const ATT_SHORT_RECORD_MS = 30 \* 60 \* 1000;/);
    assert.doesNotMatch(mobile, /attState\.todayDone = (res\.record|record);/);
    assert.match(mobile, /setAttDayDone\(record \? null :/);
    assert.match(mobile, /เช็คอินใหม่ได้/);
    assert.match(mobile, /find\(r => r\.userId === user\?\.id && !attShortRecord\(r\)\)/, 'the home card ignores a mis-tap record too');
});
