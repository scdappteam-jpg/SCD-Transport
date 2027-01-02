import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const start = require('../src/server/start-at-wh3.cjs');
const integrity = require('../src/server/workflow-integrity.cjs');
const warehouse = require('../src/server/warehouse-inbound.cjs');
const attachments = require('../src/server/inbound-attachments.cjs');
const dispatch = require('../src/server/cs-dispatch.cjs');
const importWatch = require('../src/server/import-watch.cjs');
const receipts = require('../public/legacy/receipt-core/index.js');
const wizard = require('../public/legacy/wh-receive-wizard.js');
const card = require('../public/legacy/wh3-start.js');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const AT = '2027-01-02T03:00:00.000Z', LATER = '2027-01-02T03:10:00.000Z';
const admin = { id: 'a', name: 'Admin', role: 'Admin' }, wh = { id: 'w', name: 'WH', role: 'WH_Staff' };
type Row = Record<string, unknown>;
const house = (houseNumber: string, patch: Row = {}): Row => ({ houseNumber, mawbNumber: '999-11111111', customerName: 'TEST A', status: 'Pending', packageType: 'CTN', pieceCount: 5, csConfirmed: false, ...patch });
const fixture = (...jobs: Row[]): { jobs: Row[]; workflowStart?: Row; users: Row[] } => ({ jobs, users: [{ id: 'd1', role: 'Driver', name: 'D', vehiclePlate: '11' }] });
const opened = (...jobs: Row[]) => { const db = fixture(...jobs); start.setEnabled(db, admin, true, AT); return db; };
const arrive = (db: unknown, ...houses: string[]) => start.arrive(db, wh, { houses: houses.map(houseNumber => ({ houseNumber })) }, AT);

test('off by default: nothing changes until Admin turns it on', () => {
    const db = fixture(house('H1'));
    assert.equal(start.enabled(db), false);
    assert.throws(() => arrive(db, 'H1'), /ปิดอยู่/);
    assert.doesNotThrow(() => start.assertPickupOpen(db, { driverId: 'd1' }));
    assert.throws(() => start.setEnabled(db, { id: 'x', role: 'WH3_TeamLeader' }, true, AT), /Admin/);
    assert.throws(() => start.setEnabled(db, admin, 'yes', AT), /เปิดหรือปิด/);
    assert.equal(db.jobs[0].csConfirmed, false);
});

test('turning it on frees goods already in WH3 from the CS step, not rejected ones, and can be undone', () => {
    const db = fixture(house('IN', { arrivedWh3At: AT, status: 'Stored' }), house('NO', { arrivedWh3At: AT, csRejected: true }), house('OUT'));
    assert.equal(start.setEnabled(db, admin, true, AT).passed, 1);
    assert.deepEqual(db.jobs.map(job => job.csConfirmed), [true, false, false]);
    assert.equal(start.setEnabled(db, admin, false, LATER).enabled, false);
    assert.equal(db.jobs[0].csConfirmed, true, 'goods in the warehouse keep going');
});

test('goods that arrived go from Pending to a complete receipt without CS or a pickup driver', () => {
    const db = opened(house('H1', { driverId: 'd1', vehiclePlate: '11', cargoIssuedAt: AT, status: 'Assigned' }));
    arrive(db, 'H1');
    const job = db.jobs[0];
    assert.deepEqual([job.csConfirmed, job.status, job.arrivedWh3At, job.driverId], [true, 'AwaitingReleaseDocument', AT, '']);
    assert.equal((job.pickupPlanBeforeWh3Start as Row).driverId, 'd1');
    // The release document is still required, attached by WH3.
    assert.throws(() => integrity.inbound(job, 'documents'), /ใบตรวจปล่อย/);
    assert.equal(wizard.blocker(job, 'docs'), '');
    assert.doesNotThrow(() => integrity.inbound(job, 'attach'));
    attachments.attach(job, { kind: 'release', files: [{}] }, 'w', () => 1, AT);
    attachments.attach(job, { kind: 'release', files: [{}] }, 'w', () => 1, LATER);
    assert.deepEqual([job.releaseDocumentReceivedAt, job.releaseDocumentPhotoCount, job.status], [AT, 2, 'ReceivedAtWH3']);
    assert.doesNotThrow(() => integrity.inbound(job, 'documents'));
    Object.assign(job, { inboundDocStatus: 'Found', inboundDocumentCheckedAt: AT, inboundOpenedAt: LATER });
    assert.doesNotThrow(() => warehouse.assertUnloaded(job));
    assert.doesNotThrow(() => integrity.inbound(job, 'receipt'));
    assert.equal(receipts.receivingReady(job), true);
    assert.equal(attachments.pickupCovered(job), true);
    assert.equal(wizard.pickupCovered(job), true);
});

test('a normal job keeps every old rule while the switch is on', () => {
    const job = house('OLD', { arrivedWh3At: AT, releaseDocumentReceivedAt: AT, inboundDocStatus: 'Found', inboundOpenedAt: LATER, status: 'InboundOpened' });
    assert.throws(() => warehouse.assertUnloaded(job), /ลงสินค้า/);
    assert.equal(receipts.receivingReady(job), false);
    assert.equal(attachments.pickupCovered(job), false);
    assert.throws(() => attachments.attach(job, { kind: 'release', files: [{}] }, 'w', () => 1, AT), /ชนิดเอกสาร/);
    assert.equal(wizard.hintFor(job, wizard.STEPS[4]), wizard.STEPS[4].hint);
});

