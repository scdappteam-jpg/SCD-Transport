import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const require = createRequire(import.meta.url);
const wizard = require('../public/legacy/outbound-wizard.js');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const src = read('../public/legacy/outbound-wizard.js');

test('the WH3 lead can issue the Cargo Transfer at the loading step; WH staff cannot', () => {
    const job = { houseNumber: 'H1' };
    for (const role of ['Admin', 'Executive', 'WH3_TeamLeader']) assert.equal(wizard.canIssueCtf(job, 'load', role), true, role);
    for (const role of ['WH_Staff', 'Terminal', 'EI_Customer', '']) assert.equal(wizard.canIssueCtf(job, 'load', role), false, role);
    // The loading step itself stays closed without the form.
    assert.match(wizard.blocker(job, 'load'), /Cargo Transfer/);
});

test('the form is offered only at loading, once, and not before a required pair scan', () => {
    assert.equal(wizard.canIssueCtf({ houseNumber: 'H1' }, 'book', 'WH3_TeamLeader'), false);
    assert.equal(wizard.canIssueCtf({ houseNumber: 'H1', cargoTransferIssuedAt: 'T' }, 'load', 'WH3_TeamLeader'), false);
    assert.equal(wizard.canIssueCtf({ houseNumber: 'H1', pairScanRequired: true }, 'load', 'WH3_TeamLeader'), false);
    // The scan button must not be locked by the missing form.
    assert.equal(wizard.blocker({ houseNumber: 'H1', pairScanRequired: true }, 'load'), '');
    assert.equal(wizard.canIssueCtf({ houseNumber: 'H1', status: 'Cancelled' }, 'load', 'WH3_TeamLeader'), false);
});

test('the phone sends every field the server requires', () => {
    const meta = read('../src/server/cargo-transfer.cjs').split('function metadata')[1].split('function prepare')[0];
    const required = [...meta.split(']])')[0].matchAll(/\['(\w+)',/g)].map(m => m[1]);
    assert.ok(required.length >= 7);
    const call = src.split("window.api('/api/outbound/transfer-form'")[1].split('});')[0];
    for (const key of [...required, 'permitFiles', 'lithiumFiles']) assert.match(call, new RegExp(`\\b${key}:`), key);
});

test('the web print page is told which Houses are only printed, not issued', () => {
    const app = read('../public/legacy/app.js');
    const start = app.indexOf('function openCtfPrint'), end = app.indexOf('function printTransferOnly');
    const saved: string[] = [];
    const ctx = vm.createContext({
        state: { dashboard: { jobs: [{ houseNumber: 'A' }, { houseNumber: 'B', cargoTransferIssuedAt: 'T' }] } },
        crypto: { randomUUID: () => 'x' }, window: { open: () => ({}) }, toast() {},
        sessionStorage: { length: 0, key: () => '', getItem: () => null, removeItem() {}, setItem: (_k: string, v: string) => saved.push(v) }
    });
    vm.runInContext(app.slice(start, end) + ';openCtfPrint(\'<tr data-ctf-house="A"></tr><tr data-ctf-house="B"></tr><tr data-ctf-house="A"></tr>\')', ctx);
    assert.deepEqual(JSON.parse(saved[0]).unissued, ['A']);
    const page = read('../public/legacy/cargo-transfer-print.js');
    assert.match(page, /box\.textContent=/);
    assert.match(read('../public/legacy/cargo-transfer-print.html'), /id="unissued" class="no-print"/);
});

test('after the form is issued the phone returns to the step, so the next button is on screen', () => {
    assert.match(src, /if \(!issue && !\$\('owCtf'\)\.hidden\) setTimeout\(showStepTop, 60\);\n\s*\$\('owCtf'\)\.hidden = !issue;/);
});
