import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const issue = require('../src/server/cargo-issue-plan.cjs');
const wizard = require('../public/legacy/driver-wizard.js');
const { route, valid } = require('./helpers/pickup-flow-fixture.cjs');

// Findings from the SIT run of Master 297-78936616 (3 Houses, one truck, three pickup stops).
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const A = { id: 'SIT-DRV-A', name: 'SIT Driver A', role: 'Driver', vehiclePlate: 'SIT-A-1' };
const PLAN: Record<string, number> = { 'SIT-H1': 1, 'SIT-H2': 14, 'SIT-H3': 4 };
type Job = Record<string, unknown> & { houseNumber: string };
type Db = { users: typeof A[]; activityLogs: unknown[]; attachments: unknown[]; jobs: Job[] };

test('after stop 1 is picked up, stop 2 opens at "arrived at pickup", so every stop gets its own arrival photo', async () => {
    const d: Db = { users: [A], activityLogs: [], attachments: [], jobs: Object.entries(PLAN).map(([houseNumber, n]) => ({
        houseNumber, mawbNumber: 'SIT-M', pieceCount: String(n), packageCounts: { CTN: n }, status: 'Pending', csConfirmed: true, updatedAt: 'plan',
        customerName: 'SIT ' + houseNumber, pickupLocation: 'SIT place ' + houseNumber, flightNo: 'TBC', csInvoiceNo: 'SIT-INV', csContactName: 'SIT', csContactPhone: 'SIT' })) };
    issue.apply(d, { requestId: 'sit-e2e-findings-1', pages: [{ driverId: A.id, driverName: A.name, vehiclePlate: A.vehiclePlate,
        jobs: d.jobs.map((j: Job) => ({ houseNumber: j.houseNumber, updatedAt: 'plan' })) }] }, 'sit-cs', { now: '2026-12-14T01:00:00Z' });
    const h = 'SIT-H1', ev = { ...valid(), houseNumber: h, houseNumbers: [h], pieceCount: '1', pickupItems: [{ houseNumber: h, carton: '1', pickupDestination: 'WH3' }] };
    for (const s of ['route-start', 'checkin']) assert.equal((await route(d, s, { houseNumber: h, houseNumbers: [h] }, A)).status, 200, s);
    for (const s of ['load', 'complete']) assert.equal((await route(d, s, ev, A)).status, 200, s);
    const next = d.jobs.find((j: Job) => j.houseNumber === 'SIT-H2')!;
    assert.equal(next.checkInAt, undefined, 'stop 1 did not check in stop 2');
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-H2', unlocked: true, jobs: [next], round: d.jobs, local: {} }), 'arrive');
});

test('a save the server just returned is not rolled back by an older bootstrap copy', () => {
    const src = read('public/legacy/mobile.js');
    const body = src.slice(src.indexOf('const freshSavedJobs'), src.indexOf('async function api('));
    const make = new Function('state', body + '; return { rememberSavedJobs, mergeSavedJobs };');
    const state: { dashboard: { jobs: Job[] } } = { dashboard: { jobs: [{ houseNumber: 'H', status: 'AOTQueueBooked', updatedAt: '2026-12-15T00:00:00Z' }] } };
    const fns = make(state);
    fns.rememberSavedJobs({ ok: true, job: { houseNumber: 'H', status: 'AOTQueueApproved', updatedAt: '2026-12-15T00:01:00Z' } });
    assert.equal(state.dashboard.jobs[0].status, 'AOTQueueApproved', 'screen moves on at once');
    const stale = [{ houseNumber: 'H', status: 'AOTQueueBooked', updatedAt: '2026-12-15T00:00:00Z', other: 1 }];
    assert.equal(fns.mergeSavedJobs(stale)[0].status, 'AOTQueueApproved', 'older bootstrap does not undo the step');
    const newer = [{ houseNumber: 'H', status: 'Loading', updatedAt: '2026-12-15T00:05:00Z' }];
    assert.equal(fns.mergeSavedJobs(newer)[0].status, 'Loading', 'a newer server copy wins');
    assert.match(src, /rememberSavedJobs\(data\);\n\s+return data;/);
    assert.match(src, /state\.dashboard = data\.dashboard;\n\s+if \(Array\.isArray\(state\.dashboard\?\.jobs\)\) state\.dashboard\.jobs = mergeSavedJobs/);
});

test('screens use clear labels: packing, Permit, QC photo, remove row, AOT queue number, signed-in user', () => {
    const app = read('public/legacy/app.js'), mobile = read('public/legacy/mobile.js'), html = read('public/legacy/mobile.html');
    assert.doesNotMatch(app, /u_admin_01/, 'Cargo Transfer sends the signed-in user');
    assert.match(app, /const sourceJobs = groupWizardSelectedJobs\(\);/, 'lanes carry only the picked Houses');
    assert.match(app, /carton: Object\.entries\(job\.packageCounts/, 'pickup form shows "1 PLT / 70 CTN"');
    assert.match(html, /value="permit"> ใบ Permit \(ใบอนุญาตส่งออก\) \/ Permit</);
    assert.match(html, /id="aotQueueNo"/);
    assert.match(mobile, /aotQueueNo: \$\("#aotQueueNo"\)/);
    assert.match(mobile, />ลบแถวนี้</);
    assert.doesNotMatch(read('public/legacy/mobile-quality.js'), /ระบบอ่านบาร์โค้ดตรงกับแท็ก/);
    assert.match(read('public/legacy/driver-wizard.js'), /รับแล้ว · อยู่บนรถ/);
});
