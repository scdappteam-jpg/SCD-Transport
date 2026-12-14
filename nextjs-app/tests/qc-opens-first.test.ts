import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../public/legacy/${f}`, import.meta.url), "utf8");

test("QC and tagging accounts open on the Tag/QC screen, not Home", () => {
    const js = read("mobile.js");
    assert.match(js, /return driverCheckinFirst\(\) \|\| qualityFirst\(\);/);
    const fn = js.slice(js.indexOf("function qualityFirst"), js.indexOf("function driverCheckinFirst"));
    assert.match(fn, /\[ "QA_Inspector", "Tagging_Staff" \]/);
    assert.match(fn, /showMnav\("work"\)/);
    assert.match(fn, /showTab\("quality"\)/);
    assert.match(fn, /qualityFirst\.shown/, "only on first open, so staff can move to other screens");
});

test("the QC list says why a tagged House cannot be checked yet", () => {
    const q = read("mobile-quality.js");
    assert.match(q, /รอทีม WH เก็บเข้า Location/);
    assert.match(q, /House ที่คุณติดแท็กเองจะไม่ขึ้น/);
});
