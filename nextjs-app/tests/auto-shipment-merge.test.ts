import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const { autoMergeAfterImport } = require('../src/server/auto-shipment-merge.cjs');
const { restoreShipmentMerge } = require('../src/server/shipment-merge.cjs');

type Job = Record<string, unknown>;
const pickup = (onhand: string, hawb: string, pieces: string, extra: Job = {}): Job => ({ id: `p-${onhand}`, houseNumber: onhand, hawbNumber: hawb, onhandNumber: onhand,
    mawbNumber: '232-71329182', source: 'PickupReportXlsx', status: 'Pending', pieceCount: pieces, csConfirmed: false, customerName: 'APPAREL CREATIONS CO.,LTD.',
    pickupLocation: 'Factory road 1', pickupPhone: '021234567', pickupDate: '2026-12-03', ...extra });
const consol = (hawb: string, pieces: string, counts: Record<string, number>, extra: Job = {}): Job => ({ id: `c-${hawb}`, houseNumber: hawb,
    mawbNumber: '232-71329182', source: 'GlobalConsolCSV', status: 'Pending', pieceCount: pieces, csConfirmed: false, customerName: 'APPAREL CREATIONS CO',
    packageCounts: counts, packageType: Object.keys(counts)[0], pickupLocation: '', ...extra });

test('a Pickup job and the Consol job for the same HAWB become one job after import', () => {
    const db: { jobs: Job[]; shipmentMergeArchive?: Job[] } = { jobs: [pickup('F842122684', '4840815932', '16'), consol('4840815932', '16', { CTN: 16 })] };
    const result = autoMergeAfterImport(db, 'u_admin');
    assert.equal(result.merged, 1);
    assert.equal(db.jobs.length, 1);
    const job = db.jobs[0];
    assert.equal(job.houseNumber, '4840815932', 'the HAWB job is kept');
    assert.equal(job.onhandNumber, 'F842122684', 'the ONHAND number stays searchable');
    assert.deepEqual(job.mergedHouseNumbers, ['F842122684']);
    assert.equal(job.pickupLocation, 'Factory road 1', 'pickup details fill the empty Consol fields');
    assert.equal(job.pickupDate, '2026-12-03');
    assert.equal(db.shipmentMergeArchive?.[0].automatic, true);
});

test('pairs that are not safe stay as two jobs', () => {
    const db: { jobs: Job[] } = { jobs: [
        // Pickup counts 5 pieces but Consol packs 16 cartons: nothing proves they are the same count.
        pickup('F842000001', '4840000001', '5'), consol('4840000001', '16', { CTN: 16 }),
        // Work already started on the Pickup job.
        pickup('F842000002', '4840000002', '2', { driverId: 'u_driver_01' }), consol('4840000002', '2', { CTN: 2 }),
        // CS approved one side only.
        pickup('F842000003', '4840000003', '3', { csConfirmed: true }), consol('4840000003', '3', { CTN: 3 }),
        // Not Pending any more.
        pickup('F842000004', '4840000004', '1'), consol('4840000004', '1', { PLT: 1 }, { status: 'Assigned' }),
    ] };
    const result = autoMergeAfterImport(db, 'u_admin');
    assert.equal(result.merged, 0);
    assert.equal(result.held, 4);
    assert.equal(db.jobs.length, 8);
    assert.ok(result.heldReasons.quantity_evidence_missing >= 1);
    assert.ok(result.heldReasons.workflow_assigned >= 1);
    assert.ok(result.heldReasons.approval_conflict >= 1);
    assert.ok(result.heldReasons.workflow_started >= 1);
});

test('a Pickup job referenced by other work (a document or a load plan) is not merged', () => {
    const db: Record<string, unknown> & { jobs: Job[] } = { jobs: [pickup('F842000010', '4840000010', '4'), consol('4840000010', '4', { CTN: 4 })],
        attachments: [{ id: 'FILE-1', houseNumber: 'F842000010' }] };
    const result = autoMergeAfterImport(db, 'u_admin');
    assert.equal(result.merged, 0);
    assert.equal(result.heldReasons.source_has_references, 1);
});

test('a muted test Master does not block the merge, and the merge can be undone', () => {
    const db: Record<string, unknown> & { jobs: Job[]; shipmentMergeArchive?: Job[] } = {
        jobs: [pickup('F842122515', '4840815905', '1'), consol('4840815905', '1', { PLT: 1 })],
        testMasterMutes: [{ master: '217-11519653', houseNumbers: ['F842122515', '4840815905'], status: 'Active' }] };
    assert.equal(autoMergeAfterImport(db, 'u_admin').merged, 1);
    assert.equal(db.jobs.length, 1);
    restoreShipmentMerge(db, db.shipmentMergeArchive?.[0].id);
    assert.equal(db.jobs.length, 2);
    assert.deepEqual(db.jobs.map(j => j.houseNumber).sort(), ['4840815905', 'F842122515']);
});

test('no Consol match means nothing to do', () => {
    const db = { jobs: [pickup('F842000020', '4840000020', '1')] };
    assert.deepEqual(autoMergeAfterImport(db, 'u_admin'), { merged: 0, held: 0, heldReasons: {} });
});

test('every import path runs the automatic merge', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /autoMergeAfterImport\(db, "system:feed"\)/);
    assert.match(api, /autoMergeAfterImport\(db, "system:n8n-email"\)/);
    assert.equal((api.match(/const autoMerge = autoMergeAfterImport\(db, actor\.id\);/g) || []).length, 3, 'Consol xlsx, Pickup xlsx and CSV import');
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(app, /รวมงานซ้ำ Pickup\+Consol \$\{data\.autoMerge\.merged\} คู่/);
});
