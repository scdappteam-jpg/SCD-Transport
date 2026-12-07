// Separate-instance check for AUTH_BACKEND=local (needs `next build` first).
//   node scripts/auth-local-instance-check.mjs "$PWD"
// Runs the production build on its own port with throw-away folders and
// synthetic accounts whose credentials are generated here and never printed.
// No Supabase, no production data.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const APP = process.argv[2];
const require = createRequire(path.join(APP, 'package.json'));
const bcrypt = require('bcryptjs');
const deviceAuth = require(path.join(APP, 'src/server/attendance-device-auth.cjs'));
const PORT = 39418;
const BASE = `http://127.0.0.1:${PORT}`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'scd-auth-instance-'));
const DATA = path.join(T, 'data'), PUBLIC = path.join(T, 'storage'), IMPORT = path.join(T, 'auth-import.json');
[DATA, PUBLIC].forEach(d => fs.mkdirSync(d, {recursive: true}));
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok}); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

// 6-digit codes that pass the "not too easy" rule; never printed.
const code = () => { for (;;) { const v = String(crypto.randomInt(100000, 1000000)); try { deviceAuth.validatePin(v, {code: ''}); return v; } catch {} } };
const cred = {migrated: code(), migratedOld: code(), noHashOld: code(), local: code(), admin: code(), migratedPin: code(), changed: code(), temp: code(), temp2: code(), setPin: code()};
const goHash = p => bcrypt.hashSync(p, 10).replace(/^\$2b\$/, '$2a$'); // Supabase writes $2a$
const exportedAt = new Date(Date.now() - 60e3).toISOString();
const beforeExport = new Date(Date.now() - 864e5).toISOString();

// Import file as the builder script writes it.
fs.writeFileSync(IMPORT, JSON.stringify({format: 'scd-auth-import-v1', exportedAt, count: 2, accounts: [
    {legacyUserId: 'TMIG', authUserId: crypto.randomUUID(), passwordHash: goHash(cred.migrated)},
    {legacyUserId: 'TNOHASH', authUserId: crypto.randomUUID(), passwordHash: null},
]}), {mode: 0o600});

const user = (id, role, extra = {}) => ({id, code: id, name: `Test ${id}`, role, status: 'Active', ...extra});
fs.writeFileSync(path.join(DATA, 'db.json'), JSON.stringify({
    users: [
        user('TADMIN', 'Admin', {passwordHash: deviceAuth.pinHash(cred.admin)}),
        // Migrated: imported hash = current password; an older local hash from before the export must not work.
        user('TMIG', 'Driver', {passwordHash: deviceAuth.pinHash(cred.migratedOld), passwordChangedAt: beforeExport, pinHash: deviceAuth.pinHash(cred.migratedPin)}),
        user('TNOHASH', 'Driver', {passwordHash: deviceAuth.pinHash(cred.noHashOld), passwordChangedAt: beforeExport}),
        user('TLOCAL', 'Driver', {passwordHash: deviceAuth.pinHash(cred.local), passwordChangedAt: beforeExport}),
    ],
    authSessions: [], jobs: [], attachments: [], attendanceDeviceBindings: [],
}));

let server;
async function start(label, extraEnv = {}) {
    const env = {...process.env, NODE_ENV: 'production', PORT: String(PORT), DATA_DIR: DATA, STORAGE_DIR: PUBLIC,
        AUTH_BACKEND: 'local', AUTH_IMPORT_FILE: IMPORT, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SERVICE_KEY: '', SUPABASE_SECRET_KEY: '',
        SCD_AUTH_PASSWORD_HASHES: '', SCD_IMPORT_TIMER: 'off', TELEGRAM_BOT_TOKEN: '', ...extraEnv};
    server = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {cwd: APP, env, stdio: ['ignore', 'pipe', 'pipe']});
    let log = ''; server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
    for (let i = 0; i < 120; i++) {
        try { const r = await fetch(`${BASE}/api/auth/users`); if (r.status < 500) { console.log(`-- server up (${label})`); return {up: true, log}; } } catch {}
        await new Promise(r => setTimeout(r, 500));
    }
    return {up: false, log};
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

try {
    // A misconfigured import must stop the server.
    const bad = await start('missing import file', {AUTH_IMPORT_FILE: path.join(T, 'missing.json')});
    check('server refuses to start when AUTH_IMPORT_FILE is missing', !bad.up && /AUTH_IMPORT_FILE|ENOENT/.test(bad.log));
    await stop();

    const ok = await start('first start');
    check('server starts and reports import counts without hashes', ok.up && /2 accounts, 1 need recovery/.test(ok.log) && !ok.log.includes('$2a$'));

    // --- Login with existing passwords ---------------------------------------
    const mig = await login('TMIG', cred.migrated);
    expect('migrated account signs in with its existing password', mig, 200, b => Boolean(b.token));
    expect('migrated account: older local password from before the export is refused', await login('TMIG', cred.migratedOld), 401);
    expect('migrated account: wrong password refused', await login('TMIG', code()), 401);
    expect('migrated account without hash: refused and sent to recovery', await login('TNOHASH', cred.noHashOld), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    expect('migrated account without hash: any password gets recovery, not a hash check', await login('TNOHASH', code()), 403, b => b.code === 'ACCOUNT_RECOVERY_REQUIRED');
    expect('local (never Supabase) account still signs in', await login('TLOCAL', cred.local), 200);
    const admin = await login('TADMIN', cred.admin);
    expect('Admin signs in', admin, 200);
    expect('session of migrated account works', await me(mig.body.token), 200, b => b.user?.id === 'TMIG');

    // --- PIN and device binding ----------------------------------------------
    const phone = crypto.randomBytes(32).toString('hex'), phone2 = crypto.randomBytes(32).toString('hex');
    const dev = await device('TMIG', cred.migratedPin, phone);
    expect('device login with PIN registers the phone', dev, 200, b => Boolean(b.token));
    expect('same phone signs in again with PIN', await device('TMIG', cred.migratedPin, phone), 200);
    expect('wrong PIN refused on device', await device('TMIG', code(), phone), 401);
    expect('another phone needs supervisor approval', await device('TMIG', cred.migratedPin, phone2), 423, b => b.code === 'DEVICE_CHANGE_APPROVAL_REQUIRED');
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

    // --- Restart: everything above survives -----------------------------------
    await stop(); await start('after restart');
    expect('after restart: temporary PIN still signs in', await login('TMIG', cred.temp), 200);
    expect('after restart: imported password still refused', await login('TMIG', cred.migrated), 401);
    expect('after restart: revoked session still refused', await me(before.body.token), 401);
    expect('after restart: recovered account still signs in', await login('TNOHASH', cred.temp2), 200);
    expect('after restart: local account unchanged', await login('TLOCAL', cred.local), 200);
} catch (error) {
    check('script', false, error.message);
} finally {
    await stop();
    fs.rmSync(T, {recursive: true, force: true});
    const failed = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
}
