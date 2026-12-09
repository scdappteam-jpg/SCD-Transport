import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const shift = require('../src/server/attendance-shift.cjs');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const mobileHtml = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
const security = readFileSync(new URL('../src/server/hr-security.cjs', import.meta.url), 'utf8');

const dbWith = (shifts: unknown[]) => ({ hr: { settings: { attendance: { shifts } } } });
const day = { id: 'SHIFT-day', name: 'กะเช้า', start: '08:00', end: '17:00' };
const night = { id: 'SHIFT-night', name: 'กะดึก', start: '19:00', end: '07:00' };

test('shift list: names and HH:MM times are checked, overnight is detected, ids stay', () => {
    const list = shift.cleanShifts([day, { name: 'กะดึก', start: '19:00', end: '07:00' }], { newId: () => 'SHIFT-new' });
    assert.deepEqual(list.map((s: { id: string; overnight: boolean }) => [s.id, s.overnight]), [['SHIFT-day', false], ['SHIFT-new', true]]);
    assert.throws(() => shift.cleanShifts([{ name: '', start: '08:00', end: '17:00' }]), /ใส่ชื่อกะ/);
    assert.throws(() => shift.cleanShifts([{ name: 'x', start: '8:00', end: '17:00' }]), /ชช:นน/);
    assert.throws(() => shift.cleanShifts([{ name: 'x', start: '08:00', end: '08:00' }]), /ไม่เท่ากัน/);
    assert.throws(() => shift.cleanShifts([day, { ...day, id: '' }]), /ซ้ำกัน/);
    assert.deepEqual(shift.cleanShifts([]), [], 'all shifts can be removed');
});

test('check-in needs a shift only once an active shift exists', () => {
    const at = '2026-12-09T01:10:00.000Z'; // 08:10 Bangkok
    assert.equal(shift.shiftForCheckIn(dbWith([]), '', at), null, 'no shifts set up: check-in as before');
    assert.equal(shift.shiftForCheckIn(dbWith([{ ...day, active: false }]), '', at), null);
    assert.throws(() => shift.shiftForCheckIn(dbWith([day]), '', at), (e: { code?: string }) => e.code === 'SHIFT_REQUIRED');
    assert.throws(() => shift.shiftForCheckIn(dbWith([day]), 'SHIFT-unknown', at), /เลือกกะ/);
    assert.equal(shift.shiftForCheckIn(dbWith([day]), '', at, { simulation: true }), null);
    assert.equal(shift.shiftForCheckIn(dbWith([day]), '', at, { role: 'Driver' }), null, 'drivers never pick a shift');
    assert.deepEqual(shift.shiftsFor(dbWith([day]), { role: 'Driver' }), []);
    assert.equal(shift.shiftsFor(dbWith([day]), { role: 'WH_Staff' }).length, 1);
    const fields = shift.shiftForCheckIn(dbWith([day, night]), 'SHIFT-day', at);
    assert.equal(fields.shiftName, 'กะเช้า');
    assert.equal(fields.shiftLateMinutes, 10);
    assert.equal(fields.shiftStartAt, '2026-12-09T01:00:00.000Z');
    assert.equal(fields.shiftEndAt, '2026-12-09T10:00:00.000Z');
});

test('night shift schedule: early, late and after-midnight check-ins', () => {
    const early = shift.schedule(night, '2026-12-08T11:45:00.000Z'); // 18:45
    assert.equal(early.lateMinutes, 0);
    assert.equal(early.startAt, '2026-12-08T12:00:00.000Z');
    assert.equal(early.endAt, '2026-12-09T00:00:00.000Z', 'ends 07:00 next day');
    const late = shift.schedule({ ...night, start: '22:00', end: '06:00' }, '2026-12-08T17:10:00.000Z'); // 00:10 on 9 Dec
    assert.equal(late.startAt, '2026-12-08T15:00:00.000Z', 'the 22:00 start of the evening before');
    assert.equal(late.lateMinutes, 130);
});

