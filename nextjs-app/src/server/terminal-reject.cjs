/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS compatibility service. */
// Goods rejected at the Terminal: Terminal sends the document -> WH3 prints it and gives it to a
// driver -> the driver confirms it at the Terminal and collects the goods -> WH3 puts them in a
// Location again. The House then starts a new outbound round from the beginning; the round that was
// rejected is kept in job.outboundRounds.
"use strict";
const cargoTransfer = require("./cargo-transfer.cjs");
const driverLeg = require("./outbound-driver-leg.cjs");
const receipts = require("./inbound-receipts.cjs");
const quality = require("./warehouse-quality.cjs");
const warehouse = require("./warehouse-inbound.cjs");

const TERMINAL = ["Admin", "Executive", "Terminal"];
const WH = ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff"];
const ACTIONS = {
    report: { roles: TERMINAL, activity: "TerminalRejectReported" },
    cancel: { roles: TERMINAL, activity: "TerminalRejectCancelled" },
    printed: { roles: WH, activity: "TerminalRejectPrinted" },
    collected: { roles: ["Admin", "Executive", "Driver"], activity: "TerminalRejectCollected" },
    stored: { roles: WH, activity: "TerminalRejectStored" }
};
const REASONS = { DocumentIssue: "เอกสารไม่ครบ", XRayFailed: "X-Ray ไม่ผ่าน", Damaged: "สินค้าเสียหาย", Size: "ขนาดหรือน้ำหนักไม่ตรง", Other: "อื่น ๆ" };
const MAX_FILES = 10;
// What belongs to one trip out. Cleared when the goods are back in a Location, so the next trip starts clean.
const ROUND_FIELDS = [
    "outboundFoundAt", "outboundFoundBy", "outboundPickedAt", "releasedLocationId", "locationReleasedAt", "cargoTransferNote",
    "eiApproved", "eiApprovedAt", "eiApprovedBy", "eiApprovalSource", "wh3PreDispatchChecklist", "wh3PreDispatchReady", "wh3PreDispatchAt",
    "wh3PreDispatchBy", "wh3PreDispatchNote", "documentReadyAt", "documentReadyBy", "aotQueueStatus", "aotBookedAt", "aotApprovedAt",
    "aotVehiclePlate", "aotDriverName", "aotVehicleModel", "aotVehicleType", "aotQueueNo", "outboundDriverId", "outboundQc", "outboundQcRequired",
    "outboundQcInboundWork", "cargoTransferDocument", "cargoTransferIssuedAt", "cargoTransferGroup", "cargoTransferDate", "cargoTransferTime",
    "cargoTransferFrom", "cargoTransferReleaseBy", "cargoTransferPermitAttached", "cargoTransferLithiumAttached", "cargoTransferReturnedAt",
    "wh3LoadingStartedAt", "goodsLoadedAt", "releasedWh3At", "queueReceivedAt", "cargoReceivedAt", "terminalArrivedAt", "documentValidated",
    "documentValidatedAt", "terminalDocChecklist", "weighStartedAt", "weighEndedAt", "unloadingStartedAt", "unloadingCompletedAt", "unloadingMinutes",
    "terminalSlaMinutes", "terminalSlaStatus", "terminalWeight", "terminalDimension", "terminalMasterWeight", "terminalMasterDimension",
    "packingCompletedAt", "xrayStartedAt", "xrayCompletedAt", "xrayStatus", "requiresRescan", "reXrayStartedAt", "reXrayCompletedAt", "reXrayReason",
    "reXrayCount", "reXrayAt", "loadStartedAt", "loadEndedAt", "terminalWorkflowStatus", "terminalRiskFlag", "terminalRiskReason",
    "driverDepartedWh3At", "driverArrivedTerminalAt", "driverUnloadOpenedAt", "driverUnloadedAt", "cargoSignedAt", "docsReturnedWh3At", "driverLegEvents"
];

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
const text = value => String(value || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 500);

