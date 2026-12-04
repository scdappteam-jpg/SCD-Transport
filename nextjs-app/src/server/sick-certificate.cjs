'use strict';
// Sick leave needs a medical certificate (ใบรับรองแพทย์), even for one day.
//  - It can be attached with the request or any time later.
//  - Until it is attached the sick leave stays open ("ยังไม่สิ้นสุด"), even
//    after approval; HR sees the open ones in one list.
//  - The file is private: only the employee, their supervisor, Admin and
//    Executive can open it, through an API call that checks the session.
const crypto = require('node:crypto');
const hrSecurity = require('./hr-security.cjs');

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
const FILENAME = /^MC-(\d{13})-[a-f0-9]{24}\.(jpg|png|pdf)$/;
const CLOSED = new Set(['rejected', 'cancelled']);

function fail(message, statusCode = 422, code = 'INVALID') {
    throw Object.assign(new Error(message), { statusCode, code });
}

function required(request) {
    return request?.type === 'sick' && request.certificateRequired === true;
}

// missing | attached | notRequired
function status(request) {
    if (!required(request)) return 'notRequired';
    return request.medicalCertificate?.file ? 'attached' : 'missing';
}

function decode(dataUrl) {
    const match = String(dataUrl || '').match(/^data:([a-z/]+);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || !TYPES[match[1]]) fail('แนบได้เฉพาะรูป JPG, PNG หรือไฟล์ PDF', 400, 'CERT_TYPE');
    const bytes = Buffer.from(match[2], 'base64');
    if (bytes.length < 512) fail('ไฟล์ไม่สมบูรณ์ ลองถ่ายหรือเลือกใหม่', 400, 'CERT_INVALID');
    if (bytes.length > MAX_BYTES) fail('ไฟล์ใหญ่เกิน 8 MB', 400, 'CERT_TOO_LARGE');
    const magic = { jpg: [0xff, 0xd8], png: [0x89, 0x50], pdf: [0x25, 0x50] }[TYPES[match[1]]];
    if (bytes[0] !== magic[0] || bytes[1] !== magic[1]) fail('ชนิดไฟล์ไม่ตรงกับนามสกุล', 400, 'CERT_INVALID');
    return { bytes, mimeType: match[1], ext: TYPES[match[1]] };
}

function newFilename(ext, now = Date.now()) {
    return `MC-${now}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
}

function objectPath(filename) {
    const match = FILENAME.exec(String(filename || ''));
    if (!match) return '';
    const bangkok = new Date(Number(match[1]) + 7 * 3600e3);
    return `hr-medical/${bangkok.getUTCFullYear()}/${String(bangkok.getUTCMonth() + 1).padStart(2, '0')}/${filename}`;
}

function validFilename(filename) {
    return FILENAME.test(String(filename || ''));
}

function findLeave(db, id) {
    const request = (db.hr?.leaveRequests || []).find(item => item.id === id);
    if (!request) fail('ไม่พบใบลา', 404, 'NOT_FOUND');
    return request;
}

// Who may attach: the employee, or Admin/Executive on their behalf.
function checkAttach(db, { actor, id }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    const request = findLeave(db, id);
    if (request.type !== 'sick') fail('แนบใบรับรองแพทย์ได้เฉพาะใบลาป่วย');
    if (actor.id !== request.employeeId && !hrSecurity.manages(actor)) fail('แนบได้เฉพาะใบลาของตัวเอง', 403, 'FORBIDDEN');
    if (CLOSED.has(request.status)) fail('ใบลานี้ถูกยกเลิกหรือไม่อนุมัติแล้ว', 409, 'LEAVE_CLOSED');
    return request;
}

function attach(db, { actor, id, file, mimeType, size, at }) {
    const request = checkAttach(db, { actor, id });
    const previous = request.medicalCertificate?.file || '';
    request.certificateRequired = true;
    request.medicalCertificate = { file, mimeType, size, uploadedAt: at, uploadedBy: actor.id };
    request.trail = [...(request.trail || []), { step: 'certificate', action: previous ? 'replaced' : 'attached', by: actor.name || actor.id, at }];
    return request;
}

function checkView(db, { actor, id }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    const request = findLeave(db, id);
    if (!hrSecurity.canView(db, actor, request.employeeId) && !hrSecurity.canLead(db, actor, request.employeeId)) fail('ไม่มีสิทธิ์ดูเอกสารนี้', 403, 'FORBIDDEN');
    if (!request.medicalCertificate?.file || !validFilename(request.medicalCertificate.file)) fail('ยังไม่ได้แนบใบรับรองแพทย์', 404, 'NO_CERTIFICATE');
    return request;
}

// Sick leaves still waiting for a certificate, for HR follow-up.
function openList(db, { actor }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    const users = new Map((db.users || []).map(u => [u.id, u]));
    return (db.hr?.leaveRequests || [])
        .filter(r => status(r) === 'missing' && !CLOSED.has(r.status) && hrSecurity.canView(db, actor, r.employeeId) && r.employeeId !== actor.id)
        .map(r => ({ id: r.id, employeeId: r.employeeId, code: users.get(r.employeeId)?.code || '', name: users.get(r.employeeId)?.name || '', startDate: r.startDate, endDate: r.endDate, days: r.days, status: r.status }))
        .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
}

module.exports = { MAX_BYTES, required, status, decode, newFilename, objectPath, validFilename, checkAttach, attach, checkView, openList };
