import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const thumbs = require('../src/server/photo-thumbs.cjs');
const jpeg = require('jpeg-js');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

// A 1200×900 photo: left half red, right half blue.
function photo(width = 1200, height = 900) {
    const data = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data[i] = x < width / 2 ? 220 : 10; data[i + 1] = 20; data[i + 2] = x < width / 2 ? 10 : 220; data[i + 3] = 255;
    }
    return Buffer.from(jpeg.encode({ data, width, height }, 90).data);
}

test('a photo becomes a 360 px JPEG that keeps its shape and colours', () => {
    const big = photo();
    const small = thumbs.makeThumb(big);
    assert.ok(thumbs.isJpeg(small));
    assert.ok(small.length < big.length / 4, `${small.length} vs ${big.length}`);
    const out = jpeg.decode(small, { useTArray: true });
    assert.equal(out.width, 360);
    assert.equal(out.height, 270);
    const px = (x: number) => Array.from(out.data.slice((135 * 360 + x) * 4, (135 * 360 + x) * 4 + 3)) as number[];
    assert.ok(px(40)[0] > 150 && px(40)[2] < 80, 'left stays red');
    assert.ok(px(320)[2] > 150 && px(320)[0] < 80, 'right stays blue');
});

test('small photos are not enlarged; PDFs, PNGs and broken files give no thumbnail', () => {
    const out = jpeg.decode(thumbs.makeThumb(photo(200, 100)), { useTArray: true });
    assert.deepEqual([out.width, out.height], [200, 100]);
    assert.equal(thumbs.makeThumb(Buffer.from('%PDF-1.4 ...')), null);
    assert.equal(thumbs.makeThumb(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])), null);
    assert.equal(thumbs.makeThumb(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0])), null);
});

test('thumbnails are made once and kept on disk; unsafe file ids are refused', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'thumbs-'));
    try {
        let reads = 0;
        const load = async () => { reads += 1; return photo(); };
        const [a, b] = await Promise.all([thumbs.getThumb(dir, 'FILE-1-abc', load), thumbs.getThumb(dir, 'FILE-1-abc', load)]);
        assert.equal(reads, 1, 'two requests at once read the original once');
        assert.ok(a.equals(b));
        assert.ok(existsSync(join(dir, '.thumbs', 'FILE-1-abc.jpg')));
        await thumbs.getThumb(dir, 'FILE-1-abc', load);
        assert.equal(reads, 1, 'later requests come from disk');
        assert.equal(await thumbs.getThumb(dir, '../etc/passwd', load), null);
        assert.equal(await thumbs.getThumb(dir, 'FILE-2', async () => null), null);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('the thumb route checks the role and the gallery falls back to the full photo', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/jobs\/photos\/thumb"\) \{\n\s+const actor = requireSessionRole\(db, req, jobPhotos\.VIEW_ROLES\);\n\s+if \(!actor\) return sendJson\(res, 403/);
    assert.match(api, /"Cache-Control": "private, max-age=31536000, immutable"/);
    const g = read('../public/legacy/job-photos.js');
    assert.match(g, /'\/api\/jobs\/photos\/thumb\?fileId=' \+ encodeURIComponent\(id\)/);
    assert.match(g, /\.catch\(function \(\) \{ img\.src = img\.getAttribute\('data-jp-full'\); \}\)/);
    assert.doesNotMatch(g, /<img loading="lazy" alt="" src="' \+ esc\(opts\.url\(f\.url\)\)/);
    assert.match(read('../package.json'), /"jpeg-js": "0\.4\.4"/);
});
