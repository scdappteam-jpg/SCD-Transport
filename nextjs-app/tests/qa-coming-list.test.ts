import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('server: waiting=putaway lists tagged Houses not yet in a Location and not QC-approved', () => {
    const api = read('../src/server/meeting-api.cjs');
    assert.match(api, /query\.waiting==='putaway'\?j=>Boolean\(j\.tagInspection\)&&!\(j\.warehouseLocation\|\|j\.locationId\)&&!qa\.approved\(j\)&&!j\.csRejected&&!j\.inboundClosedAt/);
});

test('phone: QC sees the coming Houses below the list, and cannot open them yet', () => {
    const ui = read('../public/legacy/mobile-quality.js');
    assert.match(ui, /if \(kinds\.includes\("qa"\)\) \{\s*const data = await api\("\/api\/warehouse\/quality\?waiting=putaway", null, "GET"\);/);
    assert.match(ui, /j\.tagInspection\?\.taggedBy !== mine/);
    assert.match(ui, /ติดแท็กแล้ว รอทีม WH เก็บเข้า Location \(\$\{coming\.length\}\) · QC ยังตรวจไม่ได้/);
    assert.match(ui, /<div class="mq-wait-item mq-wait-soon" role="listitem" aria-disabled="true">/);
    assert.match(ui, /e\.target\.closest\("\.mq-wait-item:not\(\.mq-wait-soon\)"\)/);
    assert.match(ui, /: `<p class="step-note">\$\{esc\(emptyWaitText\(kinds, r\)\)\}<\/p>`\) \+ comingHtml;/);
});
