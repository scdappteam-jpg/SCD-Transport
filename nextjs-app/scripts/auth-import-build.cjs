#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- standalone admin script */
'use strict';
// Build AUTH_IMPORT_FILE for AUTH_BACKEND=local from a Supabase export.
//
// 1. On the Supabase database (read-only query), export every account the app
//    currently sends to Supabase Auth (a user_profiles row with auth_user_id
//    and login_email) to a JSON file:
//
//    \t \a \o supabase-auth-export.json
//    select json_build_object(
//      'exportedAt', now(),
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
// 2. node scripts/auth-import-build.cjs supabase-auth-export.json /path/auth-import.json
//
// Accounts whose Supabase user is missing, deleted or banned, or has no bcrypt
// hash, are written without a hash: they must go through account recovery
// (Admin PIN reset) instead of signing in.  The output holds password hashes:
// it is written readable by its owner only, and the script prints counts, never hashes.

const fs = require('node:fs');
const authImport = require('../src/server/auth-import.cjs');

const BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

function build(exportDoc) {
    const rows = Array.isArray(exportDoc?.rows) ? exportDoc.rows : null;
    if (!rows) throw new Error('Export needs a rows list');
    const exportedAt = new Date(exportDoc.exportedAt);
    if (Number.isNaN(exportedAt.getTime())) throw new Error('Export needs exportedAt');
    const accounts = rows.map(row => {
        const hash = String(row.encrypted_password || '');
        const usable = !row.blocked && BCRYPT.test(hash);
        return {legacyUserId: String(row.legacy_user_id || '').trim(), authUserId: row.auth_user_id || null, passwordHash: usable ? hash : null};
    });
    const doc = {format: authImport.FORMAT, exportedAt: exportedAt.toISOString(), count: accounts.length, accounts};
    const parsed = authImport.parseImport(JSON.stringify(doc)); // same checks the server runs at start
    return {doc, summary: parsed.summary};
}

function main([input, output]) {
    if (!input || !output) { console.error('usage: auth-import-build.cjs <supabase-auth-export.json> <auth-import.json>'); return 2; }
    const {doc, summary} = build(JSON.parse(fs.readFileSync(input, 'utf8')));
    fs.writeFileSync(output, JSON.stringify(doc), {mode: 0o600});
    fs.chmodSync(output, 0o600);
    console.log(`accounts: ${summary.accounts}, with hash: ${summary.withHash}, need recovery: ${summary.withoutHash}, exportedAt: ${doc.exportedAt}`);
    return 0;
}

if (require.main === module) {
    try { process.exit(main(process.argv.slice(2))); }
    catch (error) { console.error(error.message); process.exit(1); }
}

module.exports = {build};
