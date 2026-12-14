// Overtime at check-out: when someone checks out well after their shift's
// planned end and no OT request covers that time, the phone offers a one-tap
// OT request (shift end → now) with a reason before checking out.
"use strict";

const ACTIVE = new Set(["pendingLead", "pendingExecutive", "approved", "done"]);
const MIN_OVERTIME_MINUTES = 30;
const DEFAULT_SHIFT_MS = 9 * 60 * 60 * 1000;
const REASONS = ["งานยังไม่เสร็จ / ต้องเคลียร์งานให้ทัน", "ของเข้าคลังช้า / ไฟลท์ดีเลย์", "หัวหน้าสั่งให้อยู่ต่อ", "คนไม่พอ / ช่วยงานทีมอื่น"];

function bangkokParts(ms) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map(p => [p.type, p.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function otWindow(ot) {
    const start = Date.parse(`${ot.date}T${ot.startTime}:00+07:00`);
    const [sh, sm] = String(ot.startTime || "").split(":").map(Number), [eh, em] = String(ot.endTime || "").split(":").map(Number);
    if (!Number.isFinite(start) || ![sh, sm, eh, em].every(Number.isFinite)) return null;
    return { start, end: start + ((((eh * 60 + em) - (sh * 60 + sm)) + 1440) % 1440 || 1440) * 60000 };
}

// Planned end of the shift; pushed later by an active OT request that starts at
// or near that end. `fallback` uses check-in + 9 h when no shift was picked.
function coveredEndMs(db, record, { fallback = false } = {}) {
    let end = Date.parse(record?.shiftEndAt || "");
    if (!Number.isFinite(end) && fallback) end = Date.parse(record?.checkInTime || "") + DEFAULT_SHIFT_MS;
    if (!Number.isFinite(end)) return NaN;
    const windows = (db?.hr?.otRequests || []).filter(ot => ot.employeeId === record.userId && ACTIVE.has(ot.status)).map(otWindow).filter(Boolean).sort((a, b) => a.start - b.start);
    for (const w of windows) if (w.start <= end + 60 * 60000 && w.end > end) end = w.end;
    return end;
}

// What the phone offers before check-out, or null when there is nothing to ask.
function suggestion(db, record, nowMs) {
    if (!record || record.checkOutTime || record.isSimulation === true) return null;
    const planned = Date.parse(record.shiftEndAt || "");
    if (!Number.isFinite(planned)) return null; // drivers and no-shift check-ins are not asked
    const from = coveredEndMs(db, record);
    const minutes = Math.floor((nowMs - from) / 60000);
    if (minutes < MIN_OVERTIME_MINUTES) return null;
    const start = bangkokParts(from), end = bangkokParts(nowMs);
    return { date: start.date, startTime: start.time, endTime: end.time, minutes, shiftEnd: bangkokParts(planned).time, reasons: REASONS };
}

module.exports = { MIN_OVERTIME_MINUTES, REASONS, coveredEndMs, suggestion, bangkokParts };
