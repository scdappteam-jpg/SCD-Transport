import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const measure = require('../src/server/inbound-measure.cjs');
const form = require('../public/legacy/inbound-measure.js');
const slip = require('../public/legacy/weight-slip/index.js');
const integrity = require('../src/server/workflow-integrity.cjs');
const { stepFor } = require('../public/legacy/wh-receive-wizard.js');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const at = '2026-12-26T03:00:00Z', wh = { id: 'wh-1', name: 'WH 1', role: 'WH_Staff' };
type Job = Record<string, unknown> & { dimensionText?: string; inboundMeasure?: Record<string, unknown>; inboundMeasureHistory?: unknown[] };
const received = (more = {}): Job => ({ houseNumber: 'H1', inboundReceipt: { confirmedAt: at, counts: { CTN: 3 } }, ...more });
const rows = [{ pcs: 2, l: 40, w: 30, h: 30 }, { pcs: '1', l: '50.55', w: '40', h: '40' }];

test('sizes are saved as rows and as the text the weight slip reads', () => {
    const job = received();
    assert.equal(measure.save(job, wh, { rows }, at).replayed, false);
    assert.equal(job.dimensionText, '2@40x30x30, 1@50.6x40x40');
    assert.deepEqual(slip.parseDimensions(job.dimensionText), [{ pcs: 2, l: '40', w: '30', h: '30' }, { pcs: 1, l: '50.6', w: '40', h: '40' }]);
    assert.equal(job.inboundMeasure?.pieces, 3);
    assert.equal(job.inboundMeasure?.volumeCbm, 0.153);
    // The same sizes again change nothing; new sizes keep the old ones in the history.
    assert.equal(measure.save(job, wh, { rows }, at).replayed, true);
    assert.equal('inboundMeasureHistory' in job, false);
    measure.save(job, wh, { rows: [rows[0]] }, at);
    assert.equal(job.inboundMeasureHistory?.length, 1);
});

test('bad sizes, wrong roles and wrong moments are refused without changing the House', () => {
    const none: unknown[] = [];
    for (const bad of [none, [{ pcs: 0, l: 1, w: 1, h: 1 }], [{ pcs: 1.5, l: 1, w: 1, h: 1 }], [{ pcs: 1, l: '', w: 1, h: 1 }], [{ pcs: 1, l: 1, w: -1, h: 1 }], [{ pcs: 1, l: 1, w: 1, h: 99999 }]]) {
        const job = received();
        assert.throws(() => measure.save(job, wh, { rows: bad }, at));
        assert.equal(job.dimensionText, undefined);
    }
    assert.throws(() => measure.save(received(), { id: 'd', role: 'Driver' }, { rows }, at), /ไม่มีสิทธิ์/);
    assert.throws(() => measure.save({ houseNumber: 'H1' }, wh, { rows }, at), /ยืนยันยอดรับก่อน/);
    assert.throws(() => measure.save(received({ goodsLoadedAt: at }), wh, { rows }, at), /ออกจาก WH3/);
});

test('closing needs the size only on Houses opened since the step exists', () => {
    const ready = { status: 'Stored', shipmentSource: 'CustomerDirect', arrivedWh3At: at, inboundDocStatus: 'Found', inboundOpenedAt: at, inboundInspection: { checkedAt: at } };
    assert.doesNotThrow(() => integrity.inbound({ ...ready }, 'close'));
    assert.throws(() => integrity.inbound({ ...ready, inboundMeasureRequired: true }, 'close'), /วัดได/);
    assert.doesNotThrow(() => integrity.inbound({ ...ready, inboundMeasureRequired: true, dimensionText: '1@1x1x1' }, 'close'));
    assert.match(read('../src/server/legacy-api.cjs'), /job\.inboundMeasureRequired = true;/);
});

