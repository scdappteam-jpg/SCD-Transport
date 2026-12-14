import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../public/legacy/${f}`, import.meta.url), "utf8");

test("the field sign-in form is folded until the field-work card is tapped", () => {
    const html = read("mobile.html"), js = read("mobile.js");
    assert.match(html, /<div id="mobileFieldLogin" class="mobile-field-login" hidden>/);
    assert.match(html, /id="mobileFieldLoginToggle" role="button" aria-expanded="false" aria-controls="mobileFieldLogin"/);
    assert.match(html, /แอดมิน \/ ทีม WH แตะเพื่อกรอกรหัส/);
    const open = js.slice(js.indexOf("function openMobileFieldLogin"), js.indexOf("function setupMobileFieldLoginToggle"));
    assert.match(open, /form\.removeAttribute\("hidden"\)/);
    assert.match(open, /aria-expanded", "true"/);
    assert.match(open, /#mobileUserSelect"\)\?\.focus\(\)/);
    assert.match(js, /location\.hash === "#mobileFieldLogin"\) openMobileFieldLogin\(false\)/);
    assert.match(js, /if \(demo && typeof openMobileFieldLogin === "function"\) openMobileFieldLogin\(false\);/);
});
