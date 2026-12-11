#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- standalone admin script */
'use strict';
// Build and check AUTH_IMPORT_FILE for AUTH_BACKEND=local.
//
// The file must be a complete roster: every account Supabase Auth checks
// (with its bcrypt hash) and every other account of the app (local-only).
// The server refuses sign-in for any account that is in neither list.
//
// Two read-only exports, taken in the cutover window with writers stopped:
//
// (a) Supabase Auth accounts (Supabase database):
//    \t \a \o supabase-auth-export.json
//    select json_build_object(
//      'exportedAt', now(),
//      'managedCount', (select count(*) from public.user_profiles
//                        where auth_user_id is not null and login_email is not null),
//      'rows', coalesce(json_agg(json_build_object(
//        'legacy_user_id', p.legacy_user_id,
//        'auth_user_id', p.auth_user_id,
//        'encrypted_password', u.encrypted_password,
//        'blocked', (u.id is null or u.deleted_at is not null or coalesce(u.banned_until > now(), false))
//      ) order by p.legacy_user_id), '[]'::json))
//    from public.user_profiles p
//    left join auth.users u on u.id = p.auth_user_id
//    where p.auth_user_id is not null and p.login_email is not null;
//
// (b) Every account id in the app state (the state database):
//    \t \a \o app-users.json
//    select json_agg(u->>'id') from app_state, jsonb_array_elements(data->'users') u
//    where app_state.id = 'scd-transport';
//
//   node scripts/auth-import-build.cjs build  supabase-auth-export.json app-users.json /path/auth-import.json
//
// Then compare with the source again, using a separate query for the list of
// Supabase Auth accounts (must match the file exactly before AUTH_BACKEND=local):
//    \t \a \o supabase-auth-ids.json
//    select json_agg(legacy_user_id order by legacy_user_id) from public.user_profiles
//    where auth_user_id is not null and login_email is not null;
//
//   node scripts/auth-import-build.cjs verify /path/auth-import.json supabase-auth-ids.json app-users.json
//
// Rollback to AUTH_BACKEND=supabase: list the accounts whose password was set
// in local mode (they need an Admin reset, which writes Supabase Auth):
//    \t \a \o app-users-full.json
//    select data->'users' from app_state where id = 'scd-transport';
//   node scripts/auth-import-build.cjs rollback-list app-users-full.json supabase-auth-ids.json <AUTH_ROLLBACK_SINCE> <AUTH_ROLLBACK_UNTIL>
// (supabase-auth-ids.json: the same query as for verify, run at rollback time.)
// Local-only accounts are not listed: they keep their local password.  Prints ids only.
//
// Accounts whose Supabase user is missing, deleted or banned get no hash and
// suspended: true; the app refuses them until an Admin lifts the suspension on
// purpose.  Accounts with no usable bcrypt hash get no hash and go through
// account recovery (Admin PIN reset).
// The output holds password hashes: written owner-only; only counts are printed.

const fs = require('node:fs');
const authImport = require('../src/server/auth-import.cjs');

const BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const ids = list => {
    if (!Array.isArray(list)) throw new Error('Account id list must be a JSON array');
    const out = list.map(value => String(value ?? '').trim());
    if (out.some(id => !id)) throw new Error('Account id list has an empty id');
    if (new Set(out).size !== out.length) throw new Error('Account id list has duplicates');
    return out;
};

function build(exportDoc, appUserIds) {
    const rows = Array.isArray(exportDoc?.rows) ? exportDoc.rows : null;
    if (!rows) throw new Error('Export needs a rows list');
    const exportedAt = new Date(exportDoc.exportedAt);
    if (Number.isNaN(exportedAt.getTime())) throw new Error('Export needs exportedAt');
    if (!Number.isInteger(exportDoc.managedCount)) throw new Error('Export needs managedCount (counted separately in the same query)');
    if (exportDoc.managedCount !== rows.length) throw new Error(`Export has ${rows.length} rows but the source counted ${exportDoc.managedCount} Supabase Auth accounts`);
    const accounts = rows.map(row => {
        const hash = String(row.encrypted_password || '');
        if (typeof row.blocked !== 'boolean') throw new Error(`Export row ${String(row.legacy_user_id || '?')}: blocked must be true or false`);
        const usable = !row.blocked && BCRYPT.test(hash);
        // Suspended (banned, deleted, or no Supabase user) is kept apart from
        // "no usable hash": a PIN reset recovers the latter, never the former.
        return {legacyUserId: String(row.legacy_user_id || '').trim(), authUserId: row.auth_user_id || null, passwordHash: usable ? hash : null, suspended: row.blocked === true};
    });
    const managed = new Set(accounts.map(account => account.legacyUserId));
    const appIds = ids(appUserIds);
    const localAccounts = appIds.filter(id => !managed.has(id));
    const doc = {format: authImport.FORMAT, exportedAt: exportedAt.toISOString(), count: accounts.length, accounts, localAccounts};
    const parsed = authImport.parseImport(JSON.stringify(doc)); // same checks the server runs at start
    const notInApp = [...managed].filter(id => !appIds.includes(id)).length;
    return {doc, summary: {...parsed.summary, managedNotInApp: notInApp}};
}

