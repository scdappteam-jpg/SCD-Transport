import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const policy = require('../src/server/hr-security.cjs');
const source = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const boundary = source.slice(source.indexOf("    if (pathname.startsWith('/api/hr/')"), source.indexOf('    // All legacy and modern entry points'));
const routes = source.slice(source.indexOf('    if (req.method === "GET" && pathname === "/api/hr/bootstrap")'), source.indexOf('    if (req.method === "GET" && pathname === "/api/taskgroups/today")'));
const helpers = source.slice(source.indexOf('function hrRequireSelfServiceActor('), source.indexOf('function requireBillingActor('));

function fixture() {
    return JSON.parse(JSON.stringify({
        users: [
            { id: 'employee', role: 'WH_Staff', name: 'Employee' },
            { id: 'driver', role: 'Driver', name: 'Driver' },
            { id: 'other', role: 'Driver', name: 'Other' },
            { id: 'lead', role: 'WH3_TeamLeader', name: 'Lead' },
            { id: 'stranger', role: 'WH3_TeamLeader', name: 'Other Lead' },
            { id: 'admin', role: 'Admin', name: 'Admin' }
        ],
        hr: {
            employeeProfiles: { employee: { supervisorId: 'lead', assignedLocationIds: ['office'] }, driver: { supervisorId: 'lead', assignedLocationIds: ['office'] }, other: { supervisorId: 'stranger' } },
            settings: { attendance: { enforceAssignedLocations: true, defaultRadiusMeters: 300, requireSelfie: false }, otRates: { normal: 1.5 }, quotas: { personal: 6 } },
            checkInLocations: [{ id: 'office', name: 'Office', latitude: 13.7, longitude: 100.5, radiusMeters: 300 }],
            leaveRequests: [], otRequests: [], attendanceCorrections: [],
            payrollProfiles: { employee: { baseSalary: 20000 } }, payrollRuns: []
        },
        notifications: [
            { id: 'mine', module: 'HR', targetUserIds: ['employee'] },
            { id: 'private', module: 'HR', targetUserIds: ['other'] }
        ],
        attendance: [], jobs: []
    }));
}

const workAreaAlerts: { userId: string, kind: string, body: string }[] = [];
async function request(db: ReturnType<typeof fixture>, actorId: string, path: string, payload: Record<string, unknown> = {}, method = 'POST', at = '2026-11-01T03:00:00.000Z') {
    let writes = 0;
    const context = vm.createContext({
        req: { method, url: path }, res: {}, pathname: path.split('?')[0],
        db, readDb: () => db, parseBody: async () => payload,
        sessionUser: () => db.users.find((user: { id: string }) => user.id === actorId),
        hrSecurity: policy, hrWorkflows: require('../src/server/hr-workflows.cjs'), URL, Date, crypto, TZ: 'Asia/Bangkok',
        nowIso: () => at,
        attendanceSelfie: require('../src/server/attendance-selfie.cjs'),
        attendancePhotoUpload: require('../src/server/attendance-photo-upload.cjs'),
        attendanceRecheckin: require('../src/server/attendance-recheckin.cjs'),
        attendanceSpoof: require('../src/server/attendance-spoof-flags.cjs'),
        attendanceShift: require('../src/server/attendance-shift.cjs'),
        personHistory: require('../src/server/person-history.cjs'),
        telegramNotify: { send: async () => {}, effectiveEnv: () => ({}) },
        saveAttendancePhoto: async (bytes: unknown) => ({ url: bytes ? '/storage/attendance/ATT-1764558000000-' + 'a'.repeat(24) + '.jpg' : null, durable: true }),
        writeDb: () => { writes++; },
        sendJson: (_res: unknown, status: number, body: unknown) => ({ status, body }),
        notifyHrApprover: () => {}, notifyHrExecutive: () => {}, notifyHrEmployee: () => {},
        workAreaGeofence: require('../src/server/work-area-geofence.cjs'),
        attendanceOvertime: require('../src/server/attendance-overtime.cjs'),
        LOCATION_TRACKING_MAX_MS: 15 * 60 * 60 * 1000,
        notifyWorkArea: (_db: unknown, user: { id: string }, alert: { kind: string, body: string } | null) => { if (alert) workAreaAlerts.push({ userId: user.id, kind: alert.kind, body: alert.body }); },
        applyApprovedAttendanceCorrection: (db: ReturnType<typeof fixture>, request: Record<string, unknown>) => require('../src/server/hr-workflows.cjs').applyCorrection(db, request, '2026-11-01T03:00:00Z'),
        findJob: (_db: unknown, house: string) => db.jobs.find((job: { houseNumber: string }) => job.houseNumber === house)
    });
    vm.runInContext(`${helpers}\nasync function run() {${boundary}\n${routes}}`, context);
    const response = await vm.runInContext('run()', context);
    // Convert cross-context values so deep comparisons use normal prototypes.
    return { ...JSON.parse(JSON.stringify(response)), writes };
}

