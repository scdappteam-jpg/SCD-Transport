import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const legacy = (name: string) => readFileSync(new URL('../public/legacy/' + name, import.meta.url), 'utf8');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function harness(popup: boolean, asking: () => boolean = () => false) {
    const listeners: Record<string, ((event: unknown) => void)[]> = {};
    const made: Record<string, unknown>[] = [];
    const makeEl = (tag: string) => {
        const classes = new Set<string>();
        const el: Record<string, unknown> = {
            tagName: tag, dataset: {}, isConnected: true, children: [] as unknown[], hidden: false, className: '',
            classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c), toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
            setAttribute() {}, removeAttribute() {}, addEventListener() {},
            appendChild(child: unknown) { (el.children as unknown[]).push(child); },
            querySelector() { return null; }, querySelectorAll() { return []; }, remove() {}, closest() { return tag === 'BUTTON' ? el : null; }
        };
        made.push(el);
        return el;
    };
    const document = {
        body: makeEl('BODY'), head: makeEl('HEAD'),
        documentElement: { getAttribute: (n: string) => (popup && n === 'data-busy-popup' ? '1' : null) },
        getElementById: () => null,
        querySelector: () => (asking() ? {} : null),
        createElement: (tag: string) => makeEl(tag.toUpperCase()),
        addEventListener: (type: string, fn: (event: unknown) => void) => { (listeners[type] ||= []).push(fn); }
    };
    const pending: (() => void)[] = [];
    const window: Record<string, unknown> = { fetch: () => new Promise(resolve => pending.push(() => resolve({ ok: true }))) };
    vm.runInContext(legacy('busy-indicator.js'), vm.createContext({ window, document, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Math, Number, String, Boolean }));
    const root = () => made.find(e => e.className === 'scd-busy-root') as { classList: { contains: (c: string) => boolean } } | undefined;
    const press = () => listeners.click.forEach(fn => fn({ type: 'click', target: makeEl('BUTTON'), preventDefault() {}, stopImmediatePropagation() {} }));
    return { window, pending, root, press };
}

test('phone: a slow wait the user started shows the pop-up, and it closes when the reply arrives', async () => {
    const h = harness(true);
    h.press();
    const request = (h.window.fetch as (u: string, i: unknown) => Promise<unknown>)('/api/x', { method: 'POST' });
    await sleep(300);
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'), 'fast replies never flash the pop-up');
    await sleep(450);
    assert.ok(h.root()?.classList.contains('scd-busy-pop-on'));
    h.pending.shift()!();
    await request;
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'));
});

test('web page keeps the small note only (no pop-up)', async () => {
    const h = harness(false);
    h.press();
    const request = (h.window.fetch as () => Promise<unknown>)();
    await sleep(750);
    assert.ok(h.root()?.classList.contains('scd-busy-on'));
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'));
    h.pending.shift()!();
    await request;
});

test('phone page turns the pop-up on; texts and hide offer are there', () => {
    assert.match(legacy('mobile.html'), /<html lang="th" data-busy-popup="1">/);
    const src = legacy('busy-indicator.js');
    assert.match(src, /กำลังบันทึก…/);
    assert.match(src, /อินเทอร์เน็ตอาจช้า/);
    assert.match(src, /ซ่อนหน้าต่างนี้ \(ระบบยังทำงานต่อ\)/);
    assert.match(src, /var HIDE_OFFER_MS = 20000;/);
});

test('phone: a whole action (photos shrunk first, upload starts late) shows the pop-up throughout', async () => {
    const h = harness(true);
    const busy = h.window.ScdBusy as { run: (task: () => Promise<unknown>) => Promise<unknown> };
    let request: Promise<unknown> | null = null;
    const action = busy.run(async () => {
        await sleep(1700); // longer than the 1.5 s "soon after a press" window
        request = (h.window.fetch as (u: string, i: unknown) => Promise<unknown>)('/api/x', { method: 'POST' });
        await request;
    });
    await sleep(500);
    assert.ok(h.root()?.classList.contains('scd-busy-pop-on'), 'shows while the photos are being prepared');
    await sleep(1400);
    assert.ok(request, 'the upload has started');
    assert.equal(h.pending.length, 1, 'the late upload is counted as part of the action');
    assert.ok(h.root()?.classList.contains('scd-busy-pop-on'));
    h.pending.shift()!();
    await action;
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'), 'closes when the action ends');
});

test('phone actions (runAction, wizard attach) run as one tracked wait', () => {
    assert.match(legacy('mobile.js'), /const work = async \(\) => \{ await task\(\); await refresh\(\); \};\s*await \(window\.ScdBusy\?\.run \? window\.ScdBusy\.run\(work\) : work\(\)\);/);
    assert.match(legacy('wh-receive-wizard.js'), /\(window\.ScdBusy && window\.ScdBusy\.run \? window\.ScdBusy\.run\(work\) : work\(\)\)/);
    assert.match(legacy('busy-indicator.js'), /now - loadedAt > PAGE_LOAD_MS && tracked <= 0\) return function \(\) \{\};/);
});

test('phone: the pop-up steps aside while the action asks the person to confirm, then comes back', async () => {
    let asking = false;
    const h = harness(true, () => asking);
    h.press();
    const request = (h.window.fetch as (u: string, i: unknown) => Promise<unknown>)('/api/x', { method: 'POST' });
    await sleep(750);
    assert.ok(h.root()?.classList.contains('scd-busy-pop-on'));
    asking = true; // the "ยืนยัน?" sheet opens
    await sleep(350);
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'), 'the confirm sheet is not covered');
    assert.ok(h.root()?.classList.contains('scd-busy-asking'), 'the small note is hidden too');
    asking = false; // answered, the action goes on
    await sleep(350);
    assert.ok(h.root()?.classList.contains('scd-busy-pop-on'));
    h.pending.shift()!();
    await request;
    assert.ok(!h.root()?.classList.contains('scd-busy-pop-on'));
});
