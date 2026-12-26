// Person history: search an employee by name, nickname or SCD code on the
// dashboard, attendance, staff and HR pages, then read their check-in/out,
// work steps, leave and OT for a date range.  The server only returns people
// the viewer may see.  window.PersonHistory = { mount }
(function () {
  const STYLE_ID = 'personHistoryStyle';
  const TYPES = {
    CheckIn: 'เช็คอินหน้างาน', RouteStarted: 'เริ่มออกรถ', PickupComplete: 'รับสินค้าเสร็จ', CargoIssued: 'ออกใบ Cargo', ArrivedWH3: 'ถึง WH3',
    ReleaseDocumentReceived: 'รับใบตรวจปล่อย', DockQueued: 'เข้าคิว Dock', DockAssigned: 'ได้ช่อง Dock', DockReleased: 'ปล่อยช่อง Dock', DockAutoReleased: 'ระบบปล่อยช่อง Dock',
    InboundDocumentCheck: 'ตรวจเอกสารรับเข้า', InboundOpened: 'เปิดรับเข้า', InboundMeasured: 'วัดไดขาเข้า', OutboundQcPassed: 'QC ขาออก ผ่าน', OutboundQcFailed: 'QC ขาออก ไม่ผ่าน', CargoSignedAtTerminal: 'Terminal เซ็นใบ Cargo', TerminalRejectReported: 'แจ้ง Reject', TerminalRejectCancelled: 'ยกเลิก Reject', TerminalRejectPrinted: 'พิมพ์เอกสาร Reject', TerminalRejectCollected: 'รับของ Reject กลับ', TerminalRejectStored: 'เก็บของ Reject เข้าคลัง', InboundClosed: 'ปิดรับเข้า', TwinScan: 'สแกนคู่', LocationAssigned: 'เก็บเข้า Location', LocationMove: 'ย้าย Location',
    DocUpload: 'แนบเอกสาร', CSConfirm: 'CS ยืนยัน', CSRejected: 'CS ตีกลับ', EIApproved: 'แนบเอกสาร EI เซ็น', OutboundLocationFound: 'หาของส่งออก', OutboundPicking: 'หยิบของส่งออก',
    WH3PreDispatchChecked: 'ตรวจก่อนออกจาก WH3', VehiclePlateSet: 'ระบุทะเบียนรถ', ArrivedAirport: 'ถึงสนามบิน', WeighStart: 'เริ่มชั่ง', WeightDimension: 'ชั่ง/วัดขนาด', XRay: 'X-Ray',
    Loading: 'โหลดสินค้า', LoadingDetailClosed: 'ปิดงานโหลด', TerminalDocValidated: 'ตรวจเอกสาร Terminal', PauseTime: 'หยุดเวลา', ResumeTime: 'เริ่มเวลาต่อ',
    ServiceRecorded: 'บันทึกงานบริการ', ServiceBilled: 'วางบิลงานบริการ', JobCancelledByAdmin: 'ยกเลิกงาน', CustomsPermitNoSet: 'ใส่เลขใบขน'
  };
  const LEAVE = { sick: 'ลาป่วย', personal: 'ลากิจ', vacation: 'ลาพักร้อน', other: 'ลาอื่น ๆ' };
  const STATUS = { pendingLead: 'รอหัวหน้า', pendingHr: 'รอ HR', approved: 'อนุมัติ', done: 'อนุมัติ', closed: 'ปิดรอบแล้ว', rejected: 'ไม่อนุมัติ', cancelled: 'ยกเลิก' };

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const bkk = iso => { const ms = Date.parse(iso || ''); return Number.isFinite(ms) ? new Date(ms + 7 * 36e5) : null; };
  const thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const day = ymd => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || ''); return m ? `${Number(m[3])} ${thMonths[Number(m[2]) - 1]} ${Number(m[1]) + 543 - 2500}` : esc(ymd || '-'); };
  const time = iso => { const d = bkk(iso); return d ? `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : ''; };
  const dayTime = iso => { const d = bkk(iso); return d ? `${d.getUTCDate()} ${thMonths[d.getUTCMonth()]} ${time(iso)}` : '-'; };
  const hours = minutes => minutes == null ? '-' : `${Math.floor(minutes / 60)} ชม. ${pad(minutes % 60)} น.`;
  const todayYmd = () => { const d = new Date(Date.now() + 7 * 36e5); return d.toISOString().slice(0, 10); };
  const minusDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
.ph-card{background:var(--surface,#fff);border:1px solid var(--line,#e3eaf3);border-radius:14px;padding:16px;margin:0 0 16px;line-height:1.6}
.ph-head{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:end}
.ph-head h3{margin:0;font-size:16px;flex:1 1 100%}
.ph-head p{margin:0;color:var(--muted,#5b6b84);font-size:13px;flex:1 1 100%}
.ph-field{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#475569;position:relative}
.ph-field.grow{flex:1 1 260px}
.ph-field input{min-height:44px;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px;font:inherit;font-size:15px;color:var(--ink,#172033);background:#fff}
.ph-field input:focus-visible{outline:2px solid var(--blue,#0b4ea2);outline-offset:1px}
.ph-btn{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--blue,#0b4ea2);background:var(--blue,#0b4ea2);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.ph-btn.ghost{background:#fff;color:var(--blue,#0b4ea2)}
.ph-list{position:absolute;top:100%;left:0;right:0;z-index:30;margin:4px 0 0;padding:4px;list-style:none;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 10px 24px rgba(15,23,42,.12);max-height:320px;overflow:auto}
.ph-list button{display:flex;width:100%;gap:10px;align-items:baseline;text-align:left;border:0;background:none;padding:10px;border-radius:8px;font:inherit;cursor:pointer;color:var(--ink,#172033)}
.ph-list button:hover,.ph-list button:focus-visible{background:#eef4ff;outline:none}
.ph-list b{min-width:70px;font-variant-numeric:tabular-nums}
.ph-list small{color:#64748b;margin-left:auto}
.ph-empty{padding:10px;color:#64748b}
.ph-result{margin-top:16px;border-top:1px solid var(--line,#e3eaf3);padding-top:14px}
.ph-person{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}
.ph-person strong{font-size:18px}
.ph-person span{color:#475569}
.ph-last{margin:8px 0 12px;padding:10px 12px;border-radius:10px;background:#f1f5f9;color:#334155}
.ph-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px}
.ph-tiles div{border:1px solid var(--line,#e3eaf3);border-radius:10px;padding:8px 12px}
.ph-tiles small{display:block;color:#64748b;font-size:12px}
.ph-tiles b{font-size:20px;font-variant-numeric:tabular-nums}
.ph-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.ph-tabs button{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;font:inherit;cursor:pointer;color:#334155}
.ph-tabs button[aria-selected=true]{background:var(--blue,#0b4ea2);border-color:var(--blue,#0b4ea2);color:#fff}
.ph-scroll{overflow-x:auto}
.ph-table{width:100%;border-collapse:collapse;font-size:14px}
.ph-table th,.ph-table td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line,#e3eaf3);vertical-align:top;white-space:nowrap}
.ph-table th{color:#64748b;font-weight:600;font-size:13px}
.ph-table td.num{font-variant-numeric:tabular-nums}
.ph-flag{display:inline-block;padding:0 8px;border-radius:999px;font-size:12px;background:#fff7ed;color:#9a3412;border:1px solid #fdba74}
.ph-ok{display:inline-block;padding:0 8px;border-radius:999px;font-size:12px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}
.ph-note{color:#64748b;font-size:13px;margin:8px 0 0}
.ph-error{color:#b91c1c;margin:8px 0 0}`;
    document.head.appendChild(style);
  }

  function mount(section, options) {
    if (!section || section.querySelector(':scope > .ph-card')) return;
    injectStyle();
    const opts = options || {};
    const url = path => (typeof opts.url === 'function' ? opts.url(path) : path);
    const headers = () => (typeof opts.headers === 'function' ? opts.headers() : {});
    const getJson = async path => {
      const res = await fetch(url(path), { headers: headers() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `โหลดไม่สำเร็จ (HTTP ${res.status})`);
      return data;
    };
    const uid = section.id || 'ph' + Math.random().toString(36).slice(2, 7);
    const card = document.createElement('section');
    card.className = 'ph-card';
    card.setAttribute('aria-label', 'ค้นหาประวัติพนักงาน');
    const to = todayYmd(), from = minusDays(to, 29);
    card.innerHTML = `
      <div class="ph-head">
        <h3>ค้นหาประวัติพนักงาน</h3>
        <p>พิมพ์ชื่อ ชื่อเล่น หรือรหัส SCD แล้วเลือกคน เพื่อดูการลงเวลา งานที่ทำ ลา และ OT ย้อนหลัง</p>
        <label class="ph-field grow" for="${uid}-q">ชื่อหรือรหัสพนักงาน
          <input id="${uid}-q" type="search" autocomplete="off" placeholder="เช่น SCD005 หรือ ชื่อเล่น" role="combobox" aria-expanded="false" aria-controls="${uid}-list">
          <ul id="${uid}-list" class="ph-list" role="listbox" hidden></ul>
        </label>
        <label class="ph-field" for="${uid}-from">ตั้งแต่<input id="${uid}-from" type="date" value="${from}"></label>
        <label class="ph-field" for="${uid}-to">ถึง<input id="${uid}-to" type="date" value="${to}"></label>
        <button type="button" class="ph-btn ghost" data-ph-clear hidden>ล้าง</button>
      </div>
      <div class="ph-result" aria-live="polite" hidden></div>`;
    section.prepend(card);
    const input = card.querySelector(`#${uid}-q`), list = card.querySelector(`#${uid}-list`);
    const fromEl = card.querySelector(`#${uid}-from`), toEl = card.querySelector(`#${uid}-to`);
    const result = card.querySelector('.ph-result'), clear = card.querySelector('[data-ph-clear]');
    let chosen = null, timer = 0, seq = 0, tab = 'attendance', last = null;

    const closeList = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
    async function suggest() {
      const q = input.value.trim();
      if (!q) { closeList(); return; }
      const my = ++seq;
      try {
        const data = await getJson('/api/people/history?q=' + encodeURIComponent(q));
        if (my !== seq) return;
        const people = data.people || [];
        list.innerHTML = people.length ? people.map((p, i) => `<li role="option"><button type="button" data-i="${i}"><b>${esc(p.code || '-')}</b><span>${esc(p.name)}${p.nickname ? ` (${esc(p.nickname)})` : ''}</span><small>${esc(p.position || p.role)}</small></button></li>`).join('')
          : '<li class="ph-empty">ไม่พบพนักงานที่คุณมีสิทธิ์ดู</li>';
        list.querySelectorAll('button[data-i]').forEach(btn => btn.addEventListener('click', () => choose(people[Number(btn.dataset.i)])));
        list.hidden = false; input.setAttribute('aria-expanded', 'true');
      } catch (error) {
        list.innerHTML = `<li class="ph-empty">${esc(error.message)}</li>`; list.hidden = false;
      }
    }
    function choose(person) {
      chosen = person; closeList();
      input.value = `${person.code ? person.code + ' · ' : ''}${person.name}`;
      clear.hidden = false; load();
    }
    async function load() {
      if (!chosen) return;
      result.hidden = false;
      result.innerHTML = '<p class="ph-note">กำลังโหลดประวัติ…</p>';
      try {
        last = await getJson(`/api/people/history?userId=${encodeURIComponent(chosen.id)}&from=${encodeURIComponent(fromEl.value)}&to=${encodeURIComponent(toEl.value)}`);
        render();
      } catch (error) { result.innerHTML = `<p class="ph-error">${esc(error.message)}</p>`; }
    }
    function lastLine(a) {
      if (!a) return 'ยังไม่เคยลงเวลาในระบบ';
      const out = a.checkOutTime ? `ออกงาน <b>${dayTime(a.checkOutTime)}</b>` : a.missingCheckOut ? 'ไม่ได้เช็คเอาต์ (ระบบปิดรอบให้)' : 'ยังไม่เช็คเอาต์';
      return `ลงเวลาล่าสุด: เข้างาน <b>${dayTime(a.checkInTime)}</b> · ${out}`;
    }
    const table = (head, rows, empty) => rows.length
      ? `<div class="ph-scroll"><table class="ph-table"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
      : `<p class="ph-note">${empty}</p>`;
    function body(d) {
      if (tab === 'attendance') return table(['วันที่', 'เข้างาน', 'ออกงาน', 'ชั่วโมง', 'กะ', 'จุดลงเวลา'], d.attendance.map(r => `<tr><td>${day(r.date)}</td><td class="num">${time(r.checkInTime) || '-'}</td><td class="num">${r.checkOutTime ? time(r.checkOutTime) : r.missingCheckOut ? '<span class="ph-flag">ไม่ได้เช็คเอาต์</span>' : '<span class="ph-flag">ยังไม่เช็คเอาต์</span>'}</td><td class="num">${hours(r.workedMinutes)}</td><td>${esc(r.shiftName || '-')}</td><td>${esc(r.checkInLocationName || '-')}</td></tr>`), 'ไม่มีการลงเวลาในช่วงนี้');
      if (tab === 'work') return table(['เวลา', 'House', 'ขั้นตอน'], d.work.map(w => `<tr><td class="num">${dayTime(w.startTime)}</td><td class="num">${esc(w.houseNumber || '-')}</td><td>${esc(TYPES[w.activityType] || w.activityType)}</td></tr>`), 'ไม่มีงานที่บันทึกชื่อคนนี้ในช่วงนี้') + (d.workTruncated ? '<p class="ph-note">แสดง 500 รายการล่าสุด เลือกช่วงวันที่สั้นลงเพื่อดูรายการเก่า</p>' : '');
      if (tab === 'leave') return table(['วันที่', 'ประเภท', 'จำนวนวัน', 'สถานะ', 'เหตุผล'], d.leave.map(r => `<tr><td>${day(r.startDate)}${r.endDate !== r.startDate ? ' – ' + day(r.endDate) : ''}</td><td>${esc(LEAVE[r.type] || r.type)}</td><td class="num">${esc(r.days)}</td><td>${esc(STATUS[r.status] || r.status)}</td><td>${esc(r.reason)}</td></tr>`), 'ไม่มีใบลาในช่วงนี้');
      return table(['วันที่', 'เวลา', 'ชั่วโมง', 'สถานะ', 'งาน'], d.ot.map(r => `<tr><td>${day(r.date)}</td><td class="num">${esc(r.startTime)}–${esc(r.endTime)}</td><td class="num">${esc(r.actualHours || r.requestedHours)}</td><td>${esc(STATUS[r.status] || r.status)}</td><td>${esc(r.workRef)}</td></tr>`), 'ไม่มีคำขอ OT ในช่วงนี้');
    }
    function render() {
      const d = last, s = d.summary, p = d.person;
      const tabs = [['attendance', `ลงเวลา (${d.attendance.length})`], ['work', `งานที่ทำ (${s.workSteps})`], ['leave', `ลา (${d.leave.length})`], ['ot', `OT (${d.ot.length})`]];
      result.innerHTML = `
        <div class="ph-person"><strong>${esc(p.name)}${p.nickname ? ` (${esc(p.nickname)})` : ''}</strong><span>${esc(p.code || '-')} · ${esc(p.position || p.role)}</span>${p.status === 'Inactive' ? '<span class="ph-flag">ปิดบัญชีแล้ว</span>' : ''}</div>
        <div class="ph-last">${lastLine(d.lastAttendance)}</div>
        <div class="ph-tiles">
          <div><small>วันที่มาทำงาน</small><b>${s.daysWorked}</b></div>
          <div><small>ชั่วโมงทำงานรวม</small><b>${s.workedHours}</b></div>
          <div><small>ไม่ได้เช็คเอาต์</small><b>${s.missingCheckOut}</b></div>
          <div><small>ขั้นงาน / House</small><b>${s.workSteps} / ${s.houses}</b></div>
          <div><small>วันลา</small><b>${s.leaveDays}</b></div>
          <div><small>ชั่วโมง OT</small><b>${s.otHours}</b></div>
        </div>
        <p class="ph-note">ช่วง ${day(d.from)} – ${day(d.to)}</p>
        <div class="ph-tabs" role="tablist">${tabs.map(([key, label]) => `<button type="button" role="tab" data-tab="${key}" aria-selected="${key === tab}">${label}</button>`).join('')}</div>
        <div role="tabpanel">${body(d)}</div>`;
      result.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => { tab = btn.dataset.tab; render(); }));
    }

    input.addEventListener('input', () => { chosen = null; clearTimeout(timer); timer = setTimeout(suggest, 200); });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeList();
      if (event.key === 'ArrowDown') { const first = list.querySelector('button'); if (first) { event.preventDefault(); first.focus(); } }
      if (event.key === 'Enter') { const first = list.querySelector('button[data-i]'); if (first && !list.hidden) { event.preventDefault(); first.click(); } }
    });
    list.addEventListener('keydown', event => {
      const items = [...list.querySelectorAll('button')], i = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' && i < items.length - 1) { event.preventDefault(); items[i + 1].focus(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); (i > 0 ? items[i - 1] : input).focus(); }
      if (event.key === 'Escape') { closeList(); input.focus(); }
    });
    document.addEventListener('click', event => { if (!card.contains(event.target)) closeList(); });
    [fromEl, toEl].forEach(el => el.addEventListener('change', load));
    clear.addEventListener('click', () => { chosen = null; last = null; input.value = ''; result.hidden = true; result.innerHTML = ''; clear.hidden = true; input.focus(); });
  }

  window.PersonHistory = { mount };
})();
