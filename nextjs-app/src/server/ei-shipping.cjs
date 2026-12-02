// Shipping / EI work page (SRS 2, 4.1.3, 5.2).
// One queue with four tabs, each a list of Houses waiting for an EI action:
//  prep      truck left the customer (or started), documents not finished
//  arrived   truck at WH3, release document (permit) not filed yet
//  permit    driver attached the permit; EI checks it AFTER the fact. The check
//            does not block the dock (team decision). A rejection alerts the
//            WH3 lead, who decides whether to hold the goods.
//  outbound  goods picked for export, waiting for EI approval
//  warehouse goods received (or on the way to WH3) and not tagged yet; SCD staff
//            pick whether each House is stored at EAGLE or WH3 so the receivers
//            know. EI sees the choice but cannot change it.
"use strict";
const eiScope = require("./ei-scope.cjs");

const VIEW_ROLES = ["Admin", "Executive", "EI_Customer", "CS", "WH3_TeamLeader"];
const REVIEW_ROLES = ["Admin", "Executive", "EI_Customer"];
// The storage warehouse is an SCD decision (team request 2026-12-02), not EI's.
const WAREHOUSE_ROLES = ["Admin", "Executive", "CS", "WH3_TeamLeader"];
const CLOSED = new Set(["Cancelled", "Completed", "Billed", "InvoiceSent", "Rejected"]);

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

const flightKey = job => Date.parse(job.flightTime || "") || Infinity;

function row(job, attachments) {
    const permitFiles = attachments.filter(file => file.houseNumber === job.houseNumber && file.fileType === "ReleaseDocument" && file.url).map(file => ({ fileId: file.fileId, url: file.url, mimeType: file.mimeType || "" }));
    return {
        houseNumber: job.houseNumber, hawbNumber: job.hawbNumber || "", mawbNumber: job.mawbNumber || job.masterNumber || "",
        customerName: job.customerName || "", flightNo: job.flightNo || "", flightTime: job.flightTime || "",
        status: job.status || "", vehiclePlate: job.vehiclePlate || "", driverName: job.driverName || "",
        completedAt: job.completedAt || "", etaWh3At: job.etaWh3At || "", arrivedAirportAt: job.arrivedAirportAt || "", arrivedWh3At: job.arrivedWh3At || "",
        releaseDocumentReceivedAt: job.releaseDocumentReceivedAt || "", releaseDocumentNumber: job.releaseDocumentNumber || "",
        shippingDocStatus: job.shippingDocStatus || null, permitReview: job.permitReview || null,
        isLithium: Boolean(job.isLithium || job.requiresLithiumDocs), heldOnTruck: Boolean(job.heldOnTruck),
        outboundPickedAt: job.outboundPickedAt || "", eiApproved: Boolean(job.eiApproved),
        storageWarehouse: job.storageWarehouse || null, tagged: Boolean(job.tagInspection),
        permitFiles
    };
}

function queue(db, actor) {
    if (!actor || !VIEW_ROLES.includes(actor.role)) fail("ไม่มีสิทธิ์เปิดหน้า Shipping · EI", 403);
    const scope = eiScope.scopeFor(actor);
    const jobs = (db.jobs || []).filter(job => job.csConfirmed && !job.csRejected && !CLOSED.has(job.status) && eiScope.allowed(scope, job));
    const scopedHouses = new Set(jobs.map(job => job.houseNumber));
    const attachments = db.attachments || [];
    const docsDone = job => job.shippingDocStatus?.state === "Completed";
    const tabs = {
        prep: jobs.filter(job => !job.releaseDocumentReceivedAt && (job.completedAt || job.routeStartedAt) && !docsDone(job)),
        arrived: jobs.filter(job => job.status === "AwaitingReleaseDocument" && !job.releaseDocumentReceivedAt),
        permit: jobs.filter(job => job.releaseDocumentReceivedAt && !job.permitReview),
        outbound: jobs.filter(job => job.outboundPickedAt && !job.eiApproved),
        warehouse: jobs.filter(needsWarehouse)
    };
    const out = {};
    for (const [key, list] of Object.entries(tabs)) out[key] = list.sort((a, b) => flightKey(a) - flightKey(b)).map(job => row(job, attachments));
    // Houses still waiting for a choice come first.
    out.warehouse.sort((a, b) => Number(Boolean(a.storageWarehouse)) - Number(Boolean(b.storageWarehouse)));
    out.counts = Object.fromEntries(Object.entries(out).map(([key, list]) => [key, list.length]));
    out.counts.warehouse = out.warehouse.filter(r => !r.storageWarehouse).length;
    out.alerts = (db.alerts || []).filter(alert => ["EI-Step1", "EI-Airport", "EI-Step2", "EI-DocsComplete", "EI-Terminal", "Permit-Rejected"].includes(alert.kind) && (!scope || scopedHouses.has(alert.houseNumber))).slice(-10).reverse();
    out.canReview = REVIEW_ROLES.includes(actor.role);
    out.canChooseWarehouse = WAREHOUSE_ROLES.includes(actor.role);
    return out;
}

