'use strict';
// Failed check-in / check-out attempts, so HR can see why people cannot clock in or out
// instead of guessing from complaints. Server refusals are recorded from the error reply;
// camera and GPS problems happen on the phone and are reported by it. No photo or
// coordinates are kept: only who, when, which step and the reason.
const crypto = require('crypto');

const KEEP_DAYS = 30;
const MAX_ROWS = 5000;
const CLIENT_PER_HOUR = 30;

const REASONS = {
    inapp: 'เปิดในแอป LINE/Facebook กล้องใช้ไม่ได้',
    camera_denied: 'ไม่อนุญาตให้ใช้กล้อง',
    camera_busy: 'กล้องถูกแอปอื่นใช้อยู่',
    camera_other: 'เปิดกล้องไม่ได้',
    camera_cancelled: 'กดยกเลิกตอนถ่ายรูป',
    gps: 'GPS ไม่ได้ / ไม่อนุญาตตำแหน่ง',
    outside: 'อยู่นอกพื้นที่ลงเวลา',
    device: 'ต้องยืนยัน PIN / เครื่องไม่ตรง',
    photo: 'รูปถ่ายไม่ผ่าน (เวลา/ไฟล์)',
    no_open: 'ไม่พบการเช็คอินที่ค้างอยู่',
    already: 'เช็คอินซ้ำ',
    network: 'เน็ตหลุด / เซิร์ฟเวอร์ไม่ตอบ',
    other: 'อื่น ๆ'
};
const clean = (value, max) => String(value == null ? '' : value).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const KINDS = new Set(['checkin', 'checkout']);

// Which reason a server refusal is, from its code and message.
function serverReason(status, code, message) {
    const c = String(code || ''), m = String(message || '');
    if (/^DEVICE_|PIN/.test(c) || /ยืนยัน PIN|อุปกรณ์ไม่ตรง/.test(m)) return 'device';
    if (/SELFIE|LIVE_PHOTO/.test(c) || /รูป|ถ่าย/.test(m)) return 'photo';
    if (/นอกจุดลงเวลา|นอกพื้นที่/.test(m)) return 'outside';
    if (/GPS|พิกัด/.test(m)) return 'gps';
    if (/ไม่พบการเช็คอิน/.test(m)) return 'no_open';
    if (/เช็คอินแล้ว|ซ้ำ/.test(m)) return 'already';
    if (Number(status) >= 500) return 'network';
    return 'other';
}

// Which reason a phone-side problem is.
function clientReason(stage, errorName, inApp, code) {
    if (stage === 'camera') {
        if (code === 'CANCELLED') return 'camera_cancelled';
        if (inApp) return 'inapp';
        if (errorName === 'NotAllowedError' || errorName === 'SecurityError') return 'camera_denied';
        if (errorName === 'NotReadableError' || errorName === 'AbortError') return 'camera_busy';
        return 'camera_other';
    }
    if (stage === 'gps') return inApp ? 'inapp' : 'gps';
    if (stage === 'geofence') return 'outside';
    if (stage === 'network') return 'network';
    return 'other';
}

function prune(db, now) {
    const cutoff = now - KEEP_DAYS * 864e5;
    db.attendanceFailures = (db.attendanceFailures || []).filter(row => Date.parse(row.at) >= cutoff).slice(-MAX_ROWS);
}

function push(db, row, now) {
    prune(db, now);
    db.attendanceFailures.push({ id: `ATTF-${now}-${crypto.randomBytes(3).toString('hex')}`, ...row });
    return db.attendanceFailures.at(-1);
}

function recordServer(db, { userId, kind, status, code, message, at = new Date().toISOString() }) {
    if (!userId || !KINDS.has(kind)) return null;
    const user = (db.users || []).find(u => u.id === userId);
    if (!user) return null;
    return push(db, {
        userId, kind, at, source: 'server', status: Number(status) || 0,
        reason: serverReason(status, code, message), code: clean(code, 60), message: clean(message, 200)
    }, Date.parse(at) || Date.now());
}

function recordClient(db, actor, payload = {}, at = new Date().toISOString()) {
    if (!actor) { const e = new Error('กรุณาเข้าสู่ระบบ'); e.statusCode = 401; throw e; }
    const kind = KINDS.has(payload.kind) ? payload.kind : '';
    const stage = [ 'camera', 'gps', 'geofence', 'network' ].includes(payload.stage) ? payload.stage : '';
    if (!kind || !stage) { const e = new Error('ข้อมูลไม่ครบ'); e.statusCode = 400; throw e; }
    const now = Date.parse(at) || Date.now();
    const recent = (db.attendanceFailures || []).filter(r => r.userId === actor.id && r.source === 'phone' && now - Date.parse(r.at) < 3600e3).length;
    if (recent >= CLIENT_PER_HOUR) return null; // enough to see the pattern; do not let one phone flood the log
    const inApp = clean(payload.inApp, 20);
    return push(db, {
        userId: actor.id, kind, at, source: 'phone', stage,
        reason: clientReason(stage, clean(payload.errorName, 40), inApp, clean(payload.code, 40)),
        code: clean(payload.code || payload.errorName, 60), message: clean(payload.message, 200), inApp
    }, now);
}

// Rows in the date range (Bangkok dates) that the actor may see, newest first, with labels.
function list(db, scopedRows, { from, to }) {
    const day = iso => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);
    return scopedRows.filter(r => { const d = day(r.at); return (!from || d >= from) && (!to || d <= to); })
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .map(r => ({ ...r, date: day(r.at), reasonLabel: REASONS[r.reason] || REASONS.other }));
}

module.exports = { REASONS, serverReason, clientReason, recordServer, recordClient, list, KEEP_DAYS };
