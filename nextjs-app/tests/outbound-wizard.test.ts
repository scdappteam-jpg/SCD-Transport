import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const wizard = require('../public/legacy/outbound-wizard.js');
const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
const source = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const access = require('../src/server/outbound-action-access.cjs');

const T = '2026-12-09T01:00:00Z';
const walk: [string, Record<string, unknown>][] = [
    ['locate', { locationId: 'A-01' }],
    ['pick', { outboundFoundAt: T }],
    ['ei', { outboundPickedAt: T }],
    ['wh3docs', { eiApproved: true }],
    ['book', { wh3PreDispatchReady: true }],
    ['approve', { aotBookedAt: T }],
    ['oqc', { aotApprovedAt: T, outboundQcRequired: true }],
    ['load', { outboundQc: { passed: true } }],
    ['arrive', { goodsLoadedAt: T }],
    ['tdocs', { terminalArrivedAt: T }],
    ['weigh', { documentValidated: true }],
    ['xray', { weighEndedAt: T }],
    ['inspect', { xrayStatus: 'Passed' }],
    ['close', { terminalInspection: { master: '', opened: false } }],
    ['done', { terminalClosedAt: T }]
];

test('a House moves through the 14 steps in the order the server enforces', () => {
    assert.equal(wizard.stepFor(null), 'scan');
    let job: Record<string, unknown> = { houseNumber: 'H1' };
    for (const [expected, patch] of walk) {
        job = { ...job, ...patch };
        assert.equal(wizard.stepFor(job), expected, JSON.stringify(patch));
    }
    assert.equal(wizard.STEPS.length, 16, '15 numbered steps + done');
});

test('no Location skips the find step; failed or held X-Ray stays on X-Ray', () => {
    assert.equal(wizard.stepFor({ houseNumber: 'H2' }), 'pick');
    const atXray = { outboundPickedAt: T, eiApproved: true, wh3PreDispatchReady: true, aotBookedAt: T, aotApprovedAt: T, goodsLoadedAt: T, terminalArrivedAt: T, documentValidated: true, weighEndedAt: T };
    assert.equal(wizard.stepFor({ ...atXray, xrayStatus: 'Failed', requiresRescan: true }), 'xray');
    assert.equal(wizard.stepFor({ ...atXray, xrayStatus: 'Hold' }), 'xray');
});

test('closing needs a Master; cancelled jobs are stopped', () => {
    assert.match(wizard.blocker({ houseNumber: 'H' }, 'close'), /Master/);
    assert.equal(wizard.blocker({ houseNumber: 'H', mawbNumber: '217-1' }, 'close'), '');
    assert.match(wizard.blocker({ status: 'Cancelled' }, 'pick'), /ยกเลิก/);
});

test('each step is offered only to the roles the server accepts', () => {
    const can = (key: string, role: string) => wizard.canAct(key, role);
    assert.ok(can('pick', 'WH_Staff') && !can('pick', 'Terminal'));
    assert.ok(can('ei', 'EI_Customer') && can('ei', 'WH_Staff') && can('ei', 'WH3_TeamLeader') && !can('ei', 'Terminal') && !can('ei', 'Driver'));
    assert.ok(can('book', 'Team_Transport') && !can('book', 'WH_Staff'));
    assert.ok(can('approve', 'Admin') && can('approve', 'WH3_TeamLeader') && !can('approve', 'WH_Staff') && !can('approve', 'Team_Transport'));
    assert.ok(can('arrive', 'Terminal') && !can('arrive', 'WH_Staff'));
    assert.ok(can('tdocs', 'Check_House'));
    assert.ok(can('close', 'Terminal') && !can('close', 'WH_Staff'));
    // Same lists as the server for the routes the step presses.
    assert.deepEqual([...wizard.STEPS.find((s: { key: string }) => s.key === 'tdocs').roles].sort(), [...access.terminalDocumentRoles].sort());
    for (const r of access.loadBayRoles({ arrived: true })) assert.ok(can('arrive', r), r);
    assert.match(api, /canApprove = actor && \[ "Admin", "Executive", "WH3_TeamLeader" \]\.includes\(actor\.role\)/);
});

test('the phone loads the step screen and keeps the old form behind "เมนูเต็ม"', () => {
    assert.match(html, /<script src="outbound-wizard\.js\?v=[^"]+"><\/script>/);
    assert.match(source, /scdOutWizardOff/);
    assert.match(source, /if \(!canAct\(key, role\(\)\) \|\| \$\('owGo'\)\.disabled\) return;/, 'not my step: the main button does nothing');
    // The old code still writes to these; they must stay on the page.
    assert.doesNotMatch(source, /\$\('(lithiumDocLabel|closeBlockNote)'\)\.remove\(\)/);
});
