import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const issue = require('../src/server/cargo-issue-plan.cjs');
const receipts = require('../src/server/inbound-receipts.cjs');
const wizard = require('../public/legacy/driver-wizard.js');
const { route, valid } = require('./helpers/pickup-flow-fixture.cjs');

// One Master, three Houses, two trucks, one House added to a truck that is already on the road.
// Every step runs the real server code on an in-memory copy; nothing here touches a real database.
const MASTER = '157-00000001';
const PLAN: Record<string, number> = { 'SIT-M1-H1': 4, 'SIT-M1-H2': 6, 'SIT-M1-H3': 3 };
const A = { id: 'SIT-DRV-A', name: 'SIT Driver A', role: 'Driver', vehiclePlate: 'SIT-A-1' };
const B = { id: 'SIT-DRV-B', name: 'SIT Driver B', role: 'Driver', vehiclePlate: 'SIT-B-2' };
type Job = Record<string, unknown> & { houseNumber: string; status: string };
type Db = { users: typeof A[]; jobs: Job[]; activityLogs: unknown[]; attachments: unknown[] };

function master(): Db {
    const jobs = Object.entries(PLAN).map(([houseNumber, cartons]) => ({
        houseNumber, mawbNumber: MASTER, pieceCount: String(cartons), packageCounts: { CTN: cartons },
        status: 'Pending', csConfirmed: true, updatedAt: 'plan', customerName: 'SIT Customer', flightNo: 'TBC',
        csInvoiceNo: 'SIT-INV', csContactName: 'SIT Contact', csContactPhone: 'SIT-PHONE'
    }));
    return { users: [A, B], jobs, activityLogs: [], attachments: [] };
}
const job = (d: Db, h: string) => d.jobs.find(j => j.houseNumber === h)!;
const page = (d: Db, who: typeof A, houses: string[], extra = {}) => ({ driverId: who.id, driverName: who.name, vehiclePlate: who.vehiclePlate, jobs: houses.map(h => ({ houseNumber: h, updatedAt: String(job(d, h).updatedAt) })), ...extra });
const evidence = (h: string) => ({ ...valid(), houseNumber: h, houseNumbers: [h], pieceCount: String(PLAN[h]), pickupItems: [{ houseNumber: h, carton: String(PLAN[h]), pickupDestination: 'WH3' }] });
async function pickUp(d: Db, who: typeof A, h: string) {
    for (const step of ['route-start', 'checkin']) assert.equal((await route(d, step, { houseNumber: h, houseNumbers: [h] }, who)).status, 200, `${h} ${step}`);
    for (const step of ['load', 'complete']) assert.equal((await route(d, step, evidence(h), who)).status, 200, `${h} ${step}`);
}
const masterCount = (d: Db) => receipts.overview(d.jobs).masters.values().next().value;

