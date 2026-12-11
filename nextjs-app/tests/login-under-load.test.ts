import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const auth = require('../src/server/attendance-device-auth.cjs');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const slice = (from: string, to: string) => api.slice(api.indexOf(from), api.indexOf(to));
const persistCode = slice('let persistLatestDb = null;', 'let lastMirrorError = null;');
const authCode = slice('let authSessionLatest = [];', 'async function loadAuthSessions(');

function persistContext(commit: (expected: string) => Promise<string>) {
  const uploads: {expected: string; users: number}[] = [];
  const ctx: Record<string, unknown> = {
    crypto: {randomUUID: () => Math.random().toString(36)},
    sharedStateEnabled: () => true,
    sanitizedClone: (db: {users: unknown[]}) => ({users: [...db.users]}),
    snapshotVersions: new WeakMap(),
    dbPersistPromise: Promise.resolve(),
    dbCacheUpdatedAt: 'v0', dbCache: null, pendingSnapshot: null, lastStateWriteError: null,
    supabaseHealth: {pendingWrites: 0},
    markSupabaseOk: () => {}, markSupabaseFailed: () => {}, queueRetry: () => {},
  };
  ctx.persistDbToSupabase = async (snapshot: {users: unknown[]}, expected: string) => {
    uploads.push({expected, users: snapshot.users.length});
    ctx.dbCacheUpdatedAt = await commit(expected);
  };
  vm.createContext(ctx);
  vm.runInContext(persistCode, ctx);
  return {ctx, uploads};
}

test('many saves during one upload are sent as one more upload, based on the version just committed', async () => {
  let version = 0;
  const {ctx, uploads} = persistContext(async expected => {
    await new Promise(r => setTimeout(r, 20));
    assert.equal(expected, `v${version}`, 'each upload must expect the latest committed version');
    return `v${++version}`;
  });
  const db = {users: [] as number[]};
  ctx.dbCache = db;
  for (let i = 0; i < 50; i++) {
    db.users.push(i);
    vm.runInContext('scheduleSupabasePersist(dbCache)', ctx);
    if (i === 0) await new Promise(r => setTimeout(r, 5));
  }
  await ctx.dbPersistPromise;
  assert.equal(uploads.length, 2);
  assert.equal(uploads[1].users, 50, 'the last upload carries every queued save');
  assert.equal(ctx.lastStateWriteError, null);
  assert.equal(ctx.pendingSnapshot, null);
});

test('a save on a cache that was reloaded underneath it is refused, not uploaded over newer data', async () => {
  const {ctx, uploads} = persistContext(async () => 'v1');
  const stale = {users: [1]};
  ctx.dbCache = {users: [1, 2]};
  ctx.stale = stale;
  vm.runInContext('scheduleSupabasePersist(stale)', ctx);
  await ctx.dbPersistPromise;
  assert.equal(uploads.length, 0);
  assert.equal((ctx.lastStateWriteError as {code: string}).code, 'STATE_WRITE_CONFLICT');
});

test('sign-in sessions saved at the same time share one upload with the full list', async () => {
  const posts: unknown[][] = [];
  const ctx: Record<string, unknown> = {
    sharedStateEnabled: () => true, sanitizedClone: (rows: unknown[]) => [...rows], nowIso: () => 'now',
    authSessionStateId: () => 'sessions', authSessionPersistPromise: Promise.resolve(),
    stateRequest: async (_m: string, _q: string, body: {data: {sessions: unknown[]}}) => { posts.push(body.data.sessions); await new Promise(r => setTimeout(r, 10)); },
  };
  vm.createContext(ctx);
  vm.runInContext(authCode, ctx);
  const waits = [];
  let sessions: number[] = [];
  for (let i = 0; i < 30; i++) { sessions = [...sessions, i]; ctx.list = sessions; waits.push(vm.runInContext('scheduleAuthSessionPersist(list)', ctx)); }
  await Promise.all(waits);
  assert.ok(posts.length <= 2, `expected at most 2 uploads, got ${posts.length}`);
  assert.equal(posts.at(-1)!.length, 30);
});

test('async PIN hashing matches the existing scrypt format both ways', async () => {
  const encoded = await auth.pinHashAsync('482913');
  assert.match(encoded, /^scrypt\$/);
  assert.equal(auth.pinMatches('482913', encoded), true);
  assert.equal(await auth.pinMatchesAsync('482913', encoded), true);
  assert.equal(await auth.pinMatchesAsync('482914', encoded), false);
  assert.equal(await auth.pinMatchesAsync('482913', auth.pinHash('482913')), true);
  assert.equal(await auth.pinMatchesAsync('482913', 'plain'), false);
});

