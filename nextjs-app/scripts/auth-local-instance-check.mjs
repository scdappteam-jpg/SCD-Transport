// Separate-instance check for AUTH_BACKEND=local (needs `next build` first).
//   node scripts/auth-local-instance-check.mjs "$PWD"
// Runs the production build on its own port with throw-away folders and
// synthetic accounts whose credentials are generated here and never printed.
// No real Supabase, no production data.  The last part rehearses a rollback to
// AUTH_BACKEND=supabase against a small in-process stand-in for Supabase
// (app_state, user_profiles, /auth/v1/token) on 127.0.0.1.
import {spawn, execFileSync} from 'node:child_process';
import http from 'node:http';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const APP = process.argv[2];
const require = createRequire(path.join(APP, 'package.json'));
const bcrypt = require('bcryptjs');
const deviceAuth = require(path.join(APP, 'src/server/attendance-device-auth.cjs'));
const PORT = 39418, FAKE_PORT = 39419;
const BASE = `http://127.0.0.1:${PORT}`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'scd-auth-instance-'));
const DATA = path.join(T, 'data'), PUBLIC = path.join(T, 'storage'), IMPORT = path.join(T, 'auth-import.json');
[DATA, PUBLIC].forEach(d => fs.mkdirSync(d, {recursive: true}));
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok}); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

// 6-digit codes that pass the "not too easy" rule; never printed.
const code = () => { for (;;) { const v = String(crypto.randomInt(100000, 1000000)); try { deviceAuth.validatePin(v, {code: ''}); return v; } catch {} } };
const cred = {migrated: code(), migratedOld: code(), noHashOld: code(), local: code(), admin: code(), migratedPin: code(), changed: code(), temp: code(), temp2: code(), setPin: code(), stay: code(), dropOld: code(), dropSupabase: code(), temp3: code(), banOld: code(), banPin: code(), banTemp: code(), pend: code(), pendTemp: code(), pendSupabase: code(), localNew: code(), pendPin: code()};
const goHash = p => bcrypt.hashSync(p, 10).replace(/^\$2b\$/, '$2a$'); // Supabase writes $2a$
const exportedAt = new Date(Date.now() - 60e3).toISOString();
const beforeExport = new Date(Date.now() - 864e5).toISOString();

// Supabase Auth as it stood at the export.  TDROP is a Supabase Auth account
// that the export lost (it is in the source list, not in the file).
// TBAN was banned in Supabase at the export.
const supabaseUsers = {
    TMIG: {password: cred.migrated}, TNOHASH: {password: null}, TSTAY: {password: cred.stay}, TDROP: {password: cred.dropSupabase},
    TBAN: {password: cred.banOld, bannedUntil: '2099-01-01T00:00:00Z'}, TPEND: {password: cred.pend},
};
for (const [id, u] of Object.entries(supabaseUsers)) Object.assign(u, {authUserId: crypto.randomUUID(), email: `${id.toLowerCase()}@test.invalid`, updatedAt: beforeExport});
const appIds = ['TADMIN', 'TMIG', 'TNOHASH', 'TSTAY', 'TLOCAL', 'TDROP', 'TBAN', 'TPEND'];
// The file is built from exports that both lost TDROP, so TDROP is in neither
// list of the file ("removed entirely").  The fresh lists used by verify have it.
const appIdsAtBuild = appIds.filter(id => id !== 'TDROP');
const exportRows = ['TMIG', 'TNOHASH', 'TSTAY', 'TBAN', 'TPEND'].map(id => ({legacy_user_id: id, auth_user_id: supabaseUsers[id].authUserId,
    encrypted_password: supabaseUsers[id].password ? goHash(supabaseUsers[id].password) : null, blocked: Boolean(supabaseUsers[id].bannedUntil)}));
const writeJson = (name, value) => { const f = path.join(T, name); fs.writeFileSync(f, JSON.stringify(value), {mode: 0o600}); return f; };
// Import file built by the real builder from the two exports.
const builder = path.join(APP, 'scripts/auth-import-build.cjs');
execFileSync(process.execPath, [builder, 'build', writeJson('export.json', {exportedAt, managedCount: exportRows.length, rows: exportRows}),
    writeJson('app-users-at-build.json', appIdsAtBuild), IMPORT], {stdio: 'pipe'});
