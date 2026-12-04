// What changed when a plan file (Consol Planning / Pickup Report) is imported again.
// The importers keep updating jobs as before; this compares every job before and
// after one file and reports, per House:
//  - new jobs
//  - field changes (before -> after), split into jobs not started yet and jobs
//    already in progress (CS confirmed, driver set, Cargo issued or past Pending),
//    which get `fileChangeReview` so CS checks the change
//  - Houses still waiting that dropped out of the file (`fileMissingSince`),
//    and Houses that came back
// It also builds the alerts for CS and Transport. Workflow status is never changed here:
// the owner decided file changes only alert (4 Dec 2026); people move the job themselves.
"use strict";

const SOURCES = { consol: "GlobalConsolCSV", pickup: "PickupReportXlsx" };
const FIELDS = [
    ["customerName", "ลูกค้า"], ["consigneeName", "ผู้รับปลายทาง"], ["destAirport", "ปลายทาง"],
    ["flightNo", "ไฟลท์"], ["flightTime", "เวลาไฟลท์", "time"], ["mawbNumber", "Master"],
    ["pieceCount", "จำนวน", "number"], ["weight", "น้ำหนัก", "number"], ["dgType", "DG"], ["cargoType", "ประเภทสินค้า"],
    ["readyTime", "เวลาพร้อมรับ", "time"], ["closeTime", "เวลาปิดรับ", "time"],
    ["pickupLocation", "ที่อยู่รับสินค้า"], ["contact", "ผู้ติดต่อ"], ["tel", "เบอร์โทร"]
];
const LABEL = Object.fromEntries(FIELDS.map(([key, label]) => [key, label]));
const ROLES = ["CS", "Team_Transport", "Admin"];
const MAX_JOB_ALERTS = 20;
const LIST = 10;

const text = value => String(value ?? "").replace(/\s+/g, " ").trim();
function same(kind, a, b) {
    if (kind === "number") {
        const x = Number(String(a ?? "").replace(/,/g, "")), y = Number(String(b ?? "").replace(/,/g, ""));
        if (Number.isFinite(x) && Number.isFinite(y) && text(a) && text(b)) return x === y;
    }
    if (kind === "time" && text(a) && text(b)) {
        const x = Date.parse(a), y = Date.parse(b);
        if (Number.isFinite(x) && Number.isFinite(y)) return x === y;
    }
    return text(a).toUpperCase() === text(b).toUpperCase();
}

const keyOf = job => String(job?.id || job?.houseNumber || "");
const snapshot = job => Object.fromEntries(FIELDS.map(([key]) => [key, job[key] ?? ""]));
const started = job => Boolean(job.csConfirmed || job.driverId || job.cargoIssuedAt || (job.status && job.status !== "Pending"));
const isTestJob = job => /^sit[-_]/i.test(String(job.driverId || "")) || /^SIT/i.test(String(job.houseNumber || ""));

function diff(before, job) {
    const out = [];
    for (const [key, , kind] of FIELDS) {
        const from = before[key], to = job[key] ?? "";
        if (!text(from) && !text(to)) continue;
        if (!same(kind, from, to)) out.push({ field: key, label: LABEL[key], from: text(from), to: text(to) });
    }
    return out;
}

// Before running one importer: remember every job as it is now.
function before(db) {
    return new Map((db.jobs || []).map(job => [keyOf(job), snapshot(job)]));
}

// A House is only "missing" if it is still waiting for work and its date is today or later.
// Older rows drop out of the reports normally once the cargo is received or the flight left.
function dueDate(job, kind) {
    const value = kind === "pickup" ? job.readyTime || job.pickupDate || job.closeTime : job.flightTime || job.workDate || job.planDate;
    const at = Date.parse(value || "");
    return Number.isFinite(at) ? at : null;
}
const bangkokDayStart = iso => Date.parse(new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 10) + "T00:00:00+07:00");

