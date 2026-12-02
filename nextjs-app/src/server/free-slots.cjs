"use strict";
// Which warehouse-map locations a House can be put away into right now.
// Mirrors warehouse-inbound.validateLocation so a slot shown as free is one the
// putaway will accept: a fixed slot holds one House, a Flexible slot can be
// shared only while it has a capacity limit that is not used up.

const CAP_FIELDS = [["pallets", "maxPallets"], ["boxes", "maxBoxes"], ["areaSqm", "maxAreaSqm"], ["volumeCbm", "maxVolumeCbm"]];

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
    const job = houseNumber ? (db.jobs || []).find(j => j.houseNumber === houseNumber) : null;
    const reservedZoneId = job?.warehouseReservedZoneId || job?.warehouseZoneId || "";
    const zones = (map.zones || []).map(zone => {
        const cells = (map.locations || []).filter(l => l.zoneId === zone.id).map(loc => ({
            id: loc.id,
            code: loc.code || loc.id,
            row: Number(loc.row) || 0,
            col: Number(loc.col) || 0,
            maxLevels: Number(loc.maxLevels) || 1,
            state: cellState(loc, zone, houseNumber),
            houses: (loc.occupiedBy || []).map(o => o.houseNumber)
        }));
        const usable = cells.filter(c => c.state !== "blocked");
        return {
            id: zone.id,
            name: zone.name,
            color: zone.color || "#64748b",
            storageMode: zone.storageMode || "Fixed",
            rows: Number(zone.rows) || Math.max(1, ...cells.map(c => c.row + 1)),
            cols: Number(zone.cols) || Math.max(1, ...cells.map(c => c.col + 1)),
            reserved: zone.id === reservedZoneId,
            freeCount: usable.filter(c => c.state === "free" || c.state === "partial").length,
            total: usable.length,
            cells
        };
    });
    zones.sort((a, b) => Number(b.reserved) - Number(a.reserved));
    return { houseNumber, zones };
}

module.exports = { freeSlots, cellState };
