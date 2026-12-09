import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const bulkRole=require('../src/server/bulk-role.cjs');

const db = () => ({
  users: [
    { id: 'admin', code: 'ADM1', role: 'Admin', status: 'Active' },
    { id: 'u1', code: 'SCD005', role: 'Employee', status: 'Active', phone: '081', lineUserId: 'L1', name: 'A' },
    { id: 'u2', code: 'SCD006', role: 'Employee', status: 'Active' },
    { id: 'u3', code: 'SCD007', role: 'Driver', status: 'Active' },
    { id: 'u4', code: 'SCD008', role: 'Employee', status: 'Inactive' },
    { id: 'u5', code: 'SIT001', role: 'Employee', status: 'Active', isTestAccount: true }
  ],
  hr: {} as { auditLogs?: { action: string; employeeCodes: string[] }[] }
});
const admin = { id: 'admin', role: 'Admin' };

test('bulk role: preview changes nothing and lists who is skipped', () => {
  const d = db();
  const r = bulkRole.preview(d, { actor: admin, codes: ['scd005', 'SCD006', 'SCD007', 'SCD008', 'SIT001', 'NOPE'], fromRole: 'Employee', toRole: 'WH_Staff' });
  assert.deepEqual(r.codes, ['SCD005', 'SCD006']);
  assert.deepEqual(r.skipped.map((x: { code: string }) => x.code), ['SCD007', 'SCD008', 'SIT001', 'NOPE']);
  assert.equal(d.users[1].role, 'Employee');
});

test('bulk role: apply changes only the role, keeps phone and LINE, and writes an audit entry', () => {
  const d = db();
  const r = bulkRole.apply(d, { actor: admin, codes: ['SCD005', 'SCD006', 'SCD007'], fromRole: 'Employee', toRole: 'WH_Staff', reason: 'WH3 rollout' }, '2026-12-09T00:00:00Z');
  assert.equal(r.total, 2);
  assert.equal(d.users[1].role, 'WH_Staff');
  assert.equal(d.users[1].phone, '081');
  assert.equal(d.users[1].lineUserId, 'L1');
  assert.equal(d.users[3].role, 'Driver');
  const log = d.hr.auditLogs?.at(-1);
  assert.equal(log?.action, 'BulkRoleChanged');
  assert.deepEqual(log?.employeeCodes, ['SCD005', 'SCD006']);
});

test('bulk role: only Admin, and never to or from Admin/Executive', () => {
  assert.throws(() => bulkRole.preview(db(), { actor: { id: 'x', role: 'Executive' }, codes: ['SCD005'], fromRole: 'Employee', toRole: 'WH_Staff' }), /เฉพาะ Admin/);
  assert.throws(() => bulkRole.preview(db(), { actor: admin, codes: ['SCD005'], fromRole: 'Employee', toRole: 'Admin' }), /ไม่ได้/);
  assert.throws(() => bulkRole.preview(db(), { actor: admin, codes: ['SCD005'], fromRole: 'Employee', toRole: 'Nope' }), /ให้ถูกต้อง/);
});
