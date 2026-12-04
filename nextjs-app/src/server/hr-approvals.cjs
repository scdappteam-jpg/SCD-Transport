'use strict';
// Requests waiting for this person's decision, for the phone's approval screen,
// and the HR setting that names the step-1 approvers for staff with no supervisor.
const hrSecurity = require('./hr-security.cjs');
const sickCertificate = require('./sick-certificate.cjs');

const KINDS = [['leave', 'leaveRequests'], ['ot', 'otRequests'], ['attendance', 'attendanceCorrections']];

function fail(message, statusCode = 400) {
    throw Object.assign(new Error(message), { statusCode });
}

function canDecide(db, actor, request) {
    if (!actor || request.employeeId === actor.id) return false;
    if (request.status === 'pendingLead') return hrSecurity.canLead(db, actor, request.employeeId);
    if (request.status === 'pendingExecutive') return hrSecurity.manages(actor);
    return false;
}

function inbox(db, actor) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401);
    const users = new Map((db.users || []).map(user => [user.id, user]));
    const items = [];
    for (const [kind, key] of KINDS) {
        for (const request of db.hr?.[key] || []) {
            if (!canDecide(db, actor, request)) continue;
            const employee = users.get(request.employeeId) || {};
            const profile = db.hr?.employeeProfiles?.[request.employeeId] || {};
            items.push({
                kind, id: request.id, status: request.status, step: request.status === 'pendingLead' ? 'lead' : 'final',
                employeeId: request.employeeId, name: employee.name || request.employeeId, code: employee.code || '',
                position: profile.position || employee.position || '', createdAt: request.createdAt || '', reason: request.reason || '',
                type: request.type, part: request.part, startDate: request.startDate, endDate: request.endDate, days: request.days,
                date: request.date, startTime: request.startTime, endTime: request.endTime, requestedHours: request.requestedHours, workRef: request.workRef,
                targetDate: request.targetDate, requestedCheckIn: request.requestedCheckIn, requestedCheckOut: request.requestedCheckOut, missed: request.missed,
                certificate: kind === 'leave' ? sickCertificate.status(request) : 'notRequired',
                leadApprovedBy: (request.trail || []).find(entry => entry.step === 'lead' && entry.action === 'approved')?.by || ''
            });
        }
    }
    // No-shows waiting for the supervisor to confirm or excuse.
    for (const record of db.hr?.absences || []) {
        if (record.status !== 'pendingReview' || record.employeeId === actor.id || !hrSecurity.canLead(db, actor, record.employeeId)) continue;
        const employee = users.get(record.employeeId) || {};
        items.push({ kind: 'absence', id: record.id, status: record.status, step: 'lead', employeeId: record.employeeId, name: employee.name || record.employeeId,
            code: employee.code || '', position: db.hr?.employeeProfiles?.[record.employeeId]?.position || employee.position || '', createdAt: record.detectedAt || '',
            reason: record.explanation ? `พนักงานชี้แจง: ${record.explanation}` : 'ยังไม่ได้ชี้แจง', date: record.date, certificate: 'notRequired', leadApprovedBy: '' });
    }
    items.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return { isApprover: hrSecurity.isApprover(db, actor), items };
}

function firstApprovers(db) {
    return hrSecurity.firstApproverIds(db).map(id => hrSecurity.activeUser(db, id)).map(user => ({ id: user.id, code: user.code || '', name: user.name || '' }));
}

function firstApprover(db) {
    return firstApprovers(db)[0] || null;
}

// userIds: everyone who may approve step 1 (a single userId still works). Empty clears it.
function setFirstApprover(db, { actor, userId, userIds, at }) {
    if (!hrSecurity.manages(actor)) fail('เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น', 403);
    const ids = [...new Set((Array.isArray(userIds) ? userIds : [userId]).map(id => String(id || '').trim()).filter(Boolean))];
    if (ids.length > 10) fail('ตั้งได้ไม่เกิน 10 คน');
    if (ids.some(id => !hrSecurity.activeUser(db, id))) fail('ไม่พบผู้ใช้ที่เปิดใช้งานอยู่', 404);
    db.hr.settings ||= {};
    const before = hrSecurity.firstApproverIds(db).join(',');
    db.hr.settings.firstApproverIds = ids;
    db.hr.settings.firstApproverId = ids[0] || '';
    db.hr.settings.firstApproverChangedAt = at;
    db.hr.settings.firstApproverChangedBy = actor.id;
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRA-${db.hr.auditLogs.length + 1}-${at}`, at, actorId: actor.id, action: 'first-approver', entityId: ids.join(','), detail: `${before || '-'} -> ${ids.join(',') || '-'}` });
    return firstApprover(db);
}

module.exports = { canDecide, inbox, firstApprover, firstApprovers, setFirstApprover };