test('HR and attendance require a session even if global auth is disabled', async () => {
    for (const [path, method] of [['/api/hr/bootstrap', 'GET'], ['/api/hr/profile', 'POST'], ['/api/attendance/checkin', 'POST'], ['/api/attendance/all', 'GET']]) {
        const db = fixture(), before = structuredClone(db);
        const result = await request(db, '', path, {}, method);
        assert.equal(result.status, 401);
        assert.equal(result.writes, 0);
        assert.deepEqual(db, before);
    }
});

test('forged viewer IDs and omitted IDs cannot expose another employee or payroll', async () => {
    const db = fixture();
    db.hr.leaveRequests = [{ id: 'mine', employeeId: 'employee' }, { id: 'secret', employeeId: 'other' }];
    for (const query of ['', '?viewerId=admin', '?viewerId=other']) {
        const result = await request(db, 'employee', '/api/hr/bootstrap' + query, {}, 'GET');
        assert.equal(result.status, 200);
        assert.deepEqual(result.body.leaveRequests.map((row: { id: string }) => row.id), ['mine']);
        assert.deepEqual(Object.keys(result.body.employeeProfiles), ['employee']);
        assert.deepEqual(result.body.payrollProfiles, {});
        assert.deepEqual(result.body.notifications.map((row: { id: string }) => row.id), ['mine']);
    }
});

test('forged requester IDs cannot submit for someone else; mutation responses stay scoped', async () => {
    const db = fixture();
    db.hr.leaveRequests.push({ id: 'secret', employeeId: 'other' });
    const payload = { employeeId: 'other', requesterId: 'admin', startDate: '2026-11-02', endDate: '2026-11-02', type: 'personal', reason: 'Personal errand' };
    assert.equal((await request(db, 'employee', '/api/hr/leave', payload)).status, 403);
    const result = await request(db, 'employee', '/api/hr/leave', { ...payload, employeeId: 'employee' });
    assert.equal(result.status, 201);
    assert.equal(result.body.leaveRequests.length, 1);
    assert.equal(result.body.leaveRequests[0].employeeId, 'employee');
});

test('profile editing and month close require administrators', async () => {
    const db = fixture(), before = structuredClone(db);
    for (const path of ['/api/hr/profile', '/api/hr/close-month', '/api/hr/payroll-profile', '/api/hr/attendance-settings']) {
        assert.equal((await request(db, 'employee', path, { employeeId: 'other', actorId: 'admin' })).status, 403);
    }
    assert.deepEqual(db, before);
    assert.equal((await request(db, 'admin', '/api/hr/profile', { employeeId: 'employee', nickname: 'Updated' })).status, 200);
    assert.equal(db.hr.employeeProfiles.employee.nickname, 'Updated');
});

test('only assigned lead can approve first step; management approves final step', async () => {
    const db = fixture();
    db.hr.leaveRequests.push({ id: 'leave', employeeId: 'employee', status: 'pendingLead', trail: [], startDate: '2026-11-02', endDate: '2026-11-02', type: 'personal', reason: 'Errand', part: 'full' });
    const payload = { kind: 'leave', id: 'leave', action: 'approve', actorId: 'admin' };
    for (const actor of ['employee', 'stranger']) assert.equal((await request(db, actor, '/api/hr/request-action', payload)).status, 403);
    assert.equal(db.hr.leaveRequests[0].status, 'pendingLead');
    assert.equal((await request(db, 'lead', '/api/hr/request-action', payload)).status, 200);
    assert.equal(db.hr.leaveRequests[0].status, 'pendingExecutive');
    assert.equal((await request(db, 'lead', '/api/hr/request-action', payload)).status, 403);
    assert.equal((await request(db, 'admin', '/api/hr/request-action', payload)).status, 200);
    assert.equal(db.hr.leaveRequests[0].status, 'approved');
});

test('self approval, cross-team OT recording and close are blocked', async () => {
    const db = fixture();
    db.hr.otRequests.push({ id: 'ot', employeeId: 'employee', status: 'approved', requestedHours: 2 });
    for (const action of ['recordActual', 'close']) {
        assert.equal((await request(db, 'stranger', '/api/hr/request-action', { kind: 'ot', id: 'ot', action, actualHours: 2 })).status, 403);
    }
    assert.equal((await request(db, 'lead', '/api/hr/request-action', { kind: 'ot', id: 'ot', action: 'recordActual', actualHours: 2 })).status, 200);
    assert.equal((await request(db, 'lead', '/api/hr/request-action', { kind: 'ot', id: 'ot', action: 'close' })).status, 200);
    db.hr.leaveRequests.push({ id: 'own', employeeId: 'admin', status: 'pendingExecutive' });
    assert.equal((await request(db, 'admin', '/api/hr/request-action', { id: 'own', action: 'approve' })).status, 403);
});

test('attendance and location tracking cannot be recorded for another account, including by administrators', async () => {
    for (const path of ['/api/attendance/checkin', '/api/attendance/checkout', '/api/attendance/location-ping', '/api/attendance/location-stop']) {
        for (const actor of ['other', 'admin']) {
            const db = fixture();
            assert.equal((await request(db, actor, path, { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5 })).status, 403);
            assert.equal(db.attendance.length, 0);
        }
    }
});

