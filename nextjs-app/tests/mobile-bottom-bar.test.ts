import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");

test("bottom bar says what each button does", () => {
    const nav = html.slice(html.indexOf('<nav class="fo-bottomnav"'), html.indexOf("</nav>", html.indexOf('<nav class="fo-bottomnav"')));
    assert.match(nav, /data-mnav="work"[^>]*aria-label="งานของฉัน"[^>]*><i data-lucide="clipboard-list"><\/i><small>งานของฉัน<\/small>/);
    assert.doesNotMatch(nav, /data-mnav="docs"/, "the attach-photo button is gone from the bar");
    assert.match(nav, /data-mnav="map" aria-label="ตำแหน่ง" hidden>/, "the Location button starts hidden and is shown by role");
    assert.doesNotMatch(nav, /สแกนงาน|<small>เอกสาร<\/small>|<small>แนบรูป<\/small>/);
});

test("no catch-all scan card: scanning happens inside each work screen", () => {
    assert.doesNotMatch(html, /id="smartScanCard"/);
    for (const id of ["cameraScanBtn", "outboundCameraScanBtn", "mqCameraBtn", "mvHouseCam"]) assert.match(html, new RegExp(`id="${id}"`));
});

test("the upload screen explains when to use it", () => {
    assert.match(html, /<h1>แนบรูปหรือเอกสารเข้างาน<\/h1>/);
    assert.match(html, /class="fo-doc-hint"/);
});

test("the Location tab shows goods to WH, staff to HR, and both to Admin", () => {
    const js = readFileSync(new URL("../public/legacy/mobile.js", import.meta.url), "utf8");
    const code = js.slice(js.indexOf("const MAP_WH_ROLES"), js.indexOf("function applyMapNavVisibility"));
    const mapViewsFor = new Function(code + "\nreturn mapViewsFor;")() as (role: string) => string[];
    assert.deepEqual(mapViewsFor("WH_Staff"), [ "wh" ]);
    assert.deepEqual(mapViewsFor("WH3_TeamLeader"), [ "wh" ]);
    assert.deepEqual(mapViewsFor("HR_Manager"), [ "staff" ]);
    assert.deepEqual(mapViewsFor("Admin"), [ "wh", "staff" ]);
    assert.deepEqual(mapViewsFor("Executive"), [ "wh", "staff" ]);
    // QC and tagging staff look up where goods sit (goods view only).
    assert.deepEqual(mapViewsFor("QA_Inspector"), [ "wh" ]);
    assert.deepEqual(mapViewsFor("Tagging_Staff"), [ "wh" ]);
    for (const role of [ "Driver", "CS", "Terminal", "Billing", "Team_Transport" ]) assert.deepEqual(mapViewsFor(role), [], role);
    assert.match(js, /function applyRoleVisibility\(\) \{\n    applyMapNavVisibility\(\);/);
    assert.match(js, /api\("\/api\/warehouse\/free-slots", null, "GET"\)/);
    assert.match(html, /id="foStaffPick"/);
    assert.match(html, /data-map-view="wh"[^>]*>.*ของในคลัง/);
});

test('server lets QC and tagging staff read goods locations', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    const route = api.slice(api.indexOf('pathname === "/api/warehouse/free-slots"'), api.indexOf('pathname === "/api/warehouse/reservations"'));
    for (const role of ['QA_Inspector', 'Tagging_Staff', 'WH_Staff', 'WH3_TeamLeader']) assert.match(route, new RegExp(`"${role}"`), role);
    assert.doesNotMatch(route, /"Driver"/);
});
