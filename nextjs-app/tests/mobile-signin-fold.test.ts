import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../public/legacy/${f}`, import.meta.url), "utf8");

test("field sign-in is its own screen, opened from the field-work card", () => {
    const html = read("mobile.html"), js = read("mobile.js");
    assert.match(html, /<div id="mobileFieldLogin" class="mobile-field-login" hidden>/);
    assert.match(html, /href="#mobileFieldLogin" class="employee-hub-card operations" id="mobileFieldLoginToggle"/);
    assert.match(html, /สำหรับแอดมิน \/ ทีม WH/);
    assert.match(html, /id="mobileFieldLoginBack"[^>]*><i data-lucide="arrow-left" aria-hidden="true"><\/i>กลับศูนย์รวมพนักงาน</);
    const show = js.slice(js.indexOf("function showMobileFieldLoginScreen"), js.indexOf("function openMobileFieldLogin"));
    assert.match(show, /form\.toggleAttribute\("hidden", !open\)/);
    assert.match(show, /hub\.toggleAttribute\("hidden", open\)/, "the portal cards are hidden on the sign-in screen");
    assert.match(show, /#mobileUserSelect"\)\?\.focus\(\)/);
    assert.match(js, /addEventListener\("hashchange", \(\) => showMobileFieldLoginScreen\(location\.hash === "#mobileFieldLogin", true\)\)/);
    assert.match(js, /if \(fieldLoginFromPortal\) history\.back\(\);/);
    assert.match(js, /if \(demo && typeof openMobileFieldLogin === "function"\) openMobileFieldLogin\(false\);/);
});

test("portal cards carry icons and say who each one is for", () => {
    const html = read("mobile.html");
    assert.match(html, /<h1 id="employeeMobileHubTitle">วันนี้ต้องการทำอะไร\?<\/h1>/);
    assert.match(html, /data-lucide="fingerprint"/);
    assert.match(html, /data-lucide="truck"/);
    assert.match(html, /พนักงานทุกคน · PIN 6 หลัก/);
    assert.match(html, /สำหรับแอดมิน \/ ทีม WH ที่ได้รับสิทธิ์/);
    assert.match(html, /<label for="mobileLoginPassword" class="field-label">/);
});

test("an account without field-work access gets only check-in after sign-in", () => {
    const js = read("mobile.js");
    assert.match(js, /if \(state\.hrOnly && !document\.body\.classList\.contains\("attendance-entry"\)\) \{\n\s+openRequestedMobileView\(\);/);
    assert.match(js, /บัญชีนี้ยังไม่ได้เปิดสิทธิ์งานภาคสนาม/);
    assert.match(read("mobile.css"), /\.att-my-tasks-block:has\(> #attMyTasks:empty\)\{display:none\}/);
});
