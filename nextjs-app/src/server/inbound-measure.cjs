// Inbound measuring (วัดได): the goods are measured once on the way in, right after the count or
// after put-away, and always before QC (and so before the receipt is closed). The sizes are kept as rows and also written to
// job.dimensionText ("2@40x30x30, 1@50x40x40"), the format the weight slip already reads.
"use strict";

const ROLES = ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector", "Check_House"];
const MAX_ROWS = 100;
const MAX_CM = 2000;
const MAX_PIECES = 99999;
const NEEDED_QC = 'ยังไม่ได้วัดได (ยาว กว้าง สูง) ให้วัดในแอปมือถือก่อน แล้วจึงตรวจ QC';
const NEEDED = 'ยังไม่ได้วัดได (ยาว กว้าง สูง) ให้วัดในแอปมือถือ ขั้น "วัดได" ก่อนปิดงานรับเข้า';

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

// Only Houses opened since this step exists must be measured; a size typed at put-away on the web counts.
function pending(job) {
    return Boolean(job && job.inboundMeasureRequired && !job.inboundClosedAt && !String(job.dimensionText || "").trim());
}
function assertMeasured(job) { if (pending(job)) fail(NEEDED, 409); }
function assertBeforeQc(job) { if (pending(job)) fail(NEEDED_QC, 409); }

function cleanRows(input) {
    if (!Array.isArray(input) || !input.length) fail("ใส่ขนาดอย่างน้อย 1 รายการ");
    if (input.length > MAX_ROWS) fail(`ใส่ขนาดได้ไม่เกิน ${MAX_ROWS} รายการ`);
    return input.map((row, i) => {
        const pcs = Number(row?.pcs);
        if (!Number.isSafeInteger(pcs) || pcs < 1 || pcs > MAX_PIECES) fail(`รายการที่ ${i + 1}: ใส่จำนวนชิ้นเป็นเลขเต็มตั้งแต่ 1`);
        const size = [["l", "ยาว"], ["w", "กว้าง"], ["h", "สูง"]].map(([key, label]) => {
            const cm = Math.round(Number(row[key]) * 10) / 10;
            if (!Number.isFinite(cm) || cm <= 0 || cm > MAX_CM) fail(`รายการที่ ${i + 1}: ใส่ความ${label}เป็นเซนติเมตร (มากกว่า 0 ไม่เกิน ${MAX_CM})`);
            return cm;
        });
        return { pcs, l: size[0], w: size[1], h: size[2] };
    });
}
const textOf = rows => rows.map(r => `${r.pcs}@${r.l}x${r.w}x${r.h}`).join(", ");

function save(job, actor, payload, at) {
    if (!actor || !ROLES.includes(actor.role)) fail("ไม่มีสิทธิ์บันทึกขนาดสินค้า", 403);
    if (job.status === "Cancelled" || job.csRejected) fail("งานถูกพักหรือยกเลิก", 409);
    if (!job.inboundReceipt?.confirmedAt) fail("ต้องนับและยืนยันยอดรับก่อนวัดได", 409);
    if (job.goodsLoadedAt || job.terminalArrivedAt || job.terminalClosedAt) fail("ของออกจาก WH3 แล้ว แก้ขนาดไม่ได้", 409);
    const rows = cleanRows(payload.rows), text = textOf(rows);
    // The same sizes sent again (a retry after a lost reply) change nothing.
    if (job.inboundMeasure && job.dimensionText === text) return { replayed: true, job };
    if (job.dimensionText) job.inboundMeasureHistory = [...(job.inboundMeasureHistory || []), { text: job.dimensionText, by: job.inboundMeasure?.by || "", at: job.inboundMeasure?.at || "", replacedAt: at, replacedBy: actor.id }].slice(-20);
    job.inboundMeasure = {
        rows, pieces: rows.reduce((sum, r) => sum + r.pcs, 0),
        volumeCbm: Math.round(rows.reduce((sum, r) => sum + r.pcs * r.l * r.w * r.h, 0) / 1000) / 1000,
        by: actor.id, byName: actor.name || "", at, afterQc: payload.afterQc === true
    };
    job.dimensionText = text;
    job.updatedAt = at;
    return { replayed: false, job };
}

module.exports = { ROLES, NEEDED, pending, assertMeasured, assertBeforeQc, cleanRows, textOf, save };
