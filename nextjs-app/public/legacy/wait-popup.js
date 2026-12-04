// Full-screen "please wait" pop-up for sign-in and PIN change.
// When many people sign in at once a request can take a few seconds; without
// a clear pop-up people tap again or think the app froze.  run() shows the
// pop-up, blocks repeat taps until the work finishes, and always hides it.
(function () {
    let busy = false, timer = null, startedAt = 0;

    function ensure() {
        let root = document.getElementById("scdWaitPopup");
        if (root) return root;
        const style = document.createElement("style");
        style.textContent = `
#scdWaitPopup{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,23,42,.55);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
#scdWaitPopup[hidden]{display:none}
#scdWaitPopup .scd-wait-card{width:min(340px,100%);background:#fff;color:#0f172a;border-radius:16px;padding:24px 22px;text-align:center;box-shadow:0 20px 50px rgba(15,23,42,.3);font-family:inherit}
#scdWaitPopup .scd-wait-spin{width:44px;height:44px;margin:0 auto 14px;border-radius:50%;border:4px solid #e2e8f0;border-top-color:#2563eb;animation:scdWaitSpin .9s linear infinite}
#scdWaitPopup .scd-wait-title{font-size:18px;font-weight:700;margin:0 0 6px}
#scdWaitPopup .scd-wait-detail{font-size:15px;line-height:1.5;color:#475569;margin:0}
#scdWaitPopup .scd-wait-wait{font-size:14px;line-height:1.5;color:#b45309;margin:10px 0 0}
#scdWaitPopup .scd-wait-wait:empty{display:none}
@keyframes scdWaitSpin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#scdWaitPopup .scd-wait-spin{animation-duration:2.4s}}`;
        document.head.appendChild(style);
        root = document.createElement("div");
        root.id = "scdWaitPopup";
        root.hidden = true;
        root.setAttribute("role", "alertdialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-live", "polite");
        root.innerHTML = '<div class="scd-wait-card"><div class="scd-wait-spin" aria-hidden="true"></div><p class="scd-wait-title"></p><p class="scd-wait-detail"></p><p class="scd-wait-wait"></p></div>';
        document.body.appendChild(root);
        return root;
    }

    function show(title, detail) {
        const root = ensure();
        root.querySelector(".scd-wait-title").textContent = title || "กำลังดำเนินการ…";
        root.querySelector(".scd-wait-detail").textContent = detail || "กรุณารอสักครู่ อย่ากดซ้ำหรือปิดหน้านี้";
        root.querySelector(".scd-wait-wait").textContent = "";
        root.hidden = false;
        startedAt = Date.now();
        clearInterval(timer);
        // After a few seconds, say plainly that it is still working.
        timer = setInterval(() => {
            const seconds = Math.round((Date.now() - startedAt) / 1000);
            if (seconds >= 5) root.querySelector(".scd-wait-wait").textContent = `มีคนใช้งานพร้อมกันหลายคน ระบบยังทำงานอยู่ (${seconds} วินาที)`;
        }, 1000);
    }

    function hide() {
        clearInterval(timer);
        timer = null;
        const root = document.getElementById("scdWaitPopup");
        if (root) root.hidden = true;
    }

    async function run(title, detail, work) {
        if (busy) return undefined;
        busy = true;
        show(title, detail);
        try {
            return await work();
        } finally {
            busy = false;
            hide();
        }
    }

    window.SCDWaitPopup = { run, show, hide, isBusy: () => busy };
})();