const WAREHOUSES = ["WH3", "EAGLE"];

// Goods that reached WH3 (or are on the way) and are not tagged yet; outbound legs are excluded.
function needsWarehouse(job) {
    const inbound = job.arrivedWh3At || job.completedAt || job.routeStartedAt || job.inboundOpenedAt;
    return Boolean(inbound) && !job.tagInspection && !job.cargoTransferIssuedAt && !job.outboundPickedAt && !job.goodsLoadedAt;
}

// SCD staff choose where each House is stored. Allowed until the goods are tagged.
function setWarehouse(db, actor, payload, now) {
    if (!actor || !WAREHOUSE_ROLES.includes(actor.role)) fail("เฉพาะทีม SCD (Admin ผู้บริหาร CS หัวหน้าคลัง) เลือกคลังได้", 403);
    const warehouse = String(payload.warehouse || "").toUpperCase();
    if (!WAREHOUSES.includes(warehouse)) fail("เลือกคลัง EAGLE หรือ WH3");
    const houses = [...new Set((Array.isArray(payload.houseNumbers) ? payload.houseNumbers : [payload.houseNumber]).map(h => String(h || "").trim()).filter(Boolean))];
    if (!houses.length) fail("กรุณาเลือก House");
    if (houses.length > 200) fail("เลือกได้ครั้งละไม่เกิน 200 House");
    const jobs = houses.map(house => (db.jobs || []).find(job => job.houseNumber === house));
    if (jobs.some(job => !job)) fail("ไม่พบ House ที่เลือก", 404);
    const tagged = jobs.filter(job => job.tagInspection);
    if (tagged.length) fail(`House ${tagged.map(job => job.houseNumber).join(", ")} ติดแท็กแล้ว ให้หัวหน้าคลังเป็นคนแก้`, 409);
    const changed = [];
    for (const job of jobs) {
        if (job.storageWarehouse?.warehouse === warehouse) continue;
        const choice = { warehouse, by: actor.id, byName: actor.name || "", at: now, previous: job.storageWarehouse?.warehouse || "" };
        job.storageWarehouse = choice;
        job.storageWarehouseHistory = [...(job.storageWarehouseHistory || []), choice].slice(-20);
        job.updatedAt = now;
        changed.push(job);
    }
    return { warehouse, jobs, changed };
}

function reviewPermit(db, actor, payload, now) {
    if (!actor || !REVIEW_ROLES.includes(actor.role)) fail("เฉพาะ EI / Shipping หรือ Admin ตรวจใบตรวจปล่อยได้", 403);
    const houses = [...new Set((Array.isArray(payload.houseNumbers) ? payload.houseNumbers : [payload.houseNumber]).map(h => String(h || "").trim()).filter(Boolean))];
    if (!houses.length) fail("กรุณาเลือก House");
    const jobs = houses.map(house => (db.jobs || []).find(job => job.houseNumber === house));
    if (jobs.some(job => !job)) fail("ไม่พบ House ที่เลือก", 404);
    eiScope.assertJobs(eiScope.scopeFor(actor), jobs);
    if (jobs.some(job => !job.releaseDocumentReceivedAt)) fail("House ยังไม่มีใบตรวจปล่อยให้ตรวจ", 409);
    const decision = payload.decision;
    if (!["Approved", "Rejected"].includes(decision)) fail("เลือก อนุมัติ หรือ ตีกลับ");
    const reason = String(payload.reason || "").trim().slice(0, 500);
    if (decision === "Rejected" && reason.length < 5) fail("ตีกลับต้องระบุเหตุผลอย่างน้อย 5 ตัวอักษร");
    for (const job of jobs) {
        job.permitReview = { state: decision, reason, by: actor.id, byName: actor.name || "", at: now };
        job.permitReviewHistory = [...(job.permitReviewHistory || []), job.permitReview].slice(-20);
        job.updatedAt = now;
    }
    return jobs;
}

module.exports = { VIEW_ROLES, REVIEW_ROLES, WAREHOUSE_ROLES, WAREHOUSES, needsWarehouse, queue, setWarehouse, reviewPermit };
