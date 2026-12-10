import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const local = require('../src/server/barcode-reader-local.cjs');
const { scanImage } = require('../src/server/barcode-evidence.cjs');
const writer = require('zxing-wasm/writer');

async function barcodePng(text: string, format: string) {
    await writer.prepareZXingModule({ overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/writer/zxing_writer.wasm') }, fireImmediately: true });
    const result = await writer.writeBarcode(text, { format, scale: 3 });
    assert.equal(result.error, '');
    return Buffer.from(await result.image.arrayBuffer());
}

test('in-app reader reads Code128 and QR offline, same answer shape as the Python service', async () => {
    for (const [ format, text ] of [ [ 'Code128', '4840815581' ], [ 'Code128', '20586885186' ], [ 'QRCode', '4840815581' ] ]) {
        const result = await local.readImage(await barcodePng(text, format), { strictBarcode: true });
        assert.deepEqual({ ...result, barcodes: result.barcodes.join(',') }, { success: true, count: 1, barcodes: text, strictBarcode: true, engine: 'zxing-wasm' });
    }
});

test('QA/tag evidence scan uses the in-app reader when the Python service is down', async () => {
    const bytes = await barcodePng('4840815581', 'Code128');
    const file = { fileName: 'tag.png', mimeType: 'image/png', base64: 'data:image/png;base64,' + bytes.toString('base64') };
    const result = await scanImage(file, 'http://127.0.0.1:59999/scan', async () => { throw new TypeError('fetch failed'); });
    assert.equal(result.barcodes.join(','), '4840815581');
    assert.match(result.imageHash, /^[a-f0-9]{64}$/);
});

test('the Python service is still used first when it answers', async () => {
    const bytes = await barcodePng('4840815581', 'Code128');
    const file = { fileName: 'tag.png', mimeType: 'image/png', base64: 'data:image/png;base64,' + bytes.toString('base64') };
    let called = 0;
    const python = async () => { called++; return Response.json({ success: true, count: 1, barcodes: [ 'FROM-PYTHON' ], strictBarcode: true }); };
    const result = await scanImage(file, 'http://scanner/scan', python);
    assert.equal(called, 1);
    assert.equal(result.barcodes.join(','), 'FROM-PYTHON');
});

test('the phone scan endpoint falls back to the in-app reader, and the build keeps the reader external', () => {
    const api = readFileSync('src/server/legacy-api.cjs', 'utf8');
    assert.match(api, /if \(!err\.statusCode\) \{\s*try \{ return sendJson\(res, 200, await require\('\.\/barcode-evidence\.cjs'\)\.readLocal\(raw, false\)\); \}/);
    const config = readFileSync('next.config.ts', 'utf8');
    assert.match(config, /serverExternalPackages: \["zxing-wasm"\]/);
    assert.match(config, /zxing_reader\.wasm/);
});
