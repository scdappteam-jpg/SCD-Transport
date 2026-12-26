import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const leg = require('../src/server/outbound-driver-leg.cjs');
const users = [
  { id: 'd1', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ทดสอบ หนึ่ง', code: 'SIT_DRV_01', vehiclePlate: '70-1234', status: 'Active' },
  { id: 'd2', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ทดสอบ สอง', code: 'SIT_DRV_02', vehiclePlate: '71-2234', status: 'Active' },
  { id: 'd3', role: 'Driver', driverGroup: 'Warehouse', name: 'ซ้ำ', code: 'X3', vehiclePlate: '72-0001', status: 'Active' },
  { id: 'd4', role: 'Driver', driverGroup: 'Warehouse', name: 'ซ้ำ', code: 'X4', vehiclePlate: '72-0002', status: 'Active' },
  { id: 'd5', role: 'Driver', driverGroup: 'Warehouse', name: 'ออกแล้ว', code: 'X5', status: 'Inactive' },
  { id: 'w1', role: 'WH_Staff', name: 'คนขับ ทดสอบ หนึ่ง', status: 'Active' },
  { id: 't1', role: 'Driver', name: 'คนขับ ขารับเข้า', code: 'SIT_DRV_09', vehiclePlate: '73-0009', status: 'Active' },
];

test('the typed driver name, code or plate links exactly one active Driver account', () => {
  assert.equal(leg.resolveDriver(users, { name: '  คนขับ  ทดสอบ หนึ่ง ' }), 'd1');
  assert.equal(leg.resolveDriver(users, { name: 'sit_drv_02' }), 'd2');
  assert.equal(leg.resolveDriver(users, { name: 'ไม่มีคนนี้', plate: '71 2234' }), 'd2', 'plate is the fallback');
  assert.equal(leg.resolveDriver(users, { name: 'ซ้ำ' }), '', 'two accounts with one name: no guess');
  assert.equal(leg.resolveDriver(users, { name: 'ซ้ำ', plate: '72-0002' }), 'd4', 'the plate settles a shared name');
  assert.equal(leg.resolveDriver(users, { name: 'ออกแล้ว' }), '', 'inactive accounts are skipped');
  assert.equal(leg.resolveDriver(users, {}), '');
  assert.equal(leg.resolveDriver(users, { name: 'คนขับ ขารับเข้า', plate: '73-0009' }), '', 'Transport-Drivers (inbound) are never linked to outbound');
  const job = { outboundDriverId: 'd1', aotDriverName: 'คนขับ ทดสอบ หนึ่ง' };
  assert.equal(leg.linkFor(users, job, {}), 'd1', 'nothing typed keeps the link');
  assert.equal(leg.linkFor(users, job, { driverName: 'คนขับ ทดสอบ สอง' }), 'd2', 'a new name re-links');
});

const jpg = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73]).toString('base64');
const saved: string[] = [];
const rec = (db: object, actor: object, payload: object, at: string) => leg.record(db, actor, { photos: [{ base64: jpg, mimeType: 'image/jpeg' }], ...payload }, at,
  (job: { houseNumber: string }, type: string, files: unknown[]) => saved.push(`${job.houseNumber} ${type} x${files.length}`));
type J = Record<string, unknown> & { outboundDriverId?: string, goodsLoadedAt?: string, driverDepartedWh3At?: string, driverLegEvents?: { lat?: number }[] };
const truck = (): { users: typeof users, jobs: J[] } => ({ users, jobs: ( ['H2', 'H1'].map(h => ({ houseNumber: h, status: 'AOTQueueApproved', aotApprovedAt: '2026-12-19T01:00:00Z', outboundDriverId: 'd1',
  cargoTransferGroup: ['H1', 'H2'], terminalDestination: 'TG', aotVehiclePlate: '70-1234' } as J)) as J[]).concat([
  { houseNumber: 'H9', status: 'AOTQueueApproved', aotApprovedAt: '2026-12-19T01:00:00Z', outboundDriverId: 'd2' }]) });

