// Work starts at WH3: while this switch is on, CS confirmation and the pickup driver (everything
// before WH3) are out of the flow. A job passes CS on its own, and WH3 staff record that the goods
// arrived and attach the release document themselves. Nothing of the old flow is deleted: turning
// the switch off brings it back, and a truck that is already on its way finishes the normal way.
// The Warehouse driver (WH3 -> Terminal) is not affected.
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS domain service. */
"use strict";

const receipts = require("../../public/legacy/receipt-core/index.js");

const AUTO = "StartAtWH3";
const RECEIVERS = ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff"];
const LIST_LIMIT = 60;

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
const clean = value => String(value ?? "").replace(/[\s-]/g, "").toUpperCase();
const enabled = db => db?.workflowStart?.startAtWh3 === true;

function setting(db, actor) {
    const saved = db.workflowStart || {};
    return { enabled: enabled(db), updatedAt: saved.updatedAt || "", updatedByName: saved.updatedByName || "", canEdit: actor?.role === "Admin" };
}

// A job nobody rejected goes straight on, as if CS had confirmed it.
function passCs(job, at) {
    if (job.csConfirmed || job.csRejected || job.status === "Cancelled") return false;
    Object.assign(job, { csConfirmed: true, csConfirmedBy: AUTO, csConfirmedAt: at, csApprovalRequired: false, evidenceRequired: false, approvalStatus: "ManualExtraApproved" });
    job.approvalTrail = [...(job.approvalTrail || []), { at, type: AUTO, by: AUTO, from: "PendingCSApproval", to: "ManualExtraApproved" }];
    return true;
}

function setEnabled(db, actor, value, at) {
    if (actor?.role !== "Admin") fail("เฉพาะ Admin เปิดหรือปิดโหมดนี้ได้", 403);
    if (typeof value !== "boolean") fail("ต้องระบุว่าเปิดหรือปิด", 422);
    if (enabled(db) === value) return { ...setting(db, actor), passed: 0 };
    db.workflowStart = { startAtWh3: value, updatedAt: at, updatedBy: actor.id, updatedByName: actor.name || actor.id };
    db.workflowStartHistory = [...(db.workflowStartHistory || []), { startAtWh3: value, at, by: actor.id }].slice(-50);
    // Goods already inside WH3 must not stop later on a CS step that is no longer there.
    // Jobs that have not arrived pass when WH3 receives them.
    let passed = 0;
    if (value) for (const job of db.jobs || []) if (job.arrivedWh3At && passCs(job, at)) { job.updatedAt = at; passed++; }
    return { ...setting(db, actor), passed };
}

// New pickup assignments are closed. A driver who already has the House keeps it.
function assertPickupOpen(db, payload = {}) {
    if (!enabled(db)) return;
    const house = String(payload.houseNumber || "").trim();
    const job = house && (db.jobs || []).find(item => item.houseNumber === house);
    if (job && payload.driverId && job.driverId === payload.driverId) return;
    fail("ปิดขั้นคนขับขารับอยู่ งานเริ่มที่ WH3 รับเข้า ไม่ต้องเลือกคนขับหรือเปิดใบงาน");
}

const moving = item => Boolean(item.routeStartedAt || item.checkInAt || item.arrivedAtPickupAt || item.loadedAt || item.completedAt || item.returningWh3At || item.doorClosedPhotoAt);

// Why WH3 cannot start this House here; empty when it can.
function blocked(job) {
    if (job.status === "Cancelled") return "งานถูกยกเลิกแล้ว";
    if (job.csRejected) return "งานถูกปฏิเสธไว้ ต้องให้ผู้ดูแลตรวจก่อน";
    if (job.arrivedWh3At || job.inboundClosedAt || job.inboundReceipt) return "รับเข้า WH3 แล้ว";
    if (moving(job) || (job.splitLegs || []).some(moving)) return "คนขับเริ่มวิ่งงานนี้แล้ว ให้คนขับกดต่อจนถึง WH3";
    if (job.status && !["Pending", "Assigned"].includes(job.status)) return "งานผ่านขั้นรับเข้าไปแล้ว";
    return "";
}

const row = job => ({
    houseNumber: job.houseNumber, hawbNumber: job.hawbNumber || "", onhandNumber: job.onhandNumber || "", master: job.mawbNumber || "",
    customerName: job.customerName || "", flightNo: job.flightNo || "", flightTime: job.flightTime || "", pickupDate: job.pickupDate || job.workDate || "",
    planned: receipts.planned(job).counts, planKnown: receipts.planned(job).known, blocked: blocked(job)
});