writeJson('app-users.json', appIds);

const banSessionToken = crypto.randomBytes(32).toString('base64url');
const user = (id, role, extra = {}) => ({id, code: id, name: `Test ${id}`, role, status: 'Active', ...extra});
fs.writeFileSync(path.join(DATA, 'db.json'), JSON.stringify({
    users: [
        user('TADMIN', 'Admin', {passwordHash: deviceAuth.pinHash(cred.admin)}),
        // Migrated: imported hash = current password; an older local hash from before the export must not work.
        user('TMIG', 'Driver', {passwordHash: deviceAuth.pinHash(cred.migratedOld), passwordChangedAt: beforeExport, pinHash: deviceAuth.pinHash(cred.migratedPin)}),
        user('TNOHASH', 'Driver', {passwordHash: deviceAuth.pinHash(cred.noHashOld), passwordChangedAt: beforeExport}),
        user('TLOCAL', 'Driver', {passwordHash: deviceAuth.pinHash(cred.local), passwordChangedAt: beforeExport}),
        user('TSTAY', 'Driver'),
        // Supabase Auth account missing from the file, with an older local hash from before the export.
        user('TDROP', 'Driver', {passwordHash: deviceAuth.pinHash(cred.dropOld), passwordChangedAt: beforeExport}),
        // Banned in Supabase, still Active in the app, with an old local hash, a PIN and an open session.
        user('TBAN', 'Driver', {passwordHash: deviceAuth.pinHash(cred.banOld), passwordChangedAt: beforeExport, pinHash: deviceAuth.pinHash(cred.banPin)}),
        user('TPEND', 'Driver'),
    ],
    authSessions: [{id: 'SES-TBAN', userId: 'TBAN', tokenHash: crypto.createHash('sha256').update(banSessionToken).digest('hex'), createdAt: beforeExport, expiresAt: new Date(Date.now() + 864e5).toISOString()}], jobs: [], attachments: [], attendanceDeviceBindings: [],
}));

