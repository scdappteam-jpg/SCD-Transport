import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const src = readFileSync(new URL('../public/legacy/mobile-quality.js', import.meta.url), 'utf8');

test('empty QC list says what the account can do', () => {
    const start = src.indexOf('    function emptyWaitText(');
    const end = src.indexOf('    async function loadWaiting()');
    const ctx = vm.createContext({});
    vm.runInContext(src.slice(start, end) + '\nthis.emptyWaitText = emptyWaitText;', ctx);
    const text = ctx.emptyWaitText as (kinds: string[], role: string) => string;
    assert.equal(text([ 'tag', 'qa', 'pair' ], 'WH_Staff'), 'ไม่มี House รอติดแท็กหรือรอ QC ตอนนี้');
    assert.match(text([ 'qa', 'pair' ], 'QA_Inspector'), /^ไม่มีงานรอ QC ตอนนี้ · House จะขึ้นที่นี่เมื่อทีม WH ติดแท็กและเก็บเข้า Location แล้ว/);
    const admin = text([ 'pair' ], 'Admin');
    assert.match(admin, /บัญชี Admin ไม่ได้ติดแท็กหรือตรวจ QC/);
    assert.match(admin, /บัญชีตำแหน่ง QC หรือ WH/);
    assert.doesNotMatch(admin, /ไม่มีงานรอ QC ตอนนี้/);
});

test('Admin still cannot QC (roles unchanged)', () => {
    assert.match(src, /const INSPECTORS = \[ "QA_Inspector", "Check_House", "WH_Staff", "WH3_TeamLeader" \]/);
    assert.match(src, /<p class="step-note">\$\{esc\(emptyWaitText\(kinds, r\)\)\}<\/p>/);
});
