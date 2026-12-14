import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
const helpers = source.slice(source.indexOf('const COMPANY_STOPWORDS'), source.indexOf('function groupWizardSourceJobs('));
const job = (houseNumber: string, customerName: string, pickupDate: string) => ({ houseNumber, customerName, pickupDate, flightNo: 'NH806/09', pieceCount: 2, csConfirmed: true });
const waiting = [
    job('4840815581', 'CELESTICA (THAILAND) LIMITED', '2026-12-09'),
    job('H-NEXTDAY', 'CELESTICA (THAILAND) LIMITED', '2026-12-10'),
    job('H-SISTER', 'CELESTICA ELECTRONICS (THAILAND) CO., LTD.', '2026-12-11'),
    job('H-OTHER', 'DELTA ELECTRONICS (THAILAND) PUBLIC', '2026-12-09')
];
function context() {
    const ctx = vm.createContext({
        state: { groupWizard: { open: true, mode: 'auto', jobs: [waiting[0]], baseHouses: ['4840815581'], selectedHouses: ['4840815581'], addSearch: '' } },
        adminUnopenedJobs: () => waiting, safeHtml: (v: unknown) => String(v ?? ''), toDateInput: () => '',
        jobPackingLabel: (j: { pieceCount?: unknown }) => `${j.pieceCount ?? '-'} ชิ้น`,
        updateGroupWizardPreview: () => {}, renderGroupWizard: () => {}, toast: () => {}
    });
    vm.runInContext(helpers, ctx);
    return ctx;
}

test('company root ignores country, legal words and punctuation', () => {
    const c = context();
    assert.equal(c.companyRoot('CELESTICA (THAILAND) LIMITED'), 'CELESTICA');
    assert.equal(c.companyRoot('CELESTICA ELECTRONICS (THAILAND) CO., LTD.'), 'CELESTICA');
    assert.equal(c.companyRoot('THAI AIRWAYS INTERNATIONAL PUBLIC CO'), 'AIRWAYS');
    assert.equal(c.companyRoot(''), '');
});

test('candidates: same company on another day first, then sister companies; others only when searched', () => {
    const c = context();
    const list = c.groupWizardAddCandidates().map((x: { job: { houseNumber: string }; kind: string }) => x.job.houseNumber + ':' + x.kind);
    assert.equal(list.join(','), 'H-NEXTDAY:same,H-SISTER:affiliate');
    c.state.groupWizard.addSearch = 'delta';
    assert.equal(c.groupWizardAddCandidates().map((x: { job: { houseNumber: string } }) => x.job.houseNumber).join(','), 'H-OTHER');
});

test('adding a House puts it in the group, ticked, and resets the issue plan', () => {
    const c = context();
    c.state.groupWizard.issuePlan = { requestId: 'x' };
    c.groupWizardAddHouse('H-SISTER');
    assert.equal(c.state.groupWizard.jobs.map((j: { houseNumber: string }) => j.houseNumber).join(','), '4840815581,H-SISTER');
    assert.ok(c.state.groupWizard.selectedHouses.includes('H-SISTER'));
    assert.equal(c.state.groupWizard.issuePlan, null);
    c.groupWizardAddHouse('H-SISTER');
    assert.equal(c.state.groupWizard.jobs.length, 2);
    assert.match(c.groupWizardAddPanelHtml(), /เพิ่มเข้ากลุ่มแล้ว 1 House: H-SISTER · มีงานต่างวันรับ/);
});

test('wiring: panel in auto step 1, Cargo header names every company, no second cancel button', () => {
    assert.match(source, /group\.mode === "auto" \? groupWizardAddPanelHtml\(\) : ""/);
    assert.match(source, /customer: \[ \.\.\.new Set\(jobs\.map\(job => String\(job\.customerName/);
    assert.match(source, /\$\("#editAutoGroupBtn"\)\.hidden = step === 1;/);
    assert.match(source, /baseHouses: jobs\.map\(job => job\.houseNumber\)/);
});
