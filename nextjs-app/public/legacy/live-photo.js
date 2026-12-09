/* In-app live camera for driver evidence photos.
 * - Opens the phone camera inside the page (getUserMedia); there is no
 *   "choose from gallery" path.
 * - Burns the capture time (Bangkok) and GPS into the photo.
 * - Records { capturedAt, lat, lon } for each captured file so the upload can
 *   carry captureSource "live-camera"; the server rejects anything else.
 * LivePhoto.attach(input) replaces a file input with a camera button and
 * thumbnails while keeping input.files filled, so existing code still reads
 * the same input. */
(function () {
    const metaByName = new Map();
    const pad = n => String(n).padStart(2, "0");
    const bangkok = date => {
        const d = new Date(date.getTime() + 7 * 3600e3);
        return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    };
    function gps() {
        return new Promise(resolve => {
            if (!navigator.geolocation) return resolve(null);
            navigator.geolocation.getCurrentPosition(
                p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
                () => resolve(null),
                { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
            );
        });
    }
    function el(tag, css, text) {
        const node = document.createElement(tag);
        // !important so the app-wide button rules (width:100%, min-height) cannot reshape the camera controls.
        if (css) node.style.cssText = css.split(";").filter(Boolean).map(rule => rule.includes("!important") ? rule : rule + " !important").join(";");
        if (text) node.textContent = text;
        return node;
    }

    // facing "user" opens the front camera (selfie); extraLines are burned in above the time.
    function capture({ title = "ถ่ายรูป", facing = "environment", extraLines = [], hint = "" } = {}) {
        const selfie = facing === "user";
        return new Promise((resolve, reject) => {
            if (!navigator.mediaDevices?.getUserMedia) { window.CameraHelp?.cameraFailed(null); return reject(Object.assign(new Error("อุปกรณ์นี้เปิดกล้องในแอปไม่ได้ กรุณาใช้เบราว์เซอร์ Chrome หรือ Safari บนมือถือ"), { cameraErrorName: "Unsupported" })); }
            const overlay = el("div", "position:fixed;inset:0;z-index:100000;background:#000;display:flex;flex-direction:column");
            overlay.className = "live-photo-overlay";
            const head = el("div", "padding:14px 16px;color:#fff;font:600 17px Kanit,sans-serif;display:flex;justify-content:space-between;align-items:center;gap:12px");
            head.append(el("span", "", title), el("small", "font-weight:400;color:#e5e7eb;font-size:13px", "กล้องสด · ห้ามใช้รูปจากคลังภาพ"));
            // Mirror the front-camera preview like a mirror; the saved photo is not mirrored.
            const video = el("video", "flex:1;width:100%;min-height:0;object-fit:cover;background:#000" + (selfie ? ";transform:scaleX(-1)" : ""));
            video.setAttribute("playsinline", ""); video.muted = true; video.autoplay = true;
            const bar = el("div", "display:flex;justify-content:space-around;align-items:center;padding:18px 16px 28px;gap:16px");
            const cancel = el("button", "flex:0 0 auto;width:auto;min-height:48px;padding:0 20px;border:1px solid #fff;border-radius:999px;background:transparent;color:#fff;font:500 16px Kanit,sans-serif", "ยกเลิก");
            cancel.type = "button";
            const shutter = el("button", "flex:0 0 76px;width:76px;height:76px;min-width:76px;min-height:76px;max-width:76px;padding:0;border-radius:50%;border:6px solid #fff;background:#ef4444");
            shutter.type = "button"; shutter.setAttribute("aria-label", "ถ่ายรูป"); shutter.disabled = true;
            const status = el("div", "color:#fff;font:15px/1.6 Kanit,sans-serif;text-align:center;padding:10px 16px", "กำลังเปิดกล้อง…");
            if (/^⚠/.test(hint)) { status.style.background = "#b45309"; status.style.fontWeight = "600"; }
            const readyText = hint || (selfie ? "ให้เห็นหน้าชัด ๆ แล้วกดปุ่มแดง" : "กดปุ่มแดงเพื่อถ่าย");
            bar.append(cancel, shutter, el("span", "flex:0 0 88px;width:88px"));
            overlay.append(head, video, status, bar);
            document.body.appendChild(overlay);
            let stream = null, done = false;
            const position = gps();
            const close = () => { stream?.getTracks().forEach(t => t.stop()); overlay.remove(); };
            cancel.onclick = () => { if (done) return; done = true; close(); reject(Object.assign(new Error("ยกเลิกการถ่ายรูป"), { cancelled: true })); };
            navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: selfie ? "user" : "environment" }, width: { ideal: selfie ? 1280 : 1920 }, height: { ideal: selfie ? 960 : 1440 } }, audio: false })
                .then(s => { stream = s; video.srcObject = s; return video.play(); })
                .then(() => { shutter.disabled = false; status.textContent = readyText; })
                .catch(error => { if (done) return; done = true; close(); window.CameraHelp?.cameraFailed(error); reject(Object.assign(new Error("เปิดกล้องไม่ได้ กรุณาอนุญาตให้เว็บนี้ใช้กล้องในการตั้งค่าเบราว์เซอร์"), { cameraErrorName: error && error.name })); });
            shutter.onclick = async () => {
                if (done || !video.videoWidth) return;
                shutter.disabled = true; status.textContent = "กำลังบันทึกรูป…";
                const at = new Date();
                const scale = Math.min(1, (selfie ? 1080 : 1600) / Math.max(video.videoWidth, video.videoHeight));
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(video.videoWidth * scale);
                canvas.height = Math.round(video.videoHeight * scale);
                const ctx = canvas.getContext("2d");
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const pos = await Promise.race([ position, new Promise(r => setTimeout(() => r(null), 1500)) ]);
                const lines = [ ...extraLines.filter(Boolean).map(String), `${bangkok(at)} (เวลาไทย)`, pos ? `GPS ${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}` : "GPS: ไม่มีพิกัด", title ];
                const fs = Math.max(16, Math.round(canvas.width / 42));
                ctx.font = `600 ${fs}px Kanit, sans-serif`;
                const boxH = lines.length * fs * 1.35 + fs * .8;
                ctx.fillStyle = "rgba(0,0,0,.55)";
                ctx.fillRect(0, canvas.height - boxH, canvas.width, boxH);
                ctx.fillStyle = "#fff";
                lines.forEach((line, i) => ctx.fillText(line, fs * .6, canvas.height - boxH + fs * 1.25 + i * fs * 1.35));
                canvas.toBlob(blob => {
                    done = true; close();
                    if (!blob) return reject(new Error("บันทึกรูปไม่สำเร็จ ลองถ่ายใหม่"));
                    const name = `live-${at.getTime()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
                    const file = new File([ blob ], name, { type: "image/jpeg", lastModified: at.getTime() });
                    metaByName.set(name, { capturedAt: at.toISOString(), lat: pos?.lat ?? null, lon: pos?.lon ?? null });
                    resolve(file);
                }, "image/jpeg", .88);
            };
        });
    }

    // Fields the server checks: only files taken with capture() get them.
    function uploadMeta(file) {
        const m = file && metaByName.get(file.name);
        return m ? { captureSource: "live-camera", capturedAt: m.capturedAt, captureLat: m.lat, captureLon: m.lon } : {};
    }

    function attach(input, { title } = {}) {
        if (!input || input.dataset.livePhoto) return;
        input.dataset.livePhoto = "1";
        input.hidden = true;
        input.setAttribute("tabindex", "-1");
        const label = title || input.previousElementSibling?.textContent?.trim() || "ถ่ายรูป";
        const box = el("div", "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 12px");
        box.className = "live-photo-box";
        const btn = el("button", "flex:1 1 100%", "📷 ถ่ายรูปด้วยกล้อง");
        btn.type = "button";
        const thumbs = el("div", "display:flex;flex-wrap:wrap;gap:8px");
        box.append(btn, thumbs);
        input.insertAdjacentElement("afterend", box);
        let files = [];
        const sync = () => {
            const dt = new DataTransfer();
            files.forEach(f => dt.items.add(f));
            input.files = dt.files;
            input.dispatchEvent(new Event("change", { bubbles: true }));
            render();
        };
        const render = () => {
            thumbs.innerHTML = "";
            files.forEach((f, i) => {
                const wrap = el("div", "position:relative");
                const img = el("img", "width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1");
                img.src = URL.createObjectURL(f); img.alt = `รูปที่ ${i + 1}`;
                const rm = el("button", "position:absolute;top:-6px;right:-6px;width:26px;height:26px;min-height:26px!important;padding:0;border-radius:50%;background:#ef4444;color:#fff;font-size:14px", "✕");
                rm.type = "button"; rm.setAttribute("aria-label", "ลบรูป");
                rm.onclick = () => { files.splice(i, 1); sync(); };
                wrap.append(img, rm); thumbs.appendChild(wrap);
            });
            btn.textContent = files.length ? `📷 ถ่ายเพิ่ม (มี ${files.length} รูป)` : "📷 ถ่ายรูปด้วยกล้อง";
        };
        btn.onclick = async () => {
            try { const f = await capture({ title: label }); if (!input.multiple) files = []; files.push(f); sync(); }
            catch (e) { if (!e.cancelled && typeof toast === "function") toast(e.message); }
        };
        // Other code clears the input after a successful save; follow it.
        setInterval(() => { if (files.length && !input.files?.length) { files = []; render(); } }, 1000);
    }

    window.LivePhoto = { capture, attach, uploadMeta };
})();
