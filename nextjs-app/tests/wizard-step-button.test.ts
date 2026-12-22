import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// The main button used to float over the page and hid the scan field and the reason under it.
const read = (p: string) => readFileSync(new URL('../public/legacy/' + p, import.meta.url), 'utf8');

for (const [file, p] of [['outbound-wizard.js', 'ow'], ['wh-receive-wizard.js', 'ww']]) {
    const src = read(file);
    const block = src.slice(src.indexOf('  function why(text, id)'), src.indexOf('  function nextHouse()'));

    test(`${file}: the button stays after the field and never floats over it`, () => {
        assert.doesNotMatch(src, /position:sticky;bottom/);
        assert.doesNotMatch(src, /window\.scroll(To|By)/);
        assert.match(src, /if \(moved\) showStepTop\(\);/);
        // The list of waiting Houses comes after the button, and only on the scan step.
        assert.match(src, new RegExp(`insertBefore\\(el\\('div', \\{ id: '${p}Jobs'[^\\n]*\\$\\('${p}Go'\\)\\.nextSibling\\)`));
        assert.match(src, new RegExp(`\\$\\('${p}Jobs'\\)\\.hidden = key !== 'scan'`));
    });

    test(`${file}: a new step scrolls <main> to its title`, () => {
        const scrolled: number[] = [];
        const main = { overflowY: 'auto', scrollHeight: 2000, clientHeight: 700, parentElement: null, getBoundingClientRect: () => ({ top: 64 }), scrollBy: (o: { top: number }) => scrolled.push(o.top) };
        const root: Record<string, unknown> = { parentElement: main, offsetParent: main, getBoundingClientRect: () => ({ top: 576 }) };
        const ctx = vm.createContext({ $: (id: string) => (id === `${p}Root` ? root : null), getComputedStyle: (n: { overflowY: string }) => n, document: {} });
        vm.runInContext(block + '\nshowStepTop();', ctx);
        assert.deepEqual(scrolled, [500]);
        root.offsetParent = null; // another tab is open: leave its scroll position alone
        vm.runInContext('showStepTop()', ctx);
        assert.deepEqual(scrolled, [500]);
    });

    test(`${file}: a missing scan shows the reason and goes to the field; a photo field uses its box`, () => {
        const calls: string[] = [];
        const w = { textContent: '', hidden: true };
        const el = (name: string, type: string, visible: boolean, next: unknown = null) => ({ type, offsetParent: visible ? {} : null, nextElementSibling: next, scrollIntoView: () => calls.push('view ' + name), focus: () => calls.push('focus ' + name) });
        const nodes: Record<string, unknown> = { [`${p}Why`]: w, scan: el('scan', 'text', true), photo: el('photo', 'file', false, el('box', '', true)) };
        const ctx = vm.createContext({ $: (id: string) => nodes[id] || null, toast: (t: string) => calls.push('toast ' + t) });
        vm.runInContext(block + "\nwhy('A', 'scan'); why('B', 'photo');", ctx);
        assert.deepEqual(calls, ['view scan', 'focus scan', 'toast A', 'view box', 'toast B']);
        assert.equal(w.hidden, false);
        vm.runInContext("why('')", ctx);
        assert.equal(w.hidden, true);
        assert.equal(calls.length, 5);
    });
}

test('the locate step points at the House label field', () => {
    assert.match(read('outbound-wizard.js'), /why\('ยิงป้าย House ที่ตัวสินค้าก่อน', 'outboundFoundScan'\)/);
});
