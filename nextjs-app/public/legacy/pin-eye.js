'use strict';
// Eye button on every PIN/password box: tap to show the digits, tap again to hide.
(function () {
  var SHOW = 'แสดง PIN', HIDE = 'ซ่อน PIN';
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="pin-eye-slash" d="M3 3l18 18"/></svg>';
  function addStyle() {
    if (document.getElementById('pinEyeStyle')) return;
    var style = document.createElement('style');
    style.id = 'pinEyeStyle';
    style.textContent = '.pin-eye-wrap{position:relative;display:block}.pin-eye-wrap>input{width:100%;box-sizing:border-box;padding-right:52px!important}' +
      '.pin-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;min-height:0!important;padding:0!important;margin:0!important;border:0!important;border-radius:10px;display:grid;place-items:center;background:transparent!important;color:#64748b!important;box-shadow:none!important;cursor:pointer}' +
      '.pin-eye:hover,.pin-eye[aria-pressed="true"]{color:#0b4ea2!important;background:#eef4fb!important}.pin-eye[aria-pressed="true"] .pin-eye-slash{display:none}';
    document.head.appendChild(style);
  }
  function attach(input) {
    if (input.dataset.pinEye) return;
    input.dataset.pinEye = '1';
    // A box that already has its own show/hide button (web login) keeps just that one.
    if (input.id && document.querySelector('[data-password-toggle="' + input.id + '"]')) return;
    var wrap = document.createElement('span');
    wrap.className = 'pin-eye-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'pin-eye';
    button.innerHTML = ICON;
    var sync = function () {
      var shown = input.type === 'text';
      button.setAttribute('aria-pressed', String(shown));
      button.setAttribute('aria-label', shown ? HIDE : SHOW);
      button.title = shown ? HIDE : SHOW;
    };
    button.addEventListener('click', function () {
      input.type = input.type === 'password' ? 'text' : 'password';
      sync();
      input.focus();
    });
    sync();
    wrap.appendChild(button);
  }
  function scan(root) {
    (root.querySelectorAll ? root : document).querySelectorAll('input[type="password"]').forEach(attach);
  }
  function start() {
    addStyle();
    scan(document);
    // Forms drawn later (change-PIN on the phone, dialogs) get the button too.
    new MutationObserver(function (changes) {
      changes.forEach(function (change) { change.addedNodes.forEach(function (node) { if (node.nodeType === 1) { if (node.matches && node.matches('input[type="password"]')) attach(node); else scan(node); } }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
