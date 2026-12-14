/* eslint-disable @typescript-eslint/no-require-imports */
// Look up one employee by name or code and read their history: check-in /
// check-out, logged work steps, leave and OT.  Only people the viewer may see
// (hr-security canView: Admin/Executive/HR_Manager, themselves, their supervisor).
const hrSecurity = require('./hr-security.cjs');

const TZ = 'Asia/Bangkok';
const DAY = 864e5;
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const bangkokDate = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });

function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }

function person(db, user) {
    const profile = db.hr?.employeeProfiles?.[user.id] || {};
    return { id: user.id, code: user.code || user.employeeId || '', name: user.name || '', nickname: user.nickname || profile.nickname || '',
        role: user.role || '', position: profile.position || '', status: user.status || 'Active' };
}

const fold = value => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();

function search(db, actor, query, limit = 20) {
    const q = fold(query);
    if (q.length < 1) return [];
    return (db.users || [])
        .filter(user => hrSecurity.canView(db, actor, user.id))
        .map(user => person(db, user))
        .map(p => {
            const code = fold(p.code), fields = [p.name, p.nickname, p.code].map(fold);
            const rank = code === q ? 0 : code.startsWith(q) ? 1 : fields.some(f => f.startsWith(q)) ? 2 : fields.some(f => f.includes(q)) ? 3 : 9;
            return { p, rank };
        })
        .filter(item => item.rank < 9)
        .sort((a, b) => a.rank - b.rank || a.p.code.localeCompare(b.p.code, 'en', { numeric: true }))
        .slice(0, limit)
        .map(item => item.p);
}

function range(from, to, now = Date.now()) {
    const end = isDate(to) ? to : bangkokDate(now);
    const start = isDate(from) ? from : bangkokDate(Date.parse(end + 'T12:00:00Z') - 29 * DAY);
    if (start > end) fail('วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด');
    if ((Date.parse(end) - Date.parse(start)) / DAY > 366) fail('เลือกช่วงได้ไม่เกิน 1 ปี');
    return { from: start, to: end };
}

function workedMinutes(record) {
    const a = Date.parse(record.checkInTime || ''), b = Date.parse(record.checkOutTime || '');
    return Number.isFinite(a) && Number.isFinite(b) && b > a ? Math.round((b - a) / 60000) : null;
}

function attendanceRow(record) {
    return { id: record.id || '', date: record.date || '', checkInTime: record.checkInTime || '', checkOutTime: record.checkOutTime || '',
        missingCheckOut: Boolean(record.missingCheckOut), shiftName: record.shiftName || '', shiftStart: record.shiftStart || '', shiftEnd: record.shiftEnd || '',
        checkInLocationName: record.checkInLocationName || record.zone || '', checkOutLocationName: record.checkOutLocationName || '',
        workedMinutes: workedMinutes(record) };
}

// The newest real (non-test) attendance record of one person, any date.
function lastAttendance(db, userId) {
    let best = null;
    for (const record of db.attendance || []) {
        if (record.userId !== userId || record.isSimulation) continue;
        const at = record.checkOutTime || record.checkInTime || '';
        if (!best || at > (best.checkOutTime || best.checkInTime || '')) best = record;
    }
    return best ? attendanceRow(best) : null;
}

function history(db, actor, userId, options = {}) {
    const user = (db.users || []).find(u => u.id === userId);
    if (!user) fail('ไม่พบพนักงาน', 404);
    if (!hrSecurity.canView(db, actor, userId)) fail('ไม่มีสิทธิ์ดูประวัติของพนักงานคนนี้', 403);
    const { from, to } = range(options.from, options.to, options.now);
    const inRange = date => isDate(date) && date >= from && date <= to;
    const attendance = (db.attendance || [])
        .filter(r => r.userId === userId && !r.isSimulation && inRange(r.date))
        .map(attendanceRow)
        .sort((a, b) => (b.checkInTime || b.date).localeCompare(a.checkInTime || a.date));
    const work = (db.activityLogs || [])
        .filter(log => log.userId === userId && inRange(bangkokDate(Date.parse(log.startTime || log.createdAt || '') || 0)))
        .map(log => ({ houseNumber: log.houseNumber || '', activityType: log.activityType || '', startTime: log.startTime || log.createdAt || '', endTime: log.endTime || '' }))
        .sort((a, b) => b.startTime.localeCompare(a.startTime));
    const leave = (db.hr?.leaveRequests || [])
        .filter(r => r.employeeId === userId && r.startDate <= to && (r.endDate || r.startDate) >= from)
        .map(r => ({ id: r.id, type: r.type || '', part: r.part || 'full', startDate: r.startDate, endDate: r.endDate || r.startDate, days: r.days, status: r.status || '', reason: r.reason || '' }))
        .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const ot = (db.hr?.otRequests || [])
        .filter(r => r.employeeId === userId && inRange(r.date))
        .map(r => ({ id: r.id, date: r.date, startTime: r.startTime || '', endTime: r.endTime || '', requestedHours: r.requestedHours || 0, actualHours: r.actualHours || 0, status: r.status || '', workRef: r.workRef || '' }))
        .sort((a, b) => b.date.localeCompare(a.date));
    const daysWorked = new Set(attendance.filter(r => r.checkInTime).map(r => r.date)).size;
    const minutes = attendance.reduce((sum, r) => sum + (r.workedMinutes || 0), 0);
    return {
        person: person(db, user), from, to, lastAttendance: lastAttendance(db, userId),
        summary: { daysWorked, workedHours: Math.round(minutes / 6) / 10, missingCheckOut: attendance.filter(r => r.missingCheckOut || (r.checkInTime && !r.checkOutTime && r.date < bangkokDate(options.now))).length,
            workSteps: work.length, houses: new Set(work.map(w => w.houseNumber).filter(Boolean)).size,
            leaveDays: leave.filter(r => !/reject|cancel/i.test(r.status)).reduce((sum, r) => sum + Number(r.days || 0), 0),
            otHours: ot.filter(r => !/reject|cancel/i.test(r.status)).reduce((sum, r) => sum + Number(r.actualHours || r.requestedHours || 0), 0) },
        attendance, work: work.slice(0, 500), workTruncated: work.length > 500, leave, ot
    };
}

// "10 ธ.ค. 08:02" in Bangkok time, for messages.
function shortTime(iso) {
    const ms = Date.parse(iso || '');
    if (!Number.isFinite(ms)) return '';
    return new Date(ms).toLocaleString('th-TH', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

// One line for the check-out refusal: what the system last recorded for this person.
function lastAttendanceText(last) {
    if (!last) return 'ยังไม่เคยมีการเช็คอินในระบบ';
    const parts = [`เช็คอินล่าสุด ${shortTime(last.checkInTime)}`];
    if (last.checkOutTime) parts.push(`เช็คเอาต์แล้ว ${shortTime(last.checkOutTime)}`);
    else if (last.missingCheckOut) parts.push('ปิดรอบโดยระบบ (ไม่ได้เช็คเอาต์)');
    return parts.join(' · ');
}

module.exports = { search, history, range, lastAttendance, lastAttendanceText, shortTime };
