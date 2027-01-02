import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const attachments = require('../src/server/inbound-attachments.cjs');
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose job records, as the server keeps them.
type Job = Record<string, any>;
type Row = { vehiclePlate: string };
const saver = () => (_type: string, files: unknown[]) => files.length;
const photo = { base64: 'data:image/png;base64,AAAA', mimeType: 'image/png' };

const splitJob = () => ({
    houseNumber: 'H-SPLIT', pieceCount: 30,
    splitLegs: [
        { legId: 'L1', vehiclePlate: '1กข-1111', driverName: 'SCD101', pieceCount: 20 },
        { legId: 'L2', vehiclePlate: '2คง-2222', driverName: 'SCD102', pieceCount: 10 },
    ],
}) as Job;

test('a House on two trucks needs a Pickup Form for each truck', () => {
    const job = splitJob();
    assert.equal(attachments.pickupStatus(job).complete, false);
    assert.throws(() => attachments.attach(job, { kind: 'pickup', files: [photo] }, 'u1', saver(), 't1'), /ต้องเลือกรถ/);
    attachments.attach(job, { kind: 'pickup', legId: 'L1', files: [photo] }, 'u1', saver(), 't1');
    let status = attachments.pickupStatus(job);
    assert.equal(status.complete, false);
    assert.deepEqual(status.missing.map((r: Row) => r.vehiclePlate), ['2คง-2222']);
    assert.equal(job.inboundPickupFormAt, undefined, 'not complete until every truck has its form');
    attachments.attach(job, { kind: 'pickup', legId: 'L1', files: [photo, photo] }, 'u1', saver(), 't2');
    assert.equal(job.inboundPickupForms.L1.count, 3, 'more photos add up');
    attachments.attach(job, { kind: 'pickup', legId: 'L2', files: [photo] }, 'u2', saver(), 't3');
    status = attachments.pickupStatus(job);
    assert.equal(status.complete, true);
    assert.equal(job.inboundPickupFormAt, 't3');
    assert.equal(job.inboundPickupFormCount, 4);
});

test('Invoice photos add up; one-truck House keeps the earlier single form; nothing after closing', () => {
    const job: Job = { houseNumber: 'H1', pieceCount: 5 };
    attachments.attach(job, { kind: 'invoice', files: [photo] }, 'u1', saver(), 't1');
    attachments.attach(job, { kind: 'invoice', files: [photo, photo] }, 'u1', saver(), 't2');
    assert.equal(job.inboundInvoicePhotoCount, 3);
    assert.equal(attachments.pickupStatus(job).complete, false);
    attachments.attach(job, { kind: 'pickup', files: [photo] }, 'u1', saver(), 't3');
    assert.equal(attachments.pickupStatus(job).complete, true);
    const older: Job = { houseNumber: 'H2', inboundPickupFormAt: 't0', inboundPickupFormCount: 1 };
    assert.equal(attachments.pickupStatus(older).complete, true, 'forms attached before this change still count');
    assert.throws(() => attachments.attach({ ...job, inboundClosedAt: 't9' }, { kind: 'invoice', files: [photo] }, 'u1', saver(), 't9'), /ปิดงานรับเข้าแล้ว/);
    assert.throws(() => attachments.attach(job, { kind: 'invoice', files: [] }, 'u1', saver(), 't9'), /อย่างน้อย 1/);
});

test('server and phone use the per-truck forms', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/inbound\/attach"[\s\S]{0,700}workflowIntegrity\.inbound\(job, job\.wh3StartAt \? 'attach' : 'documents'\);\s*result = inboundAttachments\.attach\(/);
    assert.match(api, /const pickupForms = inboundAttachments\.pickupStatus\(job\);\s*if \(!closeFiles\.length && !inboundAttachments\.pickupCovered\(job\)\)/);
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /window\.api\('\/api\/inbound\/attach', \{ houseNumber: j\.houseNumber, kind: kind, legId: legId, files: files \}\)/);
    assert.match(wiz, /'\+ เพิ่ม Invoice'/);
    assert.match(wiz, /'\+ แนบใบ Pickup' \+ \(rows\.length > 1 \? ' คันนี้' : ''\)/);
});
