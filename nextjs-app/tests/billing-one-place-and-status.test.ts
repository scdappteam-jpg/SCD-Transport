import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const rounds = require('../public/legacy/transport-round-core.js');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('F13: one batch total — a round is charged once, a House without a round code at its own price (never 0)', () => {
    const r = (h: string, round: string, amount: number) => ({ houseNumber: h, transportRoundId: round, workDate: '2026-12-09', amount });
    assert.equal(rounds.batchAmount([r('A', 'R1', 100), r('B', 'R1', 100), r('C', 'R2', 100)]), 200);
    assert.equal(rounds.batchAmount([r('A', '', 1500), r('B', '', 2000)]), 3500);
    assert.equal(rounds.batchAmount([r('A', 'R1', 1500), r('B', '', 2000)]), 3500);
    assert.equal(rounds.batchAmount([]), 0);
});

test('F13: Billing Preview, invoice API and Operations Control use the same total', () => {
    const app = read('../public/legacy/app.js');
    assert.match(app, /group\.amount = TransportRounds\.batchAmount\(group\.truckRecords\)/);
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /transport-round-core\.js"\)\.batchAmount\(jobs\.flatMap\(require\("\.\/split-legs\.cjs"\)\.billingTrips\)\)/);
});

test('F13: the billing tab does Match, review and draft in order on one page', () => {
    const page = read('../src/components/operations-control.tsx');
    const m = page.indexOf('1. Match เอกสารจริง'), r = page.indexOf('2. ตรวจเอกสารชุดที่เลือก'), d = page.indexOf('3. สร้างร่าง Invoice');
    assert.ok(m > 0 && m < r && r < d);
    assert.match(page, /'\/api\/billing\/match'/);
    assert.match(page, /r\.docMatched===true\?'Match แล้ว'/);
    assert.match(read('../src/server/operations-control.cjs'), /docMatched:j\.physicalDocMatch\?\.matched===true/);
    assert.match(require('../src/server/billing-match.cjs').BLOCKER_TEXT.physical_documents_not_matched, /แท็บ วางบิล/);
});

test('F4: inbound list moves past "tag" once tagged, and refreshes when the step changes', () => {
    const src = read('../public/legacy/wh-receive-wizard.js');
    assert.match(src, /return tagged \|\| qaOk \? 'putaway' : 'tag';/);
    assert.match(src, /j\.status \+ ':' \+ stepFor\(/);
});

test('F4: recent jobs list shows the furthest WH3 step done, not the lagging status', () => {
    const src = read('../public/legacy/mobile.js');
    const fn = src.slice(src.indexOf('function jobStatusTh('), src.indexOf('function jobProgressTh(')) + src.slice(src.indexOf('function jobProgressTh('), src.indexOf('\n}\n', src.indexOf('function jobProgressTh(')) + 3);
    const ctx = vm.createContext({ JOB_STATUS_TH: { InboundOpened: 'เปิดรับเข้า' } });
    vm.runInContext(fn, ctx);
    const base = { status: 'InboundOpened', arrivedWh3At: 'T' };
    assert.equal(ctx.jobProgressTh(base), 'เปิดรับเข้า');
    assert.equal(ctx.jobProgressTh({ ...base, tagInspection: {} }), 'ติดแท็กแล้ว รอเก็บเข้า Location');
    assert.equal(ctx.jobProgressTh({ ...base, tagInspection: {}, locationId: 'A-01' }), 'เก็บเข้า Location แล้ว รอ QC');
    assert.equal(ctx.jobProgressTh({ ...base, qaVerified: true, locationId: 'A-01' }), 'QC ผ่านแล้ว รอปิดรับเข้า');
    assert.equal(ctx.jobProgressTh({ ...base, inboundClosedAt: 'T', locationId: 'A-01' }), 'เปิดรับเข้า');
    assert.match(src, /jobProgressTh\(job\) \]/);
});

test('F4: wizard order is tag → put away → QC at the Location → close', () => {
    const wiz = require('../public/legacy/wh-receive-wizard.js');
    const job = { inboundDocStatus: 'Found', inboundOpenedAt: '2026-12-09T01:00:00Z', inboundInspection: { checkedAt: 'T' } };
    assert.equal(wiz.stepFor({ job, receiptComplete: true }), 'tag');
    assert.equal(wiz.stepFor({ job, receiptComplete: true, tagged: true }), 'putaway');
    assert.equal(wiz.stepFor({ job: { ...job, tagInspection: {} }, receiptComplete: true }), 'putaway');
    assert.equal(wiz.stepFor({ job: { ...job, tagInspection: {}, locationId: 'A-01' }, receiptComplete: true }), 'qa');
    assert.equal(wiz.stepFor({ job: { ...job, tagInspection: {}, locationId: 'A-01', qaVerified: true }, receiptComplete: true }), 'close');
    assert.equal(wiz.stepFor({ job: { ...job, tagInspection: {}, locationId: 'A-01' }, receiptComplete: true, qaApproved: true }), 'close');
    assert.deepEqual(wiz.STEPS.map((s: { key: string }) => s.key).join(','), 'scan,docs,open,inspect,count,measure,tag,putaway,qa,close,done');
});