// A House, HAWB or Onhand number gives that House; a Master gives every House on it.
// A full number wins over a part of one, so a scan never brings look-alikes.
function search(db, query) {
    const term = clean(query);
    if (term.length < 4) return { jobs: [], exact: false, more: false };
    const keys = job => [job.houseNumber, job.hawbNumber, job.onhandNumber, job.mawbNumber].map(clean).filter(Boolean);
    const live = (db.jobs || []).filter(job => job.status !== "Cancelled");
    const exact = live.filter(job => keys(job).includes(term));
    const found = exact.length ? exact : live.filter(job => !blocked(job) && keys(job).some(key => key.includes(term)));
    const rows = found.map(row).sort((a, b) => Boolean(a.blocked) - Boolean(b.blocked) || a.houseNumber.localeCompare(b.houseNumber));
    return { jobs: rows.slice(0, LIST_LIMIT), exact: exact.length > 0, more: rows.length > LIST_LIMIT };
}

function typedCounts(job, counts) {
    const out = {};
    for (const [unit, value] of Object.entries(counts && typeof counts === "object" && !Array.isArray(counts) ? counts : {})) {
        if (!["PLT", "CTN"].includes(unit)) fail(`House ${job.houseNumber} หน่วยต้องเป็นพาเลทหรือกล่อง`, 422);
        if (String(value ?? "").trim() === "") continue;
        if (!receipts.valid(value)) fail(`House ${job.houseNumber} จำนวนต้องเป็นเลขเต็ม`, 422);
        if (Number(value)) out[unit] = Number(value);
    }
    if (!Object.keys(out).length) fail(`House ${job.houseNumber} ยังไม่มีจำนวนในระบบ ใส่จำนวนพาเลทหรือกล่องที่มาถึงก่อน`, 422);
    return out;
}

// The goods are at WH3. All the Houses are checked first; one bad House changes nothing.
function arrive(db, actor, payload, at) {
    if (!RECEIVERS.includes(actor?.role)) fail("ไม่มีสิทธิ์รับของเข้า WH3", 403);
    if (!enabled(db)) fail("โหมดเริ่มงานที่ WH3 ปิดอยู่ ต้องให้คนขับกดถึง WH3 ก่อน");
    const requested = Array.isArray(payload.houses) ? payload.houses : [];
    if (!requested.length || requested.length > LIST_LIMIT) fail("เลือก House ที่ของมาถึงก่อน", 422);
    const names = requested.map(item => String(item?.houseNumber || "").trim());
    if (names.some(name => !name) || new Set(names).size !== names.length) fail("รายการ House ไม่ถูกต้องหรือซ้ำ", 422);
    const picked = requested.map((item, index) => {
        const job = (db.jobs || []).find(entry => entry.houseNumber === names[index]);
        if (!job) fail(`ไม่พบ House ${names[index]}`, 404);
        // Pressed twice: the same answer, nothing starts over.
        if (job.wh3StartAt && !job.inboundClosedAt) return { job, replayed: true };
        const reason = blocked(job);
        if (reason) fail(`House ${job.houseNumber}: ${reason}`);
        return { job, counts: receipts.planned(job).known ? null : typedCounts(job, item.counts) };
    });
    for (const { job, counts, replayed } of picked) {
        if (replayed) continue;
        passCs(job, at);
        // A driver who was assigned but never left gives the House back, so it leaves their phone.
        if (job.driverId || job.vehiclePlate || job.splitLegs?.length) {
            job.pickupPlanBeforeWh3Start = { driverId: job.driverId || "", driverName: job.driverName || "", vehiclePlate: job.vehiclePlate || "", batchId: job.batchId || "", splitLegs: job.splitLegs || [] };
            Object.assign(job, { driverId: "", driverName: "", vehiclePlate: "", batchId: "" });
            delete job.splitLegs;
            delete job.nextTripAfter;
        }
        if (counts) Object.assign(job, { packageCounts: counts, packageCountsSource: "WH3Arrival" });
        Object.assign(job, { status: "AwaitingReleaseDocument", driverRouteStatus: "", arrivedWh3At: at, wh3StartAt: at, wh3StartBy: actor.id, updatedAt: at });
    }
    return { jobs: picked.map(item => item.job), started: picked.filter(item => !item.replayed).map(item => item.job) };
}

// The release document WH3 attaches in the driver's place. More photos can follow; the first one counts.
function releaseAttached(job, count, actor, at) {
    job.releaseDocumentPhotoCount = Number(job.releaseDocumentPhotoCount || 0) + count;
    if (!job.releaseDocumentReceivedAt) {
        Object.assign(job, { releaseDocumentReceivedAt: at, releaseDocumentReceivedBy: actor });
        if (job.status === "AwaitingReleaseDocument") job.status = "ReceivedAtWH3";
    }
    job.updatedAt = at;
}

module.exports = { AUTO, RECEIVERS, enabled, setting, setEnabled, passCs, assertPickupOpen, blocked, search, arrive, releaseAttached };
