import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const qc = require('../src/server/outbound-qc.cjs');
const reject = require('../src/server/terminal-reject.cjs');
const guards = require('../src/server/shipping-guards.cjs');
const docs = require('../src/server/outbound-documents.cjs');
const leg = require('../src/server/outbound-driver-leg.cjs');
const wizard = require('../public/legacy/outbound-wizard.js');

type Job = Record<string, unknown> & { houseNumber: string, terminalReject?: Record<string, unknown>, outboundQc?: Record<string, unknown>, outboundRounds?: Record<string, unknown>[] };
const T = '2026-12-26T03:00:00.000Z';
const jpg = { base64: Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]).toString('base64'), mimeType: 'image/jpeg' };
const counts = { CTN: 3, PLT: 0 };
const job = (over = {}): Job => ({
    houseNumber: '9900000001', csConfirmed: true, status: 'ReadyForTerminal', trackType: 'Single', packageCounts: counts, pieceCount: 3, packageType: 'CTN',
    inboundReceipt: { counts, revision: 1, confirmedAt: T, confirmedBy: 'w1' }, tagInspection: { taggedBy: 'w1' }, qaApproval: { approvedBy: 'w2' }, inboundClosedAt: T,
    locationId: 'A-01', warehouseLocation: 'A-01', outboundFoundAt: T, mawbNumber: '217-1', flightNo: 'TG1', terminalDestination: 'TG', ...over
});
const database = (...jobs: Job[]) => ({
    jobs, activityLogs: [{ houseNumber: jobs[0].houseNumber, activityType: 'TwinScan', userId: 'w4' }, { houseNumber: 'OTHER', activityType: 'TwinScan', userId: 'w3' }],
    locations: [{ id: 'A-01', status: 'Available', currentHouseId: '' }, { id: 'B-02', status: 'Occupied', currentHouseId: 'X' }] as Record<string, unknown>[],
    users: [{ id: 'd1', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ก', status: 'Active' }, { id: 'd2', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ข', status: 'Active' }]
});
const wh = (id: string) => ({ id, role: 'WH_Staff', name: id });
const check = { scannedHouse: '9900000001', pieces: 3, passed: true, photos: [jpg] };
const code = (n: number) => (e: { statusCode: number }) => e.statusCode === n;

test('outbound QC: only WH staff who did no inbound work on the House, and loading waits for it', () => {
    const j = job(), db = database(j);
    guards.pick(db, j); Object.assign(j, { outboundPickedAt: T, aotApprovedAt: T, cargoTransferIssuedAt: T });
    for (const p of [{ phase: 'wh3-load-start' }, { arrived: false }]) assert.throws(() => guards.load(j, p), /QC ขาออก/);
    guards.load(j, { phase: 'queue' });
    let photos = 0; const save = (who: object, over = {}) => qc.save(db, j, who, { ...check, ...over }, T, (f: unknown[]) => { photos += f.length; });
    for (const id of ['w1', 'w2', 'w4']) assert.throws(() => save(wh(id)), /ทำขาเข้า/, id);
    assert.throws(() => save({ id: 't', role: 'Terminal' }), code(403));
    assert.throws(() => save(wh('w3'), { scannedHouse: '9900000009' }), /ไม่ตรง/);
    assert.throws(() => save(wh('w3'), { pieces: 2 }), /รับเข้าไว้ 3/);
    assert.throws(() => save(wh('w3'), { photos: [] }), /ถ่ายรูป/);
    assert.throws(() => save(wh('w3'), { passed: false }), /เหตุผล/);
    assert.equal(photos, 0, 'a refused check stores nothing');
    save(wh('w3'), { passed: false, pieces: 2, note: 'กล่องหาย 1 ใบ' });
    assert.throws(() => guards.load(j, { phase: 'wh3-load-start' }), /กล่องหาย/);
    save(wh('w3'));
    guards.load(j, { phase: 'wh3-load-start' }); guards.load(j, { arrived: false });
    assert.equal(save(wh('w3')).replayed, true);
    j.goodsLoadedAt = T;
    assert.throws(() => guards.pick(db, j), code(409));
});

