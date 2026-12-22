import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const wizard = require('../public/legacy/outbound-wizard.js');
const pair = require('../src/server/pair-scan.cjs');
const issued = { houseNumber: 'H', cargoTransferIssuedAt: 'T' };
const ready = { ...issued, mawbNumber: '217-1', flightNo: 'TG1' };

test('a missing Master is said at every step from the first one, without stopping the step', () => {
    for (const key of ['locate', 'pick', 'ei', 'wh3docs', 'book', 'approve', 'load']) {
        assert.match(wizard.notice({ ...issued, flightNo: 'TG1' }, key, []), /Master.*ก่อนของออกจาก WH3/, key);
        assert.equal(wizard.blocker({ ...issued, outboundDriverId: 'd1', flightNo: 'TG1' }, key), '', key);
    }
    for (const key of ['arrive', 'tdocs', 'weigh', 'xray']) assert.match(wizard.notice({ ...issued, flightNo: 'TG1' }, key, []), /Master.*สแกนคู่/, key);
    for (const key of ['locate', 'load', 'arrive', 'xray']) assert.equal(wizard.notice(ready, key, []), '', key);
});

test('a TBC flight is named too, and both notices show when the form is also missing', () => {
    assert.match(wizard.notice({ ...issued, flightNo: 'TBC' }, 'pick', []), /Master \(MAWB\) และ Flight จริง/);
    const flightOnly = wizard.notice({ ...ready, flightNo: 'TBC' }, 'pick', []);
    assert.match(flightOnly, /ยังไม่มี Flight จริง/);
    assert.doesNotMatch(flightOnly, /ปิดงานไม่ได้/);
    assert.equal(wizard.notice({ houseNumber: 'H' }, 'pick', []).split('\n').length, 2);
});

test('closing explains a needed pair scan; only roles the server accepts get the scan button', () => {
    const job = { ...ready, pairScanRequired: true };
    assert.match(wizard.blocker(job, 'close'), /สแกนคู่ House \+ Master/);
    for (const role of wizard.ROLES) assert.equal(wizard.canPairScan(job, 'close', role), pair.SCAN_ROLES.includes(role), role);
    // No Master yet: there is nothing to scan against.
    assert.equal(wizard.canPairScan({ ...job, mawbNumber: '' }, 'close', 'Admin'), false);
    assert.match(wizard.blocker({ ...job, mawbNumber: '' }, 'close'), /ยังไม่มีเลข Master/);
    assert.equal(wizard.canPairScan(ready, 'close', 'Admin'), false);
});

test('a Master added after QC does need the pair scan on the server', () => {
    const job = { mawbNumber: '217-1', flightNo: 'TG1', qaApproval: { reference: { master: '', flight: 'TBC' } } };
    assert.equal(pair.required(job), true);
});

test('the old menu explains it as well', () => {
    assert.match(readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8'), /job\.pairScanRequired \? "Master หรือ Flight เปลี่ยนหลังผ่าน QC/);
});
