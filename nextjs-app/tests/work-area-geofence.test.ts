import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const geo = require('../src/server/work-area-geofence.cjs');
const overtime = require('../src/server/attendance-overtime.cjs');

const TERMINAL = { latitude: 13.69, longitude: 100.75 };        // inside Suvarnabhumi
const LAT_KRABANG = { latitude: 13.7, longitude: 100.715 };     // west of the airport, outside
const BANGKOK = { latitude: 13.7466, longitude: 100.5393 };     // far away

function fixture(enabled = true) {
    return {
        users: [
            { id: 'wh', code: 'SCD901', role: 'WH_Staff' },
            { id: 'drv', code: 'SCD902', role: 'Driver' },
            { id: 'lead', code: 'SCD903', role: 'WH3_TeamLeader' },
            { id: 'admin', code: 'SCD904', role: 'Admin' },
            { id: 'exec', code: 'SCD905', role: 'Executive' },
            { id: 'gone', code: 'SCD906', role: 'Admin', status: 'Inactive' }
        ],
        hr: { settings: { attendance: { workArea: { enabled } as Record<string, unknown> } }, otRequests: [] as Record<string, unknown>[] },
        attendance: [] as Record<string, unknown>[]
    };
}

function shift(userId: string, extra: Record<string, unknown> = {}): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any -- test record
    return { id: `ATT-${userId}`, userId, date: '2026-12-14', checkInTime: '2026-12-14T01:00:00.000Z', shiftEndAt: '2026-12-14T10:00:00.000Z', ...extra };
}

test('the default boundary is Suvarnabhumi: terminal inside, Lat Krabang and Bangkok outside', () => {
    const polygon = geo.settings(fixture()).polygon;
    assert.equal(polygon.length, geo.DEFAULT_POLYGON.length);
    assert.equal(geo.distanceOutside(TERMINAL.latitude, TERMINAL.longitude, polygon), 0);
    const near = geo.distanceOutside(LAT_KRABANG.latitude, LAT_KRABANG.longitude, polygon);
    assert.ok(near > 500 && near < 3000, `Lat Krabang is ${near} m outside`);
    assert.ok(geo.distanceOutside(BANGKOK.latitude, BANGKOK.longitude, polygon) > 15000);
});

test('the GPS margin and the point accuracy are allowed before someone counts as outside', () => {
    const db = fixture();
    // ~100 m west of the boundary's west corner.
    const edge = { latitude: 13.65432, longitude: 100.7212 };
    assert.equal(geo.check(db, edge).outside, false);
    db.hr.settings.attendance.workArea = { enabled: true, marginMeters: 0 };
    assert.equal(geo.check(db, edge).outside, true);
    assert.equal(geo.check(db, { ...edge, accuracyMeters: 200 }).outside, false);
});

test('on by default unless an Admin turned it off, and never for drivers or simulation records', () => {
    assert.equal(geo.applies({ hr: {} }, { role: 'WH_Staff' }, shift('wh')), true);
    assert.equal(geo.settings({ hr: {} }).enabled, true);
    assert.equal(geo.applies(fixture(false), { role: 'WH_Staff' }, shift('wh')), false);
    const db = fixture();
    assert.equal(geo.applies(db, db.users[0], shift('wh')), true);
    assert.equal(geo.applies(db, db.users[1], shift('drv')), false);
    assert.equal(geo.applies(db, db.users[0], shift('wh', { isSimulation: true })), false);
    assert.equal(geo.publicSettings(fixture(false)), null);
    assert.ok(geo.publicSettings(db).polygon.length >= 3);
});

