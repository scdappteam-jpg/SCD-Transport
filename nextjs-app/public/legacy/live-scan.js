/* ══ Live Barcode Scanner กลางของระบบ — ใช้ร่วมทุกหน้า ══
 * เรียกใช้: openLiveScan(function (house, detail) { ... })
 *   detail = { house, master, mode }  โดย mode = "dual" (Master+House → ส่งออก) หรือ "single" (House เดียว → เข้าโกดัง)
 * พฤติกรรม: สแกนต่อเนื่องในรอบเดียว
 *   - เจอ House (เช่น 484xxxxxxx) และ Master (MAWB 11 หลัก เช่น 724-88587763) → ครบคู่ ปิดอัตโนมัติ
 *   - มีบาร์เดียวก็กด "ใช้เลขนี้" จบได้
 * ความแม่น: ต้องอ่านค่าเดิมซ้ำ 2 เฟรมติด + คัดทิ้งค่าที่มีอักขระแปลกปลอม
 */
(function () {
  var CDN_SRC = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
  var scanner = null;
  var overlay = null;
  var scanSession = 0;

  function stopScanner(current) {
    if (!current) return;
    try {
      Promise.resolve(current.stop()).catch(function () {}).then(function () {
        try { current.clear(); } catch (e) { /* ignore */ }
      });
    } catch (e) { /* ignore */ }
  }

  function loadLib() {
    return new Promise(function (resolve, reject) {
      if (window.Html5Qrcode) return resolve(window.Html5Qrcode);
      var fail = function () { reject(new Error("โหลดตัวสแกนไม่สำเร็จ (ต้องต่ออินเทอร์เน็ตครั้งแรก)")); };
      var done = function () { window.Html5Qrcode ? resolve(window.Html5Qrcode) : fail(); };
      var existing = document.querySelector('script[src="' + CDN_SRC + '"]');
      if (existing) { existing.addEventListener("load", done); existing.addEventListener("error", fail); return; }
      var s = document.createElement("script");
      s.src = CDN_SRC; s.async = true; s.onload = done; s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  function beep(freq, dur) {
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = freq || 1400; gain.gain.value = 0.2;
      osc.start(); osc.stop(ctx.currentTime + (dur || 0.12));
    } catch (e) { /* เสียงเป็นของเสริม */ }
  }

  function closeLiveScan() {
    scanSession += 1;
    var current = scanner;
    scanner = null;
    stopScanner(current);
    if (overlay) { overlay.remove(); overlay = null; }
  }

  /* แยกประเภทบาร์โค้ดตามกฎงานจริง:
   * - Master (MAWB): ตัวเลขล้วน >= 11 หลัก (เช่น 72488587763 + เลขเสริมท้าย) → เก็บ 11 หลักแรก
   * - House: อย่างอื่น เช่น 4840791806, F842037622 (ตัดส่วน +XXXX ลำดับชิ้นออก)
   */
  function classify(raw) {
    var parts = String(raw || "").trim().split("+");
    /* Preserve hyphens in House references (for example SITUI-20261010-FULL02).
       A numeric MAWB remains recognized after separators are removed below. */
    var clean = parts[0].replace(/[^0-9A-Za-z-]/g, "");
    var piece = parts.length > 1 ? String(parts[1]).replace(/[^0-9]/g, "") : "";
    if (!clean) return null;
    var digits = clean.replace(/-/g, "");
    if (/^\d{11,}$/.test(digits)) {
      return { type: "master", value: digits.slice(0, 11) };
    }
    return { type: "house", value: clean, piece: piece };
  }

  function fmtMaster(m) {
    return m ? m.slice(0, 3) + "-" + m.slice(3) : "";
  }

  /* อ่านบาร์โค้ดจากรูปถ่าย (ใช้ตัวอ่านของเซิร์ฟเวอร์) คืนรายการเลขที่อ่านได้ */
  window.readTagPhoto = function (blob) {
    var url = window.SMART_LOGISTICS_SCAN_API || (typeof API_BASE === "string" ? API_BASE : "") + "/api/scan-barcode";
    return shrink(blob).then(function (small) {
      return fetch(url, { method: "POST", headers: { "Content-Type": small.type || "image/jpeg" }, body: small });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || "อ่านรูปไม่ได้ ลองใหม่");
        return (Array.isArray(data.barcodes) ? data.barcodes : []).map(function (c) { return String(c || "").trim(); }).filter(Boolean);
      });
    });
  };
  /* บาร์โค้ดต้องคมชัด จึงย่อไม่ต่ำกว่า 1800px */
  function shrink(blob) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); resolve(blob); };
      img.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { resolve(b || blob); }, "image/jpeg", 0.9);
      };
      img.src = url;
    });
  }
  function knownHouse(value) {
    var find = typeof findAnyJob === "function" ? findAnyJob : typeof findExactJob === "function" ? findExactJob : null;
    try { return Boolean(find && find(value)); } catch (e) { return false; }
  }

  window.openLiveScan = function (onResult) {
    closeLiveScan();
    var session = scanSession;
    var found = { house: null, master: null, pieces: [] };
    var candidate = null;
    var hits = 0;
    var finished = false;

    overlay = document.createElement("div");
    overlay.id = "liveScanOverlay";
    overlay.setAttribute("style",
      "position:fixed;inset:0;z-index:99999;background:rgba(10,18,32,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;");
    overlay.innerHTML =
      '<style>' +
      '  #liveScanView { position:relative; height:min(40dvh,320px); min-height:200px; overflow:hidden; }' +
      '  #liveScanView video { width:100% !important; height:100% !important; object-fit:cover !important; display:block; }' +
      '  #liveScanView canvas { display:none !important; }' +
      '  @media (max-height:700px) { #liveScanView { height:34dvh; min-height:170px; } }' +
      // The app's mobile CSS makes buttons full width, which squeezed the typed-number box to ~30px.
      '  #liveScanManual { flex:1 1 auto !important; width:auto !important; min-width:0 !important; font-size:16px !important; }' +
      '  #liveScanManualAdd { flex:0 0 auto !important; width:auto !important; white-space:nowrap; }' +
      '</style>' +
      '<div style="width:min(560px,96vw);max-height:96dvh;display:flex;flex-direction:column;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.4)">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;background:#0b4ea2;color:#fff;padding:13px 18px">' +
      '    <strong style="font-size:15px">📷 สแกนบาร์โค้ด (เดี่ยว/คู่)</strong>' +
      '    <div style="display:flex;gap:8px">' +
      '      <button id="liveScanTorch" type="button" style="display:none;min-height:36px;padding:6px 14px;border:none;border-radius:9px;background:rgba(255,255,255,.15);color:#fff;font-weight:700;cursor:pointer">🔦 เปิดไฟ</button>' +
      '      <button id="liveScanClose" type="button" style="min-height:36px;padding:6px 14px;border:none;border-radius:9px;background:rgba(255,255,255,.15);color:#fff;font-weight:700;cursor:pointer">ยกเลิก</button>' +
      '    </div>' +
      '  </div>' +
      '  <div id="liveScanView" style="background:#020617"></div>' +
      '  <div style="flex:1;overflow-y:auto;min-height:0">' +
      '  <div id="lsZoomRow" style="display:none;justify-content:center;gap:8px;padding:10px 16px 0">' +
      '    <button type="button" data-zoom="1" style="min-height:38px;padding:6px 18px;border:1.5px solid #cbd5e1;border-radius:999px;background:#fff;font-weight:800;font-size:13px;cursor:pointer">1x</button>' +
      '    <button type="button" data-zoom="2" style="min-height:38px;padding:6px 18px;border:1.5px solid #cbd5e1;border-radius:999px;background:#fff;font-weight:800;font-size:13px;cursor:pointer">2x</button>' +
      '    <button type="button" data-zoom="3" style="min-height:38px;padding:6px 18px;border:1.5px solid #cbd5e1;border-radius:999px;background:#fff;font-weight:800;font-size:13px;cursor:pointer">3x</button>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;padding:12px 16px 4px">' +
      '    <div id="lsHouseChip" style="flex:1;padding:9px 12px;border-radius:11px;background:#f1f5f9;border:1.5px dashed #cbd5e1;font-size:12.5px;font-weight:700;color:#94a3b8;text-align:center">House: รอสแกน...</div>' +
      '    <div id="lsMasterChip" style="flex:1;padding:9px 12px;border-radius:11px;background:#f1f5f9;border:1.5px dashed #cbd5e1;font-size:12.5px;font-weight:700;color:#94a3b8;text-align:center">Master: รอสแกน...</div>' +
      '  </div>' +
      '  <p id="liveScanHint" style="margin:0;padding:8px 16px;text-align:center;font-size:12.5px;color:#475569">กำลังเปิดกล้อง...</p>' +
      '  <div style="padding:0 16px 8px">' +
      '    <button id="liveScanPhoto" type="button" style="width:100%;min-height:46px;border:1.5px solid #0b4ea2;border-radius:12px;background:#fff;color:#0b4ea2;font-size:15px;font-weight:800;cursor:pointer">ถ่ายรูปแท็ก ให้ระบบอ่านเลข</button>' +
      '    <input id="liveScanFile" type="file" accept="image/*" capture="environment" hidden>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;padding:4px 16px 10px">' +
      '    <input id="liveScanManual" type="text" autocomplete="off" placeholder="กรอก House หรือ Master เมื่อตัวสแกนใช้ไม่ได้" style="min-width:0;flex:1;height:42px;padding:0 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px" />' +
      '    <button id="liveScanManualAdd" type="button" style="height:42px;padding:0 14px;border:0;border-radius:10px;background:#e8f0fe;color:#0b4ea2;font-weight:800;cursor:pointer">ใช้เลขนี้</button>' +
      '  </div>' +
      '  <div style="padding:0 16px 16px">' +
      '    <button id="liveScanDone" type="button" disabled style="width:100%;min-height:48px;border:none;border-radius:13px;background:#e2e8f0;color:#94a3b8;font-size:15px;font-weight:800;cursor:pointer">ใช้เลขที่สแกนได้</button>' +
      "  </div>" +
      "  </div>" +
      "</div>";
    document.body.appendChild(overlay);

    function updateChips() {
      var h = document.getElementById("lsHouseChip");
      var m = document.getElementById("lsMasterChip");
      var done = document.getElementById("liveScanDone");
      if (h && found.house) {
        h.textContent = "House: " + found.house + (found.pieces.length ? " · " + found.pieces.length + " ชิ้น (" + found.pieces.map(function (x) { return "+" + x; }).join(",") + ")" : "");
        h.setAttribute("style", h.getAttribute("style").replace("#f1f5f9", "#dcfce7").replace("dashed #cbd5e1", "solid #86efac").replace("#94a3b8", "#15803d"));
      }
      if (m && found.master) {
        m.textContent = "Master: " + fmtMaster(found.master);
        m.setAttribute("style", m.getAttribute("style").replace("#f1f5f9", "#dbeafe").replace("dashed #cbd5e1", "solid #93c5fd").replace("#94a3b8", "#1d4ed8"));
      }
      if (done && (found.house || found.master)) {
        done.disabled = false;
        done.setAttribute("style", done.getAttribute("style").replace("#e2e8f0", "#0b4ea2").replace("color:#94a3b8", "color:#fff"));
      }
      if (done && (found.house || found.master)) {
        done.textContent = "เสร็จสิ้น" + (found.pieces.length ? " (" + found.pieces.length + " ชิ้น)" : " — ใช้เลขที่สแกนได้");
      }
      var hint = document.getElementById("liveScanHint");
      if (hint) {
        if (found.house && found.master) hint.textContent = "ครบคู่ Master+House (ส่งออก) — ยิงชิ้นถัดไปต่อได้ หรือกดเสร็จสิ้น";
        else if (found.house) hint.textContent = "ได้ House แล้ว — ยิงชิ้นถัดไป (+xxxx) ต่อเพื่อตรวจยอด หรือกดเสร็จสิ้น (บาร์เดี่ยว = เข้าโกดัง)";
        else if (found.master) hint.textContent = "ได้ Master แล้ว — สแกนบาร์ House (484...) ต่อ";
      }
    }

    function finish() {
      if (finished) return;
      finished = true;
      var detail = {
        house: found.house || "",
        master: found.master ? fmtMaster(found.master) : "",
        mode: found.house && found.master ? "dual" : "single",
        pieces: found.pieces.slice(),
        pieceCount: found.pieces.length
      };
      beep(1800, 0.18);
      if (typeof navigator.vibrate === "function") navigator.vibrate([120, 60, 120]);
      closeLiveScan();
      try { onResult(detail.house || detail.master, detail); } catch (e) { /* ignore */ }
    }

    function addCode(raw) {
      var item = classify(raw);
      var hint = document.getElementById("liveScanHint");
      if (!item) {
        if (hint) { hint.textContent = "กรุณากรอก House หรือ Master ที่ถูกต้อง"; hint.style.color = "#dc2626"; }
        return false;
      }
      if (item.type === "house") {
        if (found.house && found.house !== item.value) {
          if (hint) { hint.textContent = "⚠ " + item.value + " เป็นคนละ House กับที่เลือกอยู่ (" + found.house + ")"; hint.style.color = "#dc2626"; }
          return false;
        }
        found.house = item.value;
        if (item.piece && found.pieces.indexOf(item.piece) < 0) found.pieces.push(item.piece);
      } else {
        found.master = item.value;
      }
      if (hint) hint.style.color = "#475569";
      updateChips();
      return true;
    }

    var torchOn = false;
    function setupTorch() {
      var btn = document.getElementById("liveScanTorch");
      if (!btn || !overlay) return;
      var video = overlay.querySelector("#liveScanView video");
      var stream = video && video.srcObject;
      var track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
      var caps = track && track.getCapabilities ? track.getCapabilities() : null;

      /* ── ซูม: แก้อาการ iPhone โฟกัสวืดเข้า-ออก (ถือห่างขึ้นแล้วซูมแทน) ── */
      var zoomRow = document.getElementById("lsZoomRow");
      if (zoomRow && caps && caps.zoom && track) {
        var minZ = caps.zoom.min || 1;
        var maxZ = caps.zoom.max || 3;
        var applyZoom = function (z, activeBtn) {
          var target = Math.max(minZ, Math.min(maxZ, z));
          track.applyConstraints({ advanced: [{ zoom: target }] }).then(function () {
            zoomRow.querySelectorAll("button").forEach(function (b) {
              b.style.background = "#fff"; b.style.borderColor = "#cbd5e1"; b.style.color = "#0f172a";
            });
            if (activeBtn) {
              activeBtn.style.background = "#0b4ea2"; activeBtn.style.borderColor = "#0b4ea2"; activeBtn.style.color = "#fff";
            }
          }).catch(function () { /* บางเครื่องไม่ให้ซูมผ่านเว็บ */ });
        };
        zoomRow.style.display = "flex";
        zoomRow.querySelectorAll("button").forEach(function (b) {
          b.onclick = function () { applyZoom(Number(b.dataset.zoom), b); };
        });
        /* เริ่มต้น 2x อัตโนมัติ — ระยะถือ ~20-30 ซม. โฟกัสนิ่งพอดี */
        var defaultBtn = zoomRow.querySelector('[data-zoom="2"]');
        applyZoom(2, defaultBtn);
        var hintEl = document.getElementById("liveScanHint");
        if (hintEl) hintEl.textContent = "ถือห่างบาร์โค้ด ~20-30 ซม. (ซูม 2x ให้แล้ว) — ภาพเบลอให้ถอยออก อย่าจ่อใกล้";
      }

      /* ── ไฟฉาย ── */
      if (!caps || !caps.torch) { btn.style.display = "none"; return; }
      btn.style.display = "";
      btn.onclick = function () {
        torchOn = !torchOn;
        track.applyConstraints({ advanced: [{ torch: torchOn }] }).then(function () {
          btn.textContent = torchOn ? "🔦 ปิดไฟ" : "🔦 เปิดไฟ";
          btn.style.background = torchOn ? "#f59e0b" : "rgba(255,255,255,.15)";
        }).catch(function () {
          torchOn = false;
          btn.style.display = "none";
        });
      };
    }

    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeLiveScan(); });
    overlay.querySelector("#liveScanClose").addEventListener("click", closeLiveScan);
    overlay.querySelector("#liveScanDone").addEventListener("click", finish);
    /* ถ่ายรูปแท็ก: ใช้ภาพจากกล้องที่เปิดอยู่ ถ้ากล้องสดเปิดไม่ได้ให้เปิดกล้องของเครื่องแทน */
    function readPhoto(blob) {
      var btn = document.getElementById("liveScanPhoto"), hint = document.getElementById("liveScanHint");
      if (!blob || !btn) return;
      btn.disabled = true; btn.textContent = "กำลังอ่านเลขจากรูป...";
      var say = function (text) { if (hint) { hint.textContent = text; hint.style.color = "#dc2626"; } };
      window.readTagPhoto(blob).then(function (codes) {
        if (finished || session !== scanSession) return;
        var items = codes.filter(function (c) { return c.length >= 5 && /^[0-9A-Za-z+\-\s]+$/.test(c); });
        var houses = items.filter(function (c) { var i = classify(c); return i && i.type === "house"; });
        /* แท็กมีบาร์โค้ดอื่นปนได้ (อินวอย ผู้ส่ง) ใช้เลขที่มีในระบบก่อน */
        var known = houses.filter(function (c) { return knownHouse(classify(c).value); });
        var use = known.length ? known : houses;
        var different = use.map(function (c) { return classify(c).value; }).filter(function (v, i, all) { return all.indexOf(v) === i; });
        if (different.length > 1) return say("ในรูปมีหลายเลข (" + different.join(", ") + ") ถ่ายทีละแท็ก");
        var masters = items.filter(function (c) { var i = classify(c); return i && i.type === "master"; });
        var added = use.concat(masters.slice(0, 1)).filter(addCode).length;
        if (added) beep(1400); else if (!use.length && !masters.length) say("อ่านเลขจากรูปไม่ได้ ถ่ายใกล้ขึ้นให้บาร์โค้ดชัด หรือพิมพ์เลขแทน");
      }).catch(function (e) { say(e && e.message ? e.message : "อ่านรูปไม่ได้ ลองใหม่"); })
        .then(function () { var b = document.getElementById("liveScanPhoto"); if (b) { b.disabled = false; b.textContent = "ถ่ายรูปแท็ก ให้ระบบอ่านเลข"; } });
    }
    overlay.querySelector("#liveScanPhoto").addEventListener("click", function () {
      var video = overlay.querySelector("#liveScanView video");
      if (!video || !video.videoWidth) return overlay.querySelector("#liveScanFile").click();
      var c = document.createElement("canvas");
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      c.toBlob(readPhoto, "image/jpeg", 0.92);
    });
    overlay.querySelector("#liveScanFile").addEventListener("change", function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ""; readPhoto(f); });
    overlay.querySelector("#liveScanManualAdd").addEventListener("click", function () {
      var input = document.getElementById("liveScanManual");
      if (input && addCode(input.value)) { input.value = ""; input.focus(); }
    });
    overlay.querySelector("#liveScanManual").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        overlay.querySelector("#liveScanManualAdd").click();
      }
    });

    loadLib().then(function (Html5Qrcode) {
      if (!overlay || session !== scanSession) return;
      var current = new Html5Qrcode("liveScanView");
      scanner = current;
      return current.start(
        { facingMode: "environment" },
        { fps: 12, qrbox: { width: 300, height: 150 }, videoConstraints: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } },
        function (decodedText) {
          if (finished) return;
          var code = String(decodedText || "").trim();
          if (code.length < 5) return;
          if (!/^[0-9A-Za-z+\-\s]+$/.test(code)) return; /* คัดทิ้งค่าเพี้ยนที่มีอักขระแปลก */
          if (code === candidate) { hits += 1; } else { candidate = code; hits = 1; }
          if (hits < 2) return;
          candidate = null; hits = 0;
          var item = classify(code);
          if (!item) return;
          if (item.type === "house" && found.house === item.value && item.piece && found.pieces.indexOf(item.piece) >= 0) return;
          if (item.type === "master" && found.master === item.value) return;
          if (!addCode(code)) { beep(500, 0.2); return; }
          beep(item.type === "house" ? 1400 : 1000);
          if (typeof navigator.vibrate === "function") navigator.vibrate(100);
        },
        function () { /* เฟรมที่ยังไม่เจอ */ }
      ).then(function () {
        if (session !== scanSession) { stopScanner(current); return; }
        var hint = document.getElementById("liveScanHint");
        if (hint) hint.textContent = "เล็งทีละบาร์ — บาร์เดี่ยว (484...) = เข้าโกดัง · บาร์คู่ Master+House = ส่งออก";
        setTimeout(setupTorch, 400); /* รอ video ต่อ stream ก่อน */
      });
    }).catch(function (err) {
      if (session !== scanSession) return;
      var hint = document.getElementById("liveScanHint");
      if (hint) {
        hint.textContent = (err && err.message ? err.message : "เปิดกล้องไม่สำเร็จ") + " — ตรวจว่าอนุญาตกล้องแล้ว";
        hint.style.color = "#dc2626";
      }
    });
  };

  window.closeLiveScan = closeLiveScan;
})();
