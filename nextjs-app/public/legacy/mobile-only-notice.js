/* Desktop: warehouse field saves (receiving, piece counts, tag, QA) are done in
 * the mobile app. The server rejects them from a desktop (except Admin); this
 * only explains it on the pages where people would try. */
(function () {
    const TARGETS = [ "#view-wh-inbound", "#view-wh-quality", "#inboundReceiptPanel" ];
    const role = () => (typeof currentWebUser === "function" ? currentWebUser()?.role : "") || "";
    const html = '<div class="mobile-only-notice" role="note"><strong>บันทึกผ่านมือถือเท่านั้น</strong>'
        + '<span>รับเข้าคลัง นับชิ้น ติดแท็ก และ QA ต้องบันทึกในแอปมือถือ หน้านี้ใช้ดูข้อมูล</span>'
        + '<a href="mobile.html" target="_blank" rel="noopener">เปิดแอปมือถือ</a></div>';
    function place() {
        const admin = role() === "Admin";
        for (const sel of TARGETS) {
            const el = document.querySelector(sel);
            if (!el) continue;
            const existing = sel === "#inboundReceiptPanel" ? el.previousElementSibling : el.querySelector(":scope > .mobile-only-notice");
            const has = existing?.classList?.contains("mobile-only-notice");
            if (admin) { if (has) existing.remove(); continue; }
            if (has) continue;
            if (sel === "#inboundReceiptPanel") el.insertAdjacentHTML("beforebegin", html);
            else el.insertAdjacentHTML("afterbegin", html);
        }
    }
    const style = document.createElement("style");
    style.textContent = ".mobile-only-notice{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:0 0 12px;padding:10px 14px;border:1px solid #f59e0b;border-radius:10px;background:#fffbeb;color:#78350f;font-size:14px}.mobile-only-notice strong{color:#92400e}.mobile-only-notice a{margin-left:auto;color:#0b4ea2;font-weight:700}";
    document.head.appendChild(style);
    document.addEventListener("DOMContentLoaded", place);
    window.addEventListener("load", place);
    document.addEventListener("click", () => setTimeout(place, 0), true);
    setInterval(place, 3000);
    window.MobileOnlyNotice = { place };
})();
