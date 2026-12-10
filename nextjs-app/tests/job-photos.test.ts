import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const photos = require('../src/server/job-photos.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const db = () => ({
    users: [{ id: 'SCD101', name: 'Driver A' }, { id: 'SCD202', name: 'WH B' }, { id: 'SCD303', name: 'Tagger C' }, { id: 'SCD404', name: 'Other D' }],
    attachments: [
        { fileId: 'F1', houseNumber: 'H1', fileType: 'ProductImage', url: '/storage/H1/F1.jpg', mimeType: 'image/jpeg', createdAt: '2026-12-10T01:30:00Z' },
        { fileId: 'F2', houseNumber: 'H1', fileType: 'CargoForm', url: '/storage/H1/F2.pdf', mimeType: 'application/pdf', createdAt: '2026-12-10T01:31:00Z' },
        { fileId: 'F3', houseNumber: 'H1', fileType: 'InboundEvidence', url: '/storage/H1/F3.png', mimeType: 'image/png', createdAt: '2026-12-10T02:10:00Z' },
        { fileId: 'F4', houseNumber: 'H1', fileType: 'TaggingBarcodeEvidence', url: '/storage/H1/F4.jpg', mimeType: 'image/jpeg', createdAt: '2026-12-10T03:00:00Z' },
        { fileId: 'F5', houseNumber: 'H1', fileType: 'PalletPhoto_2', url: '/storage/H1/F5.jpg', mimeType: 'image/jpeg', createdAt: '2026-12-10T04:00:00Z' },
        { fileId: 'F6', houseNumber: 'H1', fileType: 'SomethingNew', url: '/storage/H1/F6.jpg', mimeType: 'image/jpeg', createdAt: '2026-12-10T05:00:00Z' },
        { fileId: 'X1', houseNumber: 'H2', fileType: 'ProductImage', url: '/storage/H2/X1.jpg', createdAt: '2026-12-10T01:00:00Z' }
    ],
    activityLogs: [
        { houseNumber: 'H1', userId: 'SCD101', createdAt: '2026-12-10T01:30:03Z' },
        { houseNumber: 'H1', userId: 'SCD202', createdAt: '2026-12-10T02:10:05Z' },
        { houseNumber: 'H1', userId: 'SCD404', createdAt: '2026-12-10T02:10:07Z' }
    ]
});
const job = { houseNumber: 'H1', customerName: 'Cust', status: 'Stored', tagInspection: { taggedBy: 'SCD303', fileIds: ['F4'] } };

test('job photos are grouped by work stage in stage order, only for this House', () => {
    const out = photos.list(db(), job);
    assert.equal(out.total, 6);
    assert.equal(out.currentStage, 'quality');
    assert.deepEqual(out.groups.map((g: { key: string }) => g.key), ['pickup', 'wh3', 'inbound', 'quality', 'outbound', 'terminal', 'billing', 'other']);
    const by = Object.fromEntries(out.groups.map((g: { key: string; files: { fileId: string }[] }) => [g.key, g.files.map(f => f.fileId)]));
    assert.deepEqual(by.pickup, ['F1', 'F2']);
    assert.deepEqual(by.inbound, ['F3']);
    assert.deepEqual(by.quality, ['F4']);
    assert.deepEqual(by.outbound, ['F5']);
    assert.deepEqual(by.other, ['F6']);
    const f2 = out.groups[0].files[1];
    assert.equal(f2.isImage, false);
    assert.equal(f2.label, 'ใบ Cargo Pickup Form');
});

test('who saved a file: the tag record first, else the one person active within 15 seconds', () => {
    const files = photos.list(db(), job).groups.flatMap((g: { files: unknown[] }) => g.files) as { fileId: string; by: string }[];
    const by = Object.fromEntries(files.map(f => [f.fileId, f.by]));
    assert.equal(by.F1, 'SCD101 · Driver A');
    assert.equal(by.F4, 'SCD303 · Tagger C');
    assert.equal(by.F3, '', 'two people active at the same time: not guessed');
    assert.equal(by.F6, '');
});

