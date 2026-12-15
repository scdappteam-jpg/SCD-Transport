'use strict';
// WH3 receives against the driver's pickup count. When WH3 counts something
// else, WH3 asks to correct the count and attaches the invoice. CS or Admin
// checks the invoice: it matches -> approve (the corrected count becomes the
// plan and the WH3 receipt); it does not -> ask the customer for a new invoice,
// attach it, and review again.
const crypto = require('node:crypto');
const core = require('../../public/legacy/receipt-core/index.js');

const UNITS = ['PLT', 'CTN', 'BUNDLE'];
const OPEN = ['Pending', 'InvoiceRequested'];
const REQUESTERS = ['Admin', 'Executive', 'WH3_TeamLeader', 'WH_Staff'];
// Transport admins confirm with CS by phone, so they review too.
const REVIEWERS = ['Team_Transport', 'CS', 'Admin', 'Executive'];

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }
const text = (value, max = 1000) => String(value ?? '').trim().slice(0, max);
const label = counts => Object.entries(counts || {}).filter(([, n]) => n).map(([unit, n]) => `${n} ${unit}`).join(' + ') || '0';

function counts(raw, plan) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('กรอกยอดที่นับได้จริง');
    const units = new Set([...UNITS, ...Object.keys(plan)]);
    const out = {};
    for (const [unit, value] of Object.entries(raw)) {
        if (value === '' || value === null || value === undefined) continue;
        if (!units.has(unit)) fail(`ไม่รู้จักหน่วย ${unit}`);
        if (!core.valid(value)) fail(`จำนวน ${unit} ต้องเป็นจำนวนเต็มตั้งแต่ 0`);
        if (Number(value) > 0) out[unit] = Number(value);
    }
    if (!Object.keys(out).length) fail('กรอกยอดที่นับได้จริงอย่างน้อย 1 หน่วย');
    return out;
}

const same = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(unit => (a[unit] || 0) === (b[unit] || 0));