test('alerts once after the set minutes outside; coming back resets the clock', () => {
    const db = fixture();
    const user = db.users[0], record = shift('wh');
    const at = (m: number) => new Date(Date.parse('2026-12-14T03:00:00.000Z') + m * 60000).toISOString();
    assert.equal(geo.onPing(db, user, record, BANGKOK, at(0)), null);
    assert.equal(geo.onPing(db, user, record, BANGKOK, at(10)), null);
    assert.equal(geo.onPing(db, user, record, TERMINAL, at(12)), null);
    assert.equal(record.workArea.outsideSince, null);
    assert.equal(geo.onPing(db, user, record, BANGKOK, at(20)), null);
    const alert = geo.onPing(db, user, record, BANGKOK, at(36));
    assert.equal(alert.kind, 'outside');
    assert.match(alert.body, /^SCD901 /);
    assert.doesNotMatch(alert.body, /WH_Staff|wh /);
    assert.equal(geo.onPing(db, user, record, BANGKOK, at(50)), null, 'once per shift');
    assert.equal(geo.onPing(db, db.users[1], shift('drv'), BANGKOK, at(50)), null, 'drivers never');
});

test('checking out outside the area alerts; inside does not', () => {
    const db = fixture();
    assert.equal(geo.onCheckout(db, db.users[0], shift('wh'), TERMINAL, '2026-12-14T10:00:00.000Z'), null);
    assert.equal(geo.onCheckout(db, db.users[0], shift('wh'), LAT_KRABANG, '2026-12-14T10:00:00.000Z').kind, 'checkout');
    assert.equal(geo.onCheckout(db, db.users[1], shift('drv'), BANGKOK, '2026-12-14T10:00:00.000Z'), null);
});

test('forgot check-out: after shift end + 60 min, last point outside or silent; OT pushes it later', () => {
    const db = fixture();
    const outside = shift('wh', { latestLocation: { ...BANGKOK, at: '2026-12-14T10:20:00.000Z' } });
    const inside = shift('lead', { id: 'ATT-lead', latestLocation: { ...TERMINAL, at: '2026-12-14T10:50:00.000Z' } });
    const silent = shift('admin', { id: 'ATT-admin', latestLocation: { ...TERMINAL, at: '2026-12-14T09:00:00.000Z' } });
    const driver = shift('drv', { latestLocation: { ...BANGKOK, at: '2026-12-14T10:20:00.000Z' } });
    const closed = shift('exec', { checkOutTime: '2026-12-14T10:01:00.000Z', latestLocation: { ...BANGKOK, at: '2026-12-14T10:01:00.000Z' } });
    db.attendance.push(outside, inside, silent, driver, closed);
    assert.deepEqual(geo.tick(db, Date.parse('2026-12-14T10:59:00.000Z')), []);
    const alerts = geo.tick(db, Date.parse('2026-12-14T11:01:00.000Z'));
    assert.deepEqual(alerts.map((a: { record: { id: string } }) => a.record.id).sort(), ['ATT-admin', 'ATT-wh']);
    assert.equal(alerts.find((a: { record: { id: string } }) => a.record.id === 'ATT-wh').kind, 'forgotCheckout');
    assert.deepEqual(geo.tick(db, Date.parse('2026-12-14T12:00:00.000Z')), [], 'once per shift');

    const ot = fixture();
    ot.hr.otRequests.push({ employeeId: 'wh', status: 'pendingLead', date: '2026-12-14', startTime: '17:00', endTime: '20:00' });
    ot.attendance.push(shift('wh', { latestLocation: { ...BANGKOK, at: '2026-12-14T10:20:00.000Z' } }));
    assert.deepEqual(geo.tick(ot, Date.parse('2026-12-14T11:01:00.000Z')), [], 'OT until 20:00 Bangkok');
    assert.equal(geo.tick(ot, Date.parse('2026-12-14T14:01:00.000Z')).length, 1);
    assert.deepEqual(geo.tick(fixture(false), Date.parse('2026-12-14T14:01:00.000Z')), []);
});

test('recipients: active Admin/Executive and step-1 leads, plus a separate reminder for the person', () => {
    const db = fixture();
    assert.deepEqual(geo.recipients(db, db.users[0], ['lead']).sort(), ['admin', 'exec', 'lead']);
    assert.match(geo.employeeMessage('forgotCheckout', geo.settings(db)).body, /โอที/);
});

