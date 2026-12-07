/* eslint-disable @typescript-eslint/no-require-imports -- server-only auth service */
'use strict';

// Password sign-in for accounts that Supabase Auth used to check.
//
// AUTH_BACKEND=supabase (default): unchanged, Supabase Auth checks them.
// AUTH_BACKEND=local: the app checks them itself against the bcrypt hashes
// exported from Supabase (auth.users.encrypted_password), read from
// AUTH_IMPORT_FILE.  People keep their current password; nobody is reset.
//
// The file is a complete roster of the app's accounts at export time:
//  - accounts: every account Supabase Auth checked, with its bcrypt hash
//    (or none);
//  - localAccounts: every other account, confirmed as never checked by
//    Supabase Auth.
// Rules, in order:
//  0. Suspended in Supabase at export (banned, deleted, or no Supabase user):
//     refused with ACCOUNT_SUSPENDED, sessions included.  An Admin PIN reset
//     does not lift it; only the deliberate Admin action does
//     (importSuspensionLiftedAt later than exportedAt).
//  1. Credential set by this system after the export (passwordChangedAt later
//     than exportedAt, with a local hash): the local hash, for any account.
//     This covers changes, Admin resets and accounts created after cutover.
//  2. In accounts: the imported hash is the only credential; no usable hash
//     means ACCOUNT_RECOVERY_REQUIRED.
//  3. In localAccounts: the existing local path.
//  4. In neither (for example dropped from the export by mistake):
//     ACCOUNT_RECOVERY_REQUIRED.  An older local hash is never a way in.
// Recovery is an Admin PIN reset, which is rule 1.

const fs = require('node:fs');
const path = require('node:path');

const FORMAT = 'scd-auth-import-v2';
const BCRYPT = /^\$2[aby]\$(0[4-9]|[12][0-9]|3[01])\$[./A-Za-z0-9]{53}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rollback from local to Supabase: Supabase still holds the passwords from
// before the move, while changes and resets made in local mode exist only as
// local hashes.  AUTH_ROLLBACK_SINCE (the exportedAt of the import that was
// used) marks those accounts as waiting for sync.  For them only, and only
// while Supabase holds nothing newer (see rollbackDecision), the local hash is
// checked; a successful sign-in writes the password to Supabase Auth, and
// from then on Supabase checks it again.  Supabase's ban/delete state is read
// first every time.  Accounts not changed in local mode use Supabase as usual.
function rollbackSince(env) {
    const raw = String(env.AUTH_ROLLBACK_SINCE || '').trim();
    if (!raw) return null;
    const at = Date.parse(raw);
    if (!Number.isFinite(at)) throw new Error('AUTH_ROLLBACK_SINCE must be an ISO date-time (the exportedAt of the auth import)');
    return at;
}

function changedLocallySince(user, since) {
    const changed = Date.parse(user?.passwordChangedAt || '');
    return since !== null && Boolean(user?.passwordHash) && Number.isFinite(changed) && changed > since;
}

// Pending account during rollback; supabaseUser is GoTrue's admin user (or null).
//  'suspended': no Supabase user, deleted, or banned now;
//  'supabase':  Supabase holds a credential newer than the local one (changed
//               there directly by an Admin, or already synced);
//  'local':     still waiting for sync: check the local hash, then sync.
function rollbackDecision(user, supabaseUser, now = Date.now()) {
    if (!supabaseUser || supabaseUser.deleted_at) return 'suspended';
    const banned = Date.parse(supabaseUser.banned_until || '');
    if (Number.isFinite(banned) && banned > now) return 'suspended';
    const remote = Date.parse(supabaseUser.updated_at || '');
    const local = Date.parse(user?.passwordChangedAt || '');
    if (!Number.isFinite(remote) || !Number.isFinite(local) || remote >= local) return 'supabase';
    return 'local';
}

function resolve(env = process.env) {
    const raw = String(env.AUTH_BACKEND || '').trim().toLowerCase();
    const backend = raw || 'supabase';
    if (!['supabase', 'local'].includes(backend)) throw new Error(`AUTH_BACKEND must be "supabase" or "local" (got "${raw}")`);
    if (backend === 'supabase') return {backend, file: '', rollbackSince: rollbackSince(env)};
    const file = String(env.AUTH_IMPORT_FILE || '').trim();
    if (!file || !path.isAbsolute(file)) throw new Error('AUTH_BACKEND=local needs an absolute AUTH_IMPORT_FILE');
    return {backend, file, rollbackSince: null};
}