test('one House that cannot start stops the whole press; pressing twice changes nothing', () => {
    const db = opened(house('OK'), house('ROAD', { status: 'Assigned', routeStartedAt: AT }), house('REJ', { csRejected: true }), house('CAN', { status: 'Cancelled' }), house('IN', { arrivedWh3At: AT, status: 'Stored' }));
    const before = structuredClone(db);
    for (const [bad, message] of [['ROAD', /คนขับเริ่มวิ่ง/], ['REJ', /ปฏิเสธ/], ['CAN', /ยกเลิก/], ['IN', /รับเข้า WH3 แล้ว/], ['NONE', /ไม่พบ/]] as const) assert.throws(() => arrive(db, 'OK', bad), message);
    assert.throws(() => arrive(db), /เลือก House/);
    assert.throws(() => arrive(db, 'OK', 'OK'), /ซ้ำ/);
    assert.throws(() => start.arrive(db, { id: 'd1', role: 'Driver' }, { houses: [{ houseNumber: 'OK' }] }, AT), /ไม่มีสิทธิ์/);
    assert.deepEqual(db, before);
    arrive(db, 'OK');
    const saved = structuredClone(db);
    assert.equal(start.arrive(db, wh, { houses: [{ houseNumber: 'OK' }] }, LATER).started.length, 0);
    assert.deepEqual(db, saved);
});

test('a House on several trucks that never left is received whole; one truck on the road blocks it', () => {
    const db = opened(house('S1', { splitLegs: [{ legId: 'a' }, { legId: 'b' }] }), house('S2', { splitLegs: [{ legId: 'a', routeStartedAt: AT }, { legId: 'b' }] }));
    arrive(db, 'S1');
    assert.equal(db.jobs[0].splitLegs, undefined);
    assert.throws(() => arrive(db, 'S2'), /คนขับเริ่มวิ่ง/);
});

test('a House with no planned count needs the count that arrived', () => {
    const db = opened(house('H1', { pieceCount: '', packageType: '' }));
    assert.throws(() => arrive(db, 'H1'), /จำนวน/);
    for (const counts of [{ PLT: 'x' }, { PLT: 1.5 }, { PLT: 0 }, { BAG: 2 }]) assert.throws(() => start.arrive(db, wh, { houses: [{ houseNumber: 'H1', counts }] }, AT));
    start.arrive(db, wh, { houses: [{ houseNumber: 'H1', counts: { PLT: '2', CTN: '' } }] }, AT);
    assert.deepEqual(receipts.planned(db.jobs[0]), { counts: { PLT: 2 }, known: true });
});

test('a scan finds the House or the whole Master, and says why a House cannot start', () => {
    const db = opened(house('11112222'), house('11113333', { arrivedWh3At: AT }), house('44445555', { mawbNumber: '999-22222222' }), house('99999999', { status: 'Cancelled' }));
    assert.deepEqual(start.search(db, '1111 2222').jobs.map((row: Row) => row.houseNumber), ['11112222']);
    const master = start.search(db, '99911111111');
    assert.deepEqual(master.jobs.map((row: Row) => [row.houseNumber, row.blocked]), [['11112222', ''], ['11113333', 'รับเข้า WH3 แล้ว']]);
    assert.deepEqual(start.search(db, '5555').jobs.map((row: Row) => row.houseNumber), ['44445555']);
    assert.equal(start.search(db, '11').jobs.length, 0);
});

test('no new pickup driver while it is on; a House a driver already has stays theirs', () => {
    const db = opened(house('H1'), house('H2', { driverId: 'd1' }));
    assert.throws(() => dispatch.assignment(db, { houseNumber: 'H1', driverId: 'd1' }), /เริ่มที่ WH3/);
    assert.equal(dispatch.assignment(db, { houseNumber: 'H2', driverId: 'd1' }).driverId, 'd1');
    assert.deepEqual(dispatch.assignment(db, { houseNumber: 'H1' }), {});
});

test('import alerts no longer ask CS to confirm', () => {
    const report = { kind: 'consol', newJobs: [{ houseNumber: 'H1' }], changed: [], missing: [], returned: [] };
    assert.match(importWatch.alerts(report)[0].message, /CS ตรวจและยืนยันงาน/);
    assert.doesNotMatch(importWatch.alerts(report, true)[0].message, /CS/);
});

test('the card sends only ticked Houses and asks for a missing count', () => {
    const rows = [{ houseNumber: 'A', planKnown: true }, { houseNumber: 'B', planKnown: false }, { houseNumber: 'C', planKnown: true, blocked: 'x' }];
    assert.match(card.payload(rows, [], {}).missing, /ติ๊ก/);
    assert.deepEqual(card.payload(rows, ['A', 'C'], {}), { houses: [{ houseNumber: 'A' }], missing: '' });
    assert.match(card.payload(rows, ['B'], {}).missing, /House B/);
    assert.deepEqual(card.payload(rows, ['B'], { B: { PLT: '3' } }).houses, [{ houseNumber: 'B', counts: { PLT: '3', CTN: '' } }]);
});

test('both pages load the card, and the old menus close only while it is on', () => {
    for (const page of ['index', 'mobile']) assert.match(read(`../public/legacy/${page}.html`), /wh3-start\.js\?v=/);
    const app = read('../public/legacy/app.js');
    assert.match(app, /PICKUP_VIEWS = \[ "cs-queue", "grouping" \]/);
    assert.match(app, /allowedWebViews\(role\)\.filter\(view => !viewClosed\(view\)\)/);
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /if \(!csConfirmed && startAtWh3\.enabled\(db\) && startAtWh3\.passCs\(job, now\)\) csConfirmed = true/);
});
