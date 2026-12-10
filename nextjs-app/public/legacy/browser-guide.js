'use strict';
// Camera help for the phone page.
// LINE, Facebook and other in-app browsers do not let a web page use the camera, and the
// attendance selfie needs it. Most staff open the link from LINE, so:
// - In LINE, reopen this page in the phone's own browser automatically (LINE's openExternalBrowser=1).
// - In other in-app browsers, or if LINE did not move, show a big popup in plain Thai with one button.
// - When the camera is refused or busy in a real browser, show how to allow it, step by step.
(function (root) {
  var ua = (root.navigator && root.navigator.userAgent) || '';
  var isIOS = /iPhone|iPad|iPod/i.test(ua);
  // Anything that is not an iPhone gets the Chrome wording, so the popup never mixes the two.
  var isAndroid = !isIOS;

  function inAppKind(u) {
    u = u || ua;
    if (/\bLine\//i.test(u)) return 'line';
    if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(u)) return 'facebook';
    if (/Instagram/i.test(u)) return 'instagram';
    if (/TikTok|musical_ly|BytedanceWebview/i.test(u)) return 'tiktok';
    if (/Android/i.test(u) && /; wv\)/.test(u)) return 'webview';
    return '';
  }
  var APP_NAME = { line: 'LINE', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', webview: 'แอปนี้' };

  // Same page with LINE's flag that opens it in the phone's default browser.
  function lineExternalUrl(href) {
    var url = new URL(href);
    url.searchParams.set('openExternalBrowser', '1');
    return url.toString();
  }
  // Android: open this page straight in Chrome.
  function chromeIntentUrl(href) {
    var url = new URL(href);
    url.searchParams.delete('openExternalBrowser');
    return 'intent://' + url.host + url.pathname + url.search + url.hash + '#Intent;scheme=' + url.protocol.replace(':', '') + ';package=com.android.chrome;end';
  }

  var BROWSER = isIOS ? 'Safari' : 'Chrome';
  function steps(list) {
    return '<ol class="bg-steps">' + list.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
  }
  var CONTENT = {
    inapp: function (app) {
      return {
        title: 'กรุณาเปิดใน ' + BROWSER,
        why: 'ใน ' + (APP_NAME[app] || 'แอปนี้') + ' เปิดกล้องไม่ได้<br>ระบบต้องถ่ายรูปหน้าตอนเช็คอิน–เช็คเอาต์ เพื่อยืนยันว่าเป็นตัวคุณเอง',
        body: isAndroid
          ? '<p class="bg-p">กดปุ่มสีน้ำเงินด้านล่าง ระบบจะเปิดใน Chrome ให้เอง</p>'
          : steps([ 'กดปุ่ม <b>⋯</b> หรือ <b>⤴</b> ที่มุมจอ', 'เลือก <b>เปิดใน Safari</b> หรือ <b>เปิดในเบราว์เซอร์</b>' ]) +
            '<p class="bg-p">หรือกด <b>คัดลอกลิงก์</b> แล้วเปิด Safari วางลิงก์ที่ช่องด้านบน</p>',
        note: 'เปิดครั้งแรกใน ' + BROWSER + ' ต้องใส่รหัสพนักงานและ PIN อีก 1 ครั้ง ครั้งต่อไปไม่ต้อง',
        primary: isAndroid ? { label: 'เปิดใน Chrome', href: chromeIntentUrl(root.location.href) } : { label: 'คัดลอกลิงก์', copy: true }
      };
    },
    denied: function () {
      return {
        title: 'ต้องกดอนุญาตให้ใช้กล้อง',
        why: 'โทรศัพท์ยังไม่ให้เว็บนี้ใช้กล้อง<br>ระบบต้องถ่ายรูปหน้าตอนเช็คอิน–เช็คเอาต์ เพื่อยืนยันว่าเป็นตัวคุณเอง',
        body: isIOS
          ? steps([ 'แตะ <b>aA</b> ที่ช่องที่อยู่เว็บด้านบน', 'แตะ <b>การตั้งค่าเว็บไซต์</b>', 'ที่ <b>กล้อง</b> เลือก <b>อนุญาต</b>', 'กดปุ่ม <b>ลองใหม่</b> ด้านล่าง' ])
          : steps([ 'แตะรูป <b>🔒</b> หรือ <b>ⓘ</b> หน้าที่อยู่เว็บด้านบน', 'แตะ <b>สิทธิ์</b>', 'เปิด <b>กล้อง</b> ให้เป็น <b>อนุญาต</b>', 'กดปุ่ม <b>ลองใหม่</b> ด้านล่าง' ]),
        note: 'ถ้าเครื่องถามว่า "อนุญาตให้ใช้กล้องไหม" ให้กด <b>อนุญาต</b> ทุกครั้ง',
        primary: { label: 'ลองใหม่', reload: true }
      };
    },
    location: function () {
      return {
        icon: '📍',
        title: 'ต้องกดอนุญาตให้ใช้ตำแหน่ง',
        why: 'โทรศัพท์ยังไม่ให้เว็บนี้รู้ตำแหน่ง<br>ระบบต้องเช็คว่าอยู่ที่คลังตอนเช็คอิน–เช็คเอาต์',
        body: isIOS
          ? steps([ 'แตะ <b>aA</b> ที่ช่องที่อยู่เว็บด้านบน', 'แตะ <b>การตั้งค่าเว็บไซต์</b>', 'ที่ <b>ตำแหน่ง</b> เลือก <b>อนุญาต</b>' ]) +
            '<p class="bg-p">ถ้ายังไม่ได้: เปิด <b>การตั้งค่า</b> › <b>ความเป็นส่วนตัวและความปลอดภัย</b> › <b>บริการหาตำแหน่งที่ตั้ง</b> ให้เปิดไว้ แล้วแตะ <b>เว็บไซต์ Safari</b> › เลือก <b>ขณะใช้แอป</b></p>'
          : steps([ 'แตะรูป <b>🔒</b> หรือ <b>ⓘ</b> หน้าที่อยู่เว็บด้านบน', 'แตะ <b>สิทธิ์</b>', 'เปิด <b>ตำแหน่ง</b> ให้เป็น <b>อนุญาต</b>' ]) +
            '<p class="bg-p">และปัดแถบด้านบนของจอลง เปิด <b>ตำแหน่ง</b> ของเครื่องไว้ด้วย</p>',
        note: 'ถ้าเครื่องถามว่า "อนุญาตให้ใช้ตำแหน่งไหม" ให้กด <b>อนุญาต</b> ทุกครั้ง',
        primary: { label: 'ลองใหม่', reload: true }
      };
    },
    busy: function () {
      return {
        title: 'กล้องถูกแอปอื่นใช้อยู่',
        why: 'มีแอปอื่นเปิดกล้องค้างไว้ เช่น วิดีโอคอล หรือแอปกล้อง',
        body: steps([ 'ปิดแอปอื่นที่ใช้กล้อง', 'กลับมาที่หน้านี้ แล้วกดปุ่ม <b>ลองใหม่</b>' ]),
        note: 'ถ้ายังไม่ได้ ให้ปิดเบราว์เซอร์แล้วเปิดใหม่',
        primary: { label: 'ลองใหม่', reload: true }
      };
    }
  };

  var css = '#bgHelp{position:fixed;inset:0;z-index:100001;background:rgba(15,23,42,.72);display:flex;align-items:flex-end;justify-content:center;font-family:Kanit,"Noto Sans Thai",Tahoma,sans-serif}' +
    '#bgHelp .bg-card{width:100%;max-width:480px;max-height:92vh;overflow:auto;background:#fff;border-radius:20px 20px 0 0;padding:22px 20px 28px;color:#0f172a;line-height:1.6}' +
    '#bgHelp .bg-icon{width:64px;height:64px;margin:0 auto 8px;border-radius:50%;background:#fef3c7;font-size:34px;line-height:64px;text-align:center}' +
    '#bgHelp h2{margin:0 0 6px;text-align:center;font-size:24px;color:#0f172a}' +
    '#bgHelp .bg-why{margin:0 0 14px;text-align:center;font-size:17px;color:#334155}' +
    '#bgHelp .bg-steps{margin:0 0 12px;padding:14px 14px 14px 36px;border-radius:14px;background:#f1f5f9;font-size:18px}' +
    '#bgHelp .bg-steps li{margin:4px 0}#bgHelp .bg-p{margin:0 0 12px;font-size:17px}' +
    '#bgHelp .bg-note{margin:0 0 14px;padding:10px 12px;border-radius:12px;background:#eff6ff;color:#1e3a8a;font-size:15px}' +
    '#bgHelp .bg-go{display:block!important;width:100%!important;min-height:58px!important;border:0!important;border-radius:14px!important;background:#0b4ea2!important;color:#fff!important;font:700 20px/58px Kanit,"Noto Sans Thai",Tahoma,sans-serif!important;text-align:center;text-decoration:none;cursor:pointer;padding:0!important}' +
    '#bgHelp .bg-close{display:block!important;width:100%!important;min-height:48px!important;margin-top:8px!important;border:0!important;background:none!important;box-shadow:none!important;color:#475569!important;font:500 17px Kanit,"Noto Sans Thai",Tahoma,sans-serif!important;cursor:pointer}' +
    '#bgHelp .bg-done{margin:8px 0 0;text-align:center;color:#166534;font-weight:600}';

  function show(kind, app) {
    var doc = root.document;
    if (!doc || !doc.body) return;
    var make = CONTENT[kind] || CONTENT.denied;
    var c = make(app);
    if (!doc.getElementById('bgHelpCss')) {
      var style = doc.createElement('style');
      style.id = 'bgHelpCss';
      style.textContent = css;
      doc.head.appendChild(style);
    }
    var old = doc.getElementById('bgHelp');
    if (old) old.remove();
    var box = doc.createElement('div');
    box.id = 'bgHelp';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'bgHelpTitle');
    box.setAttribute('data-no-i18n', '');
    var primary = c.primary.href
      ? '<a class="bg-go" id="bgHelpGo" href="' + c.primary.href.replace(/"/g, '&quot;') + '">' + c.primary.label + '</a>'
      : '<button type="button" class="bg-go" id="bgHelpGo">' + c.primary.label + '</button>';
    box.innerHTML = '<div class="bg-card"><div class="bg-icon" aria-hidden="true">' + (c.icon || '📷') + '</div>' +
      '<h2 id="bgHelpTitle">' + c.title + '</h2><p class="bg-why">' + c.why + '</p>' + c.body +
      '<p class="bg-note">' + c.note + '</p>' + primary +
      '<p class="bg-done" id="bgHelpDone" hidden>คัดลอกลิงก์แล้ว เปิด Safari แล้ววางที่ช่องด้านบน</p>' +
      '<button type="button" class="bg-close" id="bgHelpClose">ปิด</button></div>';
    doc.body.appendChild(box);
    doc.getElementById('bgHelpClose').onclick = function () { box.remove(); };
    var go = doc.getElementById('bgHelpGo');
    if (c.primary.reload) go.onclick = function () { root.location.reload(); };
    if (c.primary.copy) go.onclick = function () {
      var link = root.location.href.replace(/[?&]openExternalBrowser=1/, '');
      var done = function () { doc.getElementById('bgHelpDone').hidden = false; };
      try { root.navigator.clipboard.writeText(link).then(done, function () { root.prompt('คัดลอกลิงก์นี้', link); }); }
      catch (e) { root.prompt('คัดลอกลิงก์นี้', link); }
    };
    go.focus && go.focus();
  }

  // Which help fits a camera error.
  function reasonFor(error) {
    if (inAppKind()) return 'inapp';
    var name = error && error.name;
    if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy';
    return 'denied';
  }
  function cameraFailed(error) {
    var kind = reasonFor(error);
    show(kind, inAppKind());
  }

  // Location refused: same help sheet, with the steps for location. In-app browsers get the "open in browser" sheet.
  function locationFailed() {
    var app = inAppKind();
    show(app ? 'inapp' : 'location', app);
  }

  // On load: leave LINE by itself; elsewhere in an in-app browser, explain once per visit.
  function start() {
    var app = inAppKind();
    if (!app) return;
    var href = root.location.href;
    if (app === 'line' && !/[?&]openExternalBrowser=1/.test(href)) {
      root.location.replace(lineExternalUrl(href));
      return;
    }
    var shown = false;
    try { shown = root.sessionStorage.getItem('bgHelpShown') === '1'; root.sessionStorage.setItem('bgHelpShown', '1'); } catch (e) {}
    if (shown) return;
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { show('inapp', app); });
    else show('inapp', app);
  }

  var api = { inAppKind: inAppKind, lineExternalUrl: lineExternalUrl, chromeIntentUrl: chromeIntentUrl, reasonFor: reasonFor, show: show, cameraFailed: cameraFailed, locationFailed: locationFailed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CameraHelp = api;
  if (typeof module === 'undefined' && root.location) start();
})(typeof window !== 'undefined' ? window : globalThis);
