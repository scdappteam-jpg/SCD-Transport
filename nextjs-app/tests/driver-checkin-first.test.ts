import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');

test('drivers open the app on check-in first', () => {
    assert.match(mobile, /if \(role === "Driver"\) return \[ "attendance", "pickup" \];/);
    assert.match(mobile, /if \(!attendance\) return driverCheckinFirst\(\);/);
    const fn = mobile.slice(mobile.indexOf('function driverCheckinFirst()'), mobile.indexOf('function passwordForUser'));
    assert.match(fn, /currentUser\(\)\?\.role !== "Driver" \|\| driverCheckinFirst\.userMoved/, 'only drivers, until they choose another screen');
    assert.match(fn, /if \(!driverCheckinFirst\.shown\)/, 'check-in is opened once; later refreshes keep the work screen');
    assert.match(mobile, /closest\?\.\("\[data-mnav\]"\)\) driverCheckinFirst\.userMoved = true/);
    assert.match(fn, /showMnav\("work"\)/);
    assert.match(fn, /showTab\("attendance"\)/);
});

test('drivers do not pick a zone or job type before check-in', () => {
    assert.match(mobile, /if \(selectors\) selectors\.hidden = currentUser\(\)\?\.role === "Driver";/);
    // Check-in still records a place and job type without the pickers.
    assert.match(mobile, /const zone = \$\("#attZoneSelect"\)\?\.value \|\| attState\.currentLocation\?\.name \|\| "";/);
    assert.match(mobile, /Driver:"Transport"/);
    assert.match(html, /drivercheckin=20261204/);
});
