'use strict';
// Consol Planning sections that are not transport jobs yet.
// The main table pairs a Master with its Houses and becomes jobs (importGlobalConsolRows).
// The file also lists, with no pairing:
//   "Master without houses" and "Advance Master": IC, MAWB (if booked), flight, shipper, consignee, dest
//   "Unlink Houses" (and "SEA/AIR SHIPMENT"): HAWB, pieces, weight, dest, edoc flags; no Master at all
// They are kept as one plan snapshot (db.consolPlan), replaced by each file, and never create or change jobs.
// When a later file pairs a Master with its Houses, the main importer creates the jobs as usual.

const MASTER_SECTIONS = { 'MASTER WITHOUT HOUSES': 'withoutHouses', 'ADVANCE MASTER': 'advance' };
const HOUSE_SECTIONS = { 'UNLINK HOUSES': 'unlinked', 'SEA/AIR SHIPMENT': 'seaAir' };
const MAX_ALERT_ITEMS = 10;

const text = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const digits = v => String(v || '').replace(/\D/g, '');
const idText = v => (typeof v === 'number' ? String(v) : text(v).replace(/\.0+$/, ''));
function num(v) {
  if (v == null || v === '') return '';
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : text(v);
}
// Excel serial (or "YYYY-MM-DD") to a calendar date; Bangkok wall time is stored as is.
function dateOf(v) {
  if (typeof v === 'number' && v >= 60) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const m = text(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}
function timeOf(v) {
  if (typeof v === 'number') {
    const mins = Math.round((v % 1) * 1440) % 1440;
    return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  }
  const m = text(v).match(/(\d{1,2}):(\d{2})/);
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}
function dateTimeOf(v) {
  const d = dateOf(v);
  if (!d) return '';
  const t = typeof v === 'number' ? timeOf(v) : timeOf(text(v).slice(10));
  return t && t !== '00:00' ? d + ' ' + t : d;
}
const mawbOf = v => { const d = digits(v); return d.length === 11 ? d.slice(0, 3) + '-' + d.slice(3) : text(v); };
const flag = v => (text(v) === '✓' ? true : text(v) === '✗' ? false : null);

// rows: the first sheet as arrays of cell values (parseXlsxRows), column index = Excel column - 1.
function parse(rows) {
  const masters = [], houses = [];
  let section = '', map = null, kind = '';
  for (const r of rows || []) {
    const cells = Array.from(r || [], v => text(v));
    const labels = cells.map(c => c.toUpperCase());
    const filled = labels.filter(Boolean);
    if (filled.length === 1 && (MASTER_SECTIONS[filled[0]] || HOUSE_SECTIONS[filled[0]] || filled[0] === 'CONSOL PLANNING')) {
      section = MASTER_SECTIONS[filled[0]] || HOUSE_SECTIONS[filled[0]] || ''; map = null; kind = ''; continue;
    }
    if (labels.includes('IC') && labels.includes('MAWB') && labels.includes('SHIPPER')) {
      kind = section === 'withoutHouses' || section === 'advance' ? 'master' : '';
      map = kind && { ic: labels.indexOf('IC'), mawb: labels.indexOf('MAWB'), flt: labels.indexOf('FLT'), fltDate: labels.indexOf('FLT DATE'), etd: labels.indexOf('ETD'), shipper: labels.indexOf('SHIPPER'), consignee: labels.indexOf('CONSIGNEE'), dest: labels.indexOf('DEST'), remarks: labels.indexOf('REMARKS') };
      continue;
    }
    if (labels.includes('HAWB') && labels.includes('H# DEST')) {
      kind = section === 'unlinked' || section === 'seaAir' ? 'house' : '';
      map = kind && { hawb: labels.indexOf('HAWB'), carrier: labels.indexOf('DC_CARRIER'), backBy: labels.indexOf('BACKBYDATE/ETA-BKK'), frd: labels.indexOf('FRD/RGW'), shipper: labels.indexOf('SHIPPER'), consignee: labels.indexOf('CONSIGNEE'), dest: labels.indexOf('H# DEST'), pcs: labels.indexOf('PCS'), grs: labels.indexOf('GRS WGT'), vol: labels.indexOf('VOL WGT'), cbm: labels.indexOf('CBM'), sir: labels.indexOf('SIR'), rld: labels.indexOf('EDOC_RLD'), cin: labels.indexOf('EDOC_CIN'), inv: labels.findIndex(l => l.startsWith('EDOC_(')) };
      continue;
    }
    if (!map) continue;
    const raw = i => (i >= 0 && r[i] != null ? r[i] : '');
    if (kind === 'master') {
      const ic = idText(raw(map.ic));
      if (!/^[A-Z0-9]{6,}$/i.test(ic) || /^(IC|TOTAL)$/i.test(ic)) continue;
      const mawb = mawbOf(raw(map.mawb));
      masters.push({ ic: ic.toUpperCase(), section, mawbNumber: mawb, flightNo: text(raw(map.flt)), flightDate: dateOf(raw(map.fltDate)), etd: timeOf(raw(map.etd)), shipper: text(raw(map.shipper)), consignee: text(raw(map.consignee)), destAirport: text(raw(map.dest)).toUpperCase(), remarks: text(raw(map.remarks)) });
    } else if (kind === 'house') {
      const hawb = idText(raw(map.hawb)).toUpperCase();
      if (!/^[A-Z0-9-]{6,}$/.test(hawb) || hawb === 'HAWB') continue;
      houses.push({ hawb, section, carrier: text(raw(map.carrier)), backBy: dateTimeOf(raw(map.backBy)), frd: text(raw(map.frd)), shipper: text(raw(map.shipper)), consignee: text(raw(map.consignee)), destAirport: text(raw(map.dest)).toUpperCase(), pieceCount: num(raw(map.pcs)), weight: num(raw(map.grs)), volumeWeight: num(raw(map.vol)), cbm: num(raw(map.cbm)), sir: text(raw(map.sir)), edocRld: flag(raw(map.rld)), edocCin: flag(raw(map.cin)), edocInv: flag(raw(map.inv)) });
    }
  }
  // An IC can be listed once per flight: key = IC plus its place among rows of that IC.
  // An identical repeated row is dropped; a repeated HAWB keeps the first.
  const seenRow = new Set(), count = new Map(), seenHawb = new Set();
  const plan = masters.filter(m => { const s = JSON.stringify(m); return !seenRow.has(s) && seenRow.add(s); }).map(m => {
    const n = (count.get(m.ic) || 0) + 1; count.set(m.ic, n);
    return { key: n > 1 ? m.ic + '#' + n : m.ic, ...m };
  });
  return { masters: plan, houses: houses.filter(h => !seenHawb.has(h.hawb) && seenHawb.add(h.hawb)) };
}

// Jobs already in the system for a plan row: Houses by HAWB, Masters by MAWB.
function jobIndex(db) {
  const byHouse = new Map(), byMaster = new Map();
  for (const j of db.jobs || []) {
    for (const k of [j.houseNumber, j.hawbNumber]) { const d = String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (d) byHouse.set(d, j); }
    const m = digits(j.mawbNumber || j.masterNumber);
    if (m.length === 11) { if (!byMaster.has(m)) byMaster.set(m, []); byMaster.get(m).push(j.houseNumber); }
  }
  return { byHouse, byMaster };
}

// Store the plan and report what changed since the previous file.
function store(db, parsed, { at, fileName } = {}) {
  if (!parsed || (!parsed.masters.length && !parsed.houses.length)) return null;
  const prev = db.consolPlan || null;
  const { byHouse, byMaster } = jobIndex(db);
  const masters = parsed.masters.map(m => {
    const jobs = byMaster.get(digits(m.mawbNumber)) || [];
    return { ...m, jobHouses: jobs.slice(0, 50) };
  });
  const houses = parsed.houses.map(h => {
    const j = byHouse.get(h.hawb.replace(/[^A-Z0-9]/g, ''));
    return { ...h, jobHouseNumber: j ? j.houseNumber : '', jobMawbNumber: j ? (j.mawbNumber || '') : '' };
  });
  const report = { at, fileName, first: !prev, masters: masters.length, houses: houses.length, newMasters: [], mawbAssigned: [], flightChanged: [], goneMasters: 0, newHouses: 0, housesInJobs: houses.filter(h => h.jobHouseNumber).length };
  if (prev) {
    const old = new Map((prev.masters || []).map(m => [m.key || m.ic, m]));
    for (const m of masters) {
      const o = old.get(m.key);
      if (!o) { report.newMasters.push(m); continue; }
      if (!digits(o.mawbNumber) && digits(m.mawbNumber)) report.mawbAssigned.push(m);
      if ((o.flightNo || o.flightDate) && (o.flightNo !== m.flightNo || o.flightDate !== m.flightDate)) report.flightChanged.push({ ...m, fromFlight: o.flightNo, fromDate: o.flightDate });
    }
    const now = new Set(masters.map(m => m.key));
    report.goneMasters = (prev.masters || []).filter(m => !now.has(m.key || m.ic)).length;
    const oldHouses = new Set((prev.houses || []).map(h => h.hawb));
    report.newHouses = houses.filter(h => !oldHouses.has(h.hawb)).length;
  }
  db.consolPlan = { updatedAt: at, fileName: fileName || '', masters, houses, lastReport: { ...report, newMasters: report.newMasters.length, mawbAssigned: report.mawbAssigned.length, flightChanged: report.flightChanged.length } };
  return report;
}

const ROLES = ['CS', 'Team_Transport', 'Admin'];
const label = m => `IC ${m.ic}${digits(m.mawbNumber) ? ' · Master ' + m.mawbNumber : ''} · ${m.flightNo || 'ยังไม่มีไฟลท์'}${m.flightDate ? ' ' + m.flightDate : ''} → ${m.destAirport || '-'}`;
const list = items => items.slice(0, MAX_ALERT_ITEMS).map(x => '- ' + x).join('\n') + (items.length > MAX_ALERT_ITEMS ? `\n…และอีก ${items.length - MAX_ALERT_ITEMS} รายการ` : '');

// Alerts only. The plan never changes a job or its status.
function alerts(report) {
  if (!report) return [];
  const out = [];
  if (report.first) {
    out.push({ kind: 'ConsolPlan-Loaded', title: 'แผน Consol พร้อมดู', severity: 'info', roles: ROLES, message: `แผน Consol จากไฟล์ ${report.fileName || ''}: Master รอ House ${report.masters} · House ยังไม่ผูก Master ${report.houses} (ตรงกับงานในระบบ ${report.housesInJobs})` });
    return out;
  }
  if (report.newMasters.length) out.push({ kind: 'ConsolPlan-NewMasters', title: `Master ใหม่ในแผน ${report.newMasters.length} รายการ`, severity: 'info', roles: ROLES, message: 'Master ใหม่ในแผน Consol (ยังไม่มี House):\n' + list(report.newMasters.map(label)) });
  if (report.mawbAssigned.length) out.push({ kind: 'ConsolPlan-MawbAssigned', title: `ได้เลข Master แล้ว ${report.mawbAssigned.length} รายการ`, severity: 'info', roles: ROLES, message: 'IC ที่ได้เลข Master แล้ว:\n' + list(report.mawbAssigned.map(label)) });
  if (report.flightChanged.length) out.push({ kind: 'ConsolPlan-FlightChanged', title: `แผน Consol เปลี่ยนไฟลท์ ${report.flightChanged.length} รายการ`, severity: 'warning', roles: ROLES, message: 'ไฟลท์ในแผน Consol เปลี่ยน:\n' + list(report.flightChanged.map(m => `${label(m)} (เดิม ${m.fromFlight || '-'} ${m.fromDate || ''})`)) });
  return out;
}

module.exports = { parse, store, alerts, MASTER_SECTIONS, HOUSE_SECTIONS };
