import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const legacy = (name: string) => readFileSync(new URL(`../public/legacy/${name}`, import.meta.url), "utf8");
const pages = ["index.html", "mobile.html", "people-directory.html", "consol-plan.html", "master-rehearsal.html", "contact-import.html", "hr-import.html", "fleet-import.html", "people-viewer-admin.html", "truck.html", "cargo-transfer-print.html"];

test("every legacy page loads the loading indicator before its own scripts", () => {
    for (const page of pages) {
        const html = legacy(page);
        const at = html.indexOf("busy-indicator.js?v=20261204");
        assert.ok(at > 0, `${page} loads busy-indicator.js`);
        const firstOther = html.search(/<script src="(?!lucide)(?![^"]*busy-indicator)[^"]+"/);
        assert.ok(at < firstOther, `${page} loads it before its other scripts`);
    }
});

// A tiny DOM stand-in, enough to run the script and watch what it does.
function harness(fail = false) {
    const listeners: Record<string, ((event: unknown) => void)[]> = {};
    const makeEl = (tag: string) => {
        const classes = new Set<string>();
        const el: Record<string, unknown> = {
            tagName: tag, dataset: {}, isConnected: true, children: [] as unknown[], attrs: {} as Record<string, string>,
            classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) },
            setAttribute(name: string, value: string) { (el.attrs as Record<string, string>)[name] = value; },
            removeAttribute(name: string) { delete (el.attrs as Record<string, string>)[name]; },
            appendChild(child: Record<string, unknown>) { child.parent = el; (el.children as unknown[]).push(child); },
            querySelectorAll() { return (el.children as { className?: string; remove: () => void }[]).filter(c => c.className === "scd-busy-spin"); },
            remove() { const p = el.parent as { children: unknown[] } | undefined; if (p) p.children = p.children.filter(c => c !== el); },
            closest() { return tag === "BUTTON" ? el : null; },
        };
        return el;
    };
    const body = makeEl("BODY");
    const head = makeEl("HEAD");
    const document = {
        body, head,
        createElement: (tag: string) => { const el = makeEl(tag.toUpperCase()); el.parent = undefined; return el; },
        addEventListener: (type: string, fn: (event: unknown) => void) => { (listeners[type] ||= []).push(fn); },
    };
    const pending: (() => void)[] = [];
    const window: Record<string, unknown> = {
        fetch: () => new Promise((resolve, reject) => pending.push(() => fail ? reject(new Error("offline")) : resolve({ ok: true }))),
    };
    const context = vm.createContext({ window, document, setTimeout, clearTimeout, Promise, Date, Math, Number, String });
    vm.runInContext(legacy("busy-indicator.js"), context);
    const press = (el: unknown) => listeners.click.forEach(fn => fn({ type: "click", target: el, preventDefault() {}, stopImmediatePropagation() {} }));
    return { window, makeEl, press, pending, body };
}

test("a pressed button shows a spinner and the page shows a loading note until the reply arrives", async () => {
    const h = harness();
    const button = h.makeEl("BUTTON") as { classList: { contains: (c: string) => boolean }; children: unknown[]; attrs: Record<string, string> };
    h.press(button);
    const request = (h.window.fetch as () => Promise<unknown>)();
    assert.equal((h.window.ScdBusy as { active: number }).active, 1);
    assert.ok(button.classList.contains("scd-busy"));
    assert.equal(button.attrs["aria-busy"], "true");
    assert.equal(button.children.length, 1);
    await new Promise(r => setTimeout(r, 300));
    const root = (h.body.children as { classList: { contains: (c: string) => boolean } }[])[0];
    assert.ok(root && root.classList.contains("scd-busy-on"), "loading note is shown after the short delay");
    h.pending.shift()!();
    await request;
    assert.equal((h.window.ScdBusy as { active: number }).active, 0);
    assert.ok(!button.classList.contains("scd-busy"));
    assert.ok(!root.classList.contains("scd-busy-on"));
    assert.equal(button.children.length, 0);
});

test("a failed request also clears the loading state", async () => {
    const h = harness(true);
    const button = h.makeEl("BUTTON") as { classList: { contains: (c: string) => boolean } };
    h.press(button);
    const request = (h.window.fetch as () => Promise<unknown>)();
    assert.ok(button.classList.contains("scd-busy"));
    h.pending.shift()!();
    await assert.rejects(request, /offline/);
    assert.ok(!button.classList.contains("scd-busy"));
});

test("background requests the user did not start show nothing", async () => {
    const h = harness();
    await new Promise(r => setTimeout(r, 5));
    // Pretend the page opened long ago and nobody pressed anything.
    const realNow = Date.now;
    Date.now = () => realNow() + 60000;
    try {
        const request = (h.window.fetch as () => Promise<unknown>)();
        assert.equal((h.window.ScdBusy as { active: number }).active, 0);
        h.pending.shift()!();
        await request;
    } finally { Date.now = realNow; }
});
