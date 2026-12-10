/* eslint-disable @typescript-eslint/no-require-imports -- server-only domain service */
// Customer names cut at 20 characters by an import source ("CELESTICA (THAILAND)") created
// duplicates of customers that already exist with the full name ("CELESTICA (THAILAND) LIMITED"),
// usually the one that has the billing address. Merging moves the jobs and bills of the cut record
// to the full one. Nothing is deleted: the cut record is kept and marked mergedInto.
'use strict';
const crypto = require('node:crypto');

const CUT_LENGTH = 20;
const norm = value => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
const fail = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };
const active = customer => customer && !customer.mergedInto;
const hasAddress = customer => Boolean(String(customer?.address || '').trim());

// A source file cuts names at 20 characters; when the 20th character was a space, the name was
// then trimmed to 19 ("GOODYEAR (THAILAND)" from "GOODYEAR (THAILAND) PUBLIC CO., LTD").
function isCutOf(cutName, fullName) {
    const cut = String(cutName || '').trim(), full = String(fullName || '').trim();
    if (full.length <= CUT_LENGTH) return false;
    if (cut.length === CUT_LENGTH) return norm(full).startsWith(norm(cut));
    return cut.length === CUT_LENGTH - 1 && full.slice(0, CUT_LENGTH - 1).toLowerCase() === cut.toLowerCase() && full[CUT_LENGTH - 1] === ' ';
}

// Full-name customers a cut name may stand for, the one used by most jobs first.
function fullMatches(db, name, exceptId) {
    if (!norm(name)) return [];
    const jobsOf = id => (db.jobs || []).filter(job => job.customerId === id).length;
    return (db.customers || [])
        .filter(other => active(other) && other.id !== exceptId && isCutOf(name, other.name))
        .sort((a, b) => jobsOf(b.id) - jobsOf(a.id) || Number(hasAddress(b)) - Number(hasAddress(a)) || String(a.name).localeCompare(String(b.name)));
}

// choices: { sourceId: targetId } picked by Admin, for a cut name with several full names or for
// two full-name records of the same company. Cut names with one full name merge on their own;
// with several and no choice they are listed, not guessed.
function plan(db, choices = {}) {
    const isOpen = job => !['Cancelled', 'Completed'].includes(job.status);
    const byId = Object.fromEntries((db.customers || []).map(c => [c.id, c]));
    const merges = [], unmatched = [], needsChoice = [], invalidChoices = [];
    const rowFor = source => {
        const jobs = (db.jobs || []).filter(job => job.customerId === source.id);
        return { sourceId: source.id, sourceName: source.name, jobs: jobs.length, openJobs: jobs.filter(isOpen).length };
    };
    const push = (row, target, extra) => merges.push({ ...row, targetId: target.id, targetName: target.name, targetHasAddress: hasAddress(target), targetHasTaxId: Boolean(target.taxId),
        bills: (db.billing || []).filter(bill => bill.customerId === row.sourceId).length, ...extra });
    const chosen = Object.entries(choices || {}).filter(([s, t]) => {
        const ok = active(byId[s]) && active(byId[t]) && s !== t && !Object.prototype.hasOwnProperty.call(choices, t);
        if (!ok) invalidChoices.push({ sourceId: s, targetId: t });
        return ok;
    });
    const chosenFor = Object.fromEntries(chosen);
    for (const source of (db.customers || []).filter(active)) {
        const row = rowFor(source);
        if (chosenFor[source.id]) { push(row, byId[chosenFor[source.id]], { chosen: true, otherCandidates: [] }); continue; }
        const length = String(source.name || '').trim().length;
        if (length !== CUT_LENGTH && length !== CUT_LENGTH - 1) continue;
        const matches = fullMatches(db, source.name, source.id);
        if (matches.length === 1) { push(row, matches[0], { chosen: false, otherCandidates: [] }); continue; }
        if (matches.length > 1) { needsChoice.push({ ...row, candidates: matches.map(c => ({ id: c.id, name: c.name, hasAddress: hasAddress(c) })) }); continue; }
        if (length === CUT_LENGTH && row.jobs) unmatched.push(row);
    }
    const order = (a, b) => b.openJobs - a.openJobs || b.jobs - a.jobs;
    merges.sort(order); unmatched.sort(order); needsChoice.sort(order);
    const hash = crypto.createHash('sha256').update(JSON.stringify(merges.map(m => [m.sourceId, m.targetId, m.jobs, m.bills]))).digest('hex').slice(0, 16);
    return {
        hash, merges, needsChoice, unmatched, invalidChoices,
        totals: {
            customers: merges.length, jobs: merges.reduce((s, m) => s + m.jobs, 0), openJobs: merges.reduce((s, m) => s + m.openJobs, 0),
            openJobsGainingAddress: merges.filter(m => m.targetHasAddress).reduce((s, m) => s + m.openJobs, 0),
            needsChoice: needsChoice.length, unmatchedCustomers: unmatched.length, unmatchedOpenJobs: unmatched.reduce((s, m) => s + m.openJobs, 0)
        }
    };
}

// Apply exactly the plan the person reviewed: the hash must match the current plan.
function apply(db, { actor, expectedHash, choices = {}, at }) {
    if (!actor || actor.role !== 'Admin') fail('เฉพาะ Admin รวมรายชื่อลูกค้าได้', 403);
    const current = plan(db, choices);
    if (current.invalidChoices.length) fail('คู่ที่เลือกรวมไม่ถูกต้อง: ' + current.invalidChoices.map(c => c.sourceId + '→' + c.targetId).join(', '), 400);
    if (!expectedHash || expectedHash !== current.hash) fail('ข้อมูลลูกค้าเปลี่ยนหลังดูตัวอย่าง กรุณาดูตัวอย่างใหม่ก่อนยืนยัน');
    const byId = Object.fromEntries((db.customers || []).map(c => [c.id, c]));
    let movedJobs = 0, movedBills = 0;
    for (const merge of current.merges) {
        const source = byId[merge.sourceId], target = byId[merge.targetId];
        for (const job of db.jobs || []) {
            if (job.customerId !== source.id) continue;
            job.customerNameBeforeMerge = job.customerName;
            job.customerId = target.id;
            job.customerName = target.name;
            job.updatedAt = at;
            movedJobs++;
        }
        for (const bill of db.billing || []) {
            if (bill.customerId !== source.id) continue;
            bill.customerId = target.id;
            if (bill.customerName) bill.customerName = target.name;
            movedBills++;
        }
        // Keep contact details the full record lacks.
        for (const key of ['phone', 'contactPerson', 'billingEmail', 'taxId', 'address']) {
            if (!String(target[key] || '').trim() && String(source[key] || '').trim()) target[key] = source[key];
        }
        Object.assign(source, { mergedInto: target.id, mergedAt: at, mergedBy: actor.id });
    }
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, action: 'CustomersMerged', actorId: actor.id, at,
        detail: { hash: current.hash, customers: current.merges.length, movedJobs, movedBills, pairs: current.merges.map(m => [m.sourceId, m.targetId]) } });
    return { merged: current.merges.length, movedJobs, movedBills, needsChoice: current.needsChoice, unmatched: current.unmatched };
}

// New imports: a merged record or a cut name resolves to the full-name customer.
function resolve(db, customer) {
    let seen = 0;
    while (customer?.mergedInto && seen++ < 5) customer = (db.customers || []).find(c => c.id === customer.mergedInto) || customer;
    return customer;
}

module.exports = { CUT_LENGTH, isCutOf, fullMatches, plan, apply, resolve };
