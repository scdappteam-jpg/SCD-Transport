// Admin cancels one job before the goods are picked up (wrong order, duplicate,
// customer cancelled, test job). After pickup the goods exist and must go
// through return / customs-cancel instead, so this is refused there.
"use strict";

const ROLES = ["Admin", "Executive"];
const BEFORE_PICKUP = ["Pending", "PendingCSApproval", "CSApproved", "ConfirmedByPlan", "CSRejected", "Rejected", "Assigned", "PickupStarted", "EnRouteToPickup"];

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

function canCancel(job) {
    return Boolean(job) && job.status !== "Cancelled" && BEFORE_PICKUP.includes(job.status);
}

// Validates everything before any change.
function cancel(db, actor, payload, now) {
    if (!actor || !ROLES.includes(actor.role)) fail("เฉพาะ Admin หรือผู้บริหารเท่านั้นที่ยกเลิกงานได้", 403);
    const house = String(payload?.houseNumber || "").trim();
    const job = (db.jobs || []).find(item => item.houseNumber === house);
    if (!job) fail("ไม่พบ House", 404);
    if (job.status === "Cancelled") fail(`House ${job.houseNumber} ถูกยกเลิกไปแล้ว`, 409);
    if (!BEFORE_PICKUP.includes(job.status)) fail(`House ${job.houseNumber} รับสินค้าแล้ว ยกเลิกตรงนี้ไม่ได้ ให้ใช้การคืนสินค้าหรือยกเลิกหลังผ่านศุลกากร`, 409);
    const reason = String(payload?.reason || "").trim();
    if (reason.length < 5) fail("กรุณาใส่เหตุผลการยกเลิกอย่างน้อย 5 ตัวอักษร");
    const previousStatus = job.status;
    Object.assign(job, {
        status: "Cancelled",
        cancelReason: reason,
        cancelledAt: now,
        cancelledBy: actor.name || actor.id,
        cancelledById: actor.id,
        cancelledFromStatus: previousStatus,
        redFlag: false,
        flightRiskStatus: "Cancelled",
        flightRiskAlertKey: "",
        updatedAt: now
    });
    db.alerts = (db.alerts || []).filter(alert => alert.houseNumber !== job.houseNumber);
    return { job, previousStatus };
}

// A cancelled House must not go back into work by being confirmed or issued:
// the driver would only be refused at the start of the round.
function refuseCancelled(jobs) {
    const cancelled = (jobs || []).filter(job => job && job.status === "Cancelled");
    if (!cancelled.length) return;
    const list = cancelled.map(job => `${job.houseNumber}${job.cancelReason ? ` (${job.cancelReason})` : ""}`).join(", ");
    fail(`House ${list} ถูกยกเลิกแล้ว ใช้ทำงานต่อไม่ได้ กรุณาเลือก House อื่น`, 409);
}

module.exports = { ROLES, BEFORE_PICKUP, canCancel, cancel, refuseCancelled };
