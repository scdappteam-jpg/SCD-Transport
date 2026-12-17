import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose objects from CommonJS modules and vm contexts
type Row = any;
const require = createRequire(import.meta.url);
const testAccounts = require('../src/server/test-accounts.cjs');
const staffAccess = require('../src/server/staff-access.cjs');
const auth = require('../src/server/attendance-device-auth.cjs');

const AT = '2026-12-17T10:00:00.000Z';
const admin = { id: 'u_admin', role: 'Admin', code: 'ADM1' };
const PIN = '482913';

function db(): Row {
    return {
        users: [
            admin,
            { id: 'u_wh', role: 'WH_Staff', code: 'T001', name: 'ทดสอบ คลัง', status: 'Active' },
            { id: 'u_old', role: 'WH_Staff', code: 'SIT_WH_01', name: 'SIT เก่า', status: 'Inactive' },
        ],
        hr: {},
        authSessions: [{ userId: 'u_wh', token: 't1' }],
    };
}

test('creates practice accounts with the next free SIT codes, one shared initial PIN, first sign-in forced', () => {
    const data = db();
    const made = testAccounts.create(data, { actor: admin, role: 'WH_Staff', label: 'ฝึก WH3', count: 2, pin: PIN, at: AT });
    // SIT_WH_01 belongs to a closed account and is never reused.
    assert.deepEqual(made.map((a: Row) => a.code), ['SIT_WH_02', 'SIT_WH_03']);
    assert.deepEqual(made.map((a: Row) => a.name), ['SIT ฝึก WH3 02', 'SIT ฝึก WH3 03']);
    for (const view of made) {
        const user = data.users.find((u: Row) => u.id === view.id);
        assert.equal(user.role, 'WH_Staff');
        assert.equal(user.status, 'Active');
        assert.equal(user.isTestAccount, true);
        assert.equal(user.mustChangePin, true);
        assert.equal(auth.pinMatches(PIN, user.pinHash), true);
        assert.equal(view.firstSignInPending, true);
        assert.equal('pinHash' in view || 'passwordHash' in view, false, 'the list never carries hashes');
        // Work menus stay open while HR-only mode is on.
        data.hr.settings = { staffAccess: { hrOnly: true } };
        assert.equal(staffAccess.isLimited(data, user), false);
    }
    assert.equal(data.hr.auditLogs.filter((l: Row) => l.action === 'TestAccountCreated').length, 2);
});

test('refuses non-admins, Admin/Executive roles, bad counts and weak PINs, changing nothing', () => {
    const data = db();
    const before = JSON.stringify(data);
    const lead = { id: 'u_lead', role: 'WH3_TeamLeader' };
    assert.throws(() => testAccounts.create(data, { actor: lead, role: 'WH_Staff', count: 1, pin: PIN, at: AT }), /เฉพาะ Admin/);
    assert.throws(() => testAccounts.create(data, { actor: admin, role: 'Admin', count: 1, pin: PIN, at: AT }), /เลือกบทบาท/);
    assert.throws(() => testAccounts.create(data, { actor: admin, role: 'Executive', count: 1, pin: PIN, at: AT }), /เลือกบทบาท/);
    assert.throws(() => testAccounts.create(data, { actor: admin, role: 'WH_Staff', count: 11, pin: PIN, at: AT }), /1 ถึง 10/);
    assert.throws(() => testAccounts.create(data, { actor: admin, role: 'WH_Staff', count: 1, pin: '123456', at: AT }), /เดาง่าย/);
    assert.throws(() => testAccounts.create(data, { actor: admin, role: 'WH_Staff', count: 1, pin: '12a456', at: AT }), /6 หลัก/);
    assert.equal(JSON.stringify(data), before);
    assert.throws(() => testAccounts.list(data, { actor: lead }), /เฉพาะ Admin/);
});

test('lists only test accounts and closes only test accounts, ending their sessions', () => {
    const data = db();
    const [made] = testAccounts.create(data, { actor: admin, role: 'QA_Inspector', count: 1, pin: PIN, at: AT });
    assert.equal(made.name, 'SIT ฝึก QA_Inspector 01');
    data.authSessions.push({ userId: made.id, token: 't2' });
    const { accounts } = testAccounts.list(data, { actor: admin });
    assert.deepEqual(accounts.map((a: Row) => a.code), ['SIT_QC_01', 'SIT_WH_01']);
    assert.throws(() => testAccounts.close(data, { actor: admin, ids: ['u_wh'], at: AT }), /เฉพาะบัญชีทดสอบ/);
    const closed = testAccounts.close(data, { actor: admin, ids: [made.id], at: AT });
    assert.equal(closed[0].status, 'Inactive');
    assert.deepEqual(data.authSessions.map((s: Row) => s.userId), ['u_wh']);
});