test('admin settings are validated, keep what is not sent, and can reset the boundary', () => {
    const db = fixture(false);
    const saved = geo.readSettings(db, { enabled: true, polygon: [[13.6, 100.7], [13.6, 100.8], [13.7, 100.8]], outsideMinutes: 20 });
    assert.equal(saved.enabled, true);
    assert.equal(saved.polygon.length, 3);
    assert.equal(saved.outsideMinutes, 20);
    assert.equal(saved.afterShiftMinutes, 60);
    assert.throws(() => geo.readSettings(db, { polygon: [[13.6, 100.7]] }), /อย่างน้อย 3 จุด/);
    assert.throws(() => geo.readSettings(db, { outsideMinutes: 1 }), /5–240/);
    assert.throws(() => geo.readSettings(db, { enabled: 'yes' }));
    assert.equal(geo.readSettings(db, { polygon: 'default' }).polygon.length, geo.DEFAULT_POLYGON.length);
});

test('OT at check-out is suggested 30+ min past shift end, from the end of any OT already asked', () => {
    const db = fixture();
    const record = shift('wh');
    assert.equal(overtime.suggestion(db, record, Date.parse('2026-12-14T10:29:00.000Z')), null);
    const s = overtime.suggestion(db, record, Date.parse('2026-12-14T11:20:00.000Z'));
    assert.deepEqual({ date: s.date, startTime: s.startTime, endTime: s.endTime, minutes: s.minutes, shiftEnd: s.shiftEnd }, { date: '2026-12-14', startTime: '17:00', endTime: '18:20', minutes: 80, shiftEnd: '17:00' });
    assert.ok(s.reasons.length >= 3);
    db.hr.otRequests.push({ employeeId: 'wh', status: 'approved', date: '2026-12-14', startTime: '17:00', endTime: '18:00' });
    assert.equal(overtime.suggestion(db, record, Date.parse('2026-12-14T11:20:00.000Z')), null, 'only 20 min past the OT');
    assert.equal(overtime.suggestion(db, record, Date.parse('2026-12-14T11:45:00.000Z')).startTime, '18:00');
    db.hr.otRequests[0].status = 'rejected';
    assert.equal(overtime.suggestion(db, record, Date.parse('2026-12-14T11:20:00.000Z')).startTime, '17:00');
    assert.equal(overtime.suggestion(db, shift('drv', { shiftEndAt: undefined }), Date.parse('2026-12-14T23:00:00.000Z')), null, 'no shift, no prompt');
    assert.equal(overtime.suggestion(db, shift('wh', { isSimulation: true }), Date.parse('2026-12-14T11:20:00.000Z')), null);
});

test('a night shift past midnight gets an OT window that starts on the shift-end date', () => {
    const record = shift('wh', { date: '2026-12-14', checkInTime: '2026-12-14T15:00:00.000Z', shiftEndAt: '2026-12-15T00:00:00.000Z' });
    const s = overtime.suggestion(fixture(), record, Date.parse('2026-12-15T01:05:00.000Z'));
    assert.deepEqual([s.date, s.startTime, s.endTime], ['2026-12-15', '07:00', '08:05']);
});

test('the attendance map draws the work area and flags people outside it', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(read('../public/legacy/osm-map.js'), /L\.polygon\(ring,/);
    const app = read('../public/legacy/app.js');
    assert.match(app, /attDash\.workArea = attRes\.workArea/);
    assert.match(app, /lines, areas, overlayHtml: badge/);
    assert.match(app, /outside-area/);
    assert.match(app, /api\("\/api\/hr\/work-area"/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /api\("\/api\/attendance\/overtime-suggestion"/);
    assert.match(mobile, /startedAt \+ 15 \* 60 \* 60 \* 1000/);
});
