import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('QC search can list only Houses waiting for a tag, QA or a pair scan', () => {
  const api = read('../src/server/meeting-api.cjs');
  assert.match(api, /query\.waiting==='tag'\?j=>Boolean\(j\.inboundReceipt\)&&!j\.tagInspection/);
  assert.match(api, /query\.waiting==='qa'\?j=>Boolean\(j\.tagInspection\)&&Boolean\(j\.warehouseLocation\|\|j\.locationId\)&&!qa\.approved\(j\)/);
  assert.match(api, /query\.waiting==='pair'\?j=>Boolean\(j\.qaApproval\|\|j\.pairScanRef\|\|j\.pairScanAt\)&&pairScan\.required\(j\)/);
});

test('phone QC is one step per screen: pick a House, tag type, photo + confirm, done', () => {
  const js = read('../public/legacy/mobile-quality.js');
  const html = read('../public/legacy/mobile.html');
  for (const id of ['mqStepper', 'mqStepNo', 'mqBack', 'mqWaitSection', 'mqWaitList', 'mqNext', 'mqTagSection', 'mqTagFields', 'mqPhotoFields', 'mqTypeNext', 'mqPhotoCount', 'mqDoneSection', 'mqNextHouseBtn']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(js, /\/api\/warehouse\/quality\?waiting=/);
  assert.match(js, /ต้องให้เพื่อนคนอื่นสแกนตรวจ QA/, 'tagger cannot QA their own tag');
  assert.match(js, /const FLOW_STEPS = \{ tag: \[ "pick", "type", "photo" \], qa: \[ "pick", "photo" \]/);
  assert.match(js, /byId\("mqTagBtn"\)\.disabled = byId\("mqQaBtn"\)\.disabled = photos\.length < need/, 'confirm only after enough photos');
  assert.match(html, /mobile-quality\.js\?v=[^"]*qcwait=9/);
});

test('WH staff may QA a House someone else tagged, never their own', async () => {
  const { createRequire } = await import('node:module');
  const qa = createRequire(import.meta.url)('../src/server/warehouse-quality.cjs');
  const job = () => ({ houseNumber: 'H1', tagInspection: { revision: 1, mode: 'Single', tags: [], taggedBy: 'u-tagger' } });
  const db = { jobs: [] };
  const msg = (actor: object, j = job()) => { try { qa.approvalPlan(db, j, actor, { expectedRevision: 0 }, [], 'now'); return 'ok'; } catch (e) { return (e as Error).message; } };
  assert.match(msg({ id: 'u-tagger', role: 'WH_Staff' }), /คนละคน/, 'own tag blocked');
  assert.match(msg({ id: 'u-other', role: 'WH_Staff' }), /แท็กเปลี่ยนแล้ว/, 'role passes, then the revision check runs');
  assert.match(msg({ id: 'u-lead', role: 'WH3_TeamLeader' }), /แท็กเปลี่ยนแล้ว/);
  assert.doesNotMatch(msg({ id: 'u-x', role: 'Driver' }), /แท็กเปลี่ยนแล้ว/, 'drivers still cannot QA');
  const js = read('../public/legacy/mobile-quality.js');
  assert.match(js, /if \(kind === "qa" && j\.tagInspection\?\.taggedBy === mine\) continue;/);
});

test('receive wizard opens the step QC screen and QC offers the way back to receiving', () => {
  const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../public/legacy/mobile-quality.js', import.meta.url), 'utf8');
  const wiz = readFileSync(new URL('../public/legacy/wh-receive-wizard.js', import.meta.url), 'utf8');
  assert.match(html, /id="mqReturnBtn"/);
  assert.match(html, /id="mqReturnBtn2"/);
  assert.match(js, /window\.MobileQuality = \{ findQuality, openFromInbound, openFromOutbound,/);
  assert.match(js, /"กลับไปงานรับเข้า"/);
  assert.match(wiz, /window\.MobileQuality\.openFromInbound\(j\.houseNumber\)/);
});

test('WH staff may pair-scan; outbound load step sends them to it when Master/Flight changed', async () => {
  const { createRequire } = await import('node:module');
  const pair = createRequire(import.meta.url)('../src/server/pair-scan.cjs');
  assert.ok(pair.SCAN_ROLES.includes('WH_Staff') && pair.SCAN_ROLES.includes('WH3_TeamLeader'));
  assert.ok(!pair.SCAN_ROLES.includes('Driver'));
  const wiz = readFileSync(new URL('../public/legacy/outbound-wizard.js', import.meta.url), 'utf8');
  assert.match(wiz, /if \(j && j\.pairScanRequired\) return \['สแกนคู่ House \+ Master ก่อนโหลด'/);
  const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
  assert.match(api, /pairScanRequired: Boolean\(job\.qaApproval \|\| job\.pairScanRef \|\| job\.pairScanAt\) && pairScan\.required\(job\)/);
});
