/* Mobile: tag/QC scan, inbound condition inspection and per-piece scan.
 * Uses the shared mobile helpers from mobile.js (api, runAction, toast,
 * currentUser, fileToCompressedBase64, normalizeHouseBarcode, openLiveScan).
 * The server stays the authority: role checks, barcode reading from the
 * photo and revision checks all happen in the API. */
(function () {
    const byId = id => document.getElementById(id);
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const TAGGERS = [ "WH_Staff", "WH3_TeamLeader", "Tagging_Staff" ];
    // WH staff rotate duties: they tag and also QC, but never a House they tagged themselves.
    // QC closes the inbound receipt after passing it (the receiver does not come back); the server checks the role too.
    const CLOSERS = [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector" ];
    const MOVERS = [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ];
    const openInbound = j => Boolean(j && j.inboundOpenedAt && !j.inboundClosedAt);
    // A House not measured yet (วัดได) is measured here before QC: { house, received }.
    let measure = null, measureForm = null, measureFor = "";
    let closeHouse = ""; // set on the done screen after a QC pass, for the "ปิดงานรับเข้า" button
    const INSPECTORS = [ "QA_Inspector", "Check_House", "WH_Staff", "WH3_TeamLeader" ];
    const role = () => (typeof currentUser === "function" ? currentUser()?.role : "") || "";
    const houseOf = value => (typeof normalizeHouseBarcode === "function" ? normalizeHouseBarcode(value) : String(value || "").trim());
    const time = value => value ? new Date(value).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }) : "-";
    const scanWithCamera = onCode => {
        if (typeof openLiveScan !== "function") return toast("อุปกรณ์นี้เปิดกล้องสแกนไม่ได้ ให้พิมพ์หรือยิงบาร์โค้ดแทน");
        openLiveScan(code => { if (code) onCode(String(code).trim()); });
    };

    // Photos for barcode reading: keep more detail than ordinary evidence.
    async function barcodePhotos(files) {
        const out = [];
        for (const file of files) out.push(await fileToCompressedBase64({ files: [ file ] }, 1800, .88));
        return out;
    }

    // The House number is read from each tag photo. reads: photo -> { state: reading | ok | none, code }.
    const reads = new WeakMap();
    let typedCode = "";
    const plain = value => String(value || "").split("+")[0].replace(/[^0-9A-Za-z-]/g, "").toUpperCase();
    function tagMatches(code, j = qualityJob) {
        const value = plain(code);
        return Boolean(value && j) && [ j.houseNumber, j.hawbNumber, j.onhandNumber ].map(plain).some(h => h && (value === h || (value.startsWith(h) && /^\d{3,4}$/.test(value.slice(h.length)))));
    }
    // What proves the tag is this House: read from a photo, or scanned/typed when no photo could be read.
    const provenCode = () => photos.map(p => reads.get(p)).find(r => r?.state === "ok")?.code || typedCode;
    async function readPhoto(file) {
        const j = qualityJob;
        reads.set(file, { state: "reading" });
        renderQuality();
        let codes = [];
        try { codes = await window.readTagPhoto(file); } catch (e) { /* not read: the person scans or types it */ }
        if (qualityJob?.houseNumber !== j?.houseNumber || !photos.includes(file)) return;
        const mine = codes.find(code => tagMatches(code, j));
        const other = mine ? null : codes.map(code => { try { return findAnyJob(normalizeHouseBarcode(code)); } catch (e) { return null; } }).find(Boolean);
        reads.set(file, mine ? { state: "ok", code: mine } : { state: "none" });
        if (other && other.houseNumber !== j.houseNumber) photos = photos.filter(p => p !== file);
        renderQuality();
        byId("mqMsg").textContent = other && other.houseNumber !== j.houseNumber ? `✕ รูปนี้เป็นแท็กของ House ${other.houseNumber} ไม่ใช่ House ${j.houseNumber} · ถ่ายแท็กให้ถูก House` : "";
    }
    function renderTagRead(need) {
        const box = byId("mqTagRead"), code = provenCode();
        const reading = photos.some(p => reads.get(p)?.state === "reading");
        const failed = !code && !reading && photos.length >= need;
        box.hidden = !photos.length && !code;
        box.className = "mq-photo-count" + (code ? " ok" : "");
        box.textContent = code ? `อ่านเลขได้: House ${qualityJob.houseNumber} ✓ ตรงกัน` : reading ? "กำลังอ่านเลขจากรูป..." : failed ? "อ่านเลขจากรูปไม่ได้ · ถ่ายใหม่ให้เห็นบาร์โค้ดชัด หรือสแกน/พิมพ์เลขแทน" : "";
        show("mqTagScan", failed);
        return Boolean(code) && !reading;
    }

    // ---------- Tag / QC tab: one step per screen ----------
    // Flows: tag = pick House → tag type → photo + confirm; qa = pick → photo + confirm;
    // pair = pick → pair scan; none = pick → why there is nothing to do. Then a done screen.
    // The server still decides everything (roles, tagger != QC, revision, barcode reading).
    let qualityJob = null, flow = "", step = "pick", photos = [], doneText = "";
    // Set when the receive or outbound wizard sent the person here: the House and the tab to go back to.
    let returnHouse = "", returnTab = "inbound";
    const PAIR_SCANNERS = [ "QA_Inspector", "Check_House", "WH_Staff", "WH3_TeamLeader", "Admin" ];
    const me = () => (typeof currentUser === "function" ? currentUser()?.id : "") || "";
    const FLOW_STEPS = { tag: [ "pick", "type", "photo" ], qa: [ "pick", "photo" ], pair: [ "pick", "pair" ], none: [ "pick", "info" ] };
    const TITLES = { pick: "เลือก House", type: "เลือกชนิดแท็ก", photo: "ถ่ายรูปแท็ก แล้วยืนยัน", pair: "สแกนคู่ House + Master", info: "ดูสถานะ House", done: "เสร็จแล้ว" };

    // What this person can do on the House: which flow, and the one-line reason shown on screen.
    function nextStep(j, r, mine) {
        const tag = j.tagInspection, qaCurrent = Boolean(j.qaApproved && j.qaApproval);
        const canTag = TAGGERS.includes(r), canQa = INSPECTORS.includes(r);
        if (j.pairScanRequired && (j.qaApproval || j.lastPairScan) && PAIR_SCANNERS.includes(r)) return { flow: "pair", text: "Master หรือ Flight เปลี่ยนหลังผ่าน QC ต้องสแกนคู่ House + Master ก่อนปล่อยสินค้า" };
        if (qaCurrent && openInbound(j) && CLOSERS.includes(r)) return { flow: "none", text: j.measurePending ? "QC ผ่านแล้ว · ยังไม่ได้วัดได วัดด้านล่างก่อน แล้วจึงปิดงานรับเข้า" : "QC ผ่านแล้ว · กดปิดงานรับเข้าด้านล่างเพื่อจบงาน", done: true, retag: canTag, close: true };
        if (qaCurrent) return { flow: "none", text: "QC ผ่านแล้ว ไม่ต้องทำอะไรเพิ่ม", done: true, retag: canTag };
        if (!tag) return canTag ? { flow: "tag", text: "House นี้ยังไม่ติดแท็ก" } : { flow: "none", text: "รอผู้ติดแท็กลงทะเบียนแท็กก่อน" };
        if (!j.location) return { flow: "none", text: "แท็กแล้ว รอเก็บเข้า Location ก่อน แล้ว QC ไปตรวจที่ Location", retag: canTag };
        // The size comes before QC; whoever opens the House here (the tagger too) can measure it.
        if (j.measurePending && !qaCurrent && canQa) return { flow: "none", text: "ยังไม่ได้วัดได · วัดด้านล่างก่อน แล้วจึงตรวจ QC", measure: true, retag: canTag };
        if (tag.taggedBy === mine) return { flow: "none", text: canQa ? "คุณติดแท็ก House นี้เอง ต้องให้เพื่อนคนอื่นสแกนตรวจ QC" : "แท็กแล้ว รอ QC (คนละคน) สแกนตรวจ", retag: canTag };
        if (canQa) return { flow: "qa", text: `ไปตรวจที่ Location ${j.location} แล้วถ่ายรูปแท็กยืนยัน` };
        return { flow: "none", text: "แท็กแล้ว รอ QC (คนละคน) สแกนตรวจ", retag: canTag };
    }
    const photosNeeded = () => (flow === "tag" ? byId("mqMode").value : qualityJob?.tagInspection?.mode) === "Pair" ? 2 : 1;

    function renderStepper() {
        const steps = step === "done" ? [ ...(FLOW_STEPS[flow] || [ "pick" ]), "done" ] : FLOW_STEPS[flow] || [ "pick", "photo" ];
        const at = Math.max(0, steps.indexOf(step));
        byId("mqStepNo").textContent = step === "done" ? "ครบทุกขั้นแล้ว" : !flow ? "ขั้นที่ 1 · แตะ House ที่จะทำ" : `ขั้นที่ ${at + 1} จาก ${steps.length}`;
        byId("mqStepTitle").textContent = TITLES[step] || "";
        byId("mqDots").innerHTML = !flow ? "" : steps.filter(x => x !== "done").map((x, i) => `<i class="${i < at || step === "done" ? "on" : i === at ? "now" : ""}"></i>`).join("");
        byId("mqBack").hidden = step === "pick" || step === "done";
    }
    function show(id, on) { const el = byId(id); if (el) el.hidden = !on; }
    function renderQuality() {
        const box = byId("mqJob");
        if (!box) return;
        const r = role();
        const who = me() + "/" + r;
        if (who !== waitLoadedFor) {
            // Another person signed in on this phone: start over from the House list.
            if (waitLoadedFor) resetToPick(false);
            if (!waitBusy) loadWaiting().catch(() => {});
        } else if (step === "pick" && Date.now() - waitLoadedAt > 60000 && !waitBusy) loadWaiting().catch(() => {});
        if (!qualityJob && step !== "pick" && step !== "done") step = "pick";
        renderStepper();
        show("mqStepPick", step === "pick");
        show("mqJobSection", qualityJob && step !== "pick" && step !== "done");
        show("mqTagSection", step === "type" || step === "photo");
        show("mqTagFields", step === "type");
        show("mqPhotoFields", step === "photo");
        show("mqPairSection", step === "pair");
        show("mqDoneSection", step === "done");
        byId("mqDoneText").textContent = doneText;
        const backLabel = `${returnTab === "outbound" ? "กลับไปงานขาออก" : "กลับไปงานรับเข้า"} House ${returnHouse}`;
        show("mqReturnBtn", Boolean(returnHouse) && step === "done");
        show("mqCloseDoneBtn", Boolean(closeHouse) && !measure && step === "done");
        renderMeasure();
        byId("mqCloseDoneBtn").textContent = `ปิดงานรับเข้า House ${closeHouse}`;
        show("mqReturnBtn2", Boolean(returnHouse) && step === "info");
        show("mqReturnBtn3", Boolean(returnHouse) && step === "pair");
        byId("mqReturnBtn").textContent = byId("mqReturnBtn2").textContent = byId("mqReturnBtn3").textContent = backLabel;
        byId("mqNextHouseBtn").className = returnHouse ? "soft" : "primary-command";
        byId("mqOtherBtn").className = returnHouse ? "soft" : "primary-command";
        if (!qualityJob) { box.innerHTML = ""; show("mqNext", false); return; }
        const j = qualityJob, tag = j.tagInspection, qa = j.qaApproval, qaCurrent = Boolean(j.qaApproved && qa);
        const ns = nextStep(j, r, me());
        byId("mqNext").textContent = ns.text;
        byId("mqNext").className = "mq-next" + (ns.done ? " mq-next-done" : step === "info" ? "" : " mq-next-act");
        show("mqNext", true);
        show("mqNoneActions", step === "info");
        show("mqRetagBtn", step === "info" && Boolean(ns.retag));
        show("mqCloseBtn", step === "info" && Boolean(ns.close) && !j.measurePending);
        byId("mqCloseBtn").textContent = `ปิดงานรับเข้า House ${j.houseNumber}`;
        // Moving goods is its own menu; QC-passed goods at a Location can be sent there in one tap.
        show("mqMoveBtn", step === "info" && qaCurrent && Boolean(j.location) && MOVERS.includes(r));
        byId("mqMoveBtn").textContent = `ย้าย Location (ตอนนี้อยู่ ${j.location || "-"})`;
        box.innerHTML = `<div class="m-quality-card"><b>${esc(j.houseNumber)}</b>${j.onhandNumber ? ` <small>· Onhand ${esc(j.onhandNumber)}</small>` : ""}
            <small>${esc(j.customerName || "")}${j.master ? " · Master " + esc(j.master) : " · ยังไม่มี Master"}</small>
            ${j.location ? `<span class="m-quality-row mq-location"><span>Location</span><b>${esc(j.location)}</b></span>` : ""}
            <span class="m-quality-row"><span>แท็ก</span><b>${tag ? `ลงทะเบียนแล้ว (${esc(tag.mode || "")}) · ${esc(j.taggedByName || tag.taggedBy || "")} · ${esc(time(tag.taggedAt))}` : "ยังไม่ติดแท็ก"}</b></span>
            <span class="m-quality-row"><span>QC</span><b>${qaCurrent ? `ผ่าน · ${esc(j.approvedByName || qa.approvedBy || "")} · ${esc(time(qa.approvedAt))}` : tag ? "รอ QC สแกนตรวจ" : "รอติดแท็กก่อน"}</b></span></div>`;
        document.querySelectorAll(".mq-choice-btn").forEach(b => { const on = b.dataset.mode === byId("mqMode").value; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
        if (step === "photo") {
            const need = photosNeeded();
            byId("mqPhotoHint").textContent = flow === "qa"
                ? `ถ่ายรูปแท็ก ${need} รูป ระบบอ่านเลข House จากรูปให้ (ถ่ายเอง ห้ามใช้รูปของคนติดแท็ก)`
                : `ถ่ายรูปแท็กที่ติดแล้ว ${need} รูป ระบบอ่านเลข House จากรูปให้`;
            byId("mqPhotoCount").textContent = `ถ่ายแล้ว ${photos.length} จาก ${need} รูป` + (photos.length >= need ? " ✓" : "");
            byId("mqPhotoCount").classList.toggle("ok", photos.length >= need);
            renderPhotoPreview();
            show("mqPhotoClear", photos.length > 0);
            document.querySelector(".mq-photo-btn").hidden = photos.length >= need;
            show("mqTagBtn", flow === "tag");
            show("mqQaBtn", flow === "qa");
            const tagOk = renderTagRead(need);
            byId("mqTagBtn").disabled = byId("mqQaBtn").disabled = photos.length < need || !tagOk;
        }
        renderPair();
    }
    // Thumbnails of the photos taken, so the person can see the barcode is sharp before confirming.
    let previewUrls = [];
    function renderPhotoPreview() {
        const box = byId("mqPhotoPreview");
        if (!box) return;
        previewUrls.forEach(url => URL.revokeObjectURL(url));
        previewUrls = photos.map(file => URL.createObjectURL(file));
        box.innerHTML = previewUrls.map((url, i) => `<img src="${url}" alt="รูปแท็กที่ถ่าย ${i + 1}">`).join("");
        box.hidden = !previewUrls.length;
    }
    function go(next) { step = next; typedCode = ""; byId("mqMsg").textContent = ""; renderQuality(); byId("mqStepper").scrollIntoView({ behavior: "smooth", block: "start" }); }
    function resetToPick(reload = true) {
        qualityJob = null; flow = ""; step = "pick"; photos = []; doneText = ""; closeHouse = ""; measure = null;
        byId("mqHouse").value = ""; byId("mqMsg").textContent = ""; byId("mqWaitList").innerHTML = "";
        if (reload) loadWaiting().catch(() => {});
    }
    function back() {
        if (step === "photo" && flow === "tag") { photos = []; return go("type"); }
        resetToPick(); go("pick");
    }

    // ---------- Waiting list: Houses where it is this person's turn ----------
    let waitLoadedAt = 0, waitBusy = false, waitLoadedFor = "";
    // Say what this account can do, so an account that cannot QC (e.g. Admin) is not told "no QC work".
    function emptyWaitText(kinds, r) {
        if (kinds.includes("tag")) return "ไม่มี House รอติดแท็กหรือรอ QC ตอนนี้";
        if (kinds.includes("qa")) return "ไม่มีงานรอ QC ตอนนี้ · House จะขึ้นที่นี่เมื่อทีม WH ติดแท็กและเก็บเข้า Location แล้ว (House ที่คุณติดแท็กเองจะไม่ขึ้น ต้องให้คนอื่นตรวจ)";
        return `ไม่มี House รอสแกนคู่ House + Master ตอนนี้ · บัญชี ${r} ไม่ได้ติดแท็กหรือตรวจ QC ถ้าจะติดแท็กหรือ QC ให้เข้าระบบด้วยบัญชีตำแหน่ง QC หรือ WH`;
    }
    async function loadWaiting() {
        const section = byId("mqWaitSection");
        if (!section) return;
        const r = role(), mine = me();
        waitLoadedFor = mine + "/" + r;
        const kinds = [ ...(TAGGERS.includes(r) ? [ "tag" ] : []), ...(INSPECTORS.includes(r) ? [ "qa" ] : []), ...(INSPECTORS.includes(r) && CLOSERS.includes(r) ? [ "close" ] : []), ...(PAIR_SCANNERS.includes(r) ? [ "pair" ] : []) ];
        if (!kinds.length) { section.hidden = true; byId("mqWaitList").innerHTML = ""; return; }
        waitBusy = true;
        try {
            const rows = [];
            for (const kind of kinds) {
                const data = await api("/api/warehouse/quality?waiting=" + kind, null, "GET");
                for (const j of data.jobs || []) {
                    if (kind === "qa" && j.tagInspection?.taggedBy === mine) continue; // their own tag: someone else must QC
                    if (!rows.some(x => x.j.houseNumber === j.houseNumber)) rows.push({ j, kind });
                }
            }
            // QC: Houses already tagged but not yet put away. Shown so QC knows they are coming;
            // they cannot be checked until they are in a Location (QC checks them there).
            const coming = [];
            if (kinds.includes("qa")) {
                const data = await api("/api/warehouse/quality?waiting=putaway", null, "GET");
                for (const j of data.jobs || []) if (j.tagInspection?.taggedBy !== mine && !rows.some(x => x.j.houseNumber === j.houseNumber)) coming.push(j);
            }
            const comingHtml = coming.length
                ? `<p class="mq-wait-h">ติดแท็กแล้ว รอทีม WH เก็บเข้า Location (${coming.length}) · QC ยังตรวจไม่ได้ เมื่อเก็บเข้า Location แล้ว งานจะย้ายขึ้นไปด้านบนให้กดตรวจ</p>` +
                  coming.map(j => `<div class="mq-wait-item mq-wait-soon" role="listitem" aria-disabled="true"><b>${esc(j.houseNumber)}</b><span>${esc(j.customerName || "")}</span><em>รอเก็บเข้า Location</em></div>`).join("")
                : "";
            waitLoadedAt = Date.now();
            section.hidden = false;
            byId("mqWaitList").innerHTML = (rows.length
                ? rows.map(({ j, kind }) => `<button type="button" class="mq-wait-item" role="listitem" data-house="${esc(j.houseNumber)}"><b>${esc(j.houseNumber)}</b><span>${esc(j.customerName || "")}</span><em>${{ pair: "สแกนคู่ House + Master", tag: "ติดแท็ก", qa: (j.measurePending ? "วัดได ก่อนตรวจ QC" : "ตรวจ QC") + (j.location ? " · " + esc(j.location) : ""), close: j.measurePending ? "QC ผ่านแล้ว · รอวัดได" : "QC ผ่านแล้ว · กดปิดงานรับเข้า" }[kind]}</em></button>`).join("")
                : `<p class="step-note">${esc(emptyWaitText(kinds, r))}</p>`) + comingHtml;
        } finally { waitBusy = false; }
    }
    // ---------- Pair scan (Master/Flight changed after QC) ----------
    function renderPair() {
        const j = qualityJob;
        if (!j || step !== "pair") return;
        const last = j.lastPairScan;
        byId("mqPairInfo").innerHTML = j.pairScanRequired
            ? `<b>ต้องสแกนคู่ก่อนปล่อยสินค้า</b><br>Master ล่าสุด ${esc(j.master || "-")} · Flight ${esc(j.flightNo || "-")}${last && !last.ok ? `<br>ครั้งล่าสุดไม่ตรง: บน ${esc(last.houseCode)} · ล่าง ${esc(last.masterCode)}` : ""}`
            : `สแกนคู่ตรงแล้ว ${esc(time(last?.at))}`;
        byId("mqPairBtn").disabled = !j.pairScanRequired;
    }
    async function submitPair() {
        if (!qualityJob) throw new Error("เลือก House ก่อน");
        const houseCode = byId("mqPairHouse").value.trim(), masterCode = byId("mqPairMaster").value.trim();
        if (!houseCode || !masterCode) throw new Error("สแกนให้ครบทั้งบาร์โค้ดบน (House) และล่าง (Master)");
        try {
            await api("/api/qa/pair-scan", { houseNumber: qualityJob.houseNumber, houseCode, masterCode });
        } catch (error) {
            await refreshJob().catch(() => {});
            throw error;
        }
        byId("mqPairHouse").value = byId("mqPairMaster").value = "";
        finish(`สแกนคู่ House ${qualityJob.houseNumber} ตรงกับแผนล่าสุด ปล่อยสินค้าได้`);
    }

    async function lookup(house) {
        const data = await api("/api/warehouse/quality?query=" + encodeURIComponent(house), null, "GET");
        return (data.jobs || []).find(j => [ j.houseNumber, j.hawbNumber, j.onhandNumber ].includes(house));
    }
    async function refreshJob() { if (qualityJob) qualityJob = await lookup(qualityJob.houseNumber) || qualityJob; }
    // Open a House and jump to the first step this person has on it.
    async function findQuality(raw) {
        const house = houseOf(raw);
        if (!house) throw new Error("กรอกหรือสแกนเลข House ก่อน");
        const match = await lookup(house);
        if (!match) throw new Error(`ไม่พบ House ${house} ที่ยังเปิดงานอยู่`);
        qualityJob = match; photos = []; doneText = "";
        byId("mqHouse").value = match.houseNumber;
        const ns = nextStep(match, role(), me());
        flow = ns.flow;
        if (flow === "tag" && match.trackType) byId("mqMode").value = match.trackType === "Pair" ? "Pair" : "Single";
        go({ tag: "type", qa: "photo", pair: "pair", none: "info" }[flow]);
    }
    function finish(text) {
        doneText = text; photos = []; qualityJob = null;
        toast(text);
        loadWaiting().catch(() => {});
        go("done");
    }
    async function submitQuality(kind) {
        if (!qualityJob) throw new Error("เลือก House ก่อน");
        const need = photosNeeded();
        if (photos.length < need) throw new Error(`ถ่ายรูปแท็กให้ครบ ${need} รูปก่อน`);
        const tagCode = provenCode();
        if (!tagCode) throw new Error("ยังอ่านเลขแท็กไม่ได้ ถ่ายใหม่ หรือสแกน/พิมพ์เลขแทน");
        const scanImages = await barcodePhotos(photos.slice(0, need));
        const house = qualityJob.houseNumber;
        try {
            await api("/api/warehouse/quality/" + kind, {
                houseNumber: house,
                tagMode: byId("mqMode").value,
                expectedRevision: qualityJob.tagInspection?.revision || 0,
                scanImages, tagCodes: [ tagCode ]
            });
        } catch (error) {
            // Keep the person on the photo step with a clear reason. Only a photo the server rejected
            // (422: no barcode, wrong tag) must be retaken; network or scanner trouble keeps the photos.
            const photoRejected = error.status === 422;
            if (photoRejected) photos = [];
            await refreshJob().catch(() => {});
            renderQuality();
            byId("mqMsg").textContent = "✕ " + (error.message || "บันทึกไม่สำเร็จ") + (photoRejected ? " · ถ่ายรูปใหม่แล้วลองอีกครั้ง" : " · รูปยังอยู่ กดยืนยันอีกครั้งได้");
            throw error;
        }
        // QC passed a House still being received: offer to close it right here.
        closeHouse = kind !== "tag" && openInbound(qualityJob) && CLOSERS.includes(role()) ? house : "";
        measure = closeHouse && qualityJob.measurePending ? { house, received: qualityJob.receivedPieces } : null;
        finish(kind === "tag" ? `ลงทะเบียนแท็ก House ${house} แล้ว · ต่อไปให้เพื่อนคนอื่นสแกนตรวจ QC` : `QC ผ่าน House ${house} แล้ว · บันทึกรูปแท็กเป็นหลักฐานแล้ว` + (measure ? " · ยังไม่ได้วัดได วัดด้านล่างก่อนปิดงาน" : closeHouse ? " · กดปิดงานรับเข้าด้านล่างเพื่อจบงาน" : ""));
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
        byId("mqImages").addEventListener("change", e => {
            const added = Array.from(e.target.files || []).slice(0, photosNeeded() - photos.length);
            photos = [ ...photos, ...added ];
            e.target.value = "";
            byId("mqMsg").textContent = "";
            added.forEach(readPhoto);
            renderQuality();
        });
        byId("mqPhotoClear").addEventListener("click", () => { photos = []; typedCode = ""; renderQuality(); });
        byId("mqTagScan").addEventListener("click", () => scanWithCamera(code => {
            if (!tagMatches(code)) { byId("mqMsg").textContent = `✕ เลขที่ได้ ${code} ไม่ตรงกับ House ${qualityJob?.houseNumber || ""}`; return; }
            typedCode = code; byId("mqMsg").textContent = ""; renderQuality();
        }));
        document.querySelectorAll(".mq-choice-btn").forEach(b => b.addEventListener("click", () => { byId("mqMode").value = b.dataset.mode; renderQuality(); }));
        byId("mqTypeNext").addEventListener("click", () => { photos = []; go("photo"); });
        byId("mqBack").addEventListener("click", back);
        byId("mqOtherBtn").addEventListener("click", () => { returnHouse = ""; resetToPick(); go("pick"); });
        byId("mqNextHouseBtn").addEventListener("click", () => { returnHouse = ""; resetToPick(); go("pick"); });
        byId("mqReturnBtn").addEventListener("click", returnToInbound);
        byId("mqReturnBtn2").addEventListener("click", returnToInbound);
        byId("mqReturnBtn3").addEventListener("click", returnToInbound);
        act("mqMeasureBtn", saveMeasure);
        act("mqCloseBtn", () => closeInbound(qualityJob?.houseNumber));
        act("mqCloseDoneBtn", () => closeInbound(closeHouse));
        byId("mqMoveBtn").addEventListener("click", moveFromQuality);
        byId("mqRetagBtn").addEventListener("click", () => { flow = "tag"; byId("mqMode").value = qualityJob?.tagInspection?.mode === "Pair" ? "Pair" : "Single"; go("type"); });
        act("mqQaBtn", () => submitQuality("scan"));
        act("mqPairBtn", submitPair);
        act("mqWaitRefresh", loadWaiting);
        byId("mqWaitList").addEventListener("click", e => {
            const item = e.target.closest(".mq-wait-item:not(.mq-wait-soon)");
            if (!item) return;
            runAction(item, () => findQuality(item.dataset.house));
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
    function returnToInbound() {
        returnHouse = "";
        resetToPick();
        renderQuality();
        try { showTab(returnTab); } catch (e) { /* menu not ready */ }
    }
    // The House to measure on this screen: just passed QC (done screen), or opened from the waiting list.
    function measureTarget() {
        if (step === "done") return measure;
        const j = qualityJob;
        const ns = step === "info" && j?.measurePending ? nextStep(j, role(), me()) : {};
        return ns.close || ns.measure ? { house: j.houseNumber, received: j.receivedPieces } : null;
    }
    function renderMeasure() {
        const target = measureTarget(), box = byId("mqMeasureSection");
        box.hidden = !target;
        if (!target) { measureForm = null; measureFor = ""; return; }
        byId("mqMeasureTitle").textContent = `วัดได House ${target.house}`;
        if (measureFor === target.house && measureForm) return;
        measureFor = target.house;
        measureForm = window.InboundMeasure.mount(byId("mqMeasureForm"), target);
    }
    async function saveMeasure() {
        const target = measureTarget();
        if (!target || !measureForm) throw new Error("เลือก House ก่อน");
        await measureForm.save(Boolean(closeHouse || qualityJob?.qaApproved));
        measure = null;
        await refreshJob().catch(() => {});
        if (step === "done") doneText = `บันทึกขนาด House ${target.house} แล้ว · กดปิดงานรับเข้าเพื่อจบงาน`;
        toast("บันทึกขนาดแล้ว");
        // Measured before QC: carry on with what this person does next on the House.
        if (step === "info" && qualityJob && !qualityJob.qaApproved) return findQuality(qualityJob.houseNumber);
        renderQuality();
    }
    // QC closes the receipt; the server checks QC passed, the Location, the count and the Pickup Form.
    async function closeInbound(house) {
        if (!house) throw new Error("เลือก House ก่อน");
        await api("/api/inbound/close", { requestId: crypto.randomUUID(), houseNumber: house, userId: me(), evidenceFiles: [] });
        returnHouse = "";
        finish(`ปิดงานรับเข้า House ${house} แล้ว ✓ รับเข้าเสร็จ`);
        closeHouse = "";
        renderQuality();
        if (typeof refresh === "function") refresh().catch(() => {});
    }
    function moveFromQuality() {
        const house = qualityJob?.houseNumber;
        if (house && window.MoveTab) window.MoveTab.open(house);
    }
    // Called by the receive wizard: open this House and remember to offer the way back.
    async function openFromInbound(house, tab = "inbound") {
        returnHouse = String(house || "");
        returnTab = tab === "outbound" ? "outbound" : "inbound";
        await findQuality(house);
    }
    const openFromOutbound = house => openFromInbound(house, "outbound");
    window.MobileQuality = { findQuality, openFromInbound, openFromOutbound, loadPieces, renderQuality };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})();
