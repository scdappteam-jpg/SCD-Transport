import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const anywhere = require('../src/server/checkin-anywhere.cjs');
const hr = require('../src/server/hr-security.cjs');
const area = require('../src/server/work-area-geofence.cjs');
const dashboard = require('../src/server/attendance-dashboard.cjs');

const users = [
    { id: 'drv', role: 'Driver' }, { id: 'wdrv', role: 'Driver', driverGroup: 'Warehouse' },
    { id: 'sit', role: 'WH3_TeamLeader', code: 'SIT_WHL_01', isTestAccount: true },
    { id: 'sitplain', role: 'Team_Transport', code: 'SIT_TRANSPORT_02', name: 'SIT_Transport_02' },
    { id: 'empdrv', role: 'Employee', code: 'SCD901' }, { id: 'six', role: 'Employee', code: 'SCD902' }, { id: 'eng', role: 'Employee', code: 'SCD903' },
    { id: 'lift', role: 'WH_Staff', code: 'SCD904' }, { id: 'clerk', role: 'Employee', code: 'SCD905' }, { id: 'admin', role: 'Admin', code: 'SCD906' }
];
const position = (text: string) => ({ position: text, assignedLocationIds: ['W'] });
const db = {
    users,
    hr: {
        settings: { attendance: { enforceAssignedLocations: true } },
        checkInLocations: [{ id: 'W', name: 'WH3', latitude: 13.7044, longitude: 100.7511, radiusMeters: 100 }],
        employeeProfiles: {
            empdrv: position('ขับรถ'), six: position('ขับ 6 ล้อ (ชุด A)'), eng: position('Driver'),
            lift: position('หัวหน้าทีมหาของ (โฟล์คลิฟท์) ทีม A'), clerk: position('ธุรการ / แมสเซนเจอร์')
        }
    }
};
const FAR = { latitude: 18.79, longitude: 98.98 };

test('every driver and test account can check in and out anywhere', () => {
    for (const id of ['drv', 'wdrv', 'sit', 'sitplain', 'empdrv', 'six', 'eng']) {
        const r = hr.attendanceLocation(db, id, FAR.latitude, FAR.longitude);
        assert.equal(r.geofenceExempt, true, id);
        assert.equal(r.insideAllowedRadius, false, id);
    }
    assert.deepEqual(['drv', 'sit', 'empdrv'].map(id => anywhere.reason(db, users.find(u => u.id === id))), ['driver', 'test', 'driver-job']);
});

test('everyone else still has to be at their site', () => {
    for (const id of ['lift', 'clerk', 'admin']) {
        assert.throws(() => hr.attendanceLocation(db, id, FAR.latitude, FAR.longitude), /นอกจุดลงเวลา/, id);
        assert.equal(hr.attendanceLocation(db, id, 13.7044, 100.7511).insideAllowedRadius, true, id);
    }
    assert.equal(anywhere.reason(db, { id: 'x', role: 'WH_Staff', position: 'ขับโฟล์คลิฟท์' }), '');
});

test('they do not set off "outside the work area" alerts', () => {
    const record = { userId: '', date: '2026-12-23' };
    for (const id of ['drv', 'sit', 'sitplain', 'empdrv']) assert.equal(area.applies(db, users.find(u => u.id === id), record), false, id);
    for (const id of ['lift', 'clerk']) assert.equal(area.applies(db, users.find(u => u.id === id), record), true, id);
});

test('the attendance page does not name a site the driver was not at', () => {
    const at = '2026-12-23T02:00:00.000Z';
    const row = { id: 'A1', userId: 'empdrv', date: '2026-12-23', checkInTime: at, checkInLocationName: 'WH3', geofenceExempt: true, attendanceStatus: 'outside_zone', shiftStart: '09:00' };
    const view = dashboard.dayView({ ...db, attendance: [row] }, users[9], '2026-12-23', { canView: () => true, nowIso: at });
    assert.equal(view.rows[0].location, 'นอกจุด (อนุญาต)');
    assert.equal(view.rows[0].period, 'morning', 'keeps the shift the driver picked');
});
