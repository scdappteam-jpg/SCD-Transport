import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decideOldHost, isOldHost, LIVE_ORIGIN} from '../src/server/old-host.ts';

test('only the Render address counts as the old host', () => {
  assert.equal(isOldHost('scd-transport.onrender.com'), true);
  assert.equal(isOldHost('SCD-Transport.onrender.com:443'), true);
  assert.equal(isOldHost('scd-transport.onrender.com, proxy.internal'), true);
  assert.equal(isOldHost('scd-transport.co.th'), false);
  assert.equal(isOldHost('localhost:3000'), false);
  assert.equal(isOldHost('onrender.com.evil.test'), false);
  assert.equal(isOldHost(''), false);
  assert.equal(isOldHost(null), false);
});

test('the live site and local servers are left alone', () => {
  for (const host of ['scd-transport.co.th', 'localhost:4327', undefined]) {
    assert.deepEqual(decideOldHost({host, method: 'POST', pathAndQuery: '/api/people-directory/create', fromBrowser: true}), {kind: 'pass'});
  }
});

test('pages opened on the old address move to the same page on the live site', () => {
  assert.deepEqual(
    decideOldHost({host: 'scd-transport.onrender.com', method: 'GET', pathAndQuery: '/legacy/people-directory.html?tab=1', fromBrowser: true}),
    {kind: 'redirect', location: `${LIVE_ORIGIN}/legacy/people-directory.html?tab=1`, status: 301},
  );
  assert.equal(decideOldHost({host: 'scd-transport.onrender.com', method: 'HEAD', pathAndQuery: '/', fromBrowser: false}).kind, 'redirect');
});

test('a save from a page still open on the old address gets a clear Thai message', () => {
  const decision = decideOldHost({host: 'scd-transport.onrender.com', method: 'POST', pathAndQuery: '/api/people-directory/create', fromBrowser: true});
  assert.equal(decision.kind, 'moved');
  if (decision.kind !== 'moved') return;
  assert.equal(decision.status, 410);
  assert.match(decision.body.error, /scd-transport\.co\.th/);
  assert.equal(decision.body.code, 'MOVED_TO_LIVE_HOST');
});

test('webhooks posting to the old address keep their method and body on the live site', () => {
  assert.deepEqual(
    decideOldHost({host: 'scd-transport.onrender.com', method: 'POST', pathAndQuery: '/api/integrations/n8n-email', fromBrowser: false}),
    {kind: 'redirect', location: `${LIVE_ORIGIN}/api/integrations/n8n-email`, status: 308},
  );
});

test('the Next proxy uses the decision', () => {
  const proxy = readFileSync(new URL('../src/proxy.ts', import.meta.url), 'utf8');
  assert.match(proxy, /export function proxy\(request: NextRequest\)/);
  assert.match(proxy, /decideOldHost\(/);
});