test('one tap covers the whole truck, in order, only for the assigned driver', () => {
  const db = truck(), d1 = users[0], d2 = users[1];
  let runs = leg.runsFor(db, 'd1');
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].houses, ['H1', 'H2']);
  assert.equal(runs[0].next, 'wait-load');
  assert.throws(() => rec(db, d1, { houseNumber: 'H1', event: 'depart' }, 'T1'), /โหลดเสร็จ/);
  db.jobs.filter(j => j.outboundDriverId === 'd1').forEach(j => { j.goodsLoadedAt = '2026-12-19T02:00:00Z'; });
  assert.throws(() => rec(db, d2, { houseNumber: 'H1', event: 'depart' }, 'T1'), (e: { statusCode: number }) => e.statusCode === 403);
  assert.throws(() => rec(db, d1, { houseNumber: 'H1', event: 'arrive' }, 'T1'), /ออกรถจาก WH3/);
  assert.throws(() => rec(db, d1, { houseNumber: 'H1', event: 'bogus' }, 'T1'), (e: { statusCode: number }) => e.statusCode === 400);
  const r = rec(db, d1, { houseNumber: 'H2', event: 'depart', gpsLat: 13.7, gpsLon: 100.7 }, '2026-12-19T02:10:00Z');
  assert.equal(r.idempotent, false);
  assert.deepEqual(db.jobs.filter(j => j.outboundDriverId === 'd1').map(j => j.driverDepartedWh3At), ['2026-12-19T02:10:00Z', '2026-12-19T02:10:00Z']);
  assert.equal(db.jobs[0].driverLegEvents?.[0]?.lat, 13.7);
  assert.equal(db.jobs[2].driverDepartedWh3At, undefined, 'another truck is untouched');
  assert.equal(rec(db, d1, { houseNumber: 'H1', event: 'depart' }, 'T9').idempotent, true);
  rec(db, d1, { houseNumber: 'H1', event: 'arrive' }, '2026-12-19T03:00:00Z');
  assert.throws(() => rec(db, d1, { houseNumber: 'H1', event: 'docs' }, 'T1'), /เปิดประตูลงของ/, 'unloading comes before the documents');
  rec(db, d1, { houseNumber: 'H1', event: 'open' }, '2026-12-19T04:00:00Z');
  rec(db, d1, { houseNumber: 'H1', event: 'unloaded' }, '2026-12-19T05:00:00Z');
  assert.throws(() => rec(db, d1, { houseNumber: 'H1', event: 'docs' }, 'T1'), /เซ็นใบ Cargo/, 'the signed form is photographed before it goes in the basket');
  rec(db, d1, { houseNumber: 'H1', event: 'signed' }, '2026-12-19T05:30:00Z');
  rec(db, d1, { houseNumber: 'H1', event: 'docs' }, '2026-12-19T06:00:00Z');
  runs = leg.runsFor(db, 'd1', Date.parse('2026-12-19T07:00:00Z'));
  assert.equal(runs[0].next, 'done');
  assert.equal(leg.runsFor(db, 'd1', Date.parse('2026-12-23T07:00:00Z')).length, 0, 'finished runs drop off after 3 days');
  assert.equal(leg.runsFor(db, 'd2')[0].next, 'wait-load');
});