// After the importer: compare, mark jobs, log the changes and return a report.
function after(db, kind, snapshotBefore, importedJobs, { at, fileName = "" } = {}) {
    const source = SOURCES[kind];
    const imported = new Map();
    for (const job of importedJobs || []) if (job) imported.set(keyOf(job), job);
    const report = { kind, fileName, at, newJobs: [], changed: [], missing: [], returned: [], partialFile: false };
    for (const [key, job] of imported) {
        const old = snapshotBefore.get(key);
        if (job.fileMissingSince) { report.returned.push(job.houseNumber); delete job.fileMissingSince; }
        if (!old) { report.newJobs.push({ houseNumber: job.houseNumber, mawbNumber: text(job.mawbNumber), customerName: text(job.customerName) }); continue; }
        const changes = diff(old, job);
        if (!changes.length) continue;
        const inProgress = started(job);
        report.changed.push({ houseNumber: job.houseNumber, mawbNumber: text(job.mawbNumber), changes, inProgress, test: isTestJob(job) });
        if (inProgress) {
            const previous = job.fileChangeReview?.status === "Pending" ? job.fileChangeReview.changes || [] : [];
            const merged = [...previous.filter(p => !changes.some(c => c.field === p.field)), ...changes.map(c => {
                const earlier = previous.find(p => p.field === c.field);
                return earlier ? { ...c, from: earlier.from } : c;
            })].filter(c => !same(FIELDS.find(([k]) => k === c.field)?.[2], c.from, c.to));
            if (merged.length) job.fileChangeReview = { status: "Pending", changes: merged, at, fileName };
            else delete job.fileChangeReview;
        }
    }
    if (source && imported.size) {
        const today = bangkokDayStart(at);
        const candidates = (db.jobs || []).filter(job => job.source === source && !imported.has(keyOf(job)) && !started(job) && !job.fileMissingSince
            && !(job.mergedHouseNumbers || []).length && (dueDate(job, kind) ?? -Infinity) >= today);
        const waiting = (db.jobs || []).filter(job => job.source === source && !started(job) && (dueDate(job, kind) ?? -Infinity) >= today).length;
        // A file missing more than half of the waiting Houses is treated as cut short, not as cancellations.
        if (candidates.length && candidates.length > waiting / 2 && candidates.length > 5) report.partialFile = true;
        else for (const job of candidates) {
            job.fileMissingSince = at;
            report.missing.push({ houseNumber: job.houseNumber, mawbNumber: text(job.mawbNumber), customerName: text(job.customerName) });
        }
    }
    const log = [
        ...report.newJobs.map(j => ({ houseNumber: j.houseNumber, type: "NEW_JOB" })),
        ...report.changed.map(c => ({ houseNumber: c.houseNumber, type: c.inProgress ? "FILE_CHANGED_IN_PROGRESS" : "FILE_CHANGED", fields: c.changes })),
        ...report.missing.map(m => ({ houseNumber: m.houseNumber, type: "MISSING_FROM_FILE" })),
        ...report.returned.map(houseNumber => ({ houseNumber, type: "BACK_IN_FILE" }))
    ].map((entry, i) => ({ id: `FILE-${Date.parse(at)}-${i}`, source: kind, fileName, createdAt: at, changes: [entry.type], ...entry }));
    db.importChanges = [...(db.importChanges || []), ...log].slice(-300);
    return report;
}

const byMaster = rows => {
    const groups = new Map();
    for (const row of rows) groups.set(row.mawbNumber || "ไม่มี Master", [...(groups.get(row.mawbNumber || "ไม่มี Master") || []), row.houseNumber]);
    const list = [...groups].sort(([a], [b]) => (a === "ไม่มี Master") - (b === "ไม่มี Master")).map(([master, houses]) => `Master ${master} (${houses.length} House)`);
    return list.slice(0, LIST).join(" · ") + (list.length > LIST ? ` · และอีก ${list.length - LIST} Master` : "");
};
const changeText = changes => changes.map(c => `${c.label} ${c.from || "-"} → ${c.to || "-"}`).join(" · ");
const fileName = report => report.fileName ? ` (${report.fileName})` : "";

