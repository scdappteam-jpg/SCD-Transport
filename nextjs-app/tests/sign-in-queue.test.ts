import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createApiRequestScheduler} from '../src/server/api-request-scheduler.ts';

const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const adapter = readFileSync(new URL('../src/server/legacy-api-adapter.ts', import.meta.url), 'utf8');
const slice = (from: string, to: string) => api.slice(api.indexOf(from), api.indexOf(to));

function signInRules() {
  const ctx: Record<string, unknown> = {};
  vm.createContext(ctx);
  vm.runInContext(slice('const SIGN_IN_PATHS = ', 'async function handleApi(') + '\nthis.handlesSignIn = handlesSignIn;', ctx);
  return ctx.handlesSignIn as (method: string, pathname: string) => boolean;
}

test('only password sign-in and sign-out skip the workflow queue', () => {
  const handlesSignIn = signInRules();
  assert.equal(handlesSignIn('POST', '/api/auth/login'), true);
  assert.equal(handlesSignIn('GET', '/api/auth/login'), false);
  assert.equal(handlesSignIn('POST', '/api/auth/device/login'), false, 'device sign-in can save a device, so it stays queued');
  assert.equal(handlesSignIn('POST', '/api/auth/test-mode'), false);
  assert.equal(handlesSignIn('POST', '/api/auth/logout'), true, 'sign-out only ends one session');
  assert.equal(handlesSignIn('POST', '/api/attendance/checkin'), false);
});

test('a sign-in is not held up by a slow request already in the queue', async () => {
  const schedule = createApiRequestScheduler();
  const handlesSignIn = signInRules();
  let releaseDashboard = () => {};
  const dashboard = schedule(false, () => new Promise<string>(resolve => { releaseDashboard = () => resolve('dashboard'); }));
  const save = schedule(false, async () => 'save');
  const signIn = schedule(handlesSignIn('POST', '/api/auth/login'), async () => 'signed in');
  assert.equal(await Promise.race([signIn, new Promise(r => setTimeout(() => r('timed out'), 200))]), 'signed in');
  releaseDashboard();
  assert.deepEqual(await Promise.all([dashboard, save]), ['dashboard', 'save']);
});

test('the adapter and the request start use the sign-in rule', () => {
  assert.match(adapter, /Boolean\(apiModule\.handlesSignIn\?\.\(request\.method, pathname\)\)/);
  assert.match(api, /if \(!handlesSignIn\(req\.method, pathname\)\) await refreshDbIfSharedStateChanged\(true, true\);/);
  assert.match(api, /handlesIndependentRead: independentPersonnelReader\.handles,\n\s+handlesSignIn,/);
  assert.match(api, /res\.setHeader\("Server-Timing", `auth;dur=\$\{authMs\}/);
});

test('reloading shared data while a new session is still saving keeps that session', async () => {
  const stored = [{id: 'OLD'}];
  let finishSave = () => {};
  const ctx: Record<string, unknown> = {
    sharedStateEnabled: () => true, sanitizedClone: (rows: unknown[]) => [...rows], nowIso: () => 'now',
    authSessionStateId: () => 'sessions', authSessionPersistPromise: Promise.resolve(),
    stateRequest: async (method: string, _q: string, body: {data: {sessions: unknown[]}}) => {
      if (method === 'GET') return [{data: {sessions: stored}}];
      await new Promise<void>(resolve => { finishSave = () => { stored.splice(0, stored.length, ...body.data.sessions as {id: string}[]); resolve(); }; });
    },
  };
  vm.createContext(ctx);
  vm.runInContext(slice('let authSessionLatest = [];', 'function chunkHash('), ctx);
  ctx.list = [{id: 'OLD'}, {id: 'NEW'}];
  const saving = vm.runInContext('scheduleAuthSessionPersist(list)', ctx);
  await new Promise(r => setTimeout(r, 5));
  const reloaded: {authSessions?: {id: string}[]} = {};
  ctx.reloaded = reloaded;
  await vm.runInContext('loadAuthSessions(reloaded)', ctx);
  assert.deepEqual(reloaded.authSessions?.map(s => s.id), ['OLD', 'NEW'], 'the session being saved is not dropped');
  finishSave();
  await saving;
  const later: {authSessions?: {id: string}[]} = {};
  ctx.later = later;
  await vm.runInContext('loadAuthSessions(later)', ctx);
  assert.deepEqual(later.authSessions?.map(s => s.id), ['OLD', 'NEW'], 'after the save the stored list is used');
});

test('sign-out does not wait for other uploads and saves only the session list', () => {
  assert.match(api, /if \(!SIGN_IN_PATHS\.has\(pathname\) && !handlesSignIn\(req\.method, pathname\)\) await flushSharedStatePersistence\(\);/);
  const logout = api.slice(api.indexOf('pathname === "/api/auth/logout"'), api.indexOf('const fileCookie = storageAccess.syncCookie'));
  assert.match(logout, /if \(sharedStateEnabled\(\)\) await scheduleAuthSessionPersist\(db\.authSessions\)/);
  assert.doesNotMatch(logout.replace(/else writeDb\(db\);/, ''), /writeDb\(/, 'shared mode must not re-upload the whole database');
});