test('sign-in and PIN change no longer block the server with synchronous hashing', () => {
  const login = slice('if (req.method === "POST" && pathname === "/api/auth/login")', 'if (req.method === "POST" && pathname === "/api/auth/device/login")');
  const change = slice('if (req.method === "POST" && pathname === "/api/auth/change-password")', 'if (req.method === "GET" && pathname === "/api/people-directory")');
  assert.match(login, /await serverPasswordMatchesAsync\(/);
  assert.doesNotMatch(login, /[^c]serverPasswordMatches\(/);
  assert.match(change, /await attendanceDeviceAuth\.pinHashAsync\(/);
  assert.doesNotMatch(change, /attendanceDeviceAuth\.pinHash\(/);
});

function popupContext() {
  const make = () => {
    const el: Record<string, unknown> = {hidden: false, textContent: '', innerHTML: '', children: [] as unknown[], setAttribute() {}, appendChild(child: unknown) { (el.children as unknown[]).push(child); }};
    el.querySelector = (sel: string) => (el.parts as Record<string, unknown>)[sel];
    return el;
  };
  const byId: Record<string, unknown> = {};
  const document = {
    head: make(), body: {appendChild(node: Record<string, unknown>) { node.parts = {'.scd-wait-title': make(), '.scd-wait-detail': make(), '.scd-wait-wait': make()}; byId[node.id as string] = node; }},
    getElementById: (id: string) => byId[id] || null,
    createElement: () => make(),
  };
  const ctx = vm.createContext({window: {}, document, Date, setInterval, clearInterval});
  vm.runInContext(readFileSync(new URL('../public/legacy/wait-popup.js', import.meta.url), 'utf8'), ctx);
  return {popup: (ctx.window as {SCDWaitPopup: {run: (t: string, d: string, w: () => Promise<unknown>) => Promise<unknown>; isBusy: () => boolean}}).SCDWaitPopup, byId};
}

test('the waiting pop-up shows during the work, ignores a second tap, and always closes', async () => {
  const {popup, byId} = popupContext();
  let finish!: () => void;
  let calls = 0;
  const first = popup.run('กำลังเข้าสู่ระบบ…', 'กรุณารอสักครู่', () => { calls++; return new Promise<void>(r => { finish = r; }); });
  const overlay = byId.scdWaitPopup as {hidden: boolean; parts: Record<string, {textContent: string}>};
  assert.equal(overlay.hidden, false);
  assert.equal(overlay.parts['.scd-wait-title'].textContent, 'กำลังเข้าสู่ระบบ…');
  assert.equal(await popup.run('again', '', async () => { calls++; }), undefined);
  assert.equal(calls, 1, 'a second tap while waiting does not send again');
  finish(); await first;
  assert.equal(overlay.hidden, true);
  await assert.rejects(popup.run('x', '', async () => { throw new Error('offline'); }));
  assert.equal(overlay.hidden, true);
  assert.equal(popup.isBusy(), false);
});

test('phone, web and directory sign-in and PIN change use the waiting pop-up', () => {
  const read = (p: string) => readFileSync(new URL(`../public/legacy/${p}`, import.meta.url), 'utf8');
  assert.match(read('mobile.js'), /withBusyOverlay\("กำลังเข้าสู่ระบบ…", submitMobileLoginNow\)/);
  assert.match(read('mobile.js'), /withBusyOverlay\("กำลังบันทึก PIN ใหม่…", saveMobileCredentialNow\)/);
  assert.match(read('app.js'), /withBusyOverlay\("กำลังเข้าสู่ระบบ…", submitWebLoginNow\)/);
  assert.match(read('app.js'), /withBusyOverlay\("กำลังบันทึก PIN ใหม่…", saveWebCredentialNow\)/);
  assert.match(read('people-directory.js'), /addEventListener\("click", signInWithPopup\)/);
  for (const page of ['mobile.html', 'index.html', 'people-directory.html']) assert.match(read(page), /wait-popup\.js\?v=20261204/);
});

const PHONE = 'phone_a_'.padEnd(48, 'x');

test('device sign-in reports a new binding once, and honours an async PIN result', () => {
  const db = {users: [{id: 'u1', code: 'SCD1', status: 'Active', pinHash: auth.pinHash('482913')}], attendanceDeviceBindings: [] as unknown[]};
  const first = auth.authenticate(db, {login: 'SCD1', pin: '482913', deviceToken: PHONE, at: new Date().toISOString()});
  assert.equal(first.created, true);
  const again = auth.authenticate(db, {login: 'SCD1', pin: 'ignored', pinMatched: true, deviceToken: PHONE, at: new Date().toISOString()});
  assert.equal(again.created, false);
  assert.throws(() => auth.authenticate(db, {login: 'SCD1', pin: '482913', pinMatched: false, deviceToken: PHONE, at: new Date().toISOString()}), /กรุณาใส่รหัสที่คุณตั้งไว้/);
});

test('device sign-in does not wait behind other saves or photo uploads', () => {
  const adapter = readFileSync(new URL('../src/server/legacy-api-adapter.ts', import.meta.url), 'utf8');
  assert.match(adapter, /pathname === "\/api\/auth\/test-mode" \|\| pathname === "\/api\/auth\/device\/login"\) \{\s*await legacyApi\.flushAuthSessionPersistence\(\)/);
  assert.match(api, /const SIGN_IN_PATHS = new Set\(\["\/api\/auth\/login", "\/api\/auth\/device\/login", "\/api\/auth\/test-mode"\]\)/);
  assert.match(api, /if \(!SIGN_IN_PATHS\.has\(pathname\) && !handlesSignIn\(req\.method, pathname\)\) await flushSharedStatePersistence\(\);/);
  const device = slice('if (req.method === "POST" && pathname === "/api/auth/device/login")', '// Truck QR links authenticate');
  assert.match(device, /await attendanceDeviceAuth\.pinMatchesAsync\(/);
  assert.match(device, /result\.created\?flushMutationPersistence\(\):null/);
});

test('large state uploads get longer time limits instead of being cut off at 3 s', () => {
  const stateHttp = require('../src/server/state-http.cjs');
  assert.equal(stateHttp.limitsFor(undefined), undefined);
  assert.equal(stateHttp.limitsFor('x'.repeat(1000)), undefined);
  assert.deepEqual(stateHttp.limitsFor('x'.repeat(300 * 1024)), {attemptMs: 20000, totalMs: 45000, attempts: 2});
});

test('the check-in sign-in page gives up after 40 s with a clear message', () => {
  const page = readFileSync(new URL('../src/app/attendance-auth/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /setTimeout\(\(\)=>controller\.abort\(\),40000\)/);
  assert.match(page, /ระบบตอบช้ากว่าปกติ กรุณากดยืนยันอีกครั้ง/);
});

test('saving twice in a row leaves the stored jobs unchanged, so they are not re-uploaded', () => {
  const flightRisk = require('../src/server/flight-risk.cjs');
  const job = {houseNumber: 'H1', flightNo: 'TG123', flightTime: new Date(Date.now() + 30 * 3600000).toISOString(), status: 'Pending', minutesToAirportDue: 5};
  const db = {jobs: [job], alerts: []};
  flightRisk.refresh(db, {now: Date.now()});
  const first = JSON.stringify(db.jobs);
  flightRisk.refresh(db, {now: Date.now() + 1234});
  assert.equal(JSON.stringify(db.jobs), first);
  assert.equal('minutesToAirportDue' in job, false);
  assert.equal(typeof flightRisk.derive(job).minutesToAirportDue, 'number');
});

test('people arriving together share one shared-state reload', async () => {
  const code = slice('let dbLoadRunning = null;', 'async function loadDbFromSupabaseNow(');
  let loads = 0;
  const ctx = vm.createContext({loadDbFromSupabaseNow: async () => { loads++; await new Promise(r => setTimeout(r, 10)); }});
  vm.runInContext(code, ctx);
  await Promise.all(Array.from({length: 40}, () => vm.runInContext('loadDbFromSupabase()', ctx)));
  assert.equal(loads, 1);
  await vm.runInContext('loadDbFromSupabase()', ctx);
  assert.equal(loads, 2, 'a later request still gets a fresh reload');
});

test('opening the people directory reloads only when the shared data changed', () => {
  const route = slice('if (req.method === "GET" && pathname === "/api/people-directory")', 'if (req.method === "POST" && pathname === "/api/people-directory/create")');
  assert.equal((route.match(/refreshDbIfSharedStateChanged\(true, true\)/g) || []).length, 2);
  assert.doesNotMatch(route, /refreshDbIfSharedStateChanged\(true\)/);
});