// Never include hash values in errors: they end up in logs.
function parseImport(text) {
    let doc;
    try { doc = JSON.parse(text); } catch { throw new Error('AUTH_IMPORT_FILE is not valid JSON'); }
    if (doc?.format !== FORMAT) throw new Error(`AUTH_IMPORT_FILE format must be ${FORMAT}`);
    const exportedAt = Date.parse(doc.exportedAt);
    if (!Number.isFinite(exportedAt)) throw new Error('AUTH_IMPORT_FILE needs exportedAt');
    if (!Array.isArray(doc.accounts)) throw new Error('AUTH_IMPORT_FILE needs an accounts list');
    const accounts = new Map();
    let withHash = 0, suspended = 0;
    doc.accounts.forEach((account, index) => {
        const id = String(account?.legacyUserId || '').trim();
        if (!id) throw new Error(`AUTH_IMPORT_FILE account ${index + 1}: legacyUserId missing`);
        if (accounts.has(id)) throw new Error(`AUTH_IMPORT_FILE account ${index + 1}: duplicate legacyUserId ${id}`);
        if (account.authUserId && !UUID.test(String(account.authUserId))) throw new Error(`AUTH_IMPORT_FILE account ${id}: authUserId is not a UUID`);
        const hash = account.passwordHash == null || account.passwordHash === '' ? '' : String(account.passwordHash);
        if (hash && !BCRYPT.test(hash)) throw new Error(`AUTH_IMPORT_FILE account ${id}: passwordHash is not a bcrypt hash`);
        if (account.suspended !== undefined && typeof account.suspended !== 'boolean') throw new Error(`AUTH_IMPORT_FILE account ${id}: suspended must be true or false`);
        if (account.suspended && hash) throw new Error(`AUTH_IMPORT_FILE account ${id}: a suspended account must not carry a hash`);
        if (hash) withHash++;
        if (account.suspended) suspended++;
        accounts.set(id, {hash, suspended: account.suspended === true});
    });
    if (Number.isInteger(doc.count) && doc.count !== accounts.size) throw new Error(`AUTH_IMPORT_FILE count ${doc.count} does not match ${accounts.size} accounts`);
    if (!Array.isArray(doc.localAccounts)) throw new Error('AUTH_IMPORT_FILE needs a localAccounts list (accounts never checked by Supabase Auth)');
    const localAccounts = new Set();
    doc.localAccounts.forEach((value, index) => {
        const id = String(value || '').trim();
        if (!id) throw new Error(`AUTH_IMPORT_FILE local account ${index + 1}: id missing`);
        if (accounts.has(id)) throw new Error(`AUTH_IMPORT_FILE account ${id} is listed as both Supabase-managed and local`);
        if (localAccounts.has(id)) throw new Error(`AUTH_IMPORT_FILE local account ${index + 1}: duplicate ${id}`);
        localAccounts.add(id);
    });
    return {exportedAt, accounts, localAccounts, summary: {accounts: accounts.size, withHash, withoutHash: accounts.size - withHash, suspended, localAccounts: localAccounts.size}};
}

function loadImport(file) {
    return parseImport(fs.readFileSync(file, 'utf8'));
}

function createLocalAuth({imported, compare = defaultCompare}) {
    function managedEntry(user) {
        return user ? imported.accounts.get(String(user.id)) || null : null;
    }
    function credentialSetAfterExport(user) {
        return changedLocallySince(user, imported.exportedAt);
    }
    function isSuspended(user) {
        if (!managedEntry(user)?.suspended) return false;
        const lifted = Date.parse(user.importSuspensionLiftedAt || '');
        return !(Number.isFinite(lifted) && lifted > imported.exportedAt);
    }
    // Deliberate Admin action; the only way out of rule 0.  Written to the HR audit log.
    function liftSuspension(db, {actor, userId, reason, at}) {
        const fail = (message, statusCode, code) => { throw Object.assign(new Error(message), {statusCode, code}); };
        if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin เท่านั้น', 403, 'FORBIDDEN');
        const text = String(reason || '').trim();
        if (!text) fail('กรุณาระบุเหตุผลการปลดระงับ', 422, 'REASON_REQUIRED');
        const target = (db.users || []).find(u => u.id === String(userId || '').trim()) || fail('ไม่พบบัญชีนี้', 404, 'USER_NOT_FOUND');
        if (!isSuspended(target)) fail('บัญชีนี้ไม่ได้ถูกระงับจากการย้ายระบบ', 409, 'NOT_SUSPENDED');
        if (target.id === actor.id) fail('ปลดระงับบัญชีของตัวเองไม่ได้', 409, 'SELF_LIFT');
        Object.assign(target, {importSuspensionLiftedAt: at, importSuspensionLiftedBy: actor.id, updatedAt: at});
        db.hr ||= {}; db.hr.auditLogs ||= [];
        db.hr.auditLogs.push({id: `HRAUD-${Date.now()}-${require('node:crypto').randomBytes(3).toString('hex')}`, action: 'AuthImportSuspensionLifted', actorId: actor.id,
            detail: {employeeId: target.id, code: target.code || '', reason: text.slice(0, 300)}, at});
        return {ok: true, userId: target.id, recoveryRequired: !(credentialSetAfterExport(target) || managedEntry(target)?.hash)};
    }
    // Same result shape as authenticateWithSupabaseAuth.
    async function authenticate(user, password) {
        if (!user) return {managed: false, valid: false};
        if (isSuspended(user)) return {managed: true, valid: false, suspended: true};
        if (credentialSetAfterExport(user)) return {managed: false, valid: false};
        const entry = managedEntry(user);
        if (!entry) {
            if (imported.localAccounts.has(String(user.id))) return {managed: false, valid: false};
            return {managed: true, valid: false, recoveryRequired: true, reason: 'NOT_IN_IMPORT'};
        }
        if (!entry.hash) return {managed: true, valid: false, recoveryRequired: true, reason: 'NO_HASH'};
        let valid = false;
        try { valid = await compare(String(password ?? ''), entry.hash); }
        catch { valid = false; }
        return {managed: true, valid};
    }
    return {authenticate, managedEntry, credentialSetAfterExport, isSuspended, liftSuspension, summary: imported.summary};
}

function defaultCompare(password, hash) {
    // bcryptjs runs its rounds in small slices, so other requests keep moving.
    const bcrypt = require('bcryptjs');
    // bcrypt ignores bytes past 72; Supabase (Go bcrypt) refuses them, so do the same.
    if (Buffer.byteLength(password) > 72) return Promise.resolve(false);
    return bcrypt.compare(password, hash);
}

module.exports = {FORMAT, resolve, parseImport, loadImport, createLocalAuth, changedLocallySince, rollbackDecision};
