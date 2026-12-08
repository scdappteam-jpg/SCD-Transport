import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rc = require('../src/server/receipt-count-correction.cjs');
const receipts = require('../src/server/inbound-receipts.cjs');
const pickup = require('../src/server/pickup-unit-counts.cjs');

type Job = Record<string, any> & { houseNumber: string };
const WH = { id: 'wh1', role: 'WH_Staff' }, CS = { id: 'cs1', role: 'CS' }, DRIVER = { id: 'd1', role: 'Driver' };
const invoice = [{ fileId: 'F1', url: '/storage/H/F1.jpg', mimeType: 'image/jpeg' }];
const code = (fn: () => unknown) => { try { fn(); return 0; } catch (e) { return (e as { statusCode: number }).statusCode; } };
function driverJob(): Job {
    const job: Job = { houseNumber: 'H1', packageCounts: { PLT: 2 } };
    pickup.apply(job, { PLT: 1, CTN: 4 }, 'T0');
    return job;
}

test('WH3 receives against the driver count; matching it closes the House without a request', () => {
    const job = driverJob();
    receipts.receiveCounts(job, { counts: { PLT: 1, CTN: 4 }, expectedRevision: 0, requestId: 'REQ-00000001' }, 'wh1');
    assert.equal(receipts.house(job).complete, true);
});

test('request: needs a different count, a reason and an invoice', () => {
    const job = driverJob();
    assert.equal(code(() => rc.request(job, { counts: { PLT: 1, CTN: 4 }, reason: 'x x x' }, WH, 'T1', invoice)), 422, 'same as driver count');
    assert.equal(code(() => rc.request(job, { counts: { PLT: 1, CTN: 3 }, reason: '' }, WH, 'T1', invoice)), 422, 'no reason');
    assert.equal(code(() => rc.request(job, { counts: { PLT: 1, CTN: 3 }, reason: 'ขาด 1 กล่อง' }, WH, 'T1', [])), 422, 'no invoice');
    assert.equal(code(() => rc.request(job, { counts: { PLT: 1, CTN: 3 }, reason: 'ขาด 1 กล่อง' }, DRIVER, 'T1', invoice)), 403, 'driver');
    assert.equal(code(() => rc.request(job, { counts: { PLT: 0 }, reason: 'ขาด 1 กล่อง' }, WH, 'T1', invoice)), 422, 'nothing counted');
    const item = rc.request(job, { counts: { PLT: '1', CTN: '3', BUNDLE: '' }, reason: 'ขาด 1 กล่อง' }, WH, 'T1', invoice);
    assert.equal(item.status, 'Pending');
    assert.deepEqual(item.counts, { PLT: 1, CTN: 3 });
    assert.deepEqual(item.plannedBefore, { PLT: 1, CTN: 4 });
    assert.equal(item.invoices[0].fileId, 'F1');
});

test('review: only CS / Admin; approve makes the WH3 count the plan', () => {
    const job = driverJob();
    rc.request(job, { counts: { PLT: 2, CTN: 3 }, reason: 'นับใหม่' }, WH, 'T1', invoice);
    assert.equal(code(() => rc.review(job, { decision: 'approve' }, WH, 'T2')), 403);
    const item = rc.review(job, { decision: 'approve' }, CS, 'T2');
    assert.equal(item.status, 'Approved');
    assert.deepEqual(job.packageCounts, { PLT: 2, CTN: 3 });
    assert.equal(job.packageCountsSource, 'WH3Correction');
    assert.deepEqual(job.packageCountsBeforeCorrection, { PLT: 1, CTN: 4 });
    // What the route then records as the WH3 receipt:
    receipts.receiveCounts(job, { counts: item.counts, expectedRevision: 0, requestId: item.id, reason: 'อนุมัติแก้ยอดรับ' }, item.requestedBy);
    assert.equal(receipts.house(job).complete, true);
    assert.equal(code(() => rc.review(job, { decision: 'approve' }, CS, 'T3')), 409, 'already decided');
});

test('invoice does not match: ask for a new invoice, attach it, review again', () => {
    const job = driverJob();
    rc.request(job, { counts: { PLT: 1, CTN: 3 }, reason: 'ขาด 1 กล่อง' }, WH, 'T1', invoice);
    assert.equal(code(() => rc.review(job, { decision: 'new-invoice', note: '' }, CS, 'T2')), 422, 'needs what is wrong');
    let item = rc.review(job, { decision: 'new-invoice', note: 'อินวอยระบุ 4 กล่อง' }, CS, 'T2');
    assert.equal(item.status, 'InvoiceRequested');
    assert.equal(code(() => rc.review(job, { decision: 'approve' }, CS, 'T3')), 409, 'cannot approve before the new invoice');
    assert.deepEqual(job.packageCounts, { PLT: 1, CTN: 4 }, 'plan unchanged while waiting');
    item = rc.addInvoice(job, CS, 'T4', [{ fileId: 'F2', url: '/storage/H/F2.pdf', mimeType: 'application/pdf' }]);
    assert.equal(item.status, 'Pending');
    assert.equal(item.invoices.length, 2);
    assert.equal(item.invoices[1].replacement, true);
    assert.equal(rc.review(job, { decision: 'approve' }, CS, 'T5').status, 'Approved');
    assert.deepEqual(item.history.map((h: { action: string }) => h.action), ['Requested', 'InvoiceRequested', 'InvoiceAdded', 'Approved']);
});

test('list: open requests for CS with who asked', () => {
    const job = driverJob();
    rc.request(job, { counts: { PLT: 1, CTN: 3 }, reason: 'ขาด 1 กล่อง' }, WH, 'T1', invoice);
    const db = { users: [{ id: 'wh1', code: 'SCD9', name: 'WH One', role: 'WH_Staff' }], jobs: [job, { houseNumber: 'H2' }] };
    const items = rc.list(db, CS);
    assert.equal(items.length, 1);
    assert.equal(items[0].requestedByName, 'SCD9 WH One');
    assert.equal(code(() => rc.list(db, DRIVER)), 403);
});

test('wiring: routes, mobile-only write, Telegram kinds, pages', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    for (const path of ['/api/inbound/count-corrections', '/api/inbound/count-correction', '/api/inbound/count-correction/review', '/api/inbound/count-correction/invoice']) assert.ok(api.includes(`"${path}"`), path);
    assert.ok(require('../src/server/mobile-only.cjs').PATHS.has('/api/inbound/count-correction'));
    assert.equal(require('../src/server/telegram-notify.cjs').categoryOf('WH-CountCorrection'), 'warehouse');
    for (const page of ['mobile.html', 'index.html']) assert.match(readFileSync(new URL(`../public/legacy/${page}`, import.meta.url), 'utf8'), /receipt-correction-ui\.js\?v=20261208/);
    assert.match(readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8'), /renderReceiptCorrectionReview\(wrap\)/);
});
