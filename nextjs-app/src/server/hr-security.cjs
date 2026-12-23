/* eslint-disable @typescript-eslint/no-require-imports */
const checkinAnywhere = require('./checkin-anywhere.cjs');

function fail(message, statusCode = 403) {
    throw Object.assign(new Error(message), { statusCode });
}

function manages(actor) {
    return !!actor && ['Admin', 'Executive'].includes(actor.role);
}

// HR managers read every employee's records (attendance, leave, profiles, history).
// Seeing is not approving: step-1 approval still follows canLead.
function viewsEveryone(actor) {
    return manages(actor) || actor?.role === 'HR_Manager';
}

function canView(db, actor, employeeId) {
    return !!actor && (viewsEveryone(actor) || actor.id === employeeId ||
        db.hr?.employeeProfiles?.[employeeId]?.supervisorId === actor.id);
}

function activeUser(db, id) {
    return id ? (db.users || []).find(user => user.id === id && user.status !== 'Inactive') || null : null;
}

// The people HR named to approve step 1 for anyone who has no supervisor yet (any one of them may approve).
function firstApproverIds(db) {
    const settings = db.hr?.settings || {};
    const ids = Array.isArray(settings.firstApproverIds) ? settings.firstApproverIds : [settings.firstApproverId];
    return [...new Set(ids.map(id => activeUser(db, id)?.id).filter(Boolean))];
}

function firstApproverId(db) {
    return firstApproverIds(db)[0] || '';
}

// Step-1 approvers: the assigned supervisor, otherwise the first approvers.
function stepOneLeads(db, employeeId) {
    const supervisor = activeUser(db, db.hr?.employeeProfiles?.[employeeId]?.supervisorId)?.id;
    return (supervisor ? [supervisor] : firstApproverIds(db)).filter(id => id !== employeeId);
}

function stepOneLead(db, employeeId) {
    return stepOneLeads(db, employeeId)[0] || '';
}

function canLead(db, actor, employeeId) {
    return !!actor && actor.id !== employeeId && (manages(actor) ||
        db.hr?.employeeProfiles?.[employeeId]?.supervisorId === actor.id || stepOneLeads(db, employeeId).includes(actor.id));
}

function isApprover(db, actor) {
    if (!actor) return false;
    return manages(actor) || firstApproverIds(db).includes(actor.id) ||
        Object.values(db.hr?.employeeProfiles || {}).some(profile => profile?.supervisorId === actor.id);
}

function scoped(db, actor, rows, key = 'employeeId') {
    return (rows || []).filter(row => canView(db, actor, row[key]));
}

function profiles(db, actor) {
    return Object.fromEntries(Object.entries(db.hr.employeeProfiles || {}).filter(([id]) => canView(db, actor, id)));
}

function notificationVisible(notification, actor) {
    if (!actor) return false;
    if (notification.targetUserIds?.length) return notification.targetUserIds.includes(actor.id);
    // HR notifications must always identify their recipient.
    if (notification.module === 'HR') return false;
    return !notification.targetRoles?.length || notification.targetRoles.includes(actor.role);
}

function approvalRecipients(db, employeeId) {
    const leads = stepOneLeads(db, employeeId);
    // An unassigned employee goes to the first approvers HR named, never to an unrelated team's lead.
    return leads.length ? leads : (db.users || []).filter(user => manages(user) && user.id !== employeeId).map(user => user.id);
}

function preflight(db, path, payload, actor) {
    if (!actor) fail('กรุณาเข้าสู่ระบบใหม่', 401);
    if (['/api/hr/profile', '/api/hr/checkin-location', '/api/hr/attendance-settings', '/api/hr/attendance-shifts', '/api/hr/attendance-cleanup',
        '/api/hr/payroll-profile', '/api/hr/payroll-run', '/api/hr/close-month', '/api/hr/policy', '/api/hr/first-approver', '/api/hr/absence-settings', '/api/hr/work-area'].includes(path) && !manages(actor)) {
        fail('เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น');
    }
    if (['/api/hr/leave', '/api/hr/ot', '/api/hr/attendance-correction'].includes(path)) {
        if (payload.employeeId !== actor.id && !manages(actor)) fail('ยื่นคำขอได้เฉพาะตนเอง');
        payload.requesterId = actor.id;
    }
    if (['/api/attendance/checkin', '/api/attendance/checkout', '/api/attendance/location-ping', '/api/attendance/location-stop'].includes(path)) {
        if (payload.userId !== actor.id) fail('ต้องลงเวลาด้วยบัญชีของตนเอง');
        // Simulation is never an exemption from HR GPS validation.
        if (payload.simulation !== undefined && payload.simulation !== false && payload.simulation !== true) {
            fail('ค่า simulation ไม่ถูกต้อง', 400);
        }
    }
    if (path === '/api/attendance/reallocate') {
        const record = (db.attendance || []).find(row => row.id === payload.attendanceId);
        if (!record) fail('ไม่พบ attendance record', 404);
        if (!canLead(db, actor, record.userId)) fail('ไม่มีสิทธิ์จัดการเวลาของพนักงานนี้');
        payload.by = actor.name || actor.id;
    }
    if (path === '/api/hr/request-action') {
        const list = payload.kind === 'ot' ? db.hr.otRequests : payload.kind === 'attendance' ? db.hr.attendanceCorrections : db.hr.leaveRequests;
        const request = (list || []).find(row => row.id === payload.id);
        if (!request) fail('HR request not found', 404);
        const action = payload.action;
        if (action === 'cancel' && payload.kind === 'attendance' && request.status === 'approved') {
            fail('รายการแก้ไขเวลาที่มีผลแล้วต้องส่งคำขอแก้ไขใหม่', 409);
        }
        if (['approve', 'reject'].includes(action)) {
            if (request.employeeId === actor.id) fail('ไม่สามารถอนุมัติหรือปฏิเสธคำขอของตนเอง');
            const permitted = request.status === 'pendingLead' ? canLead(db, actor, request.employeeId) : manages(actor);
            if (!permitted) fail('ไม่มีสิทธิ์อนุมัติคำขอของพนักงานนี้');
        } else if (['recordActual', 'close'].includes(action)) {
            if (!canLead(db, actor, request.employeeId)) fail('ไม่มีสิทธิ์บันทึกหรือปิด OT ของพนักงานนี้');
        } else if (action === 'cancel' && actor.id !== request.employeeId && !manages(actor)) {
            fail('ยกเลิกได้เฉพาะผู้ยื่นคำขอหรือผู้ดูแลระบบ');
        }
    }
}

