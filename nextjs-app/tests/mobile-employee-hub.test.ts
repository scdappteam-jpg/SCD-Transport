import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("mobile entry page is a single employee portal for attendance and field operations", () => {
  const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");
  const auth = readFileSync(new URL("../src/app/attendance-auth/page.tsx", import.meta.url), "utf8");
  assert.match(html, /ศูนย์รวมพนักงาน \/ Employee Portal/);
  assert.match(html, /href="\/attendance-auth"/);
  assert.match(html, /ลงเวลาและเปิด GPS/);
  assert.match(html, /href="#mobileFieldLogin"/);
  assert.match(html, /Pickup · WH3 · Terminal · Billing/);
  assert.match(html, /<input id="mobileUserSelect" type="text"/);
  assert.doesNotMatch(html, /<select id="mobileUserSelect"/);
  assert.match(html, /mobile\.js\?v=20261121-unified-credential/);
  assert.match(html, /\[hidden\]\{display:none!important\}/);
  assert.match(html, /mobile-auth-pending/);
  assert.match(auth, /กลับศูนย์รวมพนักงาน/);
});

test("first sign-in forces one six-digit credential for operations, directory and attendance", () => {
  const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");
  const mobile = readFileSync(new URL("../public/legacy/mobile.js", import.meta.url), "utf8");
  const auth = readFileSync(new URL("../src/app/attendance-auth/page.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../src/server/legacy-api.cjs", import.meta.url), "utf8");
  assert.match(html, /id="mobileFirstCredential"/);
  assert.match(html, /รหัสนี้ใช้ชุดเดียวกันทั้งระบบงาน ทะเบียนบุคลากร และการลงเวลา/);
  assert.match(mobile, /data\.user\?\.mustChangePassword \|\| data\.user\?\.mustChangePin/);
  assert.match(mobile, /requestMobileCredentialChange/);
  assert.match(auth, /setPending\(data\)/);
  assert.match(auth, /ตั้ง PIN ครั้งแรก/);
  assert.match(api, /target\.passwordHash = encoded/);
  assert.match(api, /target\.pinHash = encoded/);
  assert.match(api, /target\.mustChangePassword = false/);
  assert.match(api, /target\.mustChangePin = false/);
  assert.match(api, /user\.passwordChangedAt && user\.passwordHash/);
});

test("verified attendance login opens the dedicated check-in view and checks GPS with GET", () => {
  const html = readFileSync(new URL("../public/legacy/mobile.html", import.meta.url), "utf8");
  const mobile = readFileSync(new URL("../public/legacy/mobile.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/legacy/mobile.css", import.meta.url), "utf8");
  assert.match(html, /mobile\.css\?v=20261121-unified-credential/);
  assert.match(mobile, /function attendanceEntryRequested\(\)/);
  assert.match(mobile, /showMnav\("work"\)/);
  assert.match(mobile, /showTab\("attendance"\)/);
  assert.match(mobile, /location-status[\s\S]*undefined, "GET"/);
  assert.match(css, /body\.attendance-entry \.fo-bottomnav/);
  assert.doesNotMatch(html, /attZoneSelect|attJobTypeSelect|attStartCameraBtn/);
});

test("device login waits for the shared session before returning success", () => {
  const api = readFileSync(new URL("../src/server/legacy-api.cjs", import.meta.url), "utf8");
  assert.match(api, /return authSessionPersistPromise/);
  assert.match(api, /Promise\.all\(\[result\.created\?flushMutationPersistence\(\):null,scheduleAuthSessionPersist\(db\.authSessions\)\]\)/);
  assert.match(api, /DEVICE_SESSION_SAVE_FAILED/);
});

test("personnel viewers can use attendance with their existing PIN without seeing operations", () => {
  const mobile = readFileSync(new URL("../public/legacy/mobile.js", import.meta.url), "utf8");
  const api = readFileSync(new URL("../src/server/legacy-api.cjs", import.meta.url), "utf8");
  assert.match(mobile, /role === "People_Viewer"\) return \[ "attendance" \]/);
  assert.match(api, /role === "People_Viewer"\) return \{ jobs: \[\], receiptMasters: \[\], locations: \[\], alerts: \[\]/);
  assert.match(api, /mustChangePassword === true[\s\S]*!peopleViewerAttendancePaths\.has\(pathname\)/);
  assert.match(mobile, /smartLogisticsMobileUserProfile/);
  assert.match(mobile, /isMobileAuthenticated\(\) && localStorage\.getItem\(MOBILE_SESSION_TOKEN_KEY\)/);
  assert.match(api, /currentPinValid=.*PIN\+DeviceBinding.*pinMatches/);
  assert.match(api, /people-viewers-pin-123456-v1/);
  assert.doesNotMatch(api, /testPinVersion.*VIEW00[123]/);
});

test("production mobile login resolves typed employee codes and does not persist demo shortcuts", () => {
  const js = readFileSync(new URL("../public/legacy/mobile.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/legacy/mobile.css", import.meta.url), "utf8");
  assert.match(js, /const loginKey = login\.toUpperCase\(\)/);
  assert.match(js, /String\(user\.code \|\| ""\)\.toUpperCase\(\) === loginKey/);
  assert.match(js, /var demo = params\.get\("demo"\) === "1"/);
  assert.doesNotMatch(js, /localStorage\.getItem\("scdDemoLogin"\) === "1"/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /\.login-card\[hidden\]\{display:none!important\}/);
  assert.match(css, /body\.mobile-locked main>:not\(\.login-card\)\{display:none!important\}/);
  assert.match(css, /@media\(max-width:520px\)\{\.employee-mobile-hub-grid\{grid-template-columns:1fr\}/);
});
