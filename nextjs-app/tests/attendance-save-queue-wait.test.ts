import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');

function slice(source: string, start: string, end: string) {
    const from = source.indexOf(start);
    assert.ok(from >= 0, start);
    return source.slice(from, source.indexOf(end, from));
}

test('check-in, check-out and location pings wait at most a few seconds for the upload queue', () => {
    assert.match(api, /if \(ATTENDANCE_QUEUE_FREE_PATHS\.has\(pathname\)\) await flushSharedStatePersistenceWithin\(ATTENDANCE_FLUSH_WAIT_MS\);\s*else if \(!SIGN_IN_PATHS\.has\(pathname\)/);
    for (const path of ['checkin', 'checkout', 'location-ping', 'location-stop', 'client-failure']) {
        assert.match(api, new RegExp(`ATTENDANCE_QUEUE_FREE_PATHS = new Set\\([^)]*"/api/attendance/${path}"`));
    }
    assert.match(api, /const ATTENDANCE_FLUSH_WAIT_MS = 3000;/);
});

test('the capped wait returns when the upload is slow, and at once when it is done', async () => {
    const code = slice(api, 'async function flushSharedStatePersistenceWithin', '\n}\n') + '\n}\n';
    const run = async (upload: Promise<void>, ms: number) => {
        const ctx: Record<string, unknown> = { setTimeout, clearTimeout, Promise, flushSharedStatePersistence: () => upload };
        vm.runInNewContext(code + 'this.f = flushSharedStatePersistenceWithin;', ctx);
        const started = Date.now();
        await (ctx.f as (n: number) => Promise<void>)(ms);
        return Date.now() - started;
    };
    assert.ok(await run(new Promise(() => {}), 50) < 1000, 'a stuck upload does not hold the request');
    assert.ok(await run(Promise.resolve(), 5000) < 1000, 'a finished upload does not wait for the timer');
});

test('other saves still wait for the upload queue as before', () => {
    assert.match(api, /else if \(!SIGN_IN_PATHS\.has\(pathname\) && !handlesSignIn\(req\.method, pathname\)\) await flushSharedStatePersistence\(\);/);
});

test('after a failed reply the phone asks whether the check-out landed before showing an error', () => {
    assert.match(mobile, /if \(stage === "server" && await attCheckoutLanded\(user, openId\)\) return;\s*reportAttFailure\("checkout", stage, err\);/);
    const fn = slice(mobile, 'async function attCheckoutLanded', '\nfunction showAttResult');
    assert.match(fn, /\[res\.myLast, \.\.\.\(res\.records \|\| \[\]\)\]\.find\(r => r && r\.id === openId && r\.checkOutTime/);
});
