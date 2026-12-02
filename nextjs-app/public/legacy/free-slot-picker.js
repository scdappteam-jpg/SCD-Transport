/* Free-slot picker: shows each zone as a grid, free slots in green, and hands the
   chosen slot back to the putaway form. Shared by mobile Putaway and the web inbound page.
   It only fills the form; the putaway button still runs every check on save. */
window.FreeSlotPicker = (() => {
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
    const LABEL = {free: "ว่าง", partial: "ว่างบางส่วน", full: "ไม่ว่าง", mine: "House นี้อยู่ที่นี่", blocked: "ปิดใช้"};
    function style() {
        if (document.getElementById("fspStyle")) return;
        const css = document.createElement("style");
        css.id = "fspStyle";
        css.textContent = `
.fsp-overlay{position:fixed;inset:0;z-index:9999;background:rgba(15,35,63,.55);display:flex;align-items:flex-end;justify-content:center}
@media(min-width:720px){.fsp-overlay{align-items:center}}
.fsp-box{background:#fff;width:min(860px,100%);max-height:92vh;display:flex;flex-direction:column;border-radius:18px 18px 0 0;box-shadow:0 20px 60px rgba(0,0,0,.3)}
@media(min-width:720px){.fsp-box{border-radius:18px}}
.fsp-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #e5ecf5}
.fsp-head b{flex:1;font-size:16px;color:#10233f}
.fsp-close{border:0!important;background:#eef3f9!important;color:#10233f!important;border-radius:10px!important;width:40px!important;min-width:40px!important;height:40px!important;min-height:0!important;padding:0!important;font-size:18px!important;cursor:pointer;flex:none}
.fsp-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 16px;font-size:12px;color:#475569}
.fsp-tools label{display:flex;gap:6px;align-items:center;margin:0 0 0 auto!important;font-size:12px!important;font-weight:500!important}
.fsp-tools input[type=checkbox]{width:18px!important;height:18px!important;min-height:0!important;padding:0!important;margin:0!important;flex:none!important}
.fsp-key{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:4px}
.fsp-body{overflow:auto;padding:4px 16px 16px}
.fsp-zone{border:2px solid var(--zc);border-radius:12px;padding:10px;margin:10px 0;background:color-mix(in srgb,var(--zc) 7%,#fff)}
.fsp-zone-head{display:flex;justify-content:space-between;gap:8px;font-size:14px;margin-bottom:8px}
.fsp-zone-head small{color:#475569}
.fsp-tag{background:#0b4ea2;color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;margin-left:6px}
.fsp-grid{display:grid;gap:4px;grid-template-columns:repeat(var(--cols),minmax(44px,1fr))}
@media(max-width:719px){.fsp-grid{grid-template-columns:repeat(auto-fill,minmax(58px,1fr))}.fsp-cell.gap{display:none}}
.fsp-cell{min-height:40px;border-radius:7px;border:1px solid #cbd5e1;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:2px;text-align:center;background:#f1f5f9;color:#94a3b8}
.fsp-cell.free{background:#dcfce7;border-color:#22c55e;color:#14532d;cursor:pointer}
.fsp-cell.partial{background:#fef9c3;border-color:#eab308;color:#713f12;cursor:pointer}
.fsp-cell.full{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.fsp-cell.mine{background:#dbeafe;border-color:#3b82f6;color:#1e3a8a;cursor:pointer}
.fsp-cell.gap{border:0;background:transparent}
.fsp-cell.pickable:hover{outline:3px solid #0b4ea2}
.fsp-empty{padding:24px;text-align:center;color:#64748b}`;
        document.head.appendChild(css);
    }
    function cellHtml(cell) {
        if (!cell) return '<div class="fsp-cell gap"></div>';
        const pickable = ["free", "partial", "mine"].includes(cell.state);
        const title = `${cell.code} · ${LABEL[cell.state]}${cell.houses.length ? " · " + cell.houses.join(", ") : ""}`;
        return `<div class="fsp-cell ${cell.state}${pickable ? " pickable" : ""}" ${pickable ? `role="button" tabindex="0" data-fsp-code="${esc(cell.code)}"` : ""} title="${esc(title)}">${esc(cell.code)}</div>`;
    }
    function zoneHtml(zone, onlyFree) {
        const at = new Map(zone.cells.map(c => [c.row + ":" + c.col, c]));
        const cells = [];
        for (let r = 0; r < zone.rows; r++) for (let c = 0; c < zone.cols; c++) {
            const cell = at.get(r + ":" + c);
            cells.push(cellHtml(onlyFree && cell && !["free", "partial", "mine"].includes(cell.state) ? {...cell, state: "full"} : cell));
        }
        const extra = zone.cells.filter(c => c.row >= zone.rows || c.col >= zone.cols).map(cellHtml).join("");
        return `<section class="fsp-zone" style="--zc:${esc(zone.color)}"><div class="fsp-zone-head"><b>${esc(zone.name)}${zone.reserved ? '<span class="fsp-tag">โซนที่จองไว้</span>' : ""}</b><small>ว่าง ${zone.freeCount}/${zone.total} ช่อง${zone.storageMode === "Flexible" ? " · ใช้ร่วมกันได้" : ""}</small></div><div class="fsp-grid" style="--cols:${Math.min(zone.cols, 14)}">${cells.join("")}${extra}</div></section>`;
    }
    async function open({houseNumber = "", onPick}) {
        style();
        document.getElementById("fspOverlay")?.remove();
        const overlay = document.createElement("div");
        overlay.id = "fspOverlay";
        overlay.className = "fsp-overlay";
        overlay.innerHTML = `<div class="fsp-box" role="dialog" aria-modal="true" aria-label="เลือกช่องว่าง"><div class="fsp-head"><b>เลือกช่องว่าง${houseNumber ? " · " + esc(houseNumber) : ""}</b><button class="fsp-close" type="button" aria-label="ปิด">✕</button></div><div class="fsp-tools"><span><i class="fsp-key" style="background:#22c55e"></i>ว่าง</span><span><i class="fsp-key" style="background:#eab308"></i>ว่างบางส่วน</span><span><i class="fsp-key" style="background:#fca5a5"></i>ไม่ว่าง</span><span><i class="fsp-key" style="background:#3b82f6"></i>House นี้</span><label><input type="checkbox" id="fspOnlyFree"> เฉพาะโซนที่มีช่องว่าง</label></div><div class="fsp-body"><div class="fsp-empty">กำลังโหลดช่องว่าง…</div></div></div>`;
        document.body.appendChild(overlay);
        const close = () => overlay.remove();
        overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
        overlay.querySelector(".fsp-close").addEventListener("click", close);
        const body = overlay.querySelector(".fsp-body");
        let data;
        try {
            data = await api("/api/warehouse/free-slots?houseNumber=" + encodeURIComponent(houseNumber), null, "GET");
        } catch (error) {
            body.innerHTML = `<div class="fsp-empty">${esc(error.message || "โหลดช่องว่างไม่สำเร็จ")}</div>`;
            return;
        }
        const draw = () => {
            const onlyFree = overlay.querySelector("#fspOnlyFree").checked;
            const zones = (data.zones || []).filter(z => !onlyFree || z.freeCount > 0 || z.reserved);
            body.innerHTML = zones.length ? zones.map(z => zoneHtml(z, onlyFree)).join("") : '<div class="fsp-empty">ยังไม่มีช่องว่าง หรือยังไม่ได้สร้างแผนผังคลัง</div>';
        };
        overlay.querySelector("#fspOnlyFree").addEventListener("change", draw);
        const pick = target => {
            const cell = target.closest("[data-fsp-code]");
            if (!cell) return;
            close();
            onPick?.(cell.dataset.fspCode);
        };
        body.addEventListener("click", e => pick(e.target));
        body.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e.target); } });
        draw();
    }
    return {open};
})();
