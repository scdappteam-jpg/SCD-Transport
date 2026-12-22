import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Leftovers from the live re-test of Master 297-78936616 (15/12).
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('public/legacy/app.js');

test('grouping wizard totals read by unit ("168 CTN / 5 PLT"), not "19 ชิ้น"', () => {
    const ctx = vm.createContext({});
    vm.runInContext(app.match(/^function csPackingSummary\([\s\S]*?^}/m)![0], ctx);
    const jobs = [{ pieceCount: 1, packageCounts: { CTN: 70, PLT: 1 } }, { pieceCount: 14, packageCounts: { CTN: 14 } }, { pieceCount: 4, packageCounts: { CTN: 84, PLT: 4 } }];
    ctx.jobs = jobs;
    assert.equal(vm.runInContext('csPackingSummary(jobs)', ctx), '168 CTN / 5 PLT');
    // A lane's share of a split House is counted in cartons.
    assert.equal(vm.runInContext('csPackingSummary(jobs.slice(1, 2), { CTN: 30 })', ctx), '44 CTN');
    assert.equal(vm.runInContext('csPackingSummary([], { CTN: 0 })', ctx), '0 หน่วย');

    const wizard = app.slice(app.indexOf('const selPicked'), app.indexOf('wizard-house-review', app.indexOf('3. ยอดรวมและ Preview')));
    assert.doesNotMatch(wizard, /\$\{selPcs\} ชิ้น|\$\{totalPiecesAll\} ชิ้น|\$\{lane\.pieces\} ชิ้น|<span>รวมชิ้น<\/span>/);
    assert.match(wizard, /csPackingSummary\(selPicked\)/);
    assert.match(wizard, /csPackingSummary\(sourceJobs\)/);
    assert.match(wizard, /csPackingSummary\(lane\.jobs, \{ CTN: splitCtn \}\)/);
    assert.equal(wizard.split('<span>รวมจำนวน</span>').length - 1, 2);
});

test('zone picker does not ask for pallets on a cartons-only House', () => {
    const picker = read('public/legacy/free-slot-picker.js');
    assert.match(picker, /async function open\(\{houseNumber = "", needPallets = 0, needCartons = 0, onPick\}\)/);
    assert.match(picker, /House นี้มีแต่กล่อง <b>\$\{cartons\} CTN<\/b> · ไม่ต้องใส่พาเลท/);
    assert.match(read('public/legacy/mobile.js'), /needCartons: target === "#scanLocation" \? parseInt\(\$\("#inboundBoxes"\)\?\.value\) \|\| 0 : 0/);
    assert.match(read('public/legacy/warehouse-inbound-page.js'), /needCartons:Number\(document\.getElementById\('wiBoxes'\)\?\.value\)\|\|0/);
});
