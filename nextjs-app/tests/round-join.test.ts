import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const issue = require('../src/server/cargo-issue-plan.cjs');
const wizard = require('../public/legacy/driver-wizard.js');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

type Job = { houseNumber: string; updatedAt: string; csConfirmed: boolean; status: string; [key: string]: unknown };
function fixture() {
    const users = [{ id: 'A', name: 'Driver A', role: 'Driver', vehiclePlate: 'A-1' }, { id: 'B', name: 'Driver B', role: 'Driver', vehiclePlate: 'B-2' }];
    const jobs: Job[] = ['H1', 'H2', 'H3', 'H4'].map(h => ({ houseNumber: h, updatedAt: 'before', csConfirmed: true, status: 'Pending', pieceCount: 4 }));
    return { jobs, users, fleetVehicles: [] as unknown[] };
}
const page = (db: ReturnType<typeof fixture>, driver: string, houses: string[], extra: Record<string, unknown> = {}) => {
    const u = db.users.find(x => x.id === driver)!;
    return { driverId: u.id, driverName: u.name, vehiclePlate: u.vehiclePlate, jobs: houses.map(h => ({ houseNumber: h, updatedAt: db.jobs.find(j => j.houseNumber === h)!.updatedAt })), ...extra };
};
function running() {
    const db = fixture();
    issue.apply(db, { requestId: 'round-first-01', pages: [page(db, 'A', ['H1', 'H2'])] }, 'cs', { now: 't1' });
    return db;
}

test('a running round of the driver is listed and a new House joins it with the same batch', () => {
    const db = running();
    const rounds = issue.openRoundsFor(db, 'A');
    assert.equal(rounds.length, 1);
    assert.deepEqual(rounds[0].houses, ['H1', 'H2']);
    assert.equal(rounds[0].vehiclePlate, 'A-1');
    assert.deepEqual(issue.openRoundsFor(db, 'B'), []);
    // Driver has already loaded H1 and H2 and is heading back.
    for (const j of db.jobs.slice(0, 2)) Object.assign(j, { status: 'ReturningWH3', driverRouteStatus: 'ReturningWH3', routeStartedAt: 't1' });
    const joinPlan = { requestId: 'round-join-0001', pages: [page(db, 'A', ['H3'], { joinBatchId: rounds[0].batchId })] };
    const r = issue.apply(db, joinPlan, 'cs', { now: 't2' });
    assert.equal(r.replayed, false);
    const h3 = db.jobs[2];
    assert.equal(h3['batchId'], db.jobs[0]['batchId']);
    assert.deepEqual(h3['roundJoin'], { requestId: 'round-join-0001', batchId: db.jobs[0]['batchId'], joinedAt: 't2', joinedBy: 'cs' });
    assert.equal(h3['driverId'], 'A');
    assert.equal(h3['status'], 'Pending');
    // Replaying the same request changes nothing.
    const saved = structuredClone(db.jobs);
    assert.equal(issue.apply(db, joinPlan, 'cs').replayed, true);
    assert.deepEqual(db.jobs, saved);
});

test('a round that reached WH3, another driver\'s round, another plate or a split House cannot be joined', () => {
    const cases: Array<[string, (db: ReturnType<typeof fixture>, batch: string) => unknown]> = [
        ['wh3', db => { db.jobs[0]['arrivedWh3At'] = 't'; db.jobs[0].status = 'AwaitingReleaseDocument'; }],
        ['dock', db => { db.jobs[1]['driverRouteStatus'] = 'ReleasedForDock'; }],
        ['driver', (db, batch) => page(db, 'B', ['H3'], { joinBatchId: batch })],
        ['plate', db => { db.jobs[0]['vehiclePlate'] = 'Z-9'; db.jobs[1]['vehiclePlate'] = 'Z-9'; }],
        ['bad', () => page(running(), 'A', ['H3'], { joinBatchId: 'BATCH-nope' })],
        ['type', () => page(running(), 'A', ['H3'], { joinBatchId: 42 })]
    ];
    for (const [name, change] of cases) {
        const db = running();
        const batch = String(db.jobs[0]['batchId']);
        const custom = change(db, batch) as ReturnType<typeof page> | undefined;
        const p = custom || page(db, 'A', ['H3'], { joinBatchId: batch });
        const before = structuredClone(db.jobs);
        assert.throws(() => issue.apply(db, { requestId: `round-join-${name}-x`, pages: [p] }, 'cs'), Error, name);
        assert.deepEqual(db.jobs, before, name);
    }
    // Split House: H3 on two trucks, one share asks to join.
    const db = running();
    const batch = String(db.jobs[0]['batchId']);
    const a = page(db, 'A', ['H3'], { joinBatchId: batch }); (a.jobs[0] as Record<string, unknown>).splitPieces = 2;
    const b = page(db, 'B', ['H3']); (b.jobs[0] as Record<string, unknown>).splitPieces = 2;
    assert.throws(() => issue.apply(db, { requestId: 'round-join-split', pages: [a, b] }, 'cs'), /แบ่งหลายคัน/);
    // Cancelled Houses do not keep a finished round open, and an empty join value means a new round.
    const fresh = running();
    const r = issue.apply(fresh, { requestId: 'round-new-00001', pages: [page(fresh, 'A', ['H3'], { joinBatchId: '' })] }, 'cs');
    assert.notEqual(r.jobs[0].batchId, fresh.jobs[0]['batchId']);
    assert.equal(r.jobs[0].roundJoin, undefined);
});

test('driver wizard sends the driver to pick the added House before WH3', () => {
    const picked = { status: 'ReturningWH3', driverRouteStatus: 'ReturningWH3', arrivedAirportAt: 't' };
    const added = { status: 'Pending' };
    const base = { checkedIn: true, selection: 'g1', unlocked: true, local: {} };
    assert.equal(wizard.stepFor({ ...base, jobs: [picked], round: [picked] }), 'wh3');
    assert.equal(wizard.stepFor({ ...base, jobs: [picked], round: [picked, added] }), 'pick');
});

test('added Houses get their own pickup card; existing pickup keys are unchanged', () => {
    const mobile = read('../public/legacy/mobile.js');
    const src = mobile.slice(mobile.indexOf('function pickupGroupKey'), mobile.indexOf('function pickupGroups'));
    const pickupGroupKey = new Function(`${src}; return pickupGroupKey;`)();
    const job = { pickupDate: 'd', customerName: 'C', pickupLocation: 'P', driverId: 'A', vehiclePlate: 'A-1' };
    assert.equal(pickupGroupKey(job), 'd|C|P|A|A-1');
    assert.equal(pickupGroupKey({ ...job, roundJoin: { requestId: 'r1' } }), 'd|C|P|A|A-1|join:r1');
});

test('CS Cargo preview offers the running round and sends it with the plan', () => {
    const app = read('../public/legacy/app.js');
    const server = read('../src/server/legacy-api.cjs');
    assert.match(app, /wizardJoinRoundHtml\(pageDriver, pageJobs\)/);
    assert.match(app, /\/api\/admin\/open-rounds\?driverId=/);
    assert.match(app, /joinBatchId: state\.groupWizard\.joinRounds\[page\.driver\.id\]/);
    assert.match(app, /เพิ่มเข้ารอบที่กำลังวิ่ง/);
    assert.match(server, /pathname === "\/api\/admin\/open-rounds"[\s\S]{0,200}requireSessionRole\(db, req, \["Admin", "Executive", "Team_Transport"\]\)/);
});
