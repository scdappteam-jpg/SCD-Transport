/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS warehouse domain service. */
// SRS 3.2: free the dock bay on its own once the driver has confirmed that the
// WHOLE truck is unloaded (every House on the bay has wh3UnloadCompletedAt,
// which the driver records with unload evidence). The same release rules as
// the manual button apply (Customer Direct needs its receiving inspection).
// The manual "ปล่อยท่า" button stays for emergencies.
// Switch: db.dock.autoRelease.enabled (on unless set to false).
const groups = require('./dock-vehicle-group.cjs');
const warehouseInbound = require('./warehouse-inbound.cjs');

const enabled = db => db?.dock?.autoRelease?.enabled !== false;
const unloaded = job => Number.isFinite(Date.parse(job?.wh3UnloadCompletedAt || ''));

// Returns { bayId, houseNumbers } when the bay was released, otherwise null.
function release(db, bayId, at = new Date().toISOString(), { assertRelease = warehouseInbound.assertRelease } = {}) {
    if (!enabled(db)) return null;
    const bay = (db.dock?.bays || []).find(item => item.id === bayId);
    if (!bay || bay.status !== 'Occupied') return null;
    const houseNumbers = groups.houses(bay);
    const jobs = groups.forHouses(db, houseNumbers);
    if (!jobs.length || !jobs.every(unloaded)) return null;
    try { assertRelease(db, bay, { confirmVehicleDeparted: true }); } catch { return null; }
    for (const job of jobs) Object.assign(job, { dockReleasedAt: at, dockBayId: '', dockAutoReleased: true, updatedAt: at });
    Object.assign(bay, { status: 'Available', houseNumber: '', houseNumbers: [], vehiclePlate: '', driverName: '', assignedAt: '', queueNumber: null, queueType: '', assignedBy: '' });
    db.dock.log = [ ...(db.dock.log || []), { at, action: 'AutoReleased', houseNumber: houseNumbers[0] || '', houseNumbers, bayId: bay.id, by: 'system:auto-release' } ].slice(-200);
    return { bayId: bay.id, houseNumbers };
}

module.exports = { enabled, release };
