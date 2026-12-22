import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const { refuseCancelled } = require('../src/server/admin-cancel.cjs');
const cs = require('../src/server/cs-dispatch.cjs');
const plan = require('../src/server/cargo-issue-plan.cjs');
const flow = require('../src/server/pickup-flow.cjs');
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const api = read('src/server/legacy-api.cjs');
const cut = (source: string, name: string) => source.match(new RegExp(`^function ${name}\\([\\s\\S]*?^}`, 'm'))![0];

const live = () => ({ houseNumber: 'T-1', status: 'Pending', csConfirmed: true, updatedAt: 'u' });
const dead = () => ({ houseNumber: 'T-2', status: 'Cancelled', cancelReason: 'ค้างเกิน 7 วัน', csConfirmed: true, updatedAt: 'u' });
const refused = (error: { message: string; statusCode?: number }) => {
    assert.match(error.message, /T-2 \(ค้างเกิน 7 วัน\) ถูกยกเลิกแล้ว/);
    assert.doesNotMatch(error.message, /T-1/);
    return true;
};

test('the refusal names only the cancelled House and its reason', () => {
    assert.throws(() => refuseCancelled([live(), dead(), null]), refused);
    assert.doesNotThrow(() => refuseCancelled([live(), undefined]));
});

test('CS cannot confirm a cancelled House', () => {
    const db = { jobs: [live(), dead()] };
    assert.throws(() => cs.validateApproval(db, { houseNumbers: ['T-1', 'T-2'], invoiceNo: 'INV' }), refused);
    assert.deepEqual(cs.validateApproval(db, { houseNumbers: ['T-1'], invoiceNo: 'INV' }).houseNumbers, ['T-1']);
});

test('a Cargo plan holding a cancelled House is refused and changes nothing', () => {
    const db = { users: [{ id: 'D', name: 'Driver', role: 'Driver', vehiclePlate: 'P-1' }], jobs: [live(), dead()] };
    const before = structuredClone(db);
    const payload = { requestId: 'cancelled-test-0001', pages: [{ driverId: 'D', driverName: 'Driver', vehiclePlate: 'P-1', jobs: db.jobs.map(job => ({ houseNumber: job.houseNumber, updatedAt: 'u' })) }] };
    assert.throws(() => plan.apply(db, payload, 'admin', { now: 'n' }), refused);
    assert.deepEqual(db, before);
});

test('starting a cancelled House says it is cancelled, not that the round already started', () => {
    const start = (jobs: unknown[]) => flow.prepare('route-start', jobs, { gpsLat: 13.7, gpsLong: 100.7 }, () => []);
    assert.throws(() => start([dead()]), refused);
    assert.equal(start([live()]).replayed, false);
});

test('a House cancelled before departure does not hold up the rest of the round', () => {
    const jobs = [{ ...live(), driverId: 'D' }, { ...dead(), driverId: 'D' }, { ...dead(), houseNumber: 'T-3', driverId: 'D', routeStartedAt: 'x' }];
    const context = vm.createContext({ pickupRoundKey: () => 'R', splitLegs: { parentOf: (job: unknown) => job } });
    vm.runInContext(cut(api, 'findPickupArrivalRoundJobs'), context);
    const houses = (asked: unknown[]) => Array.from(context.findPickupArrivalRoundJobs({ jobs }, asked) as { houseNumber: string }[], job => job.houseNumber);
    assert.deepEqual(houses([jobs[0]]), ['T-1', 'T-3']);
    assert.deepEqual(houses([jobs[1]]), ['T-1', 'T-2', 'T-3']);
});

test('every single-form route checks for a cancelled House before saving', () => {
    for (const [route, save] of [['/api/admin/job', 'upsertJob('], ['/api/admin/job-batch', 'upsertJob('], ['/api/admin/issue-cargo', 'cargoIssuedAt =']]) {
        const body = api.slice(api.indexOf(`pathname === "${route}")`));
        assert.ok(body.indexOf('adminCancel.refuseCancelled(') > 0 && body.indexOf('adminCancel.refuseCancelled(') < body.indexOf(save), route);
    }
});

test('the Cargo queue and the driver list leave cancelled Houses out', () => {
    const base = { csConfirmed: true, cargoIssuedAt: '', driverId: 'D' };
    const web = vm.createContext({ operationalJobs: () => [{ ...live(), ...base }, { ...dead(), ...base }] });
    vm.runInContext(cut(read('public/legacy/app.js'), 'adminUnopenedJobs'), web);
    assert.deepEqual(Array.from(web.adminUnopenedJobs() as { houseNumber: string }[], job => job.houseNumber), ['T-1']);

    const issued = { ...base, cargoIssuedAt: 'x' };
    const phone = vm.createContext({ currentUser: () => ({ id: 'D', role: 'Driver' }), state: { dashboard: { jobs: [{ ...live(), ...issued }, { ...dead(), ...issued }, { ...dead(), ...issued, houseNumber: 'T-3', routeStartedAt: 'x' }] } } });
    vm.runInContext(cut(read('public/legacy/mobile.js'), 'visibleDriverJobs'), phone);
    const list = (all?: boolean) => Array.from(phone.visibleDriverJobs(all) as { houseNumber: string }[], job => job.houseNumber);
    assert.deepEqual(list(), ['T-1', 'T-3']);
    assert.deepEqual(list(true), ['T-1', 'T-2', 'T-3']);
});