let server, serverLog = '';
async function start(label, extraEnv = {}) {
    const env = {...process.env, NODE_ENV: 'production', PORT: String(PORT), DATA_DIR: DATA, STORAGE_DIR: PUBLIC,
        AUTH_BACKEND: 'local', AUTH_IMPORT_FILE: IMPORT, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SERVICE_KEY: '', SUPABASE_SECRET_KEY: '',
        SUPABASE_API_KEY: '', SUPABASE_ANON_KEY: '', AUTH_ROLLBACK_SINCE: '', STATE_BACKEND: '', STORAGE_BACKEND: '', RELATIONAL_MIRROR_ENABLED: 'false',
        SCD_AUTH_PASSWORD_HASHES: '', SCD_IMPORT_TIMER: 'off', TELEGRAM_BOT_TOKEN: '', ...extraEnv};
    server = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {cwd: APP, env, stdio: ['ignore', 'pipe', 'pipe']});
    let log = ''; serverLog = ''; const add = d => { log += d; serverLog += d; }; server.stdout.on('data', add); server.stderr.on('data', add);
    let last = '';
    for (let i = 0; i < 120; i++) {
        try { const r = await fetch(`${BASE}/api/auth/users`); if (r.status < 500) { console.log(`-- server up (${label})`); return {up: true, log}; } last = `HTTP ${r.status} ${(await r.text()).slice(0, 160)}`; } catch (e) { last = e.cause?.code || e.message; }
        await new Promise(r => setTimeout(r, 500));
    }
    return {up: false, log, last};
}
async function stop() {
    if (!server) return;
    const done = new Promise(r => server.once('exit', r));
    server.kill('SIGTERM'); await done; server = null;
    await new Promise(r => setTimeout(r, 500));
}
const call = async (method, url, body, token) => {
    const r = await fetch(BASE + url, {method, headers: {'content-type': 'application/json', ...(token ? {authorization: `Bearer ${token}`} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: r.status, body: await r.json().catch(() => ({}))};
};
const login = (id, password) => call('POST', '/api/auth/login', {userId: id, password});
const device = (id, pin, token) => call('POST', '/api/auth/device/login', {login: id, pin, deviceToken: token, deviceLabel: 'test phone'});
const me = token => call('GET', '/api/auth/me', null, token);
const expect = (name, r, status, extra = () => true) => check(name, r.status === status && extra(r.body), `status ${r.status}${r.body?.code ? ' ' + r.body.code : ''}`);

// --- Stand-in for Supabase (rollback rehearsal only) -------------------------
const fakeRows = new Map(); // app_state rows by id
let tokenCalls = 0, profileListCalls = 0;
// PostgREST select: plain columns, JSON paths (data->a->b, data->>x) and aliases (name:path).
const pick = (row, select) => Object.fromEntries((select || 'id,data,updated_at').split(',').map(col => {
    const [alias, expr] = col.includes(':') ? col.split(':') : [null, col];
    const keys = expr.split(/->>?/);
    const value = keys.reduce((v, k) => (v == null ? null : v[k]), row) ?? null;
    return [alias || keys[keys.length - 1], value];
}));
const fake = http.createServer((req, res) => {
    let raw = ''; req.on('data', d => raw += d); req.on('end', () => {
        const url = new URL(req.url, 'http://x');
        const send = (status, body) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(body)); };
        if (url.pathname === '/rest/v1/user_profiles' && !url.searchParams.has('legacy_user_id')) {
            profileListCalls++;
            const ids = Object.keys(supabaseUsers).sort();
            const offset = Number(url.searchParams.get('offset') || 0), limit = Number(url.searchParams.get('limit') || 1000);
            return send(200, ids.slice(offset, offset + limit).map(id => ({legacy_user_id: id})));
        }
        if (url.pathname === '/rest/v1/user_profiles') {
            const id = (url.searchParams.get('legacy_user_id') || '').replace(/^eq\./, '');
            const u = supabaseUsers[id];
            return send(200, u ? [{auth_user_id: u.authUserId, login_email: u.email}] : []);
        }
        if (url.pathname === '/auth/v1/token') {
            tokenCalls++;
            const {email, password} = JSON.parse(raw || '{}');
            const u = Object.values(supabaseUsers).find(x => x.email === email);
            const banned = u?.bannedUntil && Date.parse(u.bannedUntil) > Date.now();
            return u?.password && !banned && password === u.password ? send(200, {access_token: 'x'}) : send(400, {error: 'invalid_grant'});
        }
        if (url.pathname === '/rest/v1/app_state') {
            const q = url.searchParams;
            let rows = [...fakeRows.values()];
            if (q.get('id')) rows = rows.filter(r => r.id === q.get('id').replace(/^eq\./, ''));
            if (q.get('or')) { const ids = q.get('or').slice(1, -1).split(',').map(x => x.replace(/^id\.eq\./, '')); rows = rows.filter(r => ids.includes(r.id)); }
            if (q.get('updated_at')) rows = rows.filter(r => r.updated_at === q.get('updated_at').replace(/^eq\./, ''));
            if (req.method === 'GET') return send(200, rows.map(r => pick(r, q.get('select'))));
            const body = JSON.parse(raw || 'null');
            if (req.method === 'POST') { for (const r of [body].flat()) fakeRows.set(r.id, {...fakeRows.get(r.id), ...r}); return send(201, [body].flat()); }
            if (req.method === 'PATCH') { for (const r of rows) Object.assign(r, body); return send(200, rows.map(r => pick(r, q.get('select')))); }
        }
        const admin = url.pathname.match(/^\/auth\/v1\/admin\/users\/([^/]+)$/);
        if (admin) {
            const u = Object.values(supabaseUsers).find(x => x.authUserId === decodeURIComponent(admin[1]));
            if (!u) return send(404, {});
            if (req.method === 'PUT') { u.password = JSON.parse(raw || '{}').password; u.updatedAt = new Date().toISOString(); u.puts = (u.puts || 0) + 1; }
            return send(200, {id: u.authUserId, updated_at: u.updatedAt, banned_until: u.bannedUntil || null, deleted_at: null});
        }
        return send(404, {message: 'not in stand-in'});
    });
});

try {
    // The file covers exactly the Supabase Auth source list; a fresh list with TDROP shows the gap.
    const verifyRun = ids => { try { return {code: 0, out: execFileSync(process.execPath, [builder, 'verify', IMPORT, writeJson('ids.json', ids), path.join(T, 'app-users.json')], {encoding: 'utf8'})}; } catch (e) { return {code: e.status, out: String(e.stdout)}; } };
    const full = verifyRun(['TMIG', 'TNOHASH', 'TSTAY', 'TBAN', 'TPEND', 'TDROP']);
    check('verify before cutover: source list with the dropped account is a MISMATCH', full.code === 1 && /missing from the file: TDROP/.test(full.out) && !full.out.includes('$2'));
    check('verify: an app account in neither list is reported', /App account in neither list: TDROP/.test(full.out));

    // A misconfigured import must stop the server.
    const bad = await start('missing import file', {AUTH_IMPORT_FILE: path.join(T, 'missing.json')});
    check('server refuses to start when AUTH_IMPORT_FILE is missing', !bad.up && /AUTH_IMPORT_FILE|ENOENT/.test(bad.log));
    await stop();

    const ok = await start('first start');
    check('server starts and reports import counts without hashes', ok.up && /5 accounts, 1 need recovery, 1 suspended, 2 local-only/.test(ok.log) && !ok.log.includes('$2a$'));

    // --- Login with existing passwords ---------------------------------------
    const mig = await login('TMIG', cred.migrated);
    expect('migrated account signs in with its existing password', mig, 200, b => Boolean(b.token));
    expect('migrated account: older local password from before the export is refused', await login('TMIG', cred.migratedOld), 401);
    expect('migrated account: wrong password refused', await login('TMIG', code()), 401);
    expect('migrated account without hash: refused and sent to recovery', await login('TNOHASH', cred.noHashOld), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    expect('migrated account without hash: any password gets recovery, not a hash check', await login('TNOHASH', code()), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    expect('local (never Supabase) account still signs in', await login('TLOCAL', cred.local), 200);
    expect('second migrated account signs in with its existing password', await login('TSTAY', cred.stay), 200);
    expect('account dropped from the file: old local password refused, sent to recovery', await login('TDROP', cred.dropOld), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    // --- Suspended at export (banned in Supabase) -----------------------------
    expect('banned account: old local password refused as suspended', await login('TBAN', cred.banOld), 403, b => b.code === 'ACCOUNT_SUSPENDED');
    expect('banned account: device PIN refused as suspended', await device('TBAN', cred.banPin, crypto.randomBytes(32).toString('hex')), 403, b => b.code === 'ACCOUNT_SUSPENDED');
    expect('banned account: session open before cutover no longer works', await me(banSessionToken), 401);
    const bannedFile = await fetch(BASE + '/storage/rh-test.pdf', {headers: {cookie: `scd_files=${banSessionToken}`}});
    check('banned account: pre-cutover file cookie no longer works', bannedFile.status === 401, `status ${bannedFile.status}`);
    expect('account dropped from the file: its Supabase password is refused too', await login('TDROP', cred.dropSupabase), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    const admin = await login('TADMIN', cred.admin);
    expect('Admin signs in', admin, 200);
    expect('session of migrated account works', await me(mig.body.token), 200, b => b.user?.id === 'TMIG');

    // --- PIN and device binding ----------------------------------------------
    const phone = crypto.randomBytes(32).toString('hex'), phone2 = crypto.randomBytes(32).toString('hex');
    const dev = await device('TMIG', cred.migratedPin, phone);
    expect('device login with PIN registers the phone', dev, 200, b => Boolean(b.token));
    expect('same phone signs in again with PIN', await device('TMIG', cred.migratedPin, phone), 200);
    expect('wrong PIN refused on device', await device('TMIG', code(), phone), 401);
    expect('another phone can sign in using the account PIN', await device('TMIG', cred.migratedPin, phone2), 200, b => Boolean(b.token));
    expect('set-pin accepts the migrated current password', await call('POST', '/api/auth/set-pin', {currentPassword: cred.migrated, newPin: cred.setPin}, mig.body.token), 200);
    expect('set-pin refuses a wrong current password', await call('POST', '/api/auth/set-pin', {currentPassword: code(), newPin: code()}, mig.body.token), 401);
    expect('device login uses the new PIN', await device('TMIG', cred.setPin, phone), 200);

    // --- Change password -------------------------------------------------------
    expect('migrated account changes its password', await call('POST', '/api/auth/change-password', {password: cred.changed}, mig.body.token), 200);
    expect('new password signs in', await login('TMIG', cred.changed), 200);
    expect('old (imported) password no longer works after the change', await login('TMIG', cred.migrated), 401);

    // --- Admin reset: recovery and session revocation --------------------------
    const before = await login('TMIG', cred.changed);
    const reset = await call('POST', '/api/admin/users/reset-pin', {userId: 'TMIG', pin: cred.temp, reason: 'instance test'}, admin.body.token);
    expect('Admin resets the migrated account', reset, 200, b => b.sessionsEnded >= 2);
    expect('existing web session ends after reset', await me(before.body.token), 401);
    expect('existing device session ends after reset', await me(dev.body.token), 401);
    expect('password from before the reset is refused', await login('TMIG', cred.changed), 401);
    expect('temporary PIN signs in and must be changed', await login('TMIG', cred.temp), 200, b => b.user?.mustChangePassword === true);
    const recovery = await call('POST', '/api/admin/users/reset-pin', {userId: 'TNOHASH', pin: cred.temp2, reason: 'recovery'}, admin.body.token);
    expect('recovery: Admin resets the account without hash', recovery, 200);
    expect('recovery: account signs in with the temporary PIN', await login('TNOHASH', cred.temp2), 200, b => b.user?.mustChangePassword === true);
    expect('recovery: old local password still refused', await login('TNOHASH', cred.noHashOld), 401);
    expect('banned account: Admin PIN reset is accepted', await call('POST', '/api/admin/users/reset-pin', {userId: 'TBAN', pin: cred.banTemp, reason: 'recovery'}, admin.body.token), 200);
    expect('banned account: still suspended after the PIN reset', await login('TBAN', cred.banTemp), 403, b => b.code === 'ACCOUNT_SUSPENDED');
    expect('lift: refused without a reason', await call('POST', '/api/admin/users/lift-import-suspension', {userId: 'TBAN', reason: ''}, admin.body.token), 422);
    const driver = await login('TLOCAL', cred.local);
    expect('lift: refused for a non-Admin', await call('POST', '/api/admin/users/lift-import-suspension', {userId: 'TBAN', reason: 'x'}, driver.body.token), 403, b => b.code === 'FORBIDDEN');
    expect('lift: Admin lifts the suspension on purpose', await call('POST', '/api/admin/users/lift-import-suspension', {userId: 'TBAN', reason: 'checked with HR'}, admin.body.token), 200);
    expect('banned account: signs in with the temporary PIN only after the lift', await login('TBAN', cred.banTemp), 200, b => b.user?.mustChangePassword === true);
    expect('pending account for rollback: Admin resets it in local mode', await call('POST', '/api/admin/users/reset-pin', {userId: 'TPEND', pin: cred.pendTemp, reason: 'local mode'}, admin.body.token), 200);

    // --- Restart: everything above survives -----------------------------------
    await stop(); await start('after restart');
    expect('after restart: temporary PIN still signs in', await login('TMIG', cred.temp), 200);
    expect('after restart: imported password still refused', await login('TMIG', cred.migrated), 401);
    expect('after restart: revoked session still refused', await me(before.body.token), 401);
    expect('after restart: recovered account still signs in', await login('TNOHASH', cred.temp2), 200);
    expect('after restart: local account unchanged', await login('TLOCAL', cred.local), 200);
    expect('after restart: dropped account still refused', await login('TDROP', cred.dropOld), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    expect('after restart: lifted account still signs in', await login('TBAN', cred.banTemp), 200);

    // Open before the rollback: a web session and a bound phone of an account
    // that will need recovery, and a password change of a local-only account.
    const pendWeb = await login('TPEND', cred.pendTemp);
    expect('before rollback: TPEND web session open', pendWeb, 200);
    const pendPhone = crypto.randomBytes(32).toString('hex');
    const pendDev = await device('TPEND', cred.pendTemp, pendPhone);
    expect('before rollback: TPEND phone bound with PIN', pendDev, 200, b => Boolean(b.token));
    const localWeb = await login('TLOCAL', cred.local);
    expect('before rollback: local-only account changes its password', await call('POST', '/api/auth/change-password', {password: cred.localNew}, localWeb.body.token), 200);
    const localWeb2 = await login('TLOCAL', cred.localNew);
    expect('before rollback: local-only account session with the new password', localWeb2, 200);

    // --- Rollback rehearsal: back to AUTH_BACKEND=supabase ---------------------
    // Writers stopped; the state written in local mode is copied back to the
    // shared store (here: the stand-in), then the app starts against Supabase.
    await stop();
    await new Promise(r => fake.listen(FAKE_PORT, '127.0.0.1', r));
    const state = JSON.parse(fs.readFileSync(path.join(DATA, 'db.json'), 'utf8'));
    const version = new Date().toISOString();
    fakeRows.set('scd-transport', {id: 'scd-transport', data: state, updated_at: version});
    fakeRows.set('scd-transport:auth-sessions', {id: 'scd-transport:auth-sessions', data: {sessions: state.authSessions || []}, updated_at: version});
    const supabaseEnv = {AUTH_BACKEND: 'supabase', AUTH_IMPORT_FILE: '', SUPABASE_URL: `http://127.0.0.1:${FAKE_PORT}`, SUPABASE_SERVICE_ROLE_KEY: 'stand-in-key',
        STORAGE_BACKEND: 'local', STORAGE_OBJECT_DIR: path.join(T, 'objects')};
    fs.mkdirSync(path.join(T, 'objects'), {recursive: true});

    // Writers were stopped now: the end of local mode.
    const until = new Date().toISOString();
    const totalPuts = () => Object.values(supabaseUsers).reduce((n, u) => n + (u.puts || 0), 0);

    // Without the rollback window: the hazard the procedure prevents.
    await start('rollback without AUTH_ROLLBACK_SINCE/UNTIL', supabaseEnv);
    expect('hazard shown: without the setting, the password set in local mode fails', await login('TMIG', cred.temp), 401);
    expect('hazard shown: without the setting, the pre-migration password works again', await login('TMIG', cred.migrated), 200);
    await stop();

    const half = await start('only AUTH_ROLLBACK_SINCE set', {...supabaseEnv, AUTH_ROLLBACK_SINCE: exportedAt});
    check('server refuses to start with only one end of the rollback window', !half.up && /set together/.test(half.log));
    await stop();

    const r = await start('rollback with the window', {...supabaseEnv, AUTH_ROLLBACK_SINCE: exportedAt, AUTH_ROLLBACK_UNTIL: until});
    check('rollback server is up', r.up, r.up ? '' : r.last);
    // The runbook list matches what the server will refuse.
    const listOut = execFileSync(process.execPath, [builder, 'rollback-list', writeJson('state-users.json', state.users), writeJson('supabase-auth-ids-now.json', Object.keys(supabaseUsers)), exportedAt, until], {encoding: 'utf8'});
    check('rollback-list names exactly the accounts changed in local mode', /need(?:ing)? an Admin reset after rollback: 4/.test(listOut) && ['TBAN', 'TMIG', 'TNOHASH', 'TPEND'].every(id => listOut.includes(`  ${id}`)) && !listOut.includes('$'), listOut.split('\n')[0]);
    const callsBefore = tokenCalls, putsBefore = totalPuts();
    for (const [id, pw, label] of [['TMIG', cred.temp, 'password set in local mode'], ['TMIG', cred.migrated, 'pre-migration password'], ['TNOHASH', cred.temp2, 'PIN from local-mode recovery'], ['TPEND', cred.pendTemp, 'password reset in local mode'], ['TPEND', cred.pend, 'pre-migration password']]) {
        expect(`rollback: ${id} ${label} → account recovery`, await login(id, pw), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    }
    // An Admin edit of the Supabase user (e.g. metadata) moves updated_at; it changes nothing here.
    supabaseUsers.TMIG.updatedAt = new Date().toISOString();
    expect('rollback: Supabase user edited after rollback, still recovery (updated_at not used)', await login('TMIG', cred.migrated), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    check('rollback: accounts changed in local mode never reach Supabase sign-in', tokenCalls === callsBefore);
    check('rollback: sign-in never writes passwords to Supabase (no sync to race an Admin)', totalPuts() === putsBefore);
    // Mobile: the bound phone and the sessions copied back stop as well.
    expect('rollback: web session opened before rollback no longer works', await me(pendWeb.body.token), 401);
    expect('rollback: phone session opened before rollback no longer works', await me(pendDev.body.token), 401);
    expect('rollback: bound phone with its PIN → account recovery', await device('TPEND', cred.pendTemp, pendPhone), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    check('rollback: Supabase Auth account list was loaded', profileListCalls >= 1);
    // Local-only account changed in local mode: not a Supabase account, keeps working.
    expect('rollback: local-only account session from local mode still works', await me(localWeb2.body.token), 200);
    expect('rollback: local-only account signs in with the password set in local mode', await login('TLOCAL', cred.localNew), 200);
    const admin2 = await login('TADMIN', cred.admin);
    expect('rollback: Admin (local-only) signs in', admin2, 200);
    check('rollback server loaded the copied state from the stand-in', /Loaded shared data from Supabase/.test(serverLog));
    // Recovery: Admin reset writes Supabase Auth, then the account uses Supabase again.
    expect('rollback: Admin resets an account changed in local mode', await call('POST', '/api/admin/users/reset-pin', {userId: 'TPEND', pin: cred.pendSupabase, reason: 'rollback recovery'}, admin2.body.token), 200);
    check('rollback: the reset reached Supabase Auth', supabaseUsers.TPEND.password === cred.pendSupabase);
    const callsReset = tokenCalls;
    expect('rollback: after the reset, the new PIN signs in through Supabase Auth', await login('TPEND', cred.pendSupabase), 200, b => b.user?.mustChangePassword === true);
    check('rollback: that sign-in went to Supabase Auth', tokenCalls === callsReset + 1);
    expect('rollback: after the reset, the bound phone signs in with the new PIN', await device('TPEND', cred.pendSupabase, pendPhone), 200);
    expect('rollback: old sessions stay ended after the reset', await me(pendDev.body.token), 401);
    expect('rollback: after the reset, the local-mode password is refused', await login('TPEND', cred.pendTemp), 401);
    supabaseUsers.TPEND.bannedUntil = '2099-01-01T00:00:00Z';
    expect('rollback: ban in Supabase after the reset applies', await login('TPEND', cred.pendSupabase), 401);
    supabaseUsers.TPEND.bannedUntil = null;
    // Accounts not changed in local mode: Supabase as before.
    const tokensBeforeStay = tokenCalls;
    expect('rollback: unchanged migrated account signs in through Supabase Auth', await login('TSTAY', cred.stay), 200);
    expect('rollback: unchanged migrated account, wrong password refused', await login('TSTAY', code()), 401);
    check('rollback: unchanged accounts do use Supabase Auth', tokenCalls === tokensBeforeStay + 2);
    expect('rollback: dropped account signs in with its Supabase password again', await login('TDROP', cred.dropSupabase), 200);
    expect('rollback: dropped account, old local password still refused', await login('TDROP', cred.dropOld), 401);
    expect('rollback: local-only account, password from before local mode refused', await login('TLOCAL', cred.local), 401);
    expect('rollback: Admin resets an unchanged account', await call('POST', '/api/admin/users/reset-pin', {userId: 'TSTAY', pin: cred.temp3, reason: 'rollback rehearsal'}, admin2.body.token), 200);
    check('rollback: that reset reached Supabase Auth', supabaseUsers.TSTAY.password === cred.temp3);
    expect('rollback: reset account signs in with the temporary PIN', await login('TSTAY', cred.temp3), 200);
    expect('rollback: old password refused after the reset', await login('TSTAY', cred.stay), 401);
} catch (error) {
    check('script', false, error.message);
} finally {
    await stop();
    fake.close();
    fs.rmSync(T, {recursive: true, force: true});
    const failed = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
}
