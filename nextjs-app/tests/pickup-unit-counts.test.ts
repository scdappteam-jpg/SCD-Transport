import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const units = require('../src/server/pickup-unit-counts.cjs');
const { route, valid, fixture } = require('./helpers/pickup-flow-fixture.cjs');

type Job = Record<string, unknown> & { houseNumber: string };
const code = (fn: () => unknown) => { try { fn(); return 0; } catch (e) { return (e as { statusCode: number }).statusCode; } };

test('normalize: old clients send nothing and keep the old check', () => {
    assert.equal(units.normalize(undefined, ['A']), null);
});

test('normalize: counts per House and unit, zero boxes dropped', () => {
    const map = units.normalize([{ houseNumber: 'A', counts: { PLT: '2', CTN: '4', BUNDLE: '0' } }, { houseNumber: 'B', counts: { BUNDLE: 3 } }], ['A', 'B']);
    assert.deepEqual(map.get('A'), { PLT: 2, CTN: 4 });
    assert.deepEqual(map.get('B'), { BUNDLE: 3 });
});

test('normalize: refuses unknown, duplicate, missing, empty or invalid Houses', () => {
    assert.equal(code(() => units.normalize([{ houseNumber: 'X', counts: { PLT: 1 } }], ['A'])), 422);
    assert.equal(code(() => units.normalize([{ houseNumber: 'A', counts: { PLT: 1 } }, { houseNumber: 'A', counts: { CTN: 1 } }], ['A'])), 422);
    assert.equal(code(() => units.normalize([{ houseNumber: 'A', counts: { PLT: 1 } }], ['A', 'B'])), 422);
    assert.equal(code(() => units.normalize([{ houseNumber: 'A', counts: {} }], ['A'])), 422);
    assert.equal(code(() => units.normalize([{ houseNumber: 'A', counts: { CTN: '1.5' } }], ['A'])), 422);
    assert.equal(code(() => units.normalize([{ houseNumber: 'A', counts: { CTN: -1 } }], ['A'])), 422);
});

test('check: a per-unit difference from the plan needs a reason', () => {
    const job = { houseNumber: 'A', packageCounts: { PLT: 2 } };
    const map = new Map([['A', { PLT: 1, CTN: 4 }]]);
    assert.throws(() => units.check([job], map, ''), /แผน 2 PLT รับจริง 1 PLT \+ 4 CTN/);
    const ok = units.check([job], map, 'รวมกล่องไม่ขึ้นพาเลท');
    assert.deepEqual(ok.mismatches[0].diff, { PLT: -1, CTN: 4 });
    assert.equal(units.check([job], new Map([['A', { PLT: 2 }]]), '').mismatches.length, 0);
});

test('check: a plan in other units (Mixed) or a split House is not compared', () => {
    assert.equal(units.difference({ houseNumber: 'A', packageType: 'Mixed', pieceCount: 10 }, { PLT: 1 }), null);
    assert.equal(units.difference({ houseNumber: 'A', packageCounts: { CTN: 10 }, splitLegs: [{}, {}] }, { CTN: 4 }), null);
});

test('apply: no plan in units -> the driver count becomes what WH3 receives', () => {
    const job: Job = { houseNumber: 'A', packageType: 'Mixed', pieceCount: 10 };
    units.apply(job, { PLT: 2, CTN: 4 }, 'T');
    assert.deepEqual(job.packageCounts, { PLT: 2, CTN: 4 });
    assert.equal(job.packageType, 'Mixed');
    assert.equal(job.packageCountsSource, 'DriverPickup');
    assert.equal(job.pickupReceivedCount, '6');
    const single: Job = { houseNumber: 'B' };
    units.apply(single, { BUNDLE: 3 }, 'T');
    assert.equal(single.packageType, 'Bundle');
});

