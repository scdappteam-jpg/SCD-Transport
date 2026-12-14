// Shipping / EI work page (SRS 2, 4.1.3, 5.2).
// One queue with three tabs, each a list of Houses waiting for an EI action:
//  prep      truck left the customer (or started), documents not finished
//  arrived   truck at WH3, release document (permit) not filed yet
//  outbound  goods picked for export, waiting for EI approval
// The driver's release-document photo is not checked again by EI (team decision, Dec 2026).

"use strict";
const eiScope = require("./ei-scope.cjs");

const VIEW_ROLES = ["Admin", "Executive", "EI_Customer", "CS", "WH3_TeamLeader"];
const REVIEW_ROLES = ["Admin", "Executive", "EI_Customer"];
const CLOSED = new Set(["Cancelled", "Completed", "Billed", "InvoiceSent", "Rejected"]);

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

const flightKey = job => Date.parse(job.flightTime || "") || Infinity;

function row(job) {
    return {
        houseNumber: job.houseNumber, hawbNumber: job.hawbNumber || "", mawbNumber: job.mawbNumber || job.masterNumber || "",
        customerName: job.customerName || "", flightNo: job.flightNo || "", flightTime: job.flightTime || "",
        status: job.status || "", vehiclePlate: job.vehiclePlate || "", driverName: job.driverName || "",
        completedAt: job.completedAt || "", etaWh3At: job.etaWh3At || "", arrivedAirportAt: job.arrivedAirportAt || "", arrivedWh3At: job.arrivedWh3At || "",
        releaseDocumentReceivedAt: job.releaseDocumentReceivedAt || "", releaseDocumentNumber: job.releaseDocumentNumber || "",
        shippingDocStatus: job.shippingDocStatus || null,
        isLithium: Boolean(job.isLithium || job.requiresLithiumDocs), heldOnTruck: Boolean(job.heldOnTruck),
        outboundPickedAt: job.outboundPickedAt || "", eiApproved: Boolean(job.eiApproved)
    };
}

function queue(db, actor) {
    if (!actor || !VIEW_ROLES.includes(actor.role)) fail("ไม่มีสิทธิ์เปิดหน้า Shipping · EI", 403);
    const scope = eiScope.scopeFor(actor);
    const jobs = (db.jobs || []).filter(job => job.csConfirmed && !job.csRejected && !CLOSED.has(job.status) && eiScope.allowed(scope, job));
    const scopedHouses = new Set(jobs.map(job => job.houseNumber));
    const docsDone = job => job.shippingDocStatus?.state === "Completed";
    const tabs = {
        prep: jobs.filter(job => !job.releaseDocumentReceivedAt && (job.completedAt || job.routeStartedAt) && !docsDone(job)),
        arrived: jobs.filter(job => job.status === "AwaitingReleaseDocument" && !job.releaseDocumentReceivedAt),
        outbound: jobs.filter(job => job.outboundPickedAt && !job.eiApproved)
    };
    const out = {};
    for (const [key, list] of Object.entries(tabs)) out[key] = list.sort((a, b) => flightKey(a) - flightKey(b)).map(job => row(job));
    out.counts = Object.fromEntries(Object.entries(out).map(([key, list]) => [key, list.length]));
    out.alerts = (db.alerts || []).filter(alert => ["EI-Step1", "EI-Airport", "EI-Step2", "EI-DocsComplete", "EI-Terminal"].includes(alert.kind) && (!scope || scopedHouses.has(alert.houseNumber))).slice(-10).reverse();
    out.canReview = REVIEW_ROLES.includes(actor.role);
    return out;
}

module.exports = { VIEW_ROLES, REVIEW_ROLES, queue };
