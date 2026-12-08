'use strict';
// Put the truck's plate on a round that waits in the dock queue without one.
// The dock needs a plate to call the truck (one truck, one bay), so a round
// issued without a plate otherwise waits forever. Only the queued round is
// touched; the job's other fields stay as they are.
const groups = require('./dock-vehicle-group.cjs');
const ROLES = ['Admin', 'WH3_TeamLeader', 'Team_Transport'];

function fail(message, statusCode, code) { throw Object.assign(new Error(message), { statusCode, code }); }

function setPlate(db, { actor, houseNumber, vehiclePlate, at }) {
    if (!actor || !ROLES.includes(actor.role)) fail('ไม่มีสิทธิ์ใส่ทะเบียนรถ', 403, 'FORBIDDEN');
    const plate = String(vehiclePlate || '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (plate.length < 2 || plate.length > 20) fail('กรุณาใส่ทะเบียนรถ 2–20 ตัวอักษร', 422, 'PLATE_REQUIRED');
    const house = String(houseNumber || '').trim();
    const entry = (db.dock?.queue || []).find(item => groups.contains(item, house));
    if (!entry) fail('House นี้ไม่ได้อยู่ในคิวรอจัดช่อง', 404, 'NOT_IN_QUEUE');
    const rows = groups.forHouses(db, groups.houses(entry));
    if (!rows.length) fail('ไม่พบงานในคิวนี้', 404, 'JOB_NOT_FOUND');
    for (const job of rows) {
        Object.assign(job, { vehiclePlate: plate, vehiclePlateSetAt: at, vehiclePlateSetBy: actor.id, vehiclePlateBefore: job.vehiclePlate || '', updatedAt: at });
    }
    entry.vehiclePlate = plate;
    return { houses: rows.map(job => job.houseNumber), vehiclePlate: plate };
}

module.exports = { setPlate, ROLES };
