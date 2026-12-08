import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const web = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/legacy/styles.css', import.meta.url), 'utf8');

function boxes(orderFilter = 'all') {
    const start = web.indexOf('const ORDER_ALERT_DONE = [');
    const end = web.indexOf('\n}\n', web.indexOf('function orderAlertBox(key, jobs) {')) + 3;
    const ctx: Record<string, unknown> = { state: { orderFilter }, safeHtml: (v: unknown) => String(v ?? '').replace(/</g, '&lt;') };
    vm.runInNewContext(web.slice(start, end) + '\nthis.ORDER_ALERTS = ORDER_ALERTS; this.orderAlertBox = orderAlertBox;', ctx);
    return ctx as { ORDER_ALERTS: Record<string, { match: (j: object, now: number) => boolean }>; orderAlertBox: (k: string, jobs: object[]) => string };
}

test('flight-soon box shows six Houses (earliest flight first) and a count, not every House', () => {
    const { ORDER_ALERTS, orderAlertBox } = boxes();
    const now = Date.parse('2026-12-07T06:00:00Z');
    const jobs = Array.from({ length: 65 }, (_, i) => ({ houseNumber: 'H' + String(i).padStart(2, '0'), status: 'Pending', flightTime: new Date(now + (64 - i + 1) * 3 * 60000).toISOString() }));
    const soon = jobs.filter(j => ORDER_ALERTS.flightSoon.match(j, now));
    assert.equal(soon.length, 65);
    const html = orderAlertBox('flightSoon', soon);
    assert.equal((html.match(/class="order-alert-chip"/g) || []).length, 6);
    assert.match(html, /data-quick-house="H64"/, 'earliest flight first');
    assert.match(html, /และอีก 59 งาน/);
    assert.match(html, /เครื่องออกภายใน 4 ชั่วโมง · 65 งาน/);
    assert.match(html, /state\.orderFilter='flightSoon'/, '"see all" opens the same jobs the box counts');
    assert.equal(ORDER_ALERTS.flightSoon.match({ status: 'XRayPassed', flightTime: new Date(now + 3600000).toISOString() }, now), false);
    assert.equal(ORDER_ALERTS.flightSoon.match({ status: 'Cancelled', flightTime: new Date(now + 3600000).toISOString() }, now), false, 'a cancelled job never counts');
});

test('when its filter is on, the box offers the way back to all jobs', () => {
    assert.match(boxes('reXray').orderAlertBox('reXray', [{ houseNumber: 'H1' }]), /state\.orderFilter='all'.*แสดงทุกงาน/);
});

test('the job list filter understands the box filters and the old House dump is gone', () => {
    assert.match(web, /if \(ORDER_ALERTS\[filter\]\) return ORDER_ALERTS\[filter\]\.match\(job, Date\.now\(\)\)/);
    assert.doesNotMatch(web, /urgentJobs\.map\(j => j\.houseNumber\)\.join/);
    assert.match(css, /\.order-alert-chip\{[^}]*font-variant-numeric:tabular-nums/);
});