test('ZIP names sort by stage then time and keep only safe characters', () => {
    const name = photos.zipName({ fileId: 'F1', fileType: 'ProductImage', url: '/storage/H1/F1.jpg', createdAt: '2026-12-10T01:30:00Z', stage: 'pickup' }, 0);
    assert.equal(name, '01-pickup/20261210-0830_ProductImage_F1.jpg');
    const odd = photos.zipName({ fileId: '../F9', fileType: 'a b/c', url: '/x/F9.pdf', createdAt: '', stage: 'other' }, 7);
    assert.equal(odd, '08-other/nodate_abc_F9.pdf');
});

test('the photo API checks the role; drivers and customers are left out', () => {
    assert.ok(!photos.VIEW_ROLES.includes('Driver'));
    assert.ok(!photos.VIEW_ROLES.includes('EI_Customer'));
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/jobs\/photos" \|\| pathname === "\/api\/jobs\/photos\/zip"/);
    assert.match(api, /const actor = requireSessionRole\(db, req, jobPhotos\.VIEW_ROLES\);\n\s+if \(!actor\) return sendJson\(res, 403, \{ error: "ไม่มีสิทธิ์ดูรูปของงาน" \}\);/);
});

test('web and phone open the same gallery', () => {
    const web = read('../public/legacy/app.js');
    assert.match(web, /window\.JobPhotos\.open\(houseNumber, jobPhotoWebOptions\(step \? \{ step \} : null\)\);/);
    assert.match(web, /function jobPhotoWebOptions\(extra\) \{\n\s+return Object\.assign\(\{\n\s+url: apiUrl,/);
    assert.match(web, /id="jqvPhotos" data-no-i18n>ดูรูปทั้งหมดของงาน<\/button>/);
    assert.match(read('../public/legacy/index.html'), /id="selectedOrderPhotos" data-no-i18n hidden>ดูรูปทั้งหมดของงาน<\/button>/);
    const mobile = read('../public/legacy/mobile.js');
    assert.match(mobile, /window\.JobPhotos\.open\(houseNumber, \{ url: apiUrl, headers: \(\) => mobileSessionHeaders\(\) \}\);/);
    const html = read('../public/legacy/mobile.html');
    assert.match(html, /data-mobile-tab="photos"/);
    assert.match(html, /<section class="mobile-panel" id="tab-photos" data-no-i18n>/);
    const g = read('../public/legacy/job-photos.js');
    assert.match(g, /'\/api\/jobs\/photos\/zip\?houseNumber=' \+ encodeURIComponent\(data\.houseNumber\)/);
    assert.match(g, /window\.JobPhotos = \{ open: open, close: close, counts: counts, STEPS: STEPS \};/);
});

test('each operation timeline step opens only its own photos', () => {
    const vm = require('node:vm');
    const ctx: Record<string, unknown> = { window: {}, document: { getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}) } };
    vm.createContext(ctx);
    vm.runInContext(read('../public/legacy/job-photos.js'), ctx);
    const steps = (ctx.window as { JobPhotos: { STEPS: Record<string, { test: (f: unknown) => boolean }> } }).JobPhotos.STEPS;
    const hit = (f: { stage: string; fileType: string }) => Object.keys(steps).filter(k => steps[k].test(f));
    assert.deepEqual(hit({ stage: 'wh3', fileType: 'WH3ArrivalPhoto' }), ['pickup']);
    assert.deepEqual(hit({ stage: 'quality', fileType: 'QABarcodeEvidence' }), ['inbound']);
    assert.deepEqual(hit({ stage: 'outbound', fileType: 'CargoTransferPermit' }), ['docs']);
    assert.deepEqual(hit({ stage: 'terminal', fileType: 'TerminalQueueEvidence' }), ['aot']);
    assert.deepEqual(hit({ stage: 'terminal', fileType: 'MasterWeightSlip' }), ['weight']);
    assert.deepEqual(hit({ stage: 'terminal', fileType: 'MasterReXRayEvidence' }), ['xray']);
    assert.deepEqual(hit({ stage: 'outbound', fileType: 'LoadingDetail_3' }), ['loading']);
    assert.deepEqual(hit({ stage: 'billing', fileType: 'InvoiceDocument' }), ['billing']);
    const web = read('../public/legacy/app.js');
    for (const key of Object.keys(steps)) assert.match(web, new RegExp(`photoKey: "${key}"`));
    assert.match(web, /data-photo-step="\$\{step\.photoKey \|\| ""\}"/);
    assert.match(web, /fillTimelinePhotos\(job\);/);
});
