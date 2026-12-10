import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the Pickup Form is attached at the documents step and closing accepts it', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /if \(Array\.isArray\(payload\.pickupFormFiles\) && payload\.pickupFormFiles\.length\) \{\s*const saved = saveBase64Files\(db, \{ houseNumber: job\.houseNumber, fileType: "InboundEvidence", files: payload\.pickupFormFiles \}\);\s*job\.inboundPickupFormAt = nowIso\(\);/);
    assert.match(api, /if \(!closeFiles\.length && !job\.inboundPickupFormAt\) \{\s*return sendJson\(res, 422, \{\s*error: "ต้องแนบใบ Cargo Pickup Form หรือหลักฐานการยืนยันจาก EI"/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /pickupFormFiles: pickupFormFiles/);
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /<input id="inboundPickupFormFiles" type="file" accept="image\/\*,application\/pdf" capture="environment" multiple="multiple">/);
    assert.ok(html.indexOf('id="inboundPickupFormFiles"') < html.indexOf('id="docCheckBtn"'), 'Pickup Form sits in the documents section');
});

test('WH3 wizard asks for the Pickup Form first and does not ask again at closing', () => {
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /take\(docs, 'inboundPickupFormFiles', 'ถ่ายรูปใบ Cargo Pickup Form \(คนขับถือมา\)'\);/);
    assert.match(wiz, /if \(!\(j && j\.inboundPickupFormAt\) && !\(f && f\.files && f\.files\.length\)\) return why\(/);
    assert.match(wiz, /ใบ Cargo Pickup Form<\/span><b>' \+ \(j\.inboundPickupFormAt \? 'แนบแล้ว ✓'/);
});
