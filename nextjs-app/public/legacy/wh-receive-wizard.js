'use strict';
// WH3 receiving, one step at a time, like the driver screen: scan House, documents, open, inspect,
// confirm count, measure, tag, put away, QC at the Location, close. It is a guide on top of the existing inbound form: every
// step presses the same buttons and saves through the same server steps, so data and rules are unchanged.
// Only WH_Staff and WH3_TeamLeader see it; "เมนูเต็ม" switches back to the old tabbed form.
(function (root) {
  var STEPS = [
    { key: 'scan', title: 'สแกน House', hint: 'ยิงบาร์โค้ด หรือกดสแกนด้วยกล้อง แล้วกด เปิดงานนี้' },
    { key: 'docs', title: 'ตรวจเอกสาร + ใบ Pickup', hint: 'แนบเอกสารที่ขั้นนี้ขั้นเดียว: เลือกว่าพบ Invoice / PO หรือไม่ กด + เพิ่ม Invoice ได้หลายใบ และต้องแนบใบ Cargo Pickup Form ที่คนขับถือมาให้ครบทุกคันก่อนไปต่อ ถ้าใบหาย แนบหลักฐานจาก EI แทน' },
    { key: 'open', title: 'เปิดงานรับเข้า', hint: 'กดเปิดงาน ระบบเริ่มนับเวลารับเข้า' },
    { key: 'inspect', title: 'ตรวจสภาพสินค้า', hint: 'ดูของจริงเทียบกับเอกสาร ติ๊กให้ครบทุกข้อ' },
    { key: 'count', title: 'นับและยืนยันยอด', hint: 'ช่องด้านล่างใส่ยอดที่คนขับนับไว้แล้ว นับของจริง ถ้าตรงกดยืนยัน ถ้าไม่ตรงกด แจ้งแก้ยอด + แนบอินวอย' },
    { key: 'measure', title: 'วัดได', hint: 'วัดยาว กว้าง สูง เป็นเซนติเมตร วัดครั้งเดียวตอนขาเข้า ถ้ายังไม่พร้อมกด วัดทีหลัง แล้ววัดหลังเก็บเข้า Location ได้ แต่ต้องวัดก่อน QC' },
    { key: 'tag', title: 'ติดแท็ก', hint: 'ติดแท็กที่สินค้า แล้วถ่ายรูปแท็กแนบไว้' },
    { key: 'putaway', title: 'เก็บเข้า Location', hint: 'ยิงบาร์โค้ด Location หรือกดเลือกโซน ใส่จำนวนพาเลท / กล่อง แล้วล็อกตำแหน่ง' },
    { key: 'qa', title: 'ส่งต่อให้ QC แล้ว', hint: 'ของอยู่ที่ Location แล้ว QC (คนละคนกับคนติดแท็ก) จะไปตรวจและปิดงานรับเข้าเอง ไม่ต้องรอ สแกน House ถัดไปได้เลย' },
    { key: 'close', title: 'รอ QC ปิดงานรับเข้า', hint: 'QC ผ่านแล้ว ปกติ QC เป็นคนกดปิดงานที่แท็บแท็ก/QC ถ้าจำเป็นกดปิดที่นี่ได้' },
    { key: 'done', title: 'รับเข้าเสร็จแล้ว', hint: 'สแกน House ถัดไปได้เลย' }
  ];
  var DOCS = ['Found', 'Missing'];
  var at = function (v) { var t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };

  // Which step a House is on, from its saved state. receiptComplete and qaApproved come from the page.
  function stepFor(input) {
    var job = input && input.job;
    if (!job) return 'scan';
    if (job.inboundClosedAt) return 'done';
    if (DOCS.indexOf(job.inboundDocStatus) < 0) return 'docs';
    // Documents saved again after opening: the server asks to open again.
    if (!at(job.inboundOpenedAt) || at(job.inboundOpenedAt) < at(job.inboundDocumentCheckedAt)) return 'open';
    if (!(job.inboundInspection && job.inboundInspection.checkedAt)) return 'inspect';
    if (!input.receiptComplete) return 'count';
    // Order: tag → put away → QC at the Location → close. QC comes after put-away so the inspector
    // sees where the goods are. qaVerified comes with the dashboard; the page's own check is fresher.
    var tagged = Boolean(input.tagged || job.tagInspection);
    var qaOk = Boolean(input.qaApproved || job.qaVerified === true);
    // Measured once: right after the count, or ("วัดทีหลัง") after put-away. QC needs it
    // (a House that passed QC before this rule is measured before closing).
    // Only Houses opened since this step exists carry inboundMeasureRequired.
    var stored = Boolean(job.warehouseLocation || job.locationId);
    var unmeasured = Boolean(job.inboundMeasureRequired) && !String(job.dimensionText || '').trim();
    if (unmeasured && (stored || (!tagged && !qaOk && !input.measureLater))) return 'measure';
    if (!stored) return tagged || qaOk ? 'putaway' : 'tag';
    if (!qaOk) return 'qa';
    return 'close';
  }

  // What stops the current step before anyone presses anything (the server checks the same).
  function blocker(job, key) {
    if (!job) return '';
    if (job.status === 'Cancelled' || job.csRejected) return 'งานถูกพักหรือยกเลิก ต้องให้ CS ตรวจก่อน';
    if (!job.arrivedWh3At) return 'รถยังไม่กดถึง WH3 ให้คนขับกด "ถึง WH3" ก่อน';
    // Started at WH3 without a pickup driver: the release document is attached at the documents step itself.
    if (job.wh3StartAt && key === 'docs') return '';
    if (job.wh3StartAt && !job.releaseDocumentReceivedAt) return 'ยังไม่มีใบตรวจปล่อย กดย้อนกลับไปแนบที่ขั้นตรวจเอกสารก่อน';
    if (job.shipmentSource !== 'CustomerDirect' && !job.releaseDocumentReceivedAt) return 'ยังไม่มีใบตรวจปล่อย ให้คนขับแนบใบตรวจปล่อยก่อน';
    var hold = job.inboundHold;
    // A hold stops moving and closing; counting and asking for a correction still go on.
    if (hold && (hold.state === 'Open' || hold.state === 'Rejected') && (key === 'putaway' || key === 'close')) return 'งานถูกพัก: ' + (hold.reason || '') + ' รอหัวหน้าตรวจ';
    return '';
  }

  // Goods that started at WH3 had no pickup driver: the hints must not mention one.
  function hintFor(job, step) {
    if (job && job.wh3StartAt && step.key === 'docs') return 'แนบใบตรวจปล่อย แล้วเลือกว่าพบ Invoice / PO หรือไม่ กดบันทึก';
    if (job && job.wh3StartAt && step.key === 'count') return 'ช่องด้านล่างใส่ยอดตามแผนไว้แล้ว นับของจริง ถ้าตรงกดยืนยัน ถ้าไม่ตรงกดแจ้งแก้ยอด';
    return step.hint;
  }

  function indexOf(key) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].key === key) return i; return 0; }

  // Waiting list order: trucks already at a bay first, then trucks that go on to a next trip
  // (earliest "unload by" first), then by arrival at WH3.
  function orderWaiting(list) {
    var atBay = function (j) { return j.dockBayId && !j.wh3UnloadCompletedAt ? 0 : 1; };
    var by = function (j) { var t = at(j.nextTrip && j.nextTrip.unloadByAt); return t || Infinity; };
    return (list || []).slice().sort(function (a, b) { return atBay(a) - atBay(b) || by(a) - by(b) || at(a.arrivedWh3At) - at(b.arrivedWh3At); });
  }
  var api = { STEPS: STEPS, stepFor: stepFor, blocker: blocker, hintFor: hintFor, pickupCovered: pickupCovered, indexOf: indexOf, orderWaiting: orderWaiting, ROLES: ['WH_Staff', 'WH3_TeamLeader'] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WhReceiveWizard = api;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // ---------- screen ----------
  var $ = function (id) { return document.getElementById(id); };
  var built = false, current = '', qa = { house: '', approved: false, tagged: false, checkedAt: 0, loading: false };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var user = function () { try { return currentUser(); } catch (e) { return null; } };
  var eligible = function () { var u = user(); return Boolean(u && api.ROLES.indexOf(u.role) >= 0); };
  var HOUSE_KEY = 'scdWhWizardHouse';
  // The House being received survives a reload: reopen it where it was.
  function restore() {
    try {
      if (state.inboundUnlockedHouse) { sessionStorage.setItem(HOUSE_KEY, state.inboundUnlockedHouse); return; }
      var saved = sessionStorage.getItem(HOUSE_KEY);
      var j = saved && findAnyJob(saved);
      if (!j || j.houseNumber !== saved || j.inboundClosedAt) return;
      $('scanHouse').value = j.houseNumber;
      state.inboundUnlockedHouse = j.houseNumber;
      updateInboundInfo();
    } catch (e) {}
  }
  function job() {
    try {
      var h = state.inboundUnlockedHouse;
      var j = h ? findAnyJob(h) : null;
      return j && j.houseNumber === h ? j : null;
    } catch (e) { return null; }
  }
  function receiptComplete(j) { try { return Boolean(j && InboundReceipts.house(j).complete); } catch (e) { return false; } }
  function isWd(j) { return /wd|western digital/i.test((j && j.customerName) || ''); }
  var WD_KEYS = ['house_tag', 'piece_count', 'packing_type', 'condition', 'docs', 'corner', 'seal'];
  function savedWd(j) { return [].concat((j && j.wdChecklist) || [], (j && j.inboundInspection && j.inboundInspection.wdChecklist) || []); }
  // The WD checklist is filled at the inspect step. Put-away needs it too (the server checks it), so when the
  // saved list is incomplete the card moves to the put-away step; items already saved come ticked.
  function placeWd(key, j) {
    var wd = $('wdInboundCard'); if (!wd) return;
    var saved = savedWd(j);
    var missing = WD_KEYS.some(function (k) { return saved.indexOf(k) < 0; });
    var show = isWd(j) && (key === 'inspect' || (key === 'putaway' && missing));
    var box = document.querySelector('#wwBody .ww-step[data-step="' + (key === 'putaway' && show ? 'putaway' : 'inspect') + '"]');
    if (box && wd.parentNode !== box) box.insertBefore(wd, key === 'putaway' ? box.firstChild : null);
    if (show && wd.dataset.wwHouse !== (j && j.houseNumber)) {
      wd.dataset.wwHouse = (j && j.houseNumber) || '';
      document.querySelectorAll('.inbound-wd-check').forEach(function (c) { c.checked = saved.indexOf(c.value) >= 0; });
    }
    wd.hidden = !show;
  }

  // Tag / QC state is not in the dashboard; ask the quality list for this House (every 10 s on that step).
  function loadQa(j, force) {
    if (!j || qa.loading) return Promise.resolve();
    if (!force && qa.house === j.houseNumber && Date.now() - qa.checkedAt < 10000) return Promise.resolve();
    qa.loading = true;
    return window.api('/api/warehouse/quality?query=' + encodeURIComponent(j.houseNumber), null, 'GET').then(function (res) {
      var row = (res.jobs || []).filter(function (x) { return x.houseNumber === j.houseNumber; })[0] || {};
      qa = { house: j.houseNumber, approved: Boolean(row.qaApproved), tagged: Boolean(row.tagInspection), by: row.taggedByName || '', checkedAt: Date.now(), loading: false };
      render();
    }).catch(function () { qa.loading = false; qa.checkedAt = Date.now(); });
  }

  var css = '' +
    'body.ww-on #tab-inbound>:not(#wwRoot){display:none!important}' +
    '#wwRoot{padding:4px 0 24px}#wwRoot input,#wwRoot select,#wwRoot textarea{scroll-margin-bottom:200px}#wwRoot .ww-bar{display:flex;gap:3px;margin:2px 0 10px}#wwRoot .ww-bar i{flex:1;height:6px;border-radius:3px;background:#e2e8f0}' +
    '#wwRoot .ww-bar i.d{background:#16a34a}#wwRoot .ww-bar i.a{background:#0b4ea2}#wwRoot .ww-k{font-size:14px;color:#64748b}' +
    '#wwRoot .ww-title{font-size:24px;margin:2px 0 4px;color:#0f172a}#wwRoot .ww-hint{margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6}' +
    '#wwRoot .ww-step[hidden]{display:none}#wwRoot .ww-step>section{display:block!important;border:0;padding:0;margin:0;box-shadow:none;background:none}' +
    '#wwRoot .ww-step>section[hidden]{display:none!important}#wwRoot .ww-step>section>h3,#wwRoot .ww-step .step-note{display:none}#wwRoot label.ww-l{display:block;margin:10px 0 4px;font-weight:600;color:#0f172a;line-height:1.5}' +
    '#wwRoot label:has(>input[type=checkbox]){display:flex;align-items:center;gap:12px;min-height:52px;margin:6px 0;padding:8px 12px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font-size:16px;line-height:1.5;color:#0f172a;flex-direction:row}' +
    '#wwRoot label:has(>input[type=checkbox]:checked){border-color:#16a34a;background:#f0fdf4}#wwRoot label>input[type=checkbox]{width:26px!important;height:26px!important;min-width:26px;min-height:0!important;margin:0!important;padding:0!important;flex:none;display:inline-block!important}' +
    '#wwRoot .ww-go{width:100%;min-height:58px;margin-top:14px;font-size:19px;font-weight:700;border-radius:14px;box-shadow:0 6px 18px rgba(11,78,162,.25)}' +
    '#wwRoot .ww-go:disabled{opacity:.5}#wwRoot .ww-why{margin:12px 0 0;color:#b45309;font-size:16px;font-weight:600;line-height:1.5}' +
    '#wwRoot .ww-sub{display:flex;justify-content:space-between;gap:8px;margin-top:6px}#wwRoot .ww-sub button{background:none!important;color:#475569!important;box-shadow:none!important;border:0!important;min-height:44px;padding:8px;font-size:15px;width:auto}' +
    '#wwRoot .ww-card{border:1px solid #cbd5e1;border-radius:14px;padding:12px 14px;margin:8px 0;background:#fff;color:#0f172a;line-height:1.5}' +
    '#wwRoot .ww-card b{font-size:17px}#wwRoot .ww-card small{display:block;color:#475569;margin-top:2px}' +
    '#wwRoot .ww-house{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#eef4fb;border-radius:12px;padding:10px 12px;margin:0 0 10px}' +
    '#wwRoot .ww-house b{font-size:18px;color:#0b4ea2}#wwRoot .ww-house small{color:#475569}' +
    '#wwRoot .ww-block{background:#fef3c7;color:#92400e;border-radius:12px;padding:10px 12px;margin:8px 0;line-height:1.5}' +
    '#wwRoot details{margin:12px 0;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px}#wwRoot summary{cursor:pointer;color:#334155;min-height:36px;line-height:36px}' +
    '#wwRoot .ww-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #f1f5f9}#wwRoot .ww-row span{color:#64748b}' +
    '#wwRoot .ww-truck{display:block;margin:4px 0 2px;line-height:1.7;color:#1e3a8a}#wwRoot .ww-bay,#wwRoot .ww-next{display:inline-block;padding:1px 8px;border-radius:999px;font-weight:600;font-size:12px}#wwRoot .ww-bay{background:#1e40af;color:#fff}#wwRoot .ww-next{border:1px solid #1e40af;color:#1e40af;background:#fff}' +
    '#wwRoot button.ww-pick{display:block;width:100%;text-align:left;font:inherit;box-shadow:none;min-height:64px}#wwRoot .ww-list-h{margin:18px 0 4px;color:#334155;font-weight:600}#wwRoot .ww-empty{margin:18px 0;color:#64748b}' +
    // Counting step: only what to receive, the boxes and the correction card; no Master table.
    '#wwRoot #inboundReceiptPanel{display:flex;flex-direction:column}#wwRoot #inboundReceiptPanel>.receipt-card:not(.receipt-form):not(.rc-card){display:none}' +
    '#wwRoot #inboundReceiptPanel .rc-card{order:1;padding:0;border:0;background:none;box-shadow:none}#wwRoot #inboundReceiptPanel .rc-source,#wwRoot #inboundReceiptPanel .receipt-form>strong,#wwRoot #inboundReceiptPanel .receipt-form>p,#wwRoot #inboundReceiptPanel [data-receipt-save],#wwRoot #inboundReceiptPanel label:has([data-receipt-reason]){display:none}' +
    '#wwRoot #inboundReceiptPanel input[data-receipt-unit]{font-size:24px;font-weight:700;text-align:center}#wwRoot .ww-driver{font-size:18px;line-height:1.6;margin:0 0 6px}' +
    '#wwRoot .ww-add{display:block;width:100%;min-height:48px;margin:6px 0 10px;border-radius:12px;font-weight:700;border:1.5px dashed #2563eb;background:#eff6ff;color:#1d4ed8}#wwRoot .ww-attach .ww-card{margin-bottom:12px}#wwRoot .ww-attach .ww-row b{white-space:nowrap}' +
    // Refresh and Move Location under the hand-off, close and done steps.
    '#wwRoot .ww-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}#wwRoot .ww-tools[hidden]{display:none}' +
    '#wwRoot .ww-tools button{min-height:52px;border-radius:12px;font-weight:700;font-size:16px;background:#fff!important;color:#0b4ea2!important;border:1.5px solid #0b4ea2!important;box-shadow:none!important}' +
    '#wwRoot .ww-tools button[hidden]{display:none}#wwRoot .ww-tools button:only-child{grid-column:1/-1}';

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  // Move an existing control into a step. Its handlers come along.
  function take(box, id, label) {
    var node = typeof id === 'string' ? $(id) : id;
    if (!node) return null;
    if (label) box.appendChild(el('label', { for: node.id || '', class: 'ww-l', 'data-no-i18n': '' }, esc(label)));
    // Sections lose their tab role, so the old tab menu cannot hide them again.
    if (node.removeAttribute) node.removeAttribute('data-operation-section');
    box.appendChild(node);
    return node;
  }

  // Pickup Form per truck: a House on several trucks (split legs) needs one form per truck.
  function pickupRows(j) {
    var legs = j && Array.isArray(j.splitLegs) && j.splitLegs.length > 1 ? j.splitLegs : null;
    var forms = (j && j.inboundPickupForms) || {};
    if (!legs) {
      var one = forms.HOUSE || (j && j.inboundPickupFormAt ? { count: j.inboundPickupFormCount || 1 } : null);
      return [{ legId: 'HOUSE', label: 'ใบ Cargo Pickup Form', count: Number(one && one.count || 0) }];
    }
    return legs.map(function (leg, i) {
      var f = forms[leg.legId];
      return { legId: leg.legId, label: 'รถคันที่ ' + (i + 1) + (leg.vehiclePlate ? ' · ' + leg.vehiclePlate : '') + (leg.driverName ? ' · ' + leg.driverName : '') + (leg.pieceCount ? ' · ' + leg.pieceCount + ' ชิ้น' : ''), count: Number(f && f.count || 0) };
    });
  }
  // The Pickup Form is needed at the documents step: every truck's form, or EI's confirmation in its place.
  function pickupCovered(j) { return Boolean(j) && (Boolean(j.wh3StartAt) || pickupRows(j).every(function (r) { return r.count > 0; }) || Number(j.inboundEiEvidenceCount || 0) > 0); }
  var attachBusy = '';
  function renderAttach(j) {
    var boxes = document.querySelectorAll('#wwBody .ww-attach');
    if (!j || !boxes.length) return;
    var rows = pickupRows(j), inv = Number(j.inboundInvoicePhotoCount || 0), ei = Number(j.inboundEiEvidenceCount || 0);
    var rel = Number(j.releaseDocumentPhotoCount || 0);
    var sig = j.houseNumber + '|' + rel + '|' + inv + '|' + ei + '|' + attachBusy + '|' + rows.map(function (r) { return r.legId + ':' + r.count; }).join(',');
    var release = !j.wh3StartAt ? '' : '<div class="ww-card"><div class="ww-row"><span>ใบตรวจปล่อย (Permit)</span><b>' + (rel ? 'แนบแล้ว ' + rel + ' รูป ✓' : 'ต้องแนบ') + '</b></div>' +
      '<button type="button" class="ww-add" data-kind="release"' + (attachBusy ? ' disabled' : '') + '>' + (attachBusy === 'release' ? 'กำลังแนบ…' : '+ ถ่ายใบตรวจปล่อย') + '</button></div>';
    var html = release + '<div class="ww-card"><div class="ww-row"><span>Invoice / PO</span><b>' + (inv ? 'แนบแล้ว ' + inv + ' รูป ✓' : 'ยังไม่มีรูป') + '</b></div>' +
      '<button type="button" class="ww-add" data-kind="invoice"' + (attachBusy ? ' disabled' : '') + '>' + (attachBusy === 'invoice' ? 'กำลังแนบ…' : '+ เพิ่ม Invoice') + '</button></div>' +
      '<div class="ww-card"><b>ใบ Cargo Pickup Form' + (rows.length > 1 ? ' (มา ' + rows.length + ' คัน ต้องแนบครบทุกคัน)' : j.wh3StartAt ? ' (ถ้ามี)' : ' (คนขับถือมา)') + '</b>' +
      rows.map(function (r) {
        return '<div class="ww-row"><span>' + esc(r.label) + '</span><b>' + (r.count ? 'แนบแล้ว ' + r.count + ' รูป ✓' : 'ยังไม่แนบ') + '</b></div>' +
          '<button type="button" class="ww-add" data-kind="pickup" data-leg="' + esc(r.legId) + '"' + (attachBusy ? ' disabled' : '') + '>' +
          (attachBusy === 'pickup:' + r.legId ? 'กำลังแนบ…' : '+ แนบใบ Pickup' + (rows.length > 1 ? ' คันนี้' : '')) + '</button>';
      }).join('') + '</div>' +
      // A driver who lost the form: EI's confirmation is attached here instead.
      (j.wh3StartAt ? '' : '<div class="ww-card"><div class="ww-row"><span>ใบ Pickup หาย? หลักฐานยืนยันจาก EI</span><b>' + (ei ? 'แนบแล้ว ' + ei + ' รูป ✓' : 'ไม่มี') + '</b></div>' +
      '<button type="button" class="ww-add" data-kind="ei"' + (attachBusy ? ' disabled' : '') + '>' + (attachBusy === 'ei' ? 'กำลังแนบ…' : '+ แนบหลักฐานจาก EI แทนใบ Pickup') + '</button></div>');
    boxes.forEach(function (box) { if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.innerHTML = html; } });
  }
  // One photo (or a few) per press; each press adds to what is already attached.
  function addAttachment(kind, legId) {
    var j = job();
    if (!j || attachBusy) return;
    var input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*,application/pdf'; input.multiple = true; input.setAttribute('capture', 'environment');
    input.addEventListener('change', function () {
      if (!input.files || !input.files.length) return;
      attachBusy = kind === 'pickup' ? 'pickup:' + legId : kind; why(''); render();
      // One wait pop-up from choosing the photo until the list shows it (shrinking photos takes a few seconds).
      var work = function () {
        return window.filesToCompressedBase64(input).then(function (files) {
          return window.api('/api/inbound/attach', { houseNumber: j.houseNumber, kind: kind, legId: legId, files: files });
        }).then(function () {
          attachBusy = '';
          return typeof window.refresh === 'function' ? window.refresh() : null;
        });
      };
      (window.ScdBusy && window.ScdBusy.run ? window.ScdBusy.run(work) : work())
        .catch(function (e) { attachBusy = ''; why((e && e.message) || 'แนบไม่สำเร็จ ลองใหม่'); }).then(render);
    });
    input.click();
  }

  function build() {
    var panel = $('tab-inbound');
    if (!panel || built) return;
    built = true;
    var style = el('style', { id: 'wwStyle' }); style.textContent = css; document.head.appendChild(style);
    var rootEl = el('div', { id: 'wwRoot' });
    // The wizard writes Thai only. data-no-i18n keeps mobile.js's TH/EN switch from cutting its text at " / "
    // (it treats "ไทย / English" as two languages). Controls moved in from the old form keep the switch.
    rootEl.innerHTML = '<div class="ww-bar" id="wwBar"></div><div class="ww-k" id="wwK" data-no-i18n></div><h2 class="ww-title" id="wwTitle" data-no-i18n></h2>' +
      '<p class="ww-hint" id="wwHint" data-no-i18n></p><div id="wwHouse" data-no-i18n></div><div id="wwBlock" class="ww-block" data-no-i18n hidden></div><div id="wwBody"></div><p class="ww-why" id="wwWhy" role="alert" data-no-i18n hidden></p>' +
      '<button type="button" class="ww-go" id="wwGo" data-no-i18n></button><div class="ww-sub" data-no-i18n><button type="button" id="wwBackBtn">← ย้อนกลับ</button><button type="button" id="wwSkip"></button></div>' +
      '<div class="ww-tools" id="wwTools" data-no-i18n hidden><button type="button" id="wwRefresh">↻ รีเฟรชสถานะ</button><button type="button" id="wwMoveLoc">ย้าย Location</button></div>';
    panel.insertBefore(rootEl, panel.firstChild);
    var body = $('wwBody');
    body.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.ww-add');
      if (b) addAttachment(b.getAttribute('data-kind'), b.getAttribute('data-leg') || '');
    });
    var step = function (key) { var s = el('div', { class: 'ww-step', 'data-step': key, hidden: '' }); body.appendChild(s); return s; };

    var scan = step('scan');
    var row = el('div', { class: 'scan-input-row' });
    scan.appendChild(el('label', { for: 'scanHouse', class: 'ww-l', 'data-no-i18n': '' }, 'เลข House'));
    take(row, 'scanHouse'); take(row, 'cameraScanBtn');
    scan.appendChild(row);
    take(scan, 'scanHouseFile');
    var keep = el('div', { hidden: '' });
    take(keep, 'confirmInboundHouseBtn');
    scan.appendChild(keep);
    // Below the button: a long list of waiting Houses must not push the button off the screen.
    $('wwGo').parentNode.insertBefore(el('div', { id: 'wwJobs', 'data-no-i18n': '' }), $('wwGo').nextSibling);

    var docs = step('docs');
    take(docs, 'inboundDocStatus', 'เอกสาร Invoice / PO');
    take(docs, 'inboundDocNote', 'หมายเหตุ (ถ้ามี)');
    // Invoice photos and each truck's Pickup Form upload one at a time with "+ เพิ่ม" (see renderAttach).
    docs.appendChild(el('div', { class: 'ww-attach', 'data-no-i18n': '' }));
    var docKeep = el('div', { hidden: '' }); take(docKeep, 'inboundDocFiles'); take(docKeep, 'inboundPickupFormFiles'); take(docKeep, 'docCheckBtn'); take(docKeep, 'openInboundBtn'); docs.appendChild(docKeep);

    var open = step('open');
    open.appendChild(el('div', { id: 'wwOpenInfo', 'data-no-i18n': '' }));
    var ei = $('inboundEiConfirmed');
    if (ei) { var eiLabel = ei.closest('label'); var eiBox = el('div', { id: 'wwEi' }); take(eiBox, eiLabel || ei); open.appendChild(eiBox); }

    var inspect = step('inspect');
    take(inspect, 'mInspectCard');
    take(inspect, 'wdInboundCard');
    var inspKeep = el('div', { hidden: '' }); take(inspKeep, 'mInspectBtn'); inspect.appendChild(inspKeep);

    var count = step('count');
    count.appendChild(el('p', { id: 'wwDriver', class: 'ww-driver', 'data-no-i18n': '' }));
    take(count, 'inboundReceiptPanel');
    var scanMore = el('details', {}, '<summary data-no-i18n>สแกนนับรายกล่อง / พาเลท (ไม่บังคับ)</summary>');
    take(scanMore, 'mPieceCard');
    count.appendChild(scanMore);

    step('measure').appendChild(el('div', { id: 'wwMeasure', 'data-no-i18n': '' }));
    step('tag').appendChild(el('div', { id: 'wwTag', 'data-no-i18n': '' }));
    step('qa').appendChild(el('div', { id: 'wwQa', 'data-no-i18n': '' }));

    var put = step('putaway');
    take(put, 'scanLocation', 'Location');
    take(put, 'putawayFreeBtn');
    var counts = $('inboundPallets') && $('inboundPallets').closest('div');
    if (counts) take(put, counts);
    var more = el('details', {}, '<summary data-no-i18n>ชนิด Track / Flight เปลี่ยน</summary>');
    take(more, 'trackType', 'Track Type');
    take(more, 'flightChanged', 'Flight เปลี่ยนหรือไม่');
    take(more, 'flightChangeFields');
    take(more, 'houseScanBtn');
    take(more, 'flightHistoryPanel');
    put.appendChild(more);
    var putKeep = el('div', { hidden: '' }); take(putKeep, 'twinScanBtn'); take(putKeep, 'dimensionText'); put.appendChild(putKeep);

    var close = step('close');
    close.appendChild(el('div', { id: 'wwCloseInfo', 'data-no-i18n': '' }));
    close.appendChild(el('div', { class: 'ww-attach', 'data-no-i18n': '' }));
    // EI's proof is attached with "+ แนบ" at the documents step (or here for a House that passed it before).
    var closeKeep = el('div', { hidden: '' }); take(closeKeep, 'inboundEvidenceFiles'); take(closeKeep, 'closeInboundBtn'); close.appendChild(closeKeep);

    step('done').appendChild(el('div', { id: 'wwDone', 'data-no-i18n': '' }));

    $('wwGo').addEventListener('click', onGo);
    $('wwBackBtn').addEventListener('click', onBack);
    $('wwSkip').addEventListener('click', onSkip);
    // Refresh: reload the jobs and this House's tag/QC state (QC may have passed or closed it meanwhile).
    $('wwRefresh').addEventListener('click', function (e) {
      var j = job(), btn = e.currentTarget; why(''); btn.disabled = true;
      var work = function () {
        return Promise.resolve(typeof window.refresh === 'function' ? window.refresh() : null)
          .then(function () { var k = job() || j; return k ? loadQa(k, true) : null; });
      };
      (window.ScdBusy && window.ScdBusy.run ? window.ScdBusy.run(work) : work())
        .catch(function (err) { why((err && err.message) || 'รีเฟรชไม่สำเร็จ ลองใหม่'); })
        .then(function () { btn.disabled = false; render(); });
    });
    // Move Location, in case the goods went to the wrong place: opens the Move menu with this House.
    $('wwMoveLoc').addEventListener('click', function () { var j = job(); if (j && window.MoveTab) window.MoveTab.open(j.houseNumber); });
    var houseInput = $('scanHouse');
    if (houseInput) houseInput.addEventListener('keydown', function (e) { if (e.key === 'Enter' && current === 'scan') { e.preventDefault(); onGo(); } });
    document.body.classList.add('ww-on');
  }


  function action(key, j) {
    switch (key) {
      case 'scan': return ['เปิดงานนี้', function () {
        if (!String(($('scanHouse') || {}).value || '').trim()) return why('ยิงหรือพิมพ์เลข House ก่อน', 'scanHouse');
        $('confirmInboundHouseBtn').click();
      }];
      case 'docs': return ['บันทึกเอกสาร', function () {
        if (j && !pickupCovered(j)) return why(pickupRows(j).length > 1 ? 'แนบใบ Cargo Pickup Form ให้ครบทุกคันก่อน (ถ้าใบหาย แนบหลักฐานจาก EI แทน)' : 'แนบใบ Cargo Pickup Form ที่คนขับถือมาก่อน (ถ้าใบหาย แนบหลักฐานจาก EI แทน)');
        if (j && j.wh3StartAt && !j.releaseDocumentReceivedAt) return why('แนบใบตรวจปล่อยก่อน');
        var b = $('docCheckBtn'); if (b && !b.disabled) b.click();
      }];
      case 'open': return ['เปิดงานรับเข้า', function () {
        if (j && j.inboundDocStatus === 'Missing' && !($('inboundEiConfirmed') || {}).checked) return why('เอกสารไม่พบ ต้องรอ EI ยืนยันก่อน แล้วติ๊กช่อง EI');
        $('openInboundBtn').click();
      }];
      case 'inspect': return ['บันทึกตรวจสภาพ', function () {
        var boxes = document.querySelectorAll('#wwRoot .m-inspect-check');
        if (Array.prototype.some.call(boxes, function (b) { return !b.checked; })) return why('ติ๊กให้ครบทุกข้อก่อน');
        $('mInspectBtn').click();
      }];
      case 'count': {
        var c = j && j.receiptCorrection;
        if (c && c.status === 'Pending') return [null];
        return ['✓ ยอดตรง · ยืนยันรับ', function () {
          var save = document.querySelector('#inboundReceiptPanel [data-receipt-save]');
          if (!save) return why('ยังกรอกยอดไม่ได้ ดูข้อความในการ์ดด้านบน');
          if (save.disabled) return why(j && j.wh3StartAt ? 'ยังยืนยันยอดไม่ได้: ต้องเปิดรับเข้าก่อน' : 'ยังยืนยันยอดไม่ได้: ต้องให้คนขับกดลงสินค้าเสร็จ และเปิดรับเข้าก่อน');
          var diff = differsFromDriver(j);
          if (diff) return why('ยอดที่กรอก (' + diff + ') ไม่ตรงกับ' + (j && j.wh3StartAt ? 'ยอดตามแผน' : 'ที่คนขับนับ') + ' ถ้านับได้ไม่ตรงจริง ให้กด "นับได้ไม่ตรง… แจ้งแก้ยอด + แนบอินวอย" ด้านบน');
          save.click();
        }];
      }
      case 'measure': return ['บันทึกขนาด', saveMeasure];
      // QC is another person, at the Location, and closes the receipt: the receiver goes on to the next House.
      case 'qa': return ['สแกน House ถัดไป', nextHouse];
      case 'tag': return qa.tagged ? [null] : ['ไปติดแท็ก', function () {
        try { showTab('quality'); } catch (e) {}
        // Open the House on the step QC screen, which then offers the way back here.
        if (j && window.MobileQuality && window.MobileQuality.openFromInbound) {
          window.MobileQuality.openFromInbound(j.houseNumber).catch(function (e) { try { toast(e.message); } catch (x) {} });
          return;
        }
        var input = $('mqHouse'), find = $('mqFindBtn');
        if (input && j) { input.value = j.houseNumber; if (find) find.click(); }
      }];
      case 'putaway': return ['ล็อกตำแหน่ง', function () {
        if (!String(($('scanLocation') || {}).value || '').trim()) return why('ยิงหรือเลือก Location ก่อน', 'scanLocation');
        $('twinScanBtn').click();
      }];
      case 'close': return ['ปิดงานรับเข้า', function () {
        var f = $('inboundEvidenceFiles');
        // The Pickup Form is normally attached at the documents step (the driver brings it).
        var missing = j ? pickupRows(j).filter(function (x) { return !x.count; }) : [];
        if (missing.length && !pickupCovered(j) && !(f && f.files && f.files.length)) return why(missing.length > 1 || pickupRows(j).length > 1 ? 'ยังไม่ได้แนบใบ Cargo Pickup Form ของ ' + missing.map(function (x) { return x.label.split(' · ').slice(0, 2).join(' '); }).join(', ') + ' (หรือแนบหลักฐาน EI)' : 'แนบใบ Cargo Pickup Form หรือหลักฐาน EI อย่างน้อย 1 รูป');
        // QC normally closes the receipt; ask first so the receiver doesn't close it by accident.
        var close = function () { $('closeInboundBtn').click(); };
        if (typeof window.showConfirmSheet !== 'function') return close();
        window.showConfirmSheet('ปิดงานรับเข้า House ' + (j ? j.houseNumber : '') + '?',
          'ปกติ QC เป็นคนกดปิดงานนี้ที่แท็บแท็ก/QC กด ยืนยัน เฉพาะเมื่อแน่ใจว่าต้องปิดเอง', close, function () {});
      }];
      case 'done': return ['สแกน House ถัดไป', nextHouse];
    }
    return [null];
  }
  // `id`: the field the message is about. It is brought into view, ready to scan or type.
  function why(text, id) {
    var w = $('wwWhy'); w.textContent = text || ''; w.hidden = !text;
    var f = text && id && $(id);
    // A photo field is a hidden input followed by its own box.
    if (f && !f.offsetParent) f = f.nextElementSibling;
    if (!f || !f.offsetParent) return;
    f.scrollIntoView({ block: 'center' });
    if (/^(text|search|number|tel)$/.test(f.type || '')) f.focus({ preventScroll: true });
    try { toast(text); } catch (e) {}
  }
  // The mobile page scrolls inside <main>, not the window, so scroll the nearest scrolling box.
  function scrollBox(n) {
    for (var p = n.parentElement; p; p = p.parentElement) {
      var o = getComputedStyle(p).overflowY;
      if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return document.scrollingElement || document.documentElement;
  }
  // A new step opens at its title, so its field and button are on screen together.
  function showStepTop() {
    var r = $('wwRoot');
    if (!r || !r.offsetParent) return;
    var box = scrollBox(r);
    box.scrollBy({ top: r.getBoundingClientRect().top - box.getBoundingClientRect().top - 12, behavior: 'smooth' });
  }
  function nextHouse() {
    try { state.inboundUnlockedHouse = ''; sessionStorage.removeItem(HOUSE_KEY); } catch (e) {}
    var input = $('scanHouse'); if (input) { input.value = ''; setTimeout(function () { input.focus(); }, 50); }
    current = ''; render();
  }
  function onGo() {
    why('');
    var a = action(current, job())[1];
    if (typeof a === 'function') return a();
    var target = a && $(a);
    if (target && !target.disabled) target.click();
  }
  // Back from documents or the next step goes to scanning another House; from "open" it redoes the documents.
  function onBack() {
    why('');
    var j = job();
    if (current === 'open' && j) { redoDocs = { house: j.houseNumber, docAt: j.inboundDocumentCheckedAt || '' }; current = ''; return render(); }
    nextHouse();
  }
  var redoDocs = null;
  // Sizes: the form is drawn once per House, so the one-second refresh never wipes what was typed.
  var measureForm = null, measureHouse = '', measureBusy = false;
  function laterHouses() { try { return JSON.parse(sessionStorage.getItem('scdWhMeasureLater') || '[]'); } catch (e) { return []; } }
  function isLater(j) { return Boolean(j) && laterHouses().indexOf(j.houseNumber) >= 0; }
  function measureLater(j) {
    if (!j) return;
    try { sessionStorage.setItem('scdWhMeasureLater', JSON.stringify(laterHouses().concat(j.houseNumber).slice(-50))); } catch (e) {}
    render();
  }
  function drawMeasure(j) {
    if (measureHouse === j.houseNumber && measureForm) return;
    measureHouse = j.houseNumber;
    measureForm = window.InboundMeasure.mount($('wwMeasure'), { house: j.houseNumber, received: window.InboundMeasure.receivedPieces(j) });
  }
  function saveMeasure() {
    var j = job();
    if (!j || !measureForm || measureBusy) return;
    measureBusy = true; render();
    var form = measureForm;
    var work = function () {
      return form.save(j.qaVerified === true || (qa.house === j.houseNumber && qa.approved)).then(function () {
        measureForm = null; measureHouse = '';
        try { toast('บันทึกขนาดแล้ว'); } catch (e) {}
        return typeof window.refresh === 'function' ? window.refresh() : null;
      });
    };
    (window.ScdBusy && window.ScdBusy.run ? window.ScdBusy.run(work) : work())
      .catch(function (e) { why((e && e.message) || 'บันทึกขนาดไม่สำเร็จ ลองใหม่'); })
      .then(function () { measureBusy = false; render(); });
  }
  function onSkip() { why(''); if (current === 'measure') return measureLater(job()); if (current === 'qa' || current === 'tag') loadQa(job(), true); }

  // Counting: the boxes start with the driver's count; the staff checks the goods and confirms.
  function plannedCounts(j) { try { return InboundReceipts.planned(j).counts || {}; } catch (e) { return {}; } }
  var UNIT_TH = { PLT: 'พาเลท', CTN: 'กล่อง', BUNDLE: 'มัด' };
  function unitText(counts) { return Object.keys(counts || {}).map(function (u) { return counts[u] + ' ' + (UNIT_TH[u] || u); }).join(' + ') || '-'; }
  function prefillCounts(j) {
    var plan = plannedCounts(j);
    var head = $('wwDriver');
    var src = j.packageCountsSource === 'DriverPickup' ? 'คนขับนับได้' : j.packageCountsSource === 'WH3Correction' ? 'ยอดที่อนุมัติแก้แล้ว' : j.packageCountsSource === 'WH3Arrival' ? 'ยอดที่แจ้งตอนของถึง' : 'ยอดตามแผน';
    var text = src + ': <b>' + esc(unitText(plan)) + '</b>';
    if (head && head.innerHTML !== text) head.innerHTML = text;
    document.querySelectorAll('#inboundReceiptPanel [data-receipt-unit]').forEach(function (input) {
      if (input.dataset.wwSeen) return;
      input.dataset.wwSeen = '1';
      var unit = input.getAttribute('data-receipt-unit');
      if (input.value === '' && plan[unit] != null) input.value = plan[unit];
      var label = input.closest('label');
      if (label && label.firstChild && label.firstChild.nodeType === 3) label.firstChild.nodeValue = 'นับได้จริง (' + (UNIT_TH[unit] || unit) + ')';
    });
  }
  function differsFromDriver(j) {
    var plan = plannedCounts(j), typed = [], off = false;
    document.querySelectorAll('#inboundReceiptPanel [data-receipt-unit]').forEach(function (input) {
      var unit = input.getAttribute('data-receipt-unit');
      typed.push((input.value || '0') + ' ' + (UNIT_TH[unit] || unit));
      if (String(input.value) !== String(plan[unit] == null ? '' : plan[unit])) off = true;
    });
    return off ? typed.join(' · ') : '';
  }

  // Houses at WH3 that are not closed yet: tap one instead of typing.
  var jobsSig = '';
  function waitingJobs() {
    var all = []; try { all = (state.dashboard && state.dashboard.jobs) || []; } catch (e) {}
    return orderWaiting(all.filter(function (j) { return j.arrivedWh3At && !j.inboundClosedAt && j.status !== 'Cancelled' && !j.csRejected; }));
  }
  // Bay and next-trip line on a waiting House, so WH unloads the truck that has to leave first.
  function truckLine(j) {
    var bay = j.dockBayId && !j.wh3UnloadCompletedAt ? '<span class="ww-bay">อยู่ที่ ' + esc(j.dockBayName || j.dockBayId) + '</span>' : '';
    var t = j.nextTrip, by = '';
    if (t) { try { by = new Date(t.unloadByAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }); } catch (e) { by = ''; } }
    var next = t ? '<span class="ww-next">มีเที่ยวต่อ</span> ' + esc((t.houses || []).join(', ')) + (t.flightNo ? ' · ' + esc(t.flightNo) : '') + (by ? ' · ควรขนลงเสร็จก่อน ' + esc(by) : '') : '';
    return bay || next ? '<small class="ww-truck">' + bay + (bay && next ? ' ' : '') + next + '</small>' : '';
  }
  function renderJobs() {
    var box = $('wwJobs'); if (!box) return;
    var list = waitingJobs();
    // The step is part of the signature: tag, QC and Location do not change the job status, so a status-only
    // signature kept showing the old step.
    var sig = list.map(function (j) { return j.houseNumber + ':' + j.status + ':' + stepFor({ job: j, receiptComplete: receiptComplete(j), measureLater: isLater(j) }) + ':' + (j.dockBayId && !j.wh3UnloadCompletedAt ? j.dockBayName || j.dockBayId : '') + ':' + (j.nextTrip ? j.nextTrip.unloadByAt : ''); }).join('|');
    if (sig === jobsSig) return;
    jobsSig = sig;
    if (!list.length) { box.innerHTML = '<p class="ww-empty">ยังไม่มี House ที่รอรับเข้า</p>'; return; }
    box.innerHTML = '<p class="ww-list-h">รอรับเข้า ' + list.length + ' House · แตะเพื่อเปิดงาน</p>' + list.map(function (j) {
      var k = STEPS[indexOf(stepFor({ job: j, receiptComplete: receiptComplete(j), measureLater: isLater(j) }))];
      // The job status lags behind tag/QC/Location (they do not change it), so show what is actually done.
      var st = k.key === 'putaway' ? 'ติดแท็กแล้ว' : k.key === 'qa' || (k.key === 'measure' && (j.warehouseLocation || j.locationId) && j.qaVerified !== true) ? 'เก็บเข้า Location แล้ว' : k.key === 'close' || (k.key === 'measure' && j.qaVerified === true) ? 'QC ผ่านแล้ว' : '';
      if (!st) { try { st = jobStatusTh(j.status); } catch (e) { st = j.status || ''; } }
      return '<button type="button" class="ww-card ww-pick" data-ww-house="' + esc(j.houseNumber) + '"><b>' + esc(j.houseNumber) + '</b>' +
        '<small>' + esc(j.customerName || '') + '</small>' + truckLine(j) + '<small>ขั้นต่อไป: ' + esc(k.title) + ' · ' + esc(st) + '</small></button>';
    }).join('');
    box.querySelectorAll('[data-ww-house]').forEach(function (b) {
      // A second tap while the screen changes must not press the next step's button.
      b.addEventListener('click', function () { if (current !== 'scan') return; $('scanHouse').value = b.getAttribute('data-ww-house'); onGo(); });
    });
  }

  function houseCard(j) {
    if (!j) return '';
    var st = ''; try { st = jobStatusTh(j.status); } catch (e) { st = j.status || ''; }
    return '<div class="ww-house"><div><b>' + esc(j.houseNumber) + '</b><br><small>' + esc(j.customerName || '') + '</small></div><small>' + esc(st) + '</small></div>';
  }

  function stepNow(j) {
    var mine = Boolean(j && qa.house === j.houseNumber);
    var key = stepFor({ job: j, receiptComplete: receiptComplete(j), qaApproved: mine && qa.approved, tagged: mine && qa.tagged, measureLater: isLater(j) });
    // "แก้เอกสาร" shows the documents step until they are saved again.
    if (redoDocs && j && redoDocs.house === j.houseNumber && key === 'open' && (j.inboundDocumentCheckedAt || '') === redoDocs.docAt) return 'docs';
    redoDocs = null;
    return key;
  }

  function render() {
    if (!built) return;
    var j = job();
    var known = Boolean(j && qa.house === j.houseNumber);
    if (j && ['measure', 'tag', 'putaway', 'qa'].indexOf(stepFor({ job: j, receiptComplete: receiptComplete(j), qaApproved: known && qa.approved, tagged: known && qa.tagged })) >= 0) loadQa(j, false);
    var key = stepNow(j);
    var idx = indexOf(key), info = STEPS[idx];
    if (key !== current) {
      var moved = Boolean(current); // not on first load: the job menu above stays in view
      current = key;
      why('');
      document.querySelectorAll('#wwBody .ww-step').forEach(function (s) { s.hidden = s.getAttribute('data-step') !== key; });
      $('wwBar').innerHTML = STEPS.map(function (s, i) { return '<i class="' + (i < idx ? 'd' : i === idx ? 'a' : '') + '"></i>'; }).join('');
      $('wwK').textContent = 'ขั้นที่ ' + (idx + 1) + ' จาก ' + STEPS.length;
      $('wwTitle').textContent = j && j.wh3StartAt && key === 'docs' ? 'ตรวจเอกสาร' : info.title;
      $('wwHint').textContent = key === 'scan' && window.Wh3Start && window.Wh3Start.active() ? 'ยิงเลข House หรือ Master ของที่มาถึง แล้วกด เปิดงานนี้' : hintFor(j, info);
      $('wwBackBtn').textContent = key === 'open' ? '← แก้เอกสาร' : '← สแกน House อื่น';
      $('wwBackBtn').style.visibility = key === 'scan' || key === 'done' ? 'hidden' : 'visible';
      // Put-away sends the Track type: keep the one the House already has, so QC approval stays valid.
      if (key === 'putaway' && j && j.trackType && $('trackType')) $('trackType').value = j.trackType;
      // Pallets / cartons start from the confirmed count.
      if (key === 'putaway' && j) {
        // A new House starts clean: the Location and counts typed for the previous House must not carry over.
        var putBox = document.querySelector('#wwBody .ww-step[data-step="putaway"]');
        if (putBox && putBox.dataset.house !== j.houseNumber) {
          putBox.dataset.house = j.houseNumber;
          ['scanLocation', 'inboundPallets', 'inboundBoxes', 'dimensionText'].forEach(function (id) { var e = $(id); if (e) e.value = ''; });
        }
        var got = (j.inboundReceipt && j.inboundReceipt.counts) || {};
        [['inboundPallets', 'PLT'], ['inboundBoxes', 'CTN']].forEach(function (p) { var e = $(p[0]); if (e && (!e.value || e.value === '0') && got[p[1]] != null) e.value = got[p[1]]; });
      }
      if (key === 'scan') { var input = $('scanHouse'); if (input) setTimeout(function () { input.focus(); }, 50); }
      // Bring the step title into view (the scan box and job menu sit above the steps).
      if (moved) showStepTop();
    }
    $('wwHouse').innerHTML = key === 'scan' ? '' : houseCard(j);
    $('wwJobs').hidden = key !== 'scan';
    if (key !== 'scan' && $('wh3StartBox')) $('wh3StartBox').hidden = true;
    if (key === 'scan') renderJobs(); else jobsSig = '';
    var block = key === 'scan' || key === 'done' ? '' : blocker(j, key);
    $('wwBlock').hidden = !block; $('wwBlock').textContent = block ? '⚠ ' + block : '';
    if (key === 'open' && j) {
      var missing = j.inboundDocStatus === 'Missing';
      $('wwOpenInfo').innerHTML = '<div class="ww-card"><b>เอกสาร: ' + (missing ? 'ไม่พบ Invoice / PO' : 'พบ Invoice / PO ✓') + '</b>' +
        (missing ? '<small>ต้องให้ EI ยืนยันเอกสารที่ขาดก่อน แล้วติ๊กช่องด้านล่าง</small>' : '<small>พร้อมเปิดงานรับเข้า</small>') + '</div>';
      $('wwEi').hidden = !missing;
    }
    if (key === 'count' && j) prefillCounts(j);
    if (key === 'inspect' || key === 'putaway') placeWd(key, j);
    if (key === 'measure' && j) drawMeasure(j);
    if (key === 'tag') {
      $('wwTag').innerHTML = '<div class="ww-card"><div class="ww-row"><span>แท็ก</span><b>' + (qa.tagged ? 'ติดแล้ว ✓' + (qa.by ? ' · ' + esc(qa.by) : '') : 'ยังไม่ติดแท็ก') + '</b></div>' +
        '<small>' + (qa.tagged ? 'ติดแท็กแล้ว หน้านี้ไปขั้นเก็บเข้า Location เอง' : 'กดปุ่มด้านล่าง ไปติดแท็กและถ่ายรูปแท็ก แล้วกลับมาเก็บเข้า Location') + '</small></div>';
    }
    if (key === 'qa' && j) {
      $('wwQa').innerHTML = '<div class="ww-card"><div class="ww-row"><span>Location</span><b>' + esc(j.warehouseLocation || j.locationId || '-') + '</b></div>' +
        '<div class="ww-row"><span>แท็ก</span><b>ติดแล้ว ✓' + (qa.by ? ' · ' + esc(qa.by) : '') + '</b></div>' +
        '<div class="ww-row"><span>QC</span><b>' + (qa.approved ? 'ผ่าน ✓' : 'รอ QC ตรวจและปิดงาน') + '</b></div>' +
        '<small>House นี้ขึ้นในรายการรอตรวจของ QC ที่แท็บแท็ก/QC แล้ว QC ตรวจที่ Location แล้วกดปิดงานรับเข้าเอง</small></div>';
    }
    if ((key === 'docs' || key === 'close') && j) renderAttach(j);
    if (key === 'close' && j) { var closeAttach = document.querySelector('#wwBody .ww-step[data-step="close"] .ww-attach'); if (closeAttach) closeAttach.hidden = pickupCovered(j); }
    if (key === 'close' && j) {
      $('wwCloseInfo').innerHTML = '<div class="ww-card"><div class="ww-row"><span>Location</span><b>' + esc(j.warehouseLocation || j.locationId || '-') + '</b></div>' +
        '<div class="ww-row"><span>ยอดรับ</span><b>ยืนยันแล้ว ✓</b></div><div class="ww-row"><span>QC</span><b>ผ่าน ✓</b></div>' +
        '<div class="ww-row"><span>ใบ Cargo Pickup Form</span><b>' + (function () { var r = pickupRows(j), miss = r.filter(function (x) { return !x.count; }).length; return !miss ? 'แนบครบแล้ว ✓' : j.wh3StartAt ? 'ไม่มี (ไม่บังคับ)' : Number(j.inboundEiEvidenceCount || 0) > 0 ? 'ใช้หลักฐาน EI แทน ✓' : r.length > 1 ? 'ยังขาด ' + miss + ' จาก ' + r.length + ' คัน แนบด้านล่าง' : 'ยังไม่แนบ แนบด้านล่าง'; })() + '</b></div></div>';
    }
    if (key === 'done') $('wwDone').innerHTML = j ? '<div class="ww-card"><b>' + esc(j.houseNumber) + ' รับเข้าเสร็จแล้ว ✓</b><small>Location ' + esc(j.warehouseLocation || j.locationId || '-') + '</small></div>' : '';
    // Once put away the next step is QC, which needs the size.
    var canDefer = key === 'measure' && Boolean(j) && !(j.warehouseLocation || j.locationId);
    $('wwSkip').textContent = key === 'tag' ? 'ตรวจสถานะแท็กอีกครั้ง ↻' : canDefer ? 'วัดทีหลัง (ก่อน QC) →' : '';
    $('wwSkip').style.visibility = key === 'tag' || canDefer ? 'visible' : 'hidden';
    var tools = ['qa', 'close', 'done'].indexOf(key) >= 0 && Boolean(j);
    $('wwTools').hidden = !tools;
    var u = user();
    $('wwMoveLoc').hidden = !tools || !(j.warehouseLocation || j.locationId) || !window.MoveTab || !(u && ['Admin', 'Executive', 'WH3_TeamLeader', 'WH_Staff'].indexOf(u.role) >= 0);
    var a = action(key, j), go = $('wwGo');
    go.hidden = !a[0];
    if (a[0]) {
      go.textContent = a[0];
      var target = typeof a[1] === 'string' ? $(a[1]) : null;
      // runAction disables the real button while it saves.
      var real = { scan: 'confirmInboundHouseBtn', docs: 'docCheckBtn', open: 'openInboundBtn', inspect: 'mInspectBtn', putaway: 'twinScanBtn', close: 'closeInboundBtn' }[key];
      var busy = Boolean(real && $(real) && $(real).disabled && key !== 'putaway' && key !== 'close');
      go.disabled = Boolean(block) || Boolean(target && target.disabled) || busy;
      if (key === 'measure' && measureBusy) { busy = true; go.disabled = true; }
      if (busy || (target && target.disabled)) go.textContent = 'กำลังบันทึก…';
    }
  }

  function tick() {
    if (!eligible()) { if (built) location.reload(); return; }
    if (!built) build();
    restore();
    render();
  }
  function start() { tick(); setInterval(tick, 1000); document.addEventListener('change', function () { if (built) render(); }, true); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 700); }); else setTimeout(start, 700);
})(typeof window !== 'undefined' ? window : globalThis);
