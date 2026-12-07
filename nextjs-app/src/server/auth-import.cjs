/* eslint-disable @typescript-eslint/no-require-imports -- server-only auth service */
'use strict';

// Password sign-in for accounts that Supabase Auth used to check.
//
// AUTH_BACKEND=supabase (default): unchanged, Supabase Auth checks them.
// AUTH_BACKEND=local: the app checks them itself against the bcrypt hashes
// exported from Supabase (auth.users.encrypted_password), read from
// AUTH_IMPORT_FILE.  People keep their current password; nobody is reset.
//
// Rules for an account listed in the import file ("managed"):
//  - Its credential was set again by this system after the export
//    (passwordChangedAt later than exportedAt, with a local hash): the local
//    hash is the credential, as for every other account.
//  - Otherwise the imported bcrypt hash is the only credential.  A missing or
//    unusable hash refuses sign-in with ACCOUNT_RECOVERY_REQUIRED, so an older
//    local hash can never become a way in.  Recovery is an Admin PIN reset.
// Accounts not in the file never used Supabase Auth and keep the local path.

const fs = require('node:fs');
const path = require('node:path');

const FORMAT = 'scd-auth-import-v1';
const BCRYPT = /^\$2[aby]\$(0[4-9]|[12][0-9]|3[01])\$[./A-Za-z0-9]{53}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolve(env = process.env) {
    const raw = String(env.AUTH_BACKEND || '').trim().toLowerCase();
    const backend = raw || 'supabase';
    if (!['supabase', 'local'].includes(backend)) throw new Error(`AUTH_BACKEND must be "supabase" or "local" (got "${raw}")`);
    if (backend === 'supabase') return {backend, file: ''};
    const file = String(env.AUTH_IMPORT_FILE || '').trim();
    if (!file || !path.isAbsolute(file)) throw new Error('AUTH_BACKEND=local needs an absolute AUTH_IMPORT_FILE');
    return {backend, file};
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
    return {exportedAt, accounts, summary: {accounts: accounts.size, withHash, withoutHash: accounts.size - withHash}};
}

function loadImport(file) {
    return parseImport(fs.readFileSync(file, 'utf8'));
}

function createLocalAuth({imported, compare = defaultCompare}) {
    function managedEntry(user) {
        return user ? imported.accounts.get(String(user.id)) || null : null;
    }
    function credentialSetAfterExport(user) {
        const changed = Date.parse(user?.passwordChangedAt || '');
        return Boolean(user?.passwordHash) && Number.isFinite(changed) && changed > imported.exportedAt;
    }
    // Same result shape as authenticateWithSupabaseAuth.
    async function authenticate(user, password) {
        const entry = managedEntry(user);
        if (!entry || credentialSetAfterExport(user)) return {managed: false, valid: false};
        if (!entry.hash) return {managed: true, valid: false, recoveryRequired: true};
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

module.exports = {FORMAT, resolve, parseImport, loadImport, createLocalAuth};