test('checkin and checkout validate GPS, radius and simulation before any mutation', async () => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
    const invalid = [
        { gpsLat: null, gpsLon: 100.5 }, { gpsLat: '', gpsLon: 100.5 },
        { gpsLat: false, gpsLon: 100.5 }, { gpsLat: [], gpsLon: 100.5 },
        { gpsLat: 91, gpsLon: 100.5 }, { gpsLat: 13.7, gpsLon: 181 },
        { gpsLat: 'NaN', gpsLon: 100.5 }, { gpsLat: 0, gpsLon: 0 },
        { gpsLat: 0, gpsLon: 0, simulation: true },
        { gpsLat: 0, gpsLon: 0, simulation: 'true' }
    ];
    for (const path of ['/api/attendance/checkin', '/api/attendance/checkout']) {
        for (const gps of invalid) {
            const db = fixture();
            if (path.endsWith('checkout')) db.attendance.push({ id: 'att', userId: 'employee', date: today, checkInTime: 'server-time' });
            const before = structuredClone(db);
            const result = await request(db, 'employee', path, { userId: 'employee', ...gps });
            assert.ok([400, 403].includes(result.status), JSON.stringify({ path, gps, result }));
            assert.equal(result.writes, 0);
            assert.deepEqual(db, before);
        }
    }
});

test('inside-radius checkin and checkout store server time and location evidence', async () => {
    const db = fixture(), payload = { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5, checkInTime: 'forged-time' };
    const checkin = await request(db, 'employee', '/api/attendance/checkin', payload);
    assert.equal(checkin.status, 200);
    assert.equal(checkin.body.record.checkInTime, '2026-11-01T03:00:00.000Z');
    assert.equal(checkin.body.record.checkInLocationId, 'office');
    assert.equal((await request(db, 'employee', '/api/attendance/checkin', payload)).status, 409);
    const checkout = await request(db, 'employee', '/api/attendance/checkout', payload);
    assert.equal(checkout.status, 200);
    assert.equal(checkout.body.record.checkOutLocationId, 'office');
    assert.equal(checkout.body.record.checkOutDistanceMeters, 0);
    assert.equal(checkout.body.record.checkOutTime, '2026-11-01T03:00:00.000Z');
    // A real shift (not a mis-tap under 30 minutes) closes the day.
    db.attendance[0].checkInTime = '2026-11-01T00:00:00.000Z';
    const repeatedCheckin = await request(db, 'employee', '/api/attendance/checkin', payload);
    assert.equal(repeatedCheckin.status, 409);
    assert.equal(repeatedCheckin.body.code, 'ATTENDANCE_ALREADY_COMPLETED');
    assert.equal((await request(db, 'employee', '/api/attendance/checkout', payload)).status, 404);
});

test('a same-day record under 30 minutes is voided by the next check-in; failed check-ins void nothing', async () => {
    const db = fixture(), payload = { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5 };
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
    db.attendance.push({ id: 'ATT-short', userId: 'employee', date: today, checkInTime: '2026-11-01T02:40:00.000Z', checkOutTime: '2026-11-01T02:40:14.000Z' });
    const outside = await request(db, 'employee', '/api/attendance/checkin', { userId: 'employee', gpsLat: 14.5, gpsLon: 101.5 });
    assert.notEqual(outside.status, 200);
    assert.ok(db.attendance.some((r: { id: string }) => r.id === 'ATT-short'), 'a refused check-in keeps the old record');
    const again = await request(db, 'employee', '/api/attendance/checkin', payload);
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.voidedRecordId, 'ATT-short');
    assert.deepEqual(db.attendance.map((r: { id: string }) => r.id), [again.body.record.id]);
    const voided = (db as unknown as { attendanceVoided: { id: string, voidReason: string, voidedBy: string }[] }).attendanceVoided;
    assert.equal(voided.length, 1);
    assert.equal(voided[0].id, 'ATT-short');
    assert.equal(voided[0].voidReason, 'short-record-recheckin');
    assert.equal(voided[0].voidedBy, 'employee');
    assert.ok(db.hr.auditLogs.some((l: { detail: string }) => l.detail === 'voided_short_record'));
    // The new record is open: another check-in is still refused.
    assert.equal((await request(db, 'employee', '/api/attendance/checkin', payload)).status, 409);
});

test('with the selfie switched on, check-in and check-out are refused without a live photo and keep it when sent', async () => {
    const db = fixture();
    db.hr.settings.attendance.requireSelfie = true;
    const gps = { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5 };
    const before = structuredClone(db);
    const refused = await request(db, 'employee', '/api/attendance/checkin', gps);
    assert.equal(refused.status, 422);
    assert.equal(refused.body.code, 'SELFIE_REQUIRED');
    assert.equal(refused.writes, 0);
    assert.deepEqual(db, before);
    const photo = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(2000, 1)]).toString('base64');
    const photoMeta = { captureSource: 'live-camera', capturedAt: new Date(Date.now() - 30e3).toISOString() };
    const checkin = await request(db, 'employee', '/api/attendance/checkin', { ...gps, photo, photoMeta, actionAt: new Date().toISOString() });
    assert.equal(checkin.status, 200);
    assert.match(checkin.body.record.checkInPhoto, /^\/storage\/attendance\/ATT-/);
    assert.equal(checkin.body.record.checkInPhotoMeta.durable, true);
    assert.equal((await request(db, 'employee', '/api/attendance/checkout', { ...gps, photo, photoMeta: { captureSource: 'gallery' } })).status, 422);
    const checkout = await request(db, 'employee', '/api/attendance/checkout', { ...gps, photo, photoMeta, actionAt: new Date().toISOString() });
    assert.equal(checkout.status, 200);
    assert.ok(checkout.body.record.checkOutPhoto);
});

