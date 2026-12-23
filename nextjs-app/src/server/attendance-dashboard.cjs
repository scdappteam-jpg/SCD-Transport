'use strict';

// One day of attendance for the HR overview tab: who is on the roster, who
// checked in (with shift, times and lateness), and who has leave that day.
// The browser does the counting and grouping, so every number on the screen
// opens the exact list of people behind it.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ACTIVE_LEAVE = new Set(['approved', 'pendingLead', 'pendingExecutive', 'pendingHr']);

function fail(message, statusCode = 400) {
    throw Object.assign(new Error(message), { statusCode });
}

function isTestUser(user) {
    return user.role === 'Admin' || user.isTestAccount === true || /^SIT/i.test(String(user.code || ''));
}

function keysOf(user) {
    return [user.id, user.code, user.employeeId, ...(Array.isArray(user.loginAliases) ? user.loginAliases : [])]
        .map(value => String(value || '').trim()).filter(Boolean);
}

function profileOf(db, user) {
    const profiles = db.hr?.employeeProfiles || {};
    return profiles[user.id] || profiles[user.employeeId] || profiles[user.code] || {};
}

// Shift period from the shift start: 04:00-11:59 morning, 12:00-17:59
// afternoon, 18:00-03:59 night. Drivers check in without a shift.
// WH drivers check in at WH3 (status normal) but still have no shift.
const isDriverRecord = record => record.attendanceStatus === 'driver_mobile' || record.role === 'Driver';

function periodOf(record) {
    if (isDriverRecord(record)) return 'driver';
    const m = /^(\d{2}):\d{2}$/.exec(String(record.shiftStart || ''));
    if (!m) return '';
    const h = Number(m[1]);
    return h >= 4 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : 'night';
}

const LOOKBACK_DAYS = 14;

function dayView(db, actor, date, { canView, nowIso = new Date().toISOString() } = {}) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401);
    if (!DATE.test(String(date || ''))) fail('วันที่ต้องเป็นรูปแบบ YYYY-MM-DD');
    const byKey = new Map();
    const visible = (db.users || []).filter(user => user && !isTestUser(user) && canView(db, actor, user.id));
    visible.forEach(user => keysOf(user).forEach(key => { if (!byKey.has(key)) byKey.set(key, user); }));
    const person = user => {
        const profile = profileOf(db, user);
        return {
            id: user.id,
            code: String(user.code || user.employeeId || user.id),
            name: String(user.name || ''),
            nickname: String(profile.nickname || user.nickname || ''),
            department: String(profile.department || '').trim() || 'ไม่ระบุแผนก',
            role: String(user.role || ''),
        };
    };
    const leaveOn = new Map();
    (db.hr?.leaveRequests || []).forEach(leave => {
        if (!leave || !ACTIVE_LEAVE.has(leave.status)) return;
        const start = String(leave.startDate || ''), end = String(leave.endDate || leave.startDate || '');
        if (!(start <= date && end >= date)) return;
        const user = byKey.get(String(leave.employeeId || ''));
        if (user && !leaveOn.has(user.id)) leaveOn.set(user.id, { type: String(leave.type || ''), status: leave.status, part: String(leave.part || 'full') });
    });
    // Nobody has a fixed shift in the system: a person who did not come is
    // counted under the shift period they used most in the 14 days before.
    const earliest = new Date(Date.parse(date + 'T00:00:00Z') - LOOKBACK_DAYS * 864e5).toISOString().slice(0, 10);
    const usage = new Map();
    (db.attendance || []).forEach(record => {
        if (!record || record.isSimulation === true || !(record.date >= earliest && record.date < date)) return;
        const user = byKey.get(String(record.userId || ''));
        const period = user && periodOf(record);
        if (!period) return;
        const counts = usage.get(user.id) || {};
        counts[period] = (counts[period] || 0) + 1;
        usage.set(user.id, counts);
    });
    const usualPeriod = user => {
        const counts = usage.get(user.id);
        if (counts) return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
        return user.role === 'Driver' ? 'driver' : '';
    };
    const roster = visible.filter(user => user.status !== 'Inactive')
        .map(user => ({ ...person(user), leave: leaveOn.get(user.id) || null, usualPeriod: usualPeriod(user) }));
    const rows = (db.attendance || [])
        .filter(record => record && record.date === date && record.isSimulation !== true && record.checkInTime)
        .map(record => ({ record, user: byKey.get(String(record.userId || '')) }))
        .filter(item => item.user)
        .map(({ record, user }) => ({
            ...person(user),
            recordId: String(record.id || ''),
            shiftName: String(record.shiftName || ''),
            shiftStart: String(record.shiftStart || ''),
            shiftEnd: String(record.shiftEnd || ''),
            checkInTime: record.checkInTime,
            checkOutTime: record.checkOutTime || '',
            lateMinutes: Math.max(0, Math.round(Number(record.shiftLateMinutes) || 0)),
            // Allowed to check in anywhere: do not name the nearest site as if they were there.
            location: record.geofenceExempt && record.attendanceStatus === 'outside_zone' ? 'นอกจุด (อนุญาต)' : String(record.checkInLocationName || record.zone || ''),
            driver: isDriverRecord(record),
            period: periodOf(record),
            closedBySystem: record.missingCheckOut === true,
        }))
        .sort((a, b) => String(a.checkInTime).localeCompare(String(b.checkInTime)));
    return { date, generatedAt: nowIso, roster, rows };
}

module.exports = { dayView, isTestUser, periodOf };
