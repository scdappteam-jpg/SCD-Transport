'use strict';
// Change only the role of many accounts at once (e.g. WH3 staff from Employee to WH_Staff).
// Nothing else on the account is touched, unlike /api/users/upsert which rewrites every field.
const crypto = require('crypto');
const { ROLES } = require('./user-provisioning.cjs');

const BLOCKED_TARGETS = new Set(['Admin', 'Executive', 'People_Viewer', 'EI_Customer']);
const MAX = 300;

function fail(message, statusCode = 422) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
}
const norm = value => String(value || '').trim().toUpperCase();

function plan(db, { actor, codes, fromRole, toRole }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่เปลี่ยนสิทธิ์หลายคนได้', 403);
    if (!ROLES.includes(fromRole) || !ROLES.includes(toRole)) fail('ระบุสิทธิ์เดิมและสิทธิ์ใหม่ให้ถูกต้อง');
    if (fromRole === toRole) fail('สิทธิ์เดิมกับสิทธิ์ใหม่ต้องไม่เหมือนกัน');
    if (BLOCKED_TARGETS.has(toRole) || BLOCKED_TARGETS.has(fromRole)) fail(`เปลี่ยนสิทธิ์ ${BLOCKED_TARGETS.has(toRole) ? toRole : fromRole} แบบหลายคนไม่ได้`, 403);
    const wanted = [...new Set((Array.isArray(codes) ? codes : []).map(norm).filter(Boolean))];
    if (!wanted.length) fail('ระบุรหัสพนักงานอย่างน้อย 1 คน');
    if (wanted.length > MAX) fail(`ระบุได้ไม่เกิน ${MAX} คนต่อครั้ง`);
    const change = [], skipped = [];
    for (const code of wanted) {
        const matches = (db.users || []).filter(u => u.status !== 'Inactive' && norm(u.code) === code);
        if (matches.length !== 1) { skipped.push({ code, reason: matches.length ? 'รหัสซ้ำหลายบัญชี' : 'ไม่พบบัญชีที่ใช้งานอยู่' }); continue; }
        const user = matches[0];
        if (user.isTestAccount) { skipped.push({ code, reason: 'บัญชีทดสอบ' }); continue; }
        if (user.role !== fromRole) { skipped.push({ code, reason: `สิทธิ์ปัจจุบันเป็น ${user.role}` }); continue; }
        change.push(user);
    }
    return { change, skipped };
}

function preview(db, input) {
    const { change, skipped } = plan(db, input);
    return { total: change.length, codes: change.map(u => u.code), skipped };
}

function apply(db, input, at = new Date().toISOString()) {
    const { change, skipped } = plan(db, input);
    for (const user of change) Object.assign(user, { role: input.toRole, updatedAt: at });
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'BulkRoleChanged',
        actorId: input.actor.id,
        fromRole: input.fromRole,
        toRole: input.toRole,
        employeeCodes: change.map(u => u.code),
        reason: String(input.reason || '').trim().slice(0, 300),
        at
    });
    return { ok: true, total: change.length, codes: change.map(u => u.code), skipped };
}

module.exports = { preview, apply, BLOCKED_TARGETS };