test('live location is limited to active attendance, 5 minutes or 50 metres, and fifteen hours', async () => {
    const db = fixture();
    const payload = { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5 };
    const checkin = await request(db, 'employee', '/api/attendance/checkin', payload);
    assert.equal(checkin.status, 200);
    assert.equal(db.attendance[0].locationTrail.length, 1);

    const tooSoon = await request(db, 'employee', '/api/attendance/location-ping', { ...payload, accuracy: 8 }, 'POST', '2026-11-01T03:01:00.000Z');
    assert.equal(tooSoon.status, 200);
    assert.equal(tooSoon.body.accepted, false);
    assert.equal(db.attendance[0].locationTrail.length, 1);

    const moved = await request(db, 'employee', '/api/attendance/location-ping', { ...payload, gpsLat: 13.7006, accuracy: 9 }, 'POST', '2026-11-01T03:02:00.000Z');
    assert.equal(moved.status, 200);
    assert.equal(moved.body.accepted, true);
    assert.ok(moved.body.movedMeters >= 50);

    const interval = await request(db, 'employee', '/api/attendance/location-ping', { ...payload, gpsLat: 13.7006, accuracy: 10 }, 'POST', '2026-11-01T03:07:00.000Z');
    assert.equal(interval.body.accepted, true);
    assert.equal(db.attendance[0].latestLocation.source, 'web_watch');

    const stillOn = await request(db, 'employee', '/api/attendance/location-ping', payload, 'POST', '2026-11-01T15:00:00.000Z');
    assert.equal(stillOn.status, 200, 'twelve hours is no longer the limit');
    assert.equal(stillOn.body.trackingUntil, new Date(Date.parse(db.attendance[0].checkInTime) + 15 * 3600e3).toISOString());

    const expired = await request(db, 'employee', '/api/attendance/location-ping', payload, 'POST', new Date(Date.parse(db.attendance[0].checkInTime) + 15 * 3600e3).toISOString());
    assert.equal(expired.status, 409);
    assert.equal(expired.body.code, 'TRACKING_WINDOW_EXPIRED');
    assert.equal(db.attendance[0].locationTrackingStopReason, 'max_15_hours');
});

test('checkout and logout stop sharing, and today response exposes latest point without full trail', async () => {
    const db = fixture();
    const payload = { userId: 'employee', gpsLat: 13.7, gpsLon: 100.5 };
    await request(db, 'employee', '/api/attendance/checkin', payload);
    const stopped = await request(db, 'employee', '/api/attendance/location-stop', { userId: 'employee', reason: 'logout' }, 'POST', '2026-11-01T03:05:00.000Z');
    assert.equal(stopped.status, 200);
    assert.equal(db.attendance[0].locationTrackingStopReason, 'logout');
    await request(db, 'employee', '/api/attendance/location-ping', { ...payload, gpsLat: 13.7006 }, 'POST', '2026-11-01T03:06:00.000Z');
    assert.equal(db.attendance[0].locationTrackingStopReason, '');
    const checkout = await request(db, 'employee', '/api/attendance/checkout', payload, 'POST', '2026-11-01T03:10:00.000Z');
    assert.equal(checkout.status, 200);
    assert.equal(db.attendance[0].locationTrackingStopReason, 'checkout');
    assert.equal((await request(db, 'employee', '/api/attendance/location-ping', payload, 'POST', '2026-11-01T03:11:00.000Z')).status, 409);
    const today = await request(db, 'employee', '/api/attendance/today', {}, 'GET');
    assert.equal(today.status, 200);
    assert.equal(today.body.records[0].locationTrail, undefined);
    assert.equal(today.body.records[0].liveLocation.source, 'checkout');
});

test('employee can preview whether GPS is inside the assigned check-in radius without writing attendance', async () => {
    const db = fixture(), before = structuredClone(db);
    const inside = await request(db, 'employee', '/api/attendance/location-status?latitude=13.7&longitude=100.5', {}, 'GET');
    assert.equal(inside.status, 200);
    assert.equal(inside.body.insideAllowedRadius, true);
    assert.equal(inside.body.canCheckIn, true);
    assert.equal(inside.body.location.name, 'Office');
    assert.equal(inside.body.location.distanceMeters, 0);
    const outside = await request(db, 'employee', '/api/attendance/location-status?latitude=13.8&longitude=100.5', {}, 'GET');
    assert.equal(outside.status, 200);
    assert.equal(outside.body.insideAllowedRadius, false);
    assert.equal(outside.body.canCheckIn, false);
    assert.equal(outside.writes, 0);
    assert.deepEqual(db, before);
});