test('endpoints are wired for Admin and the page loads the tab, QR encoder and styles', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /pathname === "\/api\/admin\/test-accounts\/create"/);
    assert.match(api, /testAccounts\.create\(db, \{ actor, role: payload\.role/);
    assert.match(api, /testAccounts\.close\(db, \{ actor, ids: payload\.ids/);
    const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
    assert.match(html, /data-staff-tab="test"/);
    assert.match(html, /id="testAccountPanel"[^>]*data-staff-pane="test" hidden/);
    assert.match(html, /<label for="taPin">/);
    assert.ok(html.indexOf('qr-lite.js') < html.indexOf('test-accounts.js'));
    assert.match(html, /test-accounts\.css/);
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(app, /testPanel\.hidden = currentWebUser\(\)\?\.role !== "Admin"/);
});

test('printable sheet: one card per account with a QR to the phone sign-in page; PIN only when given', () => {
    const ctx: Record<string, Row> = { document: { readyState: 'complete', querySelector: () => null }, location: { origin: 'https://example.test' } };
    ctx.window = ctx;
    vm.runInNewContext(readFileSync(new URL('../public/legacy/qr-lite.js', import.meta.url), 'utf8'), ctx);
    vm.runInNewContext(readFileSync(new URL('../public/legacy/test-accounts.js', import.meta.url), 'utf8'), ctx);
    const list = [{ id: 'a', code: 'SIT_WH_01', name: 'SIT ฝึก A 01', role: 'WH_Staff' }, { id: 'b', code: 'SIT_EMP_01', name: 'SIT ฝึก B 01', role: 'Employee' }];
    const withPin = ctx.window.TestAccounts.sheetHtml(list, PIN);
    assert.equal((withPin.match(/<section class="card">/g) || []).length, 2);
    assert.equal((withPin.match(/<svg /g) || []).length, 2);
    assert.match(withPin, /https:\/\/example\.test\/legacy\/mobile\.html#mobileFieldLogin/);
    assert.match(withPin, /https:\/\/example\.test\/legacy\/mobile\.html<\/p>/, 'attendance-only roles go to the staff hub');
    assert.match(withPin, new RegExp(PIN));
    const noPin = ctx.window.TestAccounts.sheetHtml(list, '');
    assert.doesNotMatch(noPin, new RegExp(PIN));
    assert.match(noPin, /ตามที่หัวหน้าแจ้ง/);
    // The page offers every role the server accepts, and nothing else.
    assert.deepEqual([...ctx.window.TestAccounts.ROLES.map((r: Row) => r[0])].sort(), Object.keys(testAccounts.ROLE_KEYS).sort());
});

test('fixed PIN: new accounts can skip the first-sign-in change, and existing test accounts can be given one', () => {
    const data = db();
    const [kept] = testAccounts.create(data, { actor: admin, role: 'WH_Staff', count: 1, pin: PIN, fixedPin: true, at: AT });
    const user = data.users.find((u: Row) => u.id === kept.id);
    assert.equal(user.mustChangePin, false);
    assert.equal(user.mustChangePassword, false);
    assert.equal(user.initialCredentialRequired, false);
    assert.equal(auth.pinMatches(PIN, user.passwordHash), true);
    assert.equal(kept.fixedPin, true);
    assert.equal(kept.firstSignInPending, false);

    // A forced-change account (made without the option) gets a fixed PIN later; lockouts are cleared.
    const [forced] = testAccounts.create(data, { actor: admin, role: 'QA_Inspector', count: 1, pin: PIN, at: AT });
    const target = data.users.find((u: Row) => u.id === forced.id);
    Object.assign(target, { pinFailedAttempts: 5, pinLockedUntil: '2026-12-18T00:00:00.000Z' });
    data.deviceLoginAttempts = [{ userId: forced.id }, { userId: 'u_wh' }];
    const NEW = '730415';
    testAccounts.setFixedPin(data, { actor: admin, ids: [forced.id], pin: NEW, at: '2026-12-17T11:00:00.000Z' });
    assert.equal(auth.pinMatches(NEW, target.pinHash), true);
    assert.equal(target.mustChangePin, false);
    assert.equal(target.pinFailedAttempts, 0);
    assert.equal(target.pinLockedUntil, '');
    assert.deepEqual(data.deviceLoginAttempts.map((a: Row) => a.userId), ['u_wh']);
    assert.equal(testAccounts.list(data, { actor: admin }).accounts.find((a: Row) => a.id === forced.id).fixedPin, true);

    // Once the trainee changes the PIN the badge no longer says fixed.
    target.pinUpdatedAt = '2026-12-17T12:00:00.000Z';
    assert.equal(testAccounts.list(data, { actor: admin }).accounts.find((a: Row) => a.id === forced.id).fixedPin, false);

    // Real staff, closed accounts, weak PINs and non-admins are refused, changing nothing.
    const before = JSON.stringify(data);
    assert.throws(() => testAccounts.setFixedPin(data, { actor: admin, ids: ['u_wh'], pin: NEW, at: AT }), /เฉพาะบัญชีทดสอบ/);
    assert.throws(() => testAccounts.setFixedPin(data, { actor: admin, ids: ['u_old'], pin: NEW, at: AT }), /ปิดแล้ว/);
    assert.throws(() => testAccounts.setFixedPin(data, { actor: admin, ids: [forced.id], pin: '000000', at: AT }), /เดาง่าย/);
    assert.throws(() => testAccounts.setFixedPin(data, { actor: { id: 'x', role: 'WH3_TeamLeader' }, ids: [forced.id], pin: NEW, at: AT }), /เฉพาะ Admin/);
    assert.equal(JSON.stringify(data), before);

    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    assert.match(api, /fixedPin: payload\.fixedPin === true/);
    assert.match(api, /prepareFixedPin\([\s\S]{0,200}updateSupabaseAuthPassword[\s\S]{0,200}setFixedPin\(/);
    const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
    assert.match(html, /id="taFixed" type="checkbox" checked/);
    assert.match(html, /<label for="taFixPin">/);
});
