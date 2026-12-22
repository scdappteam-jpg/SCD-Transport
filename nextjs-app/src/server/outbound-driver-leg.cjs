/* eslint-disable @typescript-eslint/no-require-imports */
// The driver's own buttons on the outbound leg, WH3 -> Terminal -> documents back at WH3.
// WH3 and Terminal already record loading and arrival; these add the driver's side:
// left WH3, reached Terminal, documents handed back at WH3. One tap covers every House on
// the same truck (the Cargo Transfer group). The driver account is linked when the AOT
// queue is booked or the Cargo Transfer is issued, by matching the typed driver name,
// employee code or vehicle plate to exactly one active Warehouse driver account
// (Transport drivers do inbound pickup only).
const driverGroup = require('./driver-group.cjs');
const EVENTS = {
    depart: { field: 'driverDepartedWh3At', label: 'ออกรถจาก WH3' },
    arrive: { field: 'driverArrivedTerminalAt', label: 'ถึง Terminal' },
    docs: { field: 'docsReturnedWh3At', label: 'ส่งเอกสารกลับ WH3' },
};
const ORDER = ['depart', 'arrive', 'docs'];
const KEEP_MS = 3 * 864e5;
const norm = value => String(value || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const plateKey = value => norm(value).replace(/[\s\-.]/g, '');

function fail(message, statusCode = 409) { const error = new Error(message); error.statusCode = statusCode; throw error; }

function resolveDriver(users, { name = '', plate = '' } = {}) {
    const drivers = (users || []).filter(u => u && driverGroup.isWarehouseDriver(u) && u.status !== 'Inactive' && !u.deletedAt);
    const n = norm(name), p = plateKey(plate);
    const pick = list => (list.length === 1 ? list[0].id : '');
    if (n) {
        const byName = drivers.filter(u => [u.name, u.thaiName, u.englishName, u.nickname, u.code, u.id].some(v => norm(v) && norm(v) === n));
        if (byName.length > 1 && p) return pick(byName.filter(u => plateKey(u.vehiclePlate) === p));
        if (byName.length) return pick(byName);
    }
    return p ? pick(drivers.filter(u => plateKey(u.vehiclePlate) === p)) : '';
}

// The id to store for a booking or Cargo Transfer: re-resolved whenever a name or plate is sent.
function linkFor(users, job, payload) {
    const name = payload.driverName, plate = payload.vehiclePlate;
    if (!String(name || '').trim() && !String(plate || '').trim()) return job.outboundDriverId || '';
    // The same name sent again (approving, issuing the form) keeps the driver who was picked,
    // even when two accounts share that name.
    if (job.outboundDriverId && norm(name) && norm(name) === norm(job.aotDriverName)) return job.outboundDriverId;
    return resolveDriver(users, { name: name || job.aotDriverName, plate: plate || job.aotVehiclePlate });
}

const isTest = user => user.isTestAccount === true || /^SIT\b/i.test(String(user.name || ''));

// The Warehouse drivers a booking can choose from; test accounts last.
function choices(users) {
    return (users || []).filter(u => u && driverGroup.isWarehouseDriver(u) && u.status !== 'Inactive' && !u.deletedAt)
        .map(u => ({ id: u.id, name: u.name || u.code || u.id, code: u.code || '', plate: u.vehiclePlate || '', test: isTest(u) }))
        .sort((a, b) => a.test - b.test || a.name.localeCompare(b.name, 'th'));
}

// A driver picked from the list, by account id.
function picked(users, id) {
    const driver = choices(users).find(u => u.id === String(id || ''));
    if (!driver) fail('ไม่พบคนขับ Warehouse คนนี้ กรุณาเลือกใหม่', 422);
    return driver;
}

// Goods never leave WH3 without a driver whose phone gets the job.
const NO_DRIVER = 'ยังไม่ได้เลือกคนขับ Warehouse จึงโหลดออกจาก WH3 ไม่ได้ ให้หัวหน้า WH3 หรือทีมขนส่งเลือกในมือถือที่ขั้นอนุมัติคิวหรือโหลดขึ้นรถ';
function requireDriver(job) {
    if (!job.goodsLoadedAt && !job.outboundDriverId) fail(NO_DRIVER);
}

// Change the driver or truck after booking, until the goods leave WH3. An issued Cargo Transfer
// names the driver, so every House on that form changes together with the form.
function changeDriver(db, actor, job, payload, at) {
    if (!job.aotBookedAt) fail('ต้องจองคิว AOT ก่อนเปลี่ยนคนขับ');
    const formId = job.cargoTransferIssuedAt && job.cargoTransferDocument?.id;
    const jobs = !job.cargoTransferIssuedAt ? [job] : (db.jobs || []).filter(j => j === job
        || (formId ? j.cargoTransferDocument?.id === formId : j.cargoTransferIssuedAt && runKey(j) === runKey(job)));
    if (jobs.some(j => j.status === 'Cancelled')) fail('งานถูกยกเลิกแล้ว');
    if (jobs.some(j => j.goodsLoadedAt || j.terminalArrivedAt || j.terminalClosedAt)) {
        // The truck left with no account linked: link one so the driver can finish the run on the phone.
        // The booked name, the truck and the form that travelled with it stay as they were.
        if (!payload.outboundDriverId || jobs.some(j => j.outboundDriverId || j.terminalArrivedAt || j.terminalClosedAt)) fail('ของออกจาก WH3 แล้ว เปลี่ยนคนขับไม่ได้');
        const late = picked(db.users, payload.outboundDriverId);
        for (const j of jobs) {
            j.outboundDriverChanges = [...(j.outboundDriverChanges || []), { at, by: actor.id, afterDeparture: true, fromDriver: j.aotDriverName || '', fromPlate: j.aotVehiclePlate || '', driver: late.name, plate: j.aotVehiclePlate || '' }];
            Object.assign(j, { outboundDriverId: late.id, updatedAt: at });
        }
        return { jobs, reprint: false };
    }
    const text = value => String(value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 200);
    const driver = payload.outboundDriverId ? picked(db.users, payload.outboundDriverId) : null;
    const name = driver ? driver.name : text(payload.driverName), plate = text(payload.vehiclePlate) || job.aotVehiclePlate || '';
    if (!name) fail('เลือกคนขับก่อน', 422);
    if (!plate) fail('ใส่ทะเบียนรถก่อน', 422);
    const id = driver ? driver.id : resolveDriver(db.users, { name });
    if (!id) fail('ชื่อนี้ไม่ใช่บัญชีคนขับ Warehouse กรุณาเลือกจากรายชื่อ', 422);
    for (const j of jobs) {
        j.outboundDriverChanges = [...(j.outboundDriverChanges || []), { at, by: actor.id, fromDriver: j.aotDriverName || '', fromPlate: j.aotVehiclePlate || '', driver: name, plate }];
        Object.assign(j, { aotDriverName: name, aotVehiclePlate: plate, outboundDriverId: id, updatedAt: at });
        if (j.cargoTransferDocument) j.cargoTransferDocument = { ...j.cargoTransferDocument, driver: name, plate };
    }
    return { jobs, reprint: Boolean(job.cargoTransferIssuedAt) };
}

const runKey = job => (Array.isArray(job.cargoTransferGroup) && job.cargoTransferGroup.length ? [...job.cargoTransferGroup].sort().join('+') : job.houseNumber);

function next(run) {
    if (!run.loadedAt) return 'wait-load';
    for (const key of ORDER) if (!run[key]) return key;
    return 'done';
}

function runsFor(db, driverId, nowMs = Date.now()) {
    const groups = new Map();
    for (const job of db.jobs || []) {
        if (!driverId || job.outboundDriverId !== driverId || job.status === 'Cancelled') continue;
        const doneAt = Date.parse(job.docsReturnedWh3At || '');
        if (Number.isFinite(doneAt) && nowMs - doneAt > KEEP_MS) continue;
        if (!job.aotApprovedAt && !job.cargoTransferIssuedAt) continue;
        const key = runKey(job);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(job);
    }
    return [...groups.entries()].map(([key, jobs]) => {
        const first = jobs[0];
        const all = field => jobs.every(j => j[field]) ? jobs.map(j => j[field]).sort().at(-1) : '';
        const run = {
            key, houses: jobs.map(j => j.houseNumber).sort(), terminal: first.terminalDestination || '',
            plate: first.aotVehiclePlate || '', queueNo: first.aotQueueNo || '', flightNo: first.flightNo || '',
            loadedAt: all('goodsLoadedAt'), depart: all('driverDepartedWh3At'), arrive: all('driverArrivedTerminalAt'),
            docs: all('docsReturnedWh3At'), terminalClosedAt: all('terminalClosedAt'),
        };
        return { ...run, next: next(run) };
    }).filter(run => run.next !== 'done' || run.docs).sort((a, b) => (a.next === 'done') - (b.next === 'done') || String(b.loadedAt).localeCompare(String(a.loadedAt)));
}

function record(db, actor, payload, at) {
    const event = String(payload.event || '');
    if (!EVENTS[event]) fail('ขั้นตอนไม่ถูกต้อง', 400);
    const job = (db.jobs || []).find(j => j.houseNumber === String(payload.houseNumber || '').trim());
    if (!job) fail('ไม่พบงาน House นี้', 404);
    const admin = ['Admin', 'Executive'].includes(actor.role);
    if (!admin && job.outboundDriverId !== actor.id) fail('งานนี้ไม่ได้มอบให้คุณขับ', 403);
    const key = runKey(job);
    const jobs = (db.jobs || []).filter(j => runKey(j) === key && j.outboundDriverId === job.outboundDriverId);
    if (jobs.some(j => !j.goodsLoadedAt)) fail('รอ WH3 กด "โหลดเสร็จ ออกจาก WH3" ก่อน');
    const before = ORDER.slice(0, ORDER.indexOf(event)).find(k => jobs.some(j => !j[EVENTS[k].field]));
    if (before) fail(`ต้องกด "${EVENTS[before].label}" ก่อน`);
    const field = EVENTS[event].field;
    if (jobs.every(j => j[field])) return { idempotent: true, jobs };
    const lat = Number(payload.gpsLat), lon = Number(payload.gpsLon);
    const where = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
    for (const j of jobs) {
        if (j[field]) continue;
        j[field] = at;
        j.driverLegEvents ||= [];
        j.driverLegEvents.push({ event, at, by: actor.id, ...(where || {}) });
        j.updatedAt = at;
    }
    return { idempotent: false, jobs };
}

module.exports = { EVENTS, ORDER, resolveDriver, linkFor, choices, picked, requireDriver, changeDriver, runKey, runsFor, record, next };