test('a test account checks in and out away from every site', async () => {
    const db = fixture();
    const user = db.users.find((row: { id: string }) => row.id === 'other') as Record<string, unknown>;
    Object.assign(user, { role: 'Team_Transport', isTestAccount: true });
    const outside = { userId: 'other', gpsLat: 13.8, gpsLon: 100.5, accuracy: 12 };
    const preview = await request(db, 'other', '/api/attendance/location-status?latitude=13.8&longitude=100.5', {}, 'GET');
    assert.equal(preview.body.canCheckIn, true);
    assert.equal(preview.body.geofenceExemptionReason, 'test');
    const checkin = await request(db, 'other', '/api/attendance/checkin', outside);
    assert.equal(checkin.status, 200);
    assert.notEqual(checkin.body.record.attendanceStatus, 'driver_mobile');
    const checkout = await request(db, 'other', '/api/attendance/checkout', outside, 'POST', '2026-11-01T03:10:00.000Z');
    assert.equal(checkout.status, 200);
});

test('drivers can check in outside the geofence while GPS evidence and history remain enabled', async () => {
    const db = fixture();
    const outside = { userId: 'driver', gpsLat: 13.8, gpsLon: 100.5, accuracy: 12 };
    const preview = await request(db, 'driver', '/api/attendance/location-status?latitude=13.8&longitude=100.5', {}, 'GET');
    assert.equal(preview.status, 200);
    assert.equal(preview.body.insideAllowedRadius, false);
    assert.equal(preview.body.globalEnforcementEnabled, true);
    assert.equal(preview.body.enforcementEnabled, false);
    assert.equal(preview.body.geofenceExempt, true);
    assert.equal(preview.body.geofenceExemptionReason, 'driver');
    assert.equal(preview.body.canCheckIn, true);

    const checkin = await request(db, 'driver', '/api/attendance/checkin', outside);
    assert.equal(checkin.status, 200);
    assert.equal(checkin.body.record.attendanceStatus, 'driver_mobile');
    assert.equal(checkin.body.record.geofenceExempt, true);
    assert.equal(checkin.body.record.checkInAccuracyMeters, 12);
    assert.equal(checkin.body.record.locationTrail.length, 1);
    assert.equal(checkin.body.record.locationTrail[0].source, 'checkin');

    const ping = await request(db, 'driver', '/api/attendance/location-ping', { ...outside, gpsLat: 13.8006, accuracy: 9 }, 'POST', '2026-11-01T03:02:00.000Z');
    assert.equal(ping.status, 200);
    assert.equal(ping.body.accepted, true);
    assert.equal(db.attendance[0].locationTrail.length, 2);

    const checkout = await request(db, 'driver', '/api/attendance/checkout', { ...outside, accuracy: 7 }, 'POST', '2026-11-01T03:10:00.000Z');
    assert.equal(checkout.status, 200);
    assert.equal(checkout.body.record.checkOutAccuracyMeters, 7);
    assert.equal(checkout.body.record.locationTrail.at(-1).source, 'checkout');
    assert.equal(checkout.body.record.locationTrackingStopReason, 'checkout');
});

test('location assignments, disabled locations, overlapping radii and zero coordinates', () => {
    const db = fixture();
    db.hr.checkInLocations.push({ id: 'unassigned', latitude: 0, longitude: 0, radiusMeters: 300 });
    assert.throws(() => policy.attendanceLocation(db, 'employee', 0, 0));
    db.hr.checkInLocations[0].active = false;
    assert.throws(() => policy.attendanceLocation(db, 'employee', 13.7, 100.5));
    db.hr.settings.attendance.enforceAssignedLocations = false;
    assert.equal(policy.attendanceLocation(db, 'employee', 0, 0).latitude, 0);
    db.hr.settings.attendance.enforceAssignedLocations = true;
    db.hr.employeeProfiles.employee.assignedLocationIds = [];
    db.hr.checkInLocations = [
        { id: 'small', latitude: 0.001, longitude: 0, radiusMeters: 20 },
        { id: 'large', latitude: 0.002, longitude: 0, radiusMeters: 300 }
    ];
    assert.equal(policy.attendanceLocation(db, 'employee', 0, 0).nearestLocation.id, 'large');
    db.hr.checkInLocations = [];
    assert.throws(() => policy.attendanceLocation(db, 'employee', 0, 0));
});

