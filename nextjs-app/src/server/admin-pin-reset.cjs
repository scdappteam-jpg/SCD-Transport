'use strict';
// Admin-only PIN reset: the Admin types a temporary PIN, the person must set
// their own PIN at the next login, every open session of that person ends, and
// the reset is written to the HR audit log (never the PIN itself).
const crypto = require('node:crypto');
const deviceAuth = require('./attendance-device-auth.cjs');

function fail(message, statusCode, code) {
    throw Object.assign(new Error(message), { statusCode, code });
}

function findTarget(db, userId) {
    const key = String(userId || '').trim();
    if (!key) fail('กรุณาเลือกพนักงาน', 422, 'USER_REQUIRED');
    const users = db.users || [];
    const upper = key.toUpperCase();
    return users.find(u => u.id === key)
        || users.find(u => u.status !== 'Inactive' && String(u.code || '').toUpperCase() === upper)
        || fail('ไม่พบบัญชีนี้', 404, 'USER_NOT_FOUND');
}

// Temporary PIN: any 6 digits. Weak values such as 123456 are allowed on
// purpose because the person cannot use the system until they replace it, and
// the replacement goes through the normal strength check.
function checkTemporaryPin(pin) {
    const value = String(pin ?? '');
    if (!/^\d{6}$/.test(value)) fail('PIN ชั่วคราวต้องเป็นตัวเลข 6 หลัก', 422, 'PIN_FORMAT');
    return value;
}

function prepare(db, { actor, userId, pin }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่รีเซ็ต PIN ได้', 403, 'FORBIDDEN');
    const target = findTarget(db, userId);
    if (target.status === 'Inactive') fail('บัญชีนี้ปิดใช้งานอยู่ เปิดใช้งานก่อนแล้วจึงรีเซ็ต PIN', 409, 'USER_INACTIVE');
    if (target.id === actor.id) fail('รีเซ็ต PIN ของตัวเองไม่ได้ ใช้เมนูเปลี่ยนรหัสผ่านแทน', 409, 'SELF_RESET');
    return { target, pin: checkTemporaryPin(pin) };
}

function apply(db, { actor, target, pin, reason, at }) {
    const hash = deviceAuth.pinHash(pin);
    Object.assign(target, {
        passwordHash: hash,
        pinHash: hash,
        mustChangePassword: true,
        mustChangePin: true,
        initialCredentialRequired: true,
        // passwordChangedAt makes login read this hash instead of any server-configured one.
        passwordChangedAt: at,
        pinUpdatedAt: at,
        pinFailedAttempts: 0,
        pinLockedUntil: '',
        updatedAt: at
    });
    const before = (db.authSessions || []).length;
    db.authSessions = (db.authSessions || []).filter(s => s.userId !== target.id);
    const sessionsEnded = before - db.authSessions.length;
    db.hr ||= {}; db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'AdminPinReset',
        actorId: actor.id,
        detail: { employeeId: target.id, code: target.code || '', reason: String(reason || '').slice(0, 300), sessionsEnded },
        at
    });
    return { ok: true, userId: target.id, code: target.code || '', name: target.name || '', mustChangePassword: true, sessionsEnded };
}

module.exports = { prepare, apply, checkTemporaryPin };
