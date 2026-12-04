'use strict';
// "ข้อมูลของฉัน": every employee sees their own record.
//  - Contact details they may fill in themselves, but only while empty. Once a
//    value is there it is locked; a wrong value is fixed by HR after a report.
//  - Salary is read-only and shows only the caller's own payroll profile.
//  - "แจ้งข้อมูลไม่ถูกต้อง" files a report for Admin / Executive to resolve.
const crypto = require('node:crypto');

const SELF_FILL = {
    phone: { label: 'เบอร์โทร', where: 'user', max: 20 },
    nickname: { label: 'ชื่อเล่น', where: 'user', max: 60 },
    email: { label: 'อีเมล', where: 'profile', max: 120 },
    address: { label: 'ที่อยู่', where: 'profile', max: 400 },
    emergencyContactName: { label: 'ผู้ติดต่อฉุกเฉิน', where: 'profile', max: 120 },
    emergencyContactPhone: { label: 'เบอร์ผู้ติดต่อฉุกเฉิน', where: 'profile', max: 20 }
};
const TOPICS = { profile: 'ข้อมูลส่วนตัว', salary: 'เงินเดือน' };
const MANAGERS = new Set(['Admin', 'Executive']);

function fail(message, statusCode = 422, code = 'INVALID') {
    throw Object.assign(new Error(message), { statusCode, code });
}
const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function profileKey(db, user) {
    const profiles = db.hr?.employeeProfiles || {};
    return [user.id, user.employeeId, user.code].find(key => key && Object.prototype.hasOwnProperty.call(profiles, key)) || user.id;
}

function current(db, user, field) {
    const spec = SELF_FILL[field];
    if (spec.where === 'user') return text(user[field] || (field === 'nickname' ? db.hr?.employeeProfiles?.[profileKey(db, user)]?.nickname : ''), spec.max);
    return text(db.hr?.employeeProfiles?.[profileKey(db, user)]?.[field], spec.max);
}

function salaryOf(db, user) {
    const p = db.hr?.payrollProfiles?.[user.id];
    if (!p || !(Number(p.baseSalary) > 0)) return null;
    const money = value => (Number.isFinite(Number(value)) ? Number(value) : 0);
    return {
        baseSalary: money(p.baseSalary), fixedAllowance: money(p.fixedAllowance), fixedDeduction: money(p.fixedDeduction),
        bankName: text(p.bankName, 120), bankAccountLast4: text(p.bankAccountLast4, 4), updatedAt: text(p.updatedAt, 40)
    };
}

function view(db, { actor, photoOf }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    const user = (db.users || []).find(u => u.id === actor.id) || actor;
    const profile = db.hr?.employeeProfiles?.[profileKey(db, user)] || {};
    const supervisor = (db.users || []).find(u => u.id === profile.supervisorId);
    const fields = Object.fromEntries(Object.keys(SELF_FILL).map(field => [field, current(db, user, field)]));
    return {
        code: text(user.code, 32), name: text(user.name, 200), role: user.role,
        photoUrl: photoOf(db, user) || '',
        position: text(profile.position, 120), department: text(profile.department, 120), branch: text(profile.branch, 120),
        startDate: text(profile.startDate, 10), employmentType: text(profile.employmentType, 60),
        supervisorName: supervisor ? text(supervisor.name, 200) : '',
        ...fields,
        fillable: Object.keys(SELF_FILL).filter(field => !fields[field]),
        canAddPhoto: !photoOf(db, user),
        salary: salaryOf(db, user),
        reports: (db.hr?.profileReports || []).filter(r => r.employeeId === user.id).slice(-10).reverse()
    };
}

function cleanValue(field, value) {
    const spec = SELF_FILL[field];
    const clean = text(value, spec.max + 1);
    if (clean.length > spec.max) fail(`${spec.label}ยาวเกินไป`);
    if (/phone/i.test(field) && clean) {
        const digits = clean.replace(/[\s-]/g, '');
        if (!/^0\d{8,9}$/.test(digits)) fail(`${spec.label}ต้องเป็นเบอร์ไทย 9-10 หลัก ขึ้นต้นด้วย 0`);
        return digits;
    }
    if (field === 'email' && clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) fail('อีเมลไม่ถูกต้อง');
    if (field === 'address' && clean && clean.length < 10) fail('กรอกที่อยู่ให้ครบ (บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด)');
    return clean;
}

