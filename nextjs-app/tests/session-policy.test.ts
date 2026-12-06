import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const policy = require('../src/server/session-policy.cjs');
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-06T08:00:00Z');
const session = (id: string, userId: string, minutesAgo: number, extra = {}) => ({
  id, userId, tokenHash: id, createdAt: new Date(NOW - minutesAgo * 60000).toISOString(),
  expiresAt: new Date(NOW + DAY).toISOString(), ...extra,
});

test('staff stay signed in for 30 days; Admin and Executive keep the 12-hour limit unless on a bound phone', () => {
  assert.equal(policy.sessionTtlMs({role: 'Driver'}), 30 * DAY);
  assert.equal(policy.sessionTtlMs({role: 'WH_Staff'}), 30 * DAY);
  assert.equal(policy.sessionTtlMs({role: 'Admin'}), 12 * 60 * 60 * 1000);
  assert.equal(policy.sessionTtlMs({role: 'Executive'}), 12 * 60 * 60 * 1000);
  assert.equal(policy.sessionTtlMs({role: 'Admin'}, true), 30 * DAY);
});

test('300 staff signing in does not sign anyone else out (the old cap kept only 200 sessions company-wide)', () => {
  let sessions: {id: string}[] = [];
  for (let i = 0; i < 300; i++) {
    sessions = policy.sessionsBeforeNewLogin(sessions, `u${i}`, NOW);
    sessions.push(session(`s${i}`, `u${i}`, 300 - i));
  }
  assert.equal(sessions.length, 300);
  assert.ok(sessions.some((item: {id: string}) => item.id === 's0'), 'the first person to sign in is still signed in');
});

test('only a person\'s own oldest sessions make room, expired ones are dropped, test-mode records are left alone', () => {
  const mine = Array.from({length: 8}, (_, i) => session(`m${i}`, 'me', 100 - i));
  const others = [session('o1', 'other', 500), session('gone', 'other', 900, {expiresAt: new Date(NOW - 1).toISOString()}), session('pick', 'me', 1000, {kind: 'TestUserPicker'})];
  const kept = policy.sessionsBeforeNewLogin([...mine, ...others], 'me', NOW).map((item: {id: string}) => item.id);
  assert.deepEqual(kept.filter((id: string) => id.startsWith('m')), ['m3', 'm4', 'm5', 'm6', 'm7'], 'room for the new one: 5 newest kept');
  assert.ok(kept.includes('o1'));
  assert.ok(kept.includes('pick'));
  assert.ok(!kept.includes('gone'));
});

test('both sign-in routes use the policy instead of the 200-session cap and fixed 12 hours', () => {
  const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
  assert.doesNotMatch(api, /authSessions[^;\n]*slice\(-200\)/);
  assert.equal((api.match(/sessionPolicy\.sessionsBeforeNewLogin\(db\.authSessions,\s*user\.id\)/g) || []).length, 2);
  assert.match(api, /sessionPolicy\.sessionTtlMs\(user,true\)/);
  assert.doesNotMatch(api, /expiresInSeconds:\s*43200/);
});

test('the phone asks before logging out', () => {
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /const logoutMobile = async \(\) => \{\s*\/\/[^\n]*\n\s*if \(!window\.confirm\("ออกจากระบบ\?/);
});
