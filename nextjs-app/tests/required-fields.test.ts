import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const legacy = path.join(process.cwd(), "public", "legacy");
const read = (name: string) => fs.readFileSync(path.join(legacy, name), "utf8");

test("every legacy page loads the required-field highlighter right after busy-indicator", () => {
    const pages = fs.readdirSync(legacy).filter(name => name.endsWith(".html"));
    assert.ok(pages.length >= 10);
    for (const page of pages) {
        const html = read(page);
        assert.match(html, /busy-indicator\.js[^"]*"><\/script><script src="(\/legacy\/)?required-fields\.js\?v=\d+"><\/script>/, page);
    }
});

test("fields the save handlers insist on are marked as required", () => {
    const index = read("index.html");
    const mobile = read("mobile.html");
    const app = read("app.js");
    const admin = read("people-viewer-admin.html");
    const marked = (src: string, id: string) => new RegExp(`id=\\\\?"${id}\\\\?"[^>]*\\b(data-required|required)\\b`).test(src);
    for (const id of ["driverJobSelect", "updatedFlightNo", "updatedFlightTime", "flightChangeReason", "moveLocationId", "rowModalHouse", "whZoneName", "whZonePrefix", "whOvEditLabel", "webLoginPassword", "trayNumber", "staffCode", "staffName"]) assert.ok(marked(index, id), `index ${id}`);
    for (const id of ["driverJobSelect", "updatedFlightNo", "flightChangeReason", "moveLocationId", "pickupCountMismatchReason", "mobileUserSelect", "mobileLoginPassword", "trayNumber"]) assert.ok(marked(mobile, id), `mobile ${id}`);
    for (const id of ["emergencyHouse", "emergencyCustomer", "newTaskName", "hrLocationName", "hrLocationLatitude", "hrLocationLongitude", "hrLocationRadius"]) assert.ok(marked(app, id), `app ${id}`);
    for (const id of ["additionalCode", "additionalName", "additionalPosition", "additionalDepartment", "additionalPassword"]) assert.ok(marked(admin, id), `admin ${id}`);
    assert.match(index, /id="moveLocationId"[^>]*data-required-alt="scanLocation"/);
});

function loadHighlighter(elements: Record<string, any>) {
    const window: any = { CSS: { escape: (v: string) => v } };
    const document: any = {
        readyState: "complete", hidden: true,
        getElementById: (id: string) => elements[id] || null,
        querySelectorAll: () => [], querySelector: () => null,
        createElement: () => ({ setAttribute() {}, style: {} }),
        head: { appendChild() {} }, documentElement: {}, addEventListener() {},
    };
    window.document = document;
    vm.runInNewContext(read("required-fields.js"), { window, document, setInterval: () => 0, setTimeout, MutationObserver: undefined });
    return window.ScdRequiredFields;
}

const field = (props: Record<string, any> = {}) => ({ type: "text", value: "", disabled: false, readOnly: false, hidden: false, minLength: -1, validity: {}, getAttribute: (name: string) => props.attrs?.[name] ?? null, ...props });

test("a required field is missing only while it is empty or too short", () => {
    const api = loadHighlighter({});
    assert.equal(api.isMissing(field()), true);
    assert.equal(api.isMissing(field({ value: "   " })), true);
    assert.equal(api.isMissing(field({ value: "B-02" })), false);
    assert.equal(api.isMissing(field({ value: "ab", minLength: 3 })), true);
    assert.equal(api.isMissing(field({ value: "abc", minLength: 3 })), false);
    assert.equal(api.isMissing(field({ value: "12", validity: { patternMismatch: true } })), true);
    assert.equal(api.isMissing(field({ disabled: true })), false);
    assert.equal(api.isMissing(field({ readOnly: true })), false);
    assert.equal(api.isMissing(field({ type: "hidden" })), false);
    assert.equal(api.isMissing(field({ type: "checkbox", checked: false })), true);
    assert.equal(api.isMissing(field({ type: "file", files: [] })), true);
    assert.equal(api.isMissing(field({ type: "file", files: [{}] })), false);
});

test("an alternative field satisfies the requirement", () => {
    const scan = field({ value: "A-01" });
    const api = loadHighlighter({ scanLocation: scan });
    const move = field({ attrs: { "data-required-alt": "scanLocation" } });
    assert.equal(api.isMissing(move), false);
    scan.value = "";
    assert.equal(api.isMissing(move), true);
});
