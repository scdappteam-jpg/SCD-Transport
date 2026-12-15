import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// เปิดใบงาน: units from CS shown as-is, a searchable list, and one menu for 1 House or a group.
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('public/legacy/app.js');
const html = read('public/legacy/index.html');
const fn = (name: string) => app.match(new RegExp(`^function ${name}\\([\\s\\S]*?^}`, 'm'))![0];

const jobs = [
    { houseNumber: '4840816782', mawbNumber: '176-67650', customerName: 'SIT QMB', flightNo: 'EK375/14', pieceCount: 6, packageCounts: { CTN: 90, PLT: 6 } },
    { houseNumber: '4840813172', mawbNumber: '205-86708790', customerName: 'SIT IAH', flightNo: 'BR6004/30', pieceCount: 7, packageCounts: { CTN: 7 } },
    { houseNumber: '4840816150', mawbNumber: '', customerName: 'SIT PLT', flightNo: '', pieceCount: 1, packageCounts: { PLT: 1 } },
    { houseNumber: 'H-OLD', customerName: 'SIT old', pieceCount: 6, packageType: 'Carton' },
];

function ctx() {
    const c = vm.createContext({ state: { dashboard: { jobs } } });
    for (const name of ['jobPackingLabel', 'houseUnitsLabel', 'packageTypeFromCounts', 'csPackingSummary', 'groupSearchMatches']) vm.runInContext(fn(name), c);
    return c;
}

test('a House with units shows them as they are; two units show both', () => {
    const c = ctx();
    assert.equal(vm.runInContext('houseUnitsLabel("4840816782")', c), '90 CTN / 6 PLT');
    assert.equal(vm.runInContext('houseUnitsLabel("4840813172")', c), '7 CTN');
    assert.equal(vm.runInContext('houseUnitsLabel("H-OLD")', c), '');
    c.list = jobs;
    assert.equal(vm.runInContext('csPackingSummary(list.slice(0, 2))', c), '97 CTN / 6 PLT');
});

test('package type follows the units: CTN+PLT is Mixed, PLT only is Pallet', () => {
    const c = ctx();
    c.list = jobs;
    assert.deepEqual(vm.runInContext('list.map(packageTypeFromCounts)', c), ['Mixed', 'Carton', 'Pallet', '']);
    assert.match(fn('fillAdminFormFromJob'), /packageTypeFromCounts\(job\) \|\| job\.packageType \|\| "Carton"/);
});

test('step 2 summary and each House row read by unit, not "6 ชิ้น"', () => {
    const summary = fn('updateAdminStepSummaries');
    assert.match(summary, /units \|\| \(value\("adminPieceCount"\)/);
    assert.match(summary, /หน่วยจาก CS: <b>/);
    assert.match(fn('addAdminPickupRow'), /houseUnitsLabel\(row\.querySelector\("\.admin-row-house"\)/);
    assert.match(html, /<p id="adminUnitsNote" class="admin-units-note" hidden><\/p>/);
});

test('the waiting list can be searched by House, Master, customer, Flight or unit', () => {
    const c = ctx();
    const match = (job: typeof jobs[number], k: string) => {
        c.job = job; c.k = k;
        return vm.runInContext('groupSearchMatches([job.houseNumber, job.mawbNumber, job.customerName, job.flightNo, jobPackingLabel(job)].join(" "), k)', c);
    };
    assert.equal(match(jobs[0], '6782'), true);
    assert.equal(match(jobs[0], '17667650'), true);
    assert.equal(match(jobs[1], 'br6004'), true);
    assert.equal(match(jobs[2], 'plt'), true);
    assert.equal(match(jobs[1], 'qmb'), false);
    assert.match(html, /<input id="adminQueueSearch" type="search"/);
    assert.match(fn('renderAdminApprovedQueue'), /state\.adminQueueSearch/);
});

test('one เปิดใบงาน menu with a 1 House / several Houses switch on both screens', () => {
    assert.doesNotMatch(html, /<button class="nav-item" type="button" data-view="grouping">/);
    assert.match(html, /<button class="nav-item" type="button" data-view="admin">/);
    for (const page of ['view-admin', 'view-grouping']) {
        const start = html.indexOf(`id="${page}"`);
        const head = html.slice(start, start + 900);
        assert.match(head, /data-open-mode="admin"[\s\S]*data-open-mode="grouping"/, page);
    }
    // The grouping screen keeps เปิดใบงาน lit in the menu, and roles that open jobs can still reach it.
    assert.match(app, /view === "grouping" && item\.dataset\.view === "admin" && item\.classList\.contains\("nav-item"\)/);
    const roles = fn('allowedWebViews');
    assert.match(roles, /"Team_Transport"\) return \[[^\]]*"admin", "grouping"/);
});

test('Cargo Pickup Form shows both units per House and in Grand Total, and ticks Carton and Pallet', () => {
    const c = ctx();
    vm.runInContext(fn('cargoFlightBlock') + '\n' + fn('cargoSheetHtml'), c);
    c.data = { houseNumber: '4840816782', pieceCount: 6, packageType: 'Mixed', rows: [{ houseNumber: '4840816782', carton: '6' }, { houseNumber: '4840813172', carton: '7' }] };
    const out = vm.runInContext('cargoSheetHtml(data)', c) as string;
    assert.match(out, /90 CTN \/ 6 PLT/);
    assert.match(out, /7 CTN/);
    assert.match(out, /97 CTN \/ 6 PLT/);
    // A House typed by hand without CS units keeps the plain number.
    c.data = { houseNumber: 'H-MANUAL', pieceCount: 5, rows: [{ houseNumber: 'H-MANUAL', carton: '5' }] };
    const plain = vm.runInContext('cargoSheetHtml(data)', c) as string;
    assert.doesNotMatch(plain, /CTN|PLT/);
    assert.match(plain, /<b>5<\/b>/);
});

test('the Thai/English label switch keeps unit lists whole ("รวม 5 CTN / 3 PLT")', () => {
    for (const lang of ['th', 'en']) {
        const c = vm.createContext({ state: { lang } });
        vm.runInContext(fn('localizeText'), c);
        const t = (s: string) => vm.runInContext(`localizeText(${JSON.stringify(s)})`, c);
        assert.equal(t('รวม 5 CTN / 3 PLT'), 'รวม 5 CTN / 3 PLT');
        assert.equal(t('2 งาน · 5 CTN / 3 PLT'), '2 งาน · 5 CTN / 3 PLT');
        assert.equal(t('หน่วย: 90 CTN / 6 PLT'), 'หน่วย: 90 CTN / 6 PLT');
        // Real Thai / English label pairs still switch.
        assert.equal(t('จำนวนสินค้า / Piece Count'), lang === 'th' ? 'จำนวนสินค้า' : 'Piece Count');
        assert.equal(t('รอดำเนินการ / Pending'), lang === 'th' ? 'รอดำเนินการ' : 'Pending');
    }
});
