// EI (Shipping) accounts see only the customers an Admin linked to them
// (SRS 4.1). user.eiCustomerIds holds customer ids from db.customers; jobs link
// through job.customerId. An EI account with no linked customers keeps seeing
// every customer, so existing accounts keep working until an Admin links them.
"use strict";

function fail(message, statusCode = 403) { throw Object.assign(new Error(message), { statusCode }); }

function scopeFor(user) {
    if (user?.role !== "EI_Customer") return null;
    const ids = (Array.isArray(user.eiCustomerIds) ? user.eiCustomerIds : []).map(String).filter(Boolean);
    return ids.length ? new Set(ids) : null;
}

const allowed = (scope, job) => !scope || Boolean(job && scope.has(String(job.customerId || "")));

// Admin input → clean list of existing customer ids (unknown ids rejected).
function sanitizeIds(db, ids) {
    if (!Array.isArray(ids)) fail("รายการลูกค้าต้องเป็นรายการ", 422);
    const known = new Set((db.customers || []).map(c => String(c.id)));
    const clean = [ ...new Set(ids.map(id => String(id || "").trim()).filter(Boolean)) ];
    const unknown = clean.filter(id => !known.has(id));
    if (unknown.length) fail(`ไม่พบลูกค้า: ${unknown.slice(0, 3).join(", ")}`, 422);
    return clean;
}

function assertJobs(scope, jobs) {
    if (!scope) return;
    if ((jobs || []).some(job => !allowed(scope, job))) fail("บัญชี EI นี้ไม่ได้ดูแลลูกค้าของ House ที่เลือก", 403);
}

function filterDashboard(dashboard, scope, jobsByHouse) {
    const jobs = (dashboard.jobs || []).filter(job => allowed(scope, job));
    const houses = new Set(jobs.map(job => job.houseNumber));
    const houseOk = row => Boolean(row?.houseNumber) && houses.has(row.houseNumber);
    const jobOk = row => houseOk(row) || Boolean(row?.houseNumber && allowed(scope, jobsByHouse.get(row.houseNumber)));
    const out = { ...dashboard, jobs };
    if (Array.isArray(dashboard.flightRiskJobs)) out.flightRiskJobs = dashboard.flightRiskJobs.filter(job => allowed(scope, job) || houseOk(job));
    for (const key of [ "attachments", "alerts", "billing" ]) if (Array.isArray(dashboard[key])) out[key] = dashboard[key].filter(jobOk);
    for (const key of [ "importChanges", "importHistory", "staffStats", "receiptMasters" ]) if (key in dashboard) out[key] = Array.isArray(dashboard[key]) ? [] : {};
    if (dashboard.metrics) out.metrics = { ...dashboard.metrics, billedAmount: 0, pendingAmount: 0 };
    return out;
}

// Applied to every JSON response sent to a scoped EI account.
function filterPayload(payload, scope, db) {
    if (!scope || !payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
    const jobsByHouse = new Map((db?.jobs || []).map(job => [ job.houseNumber, job ]));
    const out = { ...payload };
    if (out.dashboard && typeof out.dashboard === "object") out.dashboard = filterDashboard(out.dashboard, scope, jobsByHouse);
    if (Array.isArray(out.jobs)) out.jobs = out.jobs.filter(job => !job?.houseNumber || allowed(scope, job.customerId !== undefined ? job : jobsByHouse.get(job.houseNumber)));
    if (out.job?.houseNumber && !allowed(scope, out.job.customerId !== undefined ? out.job : jobsByHouse.get(out.job.houseNumber))) delete out.job;
    if (Array.isArray(out.customers)) out.customers = out.customers.filter(c => scope.has(String(c.id)));
    if (Array.isArray(out.alerts)) out.alerts = out.alerts.filter(alert => alert?.houseNumber && allowed(scope, jobsByHouse.get(alert.houseNumber)));
    return out;
}

module.exports = { scopeFor, allowed, sanitizeIds, assertJobs, filterDashboard, filterPayload };
