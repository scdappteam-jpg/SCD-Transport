import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const livePhoto = readFileSync(new URL('../public/legacy/live-photo.js', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');

// Run live-photo.js with a fake canvas whose 32x32 copy is one flat grey level
// (plus optional noise), to check the black / dark rules.
function statsFor(level: number, noise = 0) {
    const ctx: Record<string, any> = {
        Map, Math, Promise, setTimeout, navigator: {},
        document: {
            createElement: () => ({
                getContext: () => ({
                    drawImage() {},
                    getImageData: () => {
                        const data = new Uint8ClampedArray(32 * 32 * 4);
                        for (let i = 0; i < data.length; i += 4) {
                            const v = Math.max(0, Math.min(255, level + (((i / 4) % 2) ? noise : -noise)));
                            data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
                        }
                        return { data };
                    },
                }),
            }),
        },
    };
    ctx.window = ctx;
    vm.runInNewContext(livePhoto, ctx);
    const lp = ctx.window.LivePhoto;
    const stats = lp.frameStats({});
    return { black: lp.isBlack(stats), dark: lp.isDark(stats) };
}

test('an all-black frame is black, not saved as a photo', () => {
    assert.deepEqual(statsFor(0), { black: true, dark: false });
    assert.deepEqual(statsFor(6, 2), { black: true, dark: false });
});

test('a dim but real picture is dark (warned), not black', () => {
    assert.deepEqual(statsFor(30, 20), { black: false, dark: true });
    assert.deepEqual(statsFor(8, 25), { black: false, dark: true });
});

test('a normal picture is neither', () => {
    assert.deepEqual(statsFor(120, 40), { black: false, dark: false });
});

test('the shutter waits for real frames, and a black shot is never resolved', () => {
    assert.match(livePhoto, /\.then\(\(\) => framesReady\(video\)\)/);
    const shutter = livePhoto.slice(livePhoto.indexOf('shutter.onclick = async'), livePhoto.indexOf('canvas.toBlob'));
    assert.match(shutter, /if \(isBlack\(stats\)\) \{[\s\S]*?return;\s*\}/);
    assert.doesNotMatch(shutter.slice(shutter.indexOf('if (isBlack(stats))'), shutter.indexOf('const pos =')), /resolve\(/);
});

test('check-in/out selfies are reviewed before use; other photos are not', () => {
    assert.match(mobile, /hint: attSelfieHint\(user, title\), review: true \}/);
    assert.match(livePhoto, /if \(!review\) \{\s*done = true; close\(\);/);
    assert.match(livePhoto, /"ถ่ายใหม่"/);
    assert.match(livePhoto, /"ใช้รูปนี้"/);
});
