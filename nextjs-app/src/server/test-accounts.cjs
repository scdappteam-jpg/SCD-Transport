'use strict';
/* eslint-disable @typescript-eslint/no-require-imports */
// Admin page "บัญชีทดสอบ / ฝึก": create practice accounts for any work role
// with one initial PIN, list them, and close them.  Codes start with SIT_ so
// the accounts keep their work menus in HR-only mode and stay out of HR
// attendance reports (see staff-access.cjs isTestAccount).
const auth = require('./attendance-device-auth.cjs');
const { initializeCredential } = require('./user-provisioning.cjs');

// Role -> code part.  Admin and Executive are left out on purpose: a practice
// account must never be able to change settings or see every record.
const ROLE_KEYS = {
    WH_Staff: 'WH', WH3_TeamLeader: 'WHL', Tagging_Staff: 'TAG', QA_Inspector: 'QC', Check_House: 'CHK',
    Team_Transport: 'TRN', Driver: 'DRV', Driver_Warehouse: 'WDRV', Terminal: 'TML', Billing: 'BIL', Console_Office: 'CON',
    EI_Customer: 'EI', Employee: 'EMP', People_Viewer: 'PPL'
};
const MAX_COUNT = 10;
const TEST_CODE = /^SIT/i;

function fail(message, statusCode = 422, code = '') {
    throw Object.assign(new Error(message), { statusCode, code });
}

function requireAdmin(actor) {
    if (!actor) fail('กรุณาเข้าสู่ระบบใหม่', 401);
    if (actor.role !== 'Admin') fail('เฉพาะ Admin จัดการบัญชีทดสอบได้', 403);
}

function isTestAccount(user) {
    return Boolean(user) && (user.isTestAccount === true || TEST_CODE.test(String(user.code || '')) || /^SIT\b/.test(String(user.name || '')));
}

function view(user) {
    return {
        id: user.id, code: user.code || '', name: user.name || '', role: user.role, driverGroup: user.role === 'Driver' ? (user.driverGroup || 'Transport') : '', status: user.status === 'Inactive' ? 'Inactive' : 'Active',
        // Waiting for its first sign-in (still on the initial PIN) or already in use.
        firstSignInPending: user.mustChangePin === true || user.initialCredentialRequired === true,
        // Still on the PIN the Admin fixed (the trainee has not changed it since).
        fixedPin: Boolean(user.fixedTestPinAt) && user.pinUpdatedAt === user.fixedTestPinAt && user.mustChangePin !== true,
        hasCredential: Boolean(user.passwordHash || user.pinHash),
        createdAt: user.createdAt || '', updatedAt: user.updatedAt || ''
    };
}

function list(db, { actor }) {
    requireAdmin(actor);
    const accounts = (db.users || []).filter(isTestAccount).map(view)
        .sort((a, b) => (a.status === b.status ? 0 : a.status === 'Active' ? -1 : 1) || String(b.createdAt).localeCompare(String(a.createdAt)) || a.code.localeCompare(b.code));
    return { accounts, roles: Object.keys(ROLE_KEYS) };
}

// A practice PIN that stays: no first-sign-in change, old failed tries and lockouts cleared.
function fixCredential(user, pin, at) {
    user.passwordHash = auth.pinHash(pin);
    user.pinHash = auth.pinHash(pin);
    Object.assign(user, { mustChangePassword: false, mustChangePin: false, initialCredentialRequired: false, fixedTestPinAt: at,
        pinUpdatedAt: at, passwordChangedAt: at, pinFailedAttempts: 0, pinLockedUntil: '' });
}

