import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
// Pull the helper out of app.js and run it against a small job list.
const start = app.indexOf('function printFileTitle(');
const end = app.indexOf('\n}\n', start) + 3;
const context = vm.createContext({ state: { dashboard: { jobs: [
    { houseNumber: '4840816075', mawbNumber: '312-93482211' },
    { houseNumber: '4840816076', mawbNumber: '312-93482211' },
    { houseNumber: '4840815932', onhandNumber: 'F842122684', mawbNumber: '232-71329182' },
] } } });
vm.runInContext(app.slice(start, end), context);
const name = (prefix: string, houses: string[]) => vm.runInContext(`printFileTitle(${JSON.stringify(prefix)}, ${JSON.stringify(houses)})`, context);

test('a saved Cargo PDF is named by House and Master', () => {
    assert.equal(name('Cargo', ['4840816075']), 'Cargo_4840816075_312-93482211');
    assert.equal(name('Cargo', ['4840816075', '4840816076', '4840816075']), 'Cargo_4840816075+1_312-93482211');
    assert.equal(name('CTF', ['4840816075', '4840815932']), 'CTF_4840816075+1_312-93482211+1');
    assert.equal(name('Cargo', ['F842122684']), 'Cargo_F842122684_232-71329182', 'found by ONHAND too');
    assert.equal(name('Cargo', ['9999999999']), 'Cargo_9999999999', 'no Master known');
    assert.equal(name('Cargo', []), 'Cargo');
});

test('every Cargo and Cargo Transfer print uses the House/Master name', () => {
    assert.equal((app.match(/withPrintTitle\(fileTitle, \(\) => frame\.contentWindow\.print\(\)\)/g) || []).length, 2);
    assert.doesNotMatch(app, /<title>Cargo Pickup Forms?<\/title>/);
    assert.equal((app.match(/openCtfPrint\(html, printFileTitle\("CTF"/g) || []).length, 2);
    const ctf = readFileSync(new URL('../public/legacy/cargo-transfer-print.js', import.meta.url), 'utf8');
    assert.match(ctf, /document\.title=cached\.title/);
    assert.match(ctf, /a\.download=\(document\.title\.startsWith\('CTF_'\)/);
});