test('every step needs a photo, several are allowed, and each House on the truck gets them', () => {
  const db = truck(), d1 = users[0]; db.jobs.forEach(j => { j.goodsLoadedAt = '2026-12-19T02:00:00Z'; });
  const before = structuredClone(db), depart = { houseNumber: 'H1', event: 'depart' }, one = { base64: jpg, mimeType: 'image/jpeg' };
  saved.length = 0;
  for (const photos of [undefined, [], [{ base64: '' }]]) assert.throws(() => rec(db, d1, { ...depart, photos }, 'T'), /อย่างน้อย 1 รูป/);
  assert.throws(() => rec(db, d1, { ...depart, photos: [one, { base64: Buffer.from('text').toString('base64'), mimeType: 'image/jpeg' }] }, 'T'), /ไฟล์/);
  assert.throws(() => rec(db, d1, { ...depart, photos: Array(11).fill(one) }, 'T'), /ไม่เกิน 10/);
  assert.deepEqual([db, saved], [before, []], 'a refused tap saves nothing');
  rec(db, d1, { ...depart, photos: [one, one] }, '2026-12-19T02:10:00Z');
  assert.deepEqual([...saved].sort(), ['H1 DriverDepartPhoto x2', 'H2 DriverDepartPhoto x2']);
  rec(db, d1, { ...depart, photos: [one] }, 'later');
  assert.equal(saved.length, 2, 'a repeated tap does not store the photos again');
  assert.equal(leg.next({ loadedAt: 'x', depart: 'x', arrive: 'x', docs: 'x' }), 'done', 'runs finished under the old three steps stay finished');
  const photos = readFileSync(new URL('../src/server/job-photos.cjs', import.meta.url), 'utf8');
  for (const e of Object.values(leg.EVENTS) as { fileType: string }[]) assert.ok(photos.includes(e.fileType + ':'), e.fileType);
});

test('one tap and one set of photos cover several separately issued Houses', () => {
  const at = '2026-12-19T02:00:00Z', base = { status: 'GoodsLoaded', aotApprovedAt: at, goodsLoadedAt: at };
  const db = { users, jobs: [{ ...base, houseNumber: 'A', outboundDriverId: 'd1' }, { ...base, houseNumber: 'B', outboundDriverId: 'd1' }, { ...base, houseNumber: 'C', outboundDriverId: 'd1' }, { ...base, houseNumber: 'X', outboundDriverId: 'd2' }] as J[] };
  const before = structuredClone(db);
  saved.length = 0;
  assert.throws(() => rec(db, users[0], { houseNumbers: ['A', 'X'], event: 'depart' }, at), /X ไม่ได้มอบให้คุณขับ/);
  assert.throws(() => rec(db, users[0], { houseNumbers: ['A', 'nope'], event: 'depart' }, at), /nope/);
  assert.deepEqual([db, saved], [before, []], 'one wrong House refuses the whole tap');
  assert.deepEqual(rec(db, users[0], { houseNumbers: ['A', 'B', 'A'], event: 'depart' }, at).jobs.map((j: J) => j.houseNumber), ['A', 'B']);
  assert.deepEqual(saved, ['A DriverDepartPhoto x1', 'B DriverDepartPhoto x1']);
  assert.throws(() => rec(db, users[0], { houseNumbers: ['A', 'C'], event: 'arrive' }, at), /ออกรถจาก WH3/, 'the House left behind has not departed');
});

test('the server, the driver phone and the WH3/Terminal steps are wired up', () => {
  const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
  const wizard = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');
  assert.equal((api.match(/outboundDriverId: (?:pickedDriver \? pickedDriver\.id : )?outboundDriverLeg\.linkFor\(db\.users, job, payload\)/g) || []).length, 2, 'AOT booking and Cargo Transfer both link the driver');
  assert.match(api, /req\.method === "GET" && pathname === "\/api\/outbound\/driver-leg"/);
  assert.match(api, /req\.method === "POST" && pathname === "\/api\/outbound\/driver-leg"/);
  assert.match(html, /id="foOutboundLegCard" hidden/);
  assert.match(mobile, /renderDriverOutboundLeg\(false\);\n\s+const rec = foMyRecordToday\(\);/);
  for (const label of ['ออกรถจาก WH3 แล้ว', 'ถึงทางเข้า Terminal แล้ว', 'ถึงจุดลงของ เปิดประตูแล้ว', 'ลงของเสร็จแล้ว', 'Terminal เซ็นใบ Cargo แล้ว', 'ใส่ตะกร้าแล้ว จบงาน', 'รับของ Reject แล้ว กลับ WH3']) assert.ok(mobile.includes(label), label);
  assert.match(wizard, /คนขับแจ้งถึง Terminal/);
  assert.match(wizard, /เชื่อมบัญชีคนขับแล้ว/);
});

