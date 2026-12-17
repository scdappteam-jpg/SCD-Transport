import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { cleanShifts } = require('../src/server/attendance-shift.cjs');

const shifts = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Team ${i + 1}`, start: '09:00', end: '18:00' }));

test('up to 40 shifts can be saved', () => {
    assert.equal(cleanShifts(shifts(40)).length, 40);
});

test('more than 40 shifts are refused', () => {
    assert.throws(() => cleanShifts(shifts(41)), /ไม่เกิน 40 กะ/);
});
