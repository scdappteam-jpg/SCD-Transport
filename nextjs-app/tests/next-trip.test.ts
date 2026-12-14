import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const issue = require('../src/server/cargo-issue-plan.cjs');
const wizard = require('../public/legacy/driver-wizard.js');
const { route, valid } = require('./helpers/pickup-flow-fixture.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Test data only: SIT drivers and Houses on an in-memory copy.
const A = { id: 'SIT-DRV-A', name: 'SIT Driver A', role: 'Driver', vehiclePlate: 'SIT-A-1' };
const B = { id: 'SIT-DRV-B', name: 'SIT Driver B', role: 'Driver', vehiclePlate: 'SIT-B-2' };
type Job = Record<string, unknown> & { houseNumber: string; status: string };
type Db = { users: typeof A[]; jobs: Job[]; activityLogs: unknown[]; attachments: unknown[] };
const house = (houseNumber: string): Job => ({ houseNumber, pieceCount: '3', packageCounts: { CTN: 3 }, status: 'Pending', csConfirmed: true, updatedAt: 'plan', flightNo: 'TBC', csInvoiceNo: 'SIT-INV', csContactName: 'SIT', csContactPhone: 'SIT' });
const db = (): Db => ({ users: [A, B], jobs: ['SIT-T1', 'SIT-T2', 'SIT-T3'].map(house), activityLogs: [], attachments: [] });
const job = (d: Db, h: string) => d.jobs.find(j => j.houseNumber === h)!;
const page = (d: Db, who: typeof A, houses: string[], extra = {}) => ({ driverId: who.id, driverName: who.name, vehiclePlate: who.vehiclePlate, jobs: houses.map(h => ({ houseNumber: h, updatedAt: String(job(d, h).updatedAt) })), ...extra });
const firstRound = (d: Db) => { issue.apply(d, { requestId: 'sit-trip-one-0001', pages: [page(d, A, ['SIT-T1'])] }, 'sit-cs'); return String(job(d, 'SIT-T1').batchId); };
const evidence = (h: string) => ({ ...valid(), houseNumber: h, houseNumbers: [h], pieceCount: '3', pickupItems: [{ houseNumber: h, carton: '3', pickupDestination: 'WH3' }] });
const at = (h: string) => ({ houseNumber: h, houseNumbers: [h] });

test('next trip: its own round, a note, and it waits until the first round reaches WH3', async () => {
    const d = db();
    const round1 = firstRound(d);
    issue.apply(d, { requestId: 'sit-trip-two-0002', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1, driverNote: '  ส่ง WH3 แล้วไปรับต่อ  ' })] }, 'sit-cs');
    const t2 = job(d, 'SIT-T2');
    assert.notEqual(t2.batchId, round1, 'a next trip is its own round');
    assert.deepEqual({ ...(t2.nextTripAfter as object), setAt: 'x' }, { requestId: 'sit-trip-two-0002', batchId: round1, setAt: 'x', setBy: 'sit-cs' });
    assert.equal(t2.driverNote, 'ส่ง WH3 แล้วไปรับต่อ');
    assert.equal(issue.nextTripWaiting(d, t2), true);

    // The driver cannot start trip 2 yet; nothing is written.
    const before = JSON.stringify(t2);
    const refused = await route(d, 'route-start', at('SIT-T2'), A);
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /เที่ยวถัดไป/);
    assert.equal(JSON.stringify(t2), before);

    // Round 1 runs and reaches WH3; then trip 2 opens.
    for (const step of ['route-start', 'checkin']) assert.equal((await route(d, step, at('SIT-T1'), A)).status, 200, step);
    for (const step of ['load', 'complete']) assert.equal((await route(d, step, evidence('SIT-T1'), A)).status, 200, step);
    assert.equal(issue.nextTripWaiting(d, t2), true, 'picked up but not at WH3 yet');
    assert.equal((await route(d, 'arrive-wh3', at('SIT-T1'), A)).status, 200);
    assert.equal(issue.nextTripWaiting(d, t2), false);
    assert.equal((await route(d, 'route-start', at('SIT-T2'), A)).status, 200);
    assert.equal(job(d, 'SIT-T1').status, 'AwaitingReleaseDocument', 'round 1 untouched by trip 2');
});

test('next trip also opens when the first round is cancelled; a normal new round never waits', () => {
    const d = db();
    const round1 = firstRound(d);
    issue.apply(d, { requestId: 'sit-trip-two-0003', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1 }), page(d, B, ['SIT-T3'])] }, 'sit-cs');
    assert.equal(issue.nextTripWaiting(d, job(d, 'SIT-T3')), false);
    assert.equal(job(d, 'SIT-T3').driverNote, undefined);
    job(d, 'SIT-T1').status = 'Cancelled';
    assert.equal(issue.nextTripWaiting(d, job(d, 'SIT-T2')), false);
});