test('a House already picked before this step is not held up; a second tap on picking keeps the QC', () => {
    const old = job({ outboundPickedAt: T, aotApprovedAt: T }), db = database(old);
    guards.pick(db, old);
    guards.load(old, { phase: 'wh3-load-start' });
    assert.equal(wizard.stepFor({ ...old, eiApproved: true, wh3PreDispatchReady: true, aotBookedAt: T }), 'load');
    const j = job(); guards.pick(db, j); j.outboundPickedAt = T; j.outboundQc = { passed: true };
    guards.pick(db, j); assert.deepEqual(j.outboundQc, { passed: true });
});

test('the phone shows the QC to someone else, not to whoever did the inbound work', () => {
    const j = { outboundQcInboundWork: { w1: ['ติดแท็ก'] } };
    assert.equal(wizard.myTurn(j, 'oqc', 'WH_Staff', 'w1'), false);
    assert.equal(wizard.myTurn(j, 'oqc', 'WH_Staff', 'w3'), true);
    assert.equal(wizard.myTurn(j, 'oqc', 'Terminal', 't'), false);
});

test('only the Cargo form, the Permit and (when needed) Lithium are required', () => {
    assert.deepEqual(docs.wh3Required({}), ['permit']);
    assert.deepEqual(docs.terminalRequired({ productType: 'WD drives' }), ['cargo_transfer', 'permit']);
    assert.deepEqual(docs.wh3Required({ requiresLithiumDocs: true }), ['permit', 'lithium_document']);
    assert.equal(docs.terminalMissing({ productType: 'Lithium battery' }, ['cargo_transfer', 'permit']), 'ใบ Lithium');
    assert.equal(docs.terminalMissing({}, ['cargo_transfer', 'permit']), '');
});

