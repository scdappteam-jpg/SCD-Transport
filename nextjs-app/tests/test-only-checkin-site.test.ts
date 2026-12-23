import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const hr = require('../src/server/hr-security.cjs');
const srs = require('../src/server/srs-alerts.cjs');

// Thai Airways cargo warehouse 1 (Google Maps pin), 300 m, test accounts only.
const testSite = { id: 'LOC-TEST', name: 'คลังสินค้าการบินไทย (ทดสอบ)', latitude: 13.7059211, longitude: 100.7494706, radiusMeters: 300, active: true, testOnly: true };
const wh3 = { id: 'LOC-WH3', name: 'WH3', latitude: 13.69, longitude: 100.76, radiusMeters: 200, active: true };
const db = (assigned: string[] = []) => ({
    users: [{ id: 'T1', role: 'WH_Staff', isTestAccount: true }, { id: 'U1', role: 'WH_Staff' }],
    hr: { checkInLocations: [wh3, testSite], employeeProfiles: { T1: { assignedLocationIds: assigned }, U1: { assignedLocationIds: assigned } }, settings: { attendance: { enforceAssignedLocations: true } } }
});
const near = [13.7068, 100.7500]; // ~100 m from the pin

test('a test account can check in within 300 m of the test-only site', () => {
    const r = hr.attendanceLocation(db(), 'T1', near[0], near[1]);
    assert.equal(r.insideAllowedRadius, true);
    assert.equal(r.nearestLocation.id, 'LOC-TEST');
});

test('a test account keeps the test site even when it has assigned real sites', () => {
    assert.equal(hr.attendanceLocation(db(['LOC-WH3']), 'T1', near[0], near[1]).nearestLocation.id, 'LOC-TEST');
});

test('a real employee cannot use the test-only site', () => {
    assert.throws(() => hr.attendanceLocation(db(), 'U1', near[0], near[1]), /นอกจุดลงเวลา/);
    const r = hr.attendanceLocation(db(), 'U1', near[0], near[1], { enforce: false });
    assert.equal(r.insideAllowedRadius, false);
    assert.equal(r.nearestLocation.id, 'LOC-WH3');
});

// Robinson Lifestyle Lat Krabang (OpenStreetMap), 200 m, test accounts and Admin only.
const robinson = { id: 'LOC-ROB', name: 'โรบินสัน ลาดกระบัง (ทดสอบ)', latitude: 13.7199534, longitude: 100.7249486, radiusMeters: 200, active: true, testOnly: true };
const robinsonDb = () => ({
    users: [{ id: 'A1', role: 'Admin' }, { id: 'T1', role: 'WH_Staff', isTestAccount: true }, { id: 'U1', role: 'WH_Staff' }],
    hr: { checkInLocations: [wh3, robinson], employeeProfiles: {}, settings: { attendance: { enforceAssignedLocations: true } } }
});

test('admin and test accounts can check in within 200 m of Robinson Lat Krabang', () => {
    const at150m = [13.7213, 100.7249486];
    for (const id of ['A1', 'T1']) {
        const r = hr.attendanceLocation(robinsonDb(), id, at150m[0], at150m[1]);
        assert.equal(r.insideAllowedRadius, true, id);
        assert.equal(r.nearestLocation.id, 'LOC-ROB', id);
    }
    assert.throws(() => hr.attendanceLocation(robinsonDb(), 'U1', at150m[0], at150m[1]), /นอกจุดลงเวลา/);
});

test('admin is refused beyond 200 m of Robinson Lat Krabang', () => {
    assert.throws(() => hr.attendanceLocation(robinsonDb(), 'A1', 13.7222, 100.7249486), /นอกจุดลงเวลา/);
});

test('outside every site a test account may still check in', () => {
    const r = hr.attendanceLocation(db(), 'T1', 18.79, 98.98);
    assert.equal(r.geofenceExempt, true);
    assert.equal(r.geofenceExemptionReason, 'test');
    assert.equal(r.insideAllowedRadius, false);
});

test('the test site never becomes the WH3 point or a real site', () => {
    assert.equal(srs.wh3Point({ hr: { checkInLocations: [testSite, wh3] } }).name, 'WH3');
    assert.equal(srs.wh3Point({ hr: { checkInLocations: [testSite] } }), null);
    assert.equal(hr.realSite(testSite), false);
    assert.equal(hr.siteUsableBy(testSite, { isTestAccount: true }), true);
    assert.equal(hr.siteUsableBy(testSite, { role: 'Admin' }), true);
    assert.equal(hr.siteUsableBy(testSite, { role: 'Executive' }), false);
});

test('HR form saves and shows the test-only flag', () => {
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(app, /testOnly: Boolean\(\$\("#hrLocationTestOnly"\)\?\.checked\)/);
    assert.match(app, /เฉพาะบัญชีทดสอบและแอดมิน \(พนักงานจริงเช็กอินที่จุดนี้ไม่ได้\)/);
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /testOnly: payload\.testOnly === true/);
});