// Fill empty fields only. Returns the names of the fields written.
function fill(db, { actor, changes, photoUrl = '', at }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    const user = (db.users || []).find(u => u.id === actor.id);
    if (!user) fail('ไม่พบบัญชีของคุณ', 404, 'NOT_FOUND');
    const wanted = Object.keys(SELF_FILL).filter(field => text(changes?.[field], 1000));
    for (const field of wanted) {
        if (current(db, user, field)) fail(`${SELF_FILL[field].label}มีอยู่แล้ว ถ้าไม่ถูกต้องให้กด "แจ้งข้อมูลไม่ถูกต้อง"`, 409, 'ALREADY_SET');
    }
    const values = Object.fromEntries(wanted.map(field => [field, cleanValue(field, changes[field])]));
    if (!wanted.length && !photoUrl) fail('ยังไม่ได้กรอกข้อมูล');
    db.hr ||= {}; db.hr.employeeProfiles ||= {}; db.hr.auditLogs ||= [];
    const key = profileKey(db, user);
    const profile = db.hr.employeeProfiles[key] ||= { employeeId: key, createdAt: at };
    for (const field of wanted) {
        if (SELF_FILL[field].where === 'user') user[field] = values[field];
        else profile[field] = values[field];
    }
    if (values.nickname) profile.nickname = values.nickname;
    if (photoUrl) profile.profilePhotoUrl = photoUrl;
    profile.updatedAt = at; user.updatedAt = at;
    const written = [...wanted, ...(photoUrl ? ['photo'] : [])];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'SelfProfileFilled', actorId: user.id, employeeId: user.id, fields: written, at
    });
    return written;
}

function report(db, { actor, topic, message, at }) {
    if (!actor) fail('กรุณาเข้าสู่ระบบ', 401, 'AUTH_REQUIRED');
    if (!TOPICS[topic]) fail('เลือกหัวข้อที่จะแจ้ง');
    const detail = text(message, 501);
    if (detail.length < 5) fail('บอกสั้น ๆ ว่าข้อมูลไหนไม่ถูกต้อง และที่ถูกคืออะไร');
    if (detail.length > 500) fail('ข้อความยาวเกิน 500 ตัวอักษร');
    db.hr ||= {}; db.hr.profileReports ||= [];
    const open = db.hr.profileReports.filter(r => r.employeeId === actor.id && r.status === 'open');
    if (open.length >= 5) fail('มีเรื่องที่แจ้งไว้และยังรอ HR อยู่ 5 เรื่องแล้ว', 429, 'TOO_MANY');
    const item = {
        id: `PRR-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        employeeId: actor.id, employeeCode: text(actor.code, 32), employeeName: text(actor.name, 200),
        topic, message: detail, status: 'open', createdAt: at
    };
    db.hr.profileReports.push(item);
    return item;
}

function list(db, { actor, status = 'open' }) {
    if (!actor || !MANAGERS.has(actor.role)) fail('เฉพาะ Admin หรือผู้บริหาร', 403, 'FORBIDDEN');
    return (db.hr?.profileReports || []).filter(r => status === 'all' || r.status === status).slice().reverse();
}

function resolve(db, { actor, id, note, at }) {
    if (!actor || !MANAGERS.has(actor.role)) fail('เฉพาะ Admin หรือผู้บริหาร', 403, 'FORBIDDEN');
    const item = (db.hr?.profileReports || []).find(r => r.id === id);
    if (!item) fail('ไม่พบเรื่องที่แจ้ง', 404, 'NOT_FOUND');
    if (item.status !== 'open') fail('เรื่องนี้ปิดไปแล้ว', 409, 'ALREADY_CLOSED');
    Object.assign(item, { status: 'resolved', resolvedAt: at, resolvedBy: actor.id, resolvedByName: text(actor.name, 200), resolutionNote: text(note, 300) });
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        action: 'ProfileReportResolved', actorId: actor.id, employeeId: item.employeeId, detail: { reportId: id }, at
    });
    return item;
}

module.exports = { SELF_FILL, TOPICS, view, fill, report, list, resolve, salaryOf };
