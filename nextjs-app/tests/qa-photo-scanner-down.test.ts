import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { scanImage, photoEvidence } = require('../src/server/barcode-evidence.cjs');
const qa = require('../src/server/warehouse-quality.cjs');
const legacy = (name: string) => readFileSync(new URL('../public/legacy/' + name, import.meta.url), 'utf8');
const png = { fileName: 'barcode.png', mimeType: 'image/png', base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AAX+Av6nNYGEAAAAAElFTkSuQmCC' };

test('a scanner that is down falls back to the in-app reader (no "fetch failed")', async () => {
    const down = async () => { throw new TypeError('fetch failed'); };
    // A 1-pixel image has no barcode: the in-app reader answers, so the person is told to rescan.
    await assert.rejects(scanImage(png, 'http://localhost:5000/scan', down), (error: { statusCode: number; message: string }) => {
        assert.equal(error.statusCode, 422);
        assert.match(error.message, /ไม่พบบาร์โค้ด/);
        return true;
    });
});

test('phone keeps photos unless the server rejected the photo, and shows a preview', () => {
    const src = legacy('mobile-quality.js');
    assert.match(src, /const photoRejected = error\.status === 422;\s*if \(photoRejected\) photos = \[\];/);
    assert.match(src, /รูปยังอยู่ กดยืนยันอีกครั้งได้/);
    assert.match(src, /URL\.createObjectURL\(file\)/);
    assert.match(src, /URL\.revokeObjectURL/);
    assert.match(legacy('mobile.js'), /code:data\.code, status:res\.status/);
    assert.match(legacy('mobile.html'), /<div id="mqPhotoPreview" class="mq-photo-preview" hidden><\/div>/);
    assert.match(legacy('mobile-screens.css'), /\.mq-photo-preview img\{/);
});

test('tag and QC photos are kept as evidence and cannot be reused', () => {
    const pngBytes = Buffer.from(png.base64.split(',')[1], 'base64');
    const photo = (seed: string) => ({ ...png, base64: 'data:image/png;base64,' + Buffer.concat([ pngBytes, Buffer.from(seed) ]).toString('base64') });
    const ev = photoEvidence(photo('tag-1'));
    assert.equal(ev.photoOnly, true);
    assert.equal(ev.barcodes, undefined);
    const db = { jobs: [] as unknown[] };
    const job: Record<string, unknown> = { houseNumber: '4840815581', status: 'AtWarehouse' };
    const tagger = { id: 'u-tag', role: 'WH_Staff' }, checker = { id: 'u-qa', role: 'QA_Inspector' };
    const at = '2026-12-10T04:00:00.000Z';
    const record = qa.tagPlan(db, job, tagger, { tagMode: 'Single', expectedRevision: 0 }, [ ev ], at);
    assert.equal(record.tags[0].barcode, '4840815581');
    qa.applyTag(job, record);
    assert.throws(() => qa.tagPlan(db, job, tagger, { tagMode: 'Pair', expectedRevision: 1 }, [ ev, ev ], at), /คนละรูป/);
    assert.throws(() => qa.approvalPlan(db, job, checker, { expectedRevision: 1 }, [ ev ], at), /ถ่ายรูปใหม่เอง/);
    assert.throws(() => qa.approvalPlan(db, job, tagger, { expectedRevision: 1 }, [ photoEvidence(photo('qa-1')) ], at), /คนละคน/);
    const approval = qa.approvalPlan(db, job, checker, { expectedRevision: 1 }, [ photoEvidence(photo('qa-1')) ], at);
    assert.equal(approval.tags[0].barcode, '4840815581');
    assert.throws(() => photoEvidence({ ...png, mimeType: 'application/pdf' }));
});

test('a hidden photo input never makes the phone page wider than the screen', () => {
    const css = legacy('mobile-screens.css');
    // Must carry the same prefix as the general input[type="file"] rule (width:100% !important), or that rule wins.
    const general = css.indexOf('body:not(.mobile-locked) input[type="file"] {');
    const hidden = css.match(/body:not\(\.mobile-locked\) input\[type="file"\]:is\(\.mq-file,\.mhr-cert-pick input\)\{([^}]*)\}/);
    assert.ok(hidden, 'hidden inputs need a rule stronger than the general one');
    assert.ok(general >= 0 && css.indexOf(hidden[0]) > general);
    for (const part of ['position:absolute!important', 'width:1px!important', 'height:1px!important', 'min-height:0!important', 'padding:0!important', 'border:0!important']) assert.ok(hidden[1].includes(part), part);
});
