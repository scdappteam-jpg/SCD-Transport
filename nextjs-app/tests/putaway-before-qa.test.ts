import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const qa = require('../src/server/warehouse-quality.cjs');
const { photoEvidence } = require('../src/server/barcode-evidence.cjs');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const png = (seed: string) => ({ fileName: 'tag.png', mimeType: 'image/png', base64: 'data:image/png;base64,' + Buffer.concat([ Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AAX+Av6nNYGEAAAAAElFTkSuQmCC', 'base64'), Buffer.from(seed) ]).toString('base64') });
const at = '2026-12-10T05:00:00.000Z';
const tagger = { id: 'u-tag', role: 'WH_Staff' }, checker = { id: 'u-qa', role: 'QA_Inspector' };

function setup() {
    const job: Record<string, unknown> = { houseNumber: '4849000001', status: 'InboundOpened' };
    const db = { jobs: [ job ], locations: [] };
    return { db, job };
}
const notTagOrQaGate = (fn: () => void) => { try { fn(); } catch (error) { assert.doesNotMatch(String((error as Error).message), /ต้องติดแท็ก|จนกว่า QA/); } };

test('put-away needs the tag, not QA; QA comes after at the Location', () => {
    const { db, job } = setup();
    assert.throws(() => qa.enforceMovement(db, '/api/inbound/twin-scan', { houseNumber: job.houseNumber }), /ต้องติดแท็กก่อนเก็บเข้า Location/);
    qa.applyTag(job, qa.tagPlan(db, job, tagger, { tagMode: 'Single', expectedRevision: 0 }, [ photoEvidence(png('t')) ], at));
    assert.equal(qa.tagged(job), true);
    for (const path of [ '/api/inbound/twin-scan', '/api/inbound/move-location', '/api/warehouse/location/assign' ]) notTagOrQaGate(() => qa.enforceMovement(db, path, { houseNumber: job.houseNumber, locationId: 'A-01' }));
    // Goods still cannot leave or be released before QA.
    for (const path of [ '/api/outbound/picking', '/api/warehouse/location/release', '/api/outbound/load-bay' ]) assert.throws(() => qa.enforceMovement(db, path, { houseNumber: job.houseNumber }), /จนกว่า QA/);
    // After the receipt is closed, any move needs QA again.
    job.inboundClosedAt = at;
    assert.throws(() => qa.enforceMovement(db, '/api/inbound/move-location', { houseNumber: job.houseNumber, locationId: 'A-02' }), /จนกว่า QA/);
    delete job.inboundClosedAt;
    // A tag changed after tagging (e.g. Track type) is no longer the current tag.
    job.trackType = 'Pair';
    assert.equal(qa.tagged(job), false);
    job.trackType = 'Single';
    job.locationId = 'A-01';
    const approval = qa.approvalPlan(db, job, checker, { expectedRevision: 1 }, [ photoEvidence(png('q')) ], at);
    job.qaApproval = approval;
    assert.equal(qa.approved(job), true);
    assert.throws(() => qa.assertStoredLocation({ ...db, locations: [] }, job), /Location ไม่พบ/);
});

test('server keeps a pre-QA House Stored and moves a Pair House on when QA passes', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /job\.status = payload\.trackType === "Pair" && inboundReceipts\.house\(job\)\.complete && warehouseQuality\.approved\(job\) \? "ReadyForTerminal" : "Stored";/);
    const meeting = read('../src/server/meeting-api.cjs');
    assert.match(meeting, /if\(job\.status==='Stored'&&\(job\.locationId\|\|job\.warehouseLocation\)&&job\.trackType==='Pair'&&require\('\.\/inbound-receipts\.cjs'\)\.house\(job\)\.complete\)job\.status='ReadyForTerminal';/);
    assert.match(meeting, /location:j\.warehouseLocation\|\|j\.locationId\|\|''/);
    assert.match(meeting, /query\.waiting==='qa'\?j=>Boolean\(j\.tagInspection\)&&Boolean\(j\.warehouseLocation\|\|j\.locationId\)/);
});

test('phone QA screen waits for the Location and shows where to check', () => {
    const src = read('../public/legacy/mobile-quality.js');
    const fn = src.slice(src.indexOf('    function nextStep('), src.indexOf('    const photosNeeded'));
    const ctx = vm.createContext({ TAGGERS: [ 'WH_Staff' ], INSPECTORS: [ 'QA_Inspector', 'WH_Staff' ], PAIR_SCANNERS: [] });
    vm.runInContext(fn + '\nthis.nextStep = nextStep;', ctx);
    const nextStep = ctx.nextStep as (j: object, r: string, mine: string) => { flow: string; text: string };
    const tagged = { tagInspection: { taggedBy: 'u-tag' } };
    assert.equal(nextStep(tagged, 'QA_Inspector', 'u-qa').flow, 'none');
    assert.match(nextStep(tagged, 'QA_Inspector', 'u-qa').text, /รอเก็บเข้า Location ก่อน/);
    const located = nextStep({ ...tagged, location: 'A-01-L2' }, 'QA_Inspector', 'u-qa');
    assert.equal(located.flow, 'qa');
    assert.match(located.text, /A-01-L2/);
    assert.match(src, /<span>Location<\/span><b>\$\{esc\(j\.location\)\}<\/b>/);
});
