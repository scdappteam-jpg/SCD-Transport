/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS compatibility service. */
// Outbound QC (QC ขาออก): the goods are checked once more at WH3 before they go on the truck.
// The checker is any WH3 staff member who did none of this House's inbound work, and loading waits
// until the check has passed. Houses picked before this step existed are not held up.
"use strict";
const receipts = require("./inbound-receipts.cjs");
const cargoTransfer = require("./cargo-transfer.cjs");
const quality = require("./warehouse-quality.cjs");

const ROLES = ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff"];
const MAX_PHOTOS = 10;
const INBOUND_LOGS = {
    InboundOpened: "เปิดรับเข้า", InboundDocumentCheck: "ตรวจเอกสารรับเข้า", InboundMeasured: "วัดได",
    TwinScan: "เก็บเข้า Location", LocationAssigned: "เก็บเข้า Location", InboundClosed: "ปิดรับเข้า"
};

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
const idOf = value => String((value && typeof value === "object" ? value.id : value) || "").trim();

// Everyone who worked on this House on the way in, with what they did: { userId: ["ติดแท็ก", ...] }.
function inboundPeople(db, job) {
    const people = {};
    const add = (who, work) => { const id = idOf(who); if (!id || id === "unknown") return; people[id] ||= []; if (!people[id].includes(work)) people[id].push(work); };
    add(job.inboundDocumentCheckedBy, "ตรวจเอกสารรับเข้า");
    add(job.inboundPickupFormBy, "แนบใบรับสินค้า");
    add(job.inboundReceipt?.confirmedBy, "นับรับเข้า");
    add(job.inboundInspection?.checkedBy, "ตรวจสภาพ");
    add(job.tagInspection?.taggedBy, "ติดแท็ก");
    add(job.qaApproval?.approvedBy, "QC ขาเข้า");
    add(job.inboundMeasure?.by, "วัดได");
    for (const log of db.activityLogs || []) if (log.houseNumber === job.houseNumber && INBOUND_LOGS[log.activityType]) add(log.userId, INBOUND_LOGS[log.activityType]);
    return people;
}

// Picking the goods starts a new outbound round: a check from an earlier round no longer counts.
function begin(db, job) {
    if (job.outboundQc) job.outboundQcHistory = [...(job.outboundQcHistory || []), job.outboundQc].slice(-20);
    delete job.outboundQc;
    job.outboundQcRequired = true;
    job.outboundQcInboundWork = inboundPeople(db, job);
}

function pending(job) { return Boolean(job && job.outboundQcRequired && !job.goodsLoadedAt && job.outboundQc?.passed !== true); }
function assertPassed(job) {
    if (!pending(job)) return;
    fail(job.outboundQc ? `House ${job.houseNumber} QC ขาออกไม่ผ่าน (${job.outboundQc.note}) แก้ไขแล้วตรวจใหม่ให้ผ่านก่อน จึงจะโหลดขึ้นรถได้`
        : `House ${job.houseNumber} ยังไม่ผ่าน QC ขาออก จึงโหลดขึ้นรถไม่ได้ ให้พนักงาน WH ที่ไม่ได้ทำขาเข้าของ House นี้ตรวจก่อน`);
}

function piecesOf(job) { return Object.values(receipts.house(job).received || {}).reduce((sum, n) => sum + (Number(n) || 0), 0); }

// `savePhotos(files)` stores the photos once everything has been checked.
function save(db, job, actor, payload, at, savePhotos) {
    if (!actor || !ROLES.includes(actor.role)) fail("ไม่มีสิทธิ์ตรวจ QC ขาออก", 403);
    if (job.status === "Cancelled" || job.csRejected) fail("งานถูกพักหรือยกเลิก");
    if (!job.outboundPickedAt) fail("ต้องเบิกสินค้าออกจากคลังก่อนตรวจ QC ขาออก");
    if (job.wh3LoadingStartedAt || job.goodsLoadedAt) fail("เริ่มโหลดขึ้นรถแล้ว ตรวจ QC ขาออกไม่ได้");
    if (job.outboundQc?.passed) return { replayed: true, job };
    const own = (job.outboundQcInboundWork || inboundPeople(db, job))[actor.id];
    if (own) fail(`คุณทำขาเข้าของ House นี้แล้ว (${own.join(", ")}) QC ขาออกต้องเป็นพนักงาน WH คนอื่น`, 403);
    const codes = new Set([job.houseNumber, job.hawbNumber].map(v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase()).filter(Boolean));
    if (!String(payload.scannedHouse || "").trim()) fail("ยิงป้าย House ที่ตัวสินค้าก่อน", 422);
    if (!codes.has(quality.labelCode(payload.scannedHouse, codes, job))) fail(`ป้ายที่สแกนไม่ตรงกับ House ${job.houseNumber}`);
    const pieces = Number(payload.pieces);
    if (!Number.isSafeInteger(pieces) || pieces < 0) fail("ใส่จำนวนชิ้นที่นับได้เป็นเลขเต็ม", 422);
    const passed = payload.passed === true, note = String(payload.note || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 500);
    const expected = piecesOf(job);
    if (passed && pieces !== expected) fail(`นับได้ ${pieces} ชิ้น แต่รับเข้าไว้ ${expected} ชิ้น นับใหม่ หรือกด "ไม่ผ่าน" พร้อมบอกเหตุผล`, 422);
    if (!passed && note.length < 5) fail("บอกเหตุผลที่ไม่ผ่าน อย่างน้อย 5 ตัวอักษร", 422);
    const files = Array.isArray(payload.photos) ? payload.photos.filter(f => f && f.base64) : [];
    if (!files.length) fail("ถ่ายรูปสินค้าก่อนขึ้นรถอย่างน้อย 1 รูป", 422);
    if (files.length > MAX_PHOTOS) fail(`แนบได้ไม่เกิน ${MAX_PHOTOS} รูป`, 422);
    files.forEach(file => cargoTransfer.evidence(file, "รูป QC ขาออก"));
    savePhotos(files);
    if (job.outboundQc) job.outboundQcHistory = [...(job.outboundQcHistory || []), job.outboundQc].slice(-20);
    job.outboundQc = { passed, pieces, expected, note, by: actor.id, byName: actor.name || "", at, photos: files.length };
    job.updatedAt = at;
    return { replayed: false, job };
}

module.exports = { ROLES, inboundPeople, begin, pending, assertPassed, piecesOf, save };
