/* eslint-disable @typescript-eslint/no-require-imports -- server-only storage service */
'use strict';

// Durable copies of uploaded files (attendance selfies, medical certificates,
// staff photos, job attachments).  Object paths are the same as in the
// Supabase bucket "scd-documents", so a bucket copied to disk keeps every
// object at the same relative path and every existing /storage/... URL keeps
// resolving to the same bytes.
//
// STORAGE_BACKEND=supabase (default): Supabase Storage, unchanged.
// STORAGE_BACKEND=local: files under STORAGE_OBJECT_DIR on this server.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {serviceHeaders} = require('./supabase-service-auth.cjs');

const BUCKET = 'scd-documents';
const BACKENDS = new Set(['supabase', 'local']);
const CONTENT_TYPES = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf'};

// Path boundary by folder, never by string prefix: /srv/storage-private is
// not inside /srv/storage.
function inside(parent, child) {
    const rel = path.relative(parent, child);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

// The real location of a path, following symlinks of the part that exists,
// so a link cannot hide one folder inside another.
function realLocation(target) {
    let current = path.resolve(target);
    const rest = [];
    for (;;) {
        try { return path.join(fs.realpathSync.native(current), ...rest); }
        catch (error) {
            if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
            const parent = path.dirname(current);
            if (parent === current) return path.join(current, ...rest);
            rest.unshift(path.basename(current));
            current = parent;
        }
    }
}

// A file inside root (not root itself), judged on real locations.
function withinDir(root, target) {
    const realRoot = realLocation(root), realTarget = realLocation(target);
    return realTarget !== realRoot && inside(realRoot, realTarget);
}

// Private objects (medical certificates) must never sit where /storage/...
// is served to anyone with the URL, nor may the served folder sit inside them.
function assertPrivateDir(dir, storageDir) {
    if (!dir || !path.isAbsolute(dir)) throw new Error('Object folder must be an absolute path');
    if (!storageDir || !path.isAbsolute(storageDir)) throw new Error('STORAGE_DIR (the publicly served folder) must be known and absolute to check the object folder');
    const realDir = realLocation(dir), realPublic = realLocation(storageDir);
    if (inside(realPublic, realDir) || inside(realDir, realPublic)) {
        throw new Error('STORAGE_OBJECT_DIR must be outside STORAGE_DIR (files there are publicly served)');
    }
    return path.resolve(dir);
}

function resolve(env = process.env, {storageDir} = {}) {
    const raw = String(env.STORAGE_BACKEND || '').trim().toLowerCase();
    const backend = raw || 'supabase';
    if (!BACKENDS.has(backend)) throw new Error(`STORAGE_BACKEND must be "supabase" or "local" (got "${raw}")`);
    if (backend !== 'local') return {backend, dir: ''};
    const configured = String(env.STORAGE_OBJECT_DIR || '').trim();
    if (!configured || !path.isAbsolute(configured)) throw new Error('STORAGE_BACKEND=local needs an absolute STORAGE_OBJECT_DIR');
    return {backend, dir: assertPrivateDir(configured, storageDir)};
}

function checkObjectPath(objectPath) {
    const text = String(objectPath || '');
    const parts = text.split('/');
    if (!text || text.includes('\\') || text.includes('\0') || parts.some(part => !part || part === '.' || part === '..')) {
        throw Object.assign(new Error('Invalid storage object path'), {statusCode: 400});
    }
    return parts;
}

function encodedPath(objectPath) {
    return checkObjectPath(objectPath).map(encodeURIComponent).join('/');
}

// Result of get(): {ok:true, bytes, contentType} or {ok:false, status, notFound}.
function createSupabaseStore({url, key, fetcher = fetch}) {
    const enabled = Boolean(url && key);
    const endpoint = objectPath => `${url}/storage/v1/object/${BUCKET}/${encodedPath(objectPath)}`;
    return {
        backend: 'supabase',
        enabled,
        async put(objectPath, bytes, contentType) {
            const response = await fetcher(endpoint(objectPath), {
                method: 'PUT',
                headers: {...serviceHeaders(key), 'Content-Type': contentType || 'application/octet-stream', 'x-upsert': 'true'},
                body: bytes,
                signal: AbortSignal.timeout(30000),
            });
            return {ok: response.ok, status: response.status};
        },
        async get(objectPath) {
            const response = await fetcher(endpoint(objectPath), {headers: serviceHeaders(key), signal: AbortSignal.timeout(30000)});
            if (response.ok) return {ok: true, bytes: Buffer.from(await response.arrayBuffer()), contentType: response.headers.get('content-type') || ''};
            // Supabase reports a missing object as 404, or as 400 with statusCode "404" in the body.
            const detail = await response.json().catch(() => ({}));
            return {ok: false, status: response.status, notFound: response.status === 404 || String(detail?.statusCode) === '404'};
        },
    };
}

function createLocalStore({dir}) {
    const root = path.resolve(dir);
    const fileFor = objectPath => {
        const file = path.resolve(root, ...checkObjectPath(objectPath));
        if (!inside(root, file) || file === root) throw Object.assign(new Error('Invalid storage object path'), {statusCode: 400});
        return file;
    };
    return {
        backend: 'local',
        enabled: true,
        root,
        async put(objectPath, bytes) {
            const file = fileFor(objectPath);
            try {
                await fs.promises.mkdir(path.dirname(file), {recursive: true});
                // Write to a temporary name and rename, so a reader never sees half a file.
                const temp = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
                await fs.promises.writeFile(temp, bytes, {mode: 0o640});
                await fs.promises.rename(temp, file);
                return {ok: true, status: 200};
            } catch (error) {
                console.warn(`[storage] Local object write failed: ${error.code || error.message}`);
                return {ok: false, status: 503};
            }
        },
        async get(objectPath) {
            const file = fileFor(objectPath);
            try {
                const bytes = await fs.promises.readFile(file);
                return {ok: true, bytes, contentType: CONTENT_TYPES[path.extname(file).toLowerCase()] || ''};
            } catch (error) {
                if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return {ok: false, status: 404, notFound: true};
                return {ok: false, status: 503, notFound: false};
            }
        },
    };
}

// A bad object path (for example an unrecognised filename that produced an
// empty path) is answered like a missing object, never as a server error.
function guarded(store) {
    const invalid = error => {
        if (error?.statusCode !== 400) throw error;
        return {ok: false, status: 400, notFound: true};
    };
    return {
        ...store,
        put: (objectPath, bytes, contentType) => store.put(objectPath, bytes, contentType).catch(invalid),
        get: objectPath => store.get(objectPath).catch(invalid),
    };
}

function createObjectStore({backend = 'supabase', url, key, dir, fetcher} = {}) {
    return guarded(backend === 'local' ? createLocalStore({dir}) : createSupabaseStore({url, key, fetcher}));
}

module.exports = {BUCKET, resolve, createObjectStore, checkObjectPath, inside, withinDir, assertPrivateDir};
