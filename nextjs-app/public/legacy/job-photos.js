// All photos and files of one House, by work stage: view large, save one, or download a ZIP.
// Shared by the web (app.js) and the phone (mobile.js). Each page passes how to reach the API:
//   JobPhotos.open(houseNumber, { url: apiUrl, headers: () => ({ Authorization: ... }) })
(function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var opts = { url: function (p) { return p; }, headers: function () { return {}; } };
  var data = null, flat = [], viewing = -1, stageFilter = '', stepFilter = '';

  // Steps of the Orders page operation timeline → which files belong to each.
  var DOC_RE = /DriverReturnDoc|Lithium|^DG|CargoTransfer|EISign|TerminalReject|OutboundDocument|ReturnEvidence/;
  var STEPS = {
    pickup: { th: 'รับสินค้า (Pickup)', test: function (f) { return f.stage === 'pickup' || f.stage === 'wh3'; } },
    inbound: { th: 'รับเข้าคลัง (Inbound)', test: function (f) { return f.stage === 'inbound' || f.stage === 'quality'; } },
    docs: { th: 'ตรวจเอกสาร', test: function (f) { return DOC_RE.test(f.fileType); } },
    aot: { th: 'AOT Booking', test: function (f) { return f.fileType === 'TerminalQueueEvidence'; } },
    weight: { th: 'น้ำหนัก / Dimension', test: function (f) { return /^(MasterWeightSlip|TerminalArrivalEvidence|TransportEventEvidence|DriverTerminalGatePhoto|DriverDoorOpenPhoto|DriverUnloadDonePhoto)$/.test(f.fileType); } },
    xray: { th: 'X-Ray', test: function (f) { return /^Master(Re)?XRayEvidence$/.test(f.fileType); } },
    loading: { th: 'Loading Detail', test: function (f) { return /^(PreLoadPhoto|OutboundQcPhoto|DriverDepartPhoto|WH3PreDispatchEvidence|LoadingDetail(_\d+)?|PalletPhoto_\d+)$/.test(f.fileType); } },
    billing: { th: 'วางบิล (Billing)', test: function (f) { return f.stage === 'billing'; } }
  };
  function stepCounts(list) {
    var out = {};
    Object.keys(STEPS).forEach(function (k) { out[k] = 0; });
    (list.groups || []).forEach(function (g) { g.files.forEach(function (f) {
      Object.keys(STEPS).forEach(function (k) { if (STEPS[k].test(f)) out[k] += 1; });
    }); });
    return out;
  }
  // File list for one House, kept 30 seconds so the timeline can redraw without refetching.
  var cache = {};
  function fetchList(houseNumber) {
    var hit = cache[houseNumber];
    if (hit && Date.now() - hit.at < 30000) return hit.p;
    var p = fetch(opts.url('/api/jobs/photos?houseNumber=' + encodeURIComponent(houseNumber)), { headers: opts.headers() })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'โหลดรูปไม่สำเร็จ'); return j; }); });
    cache[houseNumber] = { at: Date.now(), p: p };
    p.catch(function () { delete cache[houseNumber]; });
    return p;
  }
  function counts(houseNumber, options) {
    if (options) { if (options.url) opts.url = options.url; if (options.headers) opts.headers = options.headers; }
    return fetchList(houseNumber).then(stepCounts);
  }

  var STATUS_TH = function (s) {
    try { if (typeof window.jobStatusTh === 'function') return window.jobStatusTh(s); } catch (e) { /* ignore */ }
    try { if (typeof window.statusLabelTh === 'function') return window.statusLabelTh(s); } catch (e) { /* ignore */ }
    return s || '';
  };
  var when = function (iso) {
    var d = new Date(iso);
    if (!isFinite(d.getTime())) return '';
    return d.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  var css = '' +
    '#jpRoot{position:fixed;inset:0;z-index:9000;background:#f4f6f9;display:flex;flex-direction:column;font-family:inherit;color:#0f172a;line-height:1.55}' +
    '#jpRoot[hidden]{display:none}' +
    // The phone app styles every button full width; the gallery sets its own sizes.
    '#jpRoot button,#jpView button{width:auto;flex:0 0 auto;margin:0;box-shadow:none;letter-spacing:0;text-transform:none}' +
    '#jpRoot .jp-head>div{flex:1;min-width:0}#jpRoot .jp-head h2{font-size:19px;line-height:1.35;overflow-wrap:anywhere}' +
    '#jpRoot .jp-head{display:flex;align-items:flex-start;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #e2e8f0}' +
    '#jpRoot .jp-head h2{margin:0;font-size:20px}#jpRoot .jp-head small{display:block;color:#475569;font-size:14px}' +
    '#jpRoot .jp-x{margin-left:auto;min-width:44px;min-height:44px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;font-size:20px;color:#0f172a}' +
    '#jpRoot .jp-body{overflow:auto;padding:12px 16px 32px;flex:1}' +
    '#jpRoot .jp-bar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}' +
    '#jpRoot .jp-chip{min-height:40px;padding:6px 12px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:14px}' +
    '#jpRoot .jp-chip[aria-pressed="true"]{background:#0b4ea2;border-color:#0b4ea2;color:#fff}' +
    '#jpRoot .jp-chip b{font-variant-numeric:tabular-nums}' +
    '#jpRoot .jp-zip{min-height:44px;padding:8px 14px;border-radius:10px;border:1.5px solid #0b4ea2;background:#fff;color:#0b4ea2;font-weight:700;font-size:15px}' +
    '#jpRoot .jp-zip[disabled]{opacity:.55}' +
    '#jpRoot section{margin:0 0 18px}#jpRoot section h3{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:0 0 8px;font-size:17px;line-height:1.4}' +
    '#jpRoot section h3 .jp-now{font-size:12px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-weight:700}' +
    '#jpRoot section h3 .jp-n{color:#475569;font-weight:400;font-size:14px}' +
    '#jpRoot section h3 .jp-zip{margin-left:auto;min-height:36px;padding:4px 10px;font-size:13px}' +
    '#jpRoot .jp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}' +
    '@media (max-width:600px){#jpRoot .jp-grid{grid-template-columns:repeat(2,1fr)}}' +
    '#jpRoot .jp-tile{width:100%;display:flex;flex-direction:column;text-align:left;padding:0;border:1px solid #e2e8f0;border-radius:12px;background:#fff;overflow:hidden;color:#0f172a}' +
    '#jpRoot .jp-tile img,#jpRoot .jp-tile .jp-pdf{width:100%;aspect-ratio:4/3;object-fit:cover;background:#e2e8f0;display:flex;align-items:center;justify-content:center;font-weight:700;color:#475569}' +
    '#jpRoot .jp-tile span{padding:6px 8px 8px;font-size:13px}#jpRoot .jp-tile span b{display:block;font-size:14px}' +
    '#jpRoot .jp-empty{color:#475569;font-size:14px;margin:0}' +
    '#jpRoot .jp-msg{padding:24px 0;text-align:center;color:#334155}' +
    '#jpView{position:fixed;inset:0;z-index:9001;background:rgba(15,23,42,.94);display:flex;flex-direction:column;color:#fff;line-height:1.55}' +
    '#jpView[hidden]{display:none}#jpView .jv-img{flex:1;display:flex;align-items:center;justify-content:center;min-height:0;padding:8px}' +
    '#jpView .jv-img img{max-width:100%;max-height:100%;object-fit:contain}#jpView .jv-img .jv-pdf{font-size:18px;text-align:center}' +
    '#jpView .jv-info{padding:8px 16px;font-size:14px}#jpView .jv-info b{font-size:16px;display:block}' +
    '#jpView .jv-act{display:grid;grid-template-columns:auto 1fr 1fr auto;gap:8px;padding:8px 12px 16px}' +
    '#jpView .jv-act button,#jpView .jv-act a{width:100%;min-height:48px;border-radius:12px;border:0;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;text-decoration:none}' +
    '#jpView .jv-nav{min-width:52px;background:#334155;color:#fff}#jpView .jv-save{background:#16a34a;color:#fff}#jpView .jv-open{background:#fff;color:#0f172a}' +
    '#jpView .jv-close{position:absolute;top:10px;right:12px;min-width:44px;min-height:44px;border-radius:10px;border:0;background:#334155;color:#fff;font-size:20px}' +
    // The "see all photos" button in the web job quick view.
    '.jqv-photos{display:block;width:100%;min-height:46px;margin:0 0 12px;border-radius:10px;border:1.5px solid #0b4ea2;background:#fff;color:#0b4ea2;font-weight:600;font-size:15px;cursor:pointer}' +
    '#jpRoot .jp-step{margin:0 0 12px;padding:8px 12px;border-radius:8px;background:#eff6ff;color:#1e3a8a;font-size:14px;line-height:1.5}' +
    '.op-step-photos{margin-top:8px;min-height:32px;padding:4px 10px;border-radius:999px;border:1px solid #0b4ea2;background:#fff;color:#0b4ea2;font-size:13px;font-weight:600;cursor:pointer}' +
    '.op-step-photos[hidden]{display:none}' +
    '.jqv-photos[hidden]{display:none}.shipment-hero .selected-order-photos{grid-column:1/-1;margin:8px 0 0}';
  (function addStyle() { var st = document.createElement('style'); st.id = 'jpStyle'; st.textContent = css; (document.head || document.documentElement).appendChild(st); })();

  function build() {
    if (document.getElementById('jpRoot')) return;
    var root = document.createElement('div');
    root.id = 'jpRoot'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('data-no-i18n', '');
    root.innerHTML = '<div class="jp-head"><div><h2 id="jpTitle">รูปทั้งหมดของงาน</h2><small id="jpSub"></small></div>' +
      '<button type="button" class="jp-x" id="jpClose" aria-label="ปิด">✕</button></div><div class="jp-body" id="jpBody"></div>';
    document.body.appendChild(root);
    var view = document.createElement('div');
    view.id = 'jpView'; view.hidden = true; view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true'); view.setAttribute('data-no-i18n', '');
    view.innerHTML = '<button type="button" class="jv-close" id="jvClose" aria-label="ปิดรูป">✕</button><div class="jv-img" id="jvImg"></div><div class="jv-info" id="jvInfo"></div>' +
      '<div class="jv-act"><button type="button" class="jv-nav" id="jvPrev" aria-label="รูปก่อนหน้า">‹</button>' +
      '<button type="button" class="jv-save" id="jvSave">บันทึกรูป</button><a class="jv-open" id="jvOpen" target="_blank" rel="noopener">เปิดไฟล์เต็ม</a>' +
      '<button type="button" class="jv-nav" id="jvNext" aria-label="รูปถัดไป">›</button></div>';
    document.body.appendChild(view);
    document.getElementById('jpClose').addEventListener('click', close);
    document.getElementById('jvClose').addEventListener('click', function () { show(-1); });
    document.getElementById('jvPrev').addEventListener('click', function () { show(viewing - 1); });
    document.getElementById('jvNext').addEventListener('click', function () { show(viewing + 1); });
    document.getElementById('jvSave').addEventListener('click', function () { if (flat[viewing]) saveFile(flat[viewing]); });
    document.getElementById('jpBody').addEventListener('click', function (e) {
      var t = e.target.closest('[data-jp-i]'); if (t) return show(Number(t.getAttribute('data-jp-i')));
      var z = e.target.closest('[data-jp-zip]'); if (z) return downloadZip(z.getAttribute('data-jp-zip'), z);
      var c = e.target.closest('[data-jp-stage]'); if (c) { stageFilter = c.getAttribute('data-jp-stage'); stepFilter = ''; render(); }
    });
    document.addEventListener('keydown', function (e) {
      if (document.getElementById('jpView').hidden) { if (e.key === 'Escape' && !root.hidden) close(); return; }
      if (e.key === 'Escape') show(-1); else if (e.key === 'ArrowLeft') show(viewing - 1); else if (e.key === 'ArrowRight') show(viewing + 1);
    });
  }

  function fileName(f) {
    var ext = (/\.([a-z0-9]{2,5})$/i.exec(f.url || '') || [])[1] || (f.isImage ? 'jpg' : 'pdf');
    return (data ? data.houseNumber + '_' : '') + (f.fileType || 'file') + '_' + f.fileId + '.' + ext;
  }

  function render() {
    var body = document.getElementById('jpBody');
    if (!data) { body.innerHTML = '<p class="jp-msg">กำลังโหลดรูป…</p>'; return; }
    flat = [];
    var chips = '<button type="button" class="jp-chip" data-jp-stage="" aria-pressed="' + (!stageFilter && !stepFilter) + '">ทั้งหมด <b>' + data.total + '</b></button>';
    data.groups.forEach(function (g) {
      if (!g.files.length && g.key !== data.currentStage) return;
      chips += '<button type="button" class="jp-chip" data-jp-stage="' + esc(g.key) + '" aria-pressed="' + (stageFilter === g.key) + '">' + esc(g.th) + ' <b>' + g.files.length + '</b></button>';
    });
    var step = STEPS[stepFilter];
    var html = '<div class="jp-bar">' + chips + '</div>';
    if (step) html += '<p class="jp-step">แสดงเฉพาะขั้น <b>' + esc(step.th) + '</b> · กด "ทั้งหมด" เพื่อดูทุกขั้น</p>';
    html += '<div class="jp-bar"><button type="button" class="jp-zip" data-jp-zip=""' + (data.total ? '' : ' disabled') + '>ดาวน์โหลดทั้งหมด (.zip)</button></div>';
    var shown = 0;
    data.groups.forEach(function (g) {
      if (stageFilter && g.key !== stageFilter) return;
      var now = g.key === data.currentStage;
      if (step) { g = { key: g.key, th: g.th, files: g.files.filter(step.test) }; if (!g.files.length) return; }
      else if (!g.files.length && !now) return;
      shown += 1;
      html += '<section><h3>' + esc(g.th) + (now ? ' <span class="jp-now">ตอนนี้งานอยู่ขั้นนี้</span>' : '') +
        ' <span class="jp-n">' + g.files.length + ' ไฟล์</span>' +
        (g.files.length ? '<button type="button" class="jp-zip" data-jp-zip="' + esc(g.key) + '">ดาวน์โหลดขั้นนี้</button>' : '') + '</h3>';
      if (!g.files.length) html += '<p class="jp-empty">ยังไม่มีรูปในขั้นนี้</p>';
      else {
        html += '<div class="jp-grid">';
        g.files.forEach(function (f) {
          var i = flat.push(f) - 1;
          html += '<button type="button" class="jp-tile" data-jp-i="' + i + '" aria-label="' + esc(f.label + ' ' + when(f.createdAt)) + '">' +
            (f.isImage ? '<img alt="" data-jp-thumb="' + esc(f.fileId) + '" data-jp-full="' + esc(opts.url(f.url)) + '">' : '<div class="jp-pdf">PDF</div>') +
            '<span><b>' + esc(f.label) + '</b>' + esc(when(f.createdAt)) + (f.by ? '<br>' + esc(f.by) : '') + '</span></button>';
        });
        html += '</div>';
      }
      html += '</section>';
    });
    if (!shown) html += '<p class="jp-msg">' + (step ? 'ขั้นนี้ยังไม่มีรูปหรือไฟล์แนบ' : 'House นี้ยังไม่มีรูปหรือไฟล์แนบ') + '</p>';
    body.innerHTML = html;
    loadThumbs(body);
  }

  // Grid tiles use a small copy (~30 KB) from the server; the large view and saving keep the full file.
  // The thumb route needs the session header, so it is fetched and shown as a blob URL.
  var thumbs = {}, thumbQueue = [], thumbBusy = 0;
  function loadThumbs(root) {
    thumbQueue = [];
    Array.prototype.forEach.call(root.querySelectorAll('img[data-jp-thumb]'), function (img) {
      var id = img.getAttribute('data-jp-thumb');
      if (thumbs[id]) img.src = thumbs[id];
      else thumbQueue.push(img);
    });
    for (var i = 0; i < 4; i++) nextThumb();
  }
  function nextThumb() {
    if (thumbBusy >= 4 || !thumbQueue.length) return;
    var img = thumbQueue.shift(), id = img.getAttribute('data-jp-thumb');
    thumbBusy += 1;
    fetch(opts.url('/api/jobs/photos/thumb?fileId=' + encodeURIComponent(id)), { headers: opts.headers() })
      .then(function (r) { if (!r.ok) throw new Error('thumb'); return r.blob(); })
      .then(function (b) { thumbs[id] = URL.createObjectURL(b); img.src = thumbs[id]; })
      .catch(function () { img.src = img.getAttribute('data-jp-full'); })
      .then(function () { thumbBusy -= 1; nextThumb(); });
  }

  function show(i) {
    var view = document.getElementById('jpView');
    if (i < 0 || i >= flat.length) { view.hidden = true; viewing = -1; return; }
    viewing = i;
    var f = flat[i], src = opts.url(f.url);
    document.getElementById('jvImg').innerHTML = f.isImage ? '<img alt="' + esc(f.label) + '" src="' + esc(src) + '">' : '<div class="jv-pdf">ไฟล์ PDF<br>กด "เปิดไฟล์เต็ม" เพื่อดู</div>';
    document.getElementById('jvInfo').innerHTML = '<b>' + esc(f.label) + '</b>' + esc(when(f.createdAt)) + (f.by ? ' · ' + esc(f.by) : '') + ' · ' + (i + 1) + '/' + flat.length;
    var open = document.getElementById('jvOpen'); open.href = src;
    document.getElementById('jvSave').textContent = f.isImage ? 'บันทึกรูป' : 'บันทึกไฟล์';
    document.getElementById('jvPrev').disabled = i === 0;
    document.getElementById('jvNext').disabled = i === flat.length - 1;
    view.hidden = false;
  }

  function trigger(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  // On a phone, the share sheet has "Save image" (goes to the photo album); elsewhere it downloads.
  function saveFile(f) {
    var btn = document.getElementById('jvSave'); btn.disabled = true;
    fetch(opts.url(f.url)).then(function (r) { if (!r.ok) throw new Error('โหลดไฟล์ไม่สำเร็จ'); return r.blob(); }).then(function (blob) {
      var name = fileName(f);
      var file = typeof File === 'function' ? new File([blob], name, { type: blob.type || f.mimeType }) : null;
      if (file && navigator.canShare && navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: f.label }).catch(function () { /* closed */ });
      }
      trigger(blob, name);
    }).catch(function (e) { alert(e.message || 'บันทึกไม่สำเร็จ'); }).then(function () { btn.disabled = false; });
  }

  function downloadZip(stage, btn) {
    if (!data) return;
    var label = btn.textContent; btn.disabled = true; btn.textContent = 'กำลังรวมไฟล์…';
    var path = '/api/jobs/photos/zip?houseNumber=' + encodeURIComponent(data.houseNumber) + (stage ? '&stage=' + encodeURIComponent(stage) : '');
    fetch(opts.url(path), { headers: opts.headers() }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || 'ดาวน์โหลดไม่สำเร็จ'); });
      return r.blob();
    }).then(function (blob) {
      trigger(blob, 'SCD-' + data.houseNumber + (stage ? '-' + stage : '') + '-photos.zip');
    }).catch(function (e) { alert(e.message || 'ดาวน์โหลดไม่สำเร็จ'); }).then(function () { btn.disabled = false; btn.textContent = label; });
  }

  function open(houseNumber, options) {
    if (options) { if (options.url) opts.url = options.url; if (options.headers) opts.headers = options.headers; }
    build();
    data = null; stageFilter = ''; viewing = -1;
    stepFilter = options && STEPS[options.step] ? options.step : '';
    document.getElementById('jpTitle').textContent = 'รูปทั้งหมด · House ' + houseNumber;
    document.getElementById('jpSub').textContent = '';
    document.getElementById('jpRoot').hidden = false;
    document.body.style.overflow = 'hidden';
    render();
    delete cache[houseNumber];
    return fetchList(houseNumber)
      .then(function (j) {
        data = j;
        document.getElementById('jpSub').textContent = [j.customerName, STATUS_TH(j.status)].filter(Boolean).join(' · ');
        render();
      })
      .catch(function (e) { document.getElementById('jpBody').innerHTML = '<p class="jp-msg">' + esc(e.message || 'โหลดรูปไม่สำเร็จ') + '</p>'; });
  }

  function close() {
    var root = document.getElementById('jpRoot'); if (root) root.hidden = true;
    var view = document.getElementById('jpView'); if (view) view.hidden = true;
    document.body.style.overflow = '';
  }

  window.JobPhotos = { open: open, close: close, counts: counts, STEPS: STEPS };
})();
