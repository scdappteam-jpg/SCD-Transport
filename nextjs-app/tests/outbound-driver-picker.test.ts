import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const leg = require('../src/server/outbound-driver-leg.cjs');
const wizard = require('../public/legacy/outbound-wizard.js');
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const users = [
  { id: 'w1', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ข', code: 'A1', vehiclePlate: 'P-1', status: 'Active' },
  { id: 'w2', role: 'Driver', driverGroup: 'Warehouse', name: 'คนขับ ก', code: 'A2', status: 'Active' },
  { id: 's1', role: 'Driver', driverGroup: 'Warehouse', name: 'SIT ฝึก', status: 'Active' },
  { id: 'x1', role: 'Driver', driverGroup: 'Warehouse', name: 'ออกแล้ว', status: 'Inactive' },
  { id: 't1', role: 'Driver', driverGroup: 'Transport', name: 'ขารับ', status: 'Active' },
];
type J = Record<string, unknown> & { cargoTransferDocument?: { id: string, driver: string, plate: string } };
const booked = (over: Record<string, unknown> = {}): J => ({ houseNumber: 'T1', status: 'AOTQueueBooked', aotBookedAt: 'b', aotDriverName: 'ขารับ', aotVehiclePlate: 'OLD', outboundDriverId: '', ...over });
const actor = { id: 'lead' };

test('only active Warehouse drivers are offered, test accounts last', () => {
  assert.deepEqual(leg.choices(users).map((d: { id: string }) => d.id), ['w2', 'w1', 's1']);
  assert.equal(leg.picked(users, 'w1').name, 'คนขับ ข');
  for (const id of ['t1', 'x1', 'none']) assert.throws(() => leg.picked(users, id), /เลือกใหม่/);
});

test('the same name sent again keeps the picked driver when two accounts share it', () => {
  const twins = [...users, { ...users[0], id: 'w9' }];
  assert.equal(leg.linkFor(twins, { outboundDriverId: 'w9', aotDriverName: 'คนขับ ข' }, { driverName: 'คนขับ ข', vehiclePlate: 'NEW' }), 'w9');
  assert.equal(leg.linkFor(twins, { outboundDriverId: 'w9', aotDriverName: 'คนขับ ข' }, { driverName: 'คนขับ ก' }), 'w2');
});

test('changing the driver puts the job on the new phone and keeps a record', () => {
  const job = booked({ aotApprovedAt: 'a' }), db = { users, jobs: [job] };
  assert.equal(leg.runsFor(db, 'w1').length, 0);
  const result = leg.changeDriver(db, actor, job, { outboundDriverId: 'w1', vehiclePlate: 'P-1' }, 'now');
  assert.equal(result.reprint, false);
  assert.deepEqual([job.outboundDriverId, job.aotDriverName, job.aotVehiclePlate], ['w1', 'คนขับ ข', 'P-1']);
  assert.deepEqual(job.outboundDriverChanges, [{ at: 'now', by: 'lead', fromDriver: 'ขารับ', fromPlate: 'OLD', driver: 'คนขับ ข', plate: 'P-1' }]);
  assert.equal(leg.runsFor(db, 'w1').length, 1);
});

test('an issued Cargo Transfer changes with every House on it, and no other', () => {
  const doc = (id: string) => ({ id, driver: 'ขารับ', plate: 'OLD' });
  const on = (houseNumber: string, id: string) => booked({ houseNumber, cargoTransferIssuedAt: 'i', cargoTransferDocument: doc(id) });
  const jobs = [on('T1', 'F1'), on('T2', 'F1'), on('T3', 'F2')], db = { users, jobs };
  assert.equal(leg.changeDriver(db, actor, jobs[0], { outboundDriverId: 'w2' }, 'now').reprint, true);
  assert.deepEqual(jobs.map(j => j.cargoTransferDocument!.driver), ['คนขับ ก', 'คนขับ ก', 'ขารับ']);
  assert.deepEqual(jobs.map(j => j.outboundDriverId), ['w2', 'w2', '']);
  jobs[1].goodsLoadedAt = 'x';
  const before = structuredClone(jobs);
  assert.throws(() => leg.changeDriver(db, actor, jobs[0], { outboundDriverId: 'w1' }, 'later'), /ออกจาก WH3 แล้ว/);
  assert.deepEqual(jobs, before);
});

test('a change is refused before booking, with a pickup driver, or with nothing chosen', () => {
  const run = (job: J, payload: object) => () => leg.changeDriver({ users, jobs: [job] }, actor, job, payload, 'now');
  assert.throws(run(booked({ aotBookedAt: '' }), { outboundDriverId: 'w1' }), /จองคิว/);
  assert.throws(run(booked(), { outboundDriverId: 't1' }), /เลือกใหม่/);
  assert.throws(run(booked(), {}), /เลือกคนขับ/);
  const outside = booked();
  run(outside, { driverName: 'รถร่วม' })();
  assert.deepEqual([outside.aotDriverName, outside.outboundDriverId], ['รถร่วม', '']);
});

test('the phone offers the change from approval until the goods leave, to those who book', () => {
  const can = wizard.canChangeDriver;
  assert.equal(can(booked(), 'approve', 'WH3_TeamLeader'), true);
  assert.equal(can(booked(), 'load', 'Admin'), true);
  assert.equal(can(booked(), 'load', 'WH_Staff'), false);
  assert.equal(can(booked({ goodsLoadedAt: 'x' }), 'load', 'Admin'), false);
  assert.equal(can(booked(), 'arrive', 'Admin'), false);
});

test('the pickup driver is no longer filled in as the outbound driver', () => {
  assert.doesNotMatch(read('public/legacy/mobile.js'), /prefillFromJob\("aot(DriverName|VehiclePlate)"/);
  assert.doesNotMatch(read('public/legacy/outbound-wizard.js'), /ctfDriver: j\.aotDriverName \|\| j\.driverName/);
  assert.match(read('public/legacy/app.js'), /fill\("aotDriverName", job\.aotDriverName\);/);
});
