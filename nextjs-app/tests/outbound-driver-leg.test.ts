import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const leg = require('../src/server/outbound-driver-leg.cjs');
const users = [
  { id: 'd1', role: 'Driver', name: 'คนขับ ทดสอบ หนึ่ง', code: 'SIT_DRV_01', vehiclePlate: '70-1234', status: 'Active' },
  { id: 'd2', role: 'Driver', name: 'คนขับ ทดสอบ สอง', code: 'SIT_DRV_02', vehiclePlate: '71-2234', status: 'Active' },
  { id: 'd3', role: 'Driver', name: 'ซ้ำ', code: 'X3', vehiclePlate: '72-0001', status: 'Active' },
  { id: 'd4', role: 'Driver', name: 'ซ้ำ', code: 'X4', vehiclePlate: '72-0002', status: 'Active' },
  { id: 'd5', role: 'Driver', name: 'ออกแล้ว', code: 'X5', status: 'Inactive' },
  { id: 'w1', role: 'WH_Staff', name: 'คนขับ ทดสอบ หนึ่ง', status: 'Active' },
];

test('the typed driver name, code or plate links exactly one active Driver account', () => {
  assert.equal(leg.resolveDriver(users, { name: '  คนขับ  ทดสอบ หนึ่ง ' }), 'd1');
  assert.equal(leg.resolveDriver(users, { name: 'sit_drv_02' }), 'd2');
  assert.equal(leg.resolveDriver(users, { name: 'ไม่มีคนนี้', plate: '71 2234' }), 'd2', 'plate is the fallback');
  assert.equal(leg.resolveDriver(users, { name: 'ซ้ำ' }), '', 'two accounts with one name: no guess');
  assert.equal(leg.resolveDriver(users, { name: 'ซ้ำ', plate: '72-0002' }), 'd4', 'the plate settles a shared name');
  assert.equal(leg.resolveDriver(users, { name: 'ออกแล้ว' }), '', 'inactive accounts are skipped');
  assert.equal(leg.resolveDriver(users, {}), '');
  const job = { outboundDriverId: 'd1', aotDriverName: 'คนขับ ทดสอบ หนึ่ง' };
  assert.equal(leg.linkFor(users, job, {}), 'd1', 'nothing typed keeps the link');
  assert.equal(leg.linkFor(users, job, { driverName: 'คนขับ ทดสอบ สอง' }), 'd2', 'a new name re-links');
});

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
  assert.throws(() => leg.record(db, d1, { houseNumber: 'H1', event: 'depart' }, 'T1'), /โหลดเสร็จ/);
  db.jobs.filter(j => j.outboundDriverId === 'd1').forEach(j => { j.goodsLoadedAt = '2026-12-19T02:00:00Z'; });
  assert.throws(() => leg.record(db, d2, { houseNumber: 'H1', event: 'depart' }, 'T1'), (e: { statusCode: number }) => e.statusCode === 403);
  assert.throws(() => leg.record(db, d1, { houseNumber: 'H1', event: 'arrive' }, 'T1'), /ออกรถจาก WH3/);
  assert.throws(() => leg.record(db, d1, { houseNumber: 'H1', event: 'bogus' }, 'T1'), (e: { statusCode: number }) => e.statusCode === 400);
  const r = leg.record(db, d1, { houseNumber: 'H2', event: 'depart', gpsLat: 13.7, gpsLon: 100.7 }, '2026-12-19T02:10:00Z');
  assert.equal(r.idempotent, false);
  assert.deepEqual(db.jobs.filter(j => j.outboundDriverId === 'd1').map(j => j.driverDepartedWh3At), ['2026-12-19T02:10:00Z', '2026-12-19T02:10:00Z']);
  assert.equal(db.jobs[0].driverLegEvents?.[0]?.lat, 13.7);
  assert.equal(db.jobs[2].driverDepartedWh3At, undefined, 'another truck is untouched');
  assert.equal(leg.record(db, d1, { houseNumber: 'H1', event: 'depart' }, 'T9').idempotent, true);
  leg.record(db, d1, { houseNumber: 'H1', event: 'arrive' }, '2026-12-19T03:00:00Z');
  leg.record(db, d1, { houseNumber: 'H1', event: 'docs' }, '2026-12-19T06:00:00Z');
  runs = leg.runsFor(db, 'd1', Date.parse('2026-12-19T07:00:00Z'));
  assert.equal(runs[0].next, 'done');
  assert.equal(leg.runsFor(db, 'd1', Date.parse('2026-12-23T07:00:00Z')).length, 0, 'finished runs drop off after 3 days');
  assert.equal(leg.runsFor(db, 'd2')[0].next, 'wait-load');
});

test('the server, the driver phone and the WH3/Terminal steps are wired up', () => {
  const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
  const wizard = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');
  assert.equal((api.match(/outboundDriverId: outboundDriverLeg\.linkFor\(db\.users, job, payload\)/g) || []).length, 2, 'AOT booking and Cargo Transfer both link the driver');
  assert.match(api, /req\.method === "GET" && pathname === "\/api\/outbound\/driver-leg"/);
  assert.match(api, /req\.method === "POST" && pathname === "\/api\/outbound\/driver-leg"/);
  assert.match(html, /id="foOutboundLegCard" hidden/);
  assert.match(mobile, /renderDriverOutboundLeg\(false\);\n\s+const rec = foMyRecordToday\(\);/);
  for (const label of ['ออกรถจาก WH3 แล้ว', 'ถึง Terminal แล้ว', 'ส่งเอกสารกลับ WH3 แล้ว']) assert.ok(mobile.includes(label), label);
  assert.match(wizard, /คนขับแจ้งถึง Terminal/);
  assert.match(wizard, /เชื่อมบัญชีคนขับแล้ว/);
});
