'use strict';
// Driver pickup counts per House, split by unit (pallet / carton / bundle).
// One round can carry Houses of different kinds, and one House can be pallets
// plus loose cartons, so the count is kept per House and per unit. WH3 then
// receives against these units (receipt-core keys: PLT, CTN, BUNDLE).
const core = require('../../public/legacy/receipt-core/index.js');
const splitLegs = require('./split-legs.cjs');

const UNITS = ['PLT', 'CTN', 'BUNDLE'];
const PACKAGE_TYPE = { PLT: 'Pallet', CTN: 'Carton', BUNDLE: 'Bundle' };

function fail(message) { throw Object.assign(new Error(message), { statusCode: 422 }); }

// [{houseNumber, counts:{PLT,CTN,BUNDLE}}] -> Map(house -> {unit: n>0})
function normalize(list, houses) {
    if (list === undefined || list === null) return null;
    if (!Array.isArray(list)) fail('รูปแบบจำนวนรับแยกหน่วยไม่ถูกต้อง');
    const out = new Map();
    for (const row of list) {
        const house = String(row?.houseNumber || '').trim();
        if (!houses.includes(house)) fail(`House ${house || '-'} ไม่อยู่ในรอบรับนี้`);
        if (out.has(house)) fail(`House ${house} มีจำนวนรับซ้ำ`);
        const counts = {};
        for (const unit of UNITS) {
            const raw = row?.counts?.[unit];
            if (raw === undefined || raw === null || raw === '') continue;
            if (!core.valid(raw)) fail(`House ${house}: จำนวน ${unit} ต้องเป็นจำนวนเต็มตั้งแต่ 0`);
            if (Number(raw) > 0) counts[unit] = Number(raw);
        }
        if (!Object.keys(counts).length) fail(`House ${house}: กรอกจำนวนรับอย่างน้อย 1 หน่วย (พาเลท กล่อง หรือมัด)`);
        out.set(house, counts);
    }
    for (const house of houses) if (!out.has(house)) fail(`House ${house}: ยังไม่ได้กรอกจำนวนรับแยกหน่วย`);
    return out;
}

const total = counts => Object.values(counts).reduce((sum, n) => sum + n, 0);
const label = counts => Object.entries(counts).map(([unit, n]) => `${n} ${unit}`).join(' + ');

// Per-unit difference against a known plan; null when the plan has no units.
// A House split over several trucks: each truck carries only its share, so its
// count is not compared with (or written over) the plan of the whole House.
// The plan in pickup units, or null. A plan in other units ("Mixed", pieces)
// cannot be compared with pallet/carton/bundle counts.
function plannedUnits(job) {
    const plan = core.planned(job);
    return plan.known && Object.keys(plan.counts).every(unit => UNITS.includes(unit)) ? plan.counts : null;
}

function difference(job, counts) {
    if (splitLegs.isSplit(job)) return null;
    const planCounts = plannedUnits(job);
    if (!planCounts) return null;
    const plan = { counts: planCounts };
    const units = new Set([...Object.keys(plan.counts), ...Object.keys(counts)]);
    const diff = {};
    for (const unit of units) {
        const d = (counts[unit] || 0) - (plan.counts[unit] || 0);
        if (d) diff[unit] = d;
    }
    return Object.keys(diff).length ? { planned: plan.counts, received: counts, diff } : null;
}

function mismatches(jobs, map) {
    const out = [];
    for (const job of jobs) {
        const counts = map.get(job.houseNumber);
        const d = counts && difference(job, counts);
        if (d) out.push({ houseNumber: job.houseNumber, ...d });
    }
    return out;
}

function check(jobs, map, reason) {
    const list = mismatches(jobs, map);
    const text = String(reason || '').trim();
    if (list.length && text.length < 3) {
        const detail = list.map(m => `${m.houseNumber} แผน ${label(m.planned)} รับจริง ${label(m.received)}`).join(', ');
        fail(`จำนวนรับไม่ตรงแผน (${detail}) กรุณาระบุเหตุผล`);
    }
    return { mismatches: list, reason: list.length ? text : '' };
}

// Store on the job. WH3 receives against what the driver counted (a difference
// from the plan was already explained by the driver). The plan it replaces is
// kept in packageCountsBeforePickup. A House split over several trucks keeps its
// plan: each truck carries only a share.
function apply(job, counts, at) {
    const units = Object.keys(counts);
    job.pickupReceivedCounts = { ...counts };
    job.pickupReceivedCount = String(total(counts));
    if (splitLegs.isSplit(job)) return job;
    const before = core.planned(job);
    if (job.packageCountsSource !== 'DriverPickup') job.packageCountsBeforePickup = before.known ? before.counts : null;
    job.packageType = units.length === 1 ? PACKAGE_TYPE[units[0]] : 'Mixed';
    job.packageCounts = { ...counts };
    job.packageCountsSource = 'DriverPickup';
    job.packageCountsSetAt = at;
    return job;
}

module.exports = { UNITS, plannedUnits, normalize, difference, mismatches, check, apply, total, label };
