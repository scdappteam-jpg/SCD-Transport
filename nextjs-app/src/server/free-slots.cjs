"use strict";
// Where a House can be put away right now.
// Main choice is a zone, sized in pallets: each zone has a zone-level area
// (code "<prefix>-ZONE") that many Houses share, limited by the zone's
// maxPallets. Exact slots stay optional for teams that know them.
// Mirrors warehouse-inbound.validateLocation so what is shown as free is
// what the putaway accepts.

const CAP_FIELDS = [["pallets", "maxPallets"], ["boxes", "maxBoxes"], ["areaSqm", "maxAreaSqm"], ["volumeCbm", "maxVolumeCbm"]];

function zoneFloorCode(zone) {
    return `${String(zone.prefix || zone.id).toUpperCase()}-ZONE`;
}

// The zone-level area of a zone, created the first time someone stores into it.
function ensureZoneFloor(db, code) {
    const map = db.warehouseMap;
    if (!map) return null;
    const key = String(code || "").trim().toUpperCase();
    const existing = (map.locations || []).find(l => l.zoneLevel && String(l.code).toUpperCase() === key);
    if (existing) return existing;
    const zone = (map.zones || []).find(z => zoneFloorCode(z) === key);
    if (!zone) return null;
    const loc = { id: `zonefloor_${zone.id}`, code: zoneFloorCode(zone), zoneId: zone.id, zoneLevel: true, row: -1, col: -1, maxLevels: 1, occupiedBy: [] };
    (map.locations ||= []).push(loc);
    return loc;
}

function cellState(loc, zone, houseNumber) {
    if (loc.active === false || ["Closed", "Blocked"].includes(loc.status) || zone?.active === false) return "blocked";
    const occupants = loc.occupiedBy || [];
    if (houseNumber && occupants.some(o => o.houseNumber === houseNumber)) return "mine";
    const others = occupants.filter(o => o.houseNumber !== houseNumber);
    if (loc.status === "Occupied" && loc.currentHouseId && loc.currentHouseId !== houseNumber && !others.some(o => o.houseNumber === loc.currentHouseId)) return "full";
    if (!others.length) return "free";
    if (zone?.storageMode !== "Flexible") return "full";
    const limits = CAP_FIELDS.filter(([, max]) => Number(loc[max]) > 0);
    if (!limits.length && !CAP_FIELDS.some(([, max]) => Number(zone?.[max]) > 0)) return "full";
    const used = limits.some(([field, max]) => others.reduce((s, o) => s + Number(o[field] || 0), 0) >= Number(loc[max]));
    return used ? "full" : "partial";
}

function freeSlots(db, houseNumber = "") {
    const map = db.warehouseMap || {};
    const jobs = db.jobs || [];
    const job = houseNumber ? jobs.find(j => j.houseNumber === houseNumber) : null;
    const reservedZoneId = job?.warehouseReservedZoneId || job?.warehouseZoneId || "";
    const zones = (map.zones || []).map(zone => {
        const locs = (map.locations || []).filter(l => l.zoneId === zone.id);
        const cells = locs.filter(l => !l.zoneLevel).map(loc => ({
            id: loc.id,
            code: loc.code || loc.id,
            row: Number(loc.row) || 0,
            col: Number(loc.col) || 0,
            maxLevels: Number(loc.maxLevels) || 1,
            state: cellState(loc, zone, houseNumber),
            houses: (loc.occupiedBy || []).map(o => o.houseNumber)
        }));
        const usable = cells.filter(c => c.state !== "blocked");
        const occupants = locs.flatMap(l => l.occupiedBy || []).filter(o => o.houseNumber !== houseNumber);
        const usedPallets = occupants.reduce((s, o) => s + (Number(o.pallets) || 0), 0);
        const reservedPallets = jobs.filter(j => j.houseNumber !== houseNumber && j.warehouseReservedZoneId === zone.id && !j.warehouseZoneId && j.warehouseReservationStatus === "Reserved")
            .reduce((s, j) => s + (Number(j.warehouseReservedPallets) || 0), 0);
        return {
            id: zone.id,
            name: zone.name,
            color: zone.color || "#64748b",
            storageMode: zone.storageMode || "Fixed",
            rows: Number(zone.rows) || Math.max(1, ...cells.map(c => c.row + 1)),
            cols: Number(zone.cols) || Math.max(1, ...cells.map(c => c.col + 1)),
            reserved: zone.id === reservedZoneId,
            active: zone.active !== false,
            floorCode: zoneFloorCode(zone),
            maxPallets: Number(zone.maxPallets) || 0,
            usedPallets,
            reservedPallets,
            houseCount: new Set(occupants.map(o => o.houseNumber)).size,
            freeCount: usable.filter(c => c.state === "free" || c.state === "partial").length,
            total: usable.length,
            cells
        };
    });
    zones.sort((a, b) => Number(b.reserved) - Number(a.reserved));
    const own = (map.locations || []).flatMap(l => l.occupiedBy || []).find(o => o.houseNumber === houseNumber);
    return { houseNumber, needPallets: Number(own?.pallets) || Number(job?.warehousePallets) || Number(job?.warehouseReservedPallets) || 0, zones };
}

module.exports = { freeSlots, cellState, zoneFloorCode, ensureZoneFloor };
