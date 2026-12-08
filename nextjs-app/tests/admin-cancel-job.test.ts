import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const adminCancel = require('../src/server/admin-cancel.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const admin = { id: 'u_admin', role: 'Admin', name: 'Admin' };
const NOW = '2026-12-08T02:00:00.000Z';
const dbWith = (status: string) => ({
    jobs: [{ houseNumber: 'SIT-1', status, redFlag: true }, { houseNumber: 'REAL-1', status: 'Pending' }],
    alerts: [{ houseNumber: 'SIT-1' }, { houseNumber: 'REAL-1' }]
});

test('admin cancels one job before pickup, with a reason, and only that job', () => {
    const db = dbWith('Pending');
    const { job } = adminCancel.cancel(db, admin, { houseNumber: 'SIT-1', reason: 'งานทดสอบ SIT' }, NOW);
    assert.equal(job.status, 'Cancelled');
    assert.equal(job.cancelReason, 'งานทดสอบ SIT');
    assert.equal(job.cancelledFromStatus, 'Pending');
    assert.equal(job.cancelledAt, NOW);
    assert.equal(job.redFlag, false);
    assert.equal(db.jobs[1].status, 'Pending');
    assert.deepEqual(db.alerts.map((a: { houseNumber: string }) => a.houseNumber), ['REAL-1']);
});

test('refuses other roles, a missing reason, picked-up goods and a second cancel', () => {
    assert.throws(() => adminCancel.cancel(dbWith('Pending'), { id: 'cs', role: 'CS' }, { houseNumber: 'SIT-1', reason: 'งานทดสอบ SIT' }, NOW), /เฉพาะ Admin/);
    assert.throws(() => adminCancel.cancel(dbWith('Pending'), admin, { houseNumber: 'SIT-1', reason: '' }, NOW), /เหตุผล/);
    assert.throws(() => adminCancel.cancel(dbWith('PickedUp'), admin, { houseNumber: 'SIT-1', reason: 'งานทดสอบ SIT' }, NOW), /รับสินค้าแล้ว/);
    assert.throws(() => adminCancel.cancel(dbWith('Cancelled'), admin, { houseNumber: 'SIT-1', reason: 'งานทดสอบ SIT' }, NOW), /ถูกยกเลิกไปแล้ว/);
    assert.throws(() => adminCancel.cancel(dbWith('Pending'), admin, { houseNumber: 'NOPE', reason: 'งานทดสอบ SIT' }, NOW), /ไม่พบ House/);
});

test('API route and order-detail button are wired', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/admin\/cancel-job"/);
    assert.match(api, /adminCancel\.cancel\(db, actor, payload, nowIso\(\)\)/);
    assert.match(read('../public/legacy/index.html'), /id="orderAdminCancel"/);
    const web = read('../public/legacy/app.js');
    assert.match(web, /api\("\/api\/admin\/cancel-job", \{ houseNumber: form\.dataset\.house, reason \}\)/);
    assert.match(web, /renderAdminCancel\(job\);/);
});
