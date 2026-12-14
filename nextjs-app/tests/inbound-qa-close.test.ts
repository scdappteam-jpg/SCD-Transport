import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const attachments = require('../src/server/inbound-attachments.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('EI proof attached at the documents step covers a lost Pickup Form', () => {
    const job: Record<string, unknown> = { houseNumber: '4849000009', vehiclePlate: 'SIT-1' };
    assert.equal(attachments.pickupCovered(job), false);
    const result = attachments.attach(job, { kind: 'ei', files: ['data:image/jpeg;base64,AAAA'] }, 'SIT-wh', (_type: string, files: unknown[]) => files.length, '2026-12-10T05:00:00Z');
    assert.equal(result.kind, 'ei');
    assert.equal(job.inboundEiEvidenceCount, 1);
    assert.equal(attachments.pickupCovered(job), true);
    assert.equal(attachments.pickupStatus(job).complete, false, 'the forms themselves are still missing');
    const withForm: Record<string, unknown> = { houseNumber: '4849000010' };
    attachments.attach(withForm, { kind: 'pickup', files: ['x'] }, 'SIT-wh', (_t: string, f: unknown[]) => f.length, '2026-12-10T05:00:00Z');
    assert.equal(attachments.pickupCovered(withForm), true);
});

test('server: QC may close the receipt; closing accepts the Pickup Form or EI proof; QC sees Houses waiting to close', () => {
    const api = read('../src/server/legacy-api.cjs');
    const close = api.slice(api.indexOf('    if (req.method === "POST" && pathname === "/api/inbound/close")'));
    assert.match(close.slice(0, 600), /requireSessionRole\(db, req, \[ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector" \]\)/);
    assert.match(close, /if \(!closeFiles\.length && !inboundAttachments\.pickupCovered\(job\)\)/);
    // QC approval, Location and count are still checked before closing.
    assert.match(close.slice(0, 1500), /warehouseQuality\.assertStoredLocation\(db,job\);/);
    const meeting = read('../src/server/meeting-api.cjs');
    assert.match(meeting, /query\.waiting==='close'\?j=>qa\.approved\(j\)&&Boolean\(j\.inboundOpenedAt\)&&!j\.inboundClosedAt&&Boolean\(j\.warehouseLocation\|\|j\.locationId\)&&!j\.csRejected/);
    assert.match(meeting, /inboundOpenedAt:j\.inboundOpenedAt\|\|'',inboundClosedAt:j\.inboundClosedAt\|\|''/);
});

test('receive steps: Pickup Form (or EI proof) required at step 1; after put-away the receiver hands off to QC', () => {
    const wiz = read('../public/legacy/wh-receive-wizard.js');
    assert.match(wiz, /case 'docs': return \['บันทึกเอกสาร', function \(\) \{\s*if \(j && !pickupCovered\(j\)\) return why\(/);
    assert.match(wiz, /data-kind="ei"/);
    assert.match(wiz, /case 'qa': return \['สแกน House ถัดไป', nextHouse\];/);
    assert.match(wiz, /\{ key: 'qa', title: 'ส่งต่อให้ QC แล้ว'/);
    assert.match(wiz, /closeAttach\.hidden = pickupCovered\(j\);/);
});

test('Tag/QC screen: QC closes the receipt after passing it; Houses waiting to close are listed', () => {
    const q = read('../public/legacy/mobile-quality.js');
    assert.match(q, /const CLOSERS = \[ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector" \];/);
    assert.match(q, /closeHouse = kind !== "tag" && openInbound\(qualityJob\) && CLOSERS\.includes\(role\(\)\) \? house : "";/);
    assert.match(q, /await api\("\/api\/inbound\/close", \{ requestId: crypto\.randomUUID\(\), houseNumber: house, userId: me\(\), evidenceFiles: \[\] \}\);/);
    assert.match(q, /\.\.\.\(INSPECTORS\.includes\(r\) && CLOSERS\.includes\(r\) \? \[ "close" \] : \[\]\)/);
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /<button id="mqCloseBtn" type="button" class="primary-command" hidden>ปิดงานรับเข้า<\/button>/);
    assert.match(html, /<button id="mqCloseDoneBtn" type="button" class="primary-command" hidden>ปิดงานรับเข้า<\/button>/);
});

test('Move Location is its own menu with a three-step screen', () => {
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /data-mobile-tab="move"/);
    assert.match(html, /<section class="mobile-panel" id="tab-move" data-no-i18n>/);
    for (const id of ['mvHouse', 'mvLoc', 'mvLocPick', 'mvCarton', 'mvCartons', 'mvGo']) assert.match(html, new RegExp('id="' + id + '"'), id);
    assert.match(html, /<script src="move-tab\.js\?v=\d+[^"]*"><\/script>/);
    const tab = read('../public/legacy/move-tab.js');
    assert.match(tab, /await api\('\/api\/inbound\/move-location', \{ houseNumber: job\.houseNumber, newLocationId: to,/);
    assert.match(tab, /if \(!scans\.length\) \{ why\('ยิงบาร์โค้ดกล่องที่ย้ายอย่างน้อย 1 กล่องก่อน'\); return; \}/);
    assert.match(tab, /window\.MoveTab = \{ open: open, init: init \};/);
    assert.match(read('../public/legacy/mobile-quality.js'), /if \(house && window\.MoveTab\) window\.MoveTab\.open\(house\);/);
});

test('Receiving wizard: Refresh and Move Location buttons on the hand-off, close and done steps', () => {
    const w = read('../public/legacy/wh-receive-wizard.js');
    assert.match(w, /<div class="ww-tools" id="wwTools" data-no-i18n hidden><button type="button" id="wwRefresh">↻ รีเฟรชสถานะ<\/button><button type="button" id="wwMoveLoc">ย้าย Location<\/button><\/div>/);
    assert.match(w, /var tools = \['qa', 'close', 'done'\]\.indexOf\(key\) >= 0 && Boolean\(j\);/);
    assert.match(w, /\$\('wwMoveLoc'\)\.hidden = !tools \|\| !\(j\.warehouseLocation \|\| j\.locationId\) \|\| !window\.MoveTab/);
    assert.match(w, /if \(j && window\.MoveTab\) window\.MoveTab\.open\(j\.houseNumber\);/);
    // Refresh reloads the jobs and this House's tag/QC state under the wait pop-up.
    assert.match(w, /\.then\(function \(\) \{ var k = job\(\) \|\| j; return k \? loadQa\(k, true\) : null; \}\);/);
});

test('Receiving wizard asks before the receiver closes the receipt (QC normally closes it)', () => {
    const w = read('../public/legacy/wh-receive-wizard.js');
    assert.match(w, /var close = function \(\) \{ \$\('closeInboundBtn'\)\.click\(\); \};/);
    assert.match(w, /window\.showConfirmSheet\('ปิดงานรับเข้า House ' \+ \(j \? j\.houseNumber : ''\) \+ '\?',/);
    assert.match(w, /'ปกติ QC เป็นคนกดปิดงานนี้ที่แท็บแท็ก\/QC กด ยืนยัน เฉพาะเมื่อแน่ใจว่าต้องปิดเอง', close, function \(\) \{\}\);/);
    assert.doesNotMatch(w, /\n {8}\$\('closeInboundBtn'\)\.click\(\);\n {6}\}\];/);
});
