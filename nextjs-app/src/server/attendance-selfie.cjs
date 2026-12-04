'use strict';
// Check-in / check-out selfie.
//  - The phone opens the front camera inside the page (live-photo.js) and
//    burns the Bangkok time, name and GPS into the picture. Gallery pictures
//    are refused: the upload must carry captureSource "live-camera" and a
//    fresh capturedAt.
//  - Required for every real check-in and check-out unless an Admin turns it
//    off (db.hr.settings.attendance.requireSelfie === false).
//  - Supervisors, Executive and Admin later compare the selfie with the
//    register photo and mark it "match" or "mismatch".
const crypto = require('node:crypto');
const livePhoto = require('./live-photo.cjs');
const hrSecurity = require('./hr-security.cjs');

const MAX_BYTES = 3 * 1024 * 1024;
const FILENAME = /^ATT-(\d{13})-(?:[a-f0-9]{6}|[a-f0-9]{24})\.jpg$/;
const RESULTS = new Set(['match', 'mismatch']);
const LABELS = { checkin: 'รูปเช็คอิน', checkout: 'รูปเช็คเอาท์' };

function fail(message, statusCode = 422, code = 'SELFIE_REQUIRED') {
    throw Object.assign(new Error(message), { statusCode, code });
}

function required(db) {
    return db?.hr?.settings?.attendance?.requireSelfie !== false;
}

function decode(photo, label) {
    const match = String(photo || '').match(/^(?:data:image\/jpeg;base64,)?([A-Za-z0-9+/]+={0,2})$/);
    if (!match) fail(`${label}ต้องเป็นไฟล์ JPG`, 400, 'SELFIE_INVALID');
    const bytes = Buffer.from(match[1], 'base64');
    if (bytes.length < 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail(`${label}ไม่สมบูรณ์ กรุณาถ่ายใหม่`, 400, 'SELFIE_INVALID');
    if (bytes.length > MAX_BYTES) fail(`${label}ใหญ่เกิน 3 MB กรุณาถ่ายใหม่`, 400, 'SELFIE_INVALID');
    return bytes;
}

// Returns the JPG bytes to store, or null when no selfie is needed and none was sent.
function accept(db, payload, kind, { now = Date.now() } = {}) {
    const label = LABELS[kind] || 'รูปถ่าย';
    const mustHave = required(db) && payload?.simulation !== true;
    if (!payload?.photo) {
        if (mustHave) fail(`ต้องถ่าย${label}ด้วยกล้องหน้าก่อน (ถ้าไม่ขึ้นกล้อง ให้ปิดแล้วเปิดหน้าลงเวลาใหม่)`);
        return null;
    }
    if (mustHave) livePhoto.check(payload.photoMeta || {}, label, { payload, now, maxAgeMinutes: 10 });
    return decode(payload.photo, label);
}

function newFilename(now = Date.now()) {
    return `ATT-${now}-${crypto.randomBytes(12).toString('hex')}.jpg`;
}

// Supabase object path, grouped by Bangkok month: attendance/2026/12/ATT-....jpg
function objectPath(filename) {
    const match = FILENAME.exec(String(filename || ''));
    if (!match) return '';
    const bangkok = new Date(Number(match[1]) + 7 * 3600e3);
    return `attendance/${bangkok.getUTCFullYear()}/${String(bangkok.getUTCMonth() + 1).padStart(2, '0')}/${filename}`;
}

function filenameFromUrl(pathname) {
    const prefix = '/storage/attendance/';
    if (!String(pathname || '').startsWith(prefix)) return '';
    const filename = pathname.slice(prefix.length);
    return FILENAME.test(filename) ? filename : '';
}

function meta(payload, at) {
    const m = payload?.photoMeta || {};
    const num = value => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
    return { capturedAt: String(m.capturedAt || '').slice(0, 40), captureLat: num(m.captureLat), captureLon: num(m.captureLon), receivedAt: at };
}

// Records with a selfie on one Bangkok date that the actor may see.
function reviewList(db, { actor, date, photoOf }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) fail('ระบุวันที่ให้ถูกต้อง', 400, 'DATE_REQUIRED');
    const users = new Map((db.users || []).map(user => [user.id, user]));
    return (db.attendance || [])
        .filter(r => r.date === date && !r.isSimulation && r.userId !== actor.id && hrSecurity.canLead(db, actor, r.userId))
        .filter(r => r.checkInPhoto || r.checkOutPhoto)
        .map(r => {
            const user = users.get(r.userId) || {};
            return {
                id: r.id, userId: r.userId, code: user.code || '', name: user.name || r.userName || '', nickname: user.nickname || '',
                registerPhoto: photoOf(db, user) || '',
                checkInTime: r.checkInTime || '', checkInPhoto: r.checkInPhoto || '', checkInLocationName: r.checkInLocationName || '',
                checkOutTime: r.checkOutTime || '', checkOutPhoto: r.checkOutPhoto || '', checkOutLocationName: r.checkOutLocationName || '',
                faceReview: r.faceReview || null
            };
        })
        .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
}

function review(db, { actor, attendanceId, result, note, at }) {
    if (!RESULTS.has(result)) fail('เลือก "ตรงกัน" หรือ "ไม่ตรง"', 422, 'RESULT_REQUIRED');
    const record = (db.attendance || []).find(r => r.id === attendanceId && !r.isSimulation);
    if (!record) fail('ไม่พบรายการลงเวลานี้', 404, 'NOT_FOUND');
    if (!hrSecurity.canLead(db, actor, record.userId)) fail('ตรวจได้เฉพาะลูกทีมของตัวเอง', 403, 'FORBIDDEN');
    record.faceReview = { result, note: String(note || '').trim().slice(0, 300), by: actor.id, byName: actor.name || '', at };
    db.hr ||= {}; db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'AttendanceFaceReview', actorId: actor.id, detail: { attendanceId, employeeId: record.userId, result }, at
    });
    return record.faceReview;
}

module.exports = { MAX_BYTES, required, accept, decode, newFilename, objectPath, filenameFromUrl, meta, reviewList, review };
