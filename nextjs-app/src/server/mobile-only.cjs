/* eslint-disable @typescript-eslint/no-require-imports -- compatibility boundary */
// Warehouse field writes (receiving, piece counts, tagging, QA) must come from
// the mobile app. Admin may still save from a desktop for emergencies (lost or
// broken phone). When attendance device binding is enforced, the request must
// also come from the phone bound to that account (PIN + device session).
const deviceAuth = require('./attendance-device-auth.cjs');

const PATHS = new Set([
    '/api/warehouse/inbound-control',
    '/api/inbound/receive-counts',
    '/api/inbound/count-correction',
    '/api/inbound/piece-scan',
    '/api/warehouse/quality/tag',
    '/api/warehouse/quality/scan',
    '/api/qa/pair-scan'
]);
const EXEMPT_ROLES = new Set(['Admin']);
const MESSAGE = 'งานรับเข้าคลัง นับชิ้น ติดแท็ก และ QA ต้องบันทึกผ่านแอปมือถือ (mobile) เท่านั้น';

const fail = (message, statusCode, code) => { throw Object.assign(new Error(message), { statusCode, code }); };
const header = (req, name) => String(req?.headers?.[name] || '').trim();

function deviceBindingRequired(db) {
    const attendance = db?.operationalReadiness?.attendance || {};
    return attendance.enabled === true && attendance.requireDeviceBinding !== false;
}

function enforce({ db, req, method, pathname, actor, session }) {
    if (method !== 'POST' || !PATHS.has(pathname)) return;
    if (!actor || EXEMPT_ROLES.has(actor.role)) return;
    if (header(req, 'x-scd-client').toLowerCase() !== 'mobile') fail(MESSAGE, 428, 'MOBILE_ONLY');
    if (deviceBindingRequired(db)) deviceAuth.verifySession(db, session, actor.id, header(req, 'x-scd-device-token'));
}

module.exports = { PATHS, EXEMPT_ROLES, MESSAGE, enforce, deviceBindingRequired };
