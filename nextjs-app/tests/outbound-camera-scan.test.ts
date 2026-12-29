import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const wizard = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');

function setup(openLiveScan?: unknown) {
    const source = wizard.match(/ {2}function cameraScan\(id\) \{[\s\S]*?\n {2}\}/)?.[0];
    assert.ok(source);
    const clicks: (() => void)[] = [], messages: string[] = [], rows: { children: unknown[] }[] = [];
    const input = { value: '', parentNode: { insertBefore: (row: { children: unknown[] }) => rows.push(row) }, dispatchEvent: () => true };
    const el = () => { const node = { children: [] as unknown[], appendChild: (child: unknown) => node.children.push(child), addEventListener: (_: string, run: () => void) => clicks.push(run) }; return node; };
    const ctx = vm.createContext({ $: () => input, el, why: (text: string) => messages.push(text), window: { openLiveScan }, Event });
    vm.runInContext(`${source}\ncameraScan('oqcScan');`, ctx);
    return { input, rows, messages, press: () => clicks[0]() };
}

test('the outbound QC and locate steps have a camera button beside the House label field', () => {
    assert.match(wizard, /cameraScan\('oqcScan'\)/);
    assert.match(wizard, /cameraScan\('outboundFoundScan'\)/);
    assert.equal(setup().rows[0].children.length, 2);
});

test('a scanned House fills the field; a Master label or a missing scanner only explains', () => {
    const house = setup((done: (code: string, detail: object) => void) => done('9900000001', { house: '9900000001', master: '' }));
    house.press();
    assert.equal(house.input.value, '9900000001');
    const master = setup((done: (code: string, detail: object) => void) => done('217-00000001', { house: '', master: '217-00000001' }));
    master.press();
    assert.equal(master.input.value, '');
    assert.match(master.messages.join(), /Master/);
    const none = setup(undefined);
    none.press();
    assert.match(none.messages.join(), /เปิดกล้องสแกนไม่ได้/);
});