test('receiving wizard: measure after the count, or later after put-away, always before QC', () => {
    const job = { houseNumber: 'H1', inboundDocStatus: 'Found', inboundDocumentCheckedAt: at, inboundOpenedAt: at, inboundInspection: { checkedAt: at }, inboundMeasureRequired: true };
    const base = { receiptComplete: true };
    assert.equal(stepFor({ job, ...base }), 'measure');
    assert.equal(stepFor({ job, ...base, measureLater: true }), 'tag');
    assert.equal(stepFor({ job, ...base, tagged: true }), 'putaway');
    const stored = { ...job, warehouseLocation: 'A-01', tagInspection: {} };
    assert.equal(stepFor({ job: stored, ...base }), 'measure', 'put away but not measured: measure before QC');
    assert.equal(stepFor({ job: stored, ...base, measureLater: true }), 'measure', 'it cannot be put off past QC');
    assert.equal(stepFor({ job: { ...stored, dimensionText: '1@1x1x1' }, ...base }), 'qa');
    assert.equal(stepFor({ job: stored, ...base, qaApproved: true, measureLater: true }), 'measure');
    assert.equal(stepFor({ job: { ...stored, dimensionText: '1@1x1x1' }, ...base, qaApproved: true }), 'close');
    assert.equal(stepFor({ job: { ...job, inboundMeasureRequired: undefined }, ...base }), 'tag', 'Houses already in progress are not sent back');
});

test('QC is refused until the House is measured', () => {
    const qa = require('../src/server/warehouse-quality.cjs');
    const job = { houseNumber: 'H1', inboundMeasureRequired: true, tagInspection: { taggedBy: 'tagger', revision: 1, mode: 'Single', tags: [] } };
    const check = (j: object) => () => qa.approvalPlan({ jobs: [j] }, j, { id: 'qc', role: 'WH_Staff' }, { expectedRevision: 1 }, [], at);
    assert.throws(check(job), (e: Error & { statusCode?: number }) => e.statusCode === 409 && /วัดได/.test(e.message) && /QC/.test(e.message));
    // Measured, or opened before the rule: the size no longer stops QC (the missing photo does).
    assert.throws(check({ ...job, dimensionText: '1@1x1x1' }), (e: Error) => !/วัดได/.test(e.message));
    assert.throws(check({ ...job, inboundMeasureRequired: undefined }), (e: Error) => !/วัดได/.test(e.message));
});

test('the form names the first missing box and adds up what was measured', () => {
    assert.equal(form.problem(rows), null);
    assert.deepEqual(form.problem([rows[0], { pcs: 1, l: 5, w: '', h: 5 }]), { row: 1, key: 'w', text: 'รายการที่ 2: ใส่กว้าง (ซม.)' });
    assert.deepEqual(form.totals([rows[0]]), { pieces: 2, typed: 2, cbm: 0.072 });
    assert.deepEqual(form.totals([rows[0], { pcs: 1, l: '', w: '', h: '' }]), { pieces: 2, typed: 3, cbm: 0.072 }, 'a row without sizes is not measured yet');
    assert.equal(form.receivedPieces(received()), 3);
});

test('QC screen: a House not measured yet is measured first, then QC opens', () => {
    const q = read('../public/legacy/mobile-quality.js'), html = read('../public/legacy/mobile.html');
    assert.match(q, /show\("mqCloseDoneBtn", Boolean\(closeHouse\) && !measure && step === "done"\);/);
    assert.match(q, /j\.measurePending && !qaCurrent && canQa\) return \{ flow: "none", text: "[^"]*วัดได[^"]*QC", measure: true/);
    assert.match(q, /return ns\.close \|\| ns\.measure \?/);
    assert.match(q, /show\("mqCloseBtn", step === "info" && Boolean\(ns\.close\) && !j\.measurePending\);/);
    assert.match(read('../src/server/meeting-api.cjs'), /measurePending:/);
    assert.ok(html.indexOf('inbound-measure.js?v=') < html.indexOf('mobile-quality.js?v='));
});
