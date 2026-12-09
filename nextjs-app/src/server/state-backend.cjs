'use strict';

// Shared state (the app_state document, its chunks and the sign-in session
// row) can live in Supabase (PostgREST) or in a PostgreSQL server we run.
// Callers keep building the same PostgREST-shaped requests; for PostgreSQL
// this module turns that small, fixed set of request shapes into SQL with the
// same meaning, so version checks, commit IDs and chunk keys behave the same
// on both backends.  Any other request shape is refused rather than guessed.

const BACKENDS = new Set(['supabase', 'postgres']);

function resolve(env = process.env) {
    const raw = String(env.STATE_BACKEND || '').trim().toLowerCase();
    const backend = raw || 'supabase';
    if (!BACKENDS.has(backend)) throw new Error(`STATE_BACKEND must be "supabase" or "postgres" (got "${raw}")`);
    if (backend === 'postgres' && !String(env.DATABASE_URL || '').trim()) {
        throw new Error('STATE_BACKEND=postgres needs DATABASE_URL');
    }
    return backend;
}

const COLUMNS = new Set(['id', 'data', 'updated_at']);
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

function unsupported(detail) {
    return Object.assign(new Error(`Unsupported shared-state request: ${detail}`), {nonRetryable: true, code: 'STATE_REQUEST_UNSUPPORTED'});
}

// Version strings keep PostgreSQL's full microsecond precision so a version
// read back can always be matched again by the compare-and-swap.
function versionSql(column = 'updated_at') {
    return `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

// select=id,data | data,updated_at | updated_at,data->>stateCommitId |
// users:data->users,profiles:data->hr->employeeProfiles,...
function selectList(select, params) {
    if (!select) throw unsupported('missing select');
    return select.split(',').map(item => {
        const colon = item.indexOf(':');
        const alias = colon >= 0 ? item.slice(0, colon) : null;
        const expr = colon >= 0 ? item.slice(colon + 1) : item;
        if (alias !== null && !KEY.test(alias)) throw unsupported(`alias ${alias}`);
        if (COLUMNS.has(expr)) {
            const sql = expr === 'updated_at' ? versionSql() : expr;
            return `${sql} AS "${alias || expr}"`;
        }
        const match = /^data((?:->[A-Za-z_][A-Za-z0-9_]*)*)(->>[A-Za-z_][A-Za-z0-9_]*)?$/.exec(expr);
        if (!match || (!match[1] && !match[2])) throw unsupported(`select ${expr}`);
        const path = match[1] ? match[1].slice(2).split('->') : [];
        const textKey = match[2] ? match[2].slice(3) : null;
        const name = alias || textKey || path[path.length - 1];
        if (textKey) {
            params.push([...path, textKey]);
            return `data #>> $${params.length}::text[] AS "${name}"`;
        }
        params.push(path);
        return `data #> $${params.length}::text[] AS "${name}"`;
    }).join(', ');
}

function parseQuery(query) {
    const out = {};
    const text = String(query || '');
    if (!text) return out;
    if (text[0] !== '?') throw unsupported('query must start with ?');
    for (const part of text.slice(1).split('&')) {
        const eq = part.indexOf('=');
        if (eq < 0) throw unsupported(`parameter ${part}`);
        const key = part.slice(0, eq);
        if (key in out) throw unsupported(`repeated ${key}`);
        out[key] = part.slice(eq + 1);
    }
    return out;
}

function eqValue(raw, name) {
    if (typeof raw !== 'string' || !raw.startsWith('eq.')) throw unsupported(`${name} filter`);
    return decodeURIComponent(raw.slice(3));
}

// or=(id.eq.a,id.eq.b): each id was encodeURIComponent'd, so commas split safely.
function orIds(raw) {
    const match = /^\((.*)\)$/.exec(raw || '');
    if (!match) throw unsupported('or filter');
    return match[1].split(',').map(term => {
        if (!term.startsWith('id.eq.')) throw unsupported(`or term ${term}`);
        return decodeURIComponent(term.slice(6));
    });
}

function rowValues(body) {
    if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !body.id) throw unsupported('row body needs id');
    if (body.data === undefined) throw unsupported('row body needs data');
    if (!body.updated_at) throw unsupported('row body needs updated_at');
    return [body.id, JSON.stringify(body.data), String(body.updated_at)];
}