test('attendance reads and reassignment respect team ownership', async () => {
    const db = fixture(), today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
    db.hr.employeeProfiles.employee.profilePhotoUrl = '/storage/people-directory/employee.jpg';
    db.attendance = [{ id: 'mine', userId: 'employee', date: today }, { id: 'private', userId: 'other', date: today }];
    for (const path of ['/api/attendance/today', '/api/attendance/all']) {
        for (const actor of ['employee', 'lead']) {
            const result = await request(db, actor, path, {}, 'GET');
            assert.deepEqual(result.body.records.map((row: { id: string }) => row.id), ['mine']);
            if (path.endsWith('/today')) assert.equal(result.body.records[0].photoUrl, '/storage/people-directory/employee.jpg');
        }
    }
    assert.equal((await request(db, 'stranger', '/api/attendance/reallocate', { attendanceId: 'mine', zone: 'forged' })).status, 403);
    const result = await request(db, 'lead', '/api/attendance/reallocate', { attendanceId: 'mine', zone: 'WH3', by: 'forged' });
    assert.equal(result.status, 200);
    assert.equal(result.body.record.reallocations[0].by, 'Lead');
});

test('operations map supports people search, profile-photo markers and click details', () => {
    const appSource = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(appSource, /attMapPeopleSearch/);
    assert.match(appSource, /ค้นหาชื่อ ชื่อเล่น หรือรหัสพนักงาน/);
    assert.match(appSource, /attMapPersonPhoto/);
    assert.match(appSource, /showAttMapPerson/);
    assert.match(appSource, /data-att-point-type/);
});

test('HR notifications require exact recipient regardless of claimed role', () => {
    const db = fixture(), employee = db.users[0];
    assert.equal(policy.notificationVisible(db.notifications[0], employee), true);
    assert.equal(policy.notificationVisible(db.notifications[1], employee), false);
    assert.equal(policy.notificationVisible({ module: 'HR', targetRoles: ['Driver'] }, employee), false);
    assert.equal(policy.notificationVisible(db.notifications[0], null), false);
    assert.deepEqual(policy.approvalRecipients(db, 'employee'), ['lead']);
    delete db.hr.employeeProfiles.employee.supervisorId;
    assert.deepEqual(policy.approvalRecipients(db, 'employee'), ['admin']);
    db.hr.employeeProfiles.employee.supervisorId = 'employee';
    assert.deepEqual(policy.approvalRecipients(db, 'employee'), ['admin']);
});

const mobileSource = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const gpsFunction = mobileSource.slice(mobileSource.indexOf('function attendancePosition('), mobileSource.indexOf('function setupAttendanceGps(')) + mobileSource.slice(mobileSource.indexOf('function refreshGpsForAtt()'), mobileSource.indexOf('function stopAttCamera('));
const checkinFunction = mobileSource.slice(mobileSource.indexOf('async function submitAttCheckin()'), mobileSource.indexOf('async function submitSimulatedAttCheckin()'));
const checkoutFunction = mobileSource.slice(mobileSource.indexOf('async function submitAttCheckout()'), mobileSource.indexOf('function showAttResult('));

test('mobile waits for fresh GPS on both actions and never submits stale GPS after denial', async () => {
    for (const action of ['submitAttCheckin', 'submitAttCheckout']) {
        for (const success of [true, false]) {
            const callbacks: { ok?: (position: unknown) => void; error?: (error: unknown) => void } = {};
            const calls: Record<string, unknown>[] = [];
            const state = { gpsLat: 99, gpsLon: 99, photoBase64: 'photo', currentRecord: {} };
            let locationHelp = 0;
            const context = vm.createContext({
                window: { CameraHelp: { locationFailed: () => { locationHelp++; } } },
                attState: state,
                navigator: { geolocation: { getCurrentPosition: (ok: (position: unknown) => void, error: (error: unknown) => void, options: Record<string, unknown>) => {
                    callbacks.ok = ok; callbacks.error = error;
                    assert.equal(options.maximumAge, 0);
                    assert.equal(options.enableHighAccuracy, true);
                } } },
                currentUser: () => ({ id: 'employee' }),
                $: () => ({ value: '', disabled: false, textContent: '' }),
                api: async (_path: string, payload: Record<string, unknown>) => { calls.push(payload); return { record: {} }; },
                updateAttendanceGeofenceStatus: async () => ({ canCheckIn: true }),
                takeAttSelfie: async () => ({ photo: 'data:image/jpeg;base64,selfie', photoMeta: { captureSource: 'live-camera' } }),
                askAttOvertime: async () => ({ choice: 'skip' }),
                stopAttendanceLocationTracking: async () => {},
                renderAttendanceStatus: () => {}, loadMyAttTasks: () => {},
                showAttResult: () => {}, toast: () => {}, formatBangkokMobile: () => '', reportAttFailure: () => {}
            });
            vm.runInContext(`${gpsFunction}\n${checkinFunction}\n${checkoutFunction}`, context);
            const pending = vm.runInContext(`${action}()`, context);
            assert.equal(calls.length, 0);
            assert.equal(state.gpsLat, null);
            if (success) callbacks.ok?.({ coords: { latitude: 13.7, longitude: 100.5 } });
            else callbacks.error?.({ code: 1 });
            await pending;
            assert.equal(calls.length, success ? 1 : 0);
            if (success) {
                assert.equal(calls[0].gpsLat, 13.7);
                assert.equal(calls[0].gpsLon, 100.5);
                assert.equal(calls[0].photo, 'data:image/jpeg;base64,selfie');
            } else {
                assert.equal(locationHelp, 1, 'location refused opens the help sheet');
                assert.equal(state.gpsLat, null);
                assert.equal(state.gpsLon, null);
            }
        }
    }
});

