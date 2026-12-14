// WH3 count correction (shared by the mobile and desktop pages).
// WH3 receives against what the driver counted. When WH3 counts something else
// it sends the corrected count with the invoice; CS or Admin checks the invoice
// and approves, or asks the customer for a new invoice.
(function (root) {
    const UNITS = [["PLT", "พาเลท"], ["CTN", "กล่อง"], ["BUNDLE", "มัด"]];
    const NAMES = Object.fromEntries(UNITS);
    const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const label = counts => Object.entries(counts || {}).filter(([, n]) => Number(n)).map(([unit, n]) => `${n} ${NAMES[unit] || unit}`).join(" + ") || "-";
    const when = at => { try { return new Date(at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }); } catch (e) { return at || ""; } };
    const STATUS = { Pending: "รอ CS ตรวจอินวอย", InvoiceRequested: "รออินวอยใหม่จากลูกค้า", Approved: "อนุมัติแล้ว" };

    // Image -> JPEG at most 1800 px; PDF as is. Returns [{base64, mimeType}].
    async function readFiles(input) {
        const out = [];
        for (const file of Array.from(input?.files || []).slice(0, 5)) {
            if (file.type === "application/pdf") {
                const data = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(file); });
                out.push({ base64: String(data).split(",").pop(), mimeType: "application/pdf" });
                continue;
            }
            if (!/^image\//.test(file.type)) throw new Error("แนบได้เฉพาะรูปหรือ PDF");
            const url = URL.createObjectURL(file);
            try {
                const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
                const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
                let canvas;
                // Same time / staff / GPS strip as other phone photos (time only on the desktop app).
                if (typeof window.stampedPhotoCanvas === "function") {
                    const gps = typeof window.photoStampGps === "function" ? await window.photoStampGps() : undefined;
                    canvas = window.stampedPhotoCanvas(img, scale, new Date(), gps);
                } else {
                    canvas = document.createElement("canvas");
                    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
                    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                }
                out.push({ base64: canvas.toDataURL("image/jpeg", 0.82).split(",").pop(), mimeType: "image/jpeg" });
            } finally { URL.revokeObjectURL(url); }
        }
        return out;
    }

    const invoiceLinks = item => (item.invoices || []).map((file, i) => `<a href="${esc(file.url)}" target="_blank" rel="noreferrer">อินวอย ${i + 1}${file.replacement ? " (ใหม่)" : ""}</a>`).join(" · ");
    const fileInput = name => `<label class="rc-file">แนบอินวอย (รูปหรือ PDF)<input type="file" data-rc-file="${name}" ${name === "request" ? "data-required" : ""} accept="image/*,application/pdf" multiple></label>`;

    // WH3 receiving: what WH3 must receive, and the correction form.
    function wh(job) {
        if (!job) return "";
        const item = job.receiptCorrection;
        const plan = root.InboundReceipts?.planned?.(job) || { counts: {}, known: false };
        const source = job.packageCountsSource === "DriverPickup" ? "ยอดที่คนขับนับตอนรับ" : job.packageCountsSource === "WH3Correction" ? "ยอดที่อนุมัติแก้แล้ว" : "ยอดตามแผน";
        const head = `<p class="rc-source">ต้องรับเข้า: <b>${esc(label(plan.counts))}</b> <small>(${source})</small></p>`;
        if (item && item.status === "Pending") {
            return `<section class="receipt-card rc-card" data-rc-house="${esc(job.houseNumber)}">${head}<strong>แจ้งแก้ยอดแล้ว · ${STATUS.Pending}</strong><p>WH3 นับได้ <b>${esc(label(item.counts))}</b> · เหตุผล: ${esc(item.reason)}</p><p>${invoiceLinks(item)}</p><small>ส่งเมื่อ ${esc(when(item.requestedAt))} · ถ้านับใหม่แล้วยอดเปลี่ยน ส่งคำขอใหม่ได้ด้านล่าง</small>${form(job, item)}</section>`;
        }
        if (item && item.status === "InvoiceRequested") {
            return `<section class="receipt-card rc-card rc-warn" data-rc-house="${esc(job.houseNumber)}">${head}<strong>${STATUS.InvoiceRequested}</strong><p>CS แจ้ง: ${esc(item.invoiceRequestNote || "")}</p><p>WH3 นับได้ <b>${esc(label(item.counts))}</b> · ${invoiceLinks(item)}</p>${fileInput("invoice")}<button type="button" data-rc-add-invoice>ส่งอินวอยใหม่ให้ CS ตรวจ</button></section>`;
        }
        const done = item && item.status === "Approved" ? `<p class="rc-ok">แก้ยอดเป็น ${esc(label(item.counts))} แล้ว (อนุมัติ ${esc(when(item.decidedAt))})</p>` : "";
        return `<section class="receipt-card rc-card" data-rc-house="${esc(job.houseNumber)}">${head}${done}<details><summary>นับได้ไม่ตรงกับยอดนี้? แจ้งแก้ยอด + แนบอินวอย</summary>${form(job)}</details></section>`;
    }

    function form(job, item) {
        const plan = root.InboundReceipts?.planned?.(job)?.counts || {};
        const units = [...UNITS.map(([u]) => u), ...Object.keys(plan).filter(u => !NAMES[u])];
        const prefill = item?.counts || {};
        return `<div class="rc-form"><div class="rc-units">${units.map(u => `<label>${esc(NAMES[u] || u)}<input type="number" min="0" step="1" inputmode="numeric" data-rc-unit="${esc(u)}" value="${prefill[u] ?? ""}" placeholder="0"></label>`).join("")}</div>
<label>เหตุผลที่ยอดไม่ตรง<textarea data-rc-reason data-required minlength="3" rows="2" placeholder="เช่น นับได้ 2 พาเลท + 3 กล่อง ไม่ตรงกับที่คนขับนับ">${esc(item?.reason || "")}</textarea></label>
${fileInput("request")}<button type="button" data-rc-submit>ส่งคำขอแก้ยอดให้ CS ตรวจ</button></div>`;
    }

    // deps: { api(path, body), refresh(), toast(text), runAction(button, task) }
    function bindWh(container, deps) {
        const card = container?.querySelector(".rc-card");
        if (!card) return;
        const house = card.dataset.rcHouse;
        card.querySelector("[data-rc-submit]")?.addEventListener("click", event => deps.runAction(event.currentTarget, async () => {
            const counts = {};
            card.querySelectorAll("[data-rc-unit]").forEach(input => { if (input.value.trim() !== "") counts[input.dataset.rcUnit] = input.value.trim(); });
            const invoiceFiles = await readFiles(card.querySelector('[data-rc-file="request"]'));
            if (!invoiceFiles.length) throw new Error("กรุณาแนบอินวอยอย่างน้อย 1 ไฟล์");
            const result = await deps.api("/api/inbound/count-correction", { houseNumber: house, counts, reason: card.querySelector("[data-rc-reason]").value.trim(), invoiceFiles });
            if (result?.queued) return deps.toast("เก็บคำขอไว้รอ Sync");
            await deps.refresh();
            deps.toast("ส่งคำขอแก้ยอดให้ CS ตรวจแล้ว");
        }));
        card.querySelector("[data-rc-add-invoice]")?.addEventListener("click", event => deps.runAction(event.currentTarget, async () => {
            const invoiceFiles = await readFiles(card.querySelector('[data-rc-file="invoice"]'));
            if (!invoiceFiles.length) throw new Error("กรุณาแนบอินวอยใหม่");
            await deps.api("/api/inbound/count-correction/invoice", { houseNumber: house, invoiceFiles });
            await deps.refresh();
            deps.toast("ส่งอินวอยใหม่ให้ CS ตรวจแล้ว");
        }));
    }

    // CS / Admin: open requests.
    function review(items) {
        if (!items.length) return `<section class="rc-review"><h3>คำขอแก้ยอดรับ (WH3)</h3><p class="rc-empty">ไม่มีคำขอรอตรวจ</p></section>`;
        return `<section class="rc-review"><h3>คำขอแก้ยอดรับ (WH3) <span>${items.length} รายการ</span></h3>${items.map(item => `<article class="rc-item" data-rc-house="${esc(item.houseNumber)}">
<div class="rc-item-head"><b>House ${esc(item.houseNumber)}</b> <span>${esc(item.customerName)}</span> <em class="rc-status ${item.status === "InvoiceRequested" ? "warn" : ""}">${STATUS[item.status] || esc(item.status)}</em></div>
<p>ยอดคนขับ/แผน <b>${esc(label(item.plannedBefore))}</b> → WH3 นับได้ <b>${esc(label(item.counts))}</b></p>
<p>เหตุผล: ${esc(item.reason)} · แจ้งโดย ${esc(item.requestedByName)} ${esc(when(item.requestedAt))}</p>
<p>${invoiceLinks(item)}${item.invoiceNo ? ` · Invoice ในระบบ: ${esc(item.invoiceNo)}` : ""}</p>
${item.status === "Pending" ? `<div class="rc-actions"><button type="button" data-rc-approve>อินวอยตรง · อนุมัติยอด WH3</button>
<label>อินวอยไม่ตรง: ระบุสิ่งที่ไม่ตรง<input type="text" data-rc-note placeholder="เช่น อินวอยระบุ 3 พาเลท แต่ WH3 นับได้ 2"></label><button type="button" class="secondary" data-rc-new-invoice>ขออินวอยใหม่จากลูกค้า</button></div>`
        : `<p>แจ้งลูกค้าแล้ว: ${esc(item.invoiceRequestNote || "")}</p><div class="rc-actions">${fileInput("invoice")}<button type="button" data-rc-add-invoice>แนบอินวอยใหม่ แล้วตรวจอีกครั้ง</button></div>`}
</article>`).join("")}</section>`;
    }

    // deps: { api(path, body, method), toast(text), runAction(button, task), mount: element }
    async function loadReview(deps) {
        const mount = deps.mount;
        if (!mount) return;
        try {
            const data = await deps.api("/api/inbound/count-corrections", null, "GET");
            mount.innerHTML = review(data.items || []);
        } catch (error) {
            mount.innerHTML = `<section class="rc-review"><h3>คำขอแก้ยอดรับ (WH3)</h3><p class="rc-empty">${esc(error.message || "โหลดไม่สำเร็จ")}</p></section>`;
            return;
        }
        mount.querySelectorAll(".rc-item").forEach(card => {
            const house = card.dataset.rcHouse;
            const done = async text => { deps.toast(text); await loadReview(deps); };
            card.querySelector("[data-rc-approve]")?.addEventListener("click", event => deps.runAction(event.currentTarget, async () => {
                await deps.api("/api/inbound/count-correction/review", { houseNumber: house, decision: "approve" });
                await done(`อนุมัติยอด WH3 ของ ${house} แล้ว`);
            }));
            card.querySelector("[data-rc-new-invoice]")?.addEventListener("click", event => deps.runAction(event.currentTarget, async () => {
                const note = card.querySelector("[data-rc-note]").value.trim();
                if (note.length < 3) throw new Error("ระบุว่าอินวอยไม่ตรงตรงไหน");
                await deps.api("/api/inbound/count-correction/review", { houseNumber: house, decision: "new-invoice", note });
                await done(`บันทึกขออินวอยใหม่ของ ${house} แล้ว`);
            }));
            card.querySelector("[data-rc-add-invoice]")?.addEventListener("click", event => deps.runAction(event.currentTarget, async () => {
                const invoiceFiles = await readFiles(card.querySelector('[data-rc-file="invoice"]'));
                if (!invoiceFiles.length) throw new Error("กรุณาแนบอินวอยใหม่");
                await deps.api("/api/inbound/count-correction/invoice", { houseNumber: house, invoiceFiles });
                await done(`แนบอินวอยใหม่ของ ${house} แล้ว`);
            }));
        });
    }

    root.ReceiptCorrection = { wh, bindWh, review, loadReview, label };
})(window);