test('reject: Terminal sends the document, WH3 prints, the driver collects, WH3 stores it and it can go out again', () => {
    const j = job({ outboundPickedAt: T, eiApproved: true, wh3PreDispatchReady: true, aotBookedAt: T, aotApprovedAt: T, documentValidated: true, goodsLoadedAt: T, terminalArrivedAt: T, weighEndedAt: T, status: 'XRayHold', xrayStatus: 'Hold', outboundDriverId: 'd1', cargoSignedAt: T, stepTracking: { outbound_terminal: {}, inbound_receive: {} } });
    const db = database(j), stored: string[] = [];
    const act = (who: object, p: object) => reject.act(db, who, j, p, T, (type: string, files: unknown[]) => { stored.push(type); return files.map(() => ({ fileId: 'F', url: '/storage/f.jpg', mimeType: 'image/jpeg' })); });
    const terminal = { id: 't1', role: 'Terminal' }, d1 = { id: 'd1', role: 'Driver' }, d2 = { id: 'd2', role: 'Driver' };
    assert.throws(() => act(wh('w3'), { action: 'report', reason: 'Damaged', files: [jpg] }), code(403));
    assert.throws(() => act(terminal, { action: 'report', reason: 'Damaged' }), /เอกสาร Reject/);
    assert.throws(() => act(terminal, { action: 'constructor' }), code(400));
    assert.match(act(terminal, { action: 'report', reason: 'Damaged', files: [jpg] }).alert, /9900000001/);
    assert.equal(j.status, 'ReturnInProgress'); assert.equal(wizard.stepFor(j), 'rprint');
    act(terminal, { action: 'cancel' }); assert.equal(j.status, 'XRayHold'); assert.equal(wizard.stepFor(j), 'xray');
    act(terminal, { action: 'report', reason: 'Damaged', files: [jpg] });
    assert.throws(() => guards.xray(j, { passed: true }), /Reject/, 'no Terminal work on a rejected House');
    assert.throws(() => act(d1, { action: 'collected', files: [jpg] }), /พิมพ์เอกสาร/);
    assert.throws(() => act(wh('w3'), { action: 'printed', driverId: 'nobody' }), code(422));
    act(wh('w3'), { action: 'printed', driverId: 'd2' });
    assert.equal(wizard.stepFor(j), 'rdriver');
    assert.deepEqual([reject.forDriver(db, 'd1').length, reject.forDriver(db, 'd2')[0].house], [0, '9900000001']);
    assert.throws(() => act(d1, { action: 'collected', files: [jpg] }), code(403));
    assert.throws(() => act(d2, { action: 'collected' }), code(422));
    assert.throws(() => act(wh('w3'), { action: 'stored', locationId: 'A-01' }), /รอคนขับ/);
    act(d2, { action: 'collected', files: [jpg] });
    assert.equal(reject.forDriver(db, 'd2').length, 0); assert.equal(wizard.stepFor(j), 'rstore');
    const before = structuredClone(j);
    assert.throws(() => act(wh('w3'), { action: 'stored', locationId: 'B-02', note: 'กล่องบุบ 1 ใบ' }), /House อื่น/);
    for (const note of [undefined, '  ', 'ok']) assert.throws(() => act(wh('w3'), { action: 'stored', locationId: 'A-01', note }), /หมายเหตุ/);
    assert.throws(() => act(wh('w3'), { action: 'stored', note: 'กล่องบุบ 1 ใบ' }), /Location/);
    assert.deepEqual(j, before, 'a refused Location or a missing remark changes nothing');
    const kept = act(wh('w3'), { action: 'stored', locationId: 'A-01', note: ' กล่องบุบ 1 ใบ ' });
    assert.match(kept.alert, /9900000001.*A-01.*กล่องบุบ 1 ใบ/);
    assert.deepEqual([j.terminalReject?.storedNote, j.terminalReject?.storedLocation], ['กล่องบุบ 1 ใบ', 'A-01']);
    assert.match(wizard.notice(j, 'locate', [j]), /ตีกลับจาก Terminal.*กล่องบุบ 1 ใบ/);
    assert.equal(db.locations[0].currentHouseId, '9900000001');
    assert.deepEqual([j.goodsLoadedAt, j.terminalArrivedAt, j.xrayStatus, j.outboundDriverId, j.status], [undefined, undefined, undefined, undefined, 'Stored']);
    assert.deepEqual(Object.keys(j.stepTracking as object), ['inbound_receive']);
    assert.equal(j.outboundRounds?.[0].xrayStatus, 'Hold', 'the rejected round is kept');
    assert.equal(wizard.stepFor(j), 'locate'); assert.equal(leg.runsFor(db, 'd1').length, 0);
    guards.pick(db, j);
    assert.equal(j.terminalReject, undefined); assert.equal(j.outboundQcRequired, true, 'the new trip needs its own QC');
    assert.deepEqual(stored, ['TerminalRejectDocument', 'TerminalRejectDocument', 'TerminalRejectCollected']);
});

test('the rest of the Master closes at the Terminal without the rejected House', () => {
    const ready = { terminalArrivedAt: T, weighEndedAt: T, terminalWeight: '5', terminalDimension: '1x1x1', xrayStatus: 'Passed', status: 'XRayPassed' };
    const a = job(ready), b = job({ houseNumber: '9900000002', terminalArrivedAt: T, terminalReject: { reportedAt: T } }), db = database(a, b);
    assert.deepEqual(guards.loading(db, a, { imageBase64: jpg.base64, mimeType: jpg.mimeType }).map((x: Job) => x.houseNumber), ['9900000001']);
    assert.throws(() => guards.loading(db, b, { imageBase64: jpg.base64, mimeType: jpg.mimeType }), /Reject/);
    assert.equal(wizard.blocker({ ...a, mawbNumber: '217-1' }, 'close', [a, b]), '');
});

test('goods that reached the Terminal cannot use the older return form, which asks for no Location or remark', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    const route = api.slice(api.indexOf('pathname === "/api/outbound/return"'), api.indexOf('pathname === "/api/outbound/validate"'));
    const guard = route.indexOf('if (job.terminalArrivedAt || terminalReject.open(job)) return sendJson(res, 409');
    assert.ok(guard > 0 && guard < route.indexOf('updateTrackedStep'));
    const phone = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');
    assert.match(phone, /id: 'rejStoreNote'/);
    assert.match(phone, /\(j && j\.terminalArrivedAt\)/);
});
