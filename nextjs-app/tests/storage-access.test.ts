import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const access = require('../src/server/storage-access.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345_-AB';

const db = {
    users: [
        { id: 'U-ADMIN', role: 'Admin' }, { id: 'U-WH', role: 'WH_Staff' }, { id: 'U-EMP', role: 'Employee' },
        { id: 'U-EI-A', role: 'EI_Customer', eiCustomerIds: ['CUST-A'] }, { id: 'U-LEAD', role: 'WH3_TeamLeader' }
    ],
    jobs: [{ houseNumber: 'H1', customerId: 'CUST-A' }, { houseNumber: 'H2', customerId: 'CUST-B' }],
    attachments: [
        { url: '/storage/H1/FILE-1.jpg', houseNumber: 'H1' }, { url: '/storage/H2/FILE-2.jpg', houseNumber: 'H2' },
        { url: '/storage/invoices/INV-9.html', houseNumber: 'H2' }
    ],
    attendance: [{ userId: 'U-EMP', checkInPhoto: '/storage/attendance/ATT-1.jpg' }],
    hr: { employeeProfiles: { 'U-EMP': { supervisorId: 'U-LEAD' } } }
};
const user = (id: string) => db.users.find(u => u.id === id);

test('nobody signed in can open a file', () => {
    assert.equal(access.canRead(db, null, '/storage/H1/FILE-1.jpg'), false);
});

test('staff open job files; employee-only accounts do not', () => {
    assert.equal(access.canRead(db, user('U-ADMIN'), '/storage/H2/FILE-2.jpg'), true);
    assert.equal(access.canRead(db, user('U-WH'), '/storage/H2/FILE-2.jpg'), true);
    assert.equal(access.canRead(db, user('U-EMP'), '/storage/H1/FILE-1.jpg'), false);
});

test('a customer opens only files of their own jobs, including invoices', () => {
    assert.equal(access.canRead(db, user('U-EI-A'), '/storage/H1/FILE-1.jpg'), true);
    assert.equal(access.canRead(db, user('U-EI-A'), '/storage/H2/FILE-2.jpg'), false);
    assert.equal(access.canRead(db, user('U-EI-A'), '/storage/invoices/INV-9.html'), false);
    assert.equal(access.canRead(db, user('U-EI-A'), '/storage/profile/PROFILE-aaaaaaaaaaaa-1.jpg'), false);
});

test('a check-in selfie opens for its owner and their supervisor only', () => {
    const url = '/storage/attendance/ATT-1.jpg';
    assert.equal(access.canRead(db, user('U-EMP'), url), true);
    assert.equal(access.canRead(db, user('U-LEAD'), url), true);
    assert.equal(access.canRead(db, user('U-WH'), url), false);
    assert.equal(access.canRead(db, user('U-ADMIN'), url), true);
});

test('the file cookie follows the Bearer session and is HttpOnly, path /storage', () => {
    const req = { headers: { authorization: `Bearer ${TOKEN}`, 'x-forwarded-proto': 'https' } };
    const header = access.syncCookie(req, true);
    assert.match(header, new RegExp(`^scd_files=${TOKEN}; Max-Age=\\d+; Path=/storage; HttpOnly; SameSite=Lax; Secure$`));
    assert.equal(access.syncCookie({ headers: { ...req.headers, cookie: `a=1; scd_files=${TOKEN}` } }, true), null);
    assert.equal(access.syncCookie(req, false), null);
    assert.equal(access.cookieToken({ headers: { cookie: `scd_files=${TOKEN}` } }), TOKEN);
    assert.equal(access.cookieToken({ headers: { cookie: 'scd_files=<script>' } }), '');
    assert.match(access.cookieHeader({ headers: {} }, ''), /^scd_files=; Max-Age=0; Path=\/storage; HttpOnly; SameSite=Lax$/);
});

test('the server gates /storage, sets the cookie and offers sign-out', () => {
    const api = read('../src/server/legacy-api.cjs');
    const serve = api.slice(api.indexOf('async function serveStatic'), api.indexOf('const requestHandler'));
    assert.match(serve, /if \(!user\) return sendJson\(res, 401/);
    assert.match(serve, /storageAccess\.canRead\(accessDb, user, pathname\)/);
    assert.match(api, /storageAccess\.syncCookie\(req, Boolean\(sessionUser\(db, req\)\)\)/);
    assert.match(api, /pathname === "\/api\/auth\/logout"/);
});

test('web and mobile sign-out end the server session', () => {
    assert.match(read('../public/legacy/app.js'), /\/api\/auth\/logout`, \{ method: "POST", keepalive: true/);
    assert.match(read('../public/legacy/mobile.js'), /\/api\/auth\/logout`, \{ method: "POST" \}/);
});