// A check-in site marked testOnly is for trying the app at a place where staff do not really work:
// only test accounts and Admin can check in there, and it never counts as a real site.
// A personal site (onlyEmployeeIds) is for named employees only, e.g. checking out away from WH3;
// it is not a shared site either, so it never becomes the WH3 point or opens to other staff.
function personalSite(location) { return Array.isArray(location?.onlyEmployeeIds) && location.onlyEmployeeIds.length > 0; }
function realSite(location) { return Boolean(location) && location.active !== false && location.testOnly !== true && !personalSite(location); }
function canUseTestSites(user) { return user?.isTestAccount === true || user?.role === 'Admin'; }
function siteUsableBy(location, user) {
    if (!location || location.active === false) return false;
    if (personalSite(location)) return Boolean(user?.id) && location.onlyEmployeeIds.includes(user.id);
    return location.testOnly !== true || canUseTestSites(user);
}

function attendanceLocation(db, employeeId, latitudeValue, longitudeValue, options = {}) {
    const coordinate = (value, limit) => {
        if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') fail('ต้องส่งพิกัด GPS ที่ใช้ได้', 400);
        const number = Number(value);
        if (!Number.isFinite(number) || Math.abs(number) > limit) fail('ต้องส่งพิกัด GPS ที่ใช้ได้', 400);
        return number;
    };
    const latitude = coordinate(latitudeValue, 90), longitude = coordinate(longitudeValue, 180);
    const employee = (db.users || []).find(user => user.id === employeeId);
    const geofenceExemptionReason = checkinAnywhere.reason(db, employee);
    const geofenceExempt = geofenceExemptionReason !== '';
    const assigned = db.hr?.employeeProfiles?.[employeeId]?.assignedLocationIds || [];
    const radians = value => value * Math.PI / 180;
    // Test accounts and Admin may use test-only sites even when they have assigned sites.
    const locations = (db.hr?.checkInLocations || []).filter(location => siteUsableBy(location, employee) &&
        (!assigned.length || assigned.includes(location.id) || location.testOnly === true || personalSite(location))).flatMap(location => {
        const lat = Number(location.latitude), lon = Number(location.longitude);
        const radius = Number(location.radiusMeters ?? db.hr?.settings?.attendance?.defaultRadiusMeters ?? 200);
        if (location.latitude == null || location.longitude == null || !Number.isFinite(lat) || !Number.isFinite(lon) ||
            Math.abs(lat) > 90 || Math.abs(lon) > 180 || !Number.isFinite(radius) || radius <= 0) return [];
        const h = Math.sin(radians(lat - latitude) / 2) ** 2 + Math.cos(radians(latitude)) *
            Math.cos(radians(lat)) * Math.sin(radians(lon - longitude) / 2) ** 2;
        const distanceMeters = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
        return [{ ...location, radiusMeters: radius, distanceMeters }];
    }).sort((a, b) => a.distanceMeters - b.distanceMeters);
    const inside = locations.find(location => location.distanceMeters <= location.radiusMeters);
    const nearestLocation = inside || locations[0] || null;
    const globalEnforcementEnabled = db.hr?.settings?.attendance?.enforceAssignedLocations === true;
    const enforcementEnabled = globalEnforcementEnabled && !geofenceExempt;
    if (options.enforce !== false && enforcementEnabled && !inside) {
        fail('อยู่นอกจุดลงเวลาที่กำหนด หรือยังไม่ได้กำหนดจุด กรุณาส่งคำขอแก้ไขเวลาแทน');
    }
    return {
        latitude,
        longitude,
        nearestLocation,
        insideAllowedRadius: !!inside,
        enforcementEnabled,
        globalEnforcementEnabled,
        geofenceExempt,
        geofenceExemptionReason
    };
}

module.exports = { manages, viewsEveryone, canView, canLead, scoped, profiles, notificationVisible, approvalRecipients, preflight, attendanceLocation, realSite, personalSite, siteUsableBy, activeUser, firstApproverId, firstApproverIds, stepOneLead, stepOneLeads, isApprover };