function buildStatement(table, method, query, body, {returnRepresentation = false, onPayload} = {}) {
    if (!IDENT.test(table)) throw unsupported(`table ${table}`);
    const q = parseQuery(query);
    const keys = Object.keys(q).sort().join(',');
    if (method === 'GET') {
        const params = [];
        const columns = selectList(q.select, params);
        if (keys === 'id,select') {
            params.push(eqValue(q.id, 'id'));
            return {text: `SELECT ${columns} FROM ${table} WHERE id = $${params.length}`, values: params, returns: true};
        }
        if (keys === 'or,select') {
            params.push(orIds(q.or));
            return {text: `SELECT ${columns} FROM ${table} WHERE id = ANY($${params.length}::text[])`, values: params, returns: true};
        }
        throw unsupported(`GET ${keys}`);
    }
    if (method === 'POST') {
        if (keys) throw unsupported(`POST ${keys}`);
        const values = rowValues(body);
        if (onPayload) onPayload(Buffer.byteLength(values[1]));
        // PostgREST: return=representation without merge-duplicates is a plain
        // insert that fails when the row exists (the explicit first seed);
        // otherwise POST is an upsert on the primary key.
        if (returnRepresentation) {
            return {text: `INSERT INTO ${table} (id, data, updated_at) VALUES ($1, $2::jsonb, $3::timestamptz) RETURNING id, data, ${versionSql()} AS updated_at`, values, returns: true};
        }
        return {text: `INSERT INTO ${table} (id, data, updated_at) VALUES ($1, $2::jsonb, $3::timestamptz) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`, values, returns: false};
    }
    if (method === 'PATCH') {
        if (keys !== 'id,select,updated_at') throw unsupported(`PATCH ${keys}`);
        if (!body || body.data === undefined || !body.updated_at) throw unsupported('PATCH body');
        const params = [];
        const columns = selectList(q.select, params);
        const payload = JSON.stringify(body.data);
        params.push(payload, String(body.updated_at), eqValue(q.id, 'id'), eqValue(q.updated_at, 'updated_at'));
        if (onPayload) onPayload(Buffer.byteLength(payload));
        const n = params.length;
        // The row lock taken by UPDATE makes this compare-and-swap atomic: a
        // second writer holding the same version re-checks updated_at after
        // the first commits and updates nothing.
        return {
            text: `UPDATE ${table} SET data = $${n - 3}::jsonb, updated_at = $${n - 2}::timestamptz WHERE id = $${n - 1} AND updated_at = $${n}::timestamptz RETURNING ${columns}`,
            values: params,
            returns: returnRepresentation,
        };
    }
    throw unsupported(`method ${method}`);
}

// `query(text, values)` must resolve to {rows}; a pg.Pool fits.
function createPostgresRequest({query, table = 'app_state'}) {
    return async function postgresStateRequest(method, query_, body, options) {
        const statement = buildStatement(table, method, query_, body, options);
        let result;
        try {
            result = await query(statement.text, statement.values);
        } catch (error) {
            // A duplicate first seed or bad input will fail again; connection
            // problems stay retryable for the caller's own retry queue.
            if (error && /^(23|22|42)/.test(String(error.code || ''))) error.nonRetryable = true;
            throw error;
        }
        return statement.returns ? result.rows : null;
    };
}

function createPool(connectionString, {max = 10} = {}) {
    // Loaded only when PostgreSQL is selected, so the Supabase path never needs it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const {Pool} = require('pg');
    const pool = new Pool({
        connectionString,
        max,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
        statement_timeout: 45000,
        application_name: 'scd-transport',
    });
    pool.on('error', error => console.error(`[db] PostgreSQL pool error: ${error.message}`));
    return pool;
}

// One pool per process, created on first use so importing this module never
// opens a connection.
let sharedPool = null;
function createPoolOnce(connectionString) {
    if (!sharedPool) sharedPool = createPool(connectionString);
    return sharedPool;
}

module.exports = {resolve, buildStatement, createPostgresRequest, createPool, createPoolOnce, versionSql};
