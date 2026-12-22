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

test('next trip: its own round, a note, and it waits until the first round is unloaded at WH3', async () => {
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
    assert.equal(issue.nextTripWaiting(d, t2), true, 'at WH3 but the goods are still on the truck');
    assert.equal((await route(d, 'route-start', at('SIT-T2'), A)).status, 409);
    job(d, 'SIT-T1').wh3UnloadCompletedAt = '2026-12-14T06:00:00Z'; // WH finished unloading (set by the dock flow)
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
    job(d, 'SIT-T1').wh3UnloadCompletedAt = '2026-12-14T05:00:00Z';
    assert.throws(tryIssue([page(d, A, ['SIT-T2'], { afterBatchId: round1 })], 'sit-bad-0006'), /ขนลง WH3 เสร็จแล้ว/);
    assert.equal(job(d, 'SIT-T2').cargoIssuedAt, undefined, 'nothing issued by a refused plan');
});

test('driver phone: a waiting next trip stays on the list, locked, below current work, with the CS note', () => {
    const waiting = { status: 'Assigned', nextTripWaiting: true };
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-T2', unlocked: true, jobs: [waiting], round: [waiting], local: {} }), 'pick');
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-T2', unlocked: true, jobs: [{ ...waiting, nextTripWaiting: false }], round: [], local: {} }), 'depart');
    const src = read('../public/legacy/driver-wizard.js');
    assert.match(src, /dw-card wait" disabled/);
    assert.match(src, /dw-tag next">เที่ยวถัดไป</);
    assert.match(src, /ขนของรอบแรกลงที่ WH3 ให้เสร็จก่อน แล้วงานนี้จะเริ่มได้/);
    assert.match(src, /a\.fin - b\.fin \|\| a\.picked - b\.picked \|\| a\.wait - b\.wait \|\| b\.fresh - a\.fresh/);
    assert.match(src, /หมายเหตุจาก CS: /);
    assert.match(read('../public/legacy/mobile.html'), /driver-wizard\.js\?[^"]*nexttrip=1[^"]*unload=1[^"]*"/);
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

test('a truck at WH3 but not unloaded can still get a next trip, but no joining House', () => {
    const d = db();
    const round1 = firstRound(d);
    Object.assign(job(d, 'SIT-T1'), { arrivedWh3At: '2026-12-14T05:00:00Z', status: 'WaitingForDock' });
    assert.deepEqual(issue.openRoundsFor(d, A.id), []);
    assert.deepEqual(issue.unfinishedRoundsFor(d, A.id).map((r: { batchId: string; onRoad: boolean }) => [r.batchId, r.onRoad]), [[round1, false]]);
    assert.throws(() => issue.apply(d, { requestId: 'sit-join-late-01', pages: [page(d, A, ['SIT-T2'], { joinBatchId: round1 })] }, 'sit-cs'), /ถึง WH3 แล้ว/);
    issue.apply(d, { requestId: 'sit-after-late-01', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1 })] }, 'sit-cs');
    assert.equal(issue.nextTripWaiting(d, job(d, 'SIT-T2')), true);
    // A House approved to stay on the truck does not hold the next trip.
    Object.assign(job(d, 'SIT-T1'), { heldOnTruck: true });
    assert.equal(issue.nextTripWaiting(d, job(d, 'SIT-T2')), false);
});

test('dock queue: a truck with a next trip moves up by the next trip due time minus 3 hours', () => {
    const planning = require('../src/server/dock-planning.cjs');
    const now = Date.now(), iso = (h: number) => new Date(now + h * 3600000).toISOString();
    // Truck X carries a House with a late flight but must go on to a next trip due at WH3 in 4 h.
    // Truck Y carries a House due at WH3 in 2 h. X must unload by 4 - 3 = 1 h, so X goes first.
    const base = { csConfirmed: true, cargoIssuedAt: iso(-5), status: 'WaitingForDock' };
    const d = { jobs: [
        { ...base, houseNumber: 'SIT-X1', batchId: 'BX', driverId: 'DX', vehiclePlate: 'X-1', flightTime: iso(40) },
        { ...base, houseNumber: 'SIT-Y1', batchId: 'BY', driverId: 'DY', vehiclePlate: 'Y-1', flightTime: iso(16) },
        { ...base, houseNumber: 'SIT-X2', batchId: 'BX2', driverId: 'DX', vehiclePlate: 'X-1', status: 'Pending', flightTime: iso(18), flightNo: 'TG900', nextTripAfter: { batchId: 'BX' } }
    ], dock: { queue: [
        { id: 'qy', houseNumber: 'SIT-Y1', houseNumbers: ['SIT-Y1'], queueType: 'Inbound', arrivedAt: iso(-2) },
        { id: 'qx', houseNumber: 'SIT-X1', houseNumbers: ['SIT-X1'], queueType: 'Inbound', arrivedAt: iso(-1) }
    ] } };
    assert.deepEqual(planning.queue(d).map((e: { houseNumber: string }) => e.houseNumber), ['SIT-X1', 'SIT-Y1']);
    const trip = planning.nextTrip(d, [d.jobs[0]]);
    assert.deepEqual(trip.houses, ['SIT-X2']);
    assert.equal(trip.flightNo, 'TG900');
    assert.equal(Date.parse(trip.dueAt) - Date.parse(trip.unloadByAt), 3 * 3600000);
    // Once the next trip has started, X no longer jumps the queue.
    (d.jobs[2] as Record<string, unknown>).routeStartedAt = iso(0);
    assert.deepEqual(planning.queue(d).map((e: { houseNumber: string }) => e.houseNumber), ['SIT-Y1', 'SIT-X1']);
    assert.equal(planning.nextTrip(d, [d.jobs[0]]), null);
});

test('dock board tags a truck with a next trip; CS offers join only while the truck is on the road', () => {
    const api = read('../src/server/legacy-api.cjs'), app = read('../public/legacy/app.js');
    assert.match(api, /nextTrip: item\.queueType === "Outbound" \? null : dockPlanning\.nextTrip\(db,/);
    assert.match(api, /rounds: driverId \? cargoIssuePlan\.unfinishedRoundsFor\(db, driverId\) : \[\]/);
    assert.match(app, /dockNextTripHtml\(q\.nextTrip\)/);
    assert.match(app, /<span class="dock-next-tag">มีเที่ยวต่อ<\/span>/);
    assert.match(app, /ควรขนลงเสร็จก่อน/);
    assert.match(app, /round\.onRoad === false \? "" : `<option value="join:/);
    assert.match(app, /เที่ยวถัดไป หลังรอบนี้ขนลง WH3 เสร็จ/);
});

test('driver phone: dock and finish steps point to the next trip', () => {
    const round = [{ houseNumber: 'R1', batchId: 'B1' }, { houseNumber: 'R2', batchId: 'B1' }];
    const next = { value: 'N1', jobs: [{ houseNumber: 'N1', nextTripAfter: { batchId: 'B1' } }] };
    const other = { value: 'O1', jobs: [{ houseNumber: 'O1', nextTripAfter: { batchId: 'B9' } }] };
    assert.equal(wizard.findNextTrip([other, next], round, 'R1')?.value, 'N1');
    assert.equal(wizard.findNextTrip([other], round, 'R1'), null, 'a next trip after another truck is not this one');
    assert.equal(wizard.findNextTrip([{ value: 'N1', jobs: [{ ...next.jobs[0], routeStartedAt: 'x' }] }], round, 'R1'), null, 'already started');
    assert.equal(wizard.findNextTrip([{ value: 'N1', jobs: [{ ...next.jobs[0], status: 'Cancelled' }] }], round, 'R1'), null, 'cancelled');
    assert.equal(wizard.findNextTrip([next], round, 'N1'), null, 'not the job on screen');
    assert.equal(wizard.findNextTrip([{ value: 'M', jobs: [next.jobs[0], { houseNumber: 'X' }] }], round, 'R1'), null, 'every House must be the next trip');
    const src = read('../public/legacy/driver-wizard.js');
    assert.match(src, /id: 'dwDockNext'/);
    assert.match(src, /ลงสินค้าเสร็จแล้วอย่าเพิ่งเช็คเอาท์ ไปเที่ยวต่อได้ทันที/);
    assert.match(src, /'ไปเที่ยวต่อ ' \+ t\.jobs/);
    assert.match(src, /return \['เช็คเอาท์ออกงาน'/, 'check-out stays the main button when there is no next trip');
    assert.match(read('../public/legacy/mobile.html'), /driver-wizard\.js\?[^"]*nexthint=1["&]/);
});


test('joining a next trip that has not started: the new House waits for the same round, and starts with it', async () => {
    const d = db();
    const round1 = firstRound(d);
    issue.apply(d, { requestId: 'sit-trip-two-0010', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1 })] }, 'sit-cs');
    const trip2 = String(job(d, 'SIT-T2').batchId);
    const rows = issue.unfinishedRoundsFor(d, A.id);
    assert.equal(rows.find((r: { batchId: string }) => r.batchId === round1).waitingAfter, undefined, 'round 1 is not a next trip');
    assert.equal(rows.find((r: { batchId: string }) => r.batchId === trip2).waitingAfter, round1, 'trip 2 is marked as waiting for round 1');

    issue.apply(d, { requestId: 'sit-trip-two-0011', pages: [page(d, A, ['SIT-T3'], { joinBatchId: trip2 })] }, 'sit-cs');
    const t3 = job(d, 'SIT-T3');
    assert.equal(t3.batchId, trip2, 'joined the next trip');
    assert.equal((t3.nextTripAfter as { batchId: string }).batchId, round1, 'and waits for the same round');
    assert.equal(issue.nextTripWaiting(d, t3), true);
    assert.equal((await route(d, 'route-start', at('SIT-T3'), A)).status, 409, 'cannot start before round 1 is unloaded');

    job(d, 'SIT-T1').wh3UnloadCompletedAt = '2026-12-14T06:00:00Z';
    assert.equal((await route(d, 'route-start', at('SIT-T2'), A)).status, 200);
    assert.ok(job(d, 'SIT-T3').routeStartedAt, 'the joined House starts with trip 2');
    assert.equal(issue.waitingAfterOf([job(d, 'SIT-T2'), job(d, 'SIT-T3')]), '', 'a started trip is no longer waiting');

    const app = read('../public/legacy/app.js');
    assert.match(app, /round\.waitingAfter \? "เพิ่มเข้าเที่ยวถัดไปที่รออยู่ ยังไม่เริ่ม" : "เพิ่มเข้ารอบที่กำลังวิ่ง"/);
    assert.match(app, /const late = choice\?\.kind === "after" \|\| joinWaiting \?/);
    assert.match(read('../public/legacy/index.html'), /app\.js\?[^"]*joinwait=1[^"]*"/);
});

test('WH receive list: trucks at a bay first, then trucks with a next trip, and both are tagged', () => {
    const wh = require('../public/legacy/wh-receive-wizard.js');
    const list = [
        { houseNumber: 'EARLY', arrivedWh3At: '2026-12-14T01:00:00Z' },
        { houseNumber: 'NEXT', arrivedWh3At: '2026-12-14T03:00:00Z', nextTrip: { houses: ['N1'], unloadByAt: '2026-12-14T07:00:00Z' } },
        { houseNumber: 'BAY', arrivedWh3At: '2026-12-14T04:00:00Z', dockBayId: 'D6', dockBayName: 'D6' },
        { houseNumber: 'UNLOADED', arrivedWh3At: '2026-12-14T00:30:00Z', dockBayId: 'D7', wh3UnloadCompletedAt: '2026-12-14T05:00:00Z' }
    ];
    assert.deepEqual(wh.orderWaiting(list).map((j: { houseNumber: string }) => j.houseNumber), ['BAY', 'NEXT', 'UNLOADED', 'EARLY']);
    assert.deepEqual(list.map(j => j.houseNumber), ['EARLY', 'NEXT', 'BAY', 'UNLOADED'], 'the input is not changed');
    const src = read('../public/legacy/wh-receive-wizard.js');
    assert.match(src, /return orderWaiting\(all\.filter/);
    assert.match(src, /<span class="ww-next">มีเที่ยวต่อ<\/span>/);
    assert.match(src, /'<span class="ww-bay">อยู่ที่ '/);
    assert.match(src, /\+ truckLine\(j\) \+/);
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /\["Admin", "Executive", "WH_Staff", "WH3_TeamLeader"\]\.includes\(role\)\) \{\n        const trips = new Map\(\);/);
    assert.match(api, /nextTrip: \{ houses: trip\.houses, flightNo: trip\.flightNo, unloadByAt: trip\.unloadByAt \}/);
    assert.match(read('../public/legacy/mobile.html'), /wh-receive-wizard\.js\?[^"]*nexttrip=1"/);
});

test('flight board: a waiting next trip says which truck it waits for; narrow layout keeps the status', async () => {
    const d = db();
    const round1 = firstRound(d);
    issue.apply(d, { requestId: 'sit-trip-two-0020', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1 })] }, 'sit-cs');
    const t2 = job(d, 'SIT-T2');
    assert.deepEqual(issue.nextTripWait(d, t2), { vehiclePlate: A.vehiclePlate, atWh3: false, bay: '' });
    for (const step of ['route-start', 'checkin']) assert.equal((await route(d, step, at('SIT-T1'), A)).status, 200, step);
    for (const step of ['load', 'complete']) assert.equal((await route(d, step, evidence('SIT-T1'), A)).status, 200, step);
    assert.equal((await route(d, 'arrive-wh3', at('SIT-T1'), A)).status, 200);
    assert.equal(issue.nextTripWait(d, t2).atWh3, true);
    Object.assign(job(d, 'SIT-T1'), { dockBayId: 'D6', dockBayName: 'ท่า 6' });
    assert.equal(issue.nextTripWait(d, t2).bay, 'ท่า 6');
    job(d, 'SIT-T1').wh3UnloadCompletedAt = '2026-12-14T06:00:00Z';
    assert.equal(issue.nextTripWait(d, t2), null, 'unloaded: no longer waiting');
    assert.equal(issue.nextTripWait(d, job(d, 'SIT-T3')), null, 'not a next trip');

    const app = read('../public/legacy/app.js');
    assert.match(app, /return "รอรถเที่ยวแรก ·" \+ plate \+ \(w\.bay \? " อยู่" \+ w\.bay \+ " ยังขนลงไม่เสร็จ" : w\.atWh3 \? " ถึง WH3 แล้ว ยังขนลงไม่เสร็จ" : " ยังไม่ถึง WH3"\);/);
    assert.match(app, /safeHtml\(fbStatusText\(j\)\)/);
    assert.match(read('../src/server/legacy-api.cjs'), /const wait = job\.nextTripAfter \? cargoIssuePlan\.nextTripWait\(db, job\) : null;/);
    // Each grid has exactly as many columns as visible cells (9 wide, 7 on narrow screens).
    const css = read('../public/legacy/styles.css');
    const cols = (re: RegExp) => { const m = css.match(re); assert.ok(m); const parts = m[1].trim().split(/\s+/); assert.equal(parts.reduce((s, p) => s + parseFloat(p), 0), 100); return parts.length; };
    assert.equal(cols(/max-width:1200px\)\{\.fb-th,\.fb-row\{grid-template-columns:([^!]+)!important/), 9);
    assert.equal(cols(/max-width:900px\)\{\.fb-th,\.fb-row\{grid-template-columns:([^!]+)!important/), 7);
    assert.doesNotMatch(css, /\.fb-row \.fb-st\{display:none\}/);
    assert.match(read('../public/legacy/index.html'), /styles\.css\?[^"]*fbwait=1[^"]*"/);
});

test('tracking page: round 1 jobs name the next trip after them; the next trip names its truck', async () => {
    const planning = require('../src/server/dock-planning.cjs');
    const d = db();
    const round1 = firstRound(d);
    issue.apply(d, { requestId: 'sit-trip-two-0030', pages: [page(d, A, ['SIT-T2'], { afterBatchId: round1 })] }, 'sit-cs');
    const view = () => planning.markRoundNextTrips(d, d.jobs.map((j: any) => { const w = issue.nextTripWait(d, j); return w ? { ...j, nextTripWait: w } : { ...j }; }));
    let rows = view();
    const r1 = rows.find((j: any) => j.houseNumber === 'SIT-T1');
    assert.deepEqual(r1.nextTrip.houses, ['SIT-T2']);
    assert.equal(rows.find((j: any) => j.houseNumber === 'SIT-T2').nextTrip, undefined, 'the next trip itself is not marked as round 1');
    assert.equal(rows.find((j: any) => j.houseNumber === 'SIT-T3').nextTrip, undefined, 'other rounds are not marked');
    job(d, 'SIT-T1').wh3UnloadCompletedAt = '2026-12-14T06:00:00Z';
    rows = view();
    assert.equal(rows.find((j: any) => j.houseNumber === 'SIT-T1').nextTrip, undefined, 'unloaded: no longer marked');

    const app = read('../public/legacy/app.js');
    assert.match(app, /\$\{nextTripTagHtml\(job\)\}\$\{jobChangeBadge\(job\)\}/);
    assert.match(app, /return "หลังขนลง ไปรับ " \+ \(t\.houses \|\| \[\]\)\.join\(", "\)/);
    assert.equal((app.match(/renderNextTripBanner\((job|null)\);/g) || []).length, 4);
    assert.match(read('../src/server/legacy-api.cjs'), /dockPlanning\.markRoundNextTrips\(db, jobs\);/);
    assert.match(read('../public/legacy/index.html'), /app\.js\?[^"]*tracknext=1["&]/);
});
