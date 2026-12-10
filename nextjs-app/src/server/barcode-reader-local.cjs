/* eslint-disable @typescript-eslint/no-require-imports -- server barcode reader */
// In-app barcode reader: the same zxing-cpp engine the Python scanner uses, built as WebAssembly.
// Used when the Python scan service (SCAN_SERVICE_URL) is not running, so photo scans still work
// on a server without Python. The .wasm file is read from node_modules: no network download.
const fs = require('node:fs');
const path = require('node:path');
const zxing = require('zxing-wasm/reader');

// The app runs from nextjs-app (next start, tests). Built as a path (not require.resolve) so the
// Next.js bundler does not try to bundle the .wasm file.
function wasmPath() {
    const parts = [ 'node_modules', 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm' ];
    const candidates = [ path.join(process.cwd(), ...parts), path.join(process.cwd(), 'nextjs-app', ...parts) ];
    const found = candidates.find(file => { try { return fs.statSync(file).isFile(); } catch { return false; } });
    if (!found) throw new Error('zxing_reader.wasm not found');
    return found;
}

let ready = null;
function prepare() {
    if (!ready) {
        const wasmBinary = fs.readFileSync(wasmPath());
        ready = zxing.prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true })
            .catch(error => { ready = null; throw error; });
    }
    return ready;
}

// Same answer shape as the Python service: { success, count, barcodes, strictBarcode }.
// strictBarcode: 1-D barcodes and QR only (no OCR), which is what the Python strict mode returns.
async function readImage(bytes, { strictBarcode = false } = {}) {
    await prepare();
    const results = await zxing.readBarcodes(new Uint8Array(bytes), {
        tryHarder: true,
        tryRotate: true,
        tryInvert: true,
        tryDownscale: true,
        maxNumberOfSymbols: 8,
        formats: []
    });
    const barcodes = [ ...new Set(results.filter(r => r.isValid && r.text).map(r => String(r.text).trim()).filter(Boolean)) ];
    return { success: true, count: barcodes.length, barcodes, strictBarcode: Boolean(strictBarcode), engine: 'zxing-wasm' };
}

module.exports = { readImage, prepare };