// Exact comparison of the file with a fresh source list. Returns problems, never hashes.
function verify(importDoc, sourceManagedIds, appUserIds) {
    const parsed = authImport.parseImport(JSON.stringify(importDoc));
    const source = new Set(ids(sourceManagedIds));
    const fileManaged = new Set(parsed.accounts.keys());
    const problems = [];
    for (const id of source) {
        if (parsed.localAccounts.has(id)) problems.push(`Supabase Auth account listed as local-only: ${id}`);
        else if (!fileManaged.has(id)) problems.push(`Supabase Auth account missing from the file: ${id}`);
    }
    for (const id of fileManaged) if (!source.has(id)) problems.push(`File lists an account Supabase Auth does not have: ${id}`);
    if (appUserIds) {
        for (const id of ids(appUserIds)) if (!fileManaged.has(id) && !parsed.localAccounts.has(id)) problems.push(`App account in neither list: ${id}`);
    }
    return {ok: problems.length === 0, sourceManaged: source.size, fileManaged: fileManaged.size, localAccounts: parsed.localAccounts.size, problems};
}

// Accounts that need an Admin reset after a rollback (ids only, never hashes).
function rollbackList(users, managedIds, since, until, now = Date.now()) {
    if (!Array.isArray(users)) throw new Error('Users must be a JSON array of user objects');
    const managed = new Set(ids(managedIds));
    const window = authImport.rollbackWindow({AUTH_ROLLBACK_SINCE: since, AUTH_ROLLBACK_UNTIL: until}, now);
    return users.filter(user => managed.has(String(user.id)) && authImport.changedDuringLocal(user, window)).map(user => String(user.id)).sort();
}

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function main([command, ...args]) {
    if (command === 'build' && args.length === 3) {
        const [exportFile, appUsersFile, output] = args;
        const {doc, summary} = build(readJson(exportFile), readJson(appUsersFile));
        fs.writeFileSync(output, JSON.stringify(doc), {mode: 0o600});
        fs.chmodSync(output, 0o600);
        console.log(`Supabase Auth accounts: ${summary.accounts} (with hash: ${summary.withHash}, without hash: ${summary.withoutHash}, of which suspended: ${summary.suspended}), local-only: ${summary.localAccounts}, Supabase accounts not in app: ${summary.managedNotInApp}, exportedAt: ${doc.exportedAt}`);
        return 0;
    }
    if (command === 'verify' && (args.length === 2 || args.length === 3)) {
        const [importFile, sourceIdsFile, appUsersFile] = args;
        const result = verify(readJson(importFile), readJson(sourceIdsFile), appUsersFile ? readJson(appUsersFile) : null);
        console.log(`source Supabase Auth accounts: ${result.sourceManaged}, in file: ${result.fileManaged}, local-only: ${result.localAccounts}`);
        console.log(result.ok ? 'MATCH: the file covers exactly the source accounts' : `MISMATCH: ${result.problems.length} problem(s)`);
        for (const problem of result.problems.slice(0, 50)) console.log(`  ${problem}`);
        return result.ok ? 0 : 1;
    }
    if (command === 'rollback-list' && args.length === 4) {
        const pending = rollbackList(readJson(args[0]), readJson(args[1]), args[2], args[3]);
        console.log(`accounts needing an Admin reset after rollback: ${pending.length}`);
        for (const id of pending) console.log(`  ${id}`);
        return 0;
    }
    console.error('usage: auth-import-build.cjs build <supabase-auth-export.json> <app-users.json> <auth-import.json>\n       auth-import-build.cjs verify <auth-import.json> <supabase-auth-ids.json> [app-users.json]\n       auth-import-build.cjs rollback-list <app-users-full.json> <supabase-auth-ids.json> <since> <until>');
    return 2;
}

if (require.main === module) {
    try { process.exit(main(process.argv.slice(2))); }
    catch (error) { console.error(error.message); process.exit(1); }
}

module.exports = {build, verify, rollbackList};
