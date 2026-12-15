/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS server compatibility boundary */
const crypto = require('node:crypto');

const clean = (value, max = 160) => String(value || '').trim().slice(0, max);
const fail = (message, statusCode = 422, code = 'DEVICE_AUTH_ERROR', detail = {}) => {
    throw Object.assign(new Error(message), { statusCode, code, ...detail });
};
const sha = value => crypto.createHash('sha256').update(String(value || '')).digest('hex');
// Who can read the device log (changes and phones shared by several people).
const DEVICE_LOG_ROLES = new Set(['Admin', 'Executive', 'HR_Manager', 'WH3_TeamLeader', 'Team_Transport']);

function pinHash(pin) {
    const salt = crypto.randomBytes(16), derived = crypto.scryptSync(String(pin), salt, 64);
    return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`;
}

// Async variant for request paths: scrypt runs on the libuv pool instead of
// blocking the event loop, so many people signing in at once do not queue.
const scryptAsync = (value, salt) => new Promise((resolve, reject) => crypto.scrypt(value, salt, 64, (error, key) => error ? reject(error) : resolve(key)));
async function pinHashAsync(pin) {
    const salt = crypto.randomBytes(16), derived = await scryptAsync(String(pin), salt);
    return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`;
}

async function pinMatchesAsync(pin, encoded) {
    const [algorithm, salt, expected] = String(encoded || '').split('$');
    if (algorithm !== 'scrypt' || !salt || !expected) return false;
    const actual = await scryptAsync(String(pin ?? ''), Buffer.from(salt, 'base64')), target = Buffer.from(expected, 'base64');
    return actual.length === target.length && crypto.timingSafeEqual(actual, target);
}

function pinMatches(pin, encoded) {
    const [algorithm, salt, expected] = String(encoded || '').split('$');
    if (algorithm !== 'scrypt' || !salt || !expected) return false;
    const actual = crypto.scryptSync(String(pin), Buffer.from(salt, 'base64'), 64), target = Buffer.from(expected, 'base64');
    return actual.length === target.length && crypto.timingSafeEqual(actual, target);
}

function validatePin(pin, user) {
    const value = String(pin || '');
    if (!/^\d{6}$/.test(value)) fail('PIN ต้องเป็นตัวเลข 6 หลัก', 422, 'PIN_FORMAT');
    if (/^([0-9])\1{5}$/.test(value) || ['123456', '654321', '000000'].includes(value) || value === String(user?.code || '').replace(/\D/g, '').slice(-6)) {
        fail('PIN นี้เดาง่ายเกินไป กรุณาเลือกเลขอื่น', 422, 'PIN_WEAK');
    }
    return value;
}

function setPin(db, user, pin, at) {
    validatePin(pin, user);
    user.pinHash = pinHash(pin);
    user.pinUpdatedAt = at;
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = '';
    user.mustChangePin = false;
    audit(db, user.id, 'PinConfigured', { employeeId: user.id }, at);
    return { ok: true, pinConfigured: true };
}

function provisionInitialPin(db, user, pin, version, at) {
    const allowedCodes = new Set(['VIEW001', 'VIEW002', 'VIEW003']);
    const identifiers = [user?.code, ...(user?.loginAliases || [])].map(value => String(value || '').toUpperCase());
    if (user?.role !== 'People_Viewer' || !identifiers.some(value => allowedCodes.has(value))) fail('บัญชีนี้ไม่อยู่ในชุดเปิดใช้งาน PIN เริ่มต้น', 403, 'PIN_ONBOARDING_NOT_ALLOWED');
    const value = String(pin || '');
    if (!/^\d{6}$/.test(value)) fail('PIN ต้องเป็นตัวเลข 6 หลัก', 422, 'PIN_FORMAT');
    const marker = clean(version, 80);
    if (!marker) fail('กรุณาระบุเวอร์ชัน PIN เริ่มต้น', 422, 'PIN_VERSION_REQUIRED');
    if (user.initialPinVersion === marker && user.pinHash) return { changed: false };
    user.pinHash = pinHash(value);
    user.pinUpdatedAt = at;
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = '';
    user.mustChangePin = true;
    user.initialPinVersion = marker;
    for (const binding of db.attendanceDeviceBindings || []) {
        if (binding.userId === user.id && binding.status === 'Active') {
            binding.status = 'Revoked';
            binding.revokedAt = at;
            binding.revokedReason = 'InitialPinReprovisioned';
        }
    }
    audit(db, user.id, 'InitialPinProvisioned', { employeeId: user.id, version: marker }, at);
    return { changed: true };
}

