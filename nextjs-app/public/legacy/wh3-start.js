'use strict';
// Work starts at WH3 (server: start-at-wh3.cjs). While the switch is on, CS and the pickup driver are
// out of the flow: WH3 scans a House or a Master, ticks the goods that arrived and starts receiving.
// Three parts: the arrival card (phone and web), the release document on the web page, and the switch.
(function (root) {
  var ROLES = ['Admin', 'Executive', 'WH3_TeamLeader', 'WH_Staff'];
  var UNIT = { PLT: 'พาเลท', CTN: 'กล่อง' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function amount(counts) { return Object.keys(counts || {}).map(function (u) { return counts[u] + ' ' + (UNIT[u] || u); }).join(' + '); }
  // What is sent for the ticked rows, or a message about what is still missing.
  function payload(rows, ticked, typed) {
    var houses = [], missing = '';
    (rows || []).forEach(function (r) {
      if (r.blocked || ticked.indexOf(r.houseNumber) < 0) return;
      var item = { houseNumber: r.houseNumber };
      if (!r.planKnown) {
        var t = typed[r.houseNumber] || {}, ok = ['PLT', 'CTN'].every(function (u) { return /^\d*$/.test(String(t[u] || '').trim()); });
        if (!ok || !(Number(t.PLT || 0) + Number(t.CTN || 0) > 0)) missing = missing || 'ใส่จำนวนพาเลทหรือกล่องของ House ' + r.houseNumber + ' ก่อน';
        item.counts = { PLT: String(t.PLT || '').trim(), CTN: String(t.CTN || '').trim() };
      }
      houses.push(item);
    });
    return { houses: houses, missing: houses.length ? missing : 'ติ๊ก House ที่ของมาถึงก่อน' };
  }
  var api = { payload: payload, amount: amount };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Wh3Start = api;

  function on() { try { return Boolean(state.dashboard && state.dashboard.startAtWh3); } catch (e) { return false; } }
  function role() {
    try { if (typeof currentWebUser === 'function') return (currentWebUser() || {}).role; } catch (e) {}
    try { return (currentUser() || {}).role; } catch (e) { return ''; }
  }
  api.active = function () { return on() && ROLES.indexOf(role()) >= 0; };

  var CSS = '.w3s{line-height:1.6;color:#0f172a;border:1px solid #94a3b8;border-radius:14px;background:#fff;padding:14px;margin:14px 0}.w3s[hidden]{display:none}' +
    '.w3s h3{margin:0 0 4px;font-size:18px;display:block!important}.w3s p{margin:0 0 10px;font-size:15px;color:#334155}' +
    '.w3s .w3s-row{display:flex!important;align-items:flex-start;gap:12px;min-height:52px;margin:8px 0;padding:10px 12px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;cursor:pointer;text-align:left}' +
    '.w3s .w3s-row:has(input[type=checkbox]:checked){border-color:#15803d;background:#f0fdf4}.w3s .w3s-row.off{cursor:default;background:#f8fafc}' +
    '.w3s .w3s-row>input{width:26px!important;height:26px!important;min-width:26px;min-height:0!important;margin:2px 0 0!important;padding:0!important}' +
    '.w3s .w3s-row b{font-size:17px;display:block;color:#0f172a}.w3s .w3s-row small{display:block;font-size:14px;color:#475569;font-weight:400}.w3s .w3s-row small.stop{color:#b45309;font-weight:600}' +
    '.w3s .w3s-qty{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 10px}.w3s .w3s-qty label{display:block;margin:0;font-size:14px;font-weight:600}.w3s .w3s-qty input{width:100%;min-height:48px;font-size:18px;box-sizing:border-box;border:1px solid #64748b;border-radius:10px;padding:6px 10px}' +
    '.w3s .w3s-go{width:100%;min-height:56px;margin-top:8px;border:0;border-radius:14px;background:#0b4ea2!important;color:#fff!important;font-size:18px;font-weight:700}.w3s .w3s-go:disabled{opacity:.55}' +
    '.w3s .w3s-alt{min-height:44px;padding:6px 14px;border-radius:10px;border:1.5px solid #0b4ea2!important;background:#fff!important;color:#0b4ea2!important;font-weight:700;box-shadow:none!important}' +
    '.w3s .w3s-msg{margin:10px 0 0;color:#b45309;font-weight:600}.w3s .w3s-msg:empty{display:none}.w3s .w3s-state{font-weight:700}.w3s ul{margin:0 0 10px;padding-left:20px;font-size:15px;color:#334155}';
  function style() { if (document.getElementById('w3sCss')) return; var s = document.createElement('style'); s.id = 'w3sCss'; s.textContent = CSS; document.head.appendChild(s); }
  function wait(work) { return root.ScdBusy && root.ScdBusy.run ? root.ScdBusy.run(work) : work(); }

  // The card: looks the number up, lists the Houses, and records the ones that arrived.
  api.card = function (box, query, done) {
    style(); box.className = 'w3s'; box.hidden = false; box.setAttribute('data-no-i18n', '');
    box.innerHTML = '<p role="status">กำลังค้นหา ' + esc(query) + '…</p>';
    return root.api('/api/inbound/start?query=' + encodeURIComponent(query), undefined, 'GET').then(function (data) { draw(box, query, data, done); }, function (error) {
      box.innerHTML = '<h3>ค้นหาไม่สำเร็จ</h3><p>' + esc(error.message || 'ลองใหม่อีกครั้ง') + '</p><button type="button" class="w3s-alt">ลองใหม่</button>';
      box.querySelector('button').addEventListener('click', function () { api.card(box, query, done); });
    });
  };
  function draw(box, query, data, done) {
    var rows = data.jobs || [], open = rows.filter(function (r) { return !r.blocked; }), typed = {};
    if (!rows.length) {
      box.innerHTML = '<h3>ไม่พบ ' + esc(query) + ' ในระบบ</h3><p>ตรวจเลขแล้วลองใหม่ ถ้าเลขถูกต้อง แจ้งผู้ดูแลให้นำเข้าหรือเปิดงานนี้ก่อน แล้วค่อยรับเข้า</p>';
      return;
    }
    box.innerHTML = '<h3>' + (open.length ? 'ของถึง WH3 แล้วใช่ไหม' : 'รับเข้าจากหน้านี้ไม่ได้') + '</h3>' +
      (open.length ? '<p>' + (rows.length > 1 ? 'พบ ' + rows.length + (data.more ? '+' : '') + ' House ติ๊กเฉพาะ House ที่ของมาถึงจริง' : 'ตรวจเลขและชื่อลูกค้าให้ตรงกับของ') + '</p>' : '') +
      (open.length > 1 ? '<button type="button" class="w3s-alt" data-all>เลือกทั้งหมด ' + open.length + ' House</button>' : '') +
      rows.map(function (r) {
        var info = '<b>' + esc(r.houseNumber) + '</b><small>' + esc(r.customerName || '-') + '</small><small>' + (r.master ? 'Master ' + esc(r.master) : 'ยังไม่มี Master') + (r.flightNo ? ' · ' + esc(r.flightNo) : '') + '</small>';
        if (r.blocked) return '<div class="w3s-row off"><div>' + info + '<small class="stop">' + esc(r.blocked) + '</small></div></div>';
        return '<label class="w3s-row"><input type="checkbox" value="' + esc(r.houseNumber) + '"' + (open.length === 1 ? ' checked' : '') + '><div>' + info + '<small>' + (r.planKnown ? 'ตามแผน ' + esc(amount(r.planned)) : 'ยังไม่มีจำนวนในระบบ') + '</small></div></label>' +
          (r.planKnown ? '' : '<div class="w3s-qty"><label>พาเลทที่มาถึง<input inputmode="numeric" maxlength="6" data-qty="PLT" data-house="' + esc(r.houseNumber) + '"></label><label>กล่องที่มาถึง<input inputmode="numeric" maxlength="6" data-qty="CTN" data-house="' + esc(r.houseNumber) + '"></label></div>');
      }).join('') + (data.more ? '<p>แสดง ' + rows.length + ' รายการแรก พิมพ์เลขให้ครบเพื่อหาให้ตรง</p>' : '') +
      (open.length ? '<button type="button" class="w3s-go"></button>' : '') + '<p class="w3s-msg" role="alert"></p>';
    var go = box.querySelector('.w3s-go'), msg = box.querySelector('.w3s-msg'), checks = Array.prototype.slice.call(box.querySelectorAll('input[type=checkbox]'));
    if (!go) return;
    var ticked = function () { return checks.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); };
    var paint = function () { var n = ticked().length; go.textContent = 'ของถึง WH3 แล้ว' + (n ? ' ' + n + ' House' : '') + ' · เริ่มรับเข้า'; msg.textContent = ''; };
    checks.forEach(function (c) { c.addEventListener('change', paint); });
    var all = box.querySelector('[data-all]');
    if (all) all.addEventListener('click', function () { checks.forEach(function (c) { c.checked = true; }); paint(); });
    box.querySelectorAll('[data-qty]').forEach(function (i) { i.addEventListener('input', function () { (typed[i.dataset.house] = typed[i.dataset.house] || {})[i.dataset.qty] = i.value; msg.textContent = ''; }); });
    paint();
    go.addEventListener('click', function () {
      var send = payload(rows, ticked(), typed);
      if (send.missing) { msg.textContent = send.missing; return; }
      go.disabled = true;
      wait(function () {
        return root.api('/api/inbound/start', { houses: send.houses }).then(function (r) {
          if (r && r.queued) throw new Error('สัญญาณขาด ยังไม่ได้บันทึก ลองกดอีกครั้ง');
          return done(send.houses.map(function (h) { return h.houseNumber; }));
        });
      }).then(function () { box.hidden = true; box.innerHTML = ''; }, function (error) { go.disabled = false; msg.textContent = error.message || 'บันทึกไม่สำเร็จ ลองใหม่'; });
    });
  }

  // Phone: a scanned number that is not being received yet opens the card under the scan button.
  api.open = function (query) {
    if (document.body.contains(document.getElementById('tab-inbound'))) try { smartScanGoTab('inbound'); } catch (e) {}
    var box = document.getElementById('wh3StartBox');
    if (!box) { box = document.createElement('div'); box.id = 'wh3StartBox'; }
    var before = document.getElementById('wwJobs') || document.getElementById('inboundJobInfo');
    if (before && box.nextSibling !== before) before.parentNode.insertBefore(box, before);
    var shown = api.card(box, query, function (houses) {
      return Promise.resolve(root.refresh()).then(function () {
        toast('บันทึกของถึง WH3 แล้ว ' + houses.length + ' House');
        if (houses.length === 1) unlockInboundWorkflow(houses[0], 'manual');
        else { var input = document.getElementById('scanHouse'); if (input) input.value = ''; }
      });
    });
    return Promise.resolve(shown).then(function () { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  };

  // Web "รับลงรถเข้า WH3": the arrival card, then the release document, for the House that is open.
  api.web = function (host, job, reload) {
    if (!host || !job || ROLES.indexOf(role()) < 0) return;
    if (!job.arrivedWh3At) { if (on()) api.card(host, job.houseNumber, reload); return; }
    if (!job.wh3StartAt || job.releaseDocumentReceivedAt) return;
    style(); host.className = 'w3s';
    host.innerHTML = '<h3>ใบตรวจปล่อย (Permit)</h3><p>ของถึง WH3 แล้ว แนบใบตรวจปล่อยก่อน จึงตรวจเอกสารและเปิดรับได้</p><label for="w3sRelease">รูปหรือไฟล์ใบตรวจปล่อย</label><input id="w3sRelease" type="file" accept="image/*,application/pdf" multiple><button type="button" class="w3s-go">บันทึกใบตรวจปล่อย</button><p class="w3s-msg" role="alert"></p>';
    var go = host.querySelector('.w3s-go'), msg = host.querySelector('.w3s-msg');
    go.addEventListener('click', function () {
      var input = host.querySelector('input');
      if (!input.files.length) { msg.textContent = 'เลือกรูปหรือไฟล์ใบตรวจปล่อยก่อน'; return; }
      go.disabled = true; msg.textContent = '';
      filesToCompressedBase64(input).then(function (files) { return root.api('/api/inbound/attach', { houseNumber: job.houseNumber, kind: 'release', files: files }); }).then(reload)
        .catch(function (error) { go.disabled = false; msg.textContent = error.message || 'แนบไม่สำเร็จ ลองใหม่'; });
    });
  };

  // Settings page: the switch. Only Admin can press it.
  api.settings = function (host) {
    style();
    var box = document.createElement('section'); host.insertBefore(box, host.firstChild); box.className = 'w3s';
    var show = function (s, note) {
      box.innerHTML = '<h3>เริ่มงานที่ WH3 รับเข้า</h3><p class="w3s-state">สถานะ: ' + (s.enabled ? 'เปิดอยู่' : 'ปิดอยู่ (ทำงานแบบเดิม)') + (s.updatedAt ? ' · ' + esc(s.updatedByName) + ' ' + esc(new Date(s.updatedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })) : '') + '</p>' +
        '<ul><li>ไม่ต้องรอ CS / Transport ยืนยันงาน งานที่เข้าระบบผ่านเลย</li><li>ไม่ใช้คนขับขารับ WH3 กด "ของถึง WH3" และแนบใบตรวจปล่อยเอง</li><li>คนขับขาออก WH3 → Terminal ยังต้องมีเหมือนเดิม</li><li>ปิดเมื่อไรก็กลับไปแบบเดิม ข้อมูลไม่หาย</li></ul>' +
        (s.canEdit ? '<button type="button" class="w3s-go">' + (s.enabled ? 'ปิดโหมดนี้ กลับไปแบบเดิม' : 'เปิดโหมดเริ่มงานที่ WH3') + '</button>' : '<p>เปิดหรือปิดได้เฉพาะ Admin</p>') + '<p class="w3s-msg" role="status">' + esc(note || '') + '</p>';
      var go = box.querySelector('.w3s-go');
      if (go) go.addEventListener('click', function () {
        if (!root.confirm(s.enabled ? 'กลับไปแบบเดิม? งานใหม่จะต้องเลือกคนขับขารับอีกครั้ง' : 'เปิดโหมดเริ่มงานที่ WH3? งานใหม่จะไม่ผ่าน CS และคนขับขารับ มีผลทันทีกับทุกคน')) return;
        go.disabled = true;
        root.api('/api/inbound/start-mode', { enabled: !s.enabled }).then(function (r) {
          try { state.dashboard.startAtWh3 = r.enabled; applyWebRoleVisibility(); } catch (e) {}
          show(r, r.enabled ? 'เปิดแล้ว' + (r.passed ? ' งานในคลังที่ค้าง CS ผ่านให้แล้ว ' + r.passed + ' House' : '') : 'ปิดแล้ว กลับไปทำงานแบบเดิม');
        }).catch(function (error) { go.disabled = false; box.querySelector('.w3s-msg').textContent = error.message; });
      });
    };
    box.innerHTML = '<p role="status">กำลังโหลด…</p>';
    return root.api('/api/inbound/start-mode', undefined, 'GET').then(show, function (error) { box.innerHTML = '<h3>เริ่มงานที่ WH3 รับเข้า</h3><p>' + esc(error.message) + '</p>'; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
