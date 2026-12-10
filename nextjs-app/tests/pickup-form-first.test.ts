import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the Pickup Form is attached at the documents step and closing accepts it', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /if \(Array\.isArray\(payload\.pickupFormFiles\) && payload\.pickupFormFiles\.length\) \{\s*try \{\s*inboundAttachments\.attach\(job, \{ kind: "pickup", legId: payload\.pickupLegId, files: payload\.pickupFormFiles \}/);
    assert.match(api, /if \(!closeFiles\.length && !inboundAttachments\.pickupCovered\(job\)\) \{\s*const plates[\s\S]{0,300}"ต้องแนบใบ Cargo Pickup Form หรือหลักฐานการยืนยันจาก EI"/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /pickupFormFiles: pickupFormFiles/);
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /<input id="inboundPickupFormFiles" type="file" accept="image\/\*,application\/pdf" capture="environment" multiple="multiple">/);
    assert.ok(html.indexOf('id="inboundPickupFormFiles"') < html.indexOf('id="docCheckBtn"'), 'Pickup Form sits in the documents section (full menu)');
});

test('WH3 wizard asks for the Pickup Form first and does not ask again at closing', () => {
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /docs\.appendChild\(el\('div', \{ class: 'ww-attach'/);
    assert.match(wiz, /var missing = j \? pickupRows\(j\)\.filter\(function \(x\) \{ return !x\.count; \}\) : \[\];\s*if \(missing\.length && !pickupCovered\(j\) && !\(f && f\.files && f\.files\.length\)\) return why\(/);
    assert.match(wiz, /'แนบครบแล้ว ✓'/);
});
