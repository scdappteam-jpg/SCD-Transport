'use strict';
// Driver screen, one step at a time: check in, pick a job, drive, pick up, return to WH3, unload, check out.
// It is a guide on top of the existing Pickup form: every step presses the same buttons and saves through
// the same server steps, so data and rules are unchanged. Only the Driver role sees it.
(function (root) {
  var STEPS = [
    { key: 'checkin', title: 'เช็คอินเข้างาน', hint: 'ถ่ายเซลฟี่และเปิด GPS ที่หน้าเช็คอิน เสร็จแล้วระบบพากลับมาหน้านี้เอง' },
    { key: 'pick', title: 'เลือกงานวันนี้', hint: 'แตะงานที่จะไปรับ แล้วกด เริ่มงานนี้' },
    { key: 'depart', title: 'ออกรถไปจุดรับ', hint: 'ตรวจจุดรับ แล้วกด เริ่มออกรถ ระบบบันทึกเวลาและ GPS' },
    { key: 'arrive', title: 'ถึงจุดรับสินค้า', hint: 'ถึงหน้าคลังลูกค้าแล้ว กดปุ่มแล้วถ่ายรูปหน้าคลัง 1 รูป' },
    { key: 'count', title: 'นับสินค้า', hint: 'นับพาเลท / กล่อง / มัด ของแต่ละ House' },
    { key: 'check', title: 'ตรวจสินค้า 10 ข้อ', hint: 'ติ๊กให้ครบทุกข้อ แล้วใส่ชื่อผู้ตรวจและผู้รับของ' },
    { key: 'photos', title: 'ถ่ายรูปหลักฐาน', hint: 'ถ่ายให้ครบ 3 อย่าง: สินค้า, ใบ Cargo, ปิดประตูท้ายรถ' },
    { key: 'confirm', title: 'ยืนยันรับสินค้า', hint: 'ตรวจสรุปด้านล่าง แล้วกดโหลดขึ้นรถ ต่อด้วยยืนยันรับ' },
    { key: 'airport', title: 'ถึงสนามบิน', hint: 'ถ้าแวะสนามบิน กดแล้วถ่ายรูปจุดเข้าเขตสนามบิน ถ้าไม่แวะ กดข้าม', optional: true },
    { key: 'wh3', title: 'ถึง WH3', hint: 'ถึงหน้าคลัง WH3 แล้ว กดแล้วถ่ายรูปรถ' },
    { key: 'release', title: 'แนบใบตรวจปล่อย', hint: 'ได้ใบตรวจปล่อยแล้ว กดแล้วถ่ายรูปหรือแนบไฟล์' },
    { key: 'dock', title: 'เข้าท่าลงสินค้า', hint: 'รอระบบเรียกช่อง แล้วกดในการ์ดทีละปุ่ม: เข้าท่า → เริ่มลง → ลงเสร็จ' },
    { key: 'done', title: 'จบงาน', hint: 'ลงสินค้าเสร็จแล้ว มีงานต่อให้เลือกงานถัดไป หมดงานแล้วเช็คเอาท์' }
  ];
  var AT_PICKUP = ['count', 'check', 'photos'];
  // Steps where the driver may leave the job for another one (before the truck reaches WH3).
  var SWITCHABLE = ['depart', 'arrive', 'count', 'check', 'photos', 'confirm', 'airport', 'wh3'];
  var PICKED = ['PickedUp', 'ReturningWH3', 'AwaitingReleaseDocument', 'WaitingForDock'];

  // Which step the driver is on, worked out from the saved job state plus what is filled in on this phone.
  function stepFor(input) {
    var jobs = input.jobs || [];
    var local = input.local || {};
    if (!input.checkedIn) return 'checkin';
    // The driver put this job on hold to look at another one: show the job list until they pick.
    if (input.browsing) return 'pick';
    if (!input.selection || !input.unlocked || !jobs.length) return 'pick';
    // A next trip stays on the job list until the round before it reaches WH3.
    if (jobs.every(function (j) { return j.nextTripWaiting && !j.routeStartedAt; })) return 'pick';
    var first = jobs[0];
    var route = first.driverRouteStatus || '';
    var status = first.status || '';
    if (jobs.every(function (j) { return j.wh3UnloadCompletedAt; })) return 'done';
    if (route === 'ReleasedForDock' || status === 'WaitingForDock') return 'dock';
    if (route === 'ArrivedWH3' || status === 'AwaitingReleaseDocument') return 'release';
    var allPicked = jobs.every(function (j) { return j.completedAt || PICKED.indexOf(j.status) >= 0; });
    if (allPicked) {
      var remaining = (input.round || []).filter(function (j) { return !j.completedAt && PICKED.indexOf(j.status) < 0; });
      if (remaining.length) return 'pick';
      var atAirport = jobs.every(function (j) { return j.arrivedAirportAt; });
      if (route === 'ReturningWH3' && !atAirport && !local.airportSkipped) return 'airport';
      return 'wh3';
    }
    if (route === 'EnRouteToPickup') return 'arrive';
    if (route !== 'ArrivedAtPickup' && route !== 'Loading' && status !== 'ArrivedAtPickup' && status !== 'Loading') return 'depart';
    for (var i = 0; i < AT_PICKUP.length; i++) if (!local[AT_PICKUP[i]]) return AT_PICKUP[i];
    return 'confirm';
  }

  function started(jobs) {
    return (jobs || []).some(function (j) { return j.driverRouteStatus || j.routeStartedAt || j.checkInAt || j.completedAt; });
  }

  function indexOf(key) {
    for (var i = 0; i < STEPS.length; i++) if (STEPS[i].key === key) return i;
    return 0;
  }

  // Other jobs the driver could switch to: not this selection and not finished.
  // rows: [{value, jobs}] from the job list; round: jobs of the round on the truck now.
  // Returns the row whose every House was issued as the next trip after this round and has not started.
  function findNextTrip(rows, round, current) {
    var batches = {};
    (round || []).forEach(function (j) { if (j && j.batchId) batches[j.batchId] = true; });
    for (var i = 0; i < (rows || []).length; i++) {
      var r = rows[i], js = r.jobs || [];
      if (!r.value || r.value === 'manual' || r.value === current || !js.length) continue;
      if (js.every(function (x) { return x.nextTripAfter && batches[x.nextTripAfter.batchId] && !x.routeStartedAt && x.status !== 'Cancelled'; })) return r;
    }
    return null;
  }
  function switchTargets(rows, current) {
    return (rows || []).filter(function (r) { return r.value && r.value !== 'manual' && r.value !== current && !r.fin; });
  }

  var api = { STEPS: STEPS, SWITCHABLE: SWITCHABLE, stepFor: stepFor, indexOf: indexOf, started: started, switchTargets: switchTargets, findNextTrip: findNextTrip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DriverWizard = api;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // ---------- screen ----------
  var $ = function (id) { return document.getElementById(id); };
  var built = false, current = '', pickSig = '', armed = false, dockTimer = 0, chosen = '';
  var showDone = false, dockNextSig = '';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var user = function () { try { return currentUser(); } catch (e) { return null; } };
  var isDriver = function () { var u = user(); return Boolean(u && u.role === 'Driver'); };
  var selection = function () { return ($('driverJobSelect') || {}).value || ''; };
  var selectedJobs = function () { try { return jobsFromSelection(); } catch (e) { return []; } };
  var roundJobs = function () { try { return pickupRoundJobsForMobile(); } catch (e) { return []; } };
  var storeKey = function () { return 'scdDriverWizard:' + ((user() || {}).id || '') + ':' + selection(); };
  var browseKey = function () { return 'scdDriverWizardBrowse:' + ((user() || {}).id || ''); };
  function browsing() { try { return sessionStorage.getItem(browseKey()) || ''; } catch (e) { return ''; } }
  function setBrowsing(from) { try { if (from) sessionStorage.setItem(browseKey(), from); else sessionStorage.removeItem(browseKey()); } catch (e) {} pickSig = ''; render(); }
  function flags() { try { return JSON.parse(sessionStorage.getItem(storeKey()) || '{}'); } catch (e) { return {}; } }
  function setFlag(name, value) { var f = flags(); if (value) f[name] = true; else delete f[name]; try { sessionStorage.setItem(storeKey(), JSON.stringify(f)); } catch (e) {} render(); }

  function checkedIn() {
    try { var r = attState.currentRecord; return Boolean(r && !r.checkOutTime); } catch (e) { return false; }
  }
  function dayDone() { try { return Boolean(attState.todayDone); } catch (e) { return false; } }
  function hasFiles(id) { var el = $(id); return Boolean(el && el.files && el.files.length); }
  function simulated() { try { return state.simulatedPickupEvidenceHouse === primaryHouseNumber() && isSimulatedPickupEvidenceEligible(); } catch (e) { return false; } }
  function photosReady() { return simulated() || (hasFiles('productImages') && hasFiles('cargoImages') && hasFiles('doorClosedImages')); }
  function checksDone() { return document.querySelectorAll('.pickup-check').length > 0 && document.querySelectorAll('.pickup-check:checked').length === document.querySelectorAll('.pickup-check').length; }
  // Every House row has at least one pallet / carton / bundle counted.
  function unitsCounted() {
    var rows = []; try { rows = pickupRowsFromInputs(); } catch (e) {}
    return rows.length > 0 && rows.every(function (r) { return r.counts && Object.keys(r.counts).length > 0; });
  }
  function namesReady() {
    return ['driverInspectorName', 'driverReceiverName'].every(function (id) { return String(($(id) || {}).value || '').trim() !== ''; });
  }
  // A step at the pickup point counts as done only while its inputs are still filled in (a reload empties photos).
  function localState() {
    var f = flags();
    return {
      count: f.count && unitsCounted(),
      check: f.check && checksDone() && namesReady(),
      photos: f.photos && photosReady(),
      airportSkipped: f.airportSkipped
    };
  }
  // While goods are being counted, checked, photographed or confirmed, the job list must not change underneath.
  api.busyAtPickup = function () { return Boolean(built && isDriver() && AT_PICKUP.concat('confirm').indexOf(currentStep()) >= 0); };
  function currentStep() {
    var sel = selection(), unlocked = false;
    var jobs = selectedJobs();
    try {
      unlocked = Boolean(sel && state.pickupUnlockedSelection === sel);
      // A job already under way (after a reload or from the Home card) reopens where it was.
      if (sel && !unlocked && started(jobs) && !flags().closed) { state.pickupUnlockedSelection = sel; unlocked = true; }
    } catch (e) {}
    return stepFor({ checkedIn: checkedIn(), selection: sel, unlocked: unlocked, jobs: jobs, round: roundJobs(), local: localState(), browsing: Boolean(browsing()) });
  }

  var css = '' +
    'body.dw-on #tab-pickup>:not(#dwRoot):not(#foOutboundLegCard){display:none!important}' +
    // Outbound jobs come first; while a pickup is under way they move below its steps.
    'body.dw-on #tab-pickup.active.dw-underway{display:flex;flex-direction:column}#tab-pickup.dw-underway>#foOutboundLegCard{order:2}' +
    // A Warehouse driver with no pickup job sees only the outbound jobs.
    '#tab-pickup.dw-outbound-only>#dwRoot{display:none}' +
    // iPhone gives date boxes their own minimum width, which pushed them past the card.
    '#dwRoot input[type=date]{-webkit-appearance:none;appearance:none;box-sizing:border-box;width:100%;min-width:0;max-width:100%}' +
    // On the driver's work screen only the steps show: no scan box, job summary or latest-job list above or below them.
    'body.dw-on main>#smartScanCard,body.dw-on main>.hero-card,body.dw-on main>section.mobile-panel:not([id]){display:none!important}' +
    '#dwRoot{padding:4px 0 24px}#dwRoot .dw-bar{display:flex;gap:3px;margin:2px 0 10px}#dwRoot .dw-bar i{flex:1;height:6px;border-radius:3px;background:#e2e8f0}' +
    '#dwRoot .dw-bar i.d{background:#16a34a}#dwRoot .dw-bar i.a{background:#0b4ea2}#dwRoot .dw-k{font-size:14px;color:#64748b}' +
    '#dwRoot .dw-title{font-size:24px;margin:2px 0 4px;color:#0f172a}#dwRoot .dw-hint{margin:0 0 12px;color:#334155;font-size:15px;line-height:1.5}' +
    '#dwRoot .dw-step{display:block}#dwRoot .dw-step[hidden]{display:none}' +
    '#dwRoot .dw-go{width:100%;min-height:58px;margin-top:14px;font-size:19px;font-weight:700;border-radius:14px}' +
    '#dwRoot .dw-go:disabled{opacity:.5}#dwRoot .dw-why{margin:10px 0 0;color:#b45309;font-size:14px}' +
    '#dwRoot .dw-sub{display:flex;justify-content:space-between;gap:8px;margin-top:6px}#dwRoot .dw-sub button{background:none!important;color:#475569!important;box-shadow:none!important;border:0!important;min-height:44px;padding:8px;font-size:15px;width:auto}' +
    '#dwRoot .dw-card.dw-next{border:2px solid #1e40af;background:#eff6ff}#dwRoot .dw-next b{color:#1e3a8a}#dwRoot .dw-next small{display:block;margin-top:4px;line-height:1.6}#dwRoot .dw-next .dw-next-tail{color:#1e3a8a;font-weight:600}' +
    '#dwRoot .dw-card{border:1px solid #cbd5e1;border-radius:14px;padding:12px 14px;margin:8px 0;background:#fff;text-align:left;width:100%;display:block;color:#0f172a}' +
    '#dwRoot button.dw-card{font:inherit;font-size:15px;box-shadow:none}#dwRoot .dw-card.sel{border:2px solid #0b4ea2;background:#eef4fb}#dwRoot .dw-card.fin{opacity:.6}' +
    // New job: amber edge and badge; started: blue badge. Finished jobs hide behind a toggle.
    '#dwRoot .dw-card.new{border-left:6px solid #d97706;background:#fffbeb}#dwRoot .dw-card.new.sel{border:2px solid #0b4ea2;border-left:6px solid #d97706}' +
    '#dwRoot .dw-tag.next{background:#fff;color:#1e40af;border:1px solid #1e40af}#dwRoot .dw-card.wait,#dwRoot .dw-card.wait:disabled{opacity:1!important;color:#0f172a;background:#f1f5f9;border-style:dashed;cursor:default!important}#dwRoot .dw-card.wait small:not(.dw-note):not(.dw-wait){color:#334155}#dwRoot .dw-card .dw-wait{color:#1e40af;font-weight:600}#dwRoot .dw-card .dw-note{color:#7c2d12;background:#fff7ed;border-radius:6px;padding:4px 8px;margin-top:4px;line-height:1.6}#dwRoot .dw-tag.hold{background:#64748b;color:#fff}#dwRoot .dw-switch{display:block;width:100%;min-height:44px;margin-top:10px;background:#fff!important;color:#1d4f9e!important;border:1px solid #b9cbe8!important;border-radius:10px;font-weight:600;box-shadow:none!important}#dwRoot .dw-switch[hidden]{display:none!important}#dwRoot .dw-tag{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:700;vertical-align:middle}#dwRoot .dw-tag.new{background:#d97706;color:#fff}#dwRoot .dw-tag.go{background:#dbeafe;color:#1e40af}#dwRoot .dw-tag.done{background:#dcfce7;color:#166534}' +
    '#dwRoot .dw-done-toggle{display:block;width:100%;min-height:44px;margin:8px 0;border:1px dashed #94a3b8;border-radius:12px;background:#f8fafc;color:#334155;font:inherit;font-weight:600}' +
    '#dwRoot .dw-card b{font-size:17px}#dwRoot .dw-card small{display:block;color:#475569;margin-top:2px}' +
    '#dwRoot .dw-links{display:flex;gap:8px;margin-top:10px}#dwRoot .dw-links a{flex:1;text-align:center;padding:12px;border-radius:12px;background:#eef4fb;color:#0b4ea2;font-weight:600;text-decoration:none}' +
    '#dwRoot details{margin:12px 0;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px}#dwRoot summary{cursor:pointer;color:#334155;min-height:36px;line-height:36px}' +
    '#dwRoot .dw-photo{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin:8px 0}#dwRoot .dw-photo>b{display:block;margin-bottom:6px}#dwRoot .dw-photo.ok>b::after{content:" ✓";color:#16a34a}' +
    '#dwRoot .dw-sum{list-style:none;padding:0;margin:0}#dwRoot .dw-sum li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #f1f5f9}#dwRoot .dw-sum li span{color:#64748b}' +
    '#dwRoot .dw-note{background:#fef3c7;color:#92400e;border-radius:12px;padding:10px 12px;margin:8px 0}';

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  // Move an existing control (and the camera box LivePhoto put after it) into a step. Its handlers come along.
  function take(box, id, label) {
    var node = typeof id === 'string' ? $(id) : id;
    if (!node) return;
    if (label) box.appendChild(el('label', { for: node.id || '' }, esc(label)));
    var after = node.nextElementSibling;
    box.appendChild(node);
    if (after && after.classList && after.classList.contains('live-photo-box')) box.appendChild(after);
  }

  function build() {
    var panel = $('tab-pickup');
    if (!panel || built) return;
    built = true;
    var style = el('style', { id: 'dwStyle' }); style.textContent = css; document.head.appendChild(style);
    var rootEl = el('div', { id: 'dwRoot' });
    rootEl.innerHTML = '<div class="dw-bar" id="dwBar"></div><div class="dw-k" id="dwK"></div><h2 class="dw-title" id="dwTitle"></h2>' +
      '<p class="dw-hint" id="dwHint"></p><div id="dwBody"></div><p class="dw-why" id="dwWhy" hidden></p>' +
      '<button type="button" class="dw-go" id="dwGo"></button><div class="dw-sub"><button type="button" id="dwBack">← ย้อนกลับ</button><button type="button" id="dwSkip"></button></div><button type="button" class="dw-switch" id="dwSwitch" hidden>⇄ สลับไปงานอื่น</button>';
    var leg = $('foOutboundLegCard');
    panel.insertBefore(rootEl, leg && leg.parentNode === panel ? leg.nextSibling : panel.firstChild);
    var body = $('dwBody');
    var step = function (key) { var s = el('div', { class: 'dw-step', 'data-step': key, hidden: '' }); body.appendChild(s); return s; };

    step('checkin').innerHTML = '<div class="dw-card"><b>ยังไม่ได้เช็คอินเข้างาน</b><small>ต้องเช็คอินก่อนเริ่มงานทุกวัน</small></div>';

    var pick = step('pick');
    pick.appendChild(el('div', { id: 'dwPickNote', class: 'dw-note', hidden: '' }));
    take(pick, 'driverPickupDate', 'วันที่รับสินค้า');
    take(pick, 'driverJobSearch');
    take(pick, 'driverJobSelect');
    $('driverJobSelect').hidden = true;
    pick.appendChild(el('div', { id: 'dwJobs' }));
    take(pick, 'driverCsHandoff');
    take(pick, 'driverFlowNotice');

    var depart = step('depart');
    depart.appendChild(el('div', { id: 'dwPlace' }));
    var more = el('details', {}, '<summary>แก้ไขข้อมูลงาน / ทะเบียนรถ</summary>');
    take(more, 'driverPickupCase', 'ประเภทงาน');
    take(more, 'driverCustomerName', 'ลูกค้า');
    take(more, 'driverVehiclePlate', 'ทะเบียนรถ');
    take(more, 'driverStartPlace', 'สถานที่เริ่มต้น');
    depart.appendChild(more);

    var arrive = step('arrive');
    arrive.appendChild(el('div', { id: 'dwArrivePlace' }));

    var count = step('count');
    take(count, 'driverGroupSummary');
    take(count, 'driverSplitNotice');
    var addBtn = $('addDriverPickupItem');
    if (addBtn) take(count, addBtn.closest('.field-head'));
    take(count, 'driverPickupItemRows');
    take(count, 'pickupCountMismatch');

    var check = step('check');
    take(check, document.querySelector('#tab-pickup .checklist-card'));
    take(check, document.querySelector('#tab-pickup .route-note'));
    take(check, 'driverInspectorName', 'ชื่อผู้ตรวจสอบ');
    take(check, 'driverReceiverName', 'ชื่อผู้รับของ');

    var photos = step('photos');
    [['productImages', '1. รูปสินค้า'], ['cargoImages', '2. รูปใบ Cargo ที่เซ็นแล้ว'], ['doorClosedImages', '3. รูปปิดประตูท้ายรถ']].forEach(function (p) {
      var card = el('div', { class: 'dw-photo', 'data-photo': p[0] }, '<b>' + p[1] + '</b>');
      take(card, p[0]);
      photos.appendChild(card);
    });
    take(photos, 'simulatePickupEvidenceBtn');
    take(photos, 'simulatePickupEvidenceHint');

    var confirm = step('confirm');
    confirm.appendChild(el('ul', { class: 'dw-sum', id: 'dwSummary' }));
    // The real buttons stay in the page (hidden) so their checks and confirm sheets still run.
    var keep = el('div', { hidden: '' });
    ['loadCargoBtn', 'completePickupBtn', 'startPickupRouteBtn', 'checkInBtn', 'arriveAirportBtn', 'arriveWh3Btn', 'releaseDocumentBtn', 'openPickupWorkflowBtn', 'driverReturnActions'].forEach(function (id) { take(keep, id); });
    confirm.appendChild(keep);

    step('airport').appendChild(el('div', { id: 'dwRoundAirport' }));
    step('wh3').appendChild(el('div', { id: 'dwRoundWh3' }));
    step('release').innerHTML = '<div class="dw-card"><b>ถึง WH3 แล้ว</b><small>ระบบรอใบตรวจปล่อยของทุก House ในรอบรถนี้</small></div>';
    var dock = step('dock');
    take(dock, 'foDockCard');
    dock.appendChild(el('div', { id: 'dwDockWait', class: 'dw-card' }, '<b>รอระบบเรียกช่องเทียบท่า</b><small>เมื่อได้ช่องแล้ว ปุ่มจะขึ้นในการ์ดนี้</small>'));
    dock.appendChild(el('div', { id: 'dwDockNext' }));
    step('done').appendChild(el('div', { id: 'dwDone' }));

    // KPI pause stays available while at the customer, folded away.
    var pause = document.querySelector('#tab-pickup .pause-card');
    if (pause) {
      var pd = el('details', { id: 'dwPause' }, '<summary>ต้องรอที่จุดรับ? หยุดเวลา KPI</summary>');
      pd.appendChild(pause);
      rootEl.appendChild(pd);
    }

    // "Saved" pop-ups would need an extra tap on every step; the next step showing is the confirmation.
    // Problems still open the pop-up.
    var SAVED = ['ถึงจุดรับสินค้าแล้ว', 'โหลดสินค้าขึ้นรถแล้ว', 'รับสินค้าจุดนี้แล้ว', 'รับสินค้าครบทั้งรอบรถแล้ว', 'ถึงสนามบินแล้ว', 'ถึง WH3 แล้ว', 'ได้รับใบตรวจปล่อยครบแล้ว'];
    if (typeof window.showMobileActionModal === 'function') {
      var showModal = window.showMobileActionModal;
      window.showMobileActionModal = function (title) {
        if (SAVED.indexOf(title) >= 0 && document.body.classList.contains('dw-on')) { try { toast(title + ' ✓'); } catch (e) {} return; }
        return showModal.apply(this, arguments);
      };
    }
    $('dwGo').addEventListener('click', onGo);
    $('dwBack').addEventListener('click', onBack);
    $('dwSkip').addEventListener('click', onSkip);
    $('dwSwitch').addEventListener('click', onSwitch);
    document.body.classList.add('dw-on');
  }

  function job() { return selectedJobs()[0] || null; }
  // "1 PLT / 70 CTN" when the packing is confirmed, else "14 ชิ้น".
  function packing(j) {
    var counts = Object.keys(j.packageCounts || {}).filter(function (u) { return Number(j.packageCounts[u]) > 0; });
    if (counts.length) return counts.map(function (u) { return j.packageCounts[u] + ' ' + u; }).join(' / ');
    return j.pieceCount ? j.pieceCount + ' ชิ้น' : '';
  }
  function placeCard(j) {
    if (!j) return '';
    var where = j.pickupLocation || j.pickupAddress || j.customerAddress || '';
    var phone = j.pickupPhone || j.customerPhone || '';
    var houses = selectedJobs().map(function (x) { return x.houseNumber; }).filter(Boolean);
    var html = '<div class="dw-card"><b>' + esc(j.customerName || '-') + '</b>' +
      '<small>' + esc(where || 'ไม่มีที่อยู่จุดรับในใบงาน') + '</small>' +
      '<small>House: ' + esc(houses.join(', ')) + (packing(j) ? ' · ' + esc(packing(j)) : '') + '</small>' +
      noteLine(j);
    var links = '';
    if (where) links += '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(where) + '" target="_blank" rel="noopener">นำทาง</a>';
    if (phone) links += '<a href="tel:' + esc(String(phone).replace(/[^0-9+]/g, '')) + '">โทรหาลูกค้า</a>';
    return html + (links ? '<div class="dw-links">' + links + '</div>' : '') + '</div>';
  }

  function noteLine(j) {
    return j && j.driverNote ? '<small class="dw-note">หมายเหตุจาก CS: ' + esc(j.driverNote) + '</small>' : '';
  }

  // The next trip CS set to follow this round (same truck), while it has not started yet.
  function nextTrip() {
    var select = $('driverJobSelect');
    if (!select) return null;
    var rows = Array.prototype.map.call(select.options, function (o) { var js = []; try { if (o.value && o.value !== 'manual') js = jobsFromSelection(o.value); } catch (e) {} return { value: o.value, jobs: js }; });
    return findNextTrip(rows, selectedJobs().concat(roundJobs()), select.value);
  }
  function nextTripHtml(t, tail) {
    if (!t) return '';
    var j = t.jobs[0] || {};
    var where = [j.pickupLocation, j.flightNo ? 'เที่ยวบิน ' + j.flightNo : ''].filter(Boolean).join(' · ');
    return '<div class="dw-card dw-next"><b>มีเที่ยวต่อ: ' + esc(t.jobs.map(function (x) { return x.houseNumber; }).join(', ')) + '</b>' +
      (where ? '<small>' + esc(where) + '</small>' : '') + noteLine(j) + '<small class="dw-next-tail">' + tail + '</small></div>';
  }

  function renderJobs() {
    var select = $('driverJobSelect'), box = $('dwJobs');
    if (!select || !box) return;
    var options = Array.prototype.filter.call(select.options, function (o) { return o.value && o.value !== 'manual'; });
    if (!options.length) { box.innerHTML = '<div class="dw-card"><b>ยังไม่มีงานที่มอบหมาย</b><small>งานจะขึ้นเองหลัง Transport ออกใบ Cargo แล้ว ลองเปลี่ยนวันที่หรือรอสักครู่</small></div>'; return; }
    var rows = options.map(function (o) {
      var js = []; try { js = jobsFromSelection(o.value); } catch (e) {}
      var j = js[0] || {};
      var fin = js.length && js.every(function (x) { try { return mobileJobCompleted(x); } catch (e) { return false; } });
      // New = the driver has not started any House of this job yet (no route start, check-in or loading).
      var fresh = !fin && js.length && js.every(function (x) { return !x.routeStartedAt && !x.checkInAt && !x.arrivedAtPickupAt && !x.loadedAt && !x.completedAt; });
      // Next trip = issued to follow a round still on the road; it opens once that round reaches WH3.
      var wait = !fin && js.length && js.every(function (x) { return x.nextTripWaiting && !x.routeStartedAt; });
      // Picked up = loaded and confirmed at this stop; the goods ride on the truck to WH3.
      var picked = !fin && js.length && js.every(function (x) { return x.completedAt || PICKED.indexOf(x.status) >= 0; });
      return { o: o, j: j, n: js.length, fin: fin, fresh: fresh && !wait, wait: Boolean(wait), picked: Boolean(picked) };
    }).sort(function (a, b) { return a.fin - b.fin || a.picked - b.picked || a.wait - b.wait || b.fresh - a.fresh; });
    // Redraw only when the jobs, their state (new / started / finished), the selection or the toggle change.
    var sig = rows.map(function (r) { return r.o.value + ':' + (r.fin ? 'f' : r.picked ? 'p' : r.wait ? 'w' : r.fresh ? 'n' : 'g'); }).join('|') + '#' + select.value + '#' + showDone + '#' + browsing();
    if (sig === pickSig) return;
    pickSig = sig;
    var doneCount = rows.filter(function (r) { return r.fin; }).length;
    // Finished jobs stay hidden unless asked for (or the one already selected).
    var shown = rows.filter(function (r) { return !r.fin || showDone || r.o.value === select.value; });
    box.innerHTML = (shown.length ? '' : '<div class="dw-card"><b>ไม่มีงานค้าง</b><small>งานทั้งหมดเสร็จแล้ว</small></div>') + shown.map(function (r) {
      var title = r.n > 1 ? 'รับที่เดียวกัน ' + r.n + ' House' : esc(r.j.houseNumber || r.o.textContent);
      var paused = !r.fin && !r.fresh && r.o.value === browsing();
      if (r.wait) return '<button type="button" class="dw-card wait" disabled aria-disabled="true">' +
        '<b>' + title + '</b><span class="dw-tag next">เที่ยวถัดไป</span>' +
        '<small>' + esc(r.j.customerName || '') + '</small>' +
        '<small>' + esc(r.j.pickupLocation || r.j.pickupAddress || '') + (r.j.flightNo ? ' · เที่ยวบิน ' + esc(r.j.flightNo) : '') + '</small>' +
        noteLine(r.j) + '<small class="dw-wait">ขนของรอบแรกลงที่ WH3 ให้เสร็จก่อน แล้วงานนี้จะเริ่มได้</small></button>';
      var tag = r.fresh ? '<span class="dw-tag new">งานใหม่</span>' : r.picked ? '<span class="dw-tag done">รับแล้ว · อยู่บนรถ</span>' : paused ? '<span class="dw-tag hold">พักไว้</span>' : !r.fin ? '<span class="dw-tag go">กำลังทำ</span>' : '';
      return '<button type="button" class="dw-card' + (r.o.value === select.value ? ' sel' : '') + (r.fin ? ' fin' : '') + (r.fresh ? ' new' : '') + '" data-dw-job="' + esc(r.o.value) + '">' +
        '<b>' + title + '</b>' + tag + '<small>' + esc(r.j.customerName || '') + '</small>' +
        '<small>' + esc(r.j.pickupLocation || r.j.pickupAddress || '') + (r.j.flightNo ? ' · เที่ยวบิน ' + esc(r.j.flightNo) : '') + '</small>' +
        (r.fin ? '' : noteLine(r.j)) +
        (r.fin ? '<small>เสร็จแล้ว</small>' : '') + '</button>';
    }).join('') + (doneCount ? '<button type="button" class="dw-done-toggle" id="dwDoneToggle">' + (showDone ? 'ซ่อนงานที่เสร็จแล้ว' : 'แสดงงานที่เสร็จแล้ว (' + doneCount + ')') + '</button>' : '');
    var toggle = $('dwDoneToggle');
    if (toggle) toggle.addEventListener('click', function () { showDone = !showDone; pickSig = ''; renderJobs(); });
    box.querySelectorAll('[data-dw-job]').forEach(function (b) {
      b.addEventListener('click', function () {
        select.value = b.getAttribute('data-dw-job');
        select.dispatchEvent(new Event('change', { bubbles: true }));
        try { sessionStorage.removeItem(browseKey()); } catch (e) {}
        pickSig = '';
        render();
      });
    });
  }

  function summary() {
    var items = [];
    var j = job() || {};
    var count = function (id) { var e = $(id); return e && e.files ? e.files.length : 0; };
    items.push(['House', selectedJobs().map(function (x) { return x.houseNumber; }).join(', ')]);
    items.push(['ลูกค้า', ($('driverCustomerName') || {}).value || j.customerName || '-']);
    var rows = []; try { rows = pickupRowsFromInputs(); } catch (e) {}
    items.push(['จำนวน', rows.map(function (r) { var t = ''; try { t = pickupUnitLabel(r.counts); } catch (e) {} return r.houseNumber + ': ' + (t || '-'); }).join(' · ') || '-']);
    items.push(['ตรวจ 10 ข้อ', document.querySelectorAll('.pickup-check:checked').length + '/' + document.querySelectorAll('.pickup-check').length]);
    items.push(['รูป', simulated() ? 'ข้อมูลจำลอง SIT' : 'สินค้า ' + count('productImages') + ' · ใบ Cargo ' + count('cargoImages') + ' · ปิดประตู ' + count('doorClosedImages')]);
    items.push(['ผู้ตรวจ / ผู้รับ', (($('driverInspectorName') || {}).value || '-') + ' / ' + (($('driverReceiverName') || {}).value || '-')]);
    var loaded = false; try { loaded = Boolean(state.cargoLoaded); } catch (e) {}
    items.push(['โหลดขึ้นรถ', loaded ? 'โหลดแล้ว ✓' : 'ยังไม่โหลด']);
    $('dwSummary').innerHTML = items.map(function (i) { return '<li><span>' + esc(i[0]) + '</span><b>' + esc(i[1]) + '</b></li>'; }).join('');
  }

  // What the big button does on each step: [label, target button id or handler].
  function action(key) {
    var loaded = false; try { loaded = Boolean(state.cargoLoaded); } catch (e) {}
    switch (key) {
      case 'checkin': return dayDone() ? [null] : ['ไปหน้าเช็คอิน', function () { showTab('attendance'); }];
      case 'pick': return browsing() ? ['← กลับไปทำงานที่พักไว้', function () { setBrowsing(''); }] : ['เริ่มงานนี้', 'openPickupWorkflowBtn'];
      case 'depart': return ['เริ่มออกรถ', 'startPickupRouteBtn'];
      case 'arrive': return ['📷 ถึงจุดรับแล้ว · ถ่ายรูป', 'checkInBtn'];
      case 'count': return ['จำนวนถูกต้อง ไปต่อ →', function () { try { syncPickupItemsText(); } catch (e) {}
        if (!String(($('driverPickupItems') || {}).value || '').trim()) return why('ต้องมีรายการ House อย่างน้อย 1 แถว');
        if (!unitsCounted()) return why('กรอกจำนวน พาเลท / กล่อง / มัด ให้ครบทุก House');
        var mismatch = []; try { mismatch = pickupCountMismatches(); } catch (e) {}
        if (mismatch.length && String(($('pickupCountMismatchReason') || {}).value || '').trim().length < 3) return why('จำนวนไม่ตรงแผน กรอกเหตุผลก่อน');
        setFlag('count', true); }];
      case 'check': return ['ตรวจครบแล้ว ไปต่อ →', function () {
        if (!checksDone()) return why('ติ๊กให้ครบทุกข้อก่อน');
        if (!namesReady()) return why('ใส่ชื่อผู้ตรวจและผู้รับของให้ครบ');
        setFlag('check', true); }];
      case 'photos': return ['ถ่ายครบแล้ว ไปต่อ →', function () { if (!photosReady()) return why('ถ่ายรูปให้ครบทั้ง 3 อย่างก่อน'); setFlag('photos', true); }];
      case 'confirm': return loaded ? ['✓ ยืนยันรับสินค้าแล้ว', 'completePickupBtn'] : ['โหลดสินค้าขึ้นรถ', 'loadCargoBtn'];
      case 'airport': return ['📷 ถึงสนามบินแล้ว · ถ่ายรูป', 'arriveAirportBtn'];
      case 'wh3': return ['📷 ถึง WH3 แล้ว · ถ่ายรูป', 'arriveWh3Btn'];
      case 'release': return ['แนบใบตรวจปล่อย', 'releaseDocumentBtn'];
      case 'dock': return [null];
      case 'done': {
        var t = nextTrip();
        if (t) return ['ไปเที่ยวต่อ ' + t.jobs.map(function (x) { return x.houseNumber; }).join(', ') + ' →', function () { openNextTrip(t.value); }];
        return ['เช็คเอาท์ออกงาน', function () { showTab('attendance'); }];
      }
    }
    return [null];
  }
  function why(text) { var w = $('dwWhy'); w.textContent = text; w.hidden = !text; }

  function onGo() {
    why('');
    var a = action(current)[1];
    if (typeof a === 'function') return a();
    var target = a && $(a);
    if (target && !target.disabled) target.click();
  }
  function onBack() {
    why('');
    var i = AT_PICKUP.indexOf(current);
    if (current === 'confirm') return setFlag('photos', false);
    if (i > 0) return setFlag(AT_PICKUP[i - 1], false);
    if (current === 'depart') { try { state.pickupUnlockedSelection = ''; renderPickupGuide(); } catch (e) {} render(); }
  }
  function switchRows() {
    var select = $('driverJobSelect');
    if (!select) return [];
    return Array.prototype.map.call(select.options, function (o) {
      var js = []; try { js = jobsFromSelection(o.value); } catch (e) {}
      var fin = js.length && js.every(function (x) { try { return mobileJobCompleted(x); } catch (e) { return false; } });
      return { value: o.value, fin: fin };
    });
  }
  function onSwitch() {
    why('');
    if (!switchTargets(switchRows(), selection()).length) return why('ไม่มีงานอื่นที่ยังไม่เสร็จ');
    var info = STEPS[indexOf(current)] || {};
    var house = selectedJobs().map(function (x) { return x.houseNumber; }).join(', ');
    if (!window.confirm('พักงาน ' + house + ' ไว้ก่อน แล้วเลือกงานอื่น?\n\nงานนี้จะค้างที่ขั้น "' + (info.title || '') + '" ข้อมูลที่บันทึกแล้วไม่หาย กลับมาทำต่อได้โดยแตะงานนี้ในรายการ')) return;
    setBrowsing(selection());
  }
  function onSkip() {
    why('');
    if (current === 'airport') return setFlag('airportSkipped', true);
    if (current === 'done') closeAndSelect('');
  }
  // Close the finished round (it is not reopened by itself again) and select the next job, or none.
  function closeAndSelect(value) {
    setFlag('closed', true);
    var select = $('driverJobSelect');
    try { state.pickupUnlockedSelection = ''; } catch (e) {}
    if (select) { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })); }
    pickSig = '';
    render();
  }
  // From the finish screen straight to the next trip: it is selected on the job list, ready for "เริ่มงานนี้".
  function openNextTrip(value) { closeAndSelect(value); }

  function openPickups() { try { return visibleDriverJobs(true).some(function (j) { return !mobileJobCompleted(j); }); } catch (e) { return true; } }
  function render() {
    if (!built) return;
    var key = currentStep();
    var idx = indexOf(key), info = STEPS[idx];
    if (key !== current) {
      current = key;
      why('');
      document.querySelectorAll('#dwBody .dw-step').forEach(function (s) { s.hidden = s.getAttribute('data-step') !== key; });
      $('dwBar').innerHTML = STEPS.map(function (s, i) { return '<i class="' + (i < idx ? 'd' : i === idx ? 'a' : '') + '"></i>'; }).join('');
      $('dwK').textContent = 'ขั้นที่ ' + (idx + 1) + ' จาก ' + STEPS.length;
      $('dwTitle').textContent = info.title;
      $('dwHint').textContent = info.hint;
      $('dwBack').style.visibility = (AT_PICKUP.indexOf(key) > 0 || key === 'confirm' || key === 'depart') ? 'visible' : 'hidden';
      var skip = key === 'airport' ? 'ไม่ได้แวะสนามบิน ข้าม →' : key === 'done' ? 'เลือกงานต่อไป →' : '';
      $('dwSkip').textContent = skip;
      $('dwSkip').style.visibility = skip ? 'visible' : 'hidden';
      if ($('dwPause')) $('dwPause').hidden = ['arrive', 'count', 'check', 'photos', 'confirm'].indexOf(key) < 0;
      if (key === 'depart') $('dwPlace').innerHTML = placeCard(job());
      if (key === 'arrive') $('dwArrivePlace').innerHTML = placeCard(job());
      if (key === 'done') $('dwDone').innerHTML = '<div class="dw-card"><b>งานรอบนี้เสร็จแล้ว ✓</b><small>House: ' + esc(selectedJobs().map(function (x) { return x.houseNumber; }).join(', ')) + '</small></div>' +
        nextTripHtml(nextTrip(), 'กดปุ่มด้านล่างเพื่อไปเที่ยวต่อ ยังไม่ต้องเช็คเอาท์');
      clearInterval(dockTimer);
      if (key === 'dock') { try { renderMDock(); } catch (e) {} dockTimer = setInterval(function () { try { renderMDock(); } catch (e) {} }, 20000); }
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
    }
    var panel = $('tab-pickup');
    panel.classList.toggle('dw-underway', ['checkin', 'pick', 'done'].indexOf(key) < 0);
    panel.classList.toggle('dw-outbound-only', key === 'pick' && (user() || {}).driverGroup === 'Warehouse' && !browsing() && !openPickups());
    var sw = $('dwSwitch');
    if (sw) sw.hidden = SWITCHABLE.indexOf(key) < 0 || !switchTargets(switchRows(), selection()).length;
    if (key === 'pick') {
      renderJobs();
      var remaining = roundJobs().filter(function (j) { return !j.completedAt && PICKED.indexOf(j.status) < 0; });
      var doneHere = selectedJobs().length && selectedJobs().every(function (j) { return j.completedAt || PICKED.indexOf(j.status) >= 0; });
      var note = $('dwPickNote');
      note.hidden = !(doneHere && remaining.length);
      note.textContent = 'รับจุดนี้แล้ว ยังเหลือ ' + remaining.length + ' House ในรอบรถ เลือกจุดรับถัดไป';
      if (browsing()) {
        note.hidden = false;
        note.textContent = 'พักงาน ' + selectedJobs().map(function (x) { return x.houseNumber; }).join(', ') + ' ไว้แล้ว แตะงานที่จะทำต่อ หรือกดปุ่มด้านล่างเพื่อกลับไปงานเดิม';
      }
    }
    if (key === 'checkin') {
      var card = document.querySelector('#dwBody [data-step="checkin"] .dw-card');
      if (card) card.innerHTML = dayDone() ? '<b>เช็คเอาต์แล้ว ลงเวลาครบแล้ววันนี้ ✓</b><small>พรุ่งนี้เช็คอินแล้วเริ่มงานได้ตามปกติ</small>' : '<b>ยังไม่ได้เช็คอินเข้างาน</b><small>ต้องเช็คอินก่อนเริ่มงานทุกวัน</small>';
      $('dwHint').textContent = dayDone() ? '' : STEPS[0].hint;
    }
    if (key === 'confirm') summary();
    if (key === 'photos') document.querySelectorAll('#dwBody .dw-photo').forEach(function (c) { c.classList.toggle('ok', simulated() || hasFiles(c.getAttribute('data-photo'))); });
    if (key === 'dock') {
      $('dwDockWait').hidden = !($('foDockCard') || {}).hidden;
      var nextHtml = nextTripHtml(nextTrip(), 'ลงสินค้าเสร็จแล้วอย่าเพิ่งเช็คเอาท์ ไปเที่ยวต่อได้ทันที');
      if (dockNextSig !== nextHtml) { dockNextSig = nextHtml; $('dwDockNext').innerHTML = nextHtml; }
    }
    var a = action(key), go = $('dwGo');
    go.hidden = !a[0];
    if (a[0]) {
      go.textContent = a[0];
      var target = typeof a[1] === 'string' ? $(a[1]) : null;
      var blocked = Boolean(target && (target.disabled || target.scdBusy));
      if (key === 'pick') blocked = !browsing() && (!selection() || selection() === 'manual');
      if (key === 'check') blocked = !checksDone();
      if (key === 'photos') blocked = !photosReady();
      go.disabled = blocked;
      if (target && target.scdBusy) go.textContent = 'กำลังบันทึก…';
    }
  }

  // After the driver presses check-in, they are taken straight to the work steps (once).
  // Opening the page already checked in (for example scanning the QR to check out) stays put.
  function followCheckin() {
    if (!checkedIn()) return;
    var active = document.querySelector('.mobile-panel.active');
    if (armed && active && active.id === 'tab-attendance') {
      armed = false;
      try { showTab('pickup'); } catch (e) {}
    } else if (active && active.id !== 'tab-attendance') armed = false;
  }

  function tick() {
    if (!isDriver()) { if (built) location.reload(); return; }
    if (!built) build();
    followCheckin();
    render();
  }
  document.addEventListener('click', function (event) {
    if (event.target && event.target.closest && event.target.closest('#attCheckinBtn') && !checkedIn()) armed = true;
  }, true);
  function start() { tick(); setInterval(tick, 1000); document.addEventListener('change', function () { if (built) render(); }, true); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 700); }); else setTimeout(start, 700);
})(typeof window !== 'undefined' ? window : globalThis);