// WH3 asks to correct the count. `invoices` are saved attachments ({fileId,url,mimeType}).
function request(job, payload, actor, at, invoices) {
    if (!REQUESTERS.includes(actor?.role)) fail('ไม่มีสิทธิ์แจ้งแก้ยอดรับ', 403);
    const plan = core.planned(job);
    const planCounts = plan.known ? plan.counts : {};
    const corrected = counts(payload.counts, planCounts);
    if (plan.known && same(corrected, planCounts)) fail('ยอดที่นับได้ตรงกับยอดคนขับแล้ว ให้กดยืนยันยอดรับได้เลย');
    const reason = text(payload.reason);
    if (reason.length < 3) fail('กรุณาระบุเหตุผลที่ยอดไม่ตรง');
    if (!invoices.length) fail('กรุณาแนบอินวอยอย่างน้อย 1 ไฟล์');
    const previous = job.receiptCorrection;
    if (previous && OPEN.includes(previous.status) && previous.requestedBy !== actor.id && !['Admin', 'Executive', 'WH3_TeamLeader'].includes(actor.role)) fail('มีคำขอแก้ยอดของ House นี้รออยู่แล้ว', 409);
    const history = previous ? [...(previous.history || [])] : [];
    history.push({ action: previous && OPEN.includes(previous.status) ? 'Updated' : 'Requested', by: actor.id, at, counts: corrected, note: reason });
    job.receiptCorrection = {
        id: previous && OPEN.includes(previous.status) ? previous.id : `RCORR-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        status: 'Pending',
        counts: corrected,
        plannedBefore: planCounts,
        planSource: job.packageCountsSource || '',
        reason,
        invoices: invoices.map(file => ({ fileId: file.fileId, url: file.url, mimeType: file.mimeType, addedAt: at, addedBy: actor.id })),
        requestedBy: actor.id,
        requestedAt: at,
        history
    };
    job.updatedAt = at;
    return job.receiptCorrection;
}

function openCorrection(job) {
    const item = job.receiptCorrection;
    if (!item || !OPEN.includes(item.status)) fail('ไม่มีคำขอแก้ยอดที่รอดำเนินการ', 409);
    return item;
}

// CS / Admin decision. 'approve' changes the plan; the route then records the
// WH3 receipt. 'new-invoice' waits for a new invoice from the customer.
function review(job, payload, actor, at) {
    if (!REVIEWERS.includes(actor?.role)) fail('เฉพาะทีม Transport หรือ Admin เท่านั้น', 403);
    const item = openCorrection(job);
    if (item.status !== 'Pending') fail('รออินวอยใหม่อยู่ แนบอินวอยใหม่ก่อนตรวจอีกครั้ง', 409);
    const note = text(payload.note);
    if (payload.decision === 'approve') {
        job.packageCountsBeforeCorrection = core.planned(job).known ? core.planned(job).counts : null;
        job.packageCounts = { ...item.counts };
        job.packageCountsSource = 'WH3Correction';
        job.packageCountsSetAt = at;
        job.packageType = Object.keys(item.counts).length === 1 ? ({ PLT: 'Pallet', CTN: 'Carton', BUNDLE: 'Bundle' }[Object.keys(item.counts)[0]] || job.packageType) : 'Mixed';
        Object.assign(item, { status: 'Approved', decidedBy: actor.id, decidedAt: at });
        item.history.push({ action: 'Approved', by: actor.id, at, note });
    } else if (payload.decision === 'new-invoice') {
        if (note.length < 3) fail('ระบุว่าอินวอยไม่ตรงตรงไหน เพื่อแจ้งลูกค้าขออินวอยใหม่');
        Object.assign(item, { status: 'InvoiceRequested', invoiceRequestedAt: at, invoiceRequestedBy: actor.id, invoiceRequestNote: note });
        item.history.push({ action: 'InvoiceRequested', by: actor.id, at, note });
    } else fail('เลือกอนุมัติ หรือขออินวอยใหม่');
    job.updatedAt = at;
    return item;
}

// A new invoice from the customer: back to review.
function addInvoice(job, actor, at, invoices) {
    if (!REVIEWERS.includes(actor?.role) && !REQUESTERS.includes(actor?.role)) fail('ไม่มีสิทธิ์แนบอินวอย', 403);
    const item = openCorrection(job);
    if (!invoices.length) fail('กรุณาแนบอินวอยใหม่');
    item.invoices.push(...invoices.map(file => ({ fileId: file.fileId, url: file.url, mimeType: file.mimeType, addedAt: at, addedBy: actor.id, replacement: true })));
    item.status = 'Pending';
    item.history.push({ action: 'InvoiceAdded', by: actor.id, at });
    job.updatedAt = at;
    return item;
}

function list(db, actor) {
    if (!REVIEWERS.includes(actor?.role) && !REQUESTERS.includes(actor?.role)) fail('ไม่มีสิทธิ์ดูคำขอแก้ยอด', 403);
    const users = new Map((db.users || []).map(user => [user.id, user]));
    const name = id => { const u = users.get(id); return u ? `${u.code || ''} ${u.name || ''}`.trim() : id || ''; };
    return (db.jobs || []).filter(job => OPEN.includes(job.receiptCorrection?.status)).map(job => ({
        houseNumber: job.houseNumber,
        customerName: job.customerName || '',
        invoiceNo: job.csInvoiceNo || job.invoiceNo || '',
        ...job.receiptCorrection,
        requestedByName: name(job.receiptCorrection.requestedBy),
        history: undefined
    })).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
}

function notifyText(job, item, kind) {
    if (kind === 'request') return `WH3 แจ้งแก้ยอดรับ House ${job.houseNumber}\nยอดคนขับ ${label(item.plannedBefore)} → WH3 นับได้ ${label(item.counts)}\nเหตุผล: ${item.reason}\nตรวจอินวอยที่ CS Queue › คำขอแก้ยอดรับ`;
    if (kind === 'new-invoice') return `ขออินวอยใหม่ House ${job.houseNumber}: ${item.invoiceRequestNote}`;
    return `อนุมัติแก้ยอดรับ House ${job.houseNumber} เป็น ${label(item.counts)}`;
}

module.exports = { UNITS, OPEN, REQUESTERS, REVIEWERS, request, review, addInvoice, list, notifyText, label };
