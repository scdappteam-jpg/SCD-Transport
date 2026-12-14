import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../public/legacy/${f}`, import.meta.url), "utf8");

test("field sign-in is its own screen, opened from the field-work card", () => {
    const html = read("mobile.html"), js = read("mobile.js");
    assert.match(html, /<div id="mobileFieldLogin" class="mobile-field-login" hidden>/);
    assert.match(html, /href="#mobileFieldLogin" class="employee-hub-card operations" id="mobileFieldLoginToggle"/);
    assert.match(html, /สำหรับแอดมิน \/ ทีม WH/);
    assert.match(html, /id="mobileFieldLoginBack"[^>]*>← กลับศูนย์รวมพนักงาน</);
    const show = js.slice(js.indexOf("function showMobileFieldLoginScreen"), js.indexOf("function openMobileFieldLogin"));
    assert.match(show, /form\.toggleAttribute\("hidden", !open\)/);
    assert.match(show, /hub\.toggleAttribute\("hidden", open\)/, "the portal cards are hidden on the sign-in screen");
    assert.match(show, /#mobileUserSelect"\)\?\.focus\(\)/);
    assert.match(js, /addEventListener\("hashchange", \(\) => showMobileFieldLoginScreen\(location\.hash === "#mobileFieldLogin", true\)\)/);
    assert.match(js, /if \(fieldLoginFromPortal\) history\.back\(\);/);
    assert.match(js, /if \(demo && typeof openMobileFieldLogin === "function"\) openMobileFieldLogin\(false\);/);
});
