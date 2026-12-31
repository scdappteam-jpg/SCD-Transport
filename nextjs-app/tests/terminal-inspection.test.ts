import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const inspection = require('../src/server/terminal-inspection.cjs');
const card = require('../public/legacy/terminal-inspection.js');
const wizard = require('../public/legacy/outbound-wizard.js');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const AT = '2026-12-31T03:00:00.000Z', DAY = '2026-12-31';
const actor = { id: 'term1', name: 'Terminal One', role: 'Terminal' };
type Row = Record<string, unknown>;
const house = (houseNumber: string, patch: Row = {}): Row => ({ houseNumber, mawbNumber: '999-11111111', customerName: 'TEST A', terminalArrivedAt: AT, status: 'XRayPassed', ...patch });
const fixture = (...jobs: Row[]) => ({ jobs: jobs.length ? jobs : [house('T1'), house('T2')], serviceRecords: [] as Row[] });
type Db = ReturnType<typeof fixture>;
const save = (db: Db, payload: Row, at = AT, job = db.jobs[0], who: Row = actor) => inspection.save(db, job, who, payload, at, DAY);
const ten = { opened: true, scope: 'all', pallets: '10', pricePerPallet: '500' };

test('10 pallets × 500 is saved once for the Master, on every House of it', () => {
    const db = fixture(house('T1'), house('T2', { mawbNumber: '99911111111' }), house('T3', { mawbNumber: '999-22222222' }), house('T4', { status: 'Cancelled' }));
    assert.throws(() => inspection.assertAnswered(db, db.jobs[0]), /เปิดตรวจ/);
    save(db, ten);
    assert.equal(db.serviceRecords.length, 1);
    const [rec] = db.serviceRecords;
    assert.deepEqual([rec.type, rec.amount, rec.palletQty, rec.palletRate, rec.customerName, rec.billed, rec.date], ['inspect', 5000, 10, 500, 'TEST A', false, DAY]);
    assert.doesNotThrow(() => inspection.assertAnswered(db, db.jobs[1]));
    assert.throws(() => inspection.assertAnswered(db, db.jobs[2]), /เปิดตรวจ/, 'another Master is asked on its own');
    assert.equal(db.jobs[3].terminalInspection, undefined);
    assert.equal(save(db, ten, AT, db.jobs[1]).replayed, true);
    save(db, { ...ten, scope: 'some', pallets: 4, pricePerPallet: 500.5 }, '2026-12-31T04:00:00.000Z', db.jobs[1]);
    assert.equal(db.serviceRecords.length, 1, 'changed, never charged twice');
    assert.equal(db.serviceRecords[0].amount, 2002);
});

test('no inspection needs no price, and takes back an unbilled charge', () => {
    const db = fixture();
    save(db, { opened: false }); assert.equal(db.serviceRecords.length, 0); inspection.assertAnswered(db, db.jobs[1]);
    save(db, ten); assert.equal(db.serviceRecords.length, 1);
    save(db, { opened: false }); assert.equal(db.serviceRecords.length, 0);
    save(db, ten); db.serviceRecords[0].billed = true;
    const before = structuredClone(db);
    assert.throws(() => save(db, { opened: false }), /วางบิลแล้ว/); assert.throws(() => save(db, { ...ten, pallets: 9 }), /วางบิลแล้ว/);
    assert.deepEqual(db, before);
    assert.equal(save(db, ten).replayed, true);
});

test('wrong input changes nothing', () => {
    const db = fixture(), before = structuredClone(db);
    for (const bad of [{}, { opened: 'yes' }, { ...ten, scope: '' }, { ...ten, pallets: 0 }, { ...ten, pallets: '1.5' }, { ...ten, pallets: -1 }, { ...ten, pricePerPallet: 0 }, { ...ten, pricePerPallet: 'x' }, { ...ten, pricePerPallet: '1.234' }, { ...ten, customerName: 'SOMEONE' }]) assert.throws(() => save(db, bad), JSON.stringify(bad));
    assert.throws(() => save(db, ten, AT, db.jobs[0], { id: 'w', role: 'WH_Staff' }), /ไม่มีสิทธิ์/);
    assert.deepEqual(db, before);
    assert.throws(() => save(fixture(house('T1', { mawbNumber: '' })), ten), /Master/);
    assert.throws(() => save(fixture(house('T1', { terminalArrivedAt: '' })), ten), /ถึง Terminal/);
});

