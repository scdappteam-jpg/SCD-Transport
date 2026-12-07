#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- standalone admin script */
'use strict';
// Copy the Supabase bucket "scd-documents" to a folder for STORAGE_BACKEND=local,
// and prove the copy is complete.
//
//   STORAGE_DIR=<public folder> node scripts/storage-copy.cjs copy   <dir> <manifest.json>   (needs SUPABASE_URL + service key in env)
//   STORAGE_DIR=<public folder> node scripts/storage-copy.cjs verify <dir> <manifest.json>
//
// STORAGE_DIR is the folder the app serves at /storage/... to anyone with the
// URL.  <dir> holds private files (medical certificates), so the script
// refuses to run unless <dir> is outside it (following symlinks), the same
// rule the server applies to STORAGE_OBJECT_DIR.
//
// "copy" lists the bucket at that moment, downloads every object, writes it
// to <dir>/<object path> (same paths the app uses), and records the source
// count and SHA-256 of every object in the manifest.  Run it again in the
// cutover window (writers stopped) for the final count; files already copied
// with the same size are downloaded again only to check their checksum.
// "verify" re-reads <dir> and compares every file with the manifest.
// Nothing is ever deleted, in Supabase or on disk.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const objectStorage = require('../src/server/object-storage.cjs');
const {serviceKey, serviceHeaders} = require('../src/server/supabase-service-auth.cjs');

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function listBucket({url, key, fetcher = fetch, bucket = objectStorage.BUCKET, pageSize = 1000}) {
    const objects = [];
    const walk = async prefix => {
        for (let offset = 0; ; offset += pageSize) {
            const response = await fetcher(`${url}/storage/v1/object/list/${bucket}`, {
                method: 'POST',
                headers: {...serviceHeaders(key), 'Content-Type': 'application/json'},
                body: JSON.stringify({prefix, limit: pageSize, offset, sortBy: {column: 'name', order: 'asc'}}),
            });
            if (!response.ok) throw new Error(`List ${prefix || '/'} failed: HTTP ${response.status}`);
            const items = await response.json();
            for (const item of items) {
                const full = prefix ? `${prefix}/${item.name}` : item.name;
                if (item.id === null || item.id === undefined) await walk(full); // folder
                else objects.push({path: full, size: Number(item.metadata?.size ?? -1)});
            }
            if (items.length < pageSize) return;
        }
    };
    await walk('');
    return objects.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

async function copyBucket({url, key, dir, storageDir, fetcher = fetch, log = console.log}) {
    objectStorage.assertPrivateDir(dir, storageDir);
    const store = objectStorage.createObjectStore({backend: 'local', dir});
    const source = objectStorage.createObjectStore({url, key, fetcher});
    const listed = await listBucket({url, key, fetcher});
    const files = [];
    for (const [index, item] of listed.entries()) {
        objectStorage.checkObjectPath(item.path);
        const got = await source.get(item.path);
        if (!got.ok) throw new Error(`Download failed: ${item.path} (HTTP ${got.status})`);
        const checksum = sha256(got.bytes);
        const existing = await store.get(item.path);
        if (!existing.ok || sha256(existing.bytes) !== checksum) {
            const saved = await store.put(item.path, got.bytes);
            if (!saved.ok) throw new Error(`Write failed: ${item.path}`);
        }
        files.push({path: item.path, size: got.bytes.length, sha256: checksum});
        if ((index + 1) % 100 === 0) log(`copied ${index + 1}/${listed.length}`);
    }
    return {bucket: objectStorage.BUCKET, createdAt: new Date().toISOString(), count: files.length, totalBytes: files.reduce((n, f) => n + f.size, 0), files};
}

function verifyCopy({dir, manifest}) {
    const problems = [];
    for (const file of manifest.files) {
        const full = path.join(dir, ...objectStorage.checkObjectPath(file.path));
        if (!fs.existsSync(full)) { problems.push({path: file.path, problem: 'missing'}); continue; }
        const bytes = fs.readFileSync(full);
        if (sha256(bytes) !== file.sha256) problems.push({path: file.path, problem: 'checksum differs'});
    }
    if (manifest.count !== manifest.files.length) problems.push({path: '', problem: `manifest count ${manifest.count} != ${manifest.files.length} entries`});
    return {ok: problems.length === 0, expected: manifest.count, checked: manifest.files.length, problems};
}

async function main([command, dir, manifestFile], env = process.env) {
    if (!['copy', 'verify'].includes(command) || !dir || !manifestFile || !path.isAbsolute(dir)) {
        console.error('usage: STORAGE_DIR=<public folder> storage-copy.cjs copy|verify <absolute dir> <manifest.json>');
        return 2;
    }
    // Same rule as the server: the copy holds private files (medical
    // certificates) and must never land where /storage/... is served.
    try { objectStorage.assertPrivateDir(dir, String(env.STORAGE_DIR || '').trim()); }
    catch (error) { console.error(error.message); return 2; }
    if (command === 'copy') {
        const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
        const key = serviceKey();
        if (!url || !key) { console.error('SUPABASE_URL and the service key must be set'); return 2; }
        const manifest = await copyBucket({url, key, dir, storageDir: String(env.STORAGE_DIR || '').trim()});
        fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
        console.log(`source objects: ${manifest.count}, bytes: ${manifest.totalBytes}, manifest: ${manifestFile}`);
    }
    const result = verifyCopy({dir, manifest: JSON.parse(fs.readFileSync(manifestFile, 'utf8'))});
    console.log(result.ok ? `verified ${result.checked}/${result.expected} files: all match` : `MISMATCH: ${result.problems.length} problem(s)`);
    for (const problem of result.problems.slice(0, 50)) console.log(`  ${problem.problem}: ${problem.path}`);
    return result.ok ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2), process.env).then(code => process.exit(code), error => { console.error(error.message); process.exit(1); });

module.exports = {listBucket, copyBucket, verifyCopy, main};
