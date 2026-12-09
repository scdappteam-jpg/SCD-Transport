import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const wizard = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');

test('after check-out the phone shows the day as done instead of waiting for GPS', () => {
    assert.match(mobile, /attState\.todayDone = record \? null : \(res\.records \|\| \[\]\)\.find\(r => r\.userId === user\.id && \(r\.checkOutTime \|\| r\.missingCheckOut\) && r\.isSimulation !== true\)/);
    assert.match(mobile, /attState\.currentRecord = null;\n\s+attState\.todayDone = res\.record;/, 'set right after a successful check-out');
    assert.match(mobile, /\} else if \(attState\.todayDone\) \{\n\s+renderAttendanceDayDone\(attState\.todayDone\);/);
    assert.match(mobile, /att-day-done :is\(\.att-camera-area,#attGpsStatus,#attGeofenceStatus,#attOpenGpsBtn,#attSelectors,#attCheckinBtn,#attTrackingStatus,\.att-pin-note\)\{display:none!important\}/);
    assert.match(mobile, /ลงเวลาครบแล้ววันนี้ ✓/);
    assert.match(mobile, /if \(button && !attState\.currentRecord && !attState\.todayDone\) \{/, 'a GPS result never re-opens check-in on a finished day');
    assert.match(wizard, /case 'checkin': return dayDone\(\) \? \[null\]/, 'the driver screen does not send a checked-out driver back to check-in');
});
