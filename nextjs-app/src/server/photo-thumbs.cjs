/* eslint-disable @typescript-eslint/no-require-imports */
// Small JPEG copies of job photos for the gallery grid. Photos are 300–500 KB each;
// a 360 px copy is ~20–40 KB. Made once on first request and kept next to the files.
const fs = require('node:fs');
const path = require('node:path');
const jpeg = require('jpeg-js');

const MAX_SIDE = 360;
const QUALITY = 70;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function isJpeg(bytes) {
    return Buffer.isBuffer(bytes) && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

// Box-filter downscale of RGBA pixels: each output pixel is the mean of the source pixels it covers.
function shrink(src, sw, sh, dw, dh) {
    const out = Buffer.alloc(dw * dh * 4);
    const fx = sw / dw, fy = sh / dh;
    for (let y = 0; y < dh; y++) {
        const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
        for (let x = 0; x < dw; x++) {
            const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
            let r = 0, g = 0, b = 0, n = 0;
            for (let yy = y0; yy < y1 && yy < sh; yy++) {
                let i = (yy * sw + x0) * 4;
                for (let xx = x0; xx < x1 && xx < sw; xx++, i += 4) { r += src[i]; g += src[i + 1]; b += src[i + 2]; n++; }
            }
            const o = (y * dw + x) * 4;
            out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
        }
    }
    return out;
}

// JPEG bytes in → smaller JPEG bytes out, or null when the input is not a usable JPEG.
function makeThumb(bytes, maxSide = MAX_SIDE) {
    if (!isJpeg(bytes) || bytes.length > MAX_INPUT_BYTES) return null;
    let img;
    try {
        img = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 256 });
    } catch {
        return null;
    }
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
    const data = scale < 1 ? shrink(img.data, img.width, img.height, w, h) : Buffer.from(img.data);
    return jpeg.encode({ data, width: w, height: h }, QUALITY).data;
}

function safeId(fileId) {
    return /^[A-Za-z0-9_-]{1,120}$/.test(String(fileId || '')) ? String(fileId) : '';
}

// Cached copy: <storageDir>/.thumbs/<fileId>.jpg. readBytes() loads the original only on a miss.
const inflight = new Map();
async function getThumb(storageDir, fileId, readBytes) {
    const id = safeId(fileId);
    if (!id) return null;
    const dir = path.join(storageDir, '.thumbs');
    const file = path.join(dir, id + '.jpg');
    try { return fs.readFileSync(file); } catch { /* not made yet */ }
    if (inflight.has(id)) return inflight.get(id);
    const job = (async () => {
        const original = await readBytes();
        const thumb = original ? makeThumb(original) : null;
        if (thumb) {
            try {
                fs.mkdirSync(dir, { recursive: true });
                const tmp = file + '.' + process.pid + '.tmp';
                fs.writeFileSync(tmp, thumb);
                fs.renameSync(tmp, file);
            } catch { /* serve it anyway; it will be made again next time */ }
        }
        return thumb;
    })().finally(() => inflight.delete(id));
    inflight.set(id, job);
    return job;
}

module.exports = { makeThumb, getThumb, isJpeg, safeId, MAX_SIDE };
