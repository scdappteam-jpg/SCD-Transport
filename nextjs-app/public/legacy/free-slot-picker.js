/* Putaway picker: the main choice is a zone, sized in pallets. Each zone shows how
   full it is and whether this House still fits; an exact slot is optional below.
   Shared by mobile Putaway / Move and the web inbound page. It only fills the form;
   the putaway button still runs every check on save. */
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
.fsp-need{padding:10px 16px;font-size:13px;color:#10233f;background:#f6f9fd;border-bottom:1px solid #e5ecf5}
.fsp-need b{font-size:15px}
.fsp-need.warn{background:#fff7ed;color:#9a3412}
.fsp-body{overflow:auto;padding:4px 16px 16px}
.fsp-zone{border:2px solid var(--zc);border-radius:12px;padding:12px;margin:10px 0;background:color-mix(in srgb,var(--zc) 7%,#fff)}
.fsp-zone-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline;font-size:15px}
.fsp-tag{background:#0b4ea2;color:#fff;border-radius:999px;padding:1px 8px;font-size:11px;margin-left:6px;vertical-align:2px}
.fsp-bar{position:relative;height:14px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin:10px 0 6px}
.fsp-bar i{position:absolute;top:0;bottom:0;left:0}
.fsp-bar .used{background:#64748b}
.fsp-bar .resv{background:repeating-linear-gradient(45deg,#94a3b8 0 4px,#cbd5e1 4px 8px)}
.fsp-bar .add{background:var(--fit)}
.fsp-nums{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:#475569}
.fsp-nums b{color:#10233f}
.fsp-fit{font-size:13px;font-weight:700;margin-top:6px;color:var(--fit)}
.fsp-pick{display:block;width:100%;margin-top:10px;min-height:44px;border-radius:10px!important;border:0!important;background:#0b4ea2!important;color:#fff!important;font-weight:700;font-size:15px;cursor:pointer}
.fsp-pick:disabled{background:#cbd5e1!important;color:#475569!important;cursor:not-allowed}
.fsp-slots{margin-top:10px;font-size:13px}
.fsp-slots summary{cursor:pointer;color:#0b4ea2;font-weight:600}
.fsp-grid{display:grid;gap:4px;margin-top:8px;grid-template-columns:repeat(var(--cols),minmax(44px,1fr))}
@media(max-width:719px){.fsp-grid{grid-template-columns:repeat(auto-fill,minmax(58px,1fr))}.fsp-cell.gap{display:none}}
.fsp-cell{min-height:38px;border-radius:7px;border:1px solid #cbd5e1;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:2px;text-align:center;background:#f1f5f9;color:#94a3b8}
.fsp-cell.free{background:#dcfce7;border-color:#22c55e;color:#14532d;cursor:pointer}
.fsp-cell.partial{background:#fef9c3;border-color:#eab308;color:#713f12;cursor:pointer}
.fsp-cell.full{background:#fee2e2;border-color:#fca5a5;color:#991b1b}
.fsp-cell.mine{background:#dbeafe;border-color:#3b82f6;color:#1e3a8a;cursor:pointer}
.fsp-cell.gap{border:0;background:transparent}
.fsp-cell.pickable:hover{outline:3px solid #0b4ea2}
.fsp-empty{padding:24px;text-align:center;color:#64748b}`;
        document.head.appendChild(css);
    }
    // How a zone looks once this House's pallets are added.
    function zoneFit(zone, need) {
        const max = zone.maxPallets;
        const taken = zone.usedPallets + zone.reservedPallets;
        if (!zone.active) return {state: "closed", text: "โซนปิดใช้งาน", color: "#94a3b8", pickable: false};
        if (!max) return {state: "unset", text: "ยังไม่ตั้งความจุ — เลือกได้ แต่ระบบยังเช็คไม่ได้ว่าพอไหม", color: "#64748b", pickable: true};
        if (zone.usedPallets + need > max) return {state: "over", text: `ไม่พอ — เหลือ ${Math.max(0, max - zone.usedPallets)} PLT แต่ House นี้ใช้ ${need} PLT`, color: "#dc2626", pickable: false};
        const after = Math.round((taken + need) / max * 100);
        if (taken + need > max) return {state: "tight", text: `วางได้ แต่จะใช้ที่ที่จองไว้ให้งานอื่น (จองไว้ ${zone.reservedPallets} PLT)`, color: "#d97706", pickable: true};
        if (after >= 90) return {state: "tight", text: `วางแล้วเต็ม ${after}% — เกือบเต็ม`, color: "#d97706", pickable: true};
        return {state: "ok", text: need ? `พอ — วางแล้วเต็ม ${after}%` : `เหลือ ${max - taken} PLT`, color: "#16a34a", pickable: true};
    }
    function cellHtml(cell) {
        if (!cell) return '<div class="fsp-cell gap"></div>';
        const pickable = ["free", "partial", "mine"].includes(cell.state);
        const title = `${cell.code} · ${LABEL[cell.state]}${cell.houses.length ? " · " + cell.houses.join(", ") : ""}`;
        return `<div class="fsp-cell ${cell.state}${pickable ? " pickable" : ""}" ${pickable ? `role="button" tabindex="0" data-fsp-code="${esc(cell.code)}"` : ""} title="${esc(title)}">${esc(cell.code)}</div>`;
    }
    function slotsHtml(zone) {
        if (!zone.cells.length) return "";
        const at = new Map(zone.cells.map(c => [c.row + ":" + c.col, c]));
        const cells = [];
        for (let r = 0; r < zone.rows; r++) for (let c = 0; c < zone.cols; c++) cells.push(cellHtml(at.get(r + ":" + c)));
        const extra = zone.cells.filter(c => c.row >= zone.rows || c.col >= zone.cols).map(cellHtml).join("");
        return `<details class="fsp-slots"><summary>ระบุช่องเอง (ถ้ารู้) · ว่าง ${zone.freeCount}/${zone.total} ช่อง</summary><div class="fsp-grid" style="--cols:${Math.min(zone.cols, 14)}">${cells.join("")}${extra}</div></details>`;
    }
    function zoneHtml(zone, need) {
        const fit = zoneFit(zone, need);
        const max = zone.maxPallets;
        const pct = v => max ? Math.min(100, v / max * 100) : 0;
        const bar = max ? `<div class="fsp-bar" style="--fit:${fit.color}"><i class="used" style="width:${pct(zone.usedPallets)}%"></i><i class="resv" style="left:${pct(zone.usedPallets)}%;width:${pct(zone.reservedPallets)}%"></i><i class="add" style="left:${pct(zone.usedPallets + zone.reservedPallets)}%;width:${pct(need)}%"></i></div>
            <div class="fsp-nums"><span>เก็บอยู่ <b>${zone.usedPallets}</b> PLT (${zone.houseCount} House)</span>${zone.reservedPallets ? `<span>จองไว้ <b>${zone.reservedPallets}</b> PLT</span>` : ""}<span>ความจุ <b>${max}</b> PLT</span><span>เหลือ <b>${Math.max(0, max - zone.usedPallets - zone.reservedPallets)}</b> PLT</span></div>` :
            `<div class="fsp-nums" style="margin-top:8px"><span>เก็บอยู่ <b>${zone.usedPallets}</b> PLT (${zone.houseCount} House)</span></div>`;
        return `<section class="fsp-zone" style="--zc:${esc(zone.color)};--fit:${fit.color}"><div class="fsp-zone-head"><b>${esc(zone.name)}${zone.reserved ? '<span class="fsp-tag">โซนที่จองไว้</span>' : ""}</b></div>${bar}<div class="fsp-fit">${esc(fit.text)}</div><button type="button" class="fsp-pick" data-fsp-code="${esc(zone.floorCode)}" ${fit.pickable ? "" : "disabled"}>เลือกโซนนี้</button>${slotsHtml(zone)}</section>`;
    }
    async function open({houseNumber = "", needPallets = 0, needCartons = 0, onPick}) {
        style();
        document.getElementById("fspOverlay")?.remove();
        const overlay = document.createElement("div");
        overlay.id = "fspOverlay";
        overlay.className = "fsp-overlay";
        overlay.innerHTML = `<div class="fsp-box" role="dialog" aria-modal="true" aria-label="เลือกโซนจัดเก็บ"><div class="fsp-head"><b>เลือกโซนจัดเก็บ${houseNumber ? " · " + esc(houseNumber) : ""}</b><button class="fsp-close" type="button" aria-label="ปิด">✕</button></div><div class="fsp-need"></div><div class="fsp-body"><div class="fsp-empty">กำลังโหลดความจุคลัง…</div></div></div>`;
        document.body.appendChild(overlay);
        const close = () => overlay.remove();
        overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
        overlay.querySelector(".fsp-close").addEventListener("click", close);
        const body = overlay.querySelector(".fsp-body");
        let data;
        try {
            data = await api("/api/warehouse/free-slots?houseNumber=" + encodeURIComponent(houseNumber), null, "GET");
        } catch (error) {
            body.innerHTML = `<div class="fsp-empty">${esc(error.message || "โหลดความจุคลังไม่สำเร็จ")}</div>`;
            return;
        }
        const need = Math.max(0, Number(needPallets) || Number(data.needPallets) || 0);
        const head = overlay.querySelector(".fsp-need");
        // A cartons-only House has no pallets to enter: don't ask for a pallet count.
        const cartons = need ? 0 : Math.max(0, Number(needCartons) || 0);
        head.className = "fsp-need" + (need || cartons ? "" : " warn");
        head.innerHTML = need ? `House นี้ใช้ประมาณ <b>${need} PLT</b> · แถบสีคือที่ House นี้จะใช้`
            : cartons ? `House นี้มีแต่กล่อง <b>${cartons} CTN</b> · ไม่ต้องใส่พาเลท เลือกโซนได้เลย (ความจุโซนนับเป็นพาเลท ดูพื้นที่หน้างานด้วย)`
            : "ยังไม่ได้ใส่จำนวนพาเลท — ใส่จำนวนพาเลท (ประมาณได้) ในฟอร์มก่อน ระบบจะบอกได้ว่าโซนไหนพอ";
        const zones = data.zones || [];
        body.innerHTML = zones.length ? zones.map(z => zoneHtml(z, need)).join("") : '<div class="fsp-empty">ยังไม่ได้สร้างโซนในแผนผังคลัง</div>';
        const pick = target => {
            const el = target.closest("[data-fsp-code]");
            if (!el || el.disabled) return;
            close();
            onPick?.(el.dataset.fspCode);
        };
        body.addEventListener("click", e => pick(e.target));
        body.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".fsp-cell")) { e.preventDefault(); pick(e.target); } });
    }
    return {open, zoneFit};
})();
