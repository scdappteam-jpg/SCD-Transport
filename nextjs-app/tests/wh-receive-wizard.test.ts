import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { STEPS, stepFor, blocker, ROLES } = require('../public/legacy/wh-receive-wizard.js');

const arrived = { houseNumber: 'H1', arrivedWh3At: '2026-12-08T01:00:00Z', releaseDocumentReceivedAt: '2026-12-08T01:10:00Z' };
const opened = { ...arrived, inboundDocStatus: 'Found', inboundDocumentCheckedAt: '2026-12-08T01:20:00Z', inboundOpenedAt: '2026-12-08T01:30:00Z' };
const inspected = { ...opened, inboundInspection: { checkedAt: '2026-12-08T01:40:00Z' } };

test('WH3 receiving walks the same order the server enforces', () => {
    assert.deepEqual(STEPS.map((s: { key: string }) => s.key), ['scan', 'docs', 'open', 'inspect', 'count', 'measure', 'tag', 'putaway', 'qa', 'close', 'done']);
    assert.equal(stepFor({}), 'scan');
    assert.equal(stepFor({ job: arrived }), 'docs');
    assert.equal(stepFor({ job: { ...arrived, inboundDocStatus: 'Missing', inboundDocumentCheckedAt: '2026-12-08T01:20:00Z' } }), 'open');
    assert.equal(stepFor({ job: opened }), 'inspect');
    assert.equal(stepFor({ job: inspected }), 'count');
    assert.equal(stepFor({ job: inspected, receiptComplete: true }), 'tag');
    assert.equal(stepFor({ job: inspected, receiptComplete: true, tagged: true }), 'putaway');
    assert.equal(stepFor({ job: { ...inspected, warehouseLocation: 'A-01' }, receiptComplete: true, tagged: true }), 'qa');
    assert.equal(stepFor({ job: { ...inspected, warehouseLocation: 'A-01' }, receiptComplete: true, qaApproved: true }), 'close');
    assert.equal(stepFor({ job: { ...inspected, locationId: 'A-01', inboundClosedAt: '2026-12-08T03:00:00Z' } }), 'done');
});

test('documents saved again after opening send the House back to "open"', () => {
    assert.equal(stepFor({ job: { ...inspected, inboundDocumentCheckedAt: '2026-12-08T02:00:00Z' }, receiptComplete: true }), 'open');
});

test('blockers explain why a step cannot run yet; a hold stops only moving and closing', () => {
    assert.match(blocker({ houseNumber: 'H1' }, 'docs'), /ถึง WH3/);
    assert.match(blocker({ ...arrived, releaseDocumentReceivedAt: '' }, 'docs'), /ใบตรวจปล่อย/);
    assert.equal(blocker({ ...arrived, releaseDocumentReceivedAt: '', shipmentSource: 'CustomerDirect' }, 'docs'), '');
    const held = { ...inspected, inboundHold: { state: 'Open', reason: 'ยอดเกิน' } };
    assert.equal(blocker(held, 'count'), '');
    assert.match(blocker(held, 'putaway'), /ยอดเกิน/);
    assert.match(blocker(held, 'close'), /ยอดเกิน/);
    assert.match(blocker({ ...arrived, csRejected: true }, 'docs'), /CS/);
});

test('the WH3 screen is wired into the phone page for warehouse roles and presses the existing buttons', () => {
    const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
    const src = readFileSync(new URL('../public/legacy/wh-receive-wizard.js', import.meta.url), 'utf8');
    assert.ok(html.indexOf('wh-receive-wizard.js?v=') > html.indexOf('mobile-quality.js?v='), 'loads after mobile.js and mobile-quality.js');
    assert.deepEqual(ROLES, ['WH_Staff', 'WH3_TeamLeader']);
    for (const id of ['confirmInboundHouseBtn', 'docCheckBtn', 'openInboundBtn', 'mInspectBtn', 'inboundReceiptPanel', 'mqFindBtn', 'twinScanBtn', 'closeInboundBtn'])
        assert.match(src, new RegExp(`'${id}'`), id);
    assert.match(src, /\/api\/warehouse\/quality\?query=/, 'reads tag / QC state');
    // The "open the full (old) menu" link was removed: it confused the staff.
    assert.doesNotMatch(src, /scdWhWizardOff|wwFull|เปิดเมนูเต็ม/, 'no way into the old full menu');
    assert.match(src, /\$\('trackType'\)\.value = j\.trackType/, 'put-away keeps the House Track type');
});

test('the TH/EN switch does not cut the WH3 screen text at " / "', () => {
    const src = readFileSync(new URL('../public/legacy/wh-receive-wizard.js', import.meta.url), 'utf8');
    // mobile.js applyLanguage keeps one side of "ไทย / English"; the wizard's own Thai text must opt out.
    for (const id of ['wwHint', 'wwTitle', 'wwHouse', 'wwBlock', 'wwWhy', 'wwGo']) assert.match(src, new RegExp(`id="${id}"[^>]*data-no-i18n`), id);
    for (const id of ['wwOpenInfo', 'wwQa', 'wwCloseInfo', 'wwDone', 'wwJobs', 'wwDriver']) assert.match(src, new RegExp(`id: '${id}'[^}]*'data-no-i18n'`), id);
    assert.match(src, /class: 'ww-l', 'data-no-i18n'/, 'step labels opt out');
    assert.doesNotMatch(src, /<summary>/, 'folded headings opt out');
});

test('Thai-only phone labels with " / " are kept whole by the TH/EN switch', () => {
    const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
    // Not "English / ไทย" pairs: the switch would keep only one half ("F / Master ตรงสินค้า", "เลือกโซน").
    for (const text of ['House / F / Master ตรงสินค้า', 'สแกนรายกล่อง / พาเลท', 'บาร์โค้ดกล่อง / พาเลท', '3. WD / สินค้าพิเศษ Checklist', 'เลือกโซน / ดูความจุ', 'ทะเบียนรถ / คนขับ / รุ่นรถ / ชนิดรถ', 'รูปถ่าย Pallet / Tray / Lot', 'เช็คอิน / เช็คเอาต์', 'เปิด GPS / ตรวจสิทธิ์ตำแหน่ง']) {
        const lines = html.split('\n').filter(line => line.includes(text));
        assert.ok(lines.length, text);
        for (const line of lines) assert.match(line, /data-no-i18n/, text);
    }
});

test('desktop: Thai-only text lists English names with "/" so the TH/EN switch keeps it whole', () => {
    const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    // app.js localizeText keeps one side of "ไทย / English": "มาจาก Line / Email" became "มาจาก Line".
    for (const text of ['Consol Planning/Pickup Report', 'วางข้อมูลจาก Email/Flight Feed']) assert.ok(html.includes(text), text);
    for (const text of ['มาจาก Line/Email', 'แนบ Line/Email', 'ใบชั่ง/Security/Airline/Permit', 'ตรวจเอกสาร Permit/Cargo Transfer/Lithium', 'Packing/Consolidation แล้ว', 'เลือกไฟล์ CSV/Excel']) assert.ok(app.includes(text), text);
});
