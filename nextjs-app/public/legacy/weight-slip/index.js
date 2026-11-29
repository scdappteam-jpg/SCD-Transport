/* Export Weight Slip Request (ใบขอชั่งสินค้าขาออก), one A4 page per Master.
 * Filled only from job data the system already holds. Anything the system
 * does not know (ID card, signatures, TG / airline
 * boxes) is left blank for people to fill on paper: never guess them.
 * Customs Permit No comes from job.customsPermitNo (typed in the Cargo
 * Transfer screen before printing). */
(function(root) {
    'use strict';
    const COMPANY = {
        name: 'Expeditors',
        phone: '02-131-2269',
        emails: [ 'BKK-AIR-CONSOL@EXPEDITORS.COM', 'BKK-AIR-WH@EXPEDITORS.COM' ]
    };
    const DIM_ROWS = 10;
    const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const text = value => String(value ?? '').trim();
    const num = value => { const n = Number(String(value ?? '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };
    const round = n => Math.round(n * 100) / 100;

    function pieces(job) {
        const counts = job.inboundReceipt?.confirmedAt ? job.inboundReceipt.counts : null;
        if (counts && Object.keys(counts).length) return Object.values(counts).reduce((sum, v) => sum + num(v), 0);
        return num(job.pieceCount);
    }
    // Measured weight at the terminal wins over the planned weight.
    const weight = job => num(job.terminalWeight) || num(job.weight);

    // "40x30x30", "2@40x30x30", "40*30*30 x2", "3 ctn 50x40x30"; several split by , ; or new line.
    const DIM = /^(?:(\d+)\s*(?:@|pcs?\b|ctns?\b)\s*)?(\d+(?:\.\d+)?)\s*[x*×]\s*(\d+(?:\.\d+)?)\s*[x*×]\s*(\d+(?:\.\d+)?)(?:\s*(?:[x*×@]|=)?\s*(\d+)\s*(?:pcs?|ctns?)?)?\s*(?:cm)?$/i;
    function parseDimensions(value) {
        return text(value).split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).map(s => {
            const m = s.match(DIM);
            if (!m) return null;
            const pcs = Number(m[1] || m[5]) || 0;
            return { pcs, l: m[2], w: m[3], h: m[4] };
        }).filter(Boolean);
    }
    function dimensionsOf(job) {
        const rows = parseDimensions(job.terminalDimension || job.dimensionText);
        // A single size with no count means every piece of the house has that size.
        if (rows.length === 1 && !rows[0].pcs) rows[0].pcs = pieces(job) || '';
        return rows;
    }

    function cargoKinds(jobs) {
        const kinds = { general: false, dg: false, lithium: false, avi: false };
        for (const j of jobs) {
            const dg = text(j.dgType).toUpperCase();
            const words = `${j.productType || ''} ${j.cargoType || ''}`.toLowerCase();
            if (j.isLithium || j.requiresLithiumDocs || /lithium/.test(words) || /^L/.test(dg)) kinds.lithium = true;
            if (j.isDG === true || /^(DG|D|Y|YES)$/.test(dg) || /\bdg\b|dangerous/.test(words)) kinds.dg = true;
            if (/\bavi\b|live animal/.test(words)) kinds.avi = true;
        }
        kinds.general = !kinds.dg && !kinds.lithium && !kinds.avi;
        return kinds;
    }

    function flightDate(value) {
        if (!value) return '';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    const firstOf = (jobs, key) => jobs.map(j => text(j[key])).find(Boolean) || '';
    const uniq = values => [ ...new Set(values.map(text).filter(Boolean)) ];

    // Before an Admin links Pickup Onhand jobs to their Consol House, the same
    // HAWB exists twice (House job + Onhand job). Count each HAWB once and keep
    // the copy with the most measured data.
    const measured = j => (j.inboundReceipt?.confirmedAt ? 4 : 0) + (num(j.terminalWeight) ? 2 : 0) + (text(j.terminalDimension || j.dimensionText) ? 1 : 0);
    function dedupeHouses(group) {
        const byHawb = new Map();
        for (const j of group) {
            const key = text(j.hawbNumber || j.houseNumber);
            const kept = byHawb.get(key);
            if (!kept || measured(j) > measured(kept)) byHawb.set(key, j);
        }
        return [ ...byHawb.values() ];
    }

    // One slip per Master. Jobs without a Master each get their own slip.
    function buildSlips(jobs) {
        const groups = new Map();
        for (const j of jobs || []) {
            if (!j) continue;
            const key = text(j.mawbNumber) || `house:${text(j.houseNumber)}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(j);
        }
        return [ ...groups.values() ].map(dedupeHouses).map(group => {
            const houses = uniq(group.map(j => j.hawbNumber || j.houseNumber));
            const dims = group.flatMap(dimensionsOf);
            return {
                mawb: firstOf(group, 'mawbNumber'),
                permit: uniq(group.map(j => j.customsPermitNo)).join(', '),
                houses,
                flight: firstOf(group, 'flightNo'),
                date: flightDate(group.map(j => j.flightTime).find(Boolean)),
                dest: uniq(group.map(j => j.destAirport || j.destinationCity)).join(' / '),
                plate: firstOf(group, 'aotVehiclePlate') || firstOf(group, 'vehiclePlate'),
                driver: firstOf(group, 'driverName'),
                pcs: group.reduce((sum, j) => sum + pieces(j), 0),
                kgs: round(group.reduce((sum, j) => sum + weight(j), 0)),
                kinds: cargoKinds(group),
                dimensions: dims.slice(0, DIM_ROWS),
                dimensionOverflow: Math.max(0, dims.length - DIM_ROWS)
            };
        });
    }

    const field = (label, value, cls = '') => `<div class="ws-field ${cls}"><span>${label}</span><b>${escape(value)}</b></div>`;
    const box = (label, on) => `<span class="ws-kind${on ? ' on' : ''}">${on ? '☑' : '☐'} ${label}</span>`;
    function dimLine(i, d) {
        const v = x => `<b>${escape(x ?? '')}</b>`;
        return `<div class="ws-dim"><span>${i}/</span>${v(d?.pcs)}<span>Pcs W.</span>${v(d?.w)}<span>L.</span>${v(d?.l)}<span>H.</span>${v(d?.h)}</div>`;
    }
    function houseLabel(houses) {
        if (houses.length <= 3) return houses.join(', ');
        return `${houses.slice(0, 3).join(', ')} +${houses.length - 3}`;
    }

    function slipHtml(slip) {
        const left = [], right = [];
        for (let i = 0; i < DIM_ROWS; i++) (i < 5 ? left : right).push(dimLine(i + 1, slip.dimensions[i]));
        const extraHouses = slip.houses.length > 3 ? `<p class="ws-note">HAWB ทั้งหมด: ${escape(slip.houses.join(', '))}</p>` : '';
        const overflow = slip.dimensionOverflow ? `<p class="ws-note">มีขนาดเพิ่มอีก ${slip.dimensionOverflow} รายการ ดูในระบบ</p>` : '';
        return `<section class="ws-page">
  <header class="ws-head"><strong class="ws-brand">${escape(COMPANY.name)}</strong>${field('ทะเบียนรถ', slip.plate, 'ws-plate')}</header>
  <h1>ใบขอชั่งสินค้าขาออก<small>EXPORT WEIGHT SLIP REQUEST</small></h1>
  <div class="ws-grid">
    ${field('เบอร์โทร', COMPANY.phone)}${field('Customs Permit No', slip.permit)}
    ${field('EMAIL', COMPANY.emails.join('\n'), 'ws-email')}${field('Flight / Date', [ slip.flight, slip.date ].filter(Boolean).join(' / '))}
    ${field('', '', 'ws-blank')}<div class="ws-field ws-qty"><span>Pcs</span><b>${escape(slip.pcs || '')}</b><span>Kgs</span><b>${escape(slip.kgs || '')}</b></div>
  </div>
  <div class="ws-grid three">${field('MAWB', slip.mawb)}${field('HAWB', houseLabel(slip.houses))}${field('DEST', slip.dest)}</div>
  <div class="ws-kinds"><span>ชนิดสินค้า</span>${box('ทั่วไป', slip.kinds.general)}${box('DG', slip.kinds.dg)}${box('LITHIUM', slip.kinds.lithium)}${box('AVI', slip.kinds.avi)}</div>
  ${extraHouses}
  <div class="ws-dims"><div><h3>Dimensions</h3>${left.join('')}</div><div><h3>Dimensions</h3>${right.join('')}</div></div>
  ${overflow}
  <p class="ws-declare">ข้าพเจ้า ขอรับรองว่าสินค้านี้ไม่มีสิ่งผิดกฎหมาย และไม่มีวัตถุระเบิดหรือสารทำลายล้างที่ไม่ได้รับอนุญาต รวมทั้งข้อมูลและจำนวนชิ้นที่แจ้ง ตรงตามความเป็นจริงทุกประการ</p>
  <div class="ws-grid three ws-sign">${field('ผู้นำสินค้ามาชั่ง', slip.driver)}${field('หมายเลขบัตร', '')}${field('เบอร์โทร', '')}</div>
  <div class="ws-boxes">
    <div class="ws-box"><h3>เฉพาะเจ้าหน้าที่ TG</h3></div>
    <div class="ws-box"><h3>ที่ประทับตรา AIR LINE BOOKING</h3><div class="ws-idcard">แนบสำเนาบัตรประชาชน<br>ผู้นำสินค้ามาชั่ง</div><p class="ws-pdpa">ตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 ข้าพเจ้ายินยอมให้ใช้ข้อมูลส่วนบุคคลนี้เพื่อการดำเนินธุรกิจ</p><div class="ws-line">ลงชื่อ ................................................</div></div>
  </div>
</section>`;
    }

    const CSS = `@page{size:A4 portrait;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,"Kanit",Tahoma,sans-serif;font-size:10.5pt}
.ws-page{width:210mm;height:297mm;padding:12mm 13mm;overflow:hidden;page-break-after:always;display:flex;flex-direction:column;gap:3.2mm}.ws-page:last-child{page-break-after:auto}
.ws-head{display:flex;justify-content:space-between;align-items:flex-end}.ws-brand{font-size:24pt;font-weight:800;letter-spacing:-.5px}.ws-plate{width:70mm}
h1{margin:0;text-align:center;font-size:15pt}h1 small{display:block;font-size:9pt;font-weight:400;letter-spacing:.5px}
.ws-grid{display:grid;grid-template-columns:1fr 1fr;gap:2mm 8mm}.ws-grid.three{grid-template-columns:1.1fr 1fr .6fr}
.ws-field{display:flex;gap:2mm;align-items:flex-end;min-height:7mm}.ws-field span{white-space:nowrap;font-weight:700}.ws-field b{flex:1;border-bottom:1px dotted #333;font-weight:600;padding:0 1mm;white-space:pre-line;min-height:5mm}
.ws-email b{font-size:8.5pt;font-weight:400}.ws-blank b{border:0}.ws-qty{gap:2mm}.ws-qty b{flex:1}
.ws-kinds{display:flex;gap:4mm;align-items:center;justify-content:flex-end;margin-top:1mm}.ws-kinds>span:first-child{margin-right:auto;font-weight:700}.ws-kind{border:1px solid #333;border-radius:2mm;padding:1mm 4mm;font-weight:700}.ws-kind.on{background:#111;color:#fff}
.ws-dims{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.ws-dims h3{margin:0 0 1mm;font-size:10pt;text-decoration:underline}
.ws-dim{display:grid;grid-template-columns:7mm 12mm auto 1fr auto 1fr auto 1fr;gap:1mm;align-items:flex-end;min-height:7mm}.ws-dim b{border-bottom:1px dotted #333;text-align:center;font-weight:600;min-height:5mm}
.ws-note{margin:0;font-size:8.5pt;color:#444}.ws-declare{margin:2mm 0 0;font-size:9pt;text-indent:10mm;line-height:1.5}
.ws-boxes{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-top:2mm}.ws-box{border:1.5px solid #222;padding:3mm;display:flex;flex-direction:column;gap:3mm}.ws-box h3{margin:0;text-align:center;font-size:11pt;text-decoration:underline}
.ws-idcard{margin-top:auto;align-self:center;width:62mm;height:40mm;border:1px dashed #777;border-radius:2mm;display:flex;align-items:center;justify-content:center;text-align:center;color:#777;font-size:9pt}
.ws-pdpa{margin:0;font-size:7.5pt;line-height:1.35}.ws-line{font-size:9pt}`;

    function documentHtml(jobs) {
        const slips = buildSlips(jobs);
        return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>Export Weight Slip</title><style>${CSS}</style></head><body>${slips.map(slipHtml).join('')}</body></html>`;
    }

    const api = { COMPANY, DIM_ROWS, parseDimensions, cargoKinds, buildSlips, slipHtml, documentHtml, CSS };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.WeightSlip = api;
})(typeof window !== 'undefined' ? window : globalThis);
