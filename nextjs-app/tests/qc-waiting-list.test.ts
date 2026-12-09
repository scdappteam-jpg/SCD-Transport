import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('QC search can list only Houses waiting for a tag, QA or a pair scan', () => {
  const api = read('../src/server/meeting-api.cjs');
  assert.match(api, /query\.waiting==='tag'\?j=>Boolean\(j\.inboundReceipt\)&&!j\.tagInspection/);
  assert.match(api, /query\.waiting==='qa'\?j=>Boolean\(j\.tagInspection\)&&!qa\.approved\(j\)/);
  assert.match(api, /query\.waiting==='pair'\?j=>Boolean\(j\.qaApproval\|\|j\.pairScanRef\|\|j\.pairScanAt\)&&pairScan\.required\(j\)/);
});

test('phone QC shows a waiting list, a next-step line and hides step 2 when there is nothing to do', () => {
  const js = read('../public/legacy/mobile-quality.js');
  const html = read('../public/legacy/mobile.html');
  for (const id of ['mqWaitSection', 'mqWaitList', 'mqWaitRefresh', 'mqNext', 'mqTagSection', 'mqTagFields']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(js, /\/api\/warehouse\/quality\?waiting=/);
  assert.match(js, /ต้องให้ QA คนอื่นสแกนตรวจ/, 'tagger cannot QA their own tag');
  assert.match(js, /byId\("mqTagSection"\)\.hidden = !step\.act/);
  assert.match(html, /mobile-quality\.js\?v=[^"]*qcwait=6/);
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
  assert.match(js, /if \(kind === "qa" && j\.tagInspection\?\.taggedBy === me\) continue;/);
});
