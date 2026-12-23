import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const hr = require('../src/server/hr-security.cjs');
const srs = require('../src/server/srs-alerts.cjs');

// A personal site: Dcondo Lat Krabang (Google Maps pin), 200 m, for one employee only.
const dcondo = { id: 'LOC-DC', name: 'Dcondo (SCD230)', latitude: 13.7212264, longitude: 100.7212354, radiusMeters: 200, active: true, onlyEmployeeIds: ['E230'] };
const wh3 = { id: 'LOC-WH3', name: 'WH3', latitude: 13.704377, longitude: 100.751109, radiusMeters: 100, active: true };
const db = (profiles: Record<string, unknown> = {}) => ({
    users: [{ id: 'E230', code: 'SCD230', role: 'People_Viewer' }, { id: 'E001', code: 'SCD001', role: 'WH_Staff' }, { id: 'A1', role: 'Admin' }, { id: 'T1', role: 'WH_Staff', isTestAccount: true }],
    hr: { checkInLocations: [wh3, dcondo], employeeProfiles: profiles, settings: { attendance: { enforceAssignedLocations: true } } }
});
const at150m = [13.7225764, 100.7212354];

test('the named employee can check in or out within 200 m of their personal site', () => {
    const r = hr.attendanceLocation(db(), 'E230', at150m[0], at150m[1]);
    assert.equal(r.insideAllowedRadius, true);
    assert.equal(r.nearestLocation.id, 'LOC-DC');
});

test('the personal site works even when the employee has other assigned sites', () => {
    const r = hr.attendanceLocation(db({ E230: { assignedLocationIds: ['LOC-WH3'] } }), 'E230', at150m[0], at150m[1]);
    assert.equal(r.nearestLocation.id, 'LOC-DC');
    assert.equal(r.insideAllowedRadius, true);
});

test('other staff, test accounts and Admin cannot use someone else\'s personal site', () => {
    for (const id of ['E001', 'T1', 'A1']) {
        // Test accounts may check in anywhere, but the personal site is still not theirs.
        if (id !== 'T1') assert.throws(() => hr.attendanceLocation(db(), id, at150m[0], at150m[1]), /นอกจุดลงเวลา/, id);
        assert.equal(hr.attendanceLocation(db(), id, at150m[0], at150m[1], { enforce: false }).nearestLocation.id, 'LOC-WH3', id);
    }
});

test('beyond 200 m the named employee is refused too', () => {
    assert.throws(() => hr.attendanceLocation(db(), 'E230', 13.7232, 100.7212354), /นอกจุดลงเวลา/);
});

test('a personal site is never a shared or WH3 site', () => {
    assert.equal(hr.personalSite(dcondo), true);
    assert.equal(hr.realSite(dcondo), false);
    assert.equal(hr.siteUsableBy(dcondo, { id: 'E230' }), true);
    assert.equal(hr.siteUsableBy(dcondo, { id: 'A1', role: 'Admin' }), false);
    assert.equal(hr.siteUsableBy({ ...dcondo, active: false }, { id: 'E230' }), false);
    assert.equal(srs.wh3Point({ hr: { checkInLocations: [dcondo] } }), null);
});

test('HR form saves employee codes and the server turns them into ids', () => {
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(app, /onlyEmployeeCodes: \$\("#hrLocationOnlyCodes"\)\?\.value/);
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /ไม่พบพนักงานรหัส/);
    assert.match(api, /testOnly: payload\.testOnly === true, onlyEmployeeIds,/);
});
