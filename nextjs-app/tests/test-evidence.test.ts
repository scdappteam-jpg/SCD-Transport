import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const testEvidence = require('../src/server/test-evidence.cjs');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

function db() {
    return {
        users: [
            { id: 'sit-drv', code: 'SIT005', role: 'Driver', isTestAccount: true },
            { id: 'real-drv', code: 'SCD201', role: 'Driver' }
        ],
        jobs: [
            { houseNumber: '4840817043', driverId: 'sit-drv' },
            { houseNumber: '4840817223', driverId: 'real-drv' },
            { houseNumber: '9990000001', driverId: 'sit-drv' },
            { houseNumber: 'SIT-0001', driverId: 'sit-drv' }
        ],
        masterRehearsalMasters: [
            { master: '297-78936616', houseNumbers: ['4840817043', '4840817223'], status: 'Active' },
            { master: '297-00000000', houseNumbers: ['9990000001'], status: 'Removed' }
        ]
    };
}

test('test evidence: SIT Houses, or registered test-Master Houses driven by a SIT account only', () => {
    const d = db();
    assert.equal(testEvidence.allowed(d, 'SIT-0001'), true, 'SIT House numbers keep working');
    assert.equal(testEvidence.allowed(d, '4840817043'), true, 'registered test Master with a SIT driver');
    assert.equal(testEvidence.allowed(d, '4840817223'), false, 'registered, but a real driver');
    assert.equal(testEvidence.allowed(d, '9990000001'), false, 'registration removed');
    assert.equal(testEvidence.allowed(d, '1234567890'), false, 'unknown real House');
    d.masterRehearsalMasters[0].status = 'Removed';
    assert.equal(testEvidence.allowed(d, '4840817043'), false, 'ends when the registration is removed');
});

test('every live-evidence gate uses the shared rule, and drivers see the flag', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /jobs\.every\(item => testEvidence\.allowed\(db, item\.houseNumber\) && item\.driverId === payload\.userId\)/);
    assert.match(api, /payload\.simulation === true && jobs\.some\(item => !testEvidence\.allowed\(db, item\.houseNumber\) \|\| item\.driverId !== payload\.userId\)/);
    assert.match(api, /const isTestHouse = !!simulationJob && testEvidence\.allowed\(db, simulationJob\.houseNumber\);/);
    assert.match(api, /testEvidence\.allowed\(db, job\.houseNumber\) \? \{ \.\.\.job, testEvidence: true \} : job/);
    assert.match(read('../src/server/meeting-driver-policy.cjs'), /houses\.some\(h=>!testEvidence\.allowed\(db,h\)/);
    assert.match(read('../src/server/driver-dock-events.cjs'), /const sit=testEvidence\.allowed\(db,job\.houseNumber\);/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /job\?\.testEvidence === true/);
    assert.equal((mobile.match(/sit=isTestEvidenceHouse\(/g) || []).length, 2);
    assert.match(read('../public/legacy/mobile.html'), /mobile\.js\?[^"]*testmaster=1"/);
});
