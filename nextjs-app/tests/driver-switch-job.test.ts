import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const wizard = require('../public/legacy/driver-wizard.js');
const src = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');

test('a job on hold shows the job list until the driver picks one', () => {
    const job = { status: 'Assigned', driverRouteStatus: 'ArrivedAtPickup' };
    const base = { checkedIn: true, selection: 'H1', unlocked: true, jobs: [job], round: [job], local: { count: true } };
    assert.equal(wizard.stepFor(base), 'check');
    assert.equal(wizard.stepFor({ ...base, browsing: true }), 'pick');
    // Check-in still comes first.
    assert.equal(wizard.stepFor({ ...base, checkedIn: false, browsing: true }), 'checkin');
});

test('switching is offered only before WH3 and only when another unfinished job exists', () => {
    assert.deepEqual(wizard.SWITCHABLE, ['depart', 'arrive', 'count', 'check', 'photos', 'confirm', 'airport', 'wh3']);
    for (const step of ['checkin', 'pick', 'release', 'dock', 'done']) assert.equal(wizard.SWITCHABLE.includes(step), false, step);
    const rows = [{ value: '' }, { value: 'manual' }, { value: 'H1' }, { value: 'H2', fin: true }, { value: 'H3' }];
    assert.deepEqual(wizard.switchTargets(rows, 'H1').map((r: { value: string }) => r.value), ['H3']);
    assert.deepEqual(wizard.switchTargets(rows.slice(0, 4), 'H1'), []);
});

test('switch asks first, keeps the job, and the list marks it as on hold', () => {
    assert.match(src, /id="dwSwitch" hidden>⇄ สลับไปงานอื่น</);
    assert.match(src, /window\.confirm\('พักงาน ' \+ house/);
    assert.match(src, /dw-tag hold">พักไว้</);
    assert.match(src, /กลับไปทำงานที่พักไว้/);
    // Picking a card leaves hold mode; nothing is sent to the server by switching.
    const onSwitch = src.slice(src.indexOf('function onSwitch'), src.indexOf('function onSkip'));
    assert.doesNotMatch(onSwitch, /api\(|fetch\(/);
});
