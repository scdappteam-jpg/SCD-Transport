import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const merge = require('../src/server/customer-merge.cjs');

type Row = Record<string, unknown>;
function fixture() {
    return {
        customers: [
            { id: 'c_cut', name: 'CELESTICA (THAILAND)', address: '', phone: '02-000' },
            { id: 'c_full', name: 'CELESTICA (THAILAND) LIMITED', address: 'Laem Chabang', taxId: '010' },
            { id: 'c_delta_cut', name: 'DELTA ELECTRONICS (T', address: '' },
            { id: 'c_delta_pcl', name: 'DELTA ELECTRONICS (THAILAND) PCL', address: 'A' },
            { id: 'c_delta_pub', name: 'DELTA ELECTRONICS (THAILAND) PUBLIC', address: 'B' },
            { id: 'c_alone', name: 'ABCDEFGHIJ KLMNOPQRS', address: '' },
            { id: 'c_short', name: 'SHORT CO', address: '' }
        ] as Row[],
        jobs: [
            { houseNumber: 'H1', customerId: 'c_cut', customerName: 'CELESTICA (THAILAND)', status: 'Pending' },
            { houseNumber: 'H2', customerId: 'c_cut', customerName: 'CELESTICA (THAILAND)', status: 'Completed' },
            { houseNumber: 'H3', customerId: 'c_full', customerName: 'CELESTICA (THAILAND) LIMITED', status: 'Pending' },
            { houseNumber: 'H4', customerId: 'c_delta_cut', status: 'Pending' },
            { houseNumber: 'H5', customerId: 'c_delta_pub', status: 'Pending' },
            { houseNumber: 'H6', customerId: 'c_delta_pub', status: 'Pending' },
            { houseNumber: 'H7', customerId: 'c_delta_pcl', status: 'Pending' },
            { houseNumber: 'H8', customerId: 'c_alone', status: 'Pending' }
        ] as Row[],
        billing: [{ id: 'INV-1', customerId: 'c_cut', customerName: 'CELESTICA (THAILAND)' }] as Row[]
    };
}
const admin = { id: 'admin', role: 'Admin' };

test('preview pairs each 20-character name with the full-name customer and changes nothing', () => {
    const db = fixture(), before = structuredClone(db);
    const p = merge.plan(db);
    assert.deepEqual(db, before);
    assert.deepEqual(p.merges.map((m: Row) => [m.sourceId, m.targetId]), [['c_cut', 'c_full'], ['c_delta_cut', 'c_delta_pub']]);
    assert.deepEqual(p.merges[1].otherCandidates, ['DELTA ELECTRONICS (THAILAND) PCL'], 'the full name used by most jobs wins; the others are shown');
    assert.deepEqual(p.unmatched.map((m: Row) => m.sourceId), ['c_alone'], 'a cut name with no full match is listed, not guessed');
    assert.equal(p.totals.openJobs, 2);
    assert.equal(p.totals.openJobsGainingAddress, 2);
});

test('apply moves jobs and bills to the full customer, keeps the old record, and needs the reviewed plan', () => {
    const db = fixture();
    assert.throws(() => merge.apply(db, { actor: { id: 'b', role: 'Billing' }, expectedHash: merge.plan(db).hash, at: 't' }), /Admin/);
    assert.throws(() => merge.apply(db, { actor: admin, expectedHash: 'stale', at: 't' }), /ดูตัวอย่างใหม่/);
    const r = merge.apply(db, { actor: admin, expectedHash: merge.plan(db).hash, at: '2026-12-10T10:00:00Z' });
    assert.equal(r.merged, 2); assert.equal(r.movedJobs, 3); assert.equal(r.movedBills, 1);
    const job = db.jobs.find(j => j.houseNumber === 'H1')!;
    assert.equal(job.customerId, 'c_full'); assert.equal(job.customerName, 'CELESTICA (THAILAND) LIMITED'); assert.equal(job.customerNameBeforeMerge, 'CELESTICA (THAILAND)');
    assert.equal(db.billing[0].customerId, 'c_full');
    const old = db.customers.find(c => c.id === 'c_cut')!;
    assert.equal(old.mergedInto, 'c_full', 'the cut record is kept, marked merged');
    assert.equal(db.customers.find(c => c.id === 'c_full')!.phone, '02-000', 'details the full record lacked are kept');
    assert.equal(db.jobs.find(j => j.houseNumber === 'H8')!.customerId, 'c_alone', 'unmatched stays as is');
    assert.equal(merge.plan(db).merges.length, 0, 'running again finds nothing');
});

test('imports send a cut or merged name to the full-name customer instead of a new duplicate', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /if \(found\) return customerMerge\.resolve\(db, found\);/);
    assert.match(api, /const full = customerMerge\.fullMatches\(db, cleanName\)\[0\];\n\s+if \(full\) return full;/);
    const db = fixture();
    assert.equal(merge.fullMatches(db, 'CELESTICA (THAILAND)')[0].id, 'c_full');
    assert.equal(merge.fullMatches(db, 'SHORT CO').length, 0, 'only a 20-character name is treated as cut');
    merge.apply(db, { actor: admin, expectedHash: merge.plan(db).hash, at: 't' });
    assert.equal(merge.resolve(db, db.customers[0]).id, 'c_full');
    const web = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.equal((web.match(/mergedInto\)/g) || []).length, 2, 'merged records leave the pick-lists');
});