test('apply: WH3 receives against the driver count; the earlier plan is kept for reference', () => {
    const job: Job = { houseNumber: 'A', packageType: 'Carton', pieceCount: 10 };
    units.apply(job, { PLT: 1, CTN: 4 }, 'T');
    assert.deepEqual(job.packageCounts, { PLT: 1, CTN: 4 });
    assert.deepEqual(job.packageCountsBeforePickup, { CTN: 10 });
    assert.equal(job.packageType, 'Mixed');
    units.apply(job, { PLT: 1, CTN: 5 }, 'T2');
    assert.deepEqual(job.packageCountsBeforePickup, { CTN: 10 }, 'a second pickup save keeps the first plan');
    const split: Job = { houseNumber: 'S', splitLegs: [{}, {}] };
    units.apply(split, { CTN: 4 }, 'T');
    assert.equal(split.packageCounts, undefined);
});

test('WH3 receipt core reads the driver counts per unit', () => {
    const core = require('../public/legacy/receipt-core/index.js');
    const job: Job = { houseNumber: 'A', packageType: 'Carton', pieceCount: '' };
    units.apply(job, { PLT: 2, CTN: 4 }, 'T');
    assert.deepEqual(core.planned(job), { counts: { PLT: 2, CTN: 4 }, known: true });
});

async function loaded(prep: (job: Job) => void) {
    const d = fixture();
    prep(d.jobs[0]);
    for (const step of ['route-start', 'checkin']) assert.equal((await route(d, step)).status, 200, step);
    assert.equal((await route(d, 'load', valid())).status, 200, 'load');
    return d;
}

test('pickup complete: pallet + carton for one House is saved per unit', async () => {
    const d = await loaded(job => { job.packageType = 'Mixed'; });
    const house = d.jobs[0].houseNumber;
    const r = await route(d, 'complete', { ...valid(), pickupUnitCounts: [{ houseNumber: house, counts: { PLT: '1', CTN: '3' } }] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(d.jobs[0].packageCounts, { PLT: 1, CTN: 3 });
    assert.deepEqual(d.jobs[0].pickupReceivedCounts, { PLT: 1, CTN: 3 });
});

test('pickup complete: a unit mismatch without reason is refused and nothing is written', async () => {
    const d = await loaded(job => { job.packageCounts = { PLT: 2 }; });
    const house = d.jobs[0].houseNumber;
    const before = JSON.stringify(d.jobs[0]);
    const r = await route(d, 'complete', { ...valid(), pickupUnitCounts: [{ houseNumber: house, counts: { PLT: 1 } }] });
    assert.equal(r.status, 422);
    assert.equal(JSON.stringify(d.jobs[0]), before);
    const ok = await route(d, 'complete', { ...valid(), countMismatchReason: 'ลูกค้าส่งไม่ครบ', pickupUnitCounts: [{ houseNumber: house, counts: { PLT: 1 } }] });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.deepEqual(d.jobs[0].packageCounts, { PLT: 1 });
    assert.deepEqual(d.jobs[0].packageCountsBeforePickup, { PLT: 2 });
});

test('driver form: per-House unit boxes replace the round-wide package type', () => {
    const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
    const js = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
    assert.doesNotMatch(html, /id="driverPackageType"/);
    assert.match(html, /pickupunits=20261208b/);
    assert.match(js, /pickupUnitCounts: pickupUnitCountsPayload\(\)/);
    assert.match(js, /\[ "PLT", "พาเลท" \], \[ "CTN", "กล่อง" \], \[ "BUNDLE", "มัด" \]/);
    assert.doesNotMatch(js, /driverPackageType/);
});

test('step-by-step driver screen: the count step checks unit boxes, not the old single count', () => {
    const wizard = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
    assert.doesNotMatch(wizard, /driverPackageType|ใส่จำนวนที่รับจริงก่อน/);
    assert.match(wizard, /if \(!unitsCounted\(\)\) return why\('กรอกจำนวน พาเลท \/ กล่อง \/ มัด ให้ครบทุก House'\)/);
    assert.match(html, /<input id="driverPieceCount" type="hidden">/);
    assert.match(html, /driver-wizard\.js\?v=20261208-units/);
});
