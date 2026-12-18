import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const up = require('../src/server/attendance-photo-upload.cjs');
const bytes = Buffer.from('test-selfie');
const local: string[] = [];
const writeLocal = (name: string) => { local.push(name); };
const later = (ms: number, value: unknown) => new Promise(resolve => setTimeout(() => resolve(value), ms));

test('a quick cloud copy is waited for and marked durable', async () => {
    const saved = await up.save({ bytes, filename: 'a.jpg', writeLocal, put: () => later(5, { ok: true }), waitMs: 200 });
    assert.equal(saved.url, '/storage/attendance/a.jpg');
    assert.equal(saved.durable, true);
    assert.equal(saved.uploadPending, undefined);
    assert.ok(local.includes('a.jpg'));
});

test('a slow cloud copy does not hold the check-in; it reports back later', async () => {
    let lateOk: boolean | undefined;
    const started = Date.now();
    const saved = await up.save({ bytes, filename: 'b.jpg', writeLocal, put: () => later(150, { ok: true }), waitMs: 30, onLate: (ok: boolean) => { lateOk = ok; } });
    assert.ok(Date.now() - started < 120, 'returned before the upload finished');
    assert.equal(saved.durable, false);
    assert.equal(saved.uploadPending, true);
    assert.ok(local.includes('b.jpg'), 'the local copy is written before returning');
    await later(200, null);
    assert.equal(lateOk, true);
});

test('a failed or thrown upload never fails the save', async () => {
    const warns: string[] = [];
    const failed = await up.save({ bytes, filename: 'c.jpg', writeLocal, put: () => Promise.resolve({ ok: false, status: 500 }), waitMs: 100, warn: (m: string) => warns.push(m) });
    assert.equal(failed.durable, false);
    const thrown = await up.save({ bytes, filename: 'd.jpg', writeLocal, put: () => { throw new Error('network'); }, waitMs: 100, warn: (m: string) => warns.push(m) });
    assert.equal(thrown.durable, false);
    assert.equal(warns.length, 2);
    const none = await up.save({ bytes: null, filename: '', writeLocal, put: () => { throw new Error('not called'); } });
    assert.deepEqual(none, { url: null, durable: false, uploadWaitMs: 0 });
});

test('a late copy updates only the record still waiting for it', () => {
    const db = { attendance: [{ id: 'ATT-1', checkInPhotoMeta: { durable: false, uploadPending: true } }, { id: 'ATT-2', checkInPhotoMeta: { durable: true } }] };
    assert.equal(up.markLate(db, 'ATT-1', 'checkInPhotoMeta', true), true);
    assert.deepEqual(db.attendance[0].checkInPhotoMeta, { durable: true });
    assert.equal(up.markLate(db, 'ATT-2', 'checkInPhotoMeta', false), false);
    assert.equal(db.attendance[1].checkInPhotoMeta.durable, true);
    assert.equal(up.markLate(db, 'ATT-9', 'checkInPhotoMeta', true), false);
});

test('meta keeps the server timing for later tracing', () => {
    const meta = up.metaFields({ durable: false, uploadPending: true, uploadWaitMs: 4001 }, { scdStartedAt: Date.now() - 50 });
    assert.equal(meta.uploadPending, true);
    assert.equal(meta.uploadWaitMs, 4001);
    assert.ok(meta.serverMs >= 50 && meta.serverMs < 1000);
});

test('check-in and check-out use the capped save', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.equal(up.WAIT_MS, 0);
    assert.match(api, /const ATTENDANCE_FLUSH_WAIT_MS = 500;/);
    assert.match(api, /saveAttendancePhoto\(selfieBytes, recordId, "checkInPhotoMeta"\)/);
    assert.match(api, /saveAttendancePhoto\(selfieBytes, record\.id, "checkOutPhotoMeta"\)/);
    assert.doesNotMatch(api, /durable: savedSelfie\.durable/);
});
