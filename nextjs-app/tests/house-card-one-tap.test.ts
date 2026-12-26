import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

for (const [file, attr, input] of [['outbound-wizard', 'data-ow-house', 'terminalHouse'], ['wh-receive-wizard', 'data-ww-house', 'scanHouse']]) {
    test(`${file}: tapping a House card twice opens it once and never presses the next step`, () => {
        const source = readFileSync(new URL(`../public/legacy/${file}.js`, import.meta.url), 'utf8');
        const from = source.indexOf(`box.querySelectorAll('[${attr}]')`);
        const block = source.slice(from, source.indexOf('});\n    });', from) + '});\n    });'.length);
        let tap = () => {};
        const card = { getAttribute: () => '9900000002', addEventListener: (_: string, fn: () => void) => { tap = fn; } };
        const field = { value: '' };
        const ctx = vm.createContext({ current: 'scan', pressed: [] as string[], box: { querySelectorAll: () => [card] }, $: (id: string) => { assert.equal(id, input); return field; } });
        vm.runInContext('function onGo() { pressed.push(current); current = "docs"; }\n' + block, ctx);
        tap();
        tap();
        assert.equal(field.value, '9900000002');
        assert.deepEqual([...ctx.pressed], ['scan']);
    });
}

test("the House tick boxes on the driver's outbound card stay small enough to read the number", () => {
  // Shared phone styles set every panel input to width:100%!important; this rule has to win over them.
  const js = readFileSync("public/legacy/mobile.js", "utf8");
  assert.match(js, /\.fo-leg-pick input\.fo-leg-house\{width:24px!important;height:24px!important;min-height:24px!important/);
});
