/* eslint-disable @typescript-eslint/no-require-imports */
// The driver's own buttons on the outbound leg, WH3 -> Terminal -> documents back at WH3.
// WH3 and Terminal already record loading and arrival; these add the driver's side:
// left WH3, reached the Terminal gate, doors open at the unloading point, unloading done, the
// Cargo form signed by the Terminal, and that form handed back at WH3 (basket), each with one or more photos. One tap covers every House on
// the same truck (the Cargo Transfer group). The driver account is linked when the AOT
// queue is booked or the Cargo Transfer is issued, by matching the typed driver name,
// employee code or vehicle plate to exactly one active Warehouse driver account
// (Transport drivers do inbound pickup only).
const driverGroup = require('./driver-group.cjs');
const cargoTransfer = require('./cargo-transfer.cjs');
const outboundDocuments = require('./outbound-documents.cjs');
const EVENTS = {
    depart: { field: 'driverDepartedWh3At', label: 'ออกรถจาก WH3', photo: 'รูปรถปิดประตูแล้ว', fileType: 'DriverDepartPhoto', activity: 'DriverDepartedWH3' },
    arrive: { field: 'driverArrivedTerminalAt', label: 'ถึงทางเข้า Terminal', photo: 'รูปที่ทางเข้า Terminal', fileType: 'DriverTerminalGatePhoto', activity: 'DriverArrivedTerminal' },
    open: { field: 'driverUnloadOpenedAt', label: 'เปิดประตูลงของ', photo: 'รูปตอนเปิดประตูที่จุดลงของ', fileType: 'DriverDoorOpenPhoto', activity: 'DriverUnloadOpened' },
    unloaded: { field: 'driverUnloadedAt', label: 'ลงของเสร็จ', photo: 'รูปหลังลงของเสร็จ', fileType: 'DriverUnloadDonePhoto', activity: 'DriverUnloaded' },
    signed: { field: 'cargoSignedAt', label: 'Terminal เซ็นใบ Cargo', photo: 'รูปใบ Cargo ที่ Terminal เซ็นแล้ว', fileType: 'CargoTransferSigned', activity: 'CargoSignedAtTerminal' },
    docs: { field: 'docsReturnedWh3At', label: 'ส่งใบ Cargo ที่เซ็นแล้วกลับ WH3', photo: 'รูปใบ Cargo ที่ใส่ตะกร้าแล้ว', fileType: 'DriverReturnDocPhoto', activity: 'DocsReturnedWH3' },
};
const ORDER = ['depart', 'arrive', 'open', 'unloaded', 'signed', 'docs'];
const MAX_PHOTOS = 10;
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
    if (run.docs) return 'done'; // also runs finished before the unloading steps existed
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
            plate: first.aotVehiclePlate || '', queueNo: first.aotQueueNo || '', flightNo: first.flightNo || '', lithium: jobs.some(j => outboundDocuments.needsLithium(j)),
            loadedAt: all('goodsLoadedAt'), depart: all('driverDepartedWh3At'), arrive: all('driverArrivedTerminalAt'),
            open: all('driverUnloadOpenedAt'), unloaded: all('driverUnloadedAt'), signed: all('cargoSignedAt'), docs: all('docsReturnedWh3At'), terminalClosedAt: all('terminalClosedAt'),
        };
        return { ...run, next: next(run) };
    }).filter(run => run.next !== 'done' || run.docs).sort((a, b) => (a.next === 'done') - (b.next === 'done') || String(b.loadedAt).localeCompare(String(a.loadedAt)));
}

// At least one real photo for every step.
function photosOf(payload, step) {
    const files = Array.isArray(payload.photos) ? payload.photos.filter(f => f && f.base64) : [];
    if (!files.length) fail(`ถ่าย${step.photo}อย่างน้อย 1 รูปก่อน ถ้าไม่เห็นช่องถ่ายรูป ให้ปิดแล้วเปิดแอปใหม่`, 422);
    if (files.length > MAX_PHOTOS) fail(`แนบได้ไม่เกิน ${MAX_PHOTOS} รูปต่อขั้น`, 422);
    files.forEach(file => cargoTransfer.evidence(file, step.photo));
    return files;
}

// One tap may cover several Houses (`houseNumbers`), with one set of photos for all of them.
// `savePhotos(job, fileType, files)` stores the photos once everything has been checked.
function record(db, actor, payload, at, savePhotos) {
    const event = String(payload.event || '');
    if (!EVENTS[event]) fail('ขั้นตอนไม่ถูกต้อง', 400);
    const houses = [...new Set((Array.isArray(payload.houseNumbers) && payload.houseNumbers.length ? payload.houseNumbers : [payload.houseNumber]).map(h => String(h || '').trim()))];
    if (houses.length > 100) fail('เลือก House ได้ไม่เกิน 100 รายการต่อครั้ง', 422);
    const admin = ['Admin', 'Executive'].includes(actor.role);
    const trucks = new Set();
    for (const house of houses) {
        const job = (db.jobs || []).find(j => j.houseNumber === house);
        if (!job) fail(`ไม่พบงาน House ${house}`, 404);
        if (!admin && job.outboundDriverId !== actor.id) fail(`House ${house} ไม่ได้มอบให้คุณขับ`, 403);
        trucks.add(JSON.stringify([runKey(job), job.outboundDriverId]));
    }
    // A House always brings the others on the same Cargo Transfer with it.
    const jobs = (db.jobs || []).filter(j => trucks.has(JSON.stringify([runKey(j), j.outboundDriverId])));
    if (jobs.some(j => !j.goodsLoadedAt)) fail('รอ WH3 กด "โหลดเสร็จ ออกจาก WH3" ก่อน');
    const before = ORDER.slice(0, ORDER.indexOf(event)).find(k => jobs.some(j => !j[EVENTS[k].field]));
    if (before) fail(`ต้องกด "${EVENTS[before].label}" ก่อน`);
    const field = EVENTS[event].field;
    if (jobs.every(j => j[field])) return { idempotent: true, jobs };
    const photos = photosOf(payload, EVENTS[event]);
    for (const j of jobs) if (!j[field]) savePhotos(j, EVENTS[event].fileType, photos);
    const lat = Number(payload.gpsLat), lon = Number(payload.gpsLon);
    const where = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
    for (const j of jobs) {
        if (j[field]) continue;
        j[field] = at;
        j.driverLegEvents ||= [];
        j.driverLegEvents.push({ event, at, by: actor.id, photos: photos.length, ...(where || {}) });
        j.updatedAt = at;
    }
    return { idempotent: false, jobs };
}

module.exports = { EVENTS, ORDER, resolveDriver, linkFor, choices, picked, requireDriver, changeDriver, runKey, runsFor, record, next };