function provisionTestPin(db, user, pin, version, at) {
    if (!user?.isTestAccount) fail('ตั้ง PIN แบบคงที่ได้เฉพาะบัญชีทดสอบ', 403, 'TEST_ACCOUNT_REQUIRED');
    const value = String(pin || '');
    if (!/^\d{6}$/.test(value)) fail('PIN ต้องเป็นตัวเลข 6 หลัก', 422, 'PIN_FORMAT');
    const marker = clean(version, 80);
    if (!marker) fail('กรุณาระบุเวอร์ชัน PIN ทดสอบ', 422, 'PIN_VERSION_REQUIRED');
    if (user.testPinVersion === marker && user.pinHash) return { changed: false };
    user.pinHash = pinHash(value);
    user.pinUpdatedAt = at;
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = '';
    user.testPinVersion = marker;
    for (const binding of db.attendanceDeviceBindings || []) {
        if (binding.userId === user.id && binding.status === 'Active') {
            binding.status = 'Revoked';
            binding.revokedAt = at;
            binding.revokedReason = 'TestPinReprovisioned';
        }
    }
    audit(db, user.id, 'TestPinProvisioned', { employeeId: user.id, version: marker }, at);
    return { changed: true };
}

// Wrong PINs never lock the person out: they can try again at once.  Many
// wrong PINs in a short time are reported to Admin instead (see legacy-api).
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const FAILURE_ALERT_AT = 10;

function rateState(db, userId, now = Date.now()) {
    db.deviceLoginAttempts = (db.deviceLoginAttempts || []).filter(item => now - Date.parse(item.at) < 24 * 60 * 60 * 1000).slice(-2000);
    const recent = db.deviceLoginAttempts.filter(item => item.userId === userId && item.result === 'Failed' && now - Date.parse(item.at) <= FAILURE_WINDOW_MS);
    // True only on the attempt that reaches the threshold, so Admin hears once per burst.
    return { recent, failures: recent.length, alert: recent.length === FAILURE_ALERT_AT, locked: false };
}

function recordAttempt(db, userId, result, reason, at) {
    db.deviceLoginAttempts = [...(db.deviceLoginAttempts || []), { id: crypto.randomUUID(), userId, result, reason: clean(reason, 80), at }].slice(-2000);
}

function findUser(db, login) {
    const key = clean(login, 120).toUpperCase();
    const active = (db.users || []).filter(user => user.status !== 'Inactive');
    return active.find(user => String(user.code || '').toUpperCase() === key)
        || active.find(user => String(user.id).toUpperCase() === key)
        || active.find(user => (user.loginAliases || []).some(alias => String(alias || '').toUpperCase() === key));
}

function deviceHash(token) {
    const value = clean(token, 200);
    if (!/^[A-Za-z0-9_-]{40,120}$/.test(value)) fail('อุปกรณ์นี้ยังไม่พร้อมลงทะเบียน กรุณารีเฟรชหน้า', 400, 'DEVICE_TOKEN_INVALID');
    return sha(value);
}

function activeBindings(db) {
    db.attendanceDeviceBindings ||= [];
    return db.attendanceDeviceBindings.filter(item => item.status === 'Active');
}

// Device changes need no approval any more: they are logged instead, and a
// phone used by more than one employee is reported (see legacy-api).  Requests
// left over from the old approval flow are closed when the person signs in.
function closeOldRequests(db, userId, at) {
    for (const item of db.attendanceDeviceChangeRequests || []) {
        if (item.userId === userId && item.status === 'Pending') Object.assign(item, { status: 'Superseded', decidedAt: at, note: 'เปลี่ยนเครื่องได้เองโดยไม่ต้องอนุมัติแล้ว' });
    }
}