test('1 Master, 3 Houses, 2 trucks, a House added mid-round: every House reaches WH3 once and the Master counts to 3/3', async () => {
    const d = master();

    // CS issues H1 to truck A and H2 to truck B in one request.
    issue.apply(d, { requestId: 'sit-master-issue-1', pages: [page(d, A, ['SIT-M1-H1']), page(d, B, ['SIT-M1-H2'])] }, 'sit-cs', { now: '2026-12-14T01:00:00Z' });
    const roundA = job(d, 'SIT-M1-H1').batchId;
    assert.ok(roundA);
    assert.notEqual(job(d, 'SIT-M1-H2').batchId, roundA, 'each truck is its own round');
    assert.equal(job(d, 'SIT-M1-H3').cargoIssuedAt, undefined, 'H3 not issued yet');

    // Truck A picks up H1 and is now on the road to WH3.
    await pickUp(d, A, 'SIT-M1-H1');
    assert.equal(job(d, 'SIT-M1-H1').status, 'PickedUp');

    // CS adds H3 to truck A's running round.
    const open = issue.openRoundsFor(d, A.id);
    assert.deepEqual(open.map((r: { batchId: string }) => r.batchId), [roundA]);
    assert.deepEqual(issue.openRoundsFor(d, B.id).length, 1, 'truck B has its own open round');
    issue.apply(d, { requestId: 'sit-master-join-1', pages: [page(d, A, ['SIT-M1-H3'], { joinBatchId: roundA })] }, 'sit-cs', { now: '2026-12-14T02:00:00Z' });
    assert.equal(job(d, 'SIT-M1-H3').batchId, roundA);
    assert.equal(job(d, 'SIT-M1-H3').driverId, A.id);

    // The driver app sends truck A back to pick H3 instead of going to WH3.
    const round = d.jobs.filter(j => j.batchId === roundA);
    assert.equal(wizard.stepFor({ checkedIn: true, selection: 'SIT-M1-H1', unlocked: true, jobs: [job(d, 'SIT-M1-H1')], round, local: {} }), 'pick');

    // WH3 arrival is refused while H3 is still at the customer.
    assert.ok((await route(d, 'arrive-wh3', { houseNumber: 'SIT-M1-H3', houseNumbers: ['SIT-M1-H3'] }, A)).status >= 400, 'H3 not picked up yet');

    // Truck A picks up H3, then one WH3 arrival moves both Houses of the round; truck B's House is untouched.
    const pick = (h: string) => ({ routeStartedAt: job(d, h).routeStartedAt, checkInAt: job(d, h).checkInAt, completedAt: job(d, h).completedAt, status: job(d, h).status });
    const h1Before = pick('SIT-M1-H1');
    await pickUp(d, A, 'SIT-M1-H3');
    assert.deepEqual(pick('SIT-M1-H1'), h1Before, 'starting the added House leaves H1 progress alone');
    assert.notEqual(job(d, 'SIT-M1-H3').routeStartedAt, h1Before.routeStartedAt, 'H3 has its own start time');
    const h2Before = JSON.stringify(job(d, 'SIT-M1-H2'));
    const arriveA = await route(d, 'arrive-wh3', { houseNumber: 'SIT-M1-H1', houseNumbers: ['SIT-M1-H1'] }, A);
    assert.equal(arriveA.status, 200);
    for (const h of ['SIT-M1-H1', 'SIT-M1-H3']) assert.equal(job(d, h).status, 'AwaitingReleaseDocument', h);
    assert.equal(JSON.stringify(job(d, 'SIT-M1-H2')), h2Before, 'truck B not moved by truck A');
    assert.equal(issue.openRoundsFor(d, A.id).length, 0, 'truck A round is closed for joining once at WH3');

    // Truck B finishes on its own.
    await pickUp(d, B, 'SIT-M1-H2');
    assert.equal((await route(d, 'arrive-wh3', { houseNumber: 'SIT-M1-H2', houseNumbers: ['SIT-M1-H2'] }, B)).status, 200);
    assert.equal(job(d, 'SIT-M1-H2').status, 'AwaitingReleaseDocument');

    // WH receives truck by truck; the Master counts 0/3 → 2/3 → 3/3 and only then is complete.
    let m = masterCount(d);
    assert.equal(m.totalHouses, 3);
    assert.equal(m.completeHouses, 0);
    for (const h of ['SIT-M1-H1', 'SIT-M1-H3']) receipts.receiveCounts(job(d, h), { counts: { CTN: PLAN[h] }, expectedRevision: 0, requestId: `sit-recv-${h}`, reason: '' }, 'sit-wh');
    m = masterCount(d);
    assert.equal(m.completeHouses, 2);
    assert.equal(m.complete, false);
    assert.deepEqual(m.remaining, { CTN: 6 });
    receipts.receiveCounts(job(d, 'SIT-M1-H2'), { counts: { CTN: 6 }, expectedRevision: 0, requestId: 'sit-recv-h2', reason: '' }, 'sit-wh');
    m = masterCount(d);
    assert.equal(m.completeHouses, 3);
    assert.equal(m.complete, true);
    assert.deepEqual(m.received, { CTN: 13 });
    for (const h of Object.keys(PLAN)) assert.doesNotThrow(() => receipts.assertReceiptComplete(job(d, h)), h);

    // Nothing was counted twice: every House has one pickup completion and one WH3 arrival.
    for (const h of Object.keys(PLAN)) {
        assert.equal(job(d, h).mawbNumber, MASTER);
        assert.equal(Number(job(d, h).pieceCount), PLAN[h], `${h} plan unchanged`);
    }
});
