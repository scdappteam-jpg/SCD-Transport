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
    assert.deepEqual(p.merges.map((m: Row) => [m.sourceId, m.targetId]), [['c_cut', 'c_full']]);
    assert.deepEqual(p.needsChoice.map((m: Row) => m.sourceId), ['c_delta_cut'], 'several full names: listed for Admin, not guessed');
    assert.deepEqual(p.needsChoice[0].candidates.map((c: Row) => c.id), ['c_delta_pub', 'c_delta_pcl'], 'most-used full name first');
    assert.deepEqual(p.unmatched.map((m: Row) => m.sourceId), ['c_alone'], 'a cut name with no full match is listed, not guessed');
    assert.equal(p.totals.openJobs, 1);
    assert.equal(p.totals.openJobsGainingAddress, 1);
});

test('apply moves jobs and bills to the full customer, keeps the old record, and needs the reviewed plan', () => {
    const db = fixture();
    assert.throws(() => merge.apply(db, { actor: { id: 'b', role: 'Billing' }, expectedHash: merge.plan(db).hash, at: 't' }), /Admin/);
    assert.throws(() => merge.apply(db, { actor: admin, expectedHash: 'stale', at: 't' }), /ดูตัวอย่างใหม่/);
    const choices = { c_delta_cut: 'c_delta_pub' };
    assert.throws(() => merge.apply(db, { actor: admin, expectedHash: merge.plan(db).hash, choices, at: 't' }), /ดูตัวอย่างใหม่/, 'a choice changes the plan, so it needs its own preview');
    const r = merge.apply(db, { actor: admin, expectedHash: merge.plan(db, choices).hash, choices, at: '2026-12-10T10:00:00Z' });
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
    const db = fixture();
    assert.equal(merge.fullMatches(db, 'CELESTICA (THAILAND)')[0].id, 'c_full');
    assert.equal(merge.fullMatches(db, 'SHORT CO').length, 0, 'only a 20-character name is treated as cut');
    assert.match(api, /const full = customerMerge\.fullMatches\(db, cleanName\);\n\s+if \(full\.length === 1\) return full\[0\];/, 'several full names: import does not guess');
    merge.apply(db, { actor: admin, expectedHash: merge.plan(db).hash, at: 't' });
    assert.equal(merge.resolve(db, db.customers[0]).id, 'c_full');
    const web = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.equal((web.match(/mergedInto\)/g) || []).length, 2, 'merged records leave the pick-lists');
});

test('a 19-character name counts as cut only when the full name has a space at character 20', () => {
    assert.equal(merge.isCutOf('GOODYEAR (THAILAND)', 'GOODYEAR (THAILAND) PUBLIC CO., LTD'), true);
    assert.equal(merge.isCutOf('THAI GARMENT EXPORT', 'THAI GARMENT EXPORT CO.,LTD.'), true);
    assert.equal(merge.isCutOf('THAI GARMENT EXPOR', 'THAI GARMENT EXPORT CO.,LTD.'), false, '18 characters is not a cut');
    assert.equal(merge.isCutOf('ACME ELECTRONICS CO', 'ACME ELECTRONICS COMPANY LTD'), false, 'cut mid-word is a different 20-character cut');
    assert.equal(merge.isCutOf('GOODYEAR (THAILAND)', 'GOODYEAR (THAILAND)'), false);
    const db = { customers: [
        { id: 'g19', name: 'GOODYEAR (THAILAND)' }, { id: 'gfull', name: 'GOODYEAR (THAILAND) PUBLIC CO., LTD', address: 'x' },
        { id: 'm19', name: 'MITSUBISHI ELECTRIC' }, { id: 'm1', name: 'MITSUBISHI ELECTRIC CONSUMER', address: 'a' }, { id: 'm2', name: 'MITSUBISHI ELECTRIC SIAM COMPRESSOR', address: 'b' },
        { id: 'pcl', name: 'DELTA ELECTRONICS (THAILAND) PCL', address: 'a' }, { id: 'pub', name: 'DELTA ELECTRONICS (THAILAND) PUBLIC', address: 'b' }
    ], jobs: [{ customerId: 'g19', status: 'Pending' }, { customerId: 'm19', status: 'Pending' }, { customerId: 'pcl', status: 'Pending' }], billing: [] };
    const p = merge.plan(db);
    assert.deepEqual(p.merges.map((m: Row) => m.sourceId), ['g19']);
    assert.deepEqual(p.needsChoice.map((m: Row) => m.sourceId), ['m19'], 'different companies with one prefix wait for Admin');
    const chosen = merge.plan(db, { pcl: 'pub' });
    assert.ok(chosen.merges.some((m: Row) => m.sourceId === 'pcl' && m.targetId === 'pub' && m.chosen), 'Admin can merge two full-name records of one company');
    assert.equal(merge.plan(db, { pcl: 'nope' }).invalidChoices.length, 1);
    assert.equal(merge.plan(db, { pcl: 'pub', pub: 'gfull' }).invalidChoices.length, 1, 'no chains: a target cannot also be merged away');
    assert.throws(() => merge.apply(db, { actor: { id: 'a', role: 'Admin' }, expectedHash: 'x', choices: { pcl: 'nope' }, at: 't' }), /ไม่ถูกต้อง/);
});
