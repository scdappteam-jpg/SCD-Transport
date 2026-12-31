'use strict';
// Outbound (WH3 → Terminal), one step at a time like the driver and WH3 receive screens.
// Several people work one House: WH3 finds and picks, attaches the paper EI signed, the WH3 lead books the
// AOT queue, the WH3 lead or Admin approves it, Terminal unloads, weighs, X-Rays and closes. Each step shows
// whose turn it is; anyone else sees "รอ …" and nothing to press. It is a guide on top of the
// existing form: every step presses the same buttons and saves through the same server steps.
// "เมนูเต็ม" switches back to the old form.
(function (root) {
  var WH = ['Admin', 'Executive', 'WH3_TeamLeader', 'WH_Staff'];
  var TERMINAL = ['Admin', 'Executive', 'Terminal'];
  var STEPS = [
    { key: 'scan', title: 'สแกน House', hint: 'ยิงบาร์โค้ด หรือกดสแกนด้วยกล้อง หรือแตะงานในรายการ', roles: null },
    { key: 'locate', title: 'หาสินค้าที่ Location', hint: 'ไปที่ Location ตามด้านล่าง แล้วยิงป้าย House ที่ตัวสินค้า', roles: WH, who: 'พนักงาน WH3', stage: 'outbound_locate' },
    { key: 'pick', title: 'เบิกสินค้าออกจากคลัง', hint: 'ถ่ายรูปเอกสารขาออก ใส่หมายเหตุ Cargo Transfer / Permit ถ้ามี แล้วกดเบิก', roles: WH, who: 'พนักงาน WH3', stage: 'outbound_picking' },
    { key: 'ei', title: 'แนบเอกสาร EI เซ็น', hint: 'ถ่ายรูปเอกสารที่ EI เซ็นแล้ว แนบ แล้วกดยืนยัน', roles: ['Admin', 'Executive', 'EI_Customer', 'WH3_TeamLeader', 'WH_Staff'], who: 'EI หรือ WH3 (แนบเอกสารที่ EI เซ็น)', stage: 'outbound_picking' },
    { key: 'wh3docs', title: 'เอกสารตัวจริงก่อนออก WH3', hint: 'เลือก Terminal ปลายทาง ติ๊กใบ Permit และ Lithium (ถ้ามี) แล้วกดยืนยัน', roles: WH, who: 'พนักงาน WH3', stage: 'outbound_delivery' },
    { key: 'book', title: 'จองคิว AOT', hint: 'จองคิวในระบบ AOT (EZ Queue) แล้วเลือกคนขับ Warehouse และใส่ทะเบียนรถ งานจะขึ้นในมือถือคนขับคนนั้น', roles: ['Admin', 'Executive', 'WH3_TeamLeader', 'Team_Transport'], who: 'หัวหน้า WH3 หรือทีมขนส่ง', stage: 'outbound_delivery' },
    { key: 'approve', title: 'อนุมัติคิว', hint: 'ตรวจทะเบียนรถและปลายทาง แล้วกดอนุมัติคิว', roles: ['Admin', 'Executive', 'WH3_TeamLeader'], who: 'หัวหน้า WH3 หรือแอดมิน', stage: 'outbound_delivery' },
    { key: 'oqc', title: 'QC ขาออก ก่อนขึ้นรถ', hint: 'ยิงป้าย House ที่ตัวสินค้า นับชิ้น ถ่ายรูป แล้วกดผ่าน ถ้ามีปัญหาเปิด "ไม่ผ่าน"', roles: WH, who: 'พนักงาน WH ที่ไม่ได้ทำขาเข้าของ House นี้', stage: 'outbound_delivery' },
    { key: 'load', title: 'โหลดขึ้นรถ ออกจาก WH3', hint: 'กดเริ่มโหลดตอนเริ่มขึ้นของ เมื่อโหลดเสร็จถ่ายรูปท้ายรถก่อนปิด แล้วกดออกจาก WH3', roles: WH.concat(['Terminal', 'Team_Transport']), who: 'พนักงาน WH3', stage: 'outbound_delivery' },
    { key: 'arrive', title: 'รับคิวและถึง Terminal', hint: 'กดเมื่อได้รับคิว Terminal แล้ว และกดอีกครั้งเมื่อรถถึง Terminal', roles: TERMINAL, who: 'ทีม Terminal', stage: 'outbound_delivery' },
    { key: 'tdocs', title: 'ตรวจเอกสาร Terminal', hint: 'ติ๊กใบ Cargo, Permit และ Lithium (ถ้ามี) แล้วกดตรวจ', roles: TERMINAL.concat(['WH3_TeamLeader', 'WH_Staff', 'Check_House']), who: 'ทีม Terminal หรือ Check House', stage: 'outbound_terminal' },
    { key: 'weigh', title: 'ลงสินค้า ชั่งและวัด', hint: 'กดเริ่มลงสินค้า เมื่อลงเสร็จใส่น้ำหนักและขนาด แล้วกดบันทึก', roles: TERMINAL, who: 'ทีม Terminal', stage: 'outbound_terminal' },
    { key: 'xray', title: 'ผล X-Ray', hint: 'เลือกผลตรวจ X-Ray ของ House นี้', roles: TERMINAL, who: 'ทีม Terminal', stage: 'outbound_terminal' },
    { key: 'inspect', title: 'ค่าเปิดตรวจ', hint: 'ตอบครั้งเดียวต่อ Master ถ้ามีเปิดตรวจ ใส่จำนวนพาเลทและราคาต่อพาเลท ระบบคูณและส่งยอดให้บัญชีเอง', roles: TERMINAL, who: 'ทีม Terminal', stage: 'outbound_close' },
    { key: 'close', title: 'Loading Detail และปิดงาน', hint: 'ใส่เลข ULD / Pallet ถ่ายรูปพาเลท แนบ Loading Detail 2 ใบ แล้วกดปิดงาน', roles: TERMINAL, who: 'ทีม Terminal', stage: 'outbound_close' },
    { key: 'done', title: 'ส่งออกเสร็จแล้ว', hint: 'สแกน House ถัดไปได้เลย', roles: null }
  ];
  // Goods the Terminal rejected go back to WH3 in three steps of their own (terminal-reject.cjs).
  var REJECT_STEPS = [
    { key: 'rprint', title: 'พิมพ์เอกสาร Reject', hint: 'เปิดเอกสารแล้วพิมพ์ เลือกคนขับ แล้วให้คนขับถือไปที่ Terminal', roles: WH, who: 'พนักงาน WH3' },
    { key: 'rdriver', title: 'คนขับไปรับของกลับ', hint: '', roles: [], who: 'คนขับ' },
    { key: 'rstore', title: 'รับของตีกลับเข้าคลัง', hint: 'รับของจากคนขับ ใส่หมายเหตุ แล้วเก็บเข้า Location', roles: WH, who: 'พนักงาน WH3' }
  ];
  var REASONS = [['DocumentIssue', 'เอกสารไม่ครบ'], ['XRayFailed', 'X-Ray ไม่ผ่าน'], ['Damaged', 'สินค้าเสียหาย'], ['Size', 'ขนาดหรือน้ำหนักไม่ตรง'], ['Other', 'อื่น ๆ']];
  var ROLES = ['Admin', 'Executive', 'WH3_TeamLeader', 'WH_Staff', 'Team_Transport', 'EI_Customer', 'Check_House', 'Terminal'];

  // Which step a House is on, from its saved state. Each step ends on the field its server
  // route writes, in the order the server enforces.
  function stepFor(job) {
    if (!job) return 'scan';
    if (job.terminalClosedAt) return 'done';
    var back = job.terminalReject;
    if (back && !back.storedAt) return back.collectedAt ? 'rstore' : back.printedAt ? 'rdriver' : 'rprint';
    if (!job.outboundPickedAt) return job.locationId && !job.outboundFoundAt ? 'locate' : 'pick';
    if (!job.eiApproved) return 'ei';
    if (!job.wh3PreDispatchReady) return 'wh3docs';
    if (!job.aotBookedAt) return 'book';
    if (!job.aotApprovedAt) return 'approve';
    if (!job.goodsLoadedAt) return job.outboundQcRequired && !(job.outboundQc && job.outboundQc.passed) ? 'oqc' : 'load';
    if (!job.terminalArrivedAt) return 'arrive';
    if (!job.documentValidated) return 'tdocs';
    if (!job.weighEndedAt) return 'weigh';
    if (job.xrayStatus !== 'Passed') return 'xray';
    // Asked once per Master; the server gives the answer to every House of it.
    if (!inspected(job)) return 'inspect';
    return 'close';
  }

  // What stops the step before anyone presses anything (the server checks the same).
  // `all` is the dashboard job list (optional): closing at the Terminal closes every House of the same
  // Master and Flight, so the step names the Houses that are not ready yet before anyone fills the form.
  var CTF_WHERE = 'ให้หัวหน้า WH3 ออกใบในมือถือที่ขั้นโหลดขึ้นรถ หรือออกในเว็บ เมนู งานปฏิบัติการ → กล่อง Outbound Terminal → ออกใบ Cargo Transfer (พิมพ์ใบอย่างเดียวไม่นับว่าออกใบ)';
  // Same roles as POST /api/outbound/transfer-form.
  var CTF_ISSUERS = ['Admin', 'Executive', 'WH3_TeamLeader', 'Team_Transport'];
  // Same roles as POST /api/outbound/aot-booking.
  var BOOKERS = ['Admin', 'Executive', 'WH3_TeamLeader', 'Team_Transport'];
  function canIssueCtf(job, key, role) {
    return Boolean(job && key === 'load' && job.status !== 'Cancelled' && !job.cargoTransferIssuedAt && !job.pairScanRequired && CTF_ISSUERS.indexOf(role) >= 0 && canAct(key, role));
  }
  // Same roles as POST /api/qa/pair-scan. The Terminal team is not one of them.
  var PAIR_SCANNERS = ['QA_Inspector', 'Check_House', 'WH_Staff', 'WH3_TeamLeader', 'Admin'];
  function canPairScan(job, key, role) {
    return Boolean(job && job.status !== 'Cancelled' && job.pairScanRequired && (key === 'load' || (key === 'close' && job.mawbNumber)) && PAIR_SCANNERS.indexOf(role) >= 0);
  }
  // The job cannot close without a Master. Said from the first outbound step, while the goods are still at WH3.
  function masterNotice(job, key) {
    var before = ['locate', 'pick', 'ei', 'wh3docs', 'book', 'approve', 'oqc', 'load'].indexOf(key) >= 0;
    if (!before && ['arrive', 'tdocs', 'weigh', 'xray'].indexOf(key) < 0) return '';
    var flight = String(job.flightNo || '').trim(), noFlight = !flight || /^TBC$/i.test(flight);
    if (job.mawbNumber && !noFlight) return '';
    var missing = [job.mawbNumber ? '' : 'เลข Master (MAWB)', noFlight ? (job.mawbNumber ? ' ' : '') + 'Flight จริง' : ''].filter(Boolean).join(' และ ');
    return 'ยังไม่มี' + missing + ' ให้แอดมินใส่ในใบงาน' + (before ? 'ก่อนของออกจาก WH3' : 'ตอนนี้ แล้วให้หัวหน้า WH3 พนักงาน WH หรือ QC สแกนคู่ House + Master') +
      (job.mawbNumber ? '' : ' ถ้าไม่มี Master ทีม Terminal จะปิดงานไม่ได้');
  }
  function inspected(job) { var a = job.terminalInspection; return Boolean(a && a.master === masterKey(job.mawbNumber || job.masterNumber)); }
  function masterKey(v) { return String(v || '').replace(/[\s-]/g, '').toUpperCase(); }
  function flightGroup(job, all) {
    var m = masterKey(job.mawbNumber || job.masterNumber), f = String(job.flightNo || '').trim();
    if (!m || !f) return [job];
    var list = (all || []).filter(function (x) { return masterKey(x.mawbNumber || x.masterNumber) === m && String(x.flightNo || '').trim() === f && x.status !== 'Cancelled' && (x === job || !x.terminalReject); });
    return list.length ? list : [job];
  }
  function notReady(x) {
    if (!x.terminalArrivedAt) return 'ยังไม่ถึง Terminal';
    if (!x.weighEndedAt) return 'ยังไม่ชั่ง/วัด';
    if (x.xrayStatus !== 'Passed' || x.requiresRescan) return 'ยังไม่ผ่าน X-Ray';
    return '';
  }
  function blocker(job, key, all) {
    if (!job) return '';
    if (job.status === 'Cancelled') return 'งานนี้ถูกยกเลิก';
    // A required pair scan comes first: the server refuses the form until it is done, so its button stays open.
    if (key === 'load' && job.pairScanRequired) return '';
    if (key === 'load' && !job.cargoTransferIssuedAt) return 'ยังไม่ออกใบ Cargo Transfer จึงยังโหลดออกจาก WH3 ไม่ได้ ' + CTF_WHERE;
    if (key === 'load' && !job.outboundDriverId) return 'ยังไม่ได้เลือกคนขับ Warehouse จึงยังโหลดออกจาก WH3 ไม่ได้ ให้หัวหน้า WH3 หรือทีมขนส่งเลือกคนขับก่อน';
    if ((key === 'close' || key === 'inspect') && !job.mawbNumber) return 'ยังไม่มีเลข Master (MAWB) ให้แอดมินใส่ในใบงานหรือ Import Consol ก่อน จึงจะปิดงานได้ (ใส่หลังผ่าน QC แล้ว ต้องสแกนคู่ House + Master อีกครั้ง)';
    if (key === 'close' && job.pairScanRequired) return 'Master หรือ Flight เปลี่ยนหลังผ่าน QC ให้หัวหน้า WH3 พนักงาน WH หรือ QC สแกนคู่ House + Master ในมือถือ เมนู แท็ก/QC ก่อน แล้วรีเฟรชหน้านี้ จึงจะปิดงานได้';
    if (key === 'close' && all) {
      var wait = flightGroup(job, all).filter(function (x) { return x.houseNumber !== job.houseNumber && notReady(x); });
      if (wait.length) return 'ปิดงานพร้อมกันทั้ง Master ' + job.mawbNumber + ' Flight ' + (job.flightNo || '-') + ' ยังรอ: ' +
        wait.map(function (x) { return x.houseNumber + ' (' + notReady(x) + ')'; }).join(', ');
    }
    return '';
  }
  // Heads-up that does not stop the step.
  function notice(job, key, all) {
    if (!job || job.status === 'Cancelled') return '';
    // Said from the first outbound step, so the form is ready before the truck is at the bay.
    var early = [masterNotice(job, key)], back = job.terminalReject;
    if (back && back.storedAt) early.push('ของตีกลับจาก Terminal: ' + back.reasonLabel + ' · หมายเหตุ: ' + (back.storedNote || back.note || '-'));
    if (['locate', 'pick', 'ei', 'wh3docs', 'book', 'approve', 'oqc'].indexOf(key) >= 0 && !job.cargoTransferIssuedAt) early.push('ก่อนโหลดออกต้องมีใบ Cargo Transfer ' + CTF_WHERE);
    early = early.filter(Boolean);
    if (early.length) return early.join('\n');
    if (key === 'close') {
      var group = flightGroup(job, all);
      if (group.length > 1) return 'กดปิดงานครั้งเดียว ปิดทั้ง ' + group.length + ' House ใน Master ' + (job.mawbNumber || '-') + ' Flight ' + (job.flightNo || '-') + ': ' + group.map(function (x) { return x.houseNumber; }).join(', ');
    }
    return '';
  }

  function indexOf(key) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].key === key) return i; return 0; }
  function stepOf(key) { return REJECT_STEPS.filter(function (s) { return s.key === key; })[0] || STEPS[indexOf(key)]; }
  // What this person did on the House on the way in; whoever did any of it may not do the outbound QC.
  function inboundWork(job, userId) { return (job && job.outboundQcInboundWork && job.outboundQcInboundWork[userId]) || []; }
  function myTurn(job, key, role, userId) { return canAct(key, role) && !(key === 'oqc' && inboundWork(job, userId).length); }
  function canReject(job, key, role) { return Boolean(job && job.terminalArrivedAt && !job.terminalReject && ['tdocs', 'weigh', 'xray', 'inspect', 'close'].indexOf(key) >= 0 && TERMINAL.indexOf(role) >= 0); }
  function canAct(key, role) { var s = stepOf(key); return !s.roles || s.roles.indexOf(role) >= 0; }

  var api = { STEPS: STEPS, REJECT_STEPS: REJECT_STEPS, myTurn: myTurn, canReject: canReject, ROLES: ROLES, stepFor: stepFor, blocker: blocker, notice: notice, indexOf: indexOf, canAct: canAct, canIssueCtf: canIssueCtf, canPairScan: canPairScan, canChangeDriver: canChangeDriver, pickedDriver: pickedDriver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OutboundWizard = api;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // ---------- screen ----------
  var OFF_KEY = 'scdOutWizardOff', HOUSE_KEY = 'scdOutWizardHouse';
  var $ = function (id) { return document.getElementById(id); };
  var built = false, current = '', clicked = {}, finished = {};
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var user = function () { try { return currentUser(); } catch (e) { return null; } };
  var role = function () { var u = user(); return (u && u.role) || ''; };
  var eligible = function () { return ROLES.indexOf(role()) >= 0; };
  var off = function () { try { return sessionStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } };
  var at = function (v) { var t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
  var time = function (v) { try { return v ? formatBangkokMobile(v).slice(-8, -3) : ''; } catch (e) { return ''; } };

  function job() {
    try {
      var h = state.outboundUnlockedHouse;
      var j = h ? findAnyJob(h) : null;
      return j && j.houseNumber === h ? j : null;
    } catch (e) { return null; }
  }
  // The House being worked survives a reload: reopen it where it was.
  function restore() {
    try {
      if (state.outboundUnlockedHouse) { sessionStorage.setItem(HOUSE_KEY, state.outboundUnlockedHouse); return; }
      var saved = sessionStorage.getItem(HOUSE_KEY);
      var j = saved && findAnyJob(saved);
      if (!j || j.houseNumber !== saved || j.terminalClosedAt) return;
      unlockOutboundWorkflow(saved, 'restore');
    } catch (e) {}
  }

  var css = '' +
    'body.ow-on #tab-outbound>:not(#owRoot){display:none!important}' +
    '#owRoot{padding:4px 0 24px}#owRoot input,#owRoot select,#owRoot textarea{scroll-margin-bottom:200px}#owRoot .ow-bar{display:flex;gap:3px;margin:2px 0 10px}#owRoot .ow-bar i{flex:1;height:6px;border-radius:3px;background:#e2e8f0}' +
    '#owRoot .ow-bar i.d{background:#16a34a}#owRoot .ow-bar i.a{background:#0b4ea2}#owRoot .ow-k{font-size:14px;color:#64748b}' +
    '#owRoot .ow-title{font-size:24px;margin:2px 0 4px;color:#0f172a}#owRoot .ow-hint{margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6}' +
    '#owRoot .ow-step[hidden]{display:none}#owRoot label.ow-l{display:block;margin:12px 0 4px;font-weight:600;color:#0f172a;line-height:1.5}' +
    '#owRoot label:has(>input[type=checkbox]){display:flex;align-items:center;gap:12px;min-height:52px;margin:6px 0;padding:8px 12px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font-size:16px;line-height:1.5;color:#0f172a;flex-direction:row}' +
    '#owRoot label:has(>input[type=checkbox]:checked){border-color:#16a34a;background:#f0fdf4}#owRoot label>input[type=checkbox]{width:26px!important;height:26px!important;min-width:26px;min-height:0!important;margin:0!important;padding:0!important;flex:none;display:inline-block!important}' +
    '#owRoot .wh3-dispatch-card{border:0;padding:0;background:none;box-shadow:none}#owRoot .wh3-dispatch-card>strong,#owRoot #wh3DispatchCheckBtn{display:none}' +
    '#owRoot .ow-go{width:100%;min-height:58px;margin-top:14px;font-size:19px;font-weight:700;border-radius:14px;box-shadow:0 6px 18px rgba(11,78,162,.25)}' +
    '#owRoot .ow-go:disabled{opacity:.5}#owRoot .ow-why{margin:12px 0 0;color:#b45309;font-size:16px;font-weight:600;line-height:1.5}' +
    '#owRoot .ow-sub{display:flex;justify-content:space-between;gap:8px;margin-top:6px}#owRoot .ow-sub button{background:none!important;color:#475569!important;box-shadow:none!important;border:0!important;min-height:44px;padding:8px;font-size:15px;width:auto}' +
    '#owRoot .ow-card{border:1px solid #cbd5e1;border-radius:14px;padding:12px 14px;margin:8px 0;background:#fff;color:#0f172a;line-height:1.5}' +
    '#owRoot .ow-card b{font-size:17px}#owRoot .ow-card small{display:block;color:#475569;margin-top:2px}' +
    '#owRoot .ow-house{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#eef4fb;border-radius:12px;padding:10px 12px;margin:0 0 10px}' +
    '#owRoot .ow-house b{font-size:18px;color:#0b4ea2}#owRoot .ow-house small{color:#475569}' +
    '#owRoot .ow-block{white-space:pre-line;background:#fef3c7;color:#92400e;border-radius:12px;padding:10px 12px;margin:8px 0;line-height:1.5}' +
    '#owRoot .ow-wait{background:#eef2f7;color:#1e293b;border-radius:12px;padding:14px;margin:10px 0;line-height:1.6;font-size:16px}#owRoot .ow-wait b{display:block;font-size:18px}' +
    '#owRoot #owChangeBtn,#owRoot #owInspectAgain{width:100%;min-height:48px;margin:0 0 10px;background:#fff!important;color:#0b4ea2!important;border:2px solid #0b4ea2!important;border-radius:12px;box-shadow:none!important;font-size:16px;font-weight:700}#owRoot #owChangeForm{margin-bottom:16px}' +
    '#owRoot .ow-done{color:#15803d;font-weight:600;margin:6px 0}' +
    '#owRoot details{margin:12px 0;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px}#owRoot summary{cursor:pointer;color:#334155;min-height:36px;line-height:36px}' +
    '#owRoot .ow-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #f1f5f9}#owRoot .ow-row span{color:#64748b}' +
    '#owRoot .ow-xray{display:grid;gap:10px;margin-top:14px}#owRoot .ow-xray button{min-height:56px;font-size:18px;font-weight:700;border-radius:14px;width:100%}' +
    '#owRoot .ow-full{display:block;margin:18px auto 0;background:none!important;color:#64748b!important;border:0!important;box-shadow:none!important;font-size:14px;text-decoration:underline;min-height:44px;width:auto}' +
    '#owRoot button.ow-pick{display:block;width:100%;text-align:left;font:inherit;box-shadow:none;min-height:64px}#owRoot .ow-list-h{margin:18px 0 4px;color:#334155;font-weight:600}#owRoot .ow-empty{margin:18px 0;color:#64748b}' +
    '#owRoot .ow-second{width:100%;min-height:48px;margin-top:10px;background:#fff!important;color:#b91c1c!important;border:2px solid #b91c1c!important;border-radius:12px;box-shadow:none!important;font-size:16px;font-weight:700}#owRoot .ow-second[hidden]{display:none}' +
    '#owRoot a.ow-doc{display:flex;align-items:center;justify-content:center;min-height:52px;margin:8px 0;border:2px solid #0b4ea2;border-radius:12px;background:#fff;color:#0b4ea2;font-size:16px;font-weight:700;text-decoration:none}' +
    '#owBack2{display:block;width:100%;margin:0 0 10px;min-height:48px;border-radius:12px;font-weight:700}';

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  // Move an existing control into a step. Its handlers come along; the old stage lock no longer applies.
  function take(box, id, label) {
    var node = typeof id === 'string' ? $(id) : id;
    if (!node) return null;
    if (label) box.appendChild(el('label', { for: node.id || '', class: 'ow-l', 'data-no-i18n': '' }, esc(label)));
    box.appendChild(node);
    if ('disabled' in node) node.disabled = false;
    if (node.querySelectorAll) node.querySelectorAll('input,select,textarea,button').forEach(function (c) { c.disabled = false; });
    node.hidden = false;
    return node;
  }
  // Cargo photos are taken with the in-app camera, never picked from the gallery.
  function live(id, title) { if (window.LivePhoto) window.LivePhoto.attach($(id), { title: title }); }
  var photoHouse = '';
  function clearCargoPhotos(house) {
    if (photoHouse && photoHouse !== house) { ['preLoadPhoto', 'palletPhoto', 'oqcPhoto', 'rejFile'].forEach(clearFile); clearOwn(); }
    photoHouse = house;
  }
  function clearFile(id) { if (hasFile(id)) { $(id).value = ''; $(id).dispatchEvent(new Event('change', { bubbles: true })); } }
  function clearOwn() { ['oqcScan', 'oqcPieces', 'oqcNote', 'rejNote', 'rejStoreNote', 'rejLocation'].forEach(function (id) { $(id).value = ''; }); rejectOpen = false; changing = ''; reinspect = ''; }
  function keep(box, ids) { var k = el('div', { hidden: '' }); ids.forEach(function (id) { take(k, id); }); box.appendChild(k); }

  function build() {
    var panel = $('tab-outbound');
    if (!panel || built) return;
    built = true;
    var style = el('style', { id: 'owStyle' }); style.textContent = css; document.head.appendChild(style);
    var rootEl = el('div', { id: 'owRoot' });
    rootEl.innerHTML = '<div class="ow-bar" id="owBar"></div><div class="ow-k" id="owK" data-no-i18n></div><h2 class="ow-title" id="owTitle" data-no-i18n></h2>' +
      '<p class="ow-hint" id="owHint" data-no-i18n></p><div id="owHouse" data-no-i18n></div><div id="owBlock" class="ow-block" data-no-i18n hidden></div>' +
      '<div id="owWait" class="ow-wait" data-no-i18n hidden></div><div id="owBody"></div><p class="ow-why" id="owWhy" role="alert" data-no-i18n hidden></p>' +
      '<button type="button" class="ow-go" id="owGo" data-no-i18n></button><button type="button" class="ow-second" id="owReject" data-no-i18n hidden></button><div class="ow-sub" data-no-i18n><button type="button" id="owBackBtn">← สแกน House อื่น</button><button type="button" id="owReturn">สินค้าตีกลับ</button></div>' +
      '<button type="button" class="ow-full" id="owFull" data-no-i18n>เปิดเมนูเต็ม (แบบเดิม)</button>';
    panel.insertBefore(rootEl, panel.firstChild);
    var body = $('owBody');
    var step = function (key) { var s = el('div', { class: 'ow-step', 'data-step': key, hidden: '' }); body.appendChild(s); return s; };
    var form = function (key) { var s = step(key); var f = el('div', { class: 'ow-form' }); s.appendChild(f); return f; };

    var scan = step('scan');
    scan.appendChild(el('label', { for: 'terminalHouse', class: 'ow-l', 'data-no-i18n': '' }, 'เลข House'));
    var row = el('div', { class: 'scan-input-row' });
    take(row, 'terminalHouse'); take(row, 'outboundCameraScanBtn');
    scan.appendChild(row);
    take(scan, 'outboundScanFile'); $('outboundScanFile').hidden = true;
    keep(scan, ['confirmOutboundHouseBtn']);
    // Below the button: a long list of waiting Houses must not push the button off the screen.
    $('owGo').parentNode.insertBefore(el('div', { id: 'owJobs', 'data-no-i18n': '' }), $('owGo').nextSibling);

    var locate = form('locate');
    take(locate, 'outboundLocationInfo');
    take(locate, 'outboundFoundScan', 'ยิงป้าย House ที่ตัวสินค้า');
    cameraScan('outboundFoundScan');
    keep(locate, ['locateGoodsBtn']);

    var pick = form('pick');
    take(pick, 'outboundDocs', 'ถ่ายรูปเอกสารขาออก');
    take(pick, 'cargoTransferNote', 'หมายเหตุ Cargo Transfer / Permit (ถ้ามี)');
    keep(pick, ['pickingBtn']);

    var ei = form('ei');
    take(ei, 'eiProofImage', 'รูปเอกสารที่ EI เซ็น');
    keep(ei, ['eiApproveBtn']);

    var docs = form('wh3docs');
    take(docs, 'terminalDestination', 'Terminal ปลายทาง');
    take(docs, document.querySelector('#tab-outbound .wh3-dispatch-card'));
    if ($('wh3DispatchNote')) $('wh3DispatchNote').before(el('label', { for: 'wh3DispatchNote', class: 'ow-l', 'data-no-i18n': '' }, 'หมายเหตุ (ถ้ามี)'));
    if ($('wh3DispatchEvidence')) $('wh3DispatchEvidence').before(el('label', { for: 'wh3DispatchEvidence', class: 'ow-l', 'data-no-i18n': '' }, 'รูปเอกสาร (ถ้ามี)'));

    var book = form('book');
    take(book, 'mobileAotQueueLink');
    driverSelect(book, 'owDriver', 'คนขับขาออก (Warehouse)');
    keep(book, ['aotDriverName']);
    take(book, 'aotVehiclePlate', 'ทะเบียนรถ');
    take(book, 'aotVehicleType', 'ชนิดรถ');
    take(book, 'aotVehicleModel', 'รุ่นรถ (ถ้ามี)');
    take(book, 'aotQueueNo', 'เลขคิว AOT (ถ้ามี)');
    take(book, 'terminalProfileNote');
    keep(book, ['aotBookingBtn']);

    var approve = step('approve');
    approve.appendChild(el('div', { id: 'owApproveInfo', 'data-no-i18n': '' }));
    var approveForm = el('div', { class: 'ow-form' }); approve.appendChild(approveForm);
    keep(approveForm, ['aotApproveBtn']);

    buildQc(form('oqc'));

    var load = step('load');
    load.appendChild(el('div', { id: 'owLoadInfo', 'data-no-i18n': '' }));
    buildCtf(load);
    var loadForm = el('div', { class: 'ow-form', id: 'owLoadPhoto' }); load.appendChild(loadForm);
    take(loadForm, 'preLoadPhoto', 'ถ่ายรูปท้ายรถก่อนปิด');
    live('preLoadPhoto', 'ถ่ายรูปท้ายรถก่อนปิด');
    keep(loadForm, ['wh3LoadStartBtn', 'loadBayBtn']);

    var arrive = step('arrive');
    arrive.appendChild(el('div', { id: 'owArriveInfo', 'data-no-i18n': '' }));
    keep(arrive, ['terminalQueueReceivedBtn', 'terminalArrivalBtn']);

    var tdocs = form('tdocs');
    document.querySelectorAll('#tab-outbound .terminal-doc-check').forEach(function (c) { take(tdocs, c.closest('label')); });
    take(tdocs, 'lithiumDoc', 'แนบเอกสาร Terminal / Permit / Lithium');
    if ($('lithiumDocLabel')) keep(tdocs, ['lithiumDocLabel']);
    keep(tdocs, ['validateDocBtn']);

    var weigh = step('weigh');
    weigh.appendChild(el('div', { id: 'owWeighInfo', 'data-no-i18n': '' }));
    var weighForm = el('div', { class: 'ow-form', id: 'owWeighFields' }); weigh.appendChild(weighForm);
    take(weighForm, 'terminalWeight', 'น้ำหนัก (kg)');
    take(weighForm, 'terminalDimension', 'ขนาด กว้าง x ยาว x สูง (cm)');
    keep(weighForm, ['terminalUnloadStartBtn', 'weightDimensionBtn']);

    var xray = step('xray');
    xray.appendChild(el('div', { id: 'owXrayInfo', 'data-no-i18n': '' }));
    var choices = el('div', { class: 'ow-xray ow-form', 'data-no-i18n': '' });
    xray.appendChild(choices);
    take(choices, 'xrayPassedBtn').textContent = '✓ X-Ray ผ่าน';
    take(choices, 'rescanBtn').textContent = 'ต้อง X-Ray ใหม่';
    take(choices, 'xrayHoldBtn').textContent = 'Hold (ระงับ)';

    var inspect = form('inspect');
    take(inspect, 'terminalInspectionBox');
    keep(inspect, ['terminalInspectionBtn']);
    // The "fill this in" line goes away as soon as the card is being filled.
    ['input', 'click'].forEach(function (type) { inspect.addEventListener(type, function (e) { if (e.target.id !== 'terminalInspectionBtn') why(''); }); });
    document.addEventListener('terminal-inspection-saved', function () { reinspect = ''; });

    var closeStep = step('close');
    closeStep.appendChild(el('div', { id: 'owCloseInfo', 'data-no-i18n': '' }));
    var close = el('div', { class: 'ow-form' }); closeStep.appendChild(close);
    var again = el('button', { type: 'button', id: 'owInspectAgain', 'data-no-i18n': '' }, 'แก้ไขค่าเปิดตรวจ');
    close.appendChild(again);
    again.addEventListener('click', function () { var j = job(); if (j) { reinspect = j.houseNumber; render(); } });
    take(close, 'trayNumber', 'เลข ULD / Pallet / Lot');
    take(close, 'palletPhoto', 'รูปพาเลท / Tray / Lot');
    live('palletPhoto', 'รูปพาเลท / Tray / Lot');
    take(close, 'loadingImage', 'Loading Detail ใบที่ 1 (สำเนาเก็บ)');
    take(close, 'loadingImage2', 'Loading Detail ใบที่ 2 (ส่งลูกค้า / EI)');
    var pack = el('details', {}, '<summary data-no-i18n>Packing / Consolidation (ถ้ามี)</summary>');
    take(pack, 'packingBtn');
    close.appendChild(pack);
    keep(close, ['loadingBtn']);
    if ($('closeBlockNote')) keep(close, ['closeBlockNote']);

    buildReject(step, form);
    step('done').appendChild(el('div', { id: 'owDone', 'data-no-i18n': '' }));

    buildChange($('owBody'));
    $('owGo').addEventListener('click', onGo);
    $('owBackBtn').addEventListener('click', nextHouse);
    $('owReturn').addEventListener('click', function () {
      if (!job()) return;
      state.outboundReturnMode = true;
      try { renderOutboundWorkflow(); } catch (e) {}
      render();
    });
    $('owFull').addEventListener('click', function () { try { sessionStorage.setItem(OFF_KEY, '1'); } catch (e) {} location.reload(); });
    $('terminalHouse').addEventListener('keydown', function (e) { if (e.key === 'Enter' && current === 'scan') { e.preventDefault(); onGo(); } });
    document.body.classList.add('ow-on');
  }

  // A camera button beside a label field, for phones without a barcode gun. It only fills the field:
  // the server still checks that the label belongs to this House.
  function cameraScan(id) {
    var input = $(id);
    if (!input) return;
    var row = el('div', { class: 'scan-input-row' });
    var btn = el('button', { type: 'button', class: 'soft', id: id + 'Camera', 'data-no-i18n': '' }, '📷 สแกนด้วยกล้อง');
    input.parentNode.insertBefore(row, input);
    row.appendChild(input); row.appendChild(btn);
    btn.addEventListener('click', function () {
      if (typeof window.openLiveScan !== 'function') return why('เปิดกล้องสแกนไม่ได้ ให้ยิงบาร์โค้ดหรือพิมพ์เลข House แทน', id);
      window.openLiveScan(function (code, detail) {
        if (!detail || !detail.house) return why('ป้ายที่สแกนเป็นเลข Master ให้สแกนป้าย House', id);
        why('');
        input.value = detail.house;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }

  // QC before the goods go on the truck: scan the label, count, photo, then pass or say what is wrong.
  function buildQc(box) {
    box.appendChild(el('div', { id: 'oqcInfo', 'data-no-i18n': '' }));
    take(box, el('input', { id: 'oqcScan', type: 'text', autocomplete: 'off', placeholder: 'ยิงป้าย House' }), 'ยิงป้าย House ที่ตัวสินค้า');
    cameraScan('oqcScan');
    take(box, el('input', { id: 'oqcPieces', type: 'number', inputmode: 'numeric', min: '0', step: '1' }), 'นับได้กี่ชิ้น');
    take(box, el('input', { id: 'oqcPhoto', type: 'file', accept: 'image/*', capture: 'environment', multiple: 'multiple' }), 'ถ่ายรูปสินค้าก่อนขึ้นรถ');
    live('oqcPhoto', 'ถ่ายรูปสินค้าก่อนขึ้นรถ');
    var bad = el('details', { id: 'oqcBad', 'data-no-i18n': '' }, '<summary>ไม่ผ่าน</summary>');
    take(bad, el('input', { id: 'oqcNote', type: 'text', maxlength: '500', autocomplete: 'off', placeholder: 'เช่น กล่องบุบ 1 ใบ' }), 'ไม่ผ่านเพราะอะไร');
    bad.appendChild(el('button', { type: 'button', class: 'ow-second', id: 'oqcFail' }, 'บันทึกว่าไม่ผ่าน'));
    box.appendChild(bad);
    keep(box, [el('button', { type: 'button', id: 'oqcSaveBtn' }, 'บันทึก QC ขาออก')]);
    $('oqcFail').addEventListener('click', function () { checkQc(false); });
    $('oqcSaveBtn').addEventListener('click', function (event) {
      var j = job(), passed = qcPassed;
      if (!j) return;
      runAction(event.currentTarget, async function () {
        await window.api('/api/outbound/qc', { houseNumber: j.houseNumber, scannedHouse: normalizeHouseBarcode(val('oqcScan')), pieces: Number(val('oqcPieces')), passed: passed, note: val('oqcNote'), photos: await filesToCompressedBase64($('oqcPhoto')) });
        clearFile('oqcPhoto'); clearOwn(); $('oqcBad').open = false;
        toast(passed ? 'QC ขาออกผ่านแล้ว โหลดขึ้นรถได้' : 'บันทึกว่าไม่ผ่านแล้ว แก้ไขแล้วตรวจใหม่');
      });
    });
  }
  var qcPassed = true, reinspect = '';
  function checkQc(passed) {
    why('');
    if (!val('oqcScan')) return why('ยิงป้าย House ที่ตัวสินค้าก่อน', 'oqcScan');
    if (!/^\d+$/.test(val('oqcPieces'))) return why('ใส่จำนวนชิ้นที่นับได้ก่อน', 'oqcPieces');
    if (!hasFile('oqcPhoto')) return why('ถ่ายรูปสินค้าก่อนขึ้นรถก่อน', 'oqcPhoto');
    if (!passed && val('oqcNote').length < 5) return why('บอกเหตุผลที่ไม่ผ่าน อย่างน้อย 5 ตัวอักษร', 'oqcNote');
    qcPassed = passed;
    press(job(), 'oqc', 'oqcSaveBtn');
  }

  // Goods the Terminal rejected: Terminal reports it here, WH3 prints and later stores the goods again.
  var rejectOpen = false, changing = '';
  function sendReject(id, body, done) {
    $(id).addEventListener('click', function (event) {
      var j = job();
      if (!j) return;
      runAction(event.currentTarget, async function () {
        await window.api('/api/outbound/terminal-reject', Object.assign({ houseNumber: j.houseNumber }, await body()));
        clearFile('rejFile'); clearOwn();
        toast(done);
      });
    });
  }
  function buildReject(step, form) {
    var report = form('report');
    take(report, el('select', { id: 'rejReason', 'data-no-i18n': '' }, '<option value="">เลือกสาเหตุ</option>' + REASONS.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('')), 'สาเหตุที่ Reject');
    take(report, el('input', { id: 'rejNote', type: 'text', maxlength: '500', autocomplete: 'off' }), 'รายละเอียด (ถ้ามี)');
    take(report, el('input', { id: 'rejFile', type: 'file', accept: 'image/*,application/pdf', multiple: 'multiple' }), 'เอกสาร Reject (รูปหรือ PDF) WH3 จะพิมพ์จากไฟล์นี้');
    var print = step('rprint');
    print.appendChild(el('div', { id: 'rejInfo', 'data-no-i18n': '' }));
    var printForm = el('div', { class: 'ow-form' }); print.appendChild(printForm);
    take(printForm, el('select', { id: 'rejDriver', 'data-no-i18n': '' }), 'คนขับที่ไปรับของกลับ (Warehouse)');
    step('rdriver').appendChild(el('div', { id: 'rejWaitInfo', 'data-no-i18n': '' }));
    var store = step('rstore');
    store.appendChild(el('div', { id: 'rejStoreInfo', 'data-no-i18n': '' }));
    var storeForm = el('div', { class: 'ow-form' }); store.appendChild(storeForm);
    take(storeForm, el('input', { id: 'rejLocation', type: 'text', autocomplete: 'off', placeholder: 'ยิงบาร์โค้ด หรือพิมพ์ เช่น A-01-01' }), 'Location ที่เก็บ (ต้องใส่)');
    take(storeForm, el('button', { type: 'button', id: 'rejFreeBtn', class: 'fsp-open', 'data-no-i18n': '' }, 'เลือกโซน / ดูความจุ'));
    take(storeForm, el('textarea', { id: 'rejStoreNote', rows: '3', maxlength: '500', placeholder: 'เช่น กล่องบุบ 1 ใบ / รอแก้ Permit ก่อนส่งใหม่' }), 'หมายเหตุ (ต้องใส่)');
    $('rejFreeBtn').addEventListener('click', function () {
      var j = job();
      if (j && window.FreeSlotPicker) window.FreeSlotPicker.open({ houseNumber: j.houseNumber, onPick: function (code) { $('rejLocation').value = code; why(''); } });
    });
    keep(store, ['rejReportBtn', 'rejCancelBtn', 'rejPrintBtn', 'rejStoreBtn'].map(function (id) { return el('button', { type: 'button', id: id }); }));
    sendReject('rejReportBtn', async function () { return { action: 'report', reason: val('rejReason'), note: val('rejNote'), files: await filesToCompressedBase64($('rejFile')) }; }, 'ส่งเอกสาร Reject ให้ WH3 แล้ว');
    sendReject('rejCancelBtn', async function () { return { action: 'cancel' }; }, 'ยกเลิก Reject แล้ว');
    sendReject('rejPrintBtn', async function () { return { action: 'printed', driverId: val('rejDriver') }; }, 'ส่งงานให้คนขับแล้ว');
    sendReject('rejStoreBtn', async function () { return { action: 'stored', locationId: val('rejLocation'), note: val('rejStoreNote') }; }, 'รับของตีกลับเข้าคลังแล้ว พร้อมส่งออกรอบใหม่');
    $('owReject').addEventListener('click', function () {
      var j = job(), key = stepFor(j);
      why('');
      if (canReject(j, key, role())) rejectOpen = !rejectOpen;
      else if (key === 'rdriver' && WH.indexOf(role()) >= 0 && TERMINAL.indexOf(role()) < 0) changing = changing ? '' : j.houseNumber;
      else if (j && window.confirm('ยกเลิก Reject ของ House ' + j.houseNumber + ' ใช่ไหม')) press(j, key, 'rejCancelBtn');
      current = ''; render();
    });
  }
  function rejectInfo(j) {
    var b = j.terminalReject;
    return rows([['สาเหตุ', b.reasonLabel], ['รายละเอียด', b.note], ['Terminal', b.terminal], ['แจ้งเมื่อ', time(b.reportedAt)]].concat(b.driverName ? [['คนขับ', b.driverName]] : []).concat(b.collectedAt ? [['รับของกลับเมื่อ', time(b.collectedAt)]] : []));
  }
  function secondButton(key, j, r) {
    var b = $('owReject'), label = '';
    if (key === 'report') label = 'ไม่ใช่ Reject กลับไปขั้นเดิม';
    else if (canReject(j, key, r)) label = 'สินค้าตีกลับ (Terminal Reject)';
    else if (changing && key === 'rprint') label = 'ไม่เปลี่ยนคนขับ';
    else if (key === 'rprint' || key === 'rdriver') label = TERMINAL.indexOf(r) >= 0 ? 'ยกเลิก Reject (แจ้งผิด)' : key === 'rdriver' && WH.indexOf(r) >= 0 ? 'เปลี่ยนคนขับ' : '';
    b.hidden = !label; b.textContent = label;
  }

  // Outbound drivers come from the Warehouse driver accounts: picking one is what puts the job on
  // that driver's phone, and goods do not leave WH3 without one.
  var drivers = null, driversAt = 0;
  function driverSelect(box, id, label) {
    take(box, el('select', { id: id, 'data-no-i18n': '' }), label);
    $(id).addEventListener('change', function () {
      var d = driverById($(id).value);
      if (id === 'owDriver') $('aotDriverName').value = d ? d.name : '';
      if (d && d.plate) $(id === 'owDriver' ? 'aotVehiclePlate' : 'owNewPlate').value = d.plate;
    });
  }
  function driverById(id) { return (drivers || []).filter(function (d) { return d.id === id; })[0]; }
  function fillDrivers(id, chosen) {
    var option = function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name + (d.code && d.code !== d.name ? ' · ' + d.code : '') + (d.plate ? ' · ' + d.plate : '')) + '</option>'; };
    var list = drivers || [], tests = list.filter(function (d) { return d.test; });
    $(id).innerHTML = '<option value="">เลือกคนขับ</option>' + list.filter(function (d) { return !d.test; }).map(option).join('') +
      (tests.length ? '<optgroup label="บัญชีทดสอบ">' + tests.map(option).join('') + '</optgroup>' : '');
    $(id).value = chosen && driverById(chosen) ? chosen : '';
  }
  function loadDrivers() {
    if (drivers || Date.now() - driversAt < 15000) return;
    driversAt = Date.now();
    window.api('/api/outbound/drivers', null, 'GET').then(function (d) {
      drivers = d.drivers || [];
      fillDrivers('owDriver', $('owDriver').value); fillDrivers('owNewDriver', $('owNewDriver').value); var back = job(); fillDrivers('rejDriver', $('rejDriver').value || (back && back.terminalReject && (back.terminalReject.driverId || back.outboundDriverId)));
      driverHouse = ''; render();
    }).catch(function () {});
  }
  function pickFirst() { return drivers && drivers.length ? 'เลือกคนขับก่อน' : drivers ? 'ยังไม่มีบัญชีคนขับ Warehouse ให้แอดมินเพิ่มก่อน' : 'กำลังโหลดรายชื่อคนขับ ตรวจอินเทอร์เน็ตแล้วลองใหม่'; }
  function pickedDriver() { var s = $('owDriver'); return s && driverById(s.value) ? s.value : ''; }

  // After booking, until the goods leave WH3: who drives, whether their phone gets the job, and a way to change it.
  function canChangeDriver(j, key, r) {
    if (!j || !j.aotBookedAt || j.status === 'Cancelled' || BOOKERS.indexOf(r) < 0) return false;
    return leftUnlinked(j) || (!j.goodsLoadedAt && (key === 'approve' || key === 'load'));
  }
  // The truck left WH3 with no driver account: one can still be linked, nothing else changes.
  function leftUnlinked(j) { return Boolean(j.goodsLoadedAt && !j.outboundDriverId && !j.terminalArrivedAt && !j.terminalClosedAt); }
  function buildChange(before) {
    var box = el('div', { id: 'owChange', 'data-no-i18n': '', hidden: '' }, '<div id="owDriverNow"></div><button type="button" id="owChangeBtn">เปลี่ยนคนขับหรือรถ</button>');
    before.parentNode.insertBefore(box, before);
    var f = el('div', { id: 'owChangeForm', hidden: '' }); box.appendChild(f);
    driverSelect(f, 'owNewDriver', 'คนขับใหม่ (Warehouse)');
    f.appendChild(el('div', { id: 'owNewPlateBox' }));
    take($('owNewPlateBox'), el('input', { id: 'owNewPlate', type: 'text', autocomplete: 'off' }), 'ทะเบียนรถ');
    f.appendChild(el('button', { type: 'button', id: 'owChangeSave', class: 'ow-go' }, 'บันทึกคนขับใหม่'));
    $('owChangeBtn').addEventListener('click', function () {
      f.hidden = !f.hidden;
      if (!f.hidden) $('owNewPlate').value = (job() || {}).aotVehiclePlate || '';
    });
    $('owChangeSave').addEventListener('click', function (event) {
      var j = job(), d = driverById(val('owNewDriver')), name = d ? d.name : '';
      if (!j) return;
      why('');
      if (!d) return why(pickFirst(), 'owNewDriver');
      if (!val('owNewPlate')) return why('ใส่ทะเบียนรถก่อน', 'owNewPlate');
      var plate = val('owNewPlate');
      runAction(event.currentTarget, async function () {
        var res = await window.api('/api/outbound/aot-booking', { houseNumber: j.houseNumber, changeDriver: true, outboundDriverId: d.id, driverName: name, vehiclePlate: plate });
        // The forms on this page must not send the old driver back.
        $('aotDriverName').value = $('ctfDriver').value = name;
        $('aotVehiclePlate').value = $('ctfPlate').value = plate;
        f.hidden = true;
        toast(res && res.reprint ? 'เปลี่ยนคนขับแล้ว ใบ Cargo Transfer แก้ชื่อแล้ว กรุณาพิมพ์ใบใหม่' : 'เปลี่ยนคนขับแล้ว');
      });
    });
  }
  var driverHouse = '';
  function renderDriver(key, j, r) {
    if (BOOKERS.indexOf(r) >= 0 && (key === 'book' || canChangeDriver(j, key, r))) loadDrivers();
    var show = canChangeDriver(j, key, r);
    $('owChange').hidden = !show;
    var late = show && leftUnlinked(j);
    $('owChangeBtn').textContent = late ? 'เลือกบัญชีคนขับ' : 'เปลี่ยนคนขับหรือรถ';
    $('owNewPlateBox').hidden = late;
    if (show) $('owDriverNow').innerHTML = j.outboundDriverId
      ? '<p class="ow-done">✓ เชื่อมบัญชีคนขับแล้ว: ' + esc(j.aotDriverName || '-') + ' · ' + esc(j.aotVehiclePlate || '-') + '</p>'
      : '<div class="ow-block">⚠ คนขับ ' + esc(j.aotDriverName || '-') + ' ไม่ใช่บัญชีคนขับ Warehouse งานจะไม่ขึ้นในมือถือคนขับ กด "' + (late ? 'เลือกบัญชีคนขับ' : 'เปลี่ยนคนขับหรือรถ') + '" แล้วเลือกจากรายชื่อ</div>';
    if (!j || driverHouse === j.houseNumber) return;
    driverHouse = j.houseNumber;
    fillDrivers('owDriver', j.outboundDriverId); fillDrivers('owNewDriver', '');
    $('owChangeForm').hidden = true;
  }

  // Cargo Transfer for this House, issued here so the loading step does not wait for the web page.
  function buildCtf(load) {
    var box = el('div', { id: 'owCtf', 'data-no-i18n': '', hidden: '' }, '<div class="ow-block">ออกใบ Cargo Transfer ก่อนเริ่มโหลด ใบนี้มี House นี้ House เดียว ถ้าหลาย House ไปคันเดียวกัน ให้ออกใบรวมในเว็บ</div>');
    load.appendChild(box);
    var select = el('select', { id: 'ctfTo' }, window.ScdDest.options(['TGINT', 'TG', 'BFS'], 'TG'));
    take(box, select, 'Terminal ปลายทาง');
    [['ctfDate', 'date', 'วันที่ส่ง'], ['ctfTime', 'time', 'เวลา'], ['ctfDriver', 'text', 'ชื่อคนขับ'], ['ctfPlate', 'text', 'ทะเบียนรถ'], ['ctfVehicle', 'text', 'ชนิดรถ'], ['ctfRelease', 'text', 'ผู้ปล่อยสินค้า']].forEach(function (f) {
      take(box, el('input', { id: f[0], type: f[1], autocomplete: 'off' }), f[2]);
    });
    [['ctfPermit', 'ถ่ายรูปเอกสาร Permit'], ['ctfLithium', 'ถ่ายรูปเอกสาร Lithium']].forEach(function (f) {
      var part = el('div', { id: f[0] + 'Box' }); box.appendChild(part);
      take(part, el('input', { id: f[0], type: 'file', accept: 'image/*,application/pdf', capture: 'environment', multiple: 'multiple' }), f[1]);
    });
    keep(box, [el('button', { type: 'button', id: 'ctfIssueBtn' }, 'ออกใบ Cargo Transfer')]);
    $('ctfIssueBtn').addEventListener('click', function (event) {
      var j = job();
      if (!j) return;
      runAction(event.currentTarget, async function () {
        var permit = await filesToCompressedBase64($('ctfPermit'));
        var lithium = await filesToCompressedBase64($('ctfLithium'));
        await window.api('/api/outbound/transfer-form', {
          action: 'issue', houses: [j.houseNumber], transferDate: val('ctfDate'), transferTime: val('ctfTime'), transferFrom: 'WH3', transferTo: val('ctfTo'),
          driverName: val('ctfDriver'), vehiclePlate: val('ctfPlate'), vehicleType: val('ctfVehicle'), releaseBy: val('ctfRelease'), permitFiles: permit, lithiumFiles: lithium
        });
        toast('ออกใบ Cargo Transfer แล้ว');
      });
    });
  }
  function needsLithiumDoc(j) { try { return lithiumDocStillNeeded(j); } catch (e) { return false; } }
  // Filled once per House from the queue booking; what someone types after that stays.
  function fillCtf(j) {
    $('ctfLithiumBox').hidden = !needsLithiumDoc(j);
    var box = $('owCtf');
    if (box.getAttribute('data-house') === j.houseNumber) return;
    box.setAttribute('data-house', j.houseNumber);
    var now = new Date(Date.now() + 7 * 3600000).toISOString(), u = user() || {}; // Bangkok time
    var set = { ctfDate: now.slice(0, 10), ctfTime: now.slice(11, 16), ctfDriver: j.aotDriverName, ctfPlate: j.aotVehiclePlate || j.vehiclePlate, ctfVehicle: j.aotVehicleType || j.vehicleType, ctfRelease: u.name };
    for (var id in set) $(id).value = set[id] || '';
    // The driver is changed in one place, the box above, so the form and the driver's phone always agree.
    $('ctfDriver').readOnly = Boolean(j.aotDriverName);
    window.ScdDest.set($('ctfTo'), ['TG', 'TGINT', 'BFS'].indexOf(j.terminalDestination) >= 0 || window.ScdDest.isOther(j.terminalDestination) ? j.terminalDestination : 'TG');
    ['ctfPermit', 'ctfLithium'].forEach(function (id) { if (!hasFile(id)) return; $(id).value = ''; $(id).dispatchEvent(new Event('change', { bubbles: true })); });
  }
  // "อื่นๆ" needs the warehouse name.
  function noDest(id) { var p = window.ScdDest.missing(val(id)); if (p) { window.ScdDest.sync($(id)); why(p, id + 'Name'); } return Boolean(p); }
  function issueCtf(j, key) {
    var fields = [['ctfDate', 'วันที่ส่ง'], ['ctfTime', 'เวลา'], ['ctfDriver', 'ชื่อคนขับ'], ['ctfPlate', 'ทะเบียนรถ'], ['ctfVehicle', 'ชนิดรถ'], ['ctfRelease', 'ผู้ปล่อยสินค้า']];
    for (var i = 0; i < fields.length; i++) if (!val(fields[i][0])) return why('ใส่' + fields[i][1] + 'ก่อน', fields[i][0]);
    if (noDest('ctfTo')) return;
    if (!hasFile('ctfPermit')) return why('ถ่ายรูปเอกสาร Permit ก่อน', 'ctfPermit');
    if (needsLithiumDoc(j) && !hasFile('ctfLithium')) return why('ถ่ายรูปเอกสาร Lithium ก่อน', 'ctfLithium');
    press(j, key, 'ctfIssueBtn');
  }

  // In the old form, a button back to the steps.
  function offerBack() {
    var panel = $('tab-outbound');
    if (!panel || $('owBack2')) return;
    var b = el('button', { type: 'button', id: 'owBack2' }, 'กลับไปหน้า Outbound แบบทีละขั้น');
    b.addEventListener('click', function () { try { sessionStorage.removeItem(OFF_KEY); } catch (e) {} location.reload(); });
    panel.insertBefore(b, panel.firstChild);
  }

  // The stage timer (KPI) starts with the first action of a stage; nobody presses "เริ่มขั้นตอน" any more.
  function startStage(j, key) {
    var s = stepOf(key);
    var tracked = j && s.stage && j.stepTracking && j.stepTracking[s.stage];
    if (!s.stage || (tracked && tracked.status && tracked.status !== 'NotStarted')) return Promise.resolve();
    return window.api('/api/activity/step', { houseNumber: j.houseNumber, userId: state.currentUserId, stepKey: s.stage, stepName: s.title, action: 'start' }).catch(function () {});
  }
  // ...and stops when everything in it is done.
  function finishStages(j) {
    if (!j || !j.stepTracking) return;
    ['outbound_locate', 'outbound_picking', 'outbound_delivery', 'outbound_terminal', 'outbound_close'].forEach(function (stage) {
      var t = j.stepTracking[stage], id = j.houseNumber + ':' + stage;
      if (!t || t.status !== 'InProgress' || finished[id]) return;
      try { if (outboundStepMissing(j, stage).length) return; } catch (e) { return; }
      finished[id] = true;
      window.api('/api/activity/step', { houseNumber: j.houseNumber, userId: state.currentUserId, stepKey: stage, stepName: stage, action: 'finish' }).catch(function () {});
    });
  }

  function press(j, key, id) {
    var b = $(id);
    if (!b) return;
    clicked[id] = true;
    b.disabled = false;
    startStage(j, key).then(function () { b.click(); render(); });
    render();
  }
  function hasFile(id) { var f = $(id); return Boolean(f && f.files && f.files.length); }
  function val(id) { return String(($(id) || {}).value || '').trim(); }

  // The main button of a step: [label, what it presses or a function].
  function action(key, j) {
    switch (key) {
      case 'scan': return ['เปิดงานนี้', function () {
        if (!val('terminalHouse')) return why('ยิงหรือพิมพ์เลข House ก่อน', 'terminalHouse');
        $('confirmOutboundHouseBtn').click();
      }];
      case 'locate': return ['เจอสินค้าแล้ว', function () {
        if (!val('outboundFoundScan')) return why('ยิงป้าย House ที่ตัวสินค้าก่อน', 'outboundFoundScan');
        press(j, key, 'locateGoodsBtn');
      }];
      case 'pick': return ['ยืนยันเบิกสินค้า', 'pickingBtn'];
      case 'ei': return ['ยืนยัน EI เซ็นแล้ว', function () {
        if (!hasFile('eiProofImage')) return why('แนบรูปเอกสารที่ EI เซ็นก่อน', 'eiProofImage');
        press(j, key, 'eiApproveBtn');
      }];
      case 'wh3docs': return ['ยืนยันเอกสาร WH3 ครบ', function () { if (!noDest('terminalDestination')) press(j, key, 'wh3DispatchCheckBtn'); }];
      case 'book': return ['บันทึกการจองคิว', function () {
        if (!pickedDriver()) return why(pickFirst(), 'owDriver');
        if (!val('aotVehiclePlate')) return why('ใส่ทะเบียนรถก่อน', 'aotVehiclePlate');
        press(j, key, 'aotBookingBtn');
      }];
      case 'approve': return ['อนุมัติคิว', 'aotApproveBtn'];
      // Master or Flight changed after QC: the server refuses to release goods until the pair is scanned.
      case 'oqc': return ['ผ่าน QC ขาออก', function () { checkQc(true); }];
      case 'report': return ['ส่งให้ WH3', function () {
        if (!val('rejReason')) return why('เลือกสาเหตุที่ Reject ก่อน', 'rejReason');
        if (val('rejReason') === 'Other' && val('rejNote').length < 5) return why('บอกสาเหตุ อย่างน้อย 5 ตัวอักษร', 'rejNote');
        if (!hasFile('rejFile')) return why('แนบเอกสาร Reject ก่อน', 'rejFile');
        press(j, key, 'rejReportBtn');
      }];
      case 'rprint': return ['พิมพ์แล้ว ส่งงานให้คนขับ', function () {
        if (!val('rejDriver')) return why(pickFirst(), 'rejDriver');
        press(j, key, 'rejPrintBtn');
      }];
      case 'rstore': return ['รับกลับเข้าคลังแล้ว', function () {
        if (!val('rejLocation')) return why('ยิงหรือพิมพ์ Location ก่อน', 'rejLocation');
        if (val('rejStoreNote').length < 3) return why('ใส่หมายเหตุของที่ตีกลับก่อน', 'rejStoreNote');
        press(j, key, 'rejStoreBtn');
      }];
      case 'rdriver': return [null];
      case 'load': if (j && j.pairScanRequired) return ['สแกนคู่ House + Master ก่อนโหลด', function () { pairScan(j); }];
      if (canIssueCtf(j, key, role())) return ['ออกใบ Cargo Transfer', function () { issueCtf(j, key); }];
      return j && j.wh3LoadingStartedAt ? ['โหลดเสร็จ ออกจาก WH3', function () {
        if (!hasFile('preLoadPhoto')) return why('ถ่ายรูปท้ายรถก่อนปิด', 'preLoadPhoto');
        press(j, key, 'loadBayBtn');
      }] : ['เริ่มโหลดที่ WH3', 'wh3LoadStartBtn'];
      case 'arrive': return j && j.queueReceivedAt ? ['รถถึง Terminal แล้ว', 'terminalArrivalBtn'] : ['ได้รับคิว Terminal แล้ว', 'terminalQueueReceivedBtn'];
      case 'tdocs': return ['ตรวจเอกสาร Terminal', 'validateDocBtn'];
      case 'weigh': return j && j.weighStartedAt ? ['บันทึกน้ำหนักและขนาด', function () {
        if (!val('terminalWeight') || !val('terminalDimension')) return why('ใส่น้ำหนักและขนาดก่อน', val('terminalWeight') ? 'terminalDimension' : 'terminalWeight');
        press(j, key, 'weightDimensionBtn');
      }] : ['เริ่มลงสินค้า', 'terminalUnloadStartBtn'];
      case 'xray': return [null];
      case 'inspect': return ['บันทึกค่าเปิดตรวจ', function () {
        var bad = window.TerminalInspection && window.TerminalInspection.check();
        if (bad) return why(bad[0], bad[1]);
        press(j, key, 'terminalInspectionBtn');
      }];
      case 'close': if (canPairScan(j, key, role())) return ['สแกนคู่ House + Master ก่อนปิดงาน', function () { pairScan(j); }];
      return ['ปิดงาน โหลดเสร็จ', function () {
        if (!val('trayNumber')) return why('ใส่เลข ULD / Pallet ก่อน', 'trayNumber');
        if (!hasFile('loadingImage') || !hasFile('loadingImage2')) return why('แนบ Loading Detail ให้ครบ 2 ใบ', hasFile('loadingImage') ? 'loadingImage2' : 'loadingImage');
        press(j, key, 'loadingBtn');
      }];
      case 'done': return ['สแกน House ถัดไป', nextHouse];
    }
    return [null];
  }
  function pairScan(j) {
    try { showTab('quality'); } catch (e) {}
    if (window.MobileQuality && window.MobileQuality.openFromOutbound) window.MobileQuality.openFromOutbound(j.houseNumber).catch(function (e) { try { toast(e.message); } catch (x) {} });
  }
  // `id`: the field the message is about. It is brought into view, ready to scan or type.
  function why(text, id) {
    var w = $('owWhy'); w.textContent = text || ''; w.hidden = !text;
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
    var r = $('owRoot');
    if (!r || !r.offsetParent) return;
    var box = scrollBox(r);
    box.scrollBy({ top: r.getBoundingClientRect().top - box.getBoundingClientRect().top - 12, behavior: 'smooth' });
  }
  function nextHouse() {
    why('');
    try { state.outboundUnlockedHouse = ''; state.outboundReturnMode = false; sessionStorage.removeItem(HOUSE_KEY); } catch (e) {}
    var input = $('terminalHouse'); if (input) { input.value = ''; setTimeout(function () { input.focus(); }, 50); }
    try { updateTerminalRequirements(); } catch (e) {}
    current = ''; render();
  }
  function onGo() {
    why('');
    var j = job(), key = current;
    if (!canAct(key, role()) || $('owGo').disabled) return;
    var a = action(key, j)[1];
    if (typeof a === 'function') return a();
    if (a) press(j, key, a);
  }
  function busyButton(key, j) {
    var a = action(key, j)[1];
    var ids = typeof a === 'string' ? [a] : { locate: ['locateGoodsBtn'], ei: ['eiApproveBtn'], book: ['aotBookingBtn'], inspect: ['terminalInspectionBtn'], oqc: ['oqcSaveBtn'], report: ['rejReportBtn'], rprint: ['rejPrintBtn', 'rejCancelBtn'], rstore: ['rejStoreBtn'], load: ['ctfIssueBtn', 'loadBayBtn'], weigh: ['weightDimensionBtn'], close: ['loadingBtn'], xray: ['xrayPassedBtn', 'rescanBtn', 'xrayHoldBtn'] }[key] || [];
    return ids.some(function (id) {
      var b = $(id);
      if (b && !b.disabled) clicked[id] = false;
      return Boolean(clicked[id] && b && b.disabled);
    });
  }

  // Houses received at WH3 and not closed at Terminal yet: tap one instead of typing.
  var jobsSig = '';
  function waitingJobs() {
    var all = []; try { all = (state.dashboard && state.dashboard.jobs) || []; } catch (e) {}
    return all.filter(function (j) { return j.inboundClosedAt && !j.terminalClosedAt && j.status !== 'Cancelled' && !j.csRejected; })
      .sort(function (a, b) { return (at(a.flightTime) || 9e15) - (at(b.flightTime) || 9e15); }).slice(0, 40);
  }
  function renderJobs() {
    var box = $('owJobs'); if (!box) return;
    var list = waitingJobs(), r = role();
    var sig = r + '|' + list.map(function (j) { return j.houseNumber + ':' + stepFor(j); }).join('|');
    if (sig === jobsSig) return;
    jobsSig = sig;
    if (!list.length) { box.innerHTML = '<p class="ow-empty">ยังไม่มี House ที่รอส่งออก</p>'; return; }
    // My turn first, then the rest by flight time.
    var me = (user() || {}).id;
    list.sort(function (a, b) { return (myTurn(b, stepFor(b), r, me) ? 1 : 0) - (myTurn(a, stepFor(a), r, me) ? 1 : 0); });
    box.innerHTML = '<p class="ow-list-h">รอส่งออก ' + list.length + ' House · แตะเพื่อเปิดงาน</p>' + list.map(function (j) {
      var s = stepOf(stepFor(j)), mine = myTurn(j, s.key, r, me);
      var flight = j.flightNumber || j.flightNo || '';
      return '<button type="button" class="ow-card ow-pick" data-ow-house="' + esc(j.houseNumber) + '"><b>' + esc(j.houseNumber) + '</b>' +
        '<small>' + esc(j.customerName || '') + (flight ? ' · ' + esc(flight) : '') + (j.flightTime ? ' ' + esc(time(j.flightTime)) : '') + '</small>' +
        '<small>' + (mine ? '▶ ถึงตาคุณ: ' : 'รอ ' + esc(s.who || '') + ': ') + esc(s.title) + '</small></button>';
    }).join('');
    box.querySelectorAll('[data-ow-house]').forEach(function (b) {
      // A second tap while the screen changes must not press the next step's button.
      b.addEventListener('click', function () { if (current !== 'scan') return; $('terminalHouse').value = b.getAttribute('data-ow-house'); onGo(); });
    });
  }

  function houseCard(j) {
    if (!j) return '';
    var st = ''; try { st = jobStatusTh(j.status); } catch (e) { st = j.status || ''; }
    var dest = j.terminalDestination ? ' · ' + esc(j.terminalDestination) : '';
    return '<div class="ow-house"><div><b>' + esc(j.houseNumber) + '</b><br><small>' + esc(j.customerName || '') + dest + '</small></div><small>' + esc(st) + '</small></div>';
  }
  function rows(list) { return '<div class="ow-card">' + list.map(function (r) { return '<div class="ow-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1] || '-') + '</b></div>'; }).join('') + '</div>'; }

  function stepInfo(key, j) {
    if (!j) return;
    if (key === 'oqc') {
      var q = j.outboundQc;
      $('oqcInfo').innerHTML = q && !q.passed ? '<div class="ow-block">⚠ ตรวจครั้งก่อนไม่ผ่าน: ' + esc(q.note) + ' (' + esc(q.byName || q.by) + ' ' + esc(time(q.at)) + ')</div>' : '';
    }
    if (key === 'rprint') {
      if (WH.indexOf(role()) >= 0) loadDrivers();
      var sig = j.houseNumber + '|' + j.terminalReject.reportedAt;
      if ($('rejInfo').getAttribute('data-sig') !== sig) {
        $('rejInfo').setAttribute('data-sig', sig);
        $('rejInfo').innerHTML = rejectInfo(j) + (j.terminalReject.files || []).map(function (f, i, all) { return '<a class="ow-doc" target="_blank" rel="noopener" href="' + esc(apiUrl(f.url)) + '">เปิดเอกสารเพื่อพิมพ์' + (all.length > 1 ? ' ' + (i + 1) : '') + '</a>'; }).join('');
        fillDrivers('rejDriver', j.terminalReject.driverId || j.outboundDriverId);
      }
      if (drivers && !$('rejDriver').options.length) fillDrivers('rejDriver', j.outboundDriverId);
    }
    if (key === 'rdriver') $('rejWaitInfo').innerHTML = rejectInfo(j);
    if (key === 'rstore') $('rejStoreInfo').innerHTML = rejectInfo(j) + (j.releasedLocationId ? '<p class="ow-done">Location เดิม: ' + esc(j.releasedLocationId) + '</p>' : '');
    if (key === 'approve') $('owApproveInfo').innerHTML = rows([['ปลายทาง', j.terminalDestination], ['ทะเบียนรถ', j.aotVehiclePlate || j.vehiclePlate], ['คนขับ', j.aotDriverName || j.driverName], ['เลขคิว', j.aotQueueNo], ['จองเมื่อ', time(j.aotBookedAt)]]);
    if (key === 'load') {
      var issue = canIssueCtf(j, key, role());
      // The long form just closed (issued): bring the step and its next button back on screen.
      if (!issue && !$('owCtf').hidden) setTimeout(showStepTop, 60);
      $('owCtf').hidden = !issue;
      if (issue) fillCtf(j);
      $('owLoadInfo').innerHTML = j.wh3LoadingStartedAt ? '<p class="ow-done">✓ เริ่มโหลดเมื่อ ' + esc(time(j.wh3LoadingStartedAt)) + '</p>' : '';
      $('owLoadPhoto').hidden = !j.wh3LoadingStartedAt;
    }
    if (key === 'arrive') $('owArriveInfo').innerHTML = rows([['ออกจาก WH3', time(j.goodsLoadedAt)], ['คนขับแจ้งออกรถ', j.driverDepartedWh3At ? time(j.driverDepartedWh3At) : ''], ['คนขับแจ้งถึง Terminal', j.driverArrivedTerminalAt ? time(j.driverArrivedTerminalAt) : ''], ['คนขับเปิดประตูลงของ', j.driverUnloadOpenedAt ? time(j.driverUnloadOpenedAt) : ''], ['คนขับลงของเสร็จ', j.driverUnloadedAt ? time(j.driverUnloadedAt) : ''], ['ทะเบียนรถ', j.aotVehiclePlate || j.vehiclePlate], ['ปลายทาง', j.terminalDestination]]) +
      (j.queueReceivedAt ? '<p class="ow-done">✓ ได้รับคิว Terminal เมื่อ ' + esc(time(j.queueReceivedAt)) + '</p>' : '');
    if (key === 'weigh') {
      $('owWeighInfo').innerHTML = j.weighStartedAt ? '<p class="ow-done">✓ เริ่มลงสินค้าเมื่อ ' + esc(time(j.weighStartedAt)) + '</p>' : '';
      $('owWeighFields').querySelectorAll('label.ow-l, input').forEach(function (n) { n.hidden = !j.weighStartedAt; });
    }
    if (key === 'xray') {
      var again = j.xrayStatus === 'Hold' ? 'House นี้ถูก Hold ไว้ เมื่อแก้ไขแล้วเลือกผลใหม่ได้' : (j.requiresRescan || j.status === 'ReXRayRequired') ? 'ต้อง X-Ray ใหม่ (ครั้งที่ ' + ((Number(j.reXrayCount) || 1) + 1) + ')' : '';
      $('owXrayInfo').innerHTML = rows([['น้ำหนัก', j.terminalWeight ? j.terminalWeight + ' kg' : ''], ['ขนาด', j.terminalDimension]]) + (again ? '<div class="ow-block">⚠ ' + esc(again) + '</div>' : '');
    }
    if (key === 'close') $('owCloseInfo').innerHTML = window.TerminalInspection ? rows([['ค่าเปิดตรวจ', window.TerminalInspection.describe(j.terminalInspection)]]) : '';
    if (key === 'locate') {
      var info = $('outboundLocationInfo');
      if (info && !info.textContent.trim()) info.textContent = 'Location: ' + (j.warehouseLocation || j.locationId || '-');
    }
  }

  function render() {
    if (!built) return;
    var j = job();
    // Returned goods use the old return form; the steps come back with "กลับ Flow ปกติ".
    var returning = Boolean(j && state.outboundReturnMode);
    document.body.classList.toggle('ow-on', !returning);
    $('owRoot').hidden = returning;
    if (returning) return;
    finishStages(j);
    clearCargoPhotos(j ? j.houseNumber : '');
    // A House leaves this person's list once it moves past their part (e.g. WH3 after it leaves WH3).
    var handed = !j && Boolean(state.outboundUnlockedHouse);
    var key = handed ? 'done' : stepFor(j), r = role(), me = (user() || {}).id;
    if (rejectOpen && canReject(j, key, r)) key = 'report';
    if (j && changing === j.houseNumber && key === 'rdriver') key = 'rprint';
    if (key === 'close' && reinspect === j.houseNumber) key = 'inspect';
    var info = key === 'report' ? { key: key, title: 'Terminal Reject', hint: 'เลือกสาเหตุ แนบเอกสาร แล้วส่งให้ WH3 พิมพ์', roles: TERMINAL, who: 'ทีม Terminal' } : stepOf(key);
    var track = REJECT_STEPS.indexOf(info) >= 0 ? REJECT_STEPS : STEPS, idx = Math.max(0, track.indexOf(info));
    var mine = key === 'report' || myTurn(j, key, r, me);
    if (key !== current) {
      var moved = Boolean(current); // not on first load: the job menu above stays in view
      current = key;
      why('');
      document.querySelectorAll('#owBody .ow-step').forEach(function (s) { s.hidden = s.getAttribute('data-step') !== key; });
      $('owBar').innerHTML = track.map(function (s, i) { return '<i class="' + (i < idx ? 'd' : i === idx ? 'a' : '') + '"></i>'; }).join('');
      $('owK').textContent = key === 'done' ? '' : key === 'report' ? info.who : (track === STEPS ? 'ขั้นที่ ' : 'ของ Reject ขั้นที่ ') + (idx + 1) + ' จาก ' + (track === STEPS ? STEPS.length - 1 : track.length) + (info.who && key !== 'report' ? ' · ' + info.who : '');
      $('owTitle').textContent = info.title;
      $('owBackBtn').style.visibility = key === 'scan' ? 'hidden' : 'visible';
      $('owReturn').style.visibility = key === 'scan' || track === REJECT_STEPS || key === 'report' || key === 'done' || (j && j.terminalArrivedAt) || WH.indexOf(role()) < 0 ? 'hidden' : 'visible';
      if (key === 'scan') { var input = $('terminalHouse'); if (input) setTimeout(function () { input.focus(); }, 50); }
      if (moved) showStepTop();
    }
    $('owHint').textContent = mine ? info.hint : '';
    $('owHouse').innerHTML = key === 'scan' ? '' : houseCard(j);
    $('owJobs').hidden = key !== 'scan';
    if (key === 'scan') renderJobs(); else jobsSig = '';
    stepInfo(key, j);
    renderDriver(key, j, r);
    secondButton(key, j, r);
    var all = []; try { all = (state.dashboard && state.dashboard.jobs) || []; } catch (e) {}
    var block = key === 'scan' || key === 'done' || canIssueCtf(j, key, r) ? '' : blocker(j, key, all);
    // Someone who may scan gets the scan button; the reason stays on screen without locking it.
    var scanHere = key === 'close' && canPairScan(j, key, r), reason = block;
    if (scanHere) block = '';
    var note = (key === 'close' && reason) || key === 'scan' || key === 'done' ? '' : notice(j, key, all);
    $('owBlock').hidden = !reason && !note;
    $('owBlock').textContent = (reason ? ['⚠ ' + reason] : []).concat(note ? note.split('\n').map(function (n) { return 'ℹ ' + n; }) : []).join('\n');
    // Not my turn: say who it is waiting for; the step's form stays hidden.
    var wait = $('owWait');
    wait.hidden = mine;
    var own = key === 'oqc' && canAct(key, r) ? inboundWork(j, me) : [];
    if (own.length) wait.innerHTML = '<b>ให้พนักงาน WH คนอื่นตรวจ</b>คุณทำขาเข้าของ House นี้แล้ว (' + esc(own.join(', ')) + ') QC ขาออกต้องเป็นคนที่ไม่ได้ทำขาเข้า';
    else if (key === 'rdriver') wait.innerHTML = '<b>รอคนขับ ' + esc(j.terminalReject.driverName) + '</b>งานขึ้นในมือถือคนขับแล้ว ให้ถือเอกสารที่พิมพ์ไปยืนยันกับ Terminal และรับของกลับ';
    else if (!mine) wait.innerHTML = '<b>รอ ' + esc(info.who || '') + '</b>ขั้นนี้เป็นหน้าที่ของ' + esc(info.who || '') + ' เมื่อทำเสร็จ หน้านี้จะไปขั้นต่อไปเอง';
    document.querySelectorAll('#owBody .ow-form').forEach(function (f) { f.hidden = !mine; });
    if (key === 'done') $('owDone').innerHTML = j ? '<div class="ow-card"><b>' + esc(j.houseNumber) + ' ส่งออกเสร็จแล้ว ✓</b><small>ปิดงานเมื่อ ' + esc(time(j.terminalClosedAt)) + ' · พร้อมวางบิล</small></div>'
      : handed ? '<div class="ow-card"><b>' + esc(state.outboundUnlockedHouse) + ' ส่งต่อแล้ว ✓</b><small>ขั้นต่อไปเป็นหน้าที่ของทีมอื่น งานนี้จึงไม่อยู่ในรายการของคุณแล้ว</small></div>' : '';
    $('owTitle').textContent = handed ? 'ส่งต่อเรียบร้อย' : info.title;
    var a = action(key, j), go = $('owGo');
    go.hidden = !a[0] || !mine;
    var busy = busyButton(key, j);
    document.querySelectorAll('#owRoot .ow-xray button').forEach(function (b) { b.disabled = busy || Boolean(block); });
    if (a[0] && mine) {
      go.textContent = busy ? 'กำลังบันทึก…' : a[0];
      go.disabled = Boolean(block) || busy;
    }
  }

  function tick() {
    if (!eligible()) { if (built) location.reload(); return; }
    if (off()) { offerBack(); return; }
    if (!built) build();
    restore();
    render();
  }
  function start() { tick(); setInterval(tick, 1000); document.addEventListener('change', function () { if (built) render(); }, true); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 700); }); else setTimeout(start, 700);
})(typeof window !== 'undefined' ? window : globalThis);
