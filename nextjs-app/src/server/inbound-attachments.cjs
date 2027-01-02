// WH3 receiving attachments: Invoice photos and the Cargo Pickup Form.
// A House may come on several trucks (split legs), and each driver brings the
// Cargo Pickup Form for their truck, so the form is kept per truck. Photos can
// be added one at a time, at any point from the documents step until the
// receipt is closed, without re-opening the receiving job.
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS domain service. */
"use strict";

const startAtWh3 = require("./start-at-wh3.cjs");

const HOUSE = "HOUSE";

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

// The trucks that must each bring a Pickup Form. A House on one truck has one row.
function trucks(job) {
    const legs = Array.isArray(job.splitLegs) && job.splitLegs.length > 1 ? job.splitLegs : null;
    if (!legs) return [{ legId: HOUSE, vehiclePlate: job.vehiclePlate || "", driverName: job.driverName || "", pieceCount: Number(job.pieceCount || 0) }];
    return legs.map(leg => ({ legId: leg.legId, vehiclePlate: leg.vehiclePlate || "", driverName: leg.driverName || "", pieceCount: Number(leg.pieceCount || 0) }));
}

function formsFor(job) {
    const forms = { ...(job.inboundPickupForms || {}) };
    // Before per-truck forms, a single-truck House stored one form on the House.
    if (!forms[HOUSE] && job.inboundPickupFormAt && trucks(job)[0].legId === HOUSE) {
        forms[HOUSE] = { count: Number(job.inboundPickupFormCount || 1), at: job.inboundPickupFormAt, by: job.inboundPickupFormBy || "" };
    }
    return forms;
}

// Pickup Form status per truck, for the phone and the closing check.
function pickupStatus(job) {
    const forms = formsFor(job);
    const rows = trucks(job).map(truck => ({ ...truck, count: Number(forms[truck.legId]?.count || 0), at: forms[truck.legId]?.at || "" }));
    return { rows, missing: rows.filter(row => !row.count), complete: rows.every(row => row.count > 0) };
}

// The Pickup Form is covered when every truck's form is attached, or EI's confirmation was attached
// in its place (a driver who lost the form). The phone asks for one of these at the documents step.
// Goods that started at WH3 had no pickup driver, so there is no form to ask for; it can still be added.
function pickupCovered(job) { return Boolean(job.wh3StartAt) || pickupStatus(job).complete || Number(job.inboundEiEvidenceCount || 0) > 0; }

// Attach photos. kind: "invoice", "pickup" (needs legId for a split House) or "ei" (EI's confirmation
// that replaces a lost Pickup Form).
function attach(job, payload, actor, saveFiles, now) {
    if (job.inboundClosedAt) fail("ปิดงานรับเข้าแล้ว แนบเอกสารเพิ่มที่ขั้นนี้ไม่ได้", 409);
    const kind = String(payload.kind || "");
    if (!["invoice", "pickup", "ei", ...(job.wh3StartAt ? ["release"] : [])].includes(kind)) fail("ต้องระบุชนิดเอกสาร: invoice, pickup หรือ ei");
    const files = Array.isArray(payload.files) ? payload.files.filter(Boolean) : [];
    if (!files.length) fail("ต้องแนบรูปหรือไฟล์อย่างน้อย 1 ไฟล์");
    if (files.length > 10) fail("แนบได้ครั้งละไม่เกิน 10 ไฟล์");
    if (kind === "release") {
        startAtWh3.releaseAttached(job, saveFiles("ReleaseDocument", files), actor, now);
        return { kind, count: job.releaseDocumentPhotoCount };
    }
    if (kind === "invoice") {
        const saved = saveFiles("InboundDocument", files);
        job.inboundInvoicePhotoCount = Number(job.inboundInvoicePhotoCount || 0) + saved;
        job.updatedAt = now;
        return { kind, count: job.inboundInvoicePhotoCount };
    }
    if (kind === "ei") {
        const saved = saveFiles("InboundEvidence", files);
        job.inboundEiEvidenceCount = Number(job.inboundEiEvidenceCount || 0) + saved;
        job.inboundEiEvidenceAt = job.inboundEiEvidenceAt || now;
        job.inboundEiEvidenceBy = job.inboundEiEvidenceBy || actor;
        job.updatedAt = now;
        return { kind, count: job.inboundEiEvidenceCount };
    }
    const list = trucks(job);
    const legId = list.length === 1 ? list[0].legId : String(payload.legId || "");
    if (!list.some(truck => truck.legId === legId)) fail("ต้องเลือกรถคันที่ถือใบ Cargo Pickup Form นี้มา");
    const saved = saveFiles("InboundEvidence", files);
    const forms = formsFor(job);
    forms[legId] = { count: Number(forms[legId]?.count || 0) + saved, at: now, by: actor };
    job.inboundPickupForms = forms;
    const status = pickupStatus(job);
    // inboundPickupFormAt means "every truck's form is attached" (the closing check and older screens read it).
    if (status.complete) { job.inboundPickupFormAt = job.inboundPickupFormAt || now; job.inboundPickupFormBy = job.inboundPickupFormBy || actor; }
    else delete job.inboundPickupFormAt;
    job.inboundPickupFormCount = status.rows.reduce((sum, row) => sum + row.count, 0);
    job.updatedAt = now;
    return { kind, legId, pickup: status };
}

module.exports = { HOUSE, trucks, pickupStatus, pickupCovered, attach };