// The alerts to send for one import, for srs-alerts.notify.
function alerts(report) {
    const out = [], where = fileName(report);
    if (report.newJobs.length) out.push({ kind: "Import-NewJobs", title: `งานใหม่จากไฟล์ ${report.newJobs.length} งาน`, severity: "info", roles: ROLES,
        houseNumber: report.newJobs[0].houseNumber, message: `งานใหม่จากไฟล์${where} ${report.newJobs.length} งาน: ${byMaster(report.newJobs)}` });
    const urgent = report.changed.filter(c => c.inProgress);
    for (const c of urgent.slice(0, MAX_JOB_ALERTS)) out.push({ kind: "Import-ChangedInProgress", title: `ไฟล์เปลี่ยน House ${c.houseNumber} ที่เริ่มงานแล้ว`, severity: "danger", roles: ROLES,
        houseNumber: c.houseNumber, message: `ไฟล์เปลี่ยนหลังเริ่มงาน House ${c.houseNumber}${c.mawbNumber ? ` · Master ${c.mawbNumber}` : ""}: ${changeText(c.changes)} · CS ตรวจและยืนยันการเปลี่ยน` });
    if (urgent.length > MAX_JOB_ALERTS) out.push({ kind: "Import-ChangedInProgress", title: "ไฟล์เปลี่ยนงานที่เริ่มแล้วอีกหลายงาน", severity: "danger", roles: ROLES,
        houseNumber: urgent[MAX_JOB_ALERTS].houseNumber, message: `ไฟล์เปลี่ยนงานที่เริ่มแล้วอีก ${urgent.length - MAX_JOB_ALERTS} House ดูที่รายการเปลี่ยนแปลงจากไฟล์` });
    const waiting = report.changed.filter(c => !c.inProgress);
    if (waiting.length) {
        const fields = [...new Set(waiting.flatMap(c => c.changes.map(x => x.label)))].join(" · ");
        out.push({ kind: "Import-Changed", title: `ไฟล์อัปเดต ${waiting.length} งานที่ยังไม่เริ่ม`, severity: "warning", roles: ROLES, houseNumber: waiting[0].houseNumber,
            message: `ไฟล์อัปเดต${where} ${waiting.length} งานที่ยังไม่เริ่ม (${fields}): ${byMaster(waiting)}` });
    }
    if (report.missing.length) out.push({ kind: "Import-MissingFromFile", title: `House หายจากไฟล์ ${report.missing.length} งาน`, severity: "warning", roles: ROLES,
        houseNumber: report.missing[0].houseNumber, message: `House ที่ยังรอทำหายจากไฟล์${where} ${report.missing.length} งาน อาจถูกยกเลิกหรือเลื่อน ตรวจกับลูกค้า: ${byMaster(report.missing)}` });
    if (report.partialFile) out.push({ kind: "Import-PartialFile", title: "ไฟล์อาจไม่ครบ", severity: "warning", roles: ROLES,
        message: `ไฟล์${where} มีงานน้อยกว่าที่รออยู่เกินครึ่ง ระบบไม่ถือว่างานที่หายถูกยกเลิก ตรวจว่าไฟล์ครบหรือไม่` });
    return out;
}

// CS accepts a file change on a job that is already in progress.
function acceptReview(db, { actor, houseNumber, at }) {
    if (!actor || !["CS", "Team_Transport", "Admin", "Executive"].includes(actor.role)) throw Object.assign(new Error("เฉพาะ CS · Transport · Admin"), { statusCode: 403 });
    const job = (db.jobs || []).find(j => j.houseNumber === houseNumber || j.id === houseNumber);
    if (!job?.fileChangeReview || job.fileChangeReview.status !== "Pending") throw Object.assign(new Error("ไม่มีการเปลี่ยนจากไฟล์ที่รอตรวจ"), { statusCode: 404 });
    job.fileChangeReview = { ...job.fileChangeReview, status: "Accepted", acceptedAt: at, acceptedBy: actor.id };
    return job.fileChangeReview;
}

// Replacing every job would also wipe a running SIT test.
function blockReplaceAll(db) {
    const tests = (db.jobs || []).filter(isTestJob);
    if (tests.length) throw Object.assign(new Error(`มีงานทดสอบ SIT ค้างอยู่ ${tests.length} งาน รีเซ็ตหรือกู้คืนก่อนนำเข้าแบบแทนที่ทั้งหมด`), { statusCode: 409 });
}

module.exports = { SOURCES, FIELDS, before, after, alerts, diff, started, isTestJob, acceptReview, blockReplaceAll };
