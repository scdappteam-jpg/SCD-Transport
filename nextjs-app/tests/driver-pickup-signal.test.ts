import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { signature } = require('../src/server/driver-pickup-signal.cjs');
const job = (houseNumber: string, extra = {}) => ({ houseNumber, driverId: 'd1', csConfirmed: true, cargoIssuedAt: '2026-01-01T00:00:00Z', status: 'Assigned', ...extra });

test('the pickup fingerprint changes when a job is given, taken away or cancelled, and only for that driver', () => {
  const base = signature({ jobs: [job('T-1')] }, 'd1');
  assert.notEqual(signature({ jobs: [job('T-1'), job('T-2')] }, 'd1'), base);
  assert.notEqual(signature({ jobs: [job('T-1', { driverId: 'd2' })] }, 'd1'), base);
  assert.notEqual(signature({ jobs: [job('T-1', { status: 'Cancelled' })] }, 'd1'), base);
  assert.equal(signature({ jobs: [job('T-1'), job('T-2', { driverId: 'd2' })] }, 'd1'), base);
  assert.equal(signature({ jobs: [job('T-1'), job('T-2', { cargoIssuedAt: '' })] }, 'd1'), base, 'not issued yet');
});

test("the driver's own progress and the order of jobs do not cause a reload", () => {
  const base = signature({ jobs: [job('T-1'), job('T-2')] }, 'd1');
  assert.equal(signature({ jobs: [job('T-2'), job('T-1', { status: 'PickedUp', updatedAt: 'x' })] }, 'd1'), base);
});

test('the phone waits while goods are being counted or photographed', () => {
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /refreshDriverPickupJobs\(res\.pickupSignature\)/);
  assert.match(mobile, /DriverWizard\?\.busyAtPickup\?\.\(\)/);
});
