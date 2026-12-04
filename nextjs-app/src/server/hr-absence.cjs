'use strict';
// No-show without leave: the morning after each working day, staff in scope who did not check in
// and had no leave or time-correction request for that day get a record to review.
// The employee and their step-1 approvers are told; the supervisor confirms it as a violation or excuses it.
// Every record stays as history. Off until Admin/Executive turns it on with a start date.
const hrSecurity = require('./hr-security.cjs');
const hrWorkflows = require('./hr-workflows.cjs');

const DEFAULT_ROLES = ['Driver', 'WH_Staff', 'Employee', 'WH3_TeamLeader', 'Team_Transport', 'CS', 'Billing', 'Check_House', 'Tagging_Staff', 'QA_Inspector', 'Console_Office', 'People_Viewer'];
const RUN_AFTER_HOUR = 8; // Bangkok time, the next morning
const OPEN = 'pendingReview';

function fail(message, statusCode = 400) {
    throw Object.assign(new Error(message), { statusCode });
}

function bangkokDay(at) {
    return new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0, 10);
}

function addDays(day, n) {
    return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

function settings(db) {
    const saved = db.hr?.settings?.absenceCheck || {};
    return { enabled: saved.enabled === true, startDate: saved.startDate || '', roles: Array.isArray(saved.roles) && saved.roles.length ? saved.roles : DEFAULT_ROLES, checkedThrough: saved.checkedThrough || '', updatedAt: saved.updatedAt || '', updatedBy: saved.updatedBy || '' };
}

function saveSettings(db, actor, payload, at) {
    if (!hrSecurity.manages(actor)) fail('เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น', 403);
    const enabled = payload.enabled === true;
    const startDate = String(payload.startDate || '').slice(0, 10);
    if (enabled) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) fail('ระบุวันที่เริ่มนับ');
        if (!hrWorkflows.policy(db).calendarConfigured) fail('ยืนยันวันทำงานและวันหยุดบริษัทในหน้านโยบายก่อน ระบบจึงจะรู้ว่าวันไหนต้องมาทำงาน');
    }
    const roles = Array.isArray(payload.roles) ? [...new Set(payload.roles.map(String))].filter(Boolean).slice(0, 40) : settings(db).roles;
    const before = settings(db);
    db.hr.settings ||= {};
    db.hr.settings.absenceCheck = { enabled, startDate, roles, checkedThrough: before.startDate === startDate ? before.checkedThrough : '', updatedAt: at, updatedBy: actor.id };
    return settings(db);
}

// Staff the check applies to: active, a role in scope, not a SIT test account.
function inScope(db, user, roles) {
    return user && user.status !== 'Inactive' && user.status !== 'Resigned' && roles.includes(user.role) && !/^SIT/i.test(String(user.code || ''));
}

function excused(db, employeeId, day) {
    const checkedIn = (db.attendance || []).some(row => row.userId === employeeId && row.date === day && row.isSimulation !== true && row.checkInTime);
    if (checkedIn) return 'checkedIn';
    const leave = (db.hr?.leaveRequests || []).some(request => request.employeeId === employeeId && !['cancelled', 'rejected', 'expired'].includes(request.status) &&
        (request.dayEntries ? request.dayEntries.some(entry => entry.day === day) : request.startDate <= day && (request.endDate || request.startDate) >= day));
    if (leave) return 'leave';
    const correction = (db.hr?.attendanceCorrections || []).some(item => item.employeeId === employeeId && item.targetDate === day && !['cancelled', 'rejected'].includes(item.status));
    return correction ? 'correction' : '';
}

// Checks every working day from the start date (or the last checked day) up to yesterday.
// Returns the new records; notify(record) is called once for each.
function scan(db, at, notify = () => {}) {
    const config = settings(db);
    if (!config.enabled || !config.startDate) return [];
    const now = Date.parse(at);
    const today = bangkokDay(at);
    if (new Date(now + 7 * 3600000).getUTCHours() < RUN_AFTER_HOUR) return [];
    const last = addDays(today, -1);
    let from = config.checkedThrough ? addDays(config.checkedThrough, 1) : config.startDate;
    if (from < config.startDate) from = config.startDate;
    if (from > last) return [];
    if (Date.parse(`${last}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 31 * 86400000) from = addDays(last, -31);
    db.hr.absences ||= [];
    const created = [];
    for (const day of hrWorkflows.calendarDays(from, last, db)) {
        for (const user of db.users || []) {
            if (!inScope(db, user, config.roles)) continue;
            if (user.createdAt && bangkokDay(user.createdAt) > day) continue;
            if (db.hr.absences.some(row => row.employeeId === user.id && row.date === day)) continue;
            if (excused(db, user.id, day)) continue;
            const record = { id: `ABS-${day}-${user.id}`, employeeId: user.id, date: day, status: OPEN, detectedAt: at, explanation: '', trail: [{ at, action: 'detected', by: 'system' }] };
            db.hr.absences.push(record);
            created.push(record);
            notify(record);
        }
    }
    db.hr.settings.absenceCheck = { ...db.hr.settings.absenceCheck, checkedThrough: last };
    return created;
}

function find(db, id) {
    const record = (db.hr?.absences || []).find(row => row.id === id);
    if (!record) fail('ไม่พบรายการขาดงาน', 404);
    return record;
}

// explain: the employee writes why. violation / excused: the supervisor (step-1 approver) or Admin/Executive decides.
function act(db, actor, { id, action, note }, at) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401);
    const record = find(db, id);
    const text = String(note || '').trim().slice(0, 1000);
    if (action === 'explain') {
        if (record.employeeId !== actor.id) fail('ชี้แจงได้เฉพาะรายการของตัวเอง', 403);
        if (record.status !== OPEN) fail('รายการนี้ตัดสินแล้ว');
        if (!text) fail('เขียนคำชี้แจง');
        record.explanation = text;
        record.trail.push({ at, action: 'explained', by: actor.id, note: text });
        return record;
    }
    if (!['violation', 'excused'].includes(action)) fail('คำสั่งไม่ถูกต้อง');
    if (!hrSecurity.canLead(db, actor, record.employeeId)) fail('เฉพาะหัวหน้างานหรือผู้บริหารเท่านั้น', 403);
    if (record.status !== OPEN) fail('รายการนี้ตัดสินแล้ว');
    if (action === 'excused' && !text) fail('ใส่เหตุผลที่ยกเว้น');
    record.status = action === 'violation' ? 'violation' : 'excused';
    record.decidedAt = at;
    record.decidedBy = actor.id;
    record.decisionNote = text;
    record.trail.push({ at, action, by: actor.id, note: text });
    return record;
}

// Records this person may see: their own, their team's, or all for Admin/Executive and step-1 approvers of the staff concerned.
function list(db, actor) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401);
    const users = new Map((db.users || []).map(user => [user.id, user]));
    return (db.hr?.absences || [])
        .filter(row => row.employeeId === actor.id || hrSecurity.manages(actor) || hrSecurity.canLead(db, actor, row.employeeId))
        .map(row => ({ ...row, name: users.get(row.employeeId)?.name || row.employeeId, code: users.get(row.employeeId)?.code || '',
            canDecide: row.status === OPEN && row.employeeId !== actor.id && hrSecurity.canLead(db, actor, row.employeeId),
            canExplain: row.status === OPEN && row.employeeId === actor.id }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.name).localeCompare(String(b.name)));
}

module.exports = { DEFAULT_ROLES, RUN_AFTER_HOUR, settings, saveSettings, scan, act, list, excused, bangkokDay };
