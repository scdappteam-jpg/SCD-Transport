'use strict';
// Where the goods go: Inter / TG / BFS, or "อื่นๆ" with the warehouse name typed in.
// Another warehouse is kept as one text, "อื่นๆ: <ชื่อคลัง>", in the option itself, so every reader of
// select.value (and every saved terminalDestination) works as before. The printed form shows only the name.
(function (root) {
  var OTHER = 'อื่นๆ', MAX = 60, NEEDED = 'เลือก "อื่นๆ" แล้ว ใส่ชื่อคลังที่จะไปด้วย';
  function text(v) { return String(v == null ? '' : v).trim(); }
  function isOther(v) { return text(v).indexOf(OTHER) === 0; }
  function nameOf(v) { return isOther(v) ? text(v).slice(OTHER.length).replace(/^\s*:\s*/, '').trim() : ''; }
  function valueFor(name) { var n = text(name).replace(/\s+/g, ' ').slice(0, MAX); return n ? OTHER + ': ' + n : OTHER; }
  function esc(v) { return text(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // The options for a form built from text. A value saved before this list existed stays selectable.
  function options(list, current) {
    var cur = text(current), all = list.slice();
    if (cur && !isOther(cur) && all.indexOf(cur) < 0) all.push(cur);
    return all.map(function (v) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v === 'TGINT' ? 'INTER' : v) + '</option>'; }).join('') +
      '<option value="' + esc(isOther(cur) ? cur : OTHER) + '" data-dest-other' + (isOther(cur) ? ' selected' : '') + '>อื่นๆ (ระบุ)</option>';
  }
  function missing(v) { return isOther(v) && !nameOf(v) ? NEEDED : ''; }
  var api = { OTHER: OTHER, NEEDED: NEEDED, isOther: isOther, nameOf: nameOf, valueFor: valueFor, options: options, missing: missing };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ScdDest = api;
  if (typeof document === 'undefined') return;

  function otherOption(select) { return select.querySelector('option[data-dest-other]'); }
  // Shows the name box right after the list only while "อื่นๆ" is chosen.
  function sync(select) {
    var option = otherOption(select), input = select._destName;
    if (!option) return;
    if (!option.selected) { if (input) input.hidden = true; return; }
    if (!input) {
      input = document.createElement('input');
      input.type = 'text'; input.maxLength = MAX; input.autocomplete = 'off';
      input.placeholder = 'ระบุชื่อคลังที่จะไป';
      input.setAttribute('aria-label', 'ชื่อคลังที่จะไป');
      input.setAttribute('data-no-i18n', '');
      input.setAttribute('data-dest-name', '');
      if (select.id) input.id = select.id + 'Name';
      input.style.cssText = select.style.cssText; input.style.marginTop = '6px';
      input._destSelect = select; select._destName = input;
    }
    if (select.nextElementSibling !== input) select.insertAdjacentElement('afterend', input);
    if (nameOf(option.value) !== text(input.value).replace(/\s+/g, ' ')) input.value = nameOf(option.value);
    input.hidden = false; input.disabled = select.disabled;
  }
  // Use this instead of select.value = ... so a saved "อื่นๆ: ..." is shown.
  api.set = function (select, value) {
    if (!select) return;
    var option = otherOption(select);
    if (option && isOther(value)) { option.value = valueFor(nameOf(value)); option.selected = true; }
    else { if (option) option.value = OTHER; select.value = value; }
    sync(select);
  };
  api.sync = sync;
  // '' when the list is fine; otherwise the reason, with the name box in view.
  api.check = function (select) {
    var problem = select ? missing(select.value) : '';
    if (problem) { sync(select); var input = select._destName; if (input && input.offsetParent) { input.scrollIntoView({ block: 'center' }); input.focus({ preventScroll: true }); } }
    return problem;
  };
  document.addEventListener('change', function (e) { if (e.target && e.target.matches && e.target.matches('select') && otherOption(e.target)) sync(e.target); });
  document.addEventListener('input', function (e) {
    var select = e.target && e.target._destSelect;
    if (!select) return;
    otherOption(select).value = valueFor(e.target.value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
})(typeof window !== 'undefined' ? window : globalThis);