test('shared notification routes cannot poll or mark another HR recipient notification', async () => {
    const notificationRoutes = source.slice(source.indexOf('    if (req.method === "GET" && pathname === "/api/notifications/poll")'), source.indexOf('    if (req.method === "GET" && pathname === "/api/taskgroups/my")'));
    const db = fixture();
    const context = vm.createContext({
        req: { method: 'GET', url: '/api/notifications/poll?role=Admin' }, res: {}, pathname: '/api/notifications/poll',
        readDb: () => db, sessionUser: () => db.users[0], hrSecurity: policy, URL,
        parseBody: async () => ({ ids: ['private', 'mine'] }), writeDb: () => {},
        sendJson: (_res: unknown, status: number, body: unknown) => ({ status, body })
    });
    vm.runInContext(`async function run() {${notificationRoutes}}`, context);
    const response = await vm.runInContext('run()', context);
    assert.deepEqual(Array.from(response.body.notifications, (row: { id: string }) => row.id), ['mine']);
    context.req.method = 'POST'; context.pathname = '/api/notifications/mark-read';
    await vm.runInContext('run()', context);
    assert.equal(db.notifications[0].read, true);
    assert.equal(db.notifications[1].read, undefined);
});

test('company policy route is admin-only and persisted changes are audited', async () => {
    const db = fixture(), before = structuredClone(db);
    const payload = { workdays: [1, 2, 3, 4, 5], holidays: ['2026-12-31'], quotas: { sick: 30, personal: 6, vacation: 10, other: 0 }, otRates: { normal: 1.5, holidayWork: 2, holidayOt: 3 }, monthlyOtHoursDivisor: '' };
    assert.equal((await request(db, 'employee', '/api/hr/policy', payload)).status, 403);
    assert.deepEqual(db, before);
    assert.equal((await request(db, 'admin', '/api/hr/policy', payload)).status, 200);
    assert.equal(db.hr.settings.calendar.confirmed, true);
    assert.equal(db.hr.settings.payroll.mode, 'draft_only');
    assert.equal(db.hr.auditLogs[0].actorId, 'admin');
});

test('approval creates missing corrected attendance and cannot cancel or apply it twice', async () => {
    const db = fixture();
    const submitted = await request(db, 'employee', '/api/hr/attendance-correction', { employeeId: 'employee', targetDate: '2026-10-31', requestedCheckIn: '08:00', requestedCheckOut: '17:00', reason: 'Forgot attendance' });
    assert.equal(submitted.status, 201);
    const action = { kind: 'attendance', id: submitted.body.request.id, action: 'approve' };
    assert.equal((await request(db, 'lead', '/api/hr/request-action', action)).status, 200);
    assert.equal((await request(db, 'admin', '/api/hr/request-action', action)).status, 200);
    assert.equal(db.attendance.length, 1);
    const saved = structuredClone(db);
    assert.equal((await request(db, 'admin', '/api/hr/request-action', action)).status, 409);
    assert.equal((await request(db, 'employee', '/api/hr/request-action', { ...action, action: 'cancel' })).status, 409);
    assert.deepEqual(JSON.parse(JSON.stringify(db)), saved);
});

test('failed correction approval leaves request pending and attendance untouched', async () => {
    const db = fixture();
    db.hr.attendanceCorrections.push({ id: 'bad', employeeId: 'employee', status: 'pendingExecutive', targetDate: '2026-10-31', requestedCheckOut: '17:00', reason: 'Forgot' });
    const before = structuredClone(db);
    const result = await request(db, 'admin', '/api/hr/request-action', { kind: 'attendance', id: 'bad', action: 'approve' });
    assert.equal(result.status, 400); assert.equal(result.writes, 0); assert.deepEqual(db, before);
});

test('closing OT applies only to the selected month and excludes own requests', async () => {
    const db = fixture();
    db.hr.otRequests = [
        { id: 'oct', employeeId: 'employee', date: '2026-10-31', status: 'done' },
        { id: 'nov', employeeId: 'employee', date: '2026-11-02', status: 'done' },
        { id: 'own', employeeId: 'admin', date: '2026-11-02', status: 'done' }
    ];
    assert.equal((await request(db, 'admin', '/api/hr/close-month', {})).status, 400);
    const result = await request(db, 'admin', '/api/hr/close-month', { month: '2026-11' });
    assert.equal(result.status, 200); assert.equal(result.body.closed, 1);
    assert.deepEqual(db.hr.otRequests.map((row: { status: string }) => row.status), ['done', 'closed', 'done']);
});

test('longer attendance reports enforce ownership and exclude simulation', async () => {
    const db = fixture();
    db.attendance = [
        { id: 'old', userId: 'employee', date: '2026-01-01' },
        { id: 'simulated', userId: 'employee', date: '2026-01-01', isSimulation: true },
        { id: 'private', userId: 'other', date: '2026-01-01' }
    ];
    const result = await request(db, 'employee', '/api/hr/attendance-history?from=2026-01-01&to=2026-12-31', {}, 'GET');
    assert.equal(result.status, 200); assert.deepEqual(result.body.records.map((row: { id: string }) => row.id), ['old']);
    assert.equal((await request(db, 'employee', '/api/hr/attendance-history?from=2026-01-01&to=2030-01-01', {}, 'GET')).status, 400);
});

