'use strict';

// A check-in belongs to the Bangkok date it was made on (record.date), but a
// night shift ends on the next date.  These helpers find a shift that is still
// open across midnight, so a 19:00 check-in can be checked out at 07:00.

const TZ = 'Asia/Bangkok';
// Longest a shift may stay open and still be checked out.  A 12-hour night
// shift plus late overtime fits; a check-in forgotten for a full day does not.
const OPEN_SHIFT_MAX_MS = 18 * 60 * 60 * 1000;

function bangkokDate(ms = Date.now()) {
    return new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });
}

function sameKind(record, isSimulation) {
    return isSimulation ? record.isSimulation === true : record.isSimulation !== true;
}

// Still waiting for a check-out (closed-without-check-out records are not).
function isOpen(record) {
    return Boolean(record && !record.checkOutTime && !record.missingCheckOut);
}

function isOpenWithinWindow(record, nowMs) {
    if (!isOpen(record)) return false;
    const age = nowMs - Date.parse(record.checkInTime || '');
    return Number.isFinite(age) && age >= 0 && age < OPEN_SHIFT_MAX_MS;
}

// The record a check-out should close: today's open check-in, otherwise the
// latest check-in from an earlier date that is still inside the window.
function openShift(records, userId, { nowMs = Date.now(), isSimulation = false } = {}) {
    const today = bangkokDate(nowMs);
    const mine = (records || []).filter(r => r && r.userId === userId && isOpen(r) && sameKind(r, isSimulation));
    const todays = mine.find(r => r.date === today);
    if (todays) return todays;
    return mine.filter(r => isOpenWithinWindow(r, nowMs))
        .sort((a, b) => String(a.checkInTime || '').localeCompare(String(b.checkInTime || '')))
        .at(-1) || null;
}

// True for a record dated today, or an earlier shift still open in the window.
function isCurrent(record, nowMs = Date.now()) {
    if (!record) return false;
    const today = bangkokDate(nowMs);
    return record.date === today || (record.date < today && isOpenWithinWindow(record, nowMs));
}

// Records the phone and dashboards treat as "today": everything dated today
// plus shifts from earlier dates that are still open inside the window.
function todayRecords(records, nowMs = Date.now()) {
    return (records || []).filter(r => isCurrent(r, nowMs));
}

function fail(message, statusCode = 422, code = '') {
    throw Object.assign(new Error(message), { statusCode, code });
}

