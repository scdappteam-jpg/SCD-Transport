// Jobs that were never run in the system and whose flight has already left
// shipped outside the system. Admin closes them as Completed (not Cancelled)
// so they leave the CS queue, the alert boxes and the risk counts.
"use strict";

const { departedAt } = require("./flight-risk.cjs");

// Before CS hand-off to a driver: no pickup form, no goods in the system.
const NEVER_STARTED = ["Pending", "PendingCSApproval", "CSApproved", "ConfirmedByPlan", "CSRejected", "Rejected"];

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

function candidates(db, nowMs) {
    return (db.jobs || []).filter(job => {
        if (!NEVER_STARTED.includes(job.status)) return false;
        if (job.driverId || job.cargoPickupFormIssuedAt || job.pickupFormNo) return false;
        const left = departedAt(job);
        return left !== null && left < nowMs;
    });
}

// dryRun returns what would close without changing anything.
function close(db, actor, payload, nowIso) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่ปิดงานที่เลยเวลาบินได้", 403);
    const nowMs = Date.parse(nowIso);
    const jobs = candidates(db, nowMs);
    const byStatus = jobs.reduce((m, j) => (m[j.status] = (m[j.status] || 0) + 1, m), {});
    if (payload?.dryRun) return { dryRun: true, count: jobs.length, byStatus, houseNumbers: jobs.slice(0, 50).map(j => j.houseNumber) };
    if (payload?.confirmCount !== jobs.length) fail(`จำนวนงานเปลี่ยนไปแล้ว (ตอนนี้ ${jobs.length} งาน) กรุณาตรวจใหม่`, 409);
    const houses = new Set();
    for (const job of jobs) {
        Object.assign(job, {
            closedFromStatus: job.status,
            status: "Completed",
            completedReason: "เลยเวลาบินแล้ว ส่งออกนอกระบบ",
            completedAt: nowIso,
            completedBy: actor.name || actor.id,
            closedAsDeparted: true,
            redFlag: false,
            flightRiskStatus: "Inactive",
            flightRiskReason: "Job is cancelled or completed",
            flightRiskAlertKey: "",
            updatedAt: nowIso
        });
        houses.add(job.houseNumber);
    }
    db.alerts = (db.alerts || []).filter(alert => !houses.has(alert.houseNumber));
    return { dryRun: false, count: jobs.length, byStatus, houseNumbers: [...houses].slice(0, 50) };
}

module.exports = { NEVER_STARTED, candidates, close };
