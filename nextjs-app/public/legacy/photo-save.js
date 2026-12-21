/* After a step's photos are sent, ask once: save them to this phone?
 * - LivePhoto.capture() hands each work photo here (selfies are never kept).
 * - LivePhoto.uploadMeta() marks a photo as being sent with a request.
 * - When a request that carried photos succeeds, and no camera or other photo
 *   request is still busy for a moment, one sheet asks about every photo sent
 *   since the last question.  "Save" opens the phone's share menu (one tap on
 *   "Save Images"); where sharing files is not supported each photo downloads.
 * Browsers do not let a page save into the photo album by itself. */
(function () {
    const QUIET_MS = 2500;
    const taken = new Map();      // name -> File, taken and not yet sent
    const sending = new Map();    // name -> File, read for upload, request not finished
    let ready = [];               // sent and waiting for the question
    let busy = 0;
    let timer = null;
    let sheet = null;

    function taken_(file) {
        if (file && file.name) taken.set(file.name, file);
    }
    function sending_(file) {
        const name = file && file.name;
        if (name && taken.has(name)) { sending.set(name, taken.get(name)); taken.delete(name); }
    }
    function cameraOpen() { return Boolean(document.querySelector(".live-photo-overlay")); }

    function schedule() {
        clearTimeout(timer);
        if (!ready.length) return;
        timer = setTimeout(() => {
            if (busy || cameraOpen()) return schedule();
            show();
        }, QUIET_MS);
    }

    function finished(ok, carried) {
        if (!carried.length) return;
        if (ok) ready.push(...carried.filter(f => !ready.includes(f)));
        else carried.forEach(f => taken.set(f.name, f));   // not sent: ask after the retry instead
        if (sheet) render(); else schedule();
    }

    function wrap(fn) {
        if (typeof fn !== "function" || fn.photoSaveWrapped) return fn;
        const wrapped = async function (path, payload, method) {
            busy++;
            let ok = false;
            try {
                const result = await fn.apply(this, arguments);
                ok = true;
                return result;
            } finally {
                busy--;
                // Photos read for upload before the request ended went with it.
                const carried = [ ...sending.values() ];
                carried.forEach(f => sending.delete(f.name));
                finished(ok, carried);
            }
        };
        wrapped.photoSaveWrapped = true;
        return wrapped;
    }

    function el(tag, css, text) {
        const node = document.createElement(tag);
        if (css) node.style.cssText = css;
        if (text != null) node.textContent = text;
        return node;
    }

    function close() {
        sheet?.remove();
        sheet = null;
        ready.forEach(f => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
        ready = [];
    }

    function note(text) { if (typeof window.toast === "function") window.toast(text); }

    async function save(button) {
        const files = ready.slice();
        try {
            if (navigator.canShare && navigator.canShare({ files })) {
                await navigator.share({ files });
            } else {
                files.forEach(f => {
                    const a = el("a");
                    a.href = URL.createObjectURL(f); a.download = f.name;
                    document.body.appendChild(a); a.click(); a.remove();
                    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
                });
            }
            close();
            note(`บันทึก ${files.length} รูปลงเครื่องแล้ว`);
        } catch (error) {
            // Closed the share menu without saving: keep the question so they can try again or skip.
            if (error && error.name === "AbortError") return;
            button.textContent = "บันทึกไม่สำเร็จ ลองอีกครั้ง";
        }
    }

    function render() {
        const count = ready.length;
        sheet.querySelector("[data-ps-count]").textContent = `ส่งขึ้นระบบแล้ว ${count} รูป · เก็บสำรองไว้ในอัลบั้มมือถือได้`;
        sheet.querySelector("[data-ps-save]").textContent = `บันทึกลงเครื่อง (${count} รูป)`;
        const strip = sheet.querySelector("[data-ps-thumbs]");
        strip.innerHTML = "";
        ready.slice(0, 8).forEach((f, i) => {
            f.previewUrl ||= URL.createObjectURL(f);
            const img = el("img", "width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid #cbd5e1;flex:none");
            img.src = f.previewUrl; img.alt = `รูปที่ ${i + 1}`;
            strip.appendChild(img);
        });
        if (count > 8) strip.appendChild(el("span", "align-self:center;font:600 15px Kanit,sans-serif;color:#334155", `+${count - 8}`));
    }

    function show() {
        if (!ready.length || sheet) return;
        sheet = el("div", "position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center");
        sheet.className = "photo-save-sheet";
        const card = el("div", "background:#fbfbf8;width:100%;max-width:520px;border-radius:20px 20px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom));font-family:Kanit,'Noto Sans Thai',Tahoma,sans-serif;line-height:1.55;color:#14213d");
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");
        card.setAttribute("aria-labelledby", "photoSaveTitle");
        const title = el("h2", "margin:0;font-size:19px;font-weight:600", "บันทึกรูปของขั้นนี้ลงเครื่องไหม?");
        title.id = "photoSaveTitle";
        const sub = el("p", "margin:4px 0 0;font-size:14px;color:#475569");
        sub.dataset.psCount = "";
        const strip = el("div", "display:flex;gap:8px;overflow-x:auto;margin:14px 0 6px;padding-bottom:4px");
        strip.dataset.psThumbs = "";
        const yes = el("button", "display:block;width:100%;min-height:52px;margin-top:10px;border:0;border-radius:14px;background:#1e40af;color:#fff;font:600 17px Kanit,sans-serif");
        yes.type = "button"; yes.dataset.psSave = "";
        const no = el("button", "display:block;width:100%;min-height:50px;margin-top:8px;border:1px solid #cbd5e1;border-radius:14px;background:#fff;color:#14213d;font:500 16px Kanit,sans-serif", "ไม่ต้อง");
        no.type = "button";
        yes.onclick = () => save(yes);
        no.onclick = close;
        card.append(title, sub, strip, yes, no);
        sheet.appendChild(card);
        document.body.appendChild(sheet);
        render();
        yes.focus();
    }

    window.PhotoSave = { taken: taken_, sending: sending_, wrap, show, pending: () => ready.length };
    if (typeof window.api === "function") window.api = wrap(window.api);
})();
