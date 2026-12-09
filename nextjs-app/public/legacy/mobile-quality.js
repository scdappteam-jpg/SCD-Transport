/* Mobile: tag/QA scan, inbound condition inspection and per-piece scan.
 * Uses the shared mobile helpers from mobile.js (api, runAction, toast,
 * currentUser, fileToCompressedBase64, normalizeHouseBarcode, openLiveScan).
 * The server stays the authority: role checks, barcode reading from the
 * photo and revision checks all happen in the API. */
(function () {
    const byId = id => document.getElementById(id);
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const TAGGERS = [ "WH_Staff", "WH3_TeamLeader", "Tagging_Staff" ];
    // WH staff rotate duties: they tag and also QA, but never a House they tagged themselves.
    const INSPECTORS = [ "QA_Inspector", "Check_House", "WH_Staff", "WH3_TeamLeader" ];
    const role = () => (typeof currentUser === "function" ? currentUser()?.role : "") || "";
    const houseOf = value => (typeof normalizeHouseBarcode === "function" ? normalizeHouseBarcode(value) : String(value || "").trim());
    const time = value => value ? new Date(value).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }) : "-";
    const scanWithCamera = onCode => {
        if (typeof openLiveScan !== "function") return toast("อุปกรณ์นี้เปิดกล้องสแกนไม่ได้ ให้พิมพ์หรือยิงบาร์โค้ดแทน");
        openLiveScan(code => { if (code) onCode(String(code).trim()); });
    };

    // Photos for barcode reading: keep more detail than ordinary evidence.
    async function barcodePhotos(input) {
        const out = [];
        for (const file of Array.from(input.files || [])) out.push(await fileToCompressedBase64({ files: [ file ] }, 1800, .88));
        return out;
    }

    // ---------- Tag / QA tab ----------
    let qualityJob = null;
    // What this person should do next on the House on screen; step 2 shows only when there is
    // something for them to do there. The server still decides (roles, tagger != QA, revision).
    // tag / qa: which of the two buttons to show for this House.
    function nextStep(j, r, me) {
        const tag = j.tagInspection, qaCurrent = Boolean(j.qaApproved && j.qaApproval);
        if (TAGGERS.includes(r) && INSPECTORS.includes(r)) {
            if (!tag) return { text: "ขั้นต่อไป: เลือกชนิดแท็ก ถ่ายรูปบาร์โค้ด แล้วกด ลงทะเบียนแท็ก", act: true, tag: true };
            if (qaCurrent) return { text: "QA ผ่านแล้ว · ถ้าลงทะเบียนแท็กใหม่ QA ต้องตรวจซ้ำ", act: true, done: true, tag: true };
            if (tag.taggedBy === me) return { text: "คุณติดแท็ก House นี้ ต้องให้เพื่อนคนอื่นสแกนตรวจ QA · ลงทะเบียนใหม่ได้ถ้าแท็กผิด", act: true, tag: true };
            return { text: "ขั้นต่อไป: ถ่ายรูปบาร์โค้ดแท็กใหม่ (ห้ามใช้รูปเดิม) แล้วกด QA สแกนตรวจ", act: true, qa: true };
        }
        if (INSPECTORS.includes(r)) {
            if (j.pairScanRequired && (j.qaApproval || j.lastPairScan)) return { text: "Master หรือ Flight เปลี่ยนหลังผ่าน QA ให้สแกนคู่บาร์โค้ดในขั้นที่ 3", act: false };
            if (qaCurrent) return { text: "QA ผ่านแล้ว ไม่ต้องทำอะไรเพิ่ม", act: false, done: true };
            if (!tag) return { text: "รอผู้ติดแท็กลงทะเบียนแท็กก่อน", act: false };
            if (tag.taggedBy === me) return { text: "คุณเป็นคนติดแท็ก House นี้ ต้องให้ QA คนอื่นสแกนตรวจ", act: false };
            return { text: "ขั้นต่อไป: ถ่ายรูปบาร์โค้ดแท็กใหม่ (ห้ามใช้รูปเดิม) แล้วกด QA สแกนตรวจ", act: true, qa: true };
        }
        if (TAGGERS.includes(r)) {
            if (!tag) return { text: "ขั้นต่อไป: เลือกชนิดแท็ก ถ่ายรูปบาร์โค้ด แล้วกด ลงทะเบียนแท็ก", act: true, tag: true };
            if (qaCurrent) return { text: "QA ผ่านแล้ว · ถ้าลงทะเบียนแท็กใหม่ QA ต้องตรวจซ้ำ", act: true, done: true, tag: true };
            return { text: "แท็กแล้ว รอ QA (คนละคน) สแกนตรวจ · ลงทะเบียนใหม่ได้ถ้าแท็กผิด", act: true, tag: true };
        }
        return { text: qaCurrent ? "QA ผ่านแล้ว" : tag ? "รอ QA สแกนตรวจ" : "รอติดแท็ก", act: false };
    }
    function renderQuality() {
        const box = byId("mqJob");
        if (!box) return;
        const r = role(), canTag = TAGGERS.includes(r), canQa = INSPECTORS.includes(r);
        byId("mqTagBtn").hidden = !canTag;
        byId("mqQaBtn").hidden = !canQa;
        byId("mqTagFields").hidden = !canTag;
        const who = ((typeof currentUser === "function" ? currentUser()?.id : "") || "") + "/" + r;
        if (who !== waitLoadedFor) {
            // Another person signed in on this phone: drop the previous person's House and list.
            if (waitLoadedFor) { qualityJob = null; byId("mqWaitList").innerHTML = ""; byId("mqMsg").textContent = ""; }
            if (!waitBusy) loadWaiting().catch(() => {});
        } else if (Date.now() - waitLoadedAt > 60000 && !waitBusy) loadWaiting().catch(() => {});
        const next = byId("mqNext");
        if (!qualityJob) { box.innerHTML = ""; next.hidden = true; byId("mqTagSection").hidden = true; return; }
        const step = nextStep(qualityJob, r, (typeof currentUser === "function" ? currentUser()?.id : "") || "");
        next.textContent = step.text;
        next.className = "mq-next" + (step.done ? " mq-next-done" : step.act ? " mq-next-act" : "");
        next.hidden = false;
        byId("mqTagSection").hidden = !step.act;
        byId("mqTagBtn").hidden = !step.tag;
        byId("mqQaBtn").hidden = !step.qa;
        byId("mqTagFields").hidden = !step.tag;
        const j = qualityJob, tag = j.tagInspection, qa = j.qaApproval;
        const qaCurrent = Boolean(j.qaApproved && qa);
        box.innerHTML = `<div class="m-quality-card"><b>${esc(j.houseNumber)}</b>${j.onhandNumber ? ` <small>· Onhand ${esc(j.onhandNumber)}</small>` : ""}
            <small>${esc(j.customerName || "")}${j.master ? " · Master " + esc(j.master) : " · ยังไม่มี Master"} · ${esc(typeof jobStatusTh === "function" ? jobStatusTh(j.status) : j.status || "")}</small>
            <span class="m-quality-row"><span>แท็ก</span><b>${tag ? `ลงทะเบียนแล้ว · rev ${esc(tag.revision)} · ${esc(j.taggedByName || tag.taggedBy || "")} · ${esc(time(tag.taggedAt))}` : "ยังไม่ติดแท็ก"}</b></span>
            <span class="m-quality-row"><span>QA</span><b>${qaCurrent ? `ผ่าน · ${esc(j.approvedByName || qa.approvedBy || "")} · ${esc(time(qa.approvedAt))}` : tag ? "รอ QA สแกนตรวจ" : "รอติดแท็กก่อน"}</b></span></div>`;
        renderPair();
        if (tag?.mode) byId("mqMode").value = tag.mode;
        if (tag?.stickerColor && !byId("mqColor").value) byId("mqColor").value = tag.stickerColor;
    }
    // ---------- Waiting list: Houses where it is this person's turn ----------
    const PAIR_SCANNERS = [ "QA_Inspector", "Check_House", "Admin" ];
    let waitLoadedAt = 0, waitBusy = false, waitLoadedFor = "";
    const waitRole = () => TAGGERS.includes(role()) || INSPECTORS.includes(role()) || PAIR_SCANNERS.includes(role());
    async function loadWaiting() {
        const section = byId("mqWaitSection");
        if (!section) return;
        waitLoadedFor = ((typeof currentUser === "function" ? currentUser()?.id : "") || "") + "/" + role();
        if (!waitRole()) { section.hidden = true; byId("mqWaitList").innerHTML = ""; return; }
        waitBusy = true;
        try {
            const r = role(), me = (typeof currentUser === "function" ? currentUser()?.id : "") || "";
            const kinds = [ ...(TAGGERS.includes(r) ? [ "tag" ] : []), ...(INSPECTORS.includes(r) ? [ "qa" ] : []), ...(PAIR_SCANNERS.includes(r) ? [ "pair" ] : []) ];
            const rows = [];
            for (const kind of kinds) {
                const data = await api("/api/warehouse/quality?waiting=" + kind, null, "GET");
                for (const j of data.jobs || []) {
                    if (kind === "qa" && j.tagInspection?.taggedBy === me) continue; // their own tag: someone else must QA
                    if (!rows.some(x => x.j.houseNumber === j.houseNumber)) rows.push({ j, kind });
                }
            }
            waitLoadedAt = Date.now();
            section.hidden = false;
            byId("mqWaitList").innerHTML = rows.length
                ? rows.map(({ j, kind }) => `<button type="button" class="mq-wait-item" role="listitem" data-house="${esc(j.houseNumber)}"><b>${esc(j.houseNumber)}</b><span>${esc(j.customerName || "")}</span><em>${{ pair: "สแกนคู่ House + Master", tag: "รอติดแท็ก", qa: "รอ QA สแกนตรวจ" }[kind]}</em></button>`).join("")
                : `<p class="step-note">${kinds.includes("tag") ? "ไม่มี House รอติดแท็กหรือรอ QA ตอนนี้" : "ไม่มีงานรอ QA ตอนนี้"}</p>`;
        } finally { waitBusy = false; }
    }
    // ---------- Pair scan (Master/Flight changed after QA) ----------
    function renderPair() {
        const section = byId("mqPairSection");
        if (!section) return;
        const j = qualityJob;
        section.hidden = !j || !PAIR_SCANNERS.includes(role()) || !(j.pairScanRequired || j.lastPairScan);
        if (section.hidden) return;
        const last = j.lastPairScan;
        byId("mqPairInfo").innerHTML = j.pairScanRequired
            ? `<b>ต้องสแกนคู่ก่อนปล่อยสินค้า</b><br>Master ล่าสุด ${esc(j.master || "-")} · Flight ${esc(j.flightNo || "-")}${last && !last.ok ? `<br>ครั้งล่าสุดไม่ตรง: บน ${esc(last.houseCode)} · ล่าง ${esc(last.masterCode)}` : ""}`
            : `สแกนคู่ตรงแล้ว ${esc(time(last?.at))}`;
        byId("mqPairBtn").disabled = !j.pairScanRequired;
    }
    async function submitPair() {
        if (!qualityJob) throw new Error("ค้นหา House ก่อน");
        const houseCode = byId("mqPairHouse").value.trim(), masterCode = byId("mqPairMaster").value.trim();
        if (!houseCode || !masterCode) throw new Error("สแกนให้ครบทั้งบาร์โค้ดบน (House) และล่าง (Master)");
        try {
            await api("/api/qa/pair-scan", { houseNumber: qualityJob.houseNumber, houseCode, masterCode });
        } finally {
            await findQuality(qualityJob.houseNumber).catch(() => {});
            loadWaiting().catch(() => {});
        }
        byId("mqPairHouse").value = byId("mqPairMaster").value = "";
        byId("mqPairMsg").textContent = "คู่บาร์โค้ดตรงกับแผนล่าสุด ปล่อยสินค้าได้";
        toast(byId("mqPairMsg").textContent);
    }

    async function findQuality(raw) {
        const house = houseOf(raw);
        if (!house) throw new Error("กรอกหรือสแกนเลข House ก่อน");
        const data = await api("/api/warehouse/quality?query=" + encodeURIComponent(house), null, "GET");
        const match = (data.jobs || []).find(j => [ j.houseNumber, j.hawbNumber, j.onhandNumber ].includes(house));
        if (!match) throw new Error(`ไม่พบ House ${house} ที่ยังเปิดงานอยู่`);
        qualityJob = match;
        byId("mqHouse").value = match.houseNumber;
        renderQuality();
    }
    async function submitQuality(kind) {
        if (!qualityJob) throw new Error("ค้นหา House ก่อน");
        const scanImages = await barcodePhotos(byId("mqImages"));
        if (!scanImages.length) throw new Error("ถ่ายรูปบาร์โค้ดแท็กก่อน");
        if (scanImages.length > 2) throw new Error("แนบรูปได้ไม่เกิน 2 รูป (Pair)");
        await api("/api/warehouse/quality/" + kind, {
            houseNumber: qualityJob.houseNumber,
            tagMode: byId("mqMode").value,
            stickerColor: byId("mqColor").value.trim(),
            expectedRevision: qualityJob.tagInspection?.revision || 0,
            scanImages
        });
        byId("mqImages").value = "";
        loadWaiting().catch(() => {});
        byId("mqMsg").textContent = kind === "tag" ? "ลงทะเบียนแท็กแล้ว รอ QA คนละบัญชีสแกนตรวจ" : "QA ผ่าน ระบบอ่านบาร์โค้ดตรงกับ House แล้ว";
        toast(byId("mqMsg").textContent);
        await findQuality(qualityJob.houseNumber);
    }

    // ---------- Inbound: inspection and per-piece scan ----------
    const inboundHouse = () => houseOf(byId("scanHouse")?.value);
    let pieceState = null;
    function renderPieces() {
        const box = byId("mPieces");
        if (!box || !pieceState) return;
        const p = pieceState, units = Object.keys(p.planned || {});
        const select = byId("mPieceUnit");
        if (units.length && [...select.options].map(o => o.value).join() !== units.join()) {
            select.innerHTML = units.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join("");
        }
        box.innerHTML = `<p class="m-piece-total">${units.map(u => `<b>${esc(u)}</b> สแกนแล้ว ${p.scanned?.[u] || 0}/${p.planned[u]}`).join(" · ") || "ยังไม่มีแผนจำนวน"}${p.complete ? ' · <b class="m-ok">ครบตามแผน</b>' : ""}</p>`
            + (p.scans || []).slice(-6).reverse().map(x => `<small>${esc(x.code)} · ${esc(x.unit)} · ${esc(time(x.at))}</small>`).join("");
    }
    async function loadPieces() {
        const house = inboundHouse();
        if (!house) throw new Error("สแกน House ในช่องด้านบนก่อน");
        pieceState = await api("/api/inbound/piece-scan?houseNumber=" + encodeURIComponent(house), null, "GET");
        renderPieces();
        await loadInspection(house);
    }
    async function scanPiece(code) {
        const house = inboundHouse();
        if (!house) throw new Error("สแกน House ในช่องด้านบนก่อน");
        if (!code) return;
        pieceState = await api("/api/inbound/piece-scan", { houseNumber: house, unit: byId("mPieceUnit").value, code });
        renderPieces();
        byId("mPieceMsg").textContent = "สแกนแล้ว " + code;
        byId("mPieceCode").value = "";
    }
    function usePieceCounts() {
        if (!pieceState) throw new Error("โหลดยอดสแกนก่อน");
        const inputs = [...document.querySelectorAll("#inboundReceiptPanel [data-receipt-unit]")];
        if (!inputs.length) throw new Error("ยังไม่มีช่องยืนยันยอดรับ ให้เปิดรับเข้าก่อน");
        for (const input of inputs) input.value = pieceState.scanned?.[input.dataset.receiptUnit] || 0;
        byId("mPieceMsg").textContent = "ใส่ยอดสแกนในช่องยอดรับแล้ว ตรวจแล้วกด ยืนยันยอดรับจริง";
        inputs[0].closest(".receipt-form")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    let inspectRevision = 0;
    // keepTicks: only refresh the revision, so a save never wipes what the user just ticked.
    async function loadInspection(house, { keepTicks = false } = {}) {
        const s = await api("/api/warehouse/inbound-control?houseNumber=" + encodeURIComponent(house), null, "GET");
        inspectRevision = s.job?.inboundControlRevision || 0;
        const checks = s.job?.inboundInspection?.checks || {};
        if (!keepTicks) document.querySelectorAll(".m-inspect-check").forEach(box => { box.checked = Boolean(checks[box.value]); });
        byId("mInspectMsg").textContent = s.job?.inboundInspection ? "บันทึกตรวจสภาพแล้ว " + time(s.job.inboundInspection.at) : "";
    }
    async function saveInspection() {
        const house = inboundHouse();
        if (!house) throw new Error("สแกน House ในช่องด้านบนก่อน");
        await loadInspection(house, { keepTicks: true });
        const checks = Object.fromEntries([...document.querySelectorAll(".m-inspect-check")].map(box => [ box.value, box.checked ]));
        if (!Object.values(checks).every(Boolean)) throw new Error("ติ๊กตรวจให้ครบทุกข้อก่อนบันทึก");
        await api("/api/warehouse/inbound-control", {
            action: "inspection", houseNumber: house, expectedRevision: inspectRevision, requestId: crypto.randomUUID(), checks,
            wdChecklist: [...document.querySelectorAll(".inbound-wd-check:checked")].map(box => box.value)
        });
        byId("mInspectMsg").textContent = "บันทึกตรวจสภาพครบแล้ว";
        toast("บันทึกตรวจสภาพแล้ว");
    }

    function bind() {
        if (!byId("tab-quality")) return;
        // Actions here refresh their own panel; runAction also refreshes the app.
        const act = (id, task) => byId(id).addEventListener("click", event => runAction(event.currentTarget, task));
        act("mqFindBtn", () => findQuality(byId("mqHouse").value));
        byId("mqHouse").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); byId("mqFindBtn").click(); } });
        byId("mqCameraBtn").addEventListener("click", () => scanWithCamera(code => { byId("mqHouse").value = code; byId("mqFindBtn").click(); }));
        act("mqTagBtn", () => submitQuality("tag"));
        act("mqQaBtn", () => submitQuality("scan"));
        act("mqPairBtn", submitPair);
        act("mqWaitRefresh", loadWaiting);
        byId("mqWaitList").addEventListener("click", e => {
            const item = e.target.closest(".mq-wait-item");
            if (!item) return;
            runAction(item, () => findQuality(item.dataset.house).then(() => byId("mqJob").scrollIntoView({ behavior: "smooth", block: "start" })));
        });
        byId("mqPairHouseCam").addEventListener("click", () => scanWithCamera(code => { byId("mqPairHouse").value = code; }));
        byId("mqPairMasterCam").addEventListener("click", () => scanWithCamera(code => { byId("mqPairMaster").value = code; }));
        act("mInspectBtn", saveInspection);
        act("mPieceLoadBtn", loadPieces);
        byId("mPieceUseBtn").addEventListener("click", () => { try { usePieceCounts(); } catch (e) { toast(e.message); } });
        byId("mPieceCode").addEventListener("keydown", e => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            scanPiece(e.currentTarget.value.trim()).catch(err => { byId("mPieceMsg").textContent = err.message; e.currentTarget.select(); });
        });
        byId("mPieceCameraBtn").addEventListener("click", () => scanWithCamera(code => scanPiece(code).catch(err => { byId("mPieceMsg").textContent = err.message; })));
        document.querySelector('[data-operation-target="inbound-scan"]')?.addEventListener("click", () => { if (inboundHouse()) loadPieces().catch(err => { byId("mPieceMsg").textContent = err.message; }); });
        byId("scanHouse")?.addEventListener("change", () => { pieceState = null; byId("mPieces").innerHTML = '<p class="step-note">กดโหลดยอดสแกนของ House นี้</p>'; });
        renderQuality();
    }
    window.MobileQuality = { findQuality, loadPieces, renderQuality };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})();
