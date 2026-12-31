// Inspection at the Terminal ("เปิดตรวจ"): asked once per Master before the job closes.
// opened → pallets × price per pallet, saved as ONE service record per Master, so accounting
// bills it from งานบริการ without typing it again and several Houses never charge it twice.
const ROLES = ["Admin", "Executive", "Terminal"];
const SOURCE = "terminal-inspection";
const MAX_PALLETS = 999, MAX_PRICE = 1000000;

function fail(message, statusCode = 409) { throw Object.assign(new Error(message), { statusCode }); }
const text = value => String(value ?? "").trim();
const keyOf = job => text(job?.mawbNumber || job?.masterNumber).replace(/[\s-]/g, "").toUpperCase();
const housesOf = (db, key) => (db.jobs || []).filter(job => keyOf(job) === key && job.status !== "Cancelled");
// An answer belongs to the Master it was given for: a House moved to another Master has none yet.
const own = job => job?.terminalInspection && job.terminalInspection.master === keyOf(job) ? job.terminalInspection : null;

function answerFor(db, job) {
    const key = keyOf(job);
    if (!key) return null;
    return own(job) || housesOf(db, key).map(own).find(Boolean) || null;
}
// A House added to the Master later takes the answer already given.
function inherit(db, job) {
    const answer = answerFor(db, job);
    if (answer && !own(job)) job.terminalInspection = { ...answer };
    return answer;
}
function assertAnswered(db, job) {
    if (!answerFor(db, job)) fail(`Master ${text(job.mawbNumber || job.masterNumber)} ยังไม่ได้ตอบว่ามีเปิดตรวจไหม ให้ทีม Terminal เปิด House ในมือถือ หน้า Outbound ขั้น "ค่าเปิดตรวจ" แล้วบันทึกก่อนปิดงาน`);
}

function wholeNumber(value, label, max) {
    const raw = text(value).replace(/,/g, "");
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > max) fail(`${label}ต้องเป็นจำนวนเต็ม 1 ถึง ${max}`, 422);
    return Number(raw);
}
function money(value, label, max) {
    const raw = text(value).replace(/,/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0 || Number(raw) > max) fail(`${label}ต้องเป็นตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง`, 422);
    return Number(raw);
}

function recordFor(db, key, jobs) {
    const mine = (db.serviceRecords || []).filter(rec => rec.source === SOURCE);
    const found = mine.find(rec => rec.masterKey === key);
    if (found) return found;
    // The Master number was corrected after the answer: move its record instead of charging again.
    const ids = new Set(jobs.map(job => job.terminalInspection?.recordId).filter(Boolean));
    return mine.find(rec => ids.has(rec.id) && !housesOf(db, rec.masterKey).length) || null;
}

function save(db, job, actor, payload, at, day) {
    if (!actor || !ROLES.includes(actor.role)) fail("ไม่มีสิทธิ์บันทึกค่าเปิดตรวจ", 403);
    const key = keyOf(job);
    if (!key) fail("ยังไม่มีเลข Master (MAWB) ให้แอดมินใส่ในใบงานก่อน จึงบันทึกค่าเปิดตรวจได้");
    if (job.status === "Cancelled") fail("งานนี้ถูกยกเลิก");
    if (!job.terminalArrivedAt) fail("ต้องยืนยันถึง Terminal ก่อนบันทึกค่าเปิดตรวจ");
    if (typeof payload.opened !== "boolean") fail("เลือกก่อนว่า Master นี้มีเปิดตรวจหรือไม่มี", 422);
    const jobs = housesOf(db, key);
    const answer = { master: key, opened: payload.opened, by: actor.id, byName: actor.name || actor.id, at };
    if (payload.opened) {
        if (!["all", "some"].includes(payload.scope)) fail("เลือกว่าเปิดทั้งหมดหรือเปิดบางส่วน", 422);
        answer.scope = payload.scope;
        answer.pallets = wholeNumber(payload.pallets, "จำนวนพาเลท", MAX_PALLETS);
        answer.price = money(payload.pricePerPallet, "ราคาต่อพาเลท", MAX_PRICE);
        answer.amount = Math.round(answer.pallets * answer.price * 100) / 100;
        const customers = [...new Set(jobs.map(item => text(item.customerName)).filter(Boolean))];
        const picked = text(payload.customerName);
        if (picked && !customers.includes(picked)) fail("ลูกค้าที่เลือกไม่ได้อยู่ใน Master นี้", 422);
        if (!picked && customers.length > 1) fail("Master นี้มีหลายลูกค้า เลือกลูกค้าที่จะเก็บค่าเปิดตรวจก่อน", 422);
        answer.customerName = picked || customers[0] || "";
    }
    const record = recordFor(db, key, jobs);
    const previous = answerFor(db, job);
    const same = previous && ["opened", "scope", "pallets", "price", "customerName"].every(field => previous[field] === answer[field]);
    if (same && Boolean(record) === answer.opened && jobs.every(own)) return { replayed: true, answer: previous };
    if (record?.billed) fail("ค่าเปิดตรวจของ Master นี้วางบิลแล้ว ให้ฝ่ายบัญชีลบร่างใบแจ้งหนี้ก่อน จึงแก้ได้");

    if (answer.opened) {
        const values = {
            houseNumber: job.houseNumber, mawbNumber: text(job.mawbNumber || job.masterNumber), masterKey: key,
            customerName: answer.customerName, destination: text(job.destAirport || job.terminalDestination || job.destination),
            palletQty: answer.pallets, palletRate: answer.price, scope: answer.scope, amount: answer.amount,
            note: `${answer.scope === "all" ? "เปิดทั้งหมด" : "เปิดบางส่วน"} · ${jobs.length} House`
        };
        if (record) {
            Object.assign(record, values, { updatedBy: actor.id, updatedAt: at });
            answer.recordId = record.id;
        } else {
            const id = `SVC-${Date.parse(at)}-${Math.floor(Math.random() * 900 + 100)}`;
            (db.serviceRecords ||= []).push({
                id, type: "inspect", source: SOURCE, date: day, ...values,
                openQty: 0, strapQty: 0, wrapQty: 0, cableQty: 0, createdBy: actor.name || actor.id, createdAt: at, billed: false
            });
            answer.recordId = id;
        }
    } else if (record) db.serviceRecords.splice(db.serviceRecords.indexOf(record), 1);
    for (const item of jobs) { item.terminalInspection = { ...answer }; item.updatedAt = at; }
    return { replayed: false, answer };
}

module.exports = { ROLES, SOURCE, answerFor, inherit, assertAnswered, save };
