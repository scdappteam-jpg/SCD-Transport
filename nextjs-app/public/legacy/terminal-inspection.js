'use strict';
// "Master นี้มีเปิดตรวจไหม": one card for the phone steps, the phone full form and the web Outbound page.
// It lives in #terminalInspectionBox and saves with #terminalInspectionBtn, once per Master
// (server: terminal-inspection.cjs). The total shows while the numbers are typed.
(function (root) {
  function key(job) { return String((job && (job.mawbNumber || job.masterNumber)) || '').replace(/[\s-]/g, '').toUpperCase(); }
  // An answer counts only for the Master it was given for.
  function answer(job) { var a = job && job.terminalInspection; return a && a.master === key(job) ? a : null; }
  function number(v) { var s = String(v == null ? '' : v).replace(/,/g, '').trim(); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; }
  function baht(n) { return Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 }); }
  function total(pallets, price) { var n = number(pallets) * number(price); return n > 0 ? Math.round(n * 100) / 100 : null; }
  function describe(a) {
    if (!a) return '';
    return a.opened ? (a.scope === 'all' ? 'เปิดทั้งหมด ' : 'เปิดบางส่วน ') + a.pallets + ' พาเลท × ' + baht(a.price) + ' = ' + baht(a.amount) + ' บาท' : 'ไม่มีเปิดตรวจ';
  }
  function houses(job, all) { var k = key(job); return k ? (all || []).filter(function (x) { return key(x) === k && x.status !== 'Cancelled'; }) : []; }
  // Pallets the Houses of this Master were received with; 0 when they are counted in another unit.
  function palletsOf(list) {
    return list.reduce(function (sum, x) {
      var c = x.packageCounts || {};
      return sum + Object.keys(c).reduce(function (n, u) { return n + (/^(PLTS?|PALLETS?)$/i.test(u) ? Number(c[u]) || 0 : 0); }, 0);
    }, 0);
  }
  // [message, field id] or null.
  function problem(v) {
    if (typeof v.opened !== 'boolean') return ['เลือกก่อนว่า Master นี้มีเปิดตรวจหรือไม่มี', 'tiYes'];
    if (!v.opened) return null;
    if (!v.scope) return ['เลือกว่าเปิดทั้งหมดหรือเปิดบางส่วน', 'tiAll'];
    if (!/^[1-9]\d*$/.test(String(v.pallets).replace(/,/g, ''))) return ['ใส่จำนวนพาเลทที่เปิดตรวจ', 'tiPallets'];
    if (!(number(v.pricePerPallet) > 0)) return ['ใส่ราคาเปิดตรวจต่อพาเลท', 'tiPrice'];
    if (v.askCustomer && !v.customerName) return ['Master นี้มีหลายลูกค้า เลือกลูกค้าที่จะเก็บค่าเปิดตรวจ', 'tiCustomer'];
    return null;
  }
  var api = { answer: answer, total: total, describe: describe, palletsOf: palletsOf, problem: problem };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.TerminalInspection = api;

  var CSS = '#terminalInspectionBox{line-height:1.6}#terminalInspectionBox .ti-q{margin:4px 0 8px;font-size:17px;font-weight:700;color:#0f172a}' +
    '#terminalInspectionBox .ti-two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 12px}' +
    '#terminalInspectionBox .ti-two button{min-height:54px;margin:0;padding:8px;border-radius:12px;border:2px solid #94a3b8!important;background:#fff!important;color:#0f172a!important;box-shadow:none!important;font-size:17px;font-weight:700;width:100%}' +
    '#terminalInspectionBox .ti-two button[aria-pressed=true]{border-color:#0b4ea2!important;background:#0b4ea2!important;color:#fff!important}' +
    '#terminalInspectionBox label{display:block;margin:10px 0 4px;font-weight:600;color:#0f172a}#terminalInspectionBox input,#terminalInspectionBox select{width:100%;min-height:50px;font-size:18px;box-sizing:border-box}' +
    '#terminalInspectionBox .ti-total{margin:12px 0 0;padding:12px 14px;border-radius:12px;background:#eef4fb;color:#0f172a;font-size:16px;font-variant-numeric:tabular-nums}#terminalInspectionBox .ti-total b{display:block;font-size:24px;color:#0b4ea2}' +
    '#terminalInspectionBox .ti-saved{margin:0 0 10px;color:#15803d;font-weight:600}#terminalInspectionBox [hidden]{display:none!important}';
  var opened, scope = '', seen = null;
  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jobs() { try { return (state.dashboard && state.dashboard.jobs) || []; } catch (e) { return []; } }
  function job() {
    var typed = String(($('terminalHouse') || {}).value || '').trim();
    if (!typed) return null;
    try { typed = normalizeHouseBarcode(typed); } catch (e) {}
    return jobs().filter(function (j) { return j.houseNumber === typed; })[0] || null;
  }
  function values() {
    return { opened: opened, scope: scope, pallets: $('tiPallets').value.trim(), pricePerPallet: $('tiPrice').value.trim(), askCustomer: !$('tiCustomerRow').hidden, customerName: $('tiCustomer').value };
  }
  function paint() {
    $('tiYes').setAttribute('aria-pressed', String(opened === true)); $('tiNo').setAttribute('aria-pressed', String(opened === false));
    $('tiAll').setAttribute('aria-pressed', String(scope === 'all')); $('tiSome').setAttribute('aria-pressed', String(scope === 'some'));
    $('tiMore').hidden = opened !== true;
    var v = values(), sum = total(v.pallets, v.pricePerPallet);
    $('tiTotal').innerHTML = sum === null ? 'ใส่จำนวนและราคา ระบบจะคูณให้' : esc(v.pallets) + ' พาเลท × ' + baht(number(v.pricePerPallet)) + ' บาท<b>' + baht(sum) + ' บาท</b>';
  }
  function choose(value) { scope = value; if (value === 'all' && !$('tiPallets').value) { var n = palletsOf(houses(job(), jobs())); if (n) $('tiPallets').value = n; } paint(); }
  // Fill the card when another House is opened or a saved answer arrives; never while someone types.
  function sync() {
    if (!$('tiYes')) return;
    var j = job(), a = answer(j), sig = j ? [j.houseNumber, key(j), a ? a.at : ''].join('|') : '';
    if (sig === seen) return;
    seen = sig;
    opened = a ? a.opened : undefined; scope = (a && a.scope) || '';
    $('tiPallets').value = a && a.pallets ? a.pallets : ''; $('tiPrice').value = a && a.price ? a.price : '';
    var list = houses(j, jobs()), names = list.map(function (x) { return String(x.customerName || '').trim(); }).filter(function (n, i, all) { return n && all.indexOf(n) === i; });
    $('tiCustomerRow').hidden = names.length < 2;
    $('tiCustomer').innerHTML = '<option value="">เลือกลูกค้า</option>' + names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('');
    $('tiCustomer').value = names.length > 1 && a && a.customerName ? a.customerName : '';
    $('tiQ').textContent = 'Master ' + (j && (j.mawbNumber || j.masterNumber) || '') + ' นี้มีเปิดตรวจไหม';
    $('tiSaved').hidden = !a; $('tiSaved').textContent = a ? '✓ บันทึกแล้ว: ' + describe(a) + (a.byName ? ' · ' + a.byName : '') : '';
    paint();
  }
  function build() {
    var box = $('terminalInspectionBox'), save = $('terminalInspectionBtn');
    if (!box || !save || $('tiYes')) return;
    var css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    box.setAttribute('data-no-i18n', '');
    box.innerHTML = '<p class="ti-saved" id="tiSaved" hidden></p><p class="ti-q" id="tiQ">Master นี้มีเปิดตรวจไหม</p>' +
      '<div class="ti-two" role="group" aria-labelledby="tiQ"><button type="button" id="tiYes" aria-pressed="false">มีเปิดตรวจ</button><button type="button" id="tiNo" aria-pressed="false">ไม่มี</button></div>' +
      '<div id="tiMore" hidden><div class="ti-two" role="group" aria-label="เปิดกี่พาเลท"><button type="button" id="tiAll" aria-pressed="false">เปิดทั้งหมด</button><button type="button" id="tiSome" aria-pressed="false">เปิดบางส่วน</button></div>' +
      '<label for="tiPallets">จำนวนพาเลทที่เปิดตรวจ</label><input id="tiPallets" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="จำนวนพาเลท">' +
      '<label for="tiPrice">ราคาเปิดตรวจต่อพาเลท (บาท)</label><input id="tiPrice" type="text" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="ราคาต่อ 1 พาเลท">' +
      '<div id="tiCustomerRow" hidden><label for="tiCustomer">เก็บค่าเปิดตรวจกับลูกค้า</label><select id="tiCustomer"></select></div>' +
      '<div class="ti-total" id="tiTotal" aria-live="polite"></div></div>';
    $('tiYes').addEventListener('click', function () { opened = true; paint(); });
    $('tiNo').addEventListener('click', function () { opened = false; paint(); });
    $('tiAll').addEventListener('click', function () { choose('all'); });
    $('tiSome').addEventListener('click', function () { choose('some'); });
    $('tiPallets').addEventListener('input', paint); $('tiPrice').addEventListener('input', paint);
    save.addEventListener('click', function (event) {
      runAction(event.currentTarget, async function () {
        var j = job(), v = values(), bad = problem(v);
        if (!j) throw new Error('เลือก House ก่อน');
        if (bad) throw new Error(bad[0]);
        var body = v.opened ? { opened: true, scope: v.scope, pallets: v.pallets, pricePerPallet: v.pricePerPallet, customerName: v.askCustomer ? v.customerName : undefined } : { opened: false };
        body.houseNumber = j.houseNumber;
        var data = await root.api('/api/outbound/terminal-inspection', body);
        document.dispatchEvent(new CustomEvent('terminal-inspection-saved', { detail: { houseNumber: j.houseNumber } }));
        toast('บันทึกแล้ว: ' + describe(data.inspection));
      });
    });
    sync(); setInterval(sync, 700);
  }
  api.check = function () { return problem(values()); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})(typeof window !== 'undefined' ? window : globalThis);
