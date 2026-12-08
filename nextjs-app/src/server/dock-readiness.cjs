/* eslint-disable @typescript-eslint/no-require-imports -- shared server-only CommonJS domain service */
// Shared physical readiness for both automatic and manual inbound calls.
// blockers() lists, in plain Thai, every reason a queue entry cannot be called
// to a bay yet; ready() is simply "no blockers", so the two never disagree.
const groups = require('./dock-vehicle-group.cjs');
const plateKey = value => String(value || '').normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
const time = value => Number.isFinite(Date.parse(value));

function blockers(db, entry) {
    if (!entry) return ['ไม่พบรายการคิว'];
    const reasons = [];
    const add = text => { if (!reasons.includes(text)) reasons.push(text); };
    if (entry.autoDispatchPaused) add('พักคิวอยู่');
    const houses = groups.houses(entry), rows = groups.forHouses(db, houses);
    if (!rows.length || rows.length !== houses.length) { add('ไม่พบงานบางรายการในรอบรถนี้'); return reasons; }
    // Houses held on the truck (partial unload) or already unloaded do not block the rest.
    if (rows.some(row => groups.jobs(db, row).some(job => !houses.includes(job.houseNumber) && !job.heldOnTruck && !job.wh3UnloadCompletedAt))) add('มี House อื่นบนรถคันเดียวกันที่ยังไม่อยู่ในคิวนี้');
    if (new Set(rows.map(row => row.driverId)).size !== 1) add('House ในรอบนี้มีคนขับไม่ตรงกัน');
    const plates = new Set(rows.map(row => plateKey(row.vehiclePlate)));
    if (plates.has('')) add('ยังไม่มีทะเบียนรถ');
    else if (plates.size !== 1) add('ทะเบียนรถของ House ในรอบนี้ไม่ตรงกัน');
    const many = rows.length > 1;
    for (const job of rows) {
        const own = text => add(many ? `${job.houseNumber}: ${text}` : text);
        if (job.status !== 'WaitingForDock') own('สถานะยังไม่ใช่รอเข้าท่า');
        if (job.csRejected) own('CS ตีกลับงาน');
        else if (!job.csConfirmed) own('CS ยังไม่อนุมัติ');
        if (!job.cargoIssuedAt) own('ยังไม่เปิดใบงาน');
        if (!job.driverId) own('ยังไม่มีคนขับ');
        if (!time(job.arrivedWh3At)) own('รถยังไม่ถึง WH3');
        if (!time(job.releaseDocumentReceivedAt)) own('ยังไม่ได้ใบตรวจปล่อย');
        if (job.wh3UnloadCompletedAt) own('ขนลงเสร็จแล้ว');
    }
    return reasons;
}

function ready(db, entry) {
    if (!entry || entry.queueType === 'Outbound') return false;
    return blockers(db, entry).length === 0;
}
module.exports = {ready, blockers};