test('next trip is refused for another driver, another plate, a closed round, split Houses or together with join', () => {
    const d = db();
    const round1 = firstRound(d);
    const tryIssue = (pages: object[], id: string) => () => issue.apply(d, { requestId: id, pages }, 'sit-cs');
    assert.throws(tryIssue([page(d, B, ['SIT-T2'], { afterBatchId: round1 })], 'sit-bad-0001'), /ไม่ใช่ของคนขับคนนี้/);
    d.users[0] = { ...A, vehiclePlate: 'SIT-A-9' };
    assert.throws(tryIssue([page(d, { ...A, vehiclePlate: 'SIT-A-9' }, ['SIT-T2'], { afterBatchId: round1 })], 'sit-bad-0002'), /ทะเบียน/);
    d.users[0] = A;
    assert.throws(tryIssue([page(d, A, ['SIT-T2'], { afterBatchId: round1, joinBatchId: round1 })], 'sit-bad-0003'), /เลือกได้อย่างเดียว/);
    assert.throws(tryIssue([page(d, A, ['SIT-T2'], { afterBatchId: round1, driverNote: 'x'.repeat(301) })], 'sit-bad-0004'), /300/);
    assert.throws(tryIssue([
        { ...page(d, A, [], { afterBatchId: round1 }), jobs: [{ houseNumber: 'SIT-T2', updatedAt: 'plan', splitPieces: 1 }] },
        { ...page(d, B, []), jobs: [{ houseNumber: 'SIT-T2', updatedAt: 'plan', splitPieces: 2 }] }
    ], 'sit-bad-0005'), /เที่ยวถัดไปไม่ได้/);
    job(d, 'SIT-T1').arrivedWh3At = '2026-12-14T05:00:00Z';
    assert.throws(tryIssue([page(d, A, ['SIT-T2'], { afterBatchId: round1 })], 'sit-bad-0006'), /ถึง WH3 แล้ว/);
    assert.equal(job(d, 'SIT-T2').cargoIssuedAt, undefined, 'nothing issued by a refused plan');
});

test('driver phone: a waiting next trip stays on the list, locked, below current work, with the CS note', () => {
    const waiting = { status: 'Assigned', nextTripWaiting: true };
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-T2', unlocked: true, jobs: [waiting], round: [waiting], local: {} }), 'pick');
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-T2', unlocked: true, jobs: [{ ...waiting, nextTripWaiting: false }], round: [], local: {} }), 'depart');
    const src = read('../public/legacy/driver-wizard.js');
    assert.match(src, /dw-card wait" disabled/);
    assert.match(src, /dw-tag next">เที่ยวถัดไป</);
    assert.match(src, /ส่งของรอบแรกถึง WH3 ก่อน แล้วงานนี้จะเริ่มได้/);
    assert.match(src, /a\.fin - b\.fin \|\| a\.wait - b\.wait \|\| b\.fresh - a\.fresh/);
    assert.match(src, /หมายเหตุจาก CS: /);
    assert.match(read('../public/legacy/mobile.html'), /driver-wizard\.js\?[^"]*nexttrip=1"/);
});

test('server marks waiting next trips only in the driver feed', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /if \(role === "Driver"\) jobs = jobs\.map\(job => job\.nextTripAfter \? \{ \.\.\.job, nextTripWaiting: cargoIssuePlan\.nextTripWaiting\(db, job\) \} : job\);/);
});

test('CS page: three round choices, a note box, and a flight warning on a next trip', () => {
    const app = read('../public/legacy/app.js');
    assert.match(app, /<option value="">รอบใหม่ เริ่มได้ทันที<\/option>/);
    assert.match(app, /value="join:\$\{safeHtml\(round\.batchId\)\}"/);
    assert.match(app, /value="after:\$\{safeHtml\(round\.batchId\)\}"/);
    assert.match(app, /choice\.kind === "join" \? "joinBatchId" : "afterBatchId"/);
    assert.match(app, /class="wizard-driver-note-input"[^>]*maxlength="300"/);
    assert.match(app, /เที่ยวถัดไปอาจไม่ทันไฟลท์/);
    // The warning helper: Houses due at WH3 within 4 hours.
    const start = app.indexOf('function wizardNextTripRisk(');
    const fn = new Function(`${app.slice(start, app.indexOf('\n}\n', start) + 2)}; return wizardNextTripRisk;`)();
    const now = Date.parse('2026-12-14T00:00:00Z');
    const jobs = [{ houseNumber: 'SOON', wh3DueAt: '2026-12-14T03:00:00Z' }, { houseNumber: 'LATER', wh3DueAt: '2026-12-14T09:00:00Z' }, { houseNumber: 'NO-ETD' }];
    assert.deepEqual(fn(jobs, now).map((j: { houseNumber: string }) => j.houseNumber), ['SOON']);
});
