import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');

function slice(start: string, end: string) {
    const a = api.indexOf(start), b = api.indexOf(end, a);
    assert.ok(a >= 0 && b > a, `missing ${start}`);
    return api.slice(a, b);
}

const sendJsonSource = slice('function sendJson(', '// Save endpoints used to return');

type Captured = { status?: number, headers?: Record<string, unknown>, body?: Buffer | string };
function fakeRes(gzip: boolean) {
    const out: Captured = {};
    let done: (value: Captured) => void = () => {};
    const finished = new Promise<Captured>(resolve => { done = resolve; });
    const res = {
        scdAcceptsGzip: gzip,
        writeHead(status: number, headers: Record<string, unknown>) { out.status = status; out.headers = headers; },
        end(body: Buffer | string) { out.body = body; done(out); }
    };
    return { res, finished };
}

function load() {
    const ctx = vm.createContext({ zlib, Buffer, eiScope: { filterPayload: (p: unknown) => p } });
    vm.runInContext(`${sendJsonSource}; this.sendJson = sendJson; this.acceptsGzip = acceptsGzip;`, ctx);
    return ctx as unknown as { sendJson: (res: unknown, status: number, payload: unknown) => void, acceptsGzip: (req: unknown) => boolean };
}

test('large JSON responses are gzipped for clients that accept it and decode to the same payload', async () => {
    const { sendJson } = load();
    const payload = { dashboard: { jobs: Array.from({ length: 500 }, (_, i) => ({ houseNumber: `H${i}`, status: 'Pending', wh3Documents: { labels: [{ key: 'permit', label: 'ใบอนุญาต', checked: false }] } })) } };
    const { res, finished } = fakeRes(true);
    sendJson(res, 200, payload);
    const out = await finished;
    assert.equal(out.status, 200);
    assert.equal(out.headers?.['Content-Encoding'], 'gzip');
    assert.equal(out.headers?.['Vary'], 'Accept-Encoding');
    const plain = JSON.stringify(payload);
    assert.ok((out.body as Buffer).length * 10 < Buffer.byteLength(plain), 'expected at least 10:1 on repetitive job JSON');
    assert.deepEqual(JSON.parse(zlib.gunzipSync(out.body as Buffer).toString('utf8')), payload);
});

test('small responses and clients without gzip get plain JSON', async () => {
    const { sendJson } = load();
    const small = fakeRes(true);
    sendJson(small.res, 200, { ok: true });
    assert.equal((await small.finished).headers?.['Content-Encoding'], undefined);
    const noGzip = fakeRes(false);
    const big = { rows: 'x'.repeat(50000) };
    sendJson(noGzip.res, 200, big);
    const out = await noGzip.finished;
    assert.equal(out.headers?.['Content-Encoding'], undefined);
    assert.equal(out.body, JSON.stringify(big));
});

test('Accept-Encoding detection', () => {
    const { acceptsGzip } = load();
    assert.equal(acceptsGzip({ headers: { 'accept-encoding': 'gzip, deflate, br' } }), true);
    assert.equal(acceptsGzip({ headers: { 'accept-encoding': 'br' } }), false);
    assert.equal(acceptsGzip({ headers: {} }), false);
    assert.match(api, /async function handleApi\(req, res, pathname\) \{\n\s+if \(res && acceptsGzip\(req\)\) res\.scdAcceptsGzip = true;/);
});

test('save endpoints only send the full dashboard to callers that did not ask for the short response', () => {
    const full = [...api.matchAll(/dashboard: buildDashboard\(db\)/g)].length;
    // mutationDashboard itself and GET /api/bootstrap.
    assert.equal(full, 2);
    assert.ok([...api.matchAll(/\.\.\.mutationDashboard\(req, db\)/g)].length >= 30);
    const ctx = vm.createContext({ buildDashboard: () => ({ jobs: [1] }) });
    vm.runInContext(`${slice('function mutationDashboard(', '\n}\n')}\n}; this.mutationDashboard = mutationDashboard;`, ctx);
    const md = (ctx as unknown as { mutationDashboard: (req: unknown, db: unknown) => unknown }).mutationDashboard;
    assert.equal(JSON.stringify(md({ headers: { 'x-scd-mobile-compact': '1' } }, {})), '{}');
    assert.equal(JSON.stringify(md({ headers: {} }, {})), JSON.stringify({ dashboard: { jobs: [1] } }));
});

test('desktop saves ask for the short response because runAction reloads bootstrap afterwards', () => {
    const a = app.indexOf('async function api(path, payload, method)');
    const body = app.slice(a, app.indexOf('const res = await fetch(apiUrl(path), opts);', a));
    assert.match(body, /if \(m !== "GET" && m !== "HEAD"\) \{[\s\S]*opts\.headers\["X-SCD-Mobile-Compact"\] = "1";/);
    assert.match(app, /async function runAction\(button, task\) \{[\s\S]{0,80}await task\(\);\s*await refresh\(\);/);
});
