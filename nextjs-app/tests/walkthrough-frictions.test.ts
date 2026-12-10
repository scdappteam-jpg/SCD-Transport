import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const wizard = require('../public/legacy/outbound-wizard.js');
const inbound = require('../src/server/warehouse-inbound.cjs');
const billingMatch = require('../src/server/billing-match.cjs');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('F8: loading out of WH3 is stopped up front until the Cargo Transfer is issued', () => {
    assert.match(wizard.blocker({ houseNumber: 'H' }, 'load'), /Cargo Transfer.*งานปฏิบัติการ/);
    assert.equal(wizard.blocker({ houseNumber: 'H', cargoTransferIssuedAt: 'T' }, 'load'), '');
    assert.match(wizard.notice({ houseNumber: 'H' }, 'book', []), /Cargo Transfer/);
    assert.equal(wizard.notice({ houseNumber: 'H', cargoTransferIssuedAt: 'T' }, 'book', []), '');
});

test('F10: close names sibling Houses of the same Master/Flight that are not ready, and says all close together', () => {
    const ready = { mawbNumber: '205-12345678', flightNo: 'TG123', terminalArrivedAt: 'T', weighEndedAt: 'T', xrayStatus: 'Passed' };
    const a = { ...ready, houseNumber: 'A' };
    const b = { ...ready, houseNumber: 'B', terminalArrivedAt: '' };
    const other = { ...ready, houseNumber: 'C', flightNo: 'TG999', terminalArrivedAt: '' };
    const msg = wizard.blocker(a, 'close', [a, b, other]);
    assert.match(msg, /B \(ยังไม่ถึง Terminal\)/);
    assert.doesNotMatch(msg, /\bC\b/);
    assert.equal(wizard.blocker(a, 'close', [a, { ...b, terminalArrivedAt: 'T' }]), '');
    assert.match(wizard.notice(a, 'close', [a, { ...b, terminalArrivedAt: 'T' }]), /ปิดทั้ง 2 House.*A, B/);
    assert.equal(wizard.blocker({ houseNumber: 'H', mawbNumber: '217-1' }, 'close'), '');
});

test('F7: a WD checklist saved at inspect satisfies put-away; incomplete still refused', () => {
    const keys = inbound.wdKeys;
    const job = { customerName: 'WD Thailand', inboundInspection: { wdChecklist: keys } };
    assert.equal(inbound.wdChecklistComplete(job, {}), true);
    assert.doesNotThrow(() => inbound.assertChecklist(job, {}));
    const partial = { customerName: 'WD Thailand', inboundInspection: { wdChecklist: keys.slice(1) } };
    assert.throws(() => inbound.assertChecklist(partial, {}), /Checklist/);
    assert.doesNotThrow(() => inbound.assertChecklist(partial, { wdChecklist: [keys[0]] }));
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /wdChecklistComplete\(job, payload\)/);
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /key === 'putaway' && missing/);
});

test('F5: put-away fields are cleared when the House changes', () => {
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /putBox\.dataset\.house !== j\.houseNumber/);
    assert.match(wiz, /\['scanLocation', 'inboundPallets', 'inboundBoxes', 'dimensionText'\]/);
});

test('F12: a refused billing review explains each House in Thai', () => {
    const msg = billingMatch.problemsMessage([{ houseNumber: 'H1', documents: { blockers: ['physical_documents_not_matched', 'missing_weight_record'] } }]);
    assert.match(msg, /H1 ยังไม่ Match เอกสารจริง.*ยังไม่มีบันทึกน้ำหนัก/);
    assert.match(read('../src/server/legacy-api.cjs'), /error: billingMatch\.problemsMessage\(documentProblems\)/);
    const svc = read('../src/services/operations-control.ts');
    assert.match(svc, /HTTP '\+res\.status/);
});

test('F15: the billing draft can send a confirmed trip count; legacy batch asks for it', () => {
    const page = read('../src/components/operations-control.tsx');
    assert.match(page, /tripCount\.trim\(\)\?\{tripCount:Number\(tripCount\)\}/);
    const app = read('../public/legacy/app.js');
    assert.match(app, /ยืนยันจำนวนรอบรถ/);
    assert.match(app, /\.\.\.\(tripCount \? \{ tripCount \} : \{\}\)/);
    const wi = require('../src/server/workflow-integrity.cjs');
    assert.equal(typeof wi.tripCount, 'function');
});

test('F11: Lithium document is not asked again when already on the House', () => {
    const app = read('../public/legacy/app.js');
    assert.match(app, /function transferNeedsLithiumDoc\(job\)/);
    assert.match(app, /selectedJobs\.some\(transferNeedsLithiumDoc\)/);
    assert.match(read('../public/legacy/index.html'), /พิมพ์อย่างเดียว/);
});

test('F1/F2/F6: phone layout guards', () => {
    assert.match(read('../public/legacy/live-scan.js'), /#liveScanManual \{ flex:1 1 auto/);
    assert.match(read('../public/legacy/mobile.css'), /\.mobile-action-modal\{box-sizing:border-box;max-width:calc\(100vw - 36px\)/);
    assert.match(read('../public/legacy/wh-receive-wizard.js'), /\.ww-go\{[^}]*position:sticky/);
    assert.match(read('../public/legacy/outbound-wizard.js'), /\.ow-go\{[^}]*position:sticky/);
});