// ---- Work shifts (Admin defines them; staff pick one at check-in) ----

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_SHIFTS = 20;
const minutesOf = value => { const m = TIME.exec(value); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

function shifts(db) {
    const list = db?.hr?.settings?.attendance?.shifts;
    return Array.isArray(list) ? list : [];
}

function activeShifts(db) {
    return shifts(db).filter(shift => shift && shift.active !== false);
}

// Validate the full list sent from the settings page. Ids stay stable so
// old check-ins keep pointing at the shift they were made under.
function cleanShifts(input, { newId } = {}) {
    if (!Array.isArray(input)) fail('รายการกะไม่ถูกต้อง');
    if (input.length > MAX_SHIFTS) fail(`ตั้งกะได้ไม่เกิน ${MAX_SHIFTS} กะ`);
    const seenIds = new Set(), seenNames = new Set();
    return input.map((raw, index) => {
        const row = `กะที่ ${index + 1}`;
        const name = String(raw?.name || '').trim().slice(0, 60);
        const start = String(raw?.start || '').trim();
        const end = String(raw?.end || '').trim();
        if (!name) fail(`${row}: ใส่ชื่อกะ`);
        if (!TIME.test(start) || !TIME.test(end)) fail(`${row} (${name}): เวลาเข้าและเวลาออกต้องเป็น ชช:นน เช่น 08:00`);
        if (start === end) fail(`${row} (${name}): เวลาเข้ากับเวลาออกต้องไม่เท่ากัน`);
        if (seenNames.has(name.toLowerCase())) fail(`ชื่อกะ "${name}" ซ้ำกัน`);
        seenNames.add(name.toLowerCase());
        let id = String(raw?.id || '').trim();
        if (!/^SHIFT-[A-Za-z0-9-]{1,40}$/.test(id) || seenIds.has(id)) id = newId ? newId() : `SHIFT-${Date.now()}-${index}`;
        seenIds.add(id);
        const team = String(raw?.team || '').trim().slice(0, 40);
        return { id, name, team, start, end, overnight: minutesOf(end) <= minutesOf(start), active: raw?.active !== false };
    });
}

// Scheduled start/end around the check-in: the start nearest to it, so a
// 19:00 shift checked into at 18:45 or 19:20 is on the same day, and a 22:00
// shift checked into at 00:10 is the one that began the evening before.
function schedule(shift, checkInIso) {
    const at = Date.parse(checkInIso);
    const day = bangkokDate(at);
    const startAt = offsetDays => Date.parse(`${day}T${shift.start}:00+07:00`) + offsetDays * 864e5;
    const start = [-1, 0, 1].map(startAt).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    let duration = minutesOf(shift.end) - minutesOf(shift.start);
    if (duration <= 0) duration += 24 * 60;
    return { startAt: new Date(start).toISOString(), endAt: new Date(start + duration * 60000).toISOString(), lateMinutes: Math.max(0, Math.floor((at - start) / 60000)) };
}

// Drivers work by trip, not by shift: they never pick one.
const NO_SHIFT_ROLES = new Set(['Driver']);

// The shifts a person is offered at check-in.
function shiftsFor(db, user) {
    return user && NO_SHIFT_ROLES.has(user.role) ? [] : activeShifts(db);
}

// The shift fields stored on a check-in. Required once Admin has set up at
// least one active shift; with none set up check-in works as before.
function shiftForCheckIn(db, shiftId, checkInIso, { simulation = false, role = '' } = {}) {
    const list = shiftsFor(db, { role });
    if (simulation || !list.length) return null;
    const shift = list.find(item => item.id === String(shiftId || ''));
    if (!shift) fail('เลือกกะที่เข้าทำงานก่อนเช็คอิน', 422, 'SHIFT_REQUIRED');
    const planned = schedule(shift, checkInIso);
    return { shiftId: shift.id, shiftName: shift.name, shiftStart: shift.start, shiftEnd: shift.end, shiftStartAt: planned.startAt, shiftEndAt: planned.endAt, shiftLateMinutes: planned.lateMinutes };
}

// Past days this person checked in but never checked out, newest first:
// the check-out window has passed (or Admin closed the day), and no fix
// request for that date is waiting or approved.  The phone warns about them
// because after the window it only offers a new check-in.
function missedCheckOuts(records, corrections, userId, { nowMs = Date.now(), daysBack = 31, limit = 5 } = {}) {
    const today = bangkokDate(nowMs);
    const earliest = bangkokDate(nowMs - daysBack * 864e5);
    const asked = new Set((corrections || [])
        .filter(item => item && item.employeeId === userId && !['cancelled', 'rejected'].includes(item.status))
        .map(item => item.targetDate));
    return (records || [])
        .filter(r => r && r.userId === userId && r.isSimulation !== true && r.checkInTime && !r.checkOutTime)
        .filter(r => String(r.date || '') < today && String(r.date || '') >= earliest && !isCurrent(r, nowMs) && !asked.has(r.date))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .slice(0, limit)
        .map(r => ({ id: r.id, date: r.date, checkInTime: r.checkInTime, closedBySystem: r.missingCheckOut === true }));
}

// ---- Admin clean-up of check-ins nobody checked out ----

// Plan (preview) or apply: close every real check-in dated before
// closeBefore that has no check-out, and remove the listed records.
// Closed records keep checkOutTime empty and are marked missingCheckOut so
// they count 0 hours until HR approves a correction. Removed records are
// kept in hr.removedAttendance with who/when/why.
function cleanup(db, { closeBefore, removeIds = [], reason = '' } = {}, { actor, at, apply = false } = {}) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(closeBefore || ''))) fail('ระบุวันที่ closeBefore เป็น YYYY-MM-DD');
    const why = String(reason || '').trim().slice(0, 300);
    if (!why) fail('ใส่เหตุผลการปิดรายการ');
    if (!Array.isArray(removeIds) || removeIds.length > 50) fail('removeIds ต้องเป็นรายการไม่เกิน 50 รายการ');
    const records = db.attendance || [];
    const toRemove = removeIds.map(id => {
        const record = records.find(item => item.id === id);
        if (!record) fail(`ไม่พบรายการลงเวลา ${id}`, 404);
        if (record.isSimulation === true) fail(`${id} เป็นข้อมูลจำลอง`);
        return record;
    });
    const removing = new Set(toRemove);
    const toClose = records.filter(item => !removing.has(item) && item.isSimulation !== true && item.checkInTime && isOpen(item) && String(item.date || '') < closeBefore);
    const summary = record => ({ id: record.id, userId: record.userId, date: record.date, checkInTime: record.checkInTime, checkOutTime: record.checkOutTime || null });
    const result = { close: toClose.map(summary), remove: toRemove.map(summary) };
    if (!apply) return result;
    for (const record of toClose) Object.assign(record, {
        missingCheckOut: true, status: 'no_checkout', autoClosedAt: at, autoClosedBy: actor?.id || '', autoCloseReason: why,
        locationTrackingStoppedAt: record.locationTrackingStoppedAt || at, locationTrackingStopReason: record.locationTrackingStopReason || 'closed_no_checkout'
    });
    db.hr ||= {};
    db.hr.removedAttendance ||= [];
    for (const record of toRemove) db.hr.removedAttendance.push({ record: { ...record, locationTrail: undefined }, removedAt: at, removedBy: actor?.id || '', reason: why });
    db.attendance = records.filter(item => !removing.has(item));
    return result;
}

module.exports = { OPEN_SHIFT_MAX_MS, missedCheckOuts, bangkokDate, isOpen, isOpenWithinWindow, isCurrent, openShift, todayRecords, shifts, activeShifts, shiftsFor, cleanShifts, schedule, shiftForCheckIn, cleanup };
