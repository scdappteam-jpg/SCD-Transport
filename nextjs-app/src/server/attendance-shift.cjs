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

function isOpenWithinWindow(record, nowMs) {
    if (!record || record.checkOutTime) return false;
    const age = nowMs - Date.parse(record.checkInTime || '');
    return Number.isFinite(age) && age >= 0 && age < OPEN_SHIFT_MAX_MS;
}

// The record a check-out should close: today's open check-in, otherwise the
// latest check-in from an earlier date that is still inside the window.
function openShift(records, userId, { nowMs = Date.now(), isSimulation = false } = {}) {
    const today = bangkokDate(nowMs);
    const mine = (records || []).filter(r => r && r.userId === userId && !r.checkOutTime && sameKind(r, isSimulation));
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

module.exports = { OPEN_SHIFT_MAX_MS, bangkokDate, isCurrent, openShift, todayRecords };