test('the driver phone looks for new outbound jobs while the home screen stays open', () => {
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /setInterval\(refreshDriverOutboundLeg, 30e3\)/);
  assert.match(mobile, /addEventListener\("visibilitychange", refreshDriverOutboundLeg\)/);
  assert.match(mobile, /outboundLegState\.userId !== userId/);
});

test('two driver groups: Transport does inbound pickup, Warehouse does outbound', () => {
  const group = require('../src/server/driver-group.cjs');
  assert.equal(group.groupOf({ role: 'Driver' }), 'Transport', 'accounts saved before the group existed are Transport');
  assert.equal(group.groupOf({ role: 'Driver', driverGroup: 'Warehouse' }), 'Warehouse');
  assert.equal(group.groupOf({ role: 'WH_Staff', driverGroup: 'Warehouse' }), '');
  const dispatch = require('../src/server/cs-dispatch.cjs');
  const db = { users: [{ id: 'w', role: 'Driver', driverGroup: 'Warehouse', vehiclePlate: '70-1', status: 'Active' }, { id: 't', role: 'Driver', vehiclePlate: '71-1', status: 'Active' }] };
  assert.throws(() => dispatch.assignment(db, { driverId: 'w' }), /Warehouse/);
  assert.equal(dispatch.assignment(db, { driverId: 't' }).driverId, 't');
  const tests = require('../src/server/test-accounts.cjs');
  const tdb: { users: Record<string, unknown>[] } = { users: [] };
  const made = tests.create(tdb, { actor: { id: 'a', role: 'Admin' }, role: 'Driver_Warehouse', count: 2, pin: '480135', at: '2026-12-19T00:00:00Z' });
  assert.deepEqual(made.map((a: { code: string }) => a.code), ['SIT_WDRV_01', 'SIT_WDRV_02']);
  assert.deepEqual(tdb.users.map(u => [u.role, u.driverGroup]), [['Driver', 'Warehouse'], ['Driver', 'Warehouse']], 'role code stays Driver');
  assert.equal(tests.create(tdb, { actor: { id: 'a', role: 'Admin' }, role: 'Driver', count: 1, pin: '480135', at: '2026-12-19T00:00:00Z' })[0].driverGroup, 'Transport');
  const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
  assert.match(api, /driverGroup: payload\.role === "Driver" \? \(payload\.driverGroup/);
  assert.match(html, /id="staffDriverGroup"/);
  assert.match(app, /function driverUsers\(\) \{\n\s+return [^\n]*!isWarehouseDriver\(user\)/);
  assert.match(app, /function assignableUsers\(\) \{\n\s+return [^\n]*!isWarehouseDriver\(user\)/);
  assert.match(app, /const users = warehouseDriverUsers\(\);\n\s+const cur = sel\.value \|\| state\.outboundDriverId;/);
});

test('outbound jobs are on the "งานของฉัน" screen, Home only links to them', () => {
  const read = (name: string) => readFileSync(new URL('../public/legacy/' + name, import.meta.url), 'utf8');
  const html = read('mobile.html'), mobile = read('mobile.js'), wizard = read('driver-wizard.js');
  const home = html.slice(html.indexOf('id="mnav-home"'), html.indexOf('</section>', html.indexOf('id="mnav-home"')));
  const pickup = html.slice(html.indexOf('id="tab-pickup"'), html.indexOf('</section>', html.indexOf('id="tab-pickup"')));
  assert.match(pickup, /id="foOutboundLegCard" hidden/);
  assert.doesNotMatch(home, /id="foOutboundLegCard"/);
  assert.match(home, /id="foOutboundLegLink" hidden/);
  assert.match(mobile, /if \(nav === "work"\) renderDriverOutboundLeg\(false\);/);
  assert.match(mobile, /foState\.nav === "home" \|\| foState\.nav === "work"\) renderDriverOutboundLeg\(true\)/);
  assert.match(wizard, /#tab-pickup>:not\(#dwRoot\):not\(#foOutboundLegCard\)\{display:none!important\}/, 'the pickup steps do not hide the card');
  assert.doesNotMatch(wizard, /CS ยืนยันและออกใบ Cargo/, 'CS no longer approves jobs');
});
