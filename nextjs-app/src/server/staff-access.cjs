'use strict';
// Staff self-service rollout.
//  1. HR-only mode: staff (every role except Admin, Executive and the register
//     editors) can reach only their own HR data, attendance and PIN change.
//     The "Employee" role is always limited this way; the switch extends it
//     to work roles (WH_Staff, Driver, ...) until their work menus open.
//  2. Bulk temporary PINs: Admin issues a random 6-digit PIN to many people at
//     once. Each person must set their own PIN at the first login. PINs are
//     returned once for printing and never stored in plain text or the log.
const crypto = require('node:crypto');
const deviceAuth = require('./attendance-device-auth.cjs');
const hrSecurity = require('./hr-security.cjs');
const adminPinReset = require('./admin-pin-reset.cjs');

const EXEMPT_ROLES = new Set(['Admin', 'Executive', 'People_Viewer']);

// Every path a limited account may call after sign-in. HR and attendance
// handlers already check that the data belongs to the caller (hr-security).
const ALLOWED_PATHS = new Set([
    '/api/bootstrap', '/api/mobile/bootstrap', '/api/auth/me', '/api/auth/set-pin', '/api/auth/change-password',
    '/api/hr/bootstrap', '/api/hr/leave', '/api/hr/ot', '/api/hr/attendance-correction', '/api/hr/request-action', '/api/hr/attendance-history', '/api/hr/attendance-dashboard',
    // Supervisors compare their team's check-in selfies (scoped by hr-security.canLead).
    '/api/hr/attendance-photos', '/api/hr/attendance-photos/review',
    // Own record: read, fill empty contact fields, report a wrong value.
    '/api/hr/my-profile', '/api/hr/my-profile/fill', '/api/hr/my-profile/report',
    // Sick-leave medical certificate: attach, open (scoped), and the supervisor's follow-up list.
    '/api/hr/leave-certificate', '/api/hr/leave-certificates/open',
    // Requests waiting for this person's decision (scoped by hr-security.canLead).
    '/api/hr/approvals',
    // Phone reports why a check-in/out failed (camera, GPS); the list is scoped like attendance history.
    '/api/attendance/client-failure', '/api/attendance/failures',
    '/api/hr/absences',
    '/api/hr/absence-action',
    '/api/attendance/today', '/api/attendance/all', '/api/attendance/location-status',
    '/api/attendance/checkin', '/api/attendance/checkout', '/api/attendance/location-ping', '/api/attendance/location-stop', '/api/attendance/overtime-suggestion',
    '/api/attendance/device-events',
    '/api/notifications/poll', '/api/notifications/mark-read',
    // Zone names only, for the optional zone picker at check-in.
    '/api/warehouse/zones'
]);

function fail(message, statusCode, code) {
    throw Object.assign(new Error(message), { statusCode, code });
}

function modeEnabled(db) {
    return db?.hr?.settings?.staffAccess?.hrOnly === true;
}

// SIT test accounts keep their work menus while HR-only mode is on, so the system can be rehearsed
// on live before the work menus open to real staff. Real codes are SCDxxx, so a SIT code prefix is safe.
function isLimited(db, actor) {
    if (!actor || EXEMPT_ROLES.has(actor.role)) return false;
    if (actor.role !== 'Employee' && isTestAccount(actor)) return false;
    return actor.role === 'Employee' || modeEnabled(db);
}

function allows(pathname) {
    return ALLOWED_PATHS.has(pathname);
}

// Self plus the people this account supervises (needed to approve their requests).
function visibleUsers(db, actor) {
    return (db.users || []).filter(user => user.id === actor.id || hrSecurity.canView(db, actor, user.id));
}

function status(db) {
    const access = db?.hr?.settings?.staffAccess || {};
    return { hrOnly: access.hrOnly === true, changedAt: access.changedAt || '', changedBy: access.changedBy || '' };
}

function setMode(db, { actor, hrOnly, at }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่เปลี่ยนโหมดนี้ได้', 403, 'FORBIDDEN');
    if (typeof hrOnly !== 'boolean') fail('ระบุเปิดหรือปิดโหมด', 422, 'MODE_REQUIRED');
    db.hr ||= {}; db.hr.settings ||= {}; db.hr.auditLogs ||= [];
    const before = modeEnabled(db);
    db.hr.settings.staffAccess = { hrOnly, changedAt: at, changedBy: actor.id };
    if (before !== hrOnly) db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'StaffHrOnlyMode', actorId: actor.id, detail: { from: before, to: hrOnly }, at
    });
    return status(db);
}