function create(db, { actor, role, label, count, pin, fixedPin = false, at }) {
    requireAdmin(actor);
    const key = ROLE_KEYS[role];
    if (!key) fail('เลือกบทบาทของบัญชีทดสอบ');
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1 || n > MAX_COUNT) fail(`จำนวนบัญชีต้องเป็น 1 ถึง ${MAX_COUNT}`);
    const value = String(pin || '');
    const prefix = `SIT_${key}_`;
    // Every code ever used, closed accounts too, so an old code is never handed out again.
    const taken = new Set((db.users || []).map(u => String(u.code || '').toUpperCase()));
    const codes = [];
    for (let i = 1; i < 100 && codes.length < n; i++) {
        const code = `${prefix}${String(i).padStart(2, '0')}`;
        if (!taken.has(code)) codes.push(code);
    }
    if (codes.length < n) fail(`รหัส ${prefix}.. เต็มแล้ว`, 409);
    for (const code of codes) auth.validatePin(value, { code });
    const name = String(label || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    db.users ||= [];
    db.hr ||= {}; db.hr.employeeProfiles ||= {}; db.hr.auditLogs ||= [];
    const stamp = Date.parse(at) || Date.now();
    const savedRole = role === 'Driver_Warehouse' ? 'Driver' : role;
    return codes.map((code, index) => {
        const user = {
            id: `u_sit_${key.toLowerCase()}_${stamp}_${index}`,
            code,
            // "SIT <label> 01", or "SIT ฝึก <role> 01" without a label.
            name: `SIT ${name || `ฝึก ${role === 'Driver_Warehouse' ? 'Warehouse Driver' : role}`} ${code.slice(prefix.length)}`,
            // Driver_Warehouse is a choice on this page only: the account is a Driver in the Warehouse group.
            role: savedRole, ...(savedRole === 'Driver' ? { driverGroup: role === 'Driver_Warehouse' ? 'Warehouse' : 'Transport' } : {}),
            status: 'Active', isTestAccount: true, createdAt: at, createdBy: actor.id, updatedAt: at
        };
        user.thaiName = user.name;
        if (fixedPin === true) fixCredential(user, value, at); else initializeCredential(user, value, at);
        db.users.push(user);
        db.hr.employeeProfiles[user.id] = { employeeId: user.id, position: savedRole, department: 'บัญชีทดสอบ', updatedAt: at };
        db.hr.auditLogs.push({ action: 'TestAccountCreated', actorId: actor.id, employeeId: user.id, at });
        return view(user);
    });
}

// Give picked test accounts one PIN that needs no change at sign-in (also a
// reset when a trainee changed or forgot it).  Test accounts only.
function prepareFixedPin(db, { actor, ids, pin }) {
    requireAdmin(actor);
    const users = pickTestAccounts(db, ids);
    if (users.some(u => u.status === 'Inactive')) fail('บัญชีที่ปิดแล้วตั้ง PIN ไม่ได้');
    for (const user of users) auth.validatePin(String(pin || ''), user);
    return users;
}

function setFixedPin(db, { actor, ids, pin, at }) {
    const users = prepareFixedPin(db, { actor, ids, pin });
    const value = String(pin);
    db.hr ||= {}; db.hr.auditLogs ||= [];
    const picked = new Set(users.map(u => u.id));
    db.deviceLoginAttempts = (db.deviceLoginAttempts || []).filter(a => !picked.has(a.userId));
    for (const user of users) {
        fixCredential(user, value, at);
        user.updatedAt = at;
        db.hr.auditLogs.push({ action: 'TestAccountFixedPin', actorId: actor.id, employeeId: user.id, at });
    }
    return users;
}

function pickTestAccounts(db, ids) {
    const wanted = new Set(Array.isArray(ids) ? ids.map(String) : []);
    if (!wanted.size) fail('เลือกบัญชีก่อน');
    const users = (db.users || []).filter(u => wanted.has(u.id));
    if (users.length !== wanted.size) fail('ไม่พบบัญชีที่เลือก', 404);
    if (users.some(u => !isTestAccount(u))) fail('ใช้ได้เฉพาะบัญชีทดสอบ (รหัสขึ้นต้น SIT)', 403);
    return users;
}

// Closing keeps the record (and its old check-ins and jobs) but stops sign-in.
function close(db, { actor, ids, at }) {
    requireAdmin(actor);
    const wanted = new Set(Array.isArray(ids) ? ids.map(String) : []);
    if (!wanted.size) fail('เลือกบัญชีที่จะปิด');
    const users = (db.users || []).filter(u => wanted.has(u.id));
    if (users.length !== wanted.size) fail('ไม่พบบัญชีที่เลือก', 404);
    if (users.some(u => !isTestAccount(u))) fail('ปิดได้เฉพาะบัญชีทดสอบ (รหัสขึ้นต้น SIT)', 403);
    db.hr ||= {}; db.hr.auditLogs ||= [];
    for (const user of users) {
        Object.assign(user, { status: 'Inactive', updatedAt: at });
        db.hr.auditLogs.push({ action: 'TestAccountClosed', actorId: actor.id, employeeId: user.id, at });
    }
    db.authSessions = (db.authSessions || []).filter(s => !wanted.has(s.userId));
    return users.map(view);
}

module.exports = { ROLE_KEYS, MAX_COUNT, isTestAccount, list, create, prepareFixedPin, setFixedPin, close };
