// Which warehouse SCD chose for a House (EAGLE or WH3). Shown to receivers and taggers
// on web and mobile so they know where the goods go before tagging.
(function () {
    "use strict";
    const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const time = iso => {
        const d = new Date(iso);
        return isNaN(d) ? "" : d.toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
    };
    function badge(job, { compact = false } = {}) {
        const choice = job?.storageWarehouse;
        const name = choice?.warehouse || "";
        const tone = name === "EAGLE" ? "eagle" : name === "WH3" ? "wh3" : "wait";
        const label = name === "EAGLE" ? "ไปคลัง EAGLE" : name === "WH3" ? "เก็บคลัง WH3" : "รอ SCD เลือกคลัง";
        if (compact) return `<span class="sw-chip ${tone}">${label}</span>`;
        const by = choice ? `เลือกโดย ${esc(choice.byName || choice.by || "")} · ${esc(time(choice.at))}` : "ติดแท็กได้ แต่ควรรอ SCD เลือกคลังก่อน";
        return `<div class="sw-badge ${tone}" role="status"><b>${label}</b><small>${by}</small></div>`;
    }
    const css = `.sw-badge{display:grid;gap:2px;margin:8px 0;padding:10px 14px;border-radius:12px;border:2px solid #cbd5e1;background:#f8fafc;color:#334155}
.sw-badge b{font-size:18px}.sw-badge small{font-size:12px;opacity:.85}
.sw-badge.eagle{border-color:#ea580c;background:#fff7ed;color:#9a3412}
.sw-badge.wh3{border-color:#0b4ea2;background:#eff6ff;color:#0b4ea2}
.sw-chip{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12.5px;font-weight:700;background:#e2e8f0;color:#334155}
.sw-chip.eagle{background:#ffedd5;color:#9a3412}.sw-chip.wh3{background:#dbeafe;color:#0b4ea2}
.ei-wh-actions{display:flex;gap:6px;flex-wrap:wrap}
.ei-wh-actions button[aria-pressed="true"]{outline:2px solid currentColor;font-weight:700}`;
    if (!document.getElementById("swStyle")) {
        const st = document.createElement("style");
        st.id = "swStyle";
        st.textContent = css;
        document.head.append(st);
    }
    window.StorageWarehouseUI = { badge };
})();
