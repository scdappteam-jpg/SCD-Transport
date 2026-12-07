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
// used) makes those newer local credentials win over Supabase Auth, so a
// password changed after cutover keeps working and the pre-move one does not
// come back.  Accounts not changed since keep signing in through Supabase.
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
    let withHash = 0;
    doc.accounts.forEach((account, index) => {
        const id = String(account?.legacyUserId || '').trim();
        if (!id) throw new Error(`AUTH_IMPORT_FILE account ${index + 1}: legacyUserId missing`);
        if (accounts.has(id)) throw new Error(`AUTH_IMPORT_FILE account ${index + 1}: duplicate legacyUserId ${id}`);
        if (account.authUserId && !UUID.test(String(account.authUserId))) throw new Error(`AUTH_IMPORT_FILE account ${id}: authUserId is not a UUID`);
        const hash = account.passwordHash == null || account.passwordHash === '' ? '' : String(account.passwordHash);
        if (hash && !BCRYPT.test(hash)) throw new Error(`AUTH_IMPORT_FILE account ${id}: passwordHash is not a bcrypt hash`);
        if (hash) withHash++;
        accounts.set(id, {hash});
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
    return {exportedAt, accounts, localAccounts, summary: {accounts: accounts.size, withHash, withoutHash: accounts.size - withHash, localAccounts: localAccounts.size}};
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
    // Same result shape as authenticateWithSupabaseAuth.
    async function authenticate(user, password) {
        if (!user) return {managed: false, valid: false};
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
    return {authenticate, managedEntry, credentialSetAfterExport, summary: imported.summary};
}

function defaultCompare(password, hash) {
    // bcryptjs runs its rounds in small slices, so other requests keep moving.
    const bcrypt = require('bcryptjs');
    // bcrypt ignores bytes past 72; Supabase (Go bcrypt) refuses them, so do the same.
    if (Buffer.byteLength(password) > 72) return Promise.resolve(false);
    return bcrypt.compare(password, hash);
}

module.exports = {FORMAT, resolve, parseImport, loadImport, createLocalAuth, changedLocallySince};