const SIT_CODE = /^SIT\d{3}$/i;
function isTestAccount(user) {
    return user.isTestAccount === true || SIT_CODE.test(String(user.code || '')) || /^SIT[_-]/i.test(String(user.code || '')) || /^SIT\b/.test(String(user.name || ''));
}

// none: cannot sign in yet. issued: has a temporary PIN not yet replaced. ready: set their own PIN.
function credentialState(user, hasCredential) {
    if (!hasCredential(user)) return 'none';
    if (user.initialCredentialRequired === true || user.mustChangePassword === true) return 'issued';
    return 'ready';
}

function candidates(db, actor, hasCredential) {
    return (db.users || [])
        .filter(user => user.status !== 'Inactive' && user.role !== 'Admin' && user.id !== actor.id && !isTestAccount(user))
        .map(user => ({ id: user.id, code: user.code || '', name: user.name || '', nickname: user.nickname || '', role: user.role, state: credentialState(user, hasCredential) }))
        .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
}

function preview(db, { actor, hasCredential }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่ออก PIN ได้', 403, 'FORBIDDEN');
    const people = candidates(db, actor, hasCredential);
    const count = state => people.filter(p => p.state === state).length;
    return { people, counts: { none: count('none'), issued: count('issued'), ready: count('ready') } };
}

function randomPin(user) {
    for (let i = 0; i < 50; i++) {
        const pin = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
        try { deviceAuth.validatePin(pin, user); return pin; } catch (_) { /* weak, draw again */ }
    }
    fail('สุ่ม PIN ไม่สำเร็จ', 500, 'PIN_GENERATION_FAILED');
}

// Validates the whole list before anything changes. With sharedPin, everyone
// selected gets that same temporary PIN (typed by the Admin); otherwise each
// person gets a random one.
function prepareIssue(db, { actor, userIds, hasCredential, sharedPin }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่ออก PIN ได้', 403, 'FORBIDDEN');
    const ids = [...new Set((Array.isArray(userIds) ? userIds : []).map(id => String(id || '').trim()).filter(Boolean))];
    if (!ids.length) fail('เลือกพนักงานอย่างน้อย 1 คน', 422, 'USERS_REQUIRED');
    if (ids.length > 300) fail('ออกได้ครั้งละไม่เกิน 300 คน', 422, 'TOO_MANY');
    const shared = sharedPin === undefined || sharedPin === null || sharedPin === '' ? null : adminPinReset.checkTemporaryPin(sharedPin);
    const allowed = new Map(candidates(db, actor, hasCredential).map(p => [p.id, p]));
    const missing = ids.filter(id => !allowed.has(id));
    if (missing.length) fail(`ออก PIN ให้บัญชีเหล่านี้ไม่ได้: ${missing.join(', ')}`, 409, 'USER_NOT_ELIGIBLE');
    return ids.map(id => {
        const user = db.users.find(u => u.id === id);
        return { user, pin: shared || randomPin(user), shared: Boolean(shared) };
    });
}

function applyIssue(db, { actor, items, at }) {
    const ids = new Set(items.map(item => item.user.id));
    for (const { user, pin } of items) {
        const hash = deviceAuth.pinHash(pin);
        Object.assign(user, {
            passwordHash: hash, pinHash: hash,
            mustChangePassword: true, mustChangePin: true, initialCredentialRequired: true,
            passwordChangedAt: at, pinUpdatedAt: at, pinFailedAttempts: 0, pinLockedUntil: '', updatedAt: at
        });
    }
    const before = (db.authSessions || []).length;
    db.authSessions = (db.authSessions || []).filter(session => !ids.has(session.userId));
    db.hr ||= {}; db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'AdminBulkPinIssue', actorId: actor.id,
        detail: { count: items.length, sharedPin: items.some(item => item.shared), codes: items.map(item => item.user.code || item.user.id), sessionsEnded: before - db.authSessions.length },
        at
    });
    return {
        ok: true,
        issued: items.map(({ user, pin }) => ({ id: user.id, code: user.code || '', name: user.name || '', nickname: user.nickname || '', pin }))
    };
}

module.exports = { EXEMPT_ROLES, ALLOWED_PATHS, modeEnabled, isLimited, allows, visibleUsers, status, setMode, credentialState, preview, prepareIssue, applyIssue };
