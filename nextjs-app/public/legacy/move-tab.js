// "ย้าย Location": its own menu on the phone, one simple screen.
// 1) scan the House (shows where it is now) 2) scan or pick the new Location 3) scan at least one box,
// then confirm. Sends the same request as the old move form (/api/inbound/move-location); the server
// checks roles, the Location, the boxes and the hold. Moving keeps the QA approval.
(function (window) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var say = function (text) { try { toast(text); } catch (e) { /* toast not ready */ } };
  var job = null;        // the House being moved: { houseNumber, hawbNumber, onhandNumber, pieceCount, customerName, location }
  var cartons = null, ready = false;
  var locOf = function (j) { return (j && (j.warehouseLocation || j.locationId || j.location)) || ''; };

  function why(text) { var w = $('mvWhy'); if (w) { w.textContent = text || ''; w.hidden = !text; } }
  function render() {
    var info = $('mvInfo'), rest = $('mvRest');
    if (!info || !rest) return;
    if (!job) { info.innerHTML = ''; rest.hidden = true; return; }
    var loc = locOf(job);
    info.innerHTML = '<div class="mv-card"><div class="mv-house"><b>' + esc(job.houseNumber) + '</b><small>' + esc(job.customerName || '') + '</small></div>' +
      '<div class="mv-now"><span>ตอนนี้อยู่ที่</span><b>' + esc(loc || 'ยังไม่ได้เก็บเข้า Location') + '</b></div></div>';
    rest.hidden = !loc;
    if (!loc) why('House นี้ยังไม่ได้เก็บเข้า Location ย้ายไม่ได้ ให้เก็บเข้า Location ที่ขั้นรับเข้าก่อน');
    if (cartons) cartons.render();
  }

  // Dashboard first (has the piece count); the Tag/QA list finds Houses the dashboard does not hold.
  async function findHouse(raw) {
    var house = typeof normalizeHouseBarcode === 'function' ? normalizeHouseBarcode(raw) : String(raw || '').trim();
    if (!house) throw new Error('ยิงหรือพิมพ์เลข House ก่อน');
    var j = null;
    try { j = findAnyJob(house); } catch (e) { j = null; }
    if (j && [j.houseNumber, j.hawbNumber, j.onhandNumber].indexOf(house) < 0) j = null;
    if (!j) {
      var data = await api('/api/warehouse/quality?query=' + encodeURIComponent(house), null, 'GET');
      j = (data.jobs || []).find(function (x) { return [x.houseNumber, x.hawbNumber, x.onhandNumber].indexOf(house) >= 0; }) || null;
    }
    if (!j) throw new Error('ไม่พบ House ' + house);
    return j;
  }
  async function pick(raw) {
    why('');
    var j = await findHouse(raw);
    var changed = !job || job.houseNumber !== j.houseNumber;
    job = j;
    $('mvHouse').value = j.houseNumber;
    if (changed) { $('mvLoc').value = ''; if (cartons) cartons.reset(); }
    render();
    if (locOf(j)) setTimeout(function () { var l = $('mvLoc'); if (l && !l.value) l.focus(); }, 50);
  }

  async function submit() {
    why('');
    if (!job) throw new Error('ยิงเลข House ก่อน');
    var from = locOf(job), to = String($('mvLoc').value || '').trim();
    if (!from) throw new Error('House นี้ยังไม่ได้เก็บเข้า Location');
    if (!to) { why('ยิงหรือเลือก Location ใหม่ก่อน'); return; }
    if (to.toUpperCase() === from.toUpperCase()) { why('House นี้อยู่ที่ ' + from + ' อยู่แล้ว เลือก Location อื่น'); return; }
    var scans = cartons.codes();
    if (!scans.length) { why('ยิงบาร์โค้ดกล่องที่ย้ายอย่างน้อย 1 กล่องก่อน'); return; }
    var desc = $('confirmSheetDesc');
    if (desc) desc.style.whiteSpace = 'pre-line';
    var ok = await new Promise(function (resolve) { showConfirmSheet('ยืนยันย้ายของครบแล้ว?', cartons.confirmText(to), function () { resolve(true); }, function () { resolve(false); }); });
    if (!ok) return;
    await api('/api/inbound/move-location', { houseNumber: job.houseNumber, newLocationId: to, userId: state.currentUserId, note: '', cartonScans: scans, confirmMoved: true });
    var done = 'ย้าย ' + job.houseNumber + ' จาก ' + from + ' ไป ' + to + ' แล้ว ✓';
    // Ready for the next House.
    job = null; $('mvHouse').value = ''; $('mvLoc').value = ''; cartons.reset();
    var okBox = $('mvOk'); okBox.textContent = done; okBox.hidden = false;
    render();
    say(done);
    setTimeout(function () { var h = $('mvHouse'); if (h) h.focus(); }, 50);
  }

  function init() {
    if (ready || !$('tab-move') || !window.MoveCartons) return;
    ready = true;
    var style = document.createElement('style');
    style.textContent = '#tab-move .mv-hint{margin:0 0 12px;color:#475569;line-height:1.6}' +
      '#tab-move label.mv-l{display:flex;align-items:center;gap:8px;margin:16px 0 6px;font-weight:700;color:#0f172a;line-height:1.5}' +
      '#tab-move .mv-n{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#0b4ea2;color:#fff;font-size:14px;flex:none}' +
      '#tab-move .mv-row{display:grid;grid-template-columns:1fr auto;gap:8px}#tab-move .mv-row button{min-height:48px;white-space:nowrap}' +
      '#tab-move .mv-card{border:1px solid #cbd5e1;border-radius:14px;padding:12px 14px;margin:10px 0;background:#fff;line-height:1.5}' +
      '#tab-move .mv-house b{display:block;font-size:19px;color:#0b4ea2}#tab-move .mv-house small{color:#475569}' +
      '#tab-move .mv-now{display:flex;justify-content:space-between;gap:10px;margin-top:8px;padding-top:8px;border-top:1px solid #f1f5f9}#tab-move .mv-now span{color:#64748b}#tab-move .mv-now b{font-size:18px}' +
      '#tab-move .mv-ok{background:#f0fdf4;color:#166534;border-radius:12px;padding:10px 12px;margin:0 0 10px;line-height:1.5;font-weight:600}' +
      '#tab-move .mv-why{margin:10px 0 0;color:#b45309;font-size:15px;line-height:1.5}#tab-move .mv-why[hidden],#tab-move .mv-ok[hidden],#tab-move #mvRest[hidden]{display:none}' +
      '#tab-move #mvGo{width:100%;min-height:58px;margin-top:16px;font-size:19px;font-weight:700;border-radius:14px}' +
      '#tab-move #mvLocPick,#tab-move #mvCartonClear{width:100%;min-height:46px;margin-top:8px}';
    document.head.appendChild(style);
    cartons = window.MoveCartons.create({ input: $('mvCarton'), list: $('mvCartons'), clear: $('mvCartonClear'), camera: $('mvCartonCam'), job: function () { return job; }, toast: say });
    var house = $('mvHouse');
    var run = function (raw) { pick(raw).catch(function (e) { why(e.message); }); };
    house.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); run(house.value); } });
    house.addEventListener('change', function () { if (!job || job.houseNumber !== house.value.trim()) run(house.value); });
    $('mvHouseCam').addEventListener('click', function () {
      if (typeof window.openLiveScan !== 'function') return say('ตัวสแกนยังไม่พร้อม');
      window.openLiveScan(function (h) { house.value = h; run(h); });
    });
    $('mvLoc').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var c = $('mvCarton'); if (c) c.focus(); } });
    $('mvLocPick').addEventListener('click', function () {
      if (!window.FreeSlotPicker) return say('ตัวเลือกโซนยังไม่พร้อม');
      window.FreeSlotPicker.open({ houseNumber: job ? job.houseNumber : '', needPallets: 0, onPick: function (code) { $('mvLoc').value = code; } });
    });
    $('mvGo').addEventListener('click', function (e) { runAction(e.currentTarget, submit); });
    render();
  }

  // From the Tag/QA screen or the receive steps: open the menu with this House (and the new Location, if known).
  function open(house, location) {
    init();
    if (!ready) return false;
    try { if (typeof showMnav === 'function') showMnav('work'); showTab('move'); } catch (e) { return false; }
    if (!$('tab-move').classList.contains('active')) return false;
    $('mvOk').hidden = true;
    if (house) pick(house).then(function () { if (location) $('mvLoc').value = location; }).catch(function (e) { why(e.message); });
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* old browser */ }
    return true;
  }

  window.MoveTab = { open: open, init: init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 500); }); else setTimeout(init, 500);
})(typeof window !== 'undefined' ? window : globalThis);
