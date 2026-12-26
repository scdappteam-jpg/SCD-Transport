'use strict';
// The measuring form (วัดได): pieces and length x width x height in cm, one row per size.
// Used by the receiving wizard and by the Tag/QC screen. The server checks and saves the sizes.
(function (root) {
  var KEYS = [['pcs', 'จำนวนชิ้น'], ['l', 'ยาว'], ['w', 'กว้าง'], ['h', 'สูง']];
  var num = function (v) { var s = String(v == null ? '' : v).trim(); return s === '' ? NaN : Number(s); };
  // First thing missing in the rows: { row, key, text }, or null when every row is complete.
  function problem(rows) {
    for (var i = 0; i < rows.length; i++) for (var k = 0; k < KEYS.length; k++) {
      var key = KEYS[k][0], n = num(rows[i][key]);
      if (!(n > 0) || (key === 'pcs' && n % 1 !== 0)) return { row: i, key: key, text: 'รายการที่ ' + (i + 1) + ': ใส่' + KEYS[k][1] + (key === 'pcs' ? 'เป็นเลขเต็ม' : ' (ซม.)') };
    }
    return rows.length ? null : { row: 0, key: 'pcs', text: 'ใส่ขนาดอย่างน้อย 1 รายการ' };
  }
  // pieces: in rows with a full size (really measured); typed: in every row.
  function totals(rows) {
    var pcs = 0, typed = 0, cm3 = 0;
    rows.forEach(function (r) { var p = num(r.pcs), v = p * num(r.l) * num(r.w) * num(r.h); if (p > 0) typed += p; if (v > 0) { pcs += p; cm3 += v; } });
    return { pieces: pcs, typed: typed, cbm: Math.round(cm3 / 1000) / 1000 };
  }
  function receivedPieces(job) {
    var counts = (job && job.inboundReceipt && job.inboundReceipt.counts) || {};
    return Object.keys(counts).reduce(function (sum, u) { return sum + (Number(counts[u]) || 0); }, 0);
  }
  var api = { problem: problem, totals: totals, receivedPieces: receivedPieces };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.InboundMeasure = api;
  if (typeof document === 'undefined') return;

  var css = '.im-row{border:1px solid #cbd5e1;border-radius:14px;padding:10px 12px;margin:8px 0;background:#fff}' +
    '.im-head{display:flex;justify-content:space-between;align-items:center;min-height:44px;color:#0f172a;font-weight:700}' +
    '.im-head span{white-space:nowrap}.im-head button{width:auto!important;flex:none;margin:0!important;min-height:44px;padding:0 12px;background:none!important;color:#b91c1c!important;border:0!important;box-shadow:none!important;font-size:15px}' +
    '.im-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.im-grid label{display:block;color:#334155;font-size:15px;line-height:1.6;margin:0}' +
    '.im-grid label.im-pcs{grid-column:1/-1}.im-grid input{width:100%;box-sizing:border-box;min-height:52px;font-size:22px;font-weight:700;text-align:center}' +
    '.im-add{display:block;width:100%;min-height:48px;margin:6px 0 10px;border-radius:12px;font-weight:700;border:1.5px dashed #2563eb!important;background:#eff6ff!important;color:#1d4ed8!important}' +
    '.im-sum{margin:6px 0;color:#0f172a;font-size:16px;line-height:1.6}';

  // house: House number; received: pieces counted; rows: sizes saved before (optional).
  api.mount = function (box, options) {
    if (!document.getElementById('imStyle')) { var s = document.createElement('style'); s.id = 'imStyle'; s.textContent = css; document.head.appendChild(s); }
    var received = Number(options.received) || 0;
    var rows = options.rows && options.rows.length ? options.rows.map(function (r) { return { pcs: r.pcs, l: r.l, w: r.w, h: r.h }; }) : [{ pcs: received || '', l: '', w: '', h: '' }];
    box.setAttribute('data-no-i18n', '');
    function sum() {
      var t = totals(rows), el = box.querySelector('.im-sum');
      el.textContent = 'วัดแล้ว ' + t.pieces + (received ? ' จาก ' + received : '') + ' ชิ้น · ปริมาตรรวม ' + t.cbm + ' ลบ.ม.' + (received && t.pieces && t.typed !== received ? ' · จำนวนไม่เท่ายอดรับ ตรวจอีกครั้ง' : '');
    }
    function draw() {
      box.innerHTML = rows.map(function (r, i) {
        return '<div class="im-row"><div class="im-head"><span>ขนาดที่ ' + (i + 1) + '</span>' + (rows.length > 1 ? '<button type="button" data-im-del="' + i + '">ลบ</button>' : '') + '</div><div class="im-grid">' +
          KEYS.map(function (k) {
            return '<label' + (k[0] === 'pcs' ? ' class="im-pcs"' : '') + '>' + k[1] + (k[0] === 'pcs' ? '' : ' (ซม.)') +
              '<input type="number" min="0" step="' + (k[0] === 'pcs' ? '1' : '0.1') + '" inputmode="' + (k[0] === 'pcs' ? 'numeric' : 'decimal') + '" data-im-row="' + i + '" data-im-key="' + k[0] + '"></label>';
          }).join('') + '</div></div>';
      }).join('') + '<button type="button" class="im-add">+ เพิ่มอีกขนาด</button><p class="im-sum" role="status"></p>';
      box.querySelectorAll('[data-im-row]').forEach(function (input) { var v = rows[input.getAttribute('data-im-row')][input.getAttribute('data-im-key')]; input.value = v == null ? '' : v; });
      sum();
    }
    box.oninput = function (e) {
      var i = e.target.getAttribute && e.target.getAttribute('data-im-row');
      if (i == null) return;
      rows[i][e.target.getAttribute('data-im-key')] = e.target.value; sum();
    };
    box.onclick = function (e) {
      var del = e.target.closest('[data-im-del]');
      if (del) { rows.splice(Number(del.getAttribute('data-im-del')), 1); return draw(); }
      if (!e.target.closest('.im-add')) return;
      // The next size starts with the pieces not measured yet.
      var left = received - totals(rows).typed;
      rows.push({ pcs: left > 0 ? left : '', l: '', w: '', h: '' }); draw();
      box.querySelector('[data-im-row="' + (rows.length - 1) + '"][data-im-key="' + (left > 0 ? 'l' : 'pcs') + '"]').focus();
    };
    draw();
    return {
      save: function (afterQc) {
        var p = problem(rows);
        if (p) {
          var input = box.querySelector('[data-im-row="' + p.row + '"][data-im-key="' + p.key + '"]');
          if (input) { input.scrollIntoView({ block: 'center' }); input.focus({ preventScroll: true }); }
          return Promise.reject(new Error(p.text));
        }
        return root.api('/api/inbound/measure', { houseNumber: options.house, afterQc: Boolean(afterQc), rows: rows.map(function (r) { return { pcs: num(r.pcs), l: num(r.l), w: num(r.w), h: num(r.h) }; }) });
      }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