test('clean-up closes old open check-ins without a time and removes listed records', () => {
    const db = { hr: {}, attendance: [
        { id: 'A', userId: 'u1', date: '2026-12-05', checkInTime: '2026-12-05T01:00:00Z', checkOutTime: null },
        { id: 'B', userId: 'u2', date: '2026-12-08', checkInTime: '2026-12-08T12:00:00Z', checkOutTime: '2026-12-09T00:00:00Z' },
        { id: 'C', userId: 'u3', date: '2026-12-08', checkInTime: '2026-12-08T12:00:00Z', checkOutTime: null, isSimulation: true },
        { id: 'D', userId: 'u4', date: '2026-12-09', checkInTime: '2026-12-08T23:00:00Z', checkOutTime: null },
        { id: 'E', userId: 'u5', date: '2026-12-09', checkInTime: '2026-12-08T22:00:00Z', checkOutTime: '2026-12-08T22:00:30Z' }
    ] };
    const plan = shift.cleanup(db, { closeBefore: '2026-12-09', removeIds: ['E'], reason: 'ปิดรายการค้าง' }, { apply: false });
    assert.deepEqual(plan.close.map((r: { id: string }) => r.id), ['A']);
    assert.deepEqual(plan.remove.map((r: { id: string }) => r.id), ['E']);
    assert.equal(db.attendance.length, 5, 'preview changes nothing');
    shift.cleanup(db, { closeBefore: '2026-12-09', removeIds: ['E'], reason: 'ปิดรายการค้าง' }, { actor: { id: 'admin' }, at: '2026-12-09T05:00:00Z', apply: true });
    const a = db.attendance.find(r => r.id === 'A') as Record<string, unknown>;
    assert.equal(a.missingCheckOut, true);
    assert.equal(a.checkOutTime, null, 'no invented check-out time');
    assert.equal(a.autoClosedBy, 'admin');
    assert.deepEqual(db.attendance.map(r => r.id), ['A', 'B', 'C', 'D']);
    assert.equal((db.hr as { removedAttendance: { record: { id: string }; reason: string }[] }).removedAttendance[0].record.id, 'E');
    assert.equal(shift.isOpen(a), false, 'a closed record no longer counts as open');
    assert.throws(() => shift.cleanup(db, { closeBefore: '2026-12-09', reason: '' }), /เหตุผล/);
    assert.throws(() => shift.cleanup(db, { closeBefore: '2026-12-09', removeIds: ['C'], reason: 'x' }), /ข้อมูลจำลอง/);
});

test('server, phone and desktop are wired', () => {
    assert.match(api, /pathname === "\/api\/hr\/attendance-shifts"/);
    assert.match(api, /pathname === "\/api\/hr\/attendance-cleanup"[\s\S]{0,300}actor\.role !== "Admin"/, 'clean-up is Admin only');
    assert.match(api, /attendanceShift\.shiftForCheckIn\(db, payload\.shiftId, nowIso\(\), \{ simulation: isSimulation, role: user\.role \}\)/);
    assert.match(api, /shifts: attendanceShift\.shiftsFor\(db, sessionUser\(db, req\)\)/);
    assert.match(security, /'\/api\/hr\/attendance-shifts', '\/api\/hr\/attendance-cleanup'/);
    assert.match(mobileHtml, /<fieldset id="attShiftPicker" class="att-shift-picker" data-no-i18n hidden>/);
    assert.match(mobile, /เลือกกะที่เข้าทำงานก่อนเช็คอิน/);
    assert.match(mobile, /shiftId: attState\.shiftId \|\| undefined/);
    assert.match(app, /api\("\/api\/hr\/attendance-shifts"/);
    assert.match(app, /ไม่ได้เช็คเอาต์ \(ปิดโดยระบบ\)/);
});

test('shifts carry a team, and the phone groups the picker by team', () => {
  const s = shift.cleanShifts([{ name: 'WH กะ1', team: ' WH ', start: '09:00', end: '18:00' }, { name: 'BFS', start: '08:30', end: '17:30' }]);
  assert.equal(s[0].team, 'WH');
  assert.equal(s[1].team, '');
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /class="att-shift-team"/);
  assert.match(mobile, /class="att-shift-chip"/);
  const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
  assert.match(app, /hr-shift-team/);
});

test('HR report summarises which shift each person picked, most often first', () => {
  const src = app.slice(app.indexOf('function hrShiftSummaryRows()'), app.indexOf('var HR_SHIFT_HEAD'));
  const state: { attendanceAll: unknown[] } = { attendanceAll: [] };
  const emps = [{ id: 'u1', code: 'SCD900', name: 'A' }, { id: 'u2', code: 'SCD901', name: 'B' }];
  const run = new Function('state', 'hrReportEmployees', 'hrInRange', 'hrDeptOf', src + '; return hrShiftSummaryRows();');
  const rec = (userId: string, shiftName: string | null, late = 0, extra = {}) => ({ userId, date: '2026-12-10', shiftName, shiftStart: '09:00', shiftEnd: '18:00', shiftLateMinutes: late, ...extra });
  state.attendanceAll = [
    rec('u1', 'WH กะ1'), rec('u1', 'WH กะ1', 10), rec('u1', 'WH กะ1'), rec('u1', 'Inter เช้า', 20),
    rec('u2', null), rec('u2', 'BFS', 0, { isSimulation: true }), rec('x', 'WH กะ1'),
  ];
  const rows = run(state, () => emps, () => true, () => 'WH3');
  const a = rows.find((r: { code: string }) => r.code === 'SCD900');
  assert.equal(a.total, 4);
  assert.equal(a.top, 'WH กะ1 09:00–18:00');
  assert.equal(a.topShare, 75);
  assert.equal(a.others, 'Inter เช้า 09:00–18:00 (1)');
  assert.equal(a.late, 2);
  assert.equal(a.avgLate, 15);
  const b = rows.find((r: { code: string }) => r.code === 'SCD901');
  assert.deepEqual([b.total, b.noShift, b.top, b.topShare], [1, 1, '', null], 'simulations ignored; no-shift counted');
  assert.equal(rows.length, 2, 'people outside the report are left out');
  assert.match(app, /<option value="shifts"[^>]*>สรุปกะที่เลือก \(รายคน\)/);
});
