import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const slice = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

test('the sync warning waits until Supabase has been failing for 3 minutes', () => {
    const ctx: any = {};
    vm.runInNewContext(slice(app, 'const DB_SYNC_WARN_AFTER_MS', 'async function dbSyncBanner') + ';this.warn = dbSyncShouldWarn;', ctx);
    assert.equal(ctx.warn({ ok: true }), false);
    assert.equal(ctx.warn({ ok: false, failingForMs: 62_000 }), false, 'one retry fixes a blip: no banner');
    assert.equal(ctx.warn({ ok: false, failingForMs: 180_000 }), true);
    assert.equal(ctx.warn({ ok: false }), true, 'an older server without failingForMs still warns');
});

test('the server remembers when a run of sync failures began and clears it on success', () => {
    const ctx: any = { supabaseHealth: { ok: true, failingSince: null }, clock: 0 };
    ctx.nowIso = () => new Date(ctx.clock).toISOString();
    ctx.describeSupabaseError = () => 'hint';
    vm.runInNewContext(slice(api, 'function markSupabaseOk()', 'function queueRetry()'), ctx);
    ctx.clock = 1000; ctx.markSupabaseFailed(new Error('fetch failed'));
    ctx.clock = 61000; ctx.markSupabaseFailed(new Error('timeout'));
    assert.equal(ctx.supabaseHealth.failingSince, new Date(1000).toISOString(), 'keeps the first failure time');
    ctx.markSupabaseOk();
    assert.equal(ctx.supabaseHealth.failingSince, null);
    assert.match(slice(api, 'pathname === "/api/admin/db-health"', 'mirror: mirrorHealth()'), /failingForMs:/);
});