function authenticate(db, { login, pin, deviceToken, deviceLabel, at, pinMatched }) {
    const user = findUser(db, login);
    if (!user) fail('ข้อมูลยืนยันไม่ถูกต้อง', 401, 'AUTH_FAILED');
    // The server checks the PIN asynchronously first (pinMatched) so the
    // event loop is not blocked; direct callers still get the sync check.
    const pinOk = typeof pinMatched === 'boolean' ? pinMatched : Boolean(user.pinHash && pinMatches(pin, user.pinHash));
    if (!user.pinHash || !pinOk) {
        recordAttempt(db, user.id, 'Failed', 'PinMismatch', at);
        // Still on the PIN Admin gave out: say it is the first-time PIN that is
        // wrong. Own PIN already set: point to it and to the forgot-PIN button.
        if (user.mustChangePin === true) fail('คุณกรอกรหัสครั้งแรกผิด กรุณาใส่รหัสครั้งแรกที่ได้รับจากแอดมิน', 401, 'INITIAL_PIN_WRONG');
        fail('กรุณาใส่รหัสที่คุณตั้งไว้ ถ้าลืมรหัส ให้กด "ลืมรหัส" เพื่อขอรีเซ็ตรหัสจากแอดมิน', 401, 'PIN_WRONG');
    }
    const hash = deviceHash(deviceToken), bindings = activeBindings(db);
    let binding = bindings.find(item => item.userId === user.id && item.deviceHash === hash);
    const previous = binding ? null : bindings.find(item => item.userId === user.id) || null;
    const created = !binding, replacedIds = [];
    if (!binding) {
        // New phone for this person: the old one stops working for attendance.
        for (const old of bindings.filter(item => item.userId === user.id)) {
            Object.assign(old, { status: 'Replaced', replacedAt: at, replacedBy: user.id, replacedReason: 'SelfDeviceChange' });
            replacedIds.push(old.id);
        }
        closeOldRequests(db, user.id, at);
        binding = {
            id: `DEVBIND-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            userId: user.id,
            deviceHash: hash,
            deviceLabel: clean(deviceLabel || 'อุปกรณ์ประจำตัว', 120),
            status: 'Active',
            registeredAt: at,
            registeredBy: user.id
        };
        db.attendanceDeviceBindings.push(binding);
        if (previous) audit(db, user.id, 'AttendanceDeviceChanged', { employeeId: user.id, bindingId: binding.id, deviceLabel: binding.deviceLabel, previousBindingId: previous.id, previousDeviceLabel: previous.deviceLabel || '' }, at);
        else audit(db, user.id, 'AttendanceDeviceRegistered', { employeeId: user.id, bindingId: binding.id, deviceLabel: binding.deviceLabel }, at);
    }
    // The same phone is also the active device of other employees: allowed, logged and reported.
    const sharedWith = [...new Set(activeBindings(db).filter(item => item.deviceHash === hash && item.userId !== user.id).map(item => item.userId))];
    if (sharedWith.length) audit(db, user.id, 'AttendanceSharedDeviceUsed', { employeeId: user.id, bindingId: binding.id, deviceLabel: binding.deviceLabel, otherEmployeeIds: sharedWith }, at);
    binding.lastUsedAt = at;
    recordAttempt(db, user.id, 'Passed', 'DeviceVerified', at);
    return { user, binding, created, replacedIds, changedFrom: previous ? { bindingId: previous.id, deviceLabel: previous.deviceLabel || '' } : null, sharedWith };
}

function verifySession(db, session, userId, deviceToken) {
    if (!session || session.userId !== userId || session.authenticationMethod !== 'PIN+DeviceBinding') {
        fail('กรุณายืนยัน PIN จากอุปกรณ์ที่ลงทะเบียนก่อนลงเวลา', 428, 'DEVICE_REAUTH_REQUIRED');
    }
    const hash = deviceHash(deviceToken);
    const binding = activeBindings(db).find(item => item.id === session.deviceBindingId && item.userId === userId && item.deviceHash === hash);
    if (!binding) fail('อุปกรณ์ไม่ตรงกับที่ลงทะเบียน กรุณายืนยัน PIN บนเครื่องนี้อีกครั้ง', 423, 'DEVICE_BINDING_MISMATCH');
    binding.lastUsedAt = new Date().toISOString();
    return binding;
}

const DEVICE_EVENTS = new Set(['AttendanceDeviceRegistered', 'AttendanceDeviceChanged', 'AttendanceSharedDeviceUsed', 'AttendanceDeviceBindingReset', 'AttendanceIdentityRejected']);

// Device log for supervisors and Admin: events of the last `days` days, newest
// first, and every phone that is currently the active device of 2+ people.
// Device fingerprints never leave the server.
function listDeviceEvents(db, actor, { now = Date.now(), days = 30 } = {}) {
    if (!actor || !DEVICE_LOG_ROLES.has(actor.role)) fail('ไม่มีสิทธิ์ดูประวัติอุปกรณ์ลงเวลา', 403, 'FORBIDDEN');
    const profiles = db.hr?.employeeProfiles || {};
    const userOf = id => (db.users || []).find(user => user.id === id) || { id };
    const departmentOf = user => clean((profiles[user.id] || profiles[user.employeeId] || profiles[user.code] || {}).department || user.department || '', 120) || 'ไม่ระบุแผนก';
    const person = id => { const user = userOf(id); return { userId: id, userCode: user.code || '', userName: user.name || id, department: departmentOf(user) }; };
    const since = now - days * 24 * 60 * 60 * 1000;
    const events = (db.hr?.auditLogs || [])
        .filter(item => DEVICE_EVENTS.has(item.action) && Date.parse(item.at) >= since)
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 500)
        .map(item => {
            const detail = item.detail || {};
            return { id: item.id, action: item.action, at: item.at, ...person(detail.employeeId || item.actorId), deviceLabel: detail.deviceLabel || '', previousDeviceLabel: detail.previousDeviceLabel || '', reason: detail.reason || '', others: (detail.otherEmployeeIds || []).map(person) };
        });
    const groups = new Map();
    for (const binding of activeBindings(db)) groups.set(binding.deviceHash, [...(groups.get(binding.deviceHash) || []), binding]);
    const sharedDevices = [...groups.values()].filter(list => new Set(list.map(item => item.userId)).size > 1).map(list => ({
        deviceLabel: list[0].deviceLabel || '',
        lastUsedAt: list.map(item => item.lastUsedAt || item.registeredAt || '').sort().at(-1) || '',
        people: [...new Set(list.map(item => item.userId))].map(person)
    })).sort((a, b) => String(b.lastUsedAt).localeCompare(String(a.lastUsedAt)));
    return { events, sharedDevices };
}

function resetBinding(db, actor, userId, reason, at) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้นที่ปลดการผูกอุปกรณ์ได้', 403, 'FORBIDDEN');
    const bindings = activeBindings(db).filter(item => item.userId === userId);
    if (!bindings.length) fail('ไม่พบอุปกรณ์ที่ผูกอยู่', 404, 'BINDING_NOT_FOUND');
    for (const binding of bindings) Object.assign(binding, { status: 'Reset', resetAt: at, resetBy: actor.id, resetReason: clean(reason, 500) });
    audit(db, actor.id, 'AttendanceDeviceBindingReset', { employeeId: userId, reason: clean(reason, 500) }, at);
    return { ok: true, userId };
}

// What the "is this you?" pop-up shows after a right PIN: code, name, nickname,
// position and department from the personnel register. Nothing else.
function identityCard(db, user) {
    const profiles = db.hr?.employeeProfiles || {};
    const profile = profiles[user.id] || profiles[user.employeeId] || profiles[user.code] || {};
    return {
        code: user.code || '', name: user.name || '', nickname: user.nickname || '',
        position: clean(profile.position || user.position || '', 120),
        department: clean(profile.department || user.department || '', 120)
    };
}

// "ไม่ใช่ฉัน": the person who typed the PIN says the account is not theirs.
// End that session at once and undo what this sign-in did to the phone
// bindings: drop a binding it created and give back the ones it replaced.
function rejectIdentity(db, session, at) {
    if (!session) fail('Session หมดอายุ', 401, 'SESSION_EXPIRED');
    session.expiresAt = at;
    session.identityRejectedAt = at;
    let undone = false;
    if (session.authenticationMethod === 'PIN+DeviceBinding' && session.newBindingId) {
        const all = db.attendanceDeviceBindings || [];
        const binding = all.find(item => item.id === session.newBindingId && item.status === 'Active');
        if (binding) {
            Object.assign(binding, { status: 'Rejected', rejectedAt: at, rejectedReason: 'IdentityNotConfirmed' });
            for (const id of session.replacedBindingIds || []) {
                const old = all.find(item => item.id === id && item.status === 'Replaced' && item.replacedAt);
                if (old) { old.status = 'Active'; delete old.replacedAt; delete old.replacedBy; delete old.replacedReason; }
            }
            undone = true;
        }
    }
    audit(db, session.userId, 'AttendanceIdentityRejected', { employeeId: session.userId, bindingUndone: undone, method: session.authenticationMethod || '' }, at);
    return { ok: true, bindingUndone: undone };
}

function audit(db, actorId, action, detail, at) {
    db.hr ||= {}; db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, actorId, action, detail, at });
}

module.exports = { pinHash, pinMatches, pinHashAsync, pinMatchesAsync, validatePin, setPin, provisionInitialPin, provisionTestPin, rateState, findUser, authenticate, verifySession, listDeviceEvents, resetBinding, deviceHash, identityCard, rejectIdentity, DEVICE_LOG_ROLES };
