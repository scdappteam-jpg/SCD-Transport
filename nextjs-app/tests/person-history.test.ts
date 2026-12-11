import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const history = require('../src/server/person-history.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-11T05:00:00Z');

const db = {
    users: [
        { id: 'U-ADMIN', role: 'Admin', code: 'SCD001', name: 'Admin' },
        { id: 'U-LEAD', role: 'WH3_TeamLeader', code: 'SCD010', name: 'หัวหน้า' },
        { id: 'U-A', role: 'WH_Staff', code: 'SCD005', name: 'สมศรี ใจดี', nickname: 'ศรี' },
        { id: 'U-B', role: 'Driver', code: 'SCD105', name: 'สมชาย' }
    ],
    hr: {
        employeeProfiles: { 'U-A': { supervisorId: 'U-LEAD', position: 'พนักงานคลัง' } },
        leaveRequests: [{ id: 'LV-1', employeeId: 'U-A', type: 'sick', startDate: '2026-12-08', endDate: '2026-12-08', days: 1, status: 'approved' },
            { id: 'LV-2', employeeId: 'U-A', type: 'personal', startDate: '2026-12-09', endDate: '2026-12-09', days: 1, status: 'rejected' }],
        otRequests: [{ id: 'OT-1', employeeId: 'U-A', date: '2026-12-09', requestedHours: 2, actualHours: 1.5, status: 'done' }]
    },
    attendance: [
        { id: 'A1', userId: 'U-A', date: '2026-12-10', checkInTime: '2026-12-10T01:00:00Z', checkOutTime: '2026-12-10T10:30:00Z' },
        { id: 'A2', userId: 'U-A', date: '2026-12-07', checkInTime: '2026-12-07T01:00:00Z', missingCheckOut: true },
        { id: 'A3', userId: 'U-A', date: '2026-12-11', checkInTime: '2026-12-11T01:00:00Z', isSimulation: true },
        { id: 'A4', userId: 'U-A', date: '2026-10-01', checkInTime: '2026-10-01T01:00:00Z', checkOutTime: '2026-10-01T09:00:00Z' }
    ],
    activityLogs: [{ houseNumber: 'H1', activityType: 'InboundOpened', startTime: '2026-12-10T02:00:00Z', userId: 'U-A' },
        { houseNumber: 'H2', activityType: 'XRay', startTime: '2026-12-10T03:00:00Z', userId: 'U-B' }]
};
const user = (id: string) => db.users.find(u => u.id === id);

test('search finds by code, name or nickname, best match first', () => {
    assert.deepEqual(history.search(db, user('U-ADMIN'), 'scd005').map((p: { id: string }) => p.id), ['U-A']);
    assert.deepEqual(history.search(db, user('U-ADMIN'), 'ศรี').map((p: { id: string }) => p.id), ['U-A']);
    assert.deepEqual(history.search(db, user('U-ADMIN'), 'SCD1').map((p: { id: string }) => p.id), ['U-B']);
    assert.deepEqual(history.search(db, user('U-ADMIN'), ''), []);
});

test('search and history only show people the viewer may see', () => {
    assert.deepEqual(history.search(db, user('U-LEAD'), 'สม').map((p: { id: string }) => p.id), ['U-A']);
    assert.deepEqual(history.search(db, user('U-B'), 'สม').map((p: { id: string }) => p.id), ['U-B']);
    assert.throws(() => history.history(db, user('U-B'), 'U-A', { now: NOW }), (e: { statusCode: number }) => e.statusCode === 403);
    assert.throws(() => history.history(db, user('U-ADMIN'), 'nobody', { now: NOW }), (e: { statusCode: number }) => e.statusCode === 404);
});

test('history covers the last 30 days by default and skips test check-ins', () => {
    const h = history.history(db, user('U-LEAD'), 'U-A', { now: NOW });
    assert.equal(h.from, '2026-11-12');
    assert.equal(h.to, '2026-12-11');
    assert.deepEqual(h.attendance.map((r: { id: string }) => r.id), ['A1', 'A2']);
    assert.equal(h.attendance[0].workedMinutes, 570);
    assert.deepEqual(h.summary, { daysWorked: 2, workedHours: 9.5, missingCheckOut: 1, workSteps: 1, houses: 1, leaveDays: 1, otHours: 1.5 });
    assert.equal(h.work[0].activityType, 'InboundOpened');
    assert.equal(h.lastAttendance.id, 'A1');
});

test('date range is checked', () => {
    assert.throws(() => history.range('2026-12-10', '2026-12-01'), /ไม่เกินวันที่สิ้นสุด/);
    assert.throws(() => history.range('2025-01-01', '2026-12-01'), /ไม่เกิน 1 ปี/);
    assert.deepEqual(history.range('2026-10-01', '2026-10-31'), { from: '2026-10-01', to: '2026-10-31' });
});

test('the check-out refusal names the last recorded times', () => {
    assert.equal(history.lastAttendanceText(null), 'ยังไม่เคยมีการเช็คอินในระบบ');
    const text = history.lastAttendanceText(history.lastAttendance(db, 'U-A'));
    assert.match(text, /^เช็คอินล่าสุด 10 ธ\.ค\. 08:00 · เช็คเอาต์แล้ว 10 ธ\.ค\. 17:30$/);
});

test('server, mobile and web are wired', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/people\/history"/);
    assert.match(api, /myLast: viewer \? personHistory\.lastAttendance\(db, viewer\.id\) : null/);
    assert.match(api, /code: "NO_OPEN_CHECKIN"/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /attState\.myLast = res\.myLast \|\| null/);
    assert.match(mobile, /err\.code === "NO_OPEN_CHECKIN"/);
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /id="attCheckinBtn"[^>]*class="att-btn-main att-btn-in"/);
    assert.match(html, /id="attCheckoutBtn"[^>]*class="att-btn-main att-btn-out"[^>]*>ออกงาน · เช็คเอาต์</);
    assert.match(html, /id="attLastLine"/);
    const app = read('../public/legacy/app.js');
    assert.match(app, /PERSON_HISTORY_VIEWS = \["dashboard", "attendance", "staff", "hr"\]/);
    assert.match(read('../public/legacy/index.html'), /person-history\.js\?v=/);
});
