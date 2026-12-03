import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../public/legacy/mobile-quality.js", import.meta.url), "utf8");

test("saving the inbound inspection keeps the boxes the user just ticked", () => {
    const save = source.slice(source.indexOf("async function saveInspection"), source.indexOf("function bind()"));
    assert.match(save, /loadInspection\(house, \{ keepTicks: true \}\)/);
    const load = source.slice(source.indexOf("async function loadInspection"), source.indexOf("async function saveInspection"));
    assert.match(load, /if \(!keepTicks\) document\.querySelectorAll\("\.m-inspect-check"\)/);
});

test("mobile page loads the fixed script, not a cached copy", () => {
    const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");
    assert.match(html, /mobile-quality\.js\?[^"]*insp=20261203/);
});
