import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { scanImage } = require('../src/server/barcode-evidence.cjs');
const legacy = (name: string) => readFileSync(new URL('../public/legacy/' + name, import.meta.url), 'utf8');
const png = { fileName: 'barcode.png', mimeType: 'image/png', base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AAX+Av6nNYGEAAAAAElFTkSuQmCC' };

test('a scanner that is down gives a clear 503, not "fetch failed"', async () => {
    const down = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(scanImage(png, 'http://localhost:5000/scan', down), (error: { statusCode: number; message: string; code: string }) => {
        assert.equal(error.statusCode, 503);
        assert.equal(error.code, 'SCANNER_UNAVAILABLE');
        assert.match(error.message, /ระบบอ่านบาร์โค้ดไม่ทำงานตอนนี้/);
        assert.doesNotMatch(error.message, /fetch failed/);
        return true;
    });
    const slow = async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); };
    await assert.rejects(scanImage(png, 'x', slow), /ตอบช้าเกินไป/);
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
