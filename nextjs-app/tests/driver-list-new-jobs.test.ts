import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const wiz = readFileSync(new URL('../public/legacy/driver-wizard.js', import.meta.url), 'utf8');

test('driver job list: new jobs are marked and listed first', () => {
    assert.match(wiz, /var fresh = !fin && js\.length && js\.every\(function \(x\) \{ return !x\.routeStartedAt && !x\.checkInAt && !x\.arrivedAtPickupAt && !x\.loadedAt && !x\.completedAt; \}\);/);
    assert.match(wiz, /\.sort\(function \(a, b\) \{ return a\.fin - b\.fin \|\| a\.picked - b\.picked \|\| a\.wait - b\.wait \|\| b\.fresh - a\.fresh; \}\)/);
    assert.match(wiz, /'<span class="dw-tag new">งานใหม่<\/span>'/);
    assert.match(wiz, /'<span class="dw-tag go">กำลังทำ<\/span>'/);
    assert.match(wiz, /#dwRoot \.dw-card\.new\{border-left:6px solid #d97706;background:#fffbeb\}/);
});

test('driver job list: finished jobs are hidden behind a toggle, except the selected one', () => {
    assert.match(wiz, /var shown = rows\.filter\(function \(r\) \{ return !r\.fin \|\| showDone \|\| r\.o\.value === select\.value; \}\);/);
    assert.match(wiz, /'แสดงงานที่เสร็จแล้ว \(' \+ doneCount \+ '\)'/);
    assert.match(wiz, /showDone = !showDone; pickSig = ''; renderJobs\(\);/);
    assert.match(wiz, /var sig = rows\.map\(function \(r\) \{ return r\.o\.value \+ ':' \+ \(r\.fin \? 'f' : r\.picked \? 'p' : r\.wait \? 'w' : r\.fresh \? 'n' : 'g'\); \}\)/);
});
