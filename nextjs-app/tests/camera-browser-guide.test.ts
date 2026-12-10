import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const guide = createRequire(import.meta.url)('../public/legacy/browser-guide.js');

const LINE = 'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Line/14.1.0';
const FB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]';
const CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

test('camera guide spots in-app browsers, not real ones', () => {
  assert.equal(guide.inAppKind(LINE), 'line');
  assert.equal(guide.inAppKind(FB), 'facebook');
  assert.equal(guide.inAppKind(CHROME), '');
  assert.equal(guide.inAppKind(SAFARI), '');
});

test('camera guide leaves LINE with openExternalBrowser and opens Chrome on Android', () => {
  assert.equal(guide.lineExternalUrl('https://scd-transport.co.th/legacy/mobile.html?a=1'), 'https://scd-transport.co.th/legacy/mobile.html?a=1&openExternalBrowser=1');
  assert.equal(guide.chromeIntentUrl('https://scd-transport.co.th/legacy/mobile.html?openExternalBrowser=1'), 'intent://scd-transport.co.th/legacy/mobile.html#Intent;scheme=https;package=com.android.chrome;end');
});

test('camera failures open the help popup; attendance errors stay on screen', () => {
  const cam = readFileSync(new URL('../public/legacy/live-photo.js', import.meta.url), 'utf8');
  assert.equal((cam.match(/window\.CameraHelp\?\.cameraFailed\(/g) || []).length, 2);
  const html = readFileSync(new URL('../public/legacy/mobile.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('openExternalBrowser') > 0 && html.indexOf('openExternalBrowser') < html.indexOf('</head>'), 'leaves LINE from <head>, before the page builds');
  assert.ok(html.indexOf('browser-guide.js') > 0 && html.indexOf('browser-guide.js') < html.indexOf('live-photo.js'), 'help loads before the camera');
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /if \(!isError\) showAttResult\.timer = setTimeout/);
});

test('the wall QR and its sign-in page also leave LINE', () => {
  const qr = readFileSync(new URL('../src/app/attendance-qr/page.tsx', import.meta.url), 'utf8');
  assert.match(qr, /"https:\/\/scd-transport\.co\.th\/attendance-auth\?openExternalBrowser=1"/);
  const auth = readFileSync(new URL('../src/app/attendance-auth/page.tsx', import.meta.url), 'utf8');
  assert.match(auth, /<Script id="camera-browser-guide" src="\/legacy\/browser-guide\.js\?v=20261210"/);
});

test('location refused opens the location help sheet, only after a button press', () => {
  assert.equal(typeof guide.locationFailed, 'function');
  const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
  assert.match(mobile, /if \(askedByPerson && problem\.kind === "permission"\) window\.CameraHelp\?\.locationFailed\?\.\(\)/);
  assert.match(mobile, /if \(problem\.kind === "permission"\) window\.CameraHelp\?\.locationFailed\?\.\(\);\n\s+reject\(/);
  assert.match(mobile, /setupAttendanceGps\(true\);/);
  const src = readFileSync(new URL('../public/legacy/browser-guide.js', import.meta.url), 'utf8');
  assert.match(src, /title: 'ต้องกดอนุญาตให้ใช้ตำแหน่ง'/);
});
