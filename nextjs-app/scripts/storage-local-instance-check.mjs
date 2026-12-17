// Separate-instance check for STORAGE_BACKEND=local (needs `next build` first).
//   node scripts/storage-local-instance-check.mjs "$PWD"
// Runs the production build on its own port with throw-away folders and
// synthetic test data (no Supabase, no production data, no passwords).
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const APP = process.argv[2];
const PORT = 39417;
const BASE = `http://127.0.0.1:${PORT}`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'scd-storage-instance-'));
const DATA = path.join(T, 'data'), PUBLIC = path.join(T, 'storage'), OBJECTS = path.join(T, 'objects');
[DATA, PUBLIC, OBJECTS].forEach(d => fs.mkdirSync(d, {recursive: true}));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok, detail}); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const bkkYm = ms => { const d = new Date(ms + 7 * 3600e3); return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const pad = (head, n = 2048) => Buffer.concat([head, crypto.randomBytes(n)]);
const put = (rel, bytes) => { const f = path.join(OBJECTS, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, bytes); };

// --- "Copied bucket": objects that existed before the move -------------------
const t0 = Date.parse('2026-12-05T02:00:00Z');
const selfieName = `ATT-${t0}-${crypto.randomBytes(12).toString('hex')}.jpg`;
const selfie = pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
put(`attendance/${bkkYm(t0)}/${selfieName}`, selfie);
const certName = `MC-${t0}-${crypto.randomBytes(12).toString('hex')}.pdf`;
const cert = pad(Buffer.from('%PDF-1.7\n'));
put(`hr-medical/${bkkYm(t0)}/${certName}`, cert);
const profileName = `PROFILE-${'ab12cd34ef56'}-${t0}.jpg`;
const profile = pad(Buffer.from([0xff, 0xd8, 0xff, 0xe1]));
put(`people-directory/profile/${profileName}`, profile);
const fileId = `FILE-${t0}-a1b2c3`;
const jobPdf = pad(Buffer.from('%PDF-1.4\n'));
const attachment = {fileId, houseNumber: 'SIT-0001', fileType: 'ReleaseDocument', url: `/storage/SIT-0001/${fileId}.pdf`, mimeType: 'application/pdf', createdAt: new Date(t0).toISOString()};
put(`SIT-0001/2026/12/${fileId}.pdf`, jobPdf);

// --- Synthetic state with sessions created directly (no passwords) ----------
const tokens = {admin: crypto.randomBytes(24).toString('hex'), emp: crypto.randomBytes(24).toString('hex'), other: crypto.randomBytes(24).toString('hex')};
const session = (userId, token) => ({id: `SES-${userId}`, userId, tokenHash: sha(token), createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString()});
const db = {
    users: [
        {id: 'TADMIN', code: 'TADMIN', name: 'Test Admin', role: 'Admin', status: 'Active'},
        {id: 'TEMP1', code: 'TEMP1', name: 'Test Employee', role: 'Driver', status: 'Active'},
        {id: 'TEMP2', code: 'TEMP2', name: 'Other Employee', role: 'Driver', status: 'Active'},
    ],
    authSessions: [session('TADMIN', tokens.admin), session('TEMP1', tokens.emp), session('TEMP2', tokens.other)],
    jobs: [{id: 'JOB-SIT-0001', houseNumber: 'SIT-0001', status: 'Pending'}],
    attachments: [attachment],
    hr: {
        employeeProfiles: {TEMP1: {profilePhotoUrl: `/storage/profile/${profileName}`}},
        leaveRequests: [
            {id: 'LV-OLD', employeeId: 'TEMP1', type: 'sick', certificateRequired: true, status: 'approved', startDate: '2026-12-05', endDate: '2026-12-05', medicalCertificate: {file: certName, mimeType: 'application/pdf', size: cert.length}},
            {id: 'LV-NEW', employeeId: 'TEMP1', type: 'sick', certificateRequired: true, status: 'pending', startDate: '2026-12-07', endDate: '2026-12-07'},
        ],
    },
};
fs.writeFileSync(path.join(DATA, 'db.json'), JSON.stringify(db));

let server;
async function start(label) {
    const env = {...process.env, NODE_ENV: 'production', PORT: String(PORT), DATA_DIR: DATA, STORAGE_DIR: PUBLIC,
        STORAGE_BACKEND: 'local', STORAGE_OBJECT_DIR: OBJECTS, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SERVICE_KEY: '', SUPABASE_SECRET_KEY: '',
        SCD_IMPORT_TIMER: 'off', TELEGRAM_BOT_TOKEN: '', RELATIONAL_MIRROR_ENABLED: 'false'};
    server = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {cwd: APP, env, stdio: ['ignore', 'pipe', 'pipe']});
    let log = ''; server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
    for (let i = 0; i < 120; i++) {
        try { const r = await fetch(`${BASE}/legacy/index.html`); if (r.ok) { console.log(`-- server up (${label})`); return; } } catch {}
        await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('server did not start\n' + log.slice(-2000));
}
async function stop() {
    if (!server) return;
    const done = new Promise(r => server.once('exit', r));
    server.kill('SIGTERM'); await done; server = null;
    await new Promise(r => setTimeout(r, 500));
}
const get = (url, token) => fetch(BASE + url, {headers: token ? {authorization: `Bearer ${token}`} : {}});
const post = (url, token, body) => fetch(BASE + url, {method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${token}`}, body: JSON.stringify(body)});
async function expectFile(name, url, bytes, type, token) {
    const r = await get(url, token);
    const body = Buffer.from(await r.arrayBuffer());
    check(name, r.status === 200 && sha(body) === sha(bytes) && (r.headers.get('content-type') || '').startsWith(type), `status ${r.status}, ${r.headers.get('content-type')}, sha ${sha(body) === sha(bytes) ? 'match' : 'DIFFERENT'}`);
}
async function expectStatus(name, res, status) { const r = await res; check(name, r.status === status, `status ${r.status}`); return r; }

try {
    await start('first start');
    await expectStatus('anonymous request to job attachment is refused', get(attachment.url), 401);
    // Old files: same URLs as before, bytes come from the object folder (public STORAGE_DIR is empty).
    check('public STORAGE_DIR starts empty (fresh server)', fs.readdirSync(PUBLIC).filter(f => f !== 'invoices').length === 0);
    await expectFile('old attendance selfie opens at its old URL', `/storage/attendance/${selfieName}`, selfie, 'image/jpeg', tokens.admin);
    await expectFile('old staff photo opens at its old URL', `/storage/profile/${profileName}`, profile, 'image/jpeg', tokens.admin);
    await expectFile('old job attachment PDF opens at its old URL', attachment.url, jobPdf, 'application/pdf', tokens.admin);
    await expectFile('old medical certificate PDF opens for the employee', '/api/hr/leave-certificate?id=LV-OLD', cert, 'application/pdf', tokens.emp);
    await expectFile('old medical certificate PDF opens for Admin', '/api/hr/leave-certificate?id=LV-OLD', cert, 'application/pdf', tokens.admin);
    await expectStatus('medical certificate refused to another employee', get('/api/hr/leave-certificate?id=LV-OLD', tokens.other), 403);
    await expectStatus('medical certificate refused without sign-in', get('/api/hr/leave-certificate?id=LV-OLD'), 401);
    await expectStatus('medical certificate is not reachable through /storage', get(`/storage/hr-medical/${bkkYm(t0)}/${certName}`, tokens.admin), 404);
    await expectStatus('path traversal out of /storage refused', get('/storage/..%2Fobjects%2Fhr-medical'), 403);
    await expectStatus('unknown file is 404', get(`/storage/attendance/ATT-${t0}-${'0'.repeat(24)}.jpg`, tokens.admin), 404);

    // Restart, then upload new files.
    await stop(); await start('after restart');
    await expectFile('old selfie still opens after restart', `/storage/attendance/${selfieName}`, selfie, 'image/jpeg', tokens.admin);
    const newCert = pad(Buffer.from('%PDF-1.7\n'), 4096);
    const up = await expectStatus('upload new medical certificate after restart', post('/api/hr/leave-certificate', tokens.emp, {id: 'LV-NEW', fileBase64: `data:application/pdf;base64,${newCert.toString('base64')}`}), 200);
    const newCertFile = (await up.json()).request?.medicalCertificate?.file || '';
    const certObject = path.join(OBJECTS, 'hr-medical', bkkYm(Number(newCertFile.split('-')[1])), newCertFile);
    check('new certificate written to the object folder', fs.existsSync(certObject) && sha(fs.readFileSync(certObject)) === sha(newCert), certObject.replace(T, '<tmp>'));
    check('new certificate not written under public STORAGE_DIR', !fs.readdirSync(PUBLIC, {recursive: true}).some(f => String(f).includes(newCertFile)));
    const newPhoto = pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const ph = await expectStatus('upload new staff photo after restart', post('/api/people-directory/update', tokens.admin, {employeeId: 'TEMP2', firstName: 'Other', lastName: 'Employee', photoBase64: `data:image/png;base64,${newPhoto.toString('base64')}`}), 200);
    const phBody = await ph.json();
    const photoUrl = phBody.item?.photoUrl || phBody.item?.profilePhotoUrl || '';
    const photoName = path.basename(photoUrl);
    check('new staff photo written to the object folder', !!photoName && fs.existsSync(path.join(OBJECTS, 'people-directory/profile', photoName)), photoUrl || JSON.stringify(phBody).slice(0, 200));

    // Restart again with the local working copies removed: the new files must come from the object folder.
    await stop();
    fs.rmSync(path.join(DATA, 'hr-medical'), {recursive: true, force: true});
    fs.rmSync(path.join(PUBLIC, 'profile'), {recursive: true, force: true});
    await start('second restart, local copies removed');
    await expectFile('new certificate opens for the employee after restart', '/api/hr/leave-certificate?id=LV-NEW', newCert, 'application/pdf', tokens.emp);
    await expectStatus('new certificate still refused to another employee', get('/api/hr/leave-certificate?id=LV-NEW', tokens.other), 403);
    if (photoUrl) await expectFile('new staff photo opens at its URL after restart', photoUrl, newPhoto, 'image/png', tokens.admin);
    await expectFile('old job attachment still opens', attachment.url, jobPdf, 'application/pdf', tokens.admin);
} catch (error) {
    check('script', false, error.message);
} finally {
    await stop();
    fs.rmSync(T, {recursive: true, force: true});
    const failed = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
}
