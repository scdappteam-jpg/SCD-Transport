import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");

test("bottom bar says what each button does", () => {
    const nav = html.slice(html.indexOf('<nav class="fo-bottomnav"'), html.indexOf("</nav>", html.indexOf('<nav class="fo-bottomnav"')));
    assert.match(nav, /data-mnav="work"[^>]*aria-label="งานของฉัน"[^>]*><i data-lucide="clipboard-list"><\/i><small>งานของฉัน<\/small>/);
    assert.match(nav, /data-mnav="docs"[^>]*><i data-lucide="camera"><\/i><small>แนบรูป<\/small>/);
    assert.doesNotMatch(nav, /สแกนงาน|<small>เอกสาร<\/small>/);
});

test("no catch-all scan card: scanning happens inside each work screen", () => {
    assert.doesNotMatch(html, /id="smartScanCard"/);
    for (const id of ["cameraScanBtn", "outboundCameraScanBtn", "mqCameraBtn", "mvHouseCam"]) assert.match(html, new RegExp(`id="${id}"`));
});

test("the upload screen explains when to use it", () => {
    assert.match(html, /<h1>แนบรูปหรือเอกสารเข้างาน<\/h1>/);
    assert.match(html, /class="fo-doc-hint"/);
});
