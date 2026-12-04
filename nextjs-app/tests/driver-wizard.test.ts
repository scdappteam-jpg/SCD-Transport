import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const { STEPS, stepFor, started } = require('../public/legacy/driver-wizard.js');

type Job = Record<string, unknown>;
const at = (jobs: Job[], local: Record<string, boolean> = {}, extra: Record<string, unknown> = {}) =>
    stepFor({ checkedIn: true, selection: 'H1', unlocked: true, jobs, round: jobs, local, ...extra });

test('the driver screen has 14 steps from check-in to check-out', () => {
    assert.deepEqual(STEPS.map((s: { key: string }) => s.key),
        ['checkin', 'pick', 'depart', 'arrive', 'count', 'check', 'photos', 'sign', 'confirm', 'airport', 'wh3', 'release', 'dock', 'done']);
});

test('each step follows the saved job state', () => {
    assert.equal(stepFor({ checkedIn: false, jobs: [] }), 'checkin');
    assert.equal(stepFor({ checkedIn: true, selection: '', jobs: [] }), 'pick');
    assert.equal(at([{ status: 'Assigned' }], {}, { unlocked: false }), 'pick', 'a job must be opened first');
    assert.equal(at([{ status: 'Assigned' }]), 'depart');
    assert.equal(at([{ status: 'Assigned', driverRouteStatus: 'EnRouteToPickup' }]), 'arrive');
    const atPickup = [{ status: 'ArrivedAtPickup', driverRouteStatus: 'ArrivedAtPickup' }];
    assert.equal(at(atPickup), 'count');
    assert.equal(at(atPickup, { count: true }), 'check');
    assert.equal(at(atPickup, { count: true, check: true }), 'photos');
    assert.equal(at(atPickup, { count: true, check: true, photos: true }), 'sign');
    assert.equal(at(atPickup, { count: true, check: true, photos: true, sign: true }), 'confirm');
    assert.equal(at([{ status: 'Loading', driverRouteStatus: 'Loading' }], { count: true, check: true, photos: true, sign: true }), 'confirm');
    const returning = [{ status: 'ReturningWH3', driverRouteStatus: 'ReturningWH3', completedAt: 'x' }];
    assert.equal(at(returning), 'airport');
    assert.equal(at(returning, { airportSkipped: true }), 'wh3', 'airport can be skipped');
    assert.equal(at([{ ...returning[0], arrivedAirportAt: 'x' }]), 'wh3');
    assert.equal(at([{ status: 'AwaitingReleaseDocument', driverRouteStatus: 'ArrivedWH3', completedAt: 'x' }]), 'release');
    assert.equal(at([{ status: 'WaitingForDock', driverRouteStatus: 'ReleasedForDock', completedAt: 'x' }]), 'dock');
    assert.equal(at([{ status: 'WaitingForDock', driverRouteStatus: 'ReleasedForDock', completedAt: 'x', wh3UnloadCompletedAt: 'y' }]), 'done');
});

test('after one pickup point, the driver picks the next point before returning to WH3', () => {
    const done = { houseNumber: 'H1', status: 'PickedUp', driverRouteStatus: 'ReturningWH3', completedAt: 'x' };
    const next = { houseNumber: 'H2', status: 'Assigned', driverRouteStatus: 'ReturningWH3' };
    assert.equal(stepFor({ checkedIn: true, selection: 'H1', unlocked: true, jobs: [done], round: [done, next], local: {} }), 'pick');
});

test('a job already under way reopens by itself; a new one waits for the driver', () => {
    assert.equal(started([{ status: 'Assigned' }]), false);
    assert.ok(started([{ driverRouteStatus: 'EnRouteToPickup' }]));
});

test('the driver screen is wired into the phone page and uses the existing Pickup buttons', () => {
    const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
    const wizard = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');
    assert.ok(html.indexOf('driver-wizard.js?v=') > html.indexOf('mobile.js?v='), 'loads after mobile.js');
    for (const id of ['openPickupWorkflowBtn', 'startPickupRouteBtn', 'checkInBtn', 'loadCargoBtn', 'completePickupBtn', 'arriveAirportBtn', 'arriveWh3Btn', 'releaseDocumentBtn', 'foDockCard'])
        assert.match(wizard, new RegExp(`'${id}'`), id);
    assert.match(wizard, /var isDriver = function \(\) \{ var u = user\(\); return Boolean\(u && u\.role === 'Driver'\); \};/, 'drivers only');
    assert.match(wizard, /if \(SAVED\.indexOf\(title\) >= 0 && document\.body\.classList\.contains\('dw-on'\)\)/, 'only routine saved pop-ups become toasts');
});

test('a driver who opens the page already checked in (e.g. scanning to check out) stays on check-in', () => {
  const src = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');
  assert.match(src, /armed = false,/);
  assert.match(src, /closest\('#attCheckinBtn'\) && !checkedIn\(\)\) armed = true/);
  assert.doesNotMatch(src, /if \(!checkedIn\(\)\) \{ armed = true; return; \}/);
});