function open(job) { return Boolean(job?.terminalReject && !job.terminalReject.storedAt); }
// Until it is picked for a new trip, a rejected House is not part of any Terminal work or its Master's closing.
function out(job) { return Boolean(job?.terminalReject); }
function assertNone(job) { if (out(job)) fail(`House ${job.houseNumber} ถูก Reject จาก Terminal ต้องรับของกลับ WH3 ก่อน`); }

function filesOf(payload, label) {
    const files = Array.isArray(payload.files) ? payload.files.filter(f => f && f.base64) : [];
    if (!files.length) fail(`ต้องแนบ${label}อย่างน้อย 1 รูปหรือไฟล์`, 422);
    if (files.length > MAX_FILES) fail(`แนบได้ไม่เกิน ${MAX_FILES} ไฟล์`, 422);
    files.forEach(file => cargoTransfer.evidence(file, label));
    return files;
}

// `saveFiles(fileType, files)` returns the stored attachments.
function act(db, actor, job, payload, at, saveFiles) {
    const action = String(payload.action || ""), rule = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
    if (!rule) fail("คำสั่งไม่ถูกต้อง", 400);
    if (!actor || !rule.roles.includes(actor.role)) fail("ไม่มีสิทธิ์ทำขั้นตอนนี้ของงาน Reject", 403);
    const now = job.terminalReject;
    if (action === "report") {
        if (open(job)) return { replayed: true };
        if (job.status === "Cancelled") fail("งานถูกยกเลิก");
        if (!job.terminalArrivedAt) fail("ของยังไม่ถึง Terminal จึงบันทึก Reject ไม่ได้");
        if (job.terminalClosedAt || job.invoiceId || job.readyForBilling) fail("งานปิด Terminal หรือเข้าวางบิลแล้ว ให้แอดมินตรวจก่อน");
        const reason = String(payload.reason || ""), note = text(payload.note);
        if (!Object.hasOwn(REASONS, reason)) fail("เลือกสาเหตุที่ Reject", 422);
        if (reason === "Other" && note.length < 5) fail("บอกสาเหตุ อย่างน้อย 5 ตัวอักษร", 422);
        const saved = saveFiles("TerminalRejectDocument", filesOf(payload, "เอกสาร Reject"));
        job.terminalReject = {
            reason, reasonLabel: REASONS[reason], note, terminal: job.terminalDestination || "", statusBefore: job.status,
            files: saved.map(f => ({ fileId: f.fileId, url: f.url, mimeType: f.mimeType })), reportedAt: at, reportedBy: actor.id
        };
        job.status = "ReturnInProgress";
        return { replayed: false, alert: `House ${job.houseNumber} ถูก Reject จาก Terminal ${job.terminalReject.terminal}: ${REASONS[reason]}${note ? ` (${note})` : ""} ให้ WH3 พิมพ์เอกสารและส่งคนขับไปรับของกลับ` };
    }
    if (!now) fail("House นี้ไม่มีรายการ Reject");
    if (now.storedAt) { if (action === "stored") return { replayed: true }; fail("เก็บของเข้าคลังแล้ว"); }
    if (action === "cancel") {
        if (now.collectedAt) fail("คนขับรับของกลับแล้ว ยกเลิกไม่ได้");
        job.terminalRejectHistory = [...(job.terminalRejectHistory || []), { ...now, cancelledAt: at, cancelledBy: actor.id }].slice(-20);
        job.status = now.statusBefore;
        delete job.terminalReject;
        return { replayed: false };
    }
    if (action === "printed") {
        if (now.collectedAt) fail("คนขับรับของกลับแล้ว เปลี่ยนคนขับไม่ได้");
        const driver = driverLeg.picked(db.users, payload.driverId);
        if (now.printedAt && now.driverId === driver.id) return { replayed: true };
        Object.assign(now, { printedAt: now.printedAt || at, printedBy: now.printedBy || actor.id, driverId: driver.id, driverName: driver.name, assignedAt: at, assignedBy: actor.id });
        return { replayed: false };
    }
    if (action === "collected") {
        if (now.collectedAt) return { replayed: true };
        if (!now.printedAt) fail("รอ WH3 พิมพ์เอกสาร Reject ก่อน");
        if (actor.role === "Driver" && now.driverId !== actor.id) fail("งานรับของ Reject นี้ไม่ได้มอบให้คุณ", 403);
        saveFiles("TerminalRejectCollected", filesOf(payload, "รูปของที่รับคืนและเอกสารที่ Terminal ยืนยัน"));
        Object.assign(now, { collectedAt: at, collectedBy: actor.id });
        return { replayed: false, alert: `คนขับ ${now.driverName} รับของ Reject House ${job.houseNumber} จาก Terminal แล้ว กำลังกลับ WH3` };
    }
    // stored
    if (!now.collectedAt) fail("รอคนขับรับของกลับจาก Terminal ก่อน");
    const p = { ...payload, locationId: text(payload.locationId) };
    if (!p.locationId) fail("ใส่หรือสแกน Location ที่เก็บของ", 422);
    const storedNote = text(payload.note);
    if (storedNote.length < 3) fail("ใส่หมายเหตุของที่ตีกลับ เช่น สภาพของ หรือสิ่งที่ต้องแก้ก่อนส่งใหม่", 422);
    Object.assign(p, warehouse.storageQuantities(db, job, p));
    const target = warehouse.validateLocation(db, job, p);
    const round = { rejectedAt: now.reportedAt, storedAt: at };
    for (const field of ROUND_FIELDS) if (job[field] !== undefined) { round[field] = job[field]; delete job[field]; }
    round.stepTracking = {};
    for (const key of Object.keys(job.stepTracking || {})) if (key.startsWith("outbound_")) { round.stepTracking[key] = job.stepTracking[key]; delete job.stepTracking[key]; }
    job.outboundRounds = [...(job.outboundRounds || []), round];
    place(db, job, target, p, at);
    job.driverRouteStatus = "Available";
    Object.assign(now, { storedAt: at, storedBy: actor.id, storedLocation: job.warehouseLocation, storedNote });
    job.status = job.trackType === "Pair" && receipts.house(job).complete && quality.approved(job) ? "ReadyForTerminal" : "Stored";
    return { replayed: false, alert: `ของตีกลับ House ${job.houseNumber} จาก Terminal ${now.terminal} เก็บเข้า ${job.warehouseLocation} แล้ว · หมายเหตุ: ${storedNote}` };
}

