import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dest = require('../public/legacy/destination.js');
const ctf = require('../public/legacy/ctf-core/index.js');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const html = read('../public/legacy/index.html'), mobile = read('../public/legacy/mobile.html'), server = read('../src/server/legacy-api.cjs');

test('another warehouse is one text with its name, and the name is required', () => {
    assert.equal(dest.valueFor('  คลัง   ABC '), 'อื่นๆ: คลัง ABC');
    assert.equal(dest.nameOf('อื่นๆ: คลัง ABC'), 'คลัง ABC');
    assert.equal(dest.missing(dest.valueFor('')), dest.NEEDED);
    assert.equal(dest.missing('อื่นๆ: ABC'), '');
    assert.equal(dest.missing('TG'), '');
});

test('the list: Inter, TG, BFS and อื่นๆ; an older saved value stays, a typed name is escaped', () => {
    const list = dest.options(['INTER', 'TG', 'BFS'], 'INTER');
    assert.deepEqual([...list.matchAll(/value="([^"]*)"/g)].map(m => m[1]), ['INTER', 'TG', 'BFS', 'อื่นๆ']);
    assert.match(dest.options(['INTER'], 'DOME'), /value="DOME" selected/);
    assert.match(dest.options(['INTER'], 'อื่นๆ: ABC'), /value="อื่นๆ: ABC" data-dest-other selected/);
    assert.doesNotMatch(dest.options(['INTER'], 'อื่นๆ: "><b>'), /<b>/);
});

test('every destination list on both pages has it, and DOME / OTHER are gone', () => {
    assert.doesNotMatch(html, /<option>(DOME|OTHER)<\/option>/);
    for (const [page, ids] of [[html, ['obTmo', 'groupCtfTmo', 'obOpenTmo', 'obCreateTmo', 'ctfTmo', 'transferTo', 'terminalDestination']], [mobile, ['terminalDestination']]] as const) {
        for (const id of ids) {
            const select = page.match(new RegExp(`<select id="${id}"[\\s\\S]*?</select>`))![0];
            assert.match(select, /INTER|Inter/, id); assert.match(select, /data-dest-other/, id);
        }
        assert.ok(page.indexOf('destination.js?v=') > 0);
    }
    assert.ok(html.indexOf('destination.js?v=') < html.indexOf('src="app.js?v='));
    assert.ok(mobile.indexOf('destination.js?v=') < mobile.indexOf('src="mobile.js?v='));
});

test('the printed form shows INTER or only the typed name', () => {
    assert.equal(ctf.place('TGINT'), 'INTER');
    assert.equal(ctf.place('อื่นๆ: คลัง ABC'), 'คลัง ABC');
    assert.equal(ctf.place('BFS'), 'BFS');
    assert.equal(ctf.place(''), '');
});

test('the server keeps the typed name at every later step instead of turning it into TG', () => {
    const ctx = vm.createContext({});
    vm.runInContext(server.match(/^function normalizeTerminal\([\s\S]*?^}/m)![0], ctx);
    assert.equal(ctx.normalizeTerminal('อื่นๆ: คลัง ABC'), 'อื่นๆ: คลัง ABC');
    assert.equal(ctx.normalizeTerminal('NRT'), 'TG');
    assert.equal(server.split('แล้ว กรุณาระบุชื่อคลังที่จะไป').length, 3, 'both booking and the WH3 document check ask for the name');
});
