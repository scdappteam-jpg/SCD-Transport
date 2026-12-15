import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../public/legacy/mobile.css', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');

function fn(name: string) {
    const start = js.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} missing`);
    let depth = 0, i = js.indexOf('{', start);
    for (; i < js.length; i++) { if (js[i] === '{') depth++; else if (js[i] === '}' && --depth === 0) break; }
    return js.slice(start, i + 1);
}

function setup(search = '') {
    const els: Record<string, any> = { '#foMapList': { innerHTML: '' }, '#foMapListSub': { textContent: '' }, '#foMapSearch': { value: search } };
    const c = vm.createContext({
        $: (s: string) => els[s],
        escapeHtmlMobile: (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
        formatBangkokMobile: () => '15/12/2026 16:32:00',
        foState: { _mapPoints: [
            { type: 'in', time: 't', rec: { userId: 'u1', userCode: 'SCD101', userName: 'Sample One', userNickname: 'Ton', userPosition: 'Driver' } },
            { type: 'out', time: 't', rec: { userId: 'u1', userCode: 'SCD101', userName: 'Sample One', userNickname: 'Ton', userPosition: 'Driver' } },
            { type: 'in', time: 't', rec: { userId: 'u2', userCode: 'SCD202', userName: 'Sample <Two>', userPosition: 'WH' } },
        ] },
    });
    for (const n of ['foPersonLabel', 'foPointMatches', 'foRenderPointList']) vm.runInContext(fn(n), c);
    vm.runInContext('foRenderPointList()', c);
    return els;
}

test('each point shows the employee code and name, escaped', () => {
    const els = setup();
    const out = els['#foMapList'].innerHTML;
    assert.match(out, /<b>SCD101 · Ton<\/b><small>Sample One · Driver<\/small>/);
    assert.match(out, /<b>SCD202 · Sample &lt;Two&gt;<\/b><small>WH<\/small>/);
    assert.equal(els['#foMapListSub'].textContent, '3 จุด · 2 คน');
});

test('the list can be searched by code, name, nickname or position', () => {
    assert.equal((setup('scd202')['#foMapList'].innerHTML.match(/fo-point-row/g) || []).length, 1);
    assert.equal((setup('ton')['#foMapList'].innerHTML.match(/fo-point-row/g) || []).length, 2);
    assert.equal(setup('driver')['#foMapListSub'].textContent, 'พบ 2/3 จุด · 1 คน');
    assert.match(setup('zzz')['#foMapList'].innerHTML, /ไม่พบพนักงาน/);
});

test('names are not white on the clear row background, and the search box is there', () => {
    assert.match(css, /\.fo-point-row\{color:#152033!important\}/);
    assert.match(html, /id="foMapSearch"[^>]*oninput="foRenderPointList\(\)"/);
});