function place(db, job, target, p, at) {
    const id = target.code && !(db.locations || []).includes(target) ? target.code : target.id;
    if ((db.locations || []).includes(target)) Object.assign(target, { status: "Occupied", currentHouseId: job.houseNumber });
    else {
        target.occupiedBy = (target.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
        target.occupiedBy.push({ houseNumber: job.houseNumber, level: Number(p.level) || 1, pallets: Number(p.pallets) || 0, boxes: Number(p.boxes) || 0, areaSqm: Number(p.areaSqm) || 0, volumeCbm: Number(p.volumeCbm) || 0, at });
        if (target.zoneId) job.warehouseZoneId = target.zoneId;
    }
    const zone = (db.warehouseMap?.zones || []).find(z => z.id === target.zoneId);
    const flat = (db.locations || []).includes(target) || target.zoneLevel === true || zone?.storageMode === "Flexible";
    Object.assign(job, { previousLocationId: job.locationId || "", locationId: id, warehouseLocation: flat ? id : `${id}-L${Number(p.level) || 1}`, locationMovedAt: at });
}

// Picking the House again starts a new trip.
function begin(job) {
    if (open(job)) assertNone(job);
    if (!job.terminalReject) return;
    job.terminalRejectHistory = [...(job.terminalRejectHistory || []), job.terminalReject].slice(-20);
    delete job.terminalReject;
}

// Goods waiting at a Terminal for this driver to collect.
function forDriver(db, driverId) {
    return (db.jobs || []).filter(j => driverId && open(j) && j.terminalReject.driverId === driverId && j.terminalReject.printedAt && !j.terminalReject.collectedAt)
        .map(j => ({ house: j.houseNumber, terminal: j.terminalReject.terminal, reason: j.terminalReject.reasonLabel, note: j.terminalReject.note, assignedAt: j.terminalReject.assignedAt }));
}

module.exports = { ACTIONS, REASONS, ROUND_FIELDS, open, out, assertNone, act, begin, forDriver };
