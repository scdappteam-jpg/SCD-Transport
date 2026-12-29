import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const writer = require('zxing-wasm/writer');
const { tagCodes } = require('../src/server/barcode-evidence.cjs');
const api = require('../src/server/meeting-api.cjs');
const at = '2026-12-29T04:00:00.000Z';
const wasm = readFileSync(new URL('../node_modules/zxing-wasm/dist/writer/zxing_writer.wasm', import.meta.url));
type Photo = { mimeType: string; base64: string };

async function tagPhoto(text: string): Promise<Photo> {
    await writer.prepareZXingModule({ overrides: { wasmBinary: wasm }, fireImmediately: true });
    const { image, error } = await writer.writeBarcode(text, { format: 'Code128', scale: 3 });
    assert.ok(image, error);
    return { mimeType: 'image/png', base64: Buffer.from(await image.arrayBuffer()).toString('base64') };
}
const blank: Photo = { mimeType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AAX+Av6nNYGEAAAAAElFTkSuQmCC' };
const fixture = () => ({ jobs: [
    { houseNumber: '4840815581', pieceCount: 5, status: 'AtWarehouse', warehouseLocation: 'A-01' },
    { houseNumber: '4840815599', pieceCount: 5, status: 'AtWarehouse' }
] as Record<string, unknown>[] });
const send = (db: object, step: string, id: string, photo: Photo, extra: object = {}) => api.handle({
    db, at, actor: { id, role: 'WH_Staff' }, method: 'POST', path: '/api/warehouse/quality/' + step,
    payload: { houseNumber: '4840815581', tagMode: 'Single', expectedRevision: step === 'tag' ? 0 : 1, scanImages: [photo], ...extra }, saveFiles: () => [], alert: async () => {}
});
const refused = (pattern: RegExp) => (e: Error & { statusCode?: number }) => e.statusCode === 422 && pattern.test(e.message);

test('the House number is read from a real tag photo, for tagging and for QC', async () => {
    const db = fixture();
    assert.deepEqual(await tagCodes(await tagPhoto('4840815581')), ['4840815581']);
    const tag = await send(db, 'tag', 'tagger', await tagPhoto('4840815581'));
    assert.deepEqual(tag.tagInspection.tagRead, { code: '4840815581', source: 'photo' });
    // Another carton of the same House: carton label 4840815581+0004 reads as this House.
    const qc = await send(db, 'scan', 'checker', await tagPhoto('4840815581+0004'));
    assert.deepEqual(qc.qaApproval.tagRead, { code: '4840815581', source: 'photo' });
});

test("a photo of another House's tag is refused, even when a right number is sent with it", async () => {
    const db = fixture(), before = structuredClone(db);
    await assert.rejects(send(db, 'tag', 'tagger', await tagPhoto('4840815599'), { tagCodes: ['4840815581'] }), refused(/House 4840815599 ไม่ใช่ House 4840815581/));
    assert.deepEqual(db, before);
});

test('a photo that cannot be read needs the number scanned or typed', async () => {
    const db = fixture(), before = structuredClone(db);
    await assert.rejects(send(db, 'tag', 'tagger', blank), refused(/อ่านเลข House/));
    await assert.rejects(send(db, 'tag', 'tagger', blank, { tagCodes: ['4840815599'] }), refused(/อ่านเลข House/));
    assert.deepEqual(db, before);
    const ok = await send(db, 'tag', 'tagger', blank, { tagCodes: ['4840815581+0002'] });
    assert.deepEqual(ok.tagInspection.tagRead, { code: '4840815581', source: 'scan' });
});

test('a broken reader does not stop the work', async () => {
    assert.deepEqual(await tagCodes(blank, { readImage: async () => { throw new Error('down'); } }), []);
});

test('phone: photo reading at tag/QC and inside every camera scan', () => {
    const legacy = (n: string) => readFileSync(new URL('../public/legacy/' + n, import.meta.url), 'utf8');
    assert.match(legacy('live-scan.js'), /id="liveScanPhoto"/);
    assert.match(legacy('live-scan.js'), /window\.readTagPhoto = /);
    const q = legacy('mobile-quality.js');
    assert.match(q, /disabled = photos\.length < need \|\| !tagOk;/);
    assert.match(q, /scanImages, tagCodes: \[ tagCode \]/);
    assert.match(legacy('mobile.html'), /id="mqTagRead"/);
});