test('payroll API creates only a draft even when caller requests paid status', async () => {
    const db = fixture();
    db.hr.payrollProfiles.employee = { employeeId: 'employee', baseSalary: 20000 };
    const payload = { periodStart: '2026-11-01', periodEnd: '2026-11-30', status: 'paid', mode: 'live' };
    assert.equal((await request(db, 'employee', '/api/hr/payroll-run', payload)).status, 403);
    const response = await request(db, 'admin', '/api/hr/payroll-run', payload);
    assert.equal(response.status, 201); assert.equal(response.body.run.status, 'draft');
    assert.equal(response.body.run.mode, 'draft_only'); assert.equal(response.body.run.rows[0].netPay, null);
});

test('work-area geofence: non-drivers outside during the shift are reported; drivers and off-hours never', async () => {
    workAreaAlerts.length = 0;
    const db = fixture() as ReturnType<typeof fixture> & { hr: { settings: { attendance: Record<string, unknown> } } };
    db.hr.settings.attendance.workArea = { enabled: true };
    const office = { gpsLat: 13.7, gpsLon: 100.5 };  // fixture office: Bangkok, outside the airport
    // No open shift: the server refuses the point, so nothing is checked.
    assert.equal((await request(db, 'employee', '/api/attendance/location-ping', { userId: 'employee', ...office })).status, 409);
    for (const userId of ['employee', 'driver']) {
        assert.equal((await request(db, userId, '/api/attendance/checkin', { userId, ...office })).status, 200);
        const t0 = Date.parse(db.attendance.find((r: { userId: string }) => r.userId === userId).checkInTime);
        for (const minutes of [6, 12, 22]) {
            const ping = await request(db, userId, '/api/attendance/location-ping', { userId, ...office, accuracy: 10 }, 'POST', new Date(t0 + minutes * 60000).toISOString());
            assert.equal(ping.body.accepted, true);
        }
    }
    assert.deepEqual(workAreaAlerts.map(a => [a.userId, a.kind]), [['employee', 'outside']]);
    const today = await request(db, 'admin', '/api/attendance/today', {}, 'GET');
    assert.ok(today.body.workArea.polygon.length >= 3);
    const flags = Object.fromEntries(today.body.records.map((r: { userId: string, workArea: unknown }) => [r.userId, r.workArea]));
    assert.equal(flags.employee.outside, true);
    assert.equal(flags.driver, null);
    const t0 = Date.parse(db.attendance[0].checkInTime);
    assert.equal((await request(db, 'employee', '/api/attendance/checkout', { userId: 'employee', ...office }, 'POST', new Date(t0 + 30 * 60000).toISOString())).status, 200);
    assert.deepEqual(workAreaAlerts.map(a => a.kind), ['outside', 'checkout']);
    // After check-out the point is refused again.
    assert.equal((await request(db, 'employee', '/api/attendance/location-ping', { userId: 'employee', ...office }, 'POST', new Date(t0 + 40 * 60000).toISOString())).status, 409);
    assert.equal(workAreaAlerts.length, 2);
});

test('work-area settings are Admin/Executive only and validated', async () => {
    const db = fixture();
    assert.equal((await request(db, 'employee', '/api/hr/work-area', { enabled: true })).status, 403);
    assert.equal((await request(db, 'admin', '/api/hr/work-area', { polygon: [[1, 2]] })).status, 422);
    const saved = await request(db, 'admin', '/api/hr/work-area', { enabled: true, outsideMinutes: 20 });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.settings.attendance.workArea.enabled, true);
    assert.equal(saved.body.settings.attendance.workArea.outsideMinutes, 20);
    assert.equal(saved.body.settings.attendance.workArea.updatedBy, 'admin');
    assert.ok(saved.body.workArea.polygon.length >= 3);
});

test('overtime suggestion before check-out is for the signed-in person only', async () => {
    const db = fixture();
    db.attendance.push({ id: 'A1', userId: 'employee', date: '2026-11-01', checkInTime: '2026-11-01T01:00:00.000Z', shiftEndAt: '2026-11-01T10:00:00.000Z' });
    const early = await request(db, 'employee', '/api/attendance/overtime-suggestion', {}, 'GET', '2026-11-01T10:10:00.000Z');
    assert.equal(early.body.suggestion, null);
    const late = await request(db, 'employee', '/api/attendance/overtime-suggestion', {}, 'GET', '2026-11-01T11:40:00.000Z');
    assert.equal(late.body.suggestion.startTime, '17:00');
    assert.equal(late.body.suggestion.endTime, '18:40');
    const other = await request(db, 'lead', '/api/attendance/overtime-suggestion', { userId: 'employee' }, 'GET', '2026-11-01T11:40:00.000Z');
    assert.equal(other.body.suggestion, null);
});
