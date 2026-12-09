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
  assert.match(html, /mobile-quality\.js\?v=[^"]*qcwait=5/);
});