test('a Master with two customers asks which one pays', () => {
    const db = fixture(house('T1'), house('T2', { customerName: 'TEST B' }));
    assert.throws(() => save(db, ten), /หลายลูกค้า/);
    save(db, { ...ten, customerName: 'TEST B' });
    assert.equal(db.serviceRecords[0].customerName, 'TEST B');
});

test('a House added later takes the answer; a corrected Master number moves the charge', () => {
    const db = fixture(); save(db, ten);
    const late = house('T9'); db.jobs.push(late);
    inspection.inherit(db, late); assert.equal(wizard.stepFor({ ...ready, ...late }), 'close');
    for (const job of db.jobs) job.mawbNumber = '999-33333333';
    assert.throws(() => inspection.assertAnswered(db, db.jobs[0]), /เปิดตรวจ/);
    save(db, ten); assert.equal(db.serviceRecords.length, 1); assert.equal(db.serviceRecords[0].mawbNumber, '999-33333333');
});

const ready = { houseNumber: 'T1', outboundPickedAt: AT, eiApproved: true, wh3PreDispatchReady: true, aotBookedAt: AT, aotApprovedAt: AT, goodsLoadedAt: AT, terminalArrivedAt: AT, documentValidated: true, weighEndedAt: AT, xrayStatus: 'Passed', mawbNumber: '999-11111111' };
test('the phone asks between X-Ray and closing, and shows the total', () => {
    assert.equal(wizard.stepFor(ready), 'inspect');
    assert.equal(wizard.stepFor({ ...ready, terminalInspection: { master: '99911111111', opened: false } }), 'close');
    assert.equal(wizard.stepFor({ ...ready, terminalInspection: { master: '99922222222', opened: false } }), 'inspect');
    assert.match(wizard.blocker({ ...ready, mawbNumber: '' }, 'inspect'), /Master/);
    assert.equal(card.total('10', '1,500.50'), 15005); assert.equal(card.total('', '500'), null);
    assert.equal(card.palletsOf([{ packageCounts: { PLT: 7 } }, { packageCounts: { CTN: 40, pallets: 3 } }]), 10);
    assert.equal(card.problem({ opened: false }), null);
    assert.equal(card.problem({})[1], 'tiYes'); assert.equal(card.problem({ opened: true, scope: 'all', pallets: '10', pricePerPallet: '' })[1], 'tiPrice');
    assert.match(card.describe({ opened: true, scope: 'all', pallets: 10, price: 500, amount: 5000 }), /10 พาเลท × 500 = 5,000 บาท/);
});

test('both pages carry the card and both closing routes check the answer', () => {
    for (const page of ['mobile.html', 'index.html']) {
        const html = read(`../public/legacy/${page}`);
        for (const part of ['id="terminalInspectionBox"', 'id="terminalInspectionBtn"', 'src="terminal-inspection.js?v=']) assert.equal(html.split(part).length, 2, `${page} ${part}`);
    }
    assert.match(read('../src/server/operations-control.cjs'), /terminalInspection\.assertAnswered/);
});

test('the service billing page opens on the whole month, last day included', () => {
    const app = read('../public/legacy/app.js');
    const code = app.slice(app.indexOf('function svcMonthRange()'), app.indexOf('async function renderServiceBilling()'));
    const zone = process.env.TZ;
    process.env.TZ = 'Asia/Bangkok';
    try {
        class Fixed extends Date { constructor(...a: number[]) { if (a.length) super(...(a as [number, number, number])); else super('2026-12-31T03:00:00Z'); } }
        assert.deepEqual(new Function('Date', `${code};return svcMonthRange();`)(Fixed), { from: '2026-12-01', to: '2026-12-31' });
    } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});
