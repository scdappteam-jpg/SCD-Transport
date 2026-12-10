// Loading feedback for every wait the user starts.
// Requests begun just after a tap, click, Enter or form submit (and while the page first loads)
// show a top loading bar and a "กำลังโหลด…" note after a short delay, and the pressed button
// gets a spinner and ignores further presses until its requests finish.
// Background polling that the user did not start shows nothing.
(function () {
    if (window.ScdBusy || typeof window.fetch !== "function") return;
    var SHOW_AFTER_MS = 250;       // fast replies never flash the indicator
    var INTERACTION_MS = 1500;     // a request this soon after a press counts as the user's
    var BUTTON_MS = 600;           // a request this soon after a button press belongs to that button
    var PAGE_LOAD_MS = 8000;       // first data load after the page opens
    var GIVE_UP_MS = 90000;        // never leave a button stuck if a request hangs
    // Phone page (<html data-busy-popup="1">): a wait the user started that lasts longer than this shows a
    // pop-up in the middle of the screen, so staff can see the app is working and do not tap again.
    var POPUP_AFTER_MS = 400;
    var SLOW_MS = 5000;            // then say the network may be slow
    var HIDE_OFFER_MS = 20000;     // then offer to hide the pop-up, so nobody is stuck behind it
    var writes = 0;                // active requests that save something (not GET)
    var tracked = 0;               // user actions in progress (ScdBusy.track): their requests count however late they start
    var popupTimer = null, popupTick = null, popupShownAt = 0;
    function popupMode() {
        var html = document.documentElement;
        return Boolean(html && html.getAttribute && html.getAttribute("data-busy-popup") === "1");
    }
    var loadedAt = Date.now();
    var lastInteraction = 0;
    var pressed = null;            // { el, at }
    var active = 0;
    var showTimer = null;
    var root = null;

    var css = "" +
        ".scd-busy-bar{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483646;overflow:hidden;pointer-events:none;opacity:0;transition:opacity .15s}" +
        ".scd-busy-bar::before{content:'';position:absolute;top:0;bottom:0;left:-40%;width:40%;background:#2563eb;animation:scdBusyBar 1.1s ease-in-out infinite}" +
        ".scd-busy-note{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483646;display:flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:rgba(15,23,42,.88);color:#fff;font:600 14px/1.2 system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;box-shadow:0 6px 20px rgba(15,23,42,.25);pointer-events:none;opacity:0;transition:opacity .15s}" +
        ".scd-busy-on .scd-busy-bar,.scd-busy-on .scd-busy-note{opacity:1}" +
        ".scd-busy-spin{display:inline-block;width:1em;height:1em;flex:none;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:-.15em;animation:scdBusySpin .7s linear infinite}" +
        ".scd-busy{pointer-events:none!important;cursor:progress!important;opacity:.75}" +
        ".scd-busy>.scd-busy-spin{margin-left:.45em}" +
        ".scd-busy-pop{position:fixed;inset:0;z-index:2147483645;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(15,23,42,.45)}" +
        ".scd-busy-pop-on .scd-busy-pop{display:flex}.scd-busy-pop-on .scd-busy-note,.scd-busy-asking .scd-busy-note{display:none}" +
        ".scd-busy-pop-card{width:min(320px,100%);box-sizing:border-box;background:#fff;color:#0f172a;border-radius:16px;padding:22px 20px;text-align:center;box-shadow:0 20px 50px rgba(15,23,42,.3);font-family:inherit}" +
        ".scd-busy-pop-card .scd-busy-spin{width:40px;height:40px;border-width:4px;color:#2563eb;margin:0 auto 12px;display:block}" +
        ".scd-busy-pop-title{margin:0 0 4px;font-size:18px;font-weight:700;line-height:1.5}" +
        ".scd-busy-pop-detail{margin:0;font-size:15px;line-height:1.6;color:#475569}" +
        ".scd-busy-pop-slow{margin:10px 0 0;font-size:14px;line-height:1.6;color:#b45309}.scd-busy-pop-slow:empty{display:none}" +
        ".scd-busy-pop-hide{margin-top:12px;min-height:44px;padding:0 18px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#334155;font:inherit}" +
        "@keyframes scdBusyBar{0%{left:-40%}100%{left:100%}}" +
        "@keyframes scdBusySpin{to{transform:rotate(360deg)}}" +
        "@media (prefers-reduced-motion:reduce){.scd-busy-bar::before{animation:none;left:0;width:100%;opacity:.6}.scd-busy-spin{animation-duration:2s}}";

    function ensureRoot() {
        if (root || !document.body) return root;
        var style = document.createElement("style");
        style.textContent = css;
        document.head.appendChild(style);
        root = document.createElement("div");
        root.className = "scd-busy-root";
        root.innerHTML = '<div class="scd-busy-bar"></div><div class="scd-busy-note" role="status" aria-live="polite"><span class="scd-busy-spin" aria-hidden="true"></span><span>กำลังโหลด…</span></div>';
        if (popupMode()) {
            var pop = document.createElement("div");
            pop.className = "scd-busy-pop";
            pop.setAttribute("role", "alertdialog");
            pop.setAttribute("aria-modal", "true");
            pop.setAttribute("aria-live", "polite");
            pop.innerHTML = '<div class="scd-busy-pop-card"><span class="scd-busy-spin" aria-hidden="true"></span><p class="scd-busy-pop-title">กำลังโหลด…</p>' +
                '<p class="scd-busy-pop-detail">กรุณารอสักครู่ อย่ากดซ้ำหรือปิดหน้านี้</p><p class="scd-busy-pop-slow"></p>' +
                '<button type="button" class="scd-busy-pop-hide" hidden>ซ่อนหน้าต่างนี้ (ระบบยังทำงานต่อ)</button></div>';
            root.appendChild(pop);
            var hideBtn = pop.querySelector(".scd-busy-pop-hide");
            if (hideBtn) hideBtn.addEventListener("click", function (event) { event.stopPropagation(); hidePopup(true); });
        }
        document.body.appendChild(root);
        return root;
    }

    function popupText(selector, text) {
        var el = root && root.querySelector && root.querySelector(selector);
        if (el && el.textContent !== text) el.textContent = text;
        return el;
    }
    // Another full-screen wait (sign-in / PIN) already says the same thing.
    function otherWaitOpen() {
        var other = document.getElementById && document.getElementById("scdWaitPopup");
        return Boolean(other && !other.hidden);
    }
    // An action that stops to ask the person (the "ยืนยัน?" sheet) is not a wait: the pop-up steps aside
    // so the question can be answered, and comes back if the action still has work to do after it.
    function askingUser() {
        return Boolean(document.querySelector && document.querySelector("#confirmSheet:not([hidden]),[data-asks-user]:not([hidden])"));
    }
    var dismissed = false, popupOn = false, asked = false;
    function showPopup() {
        popupTimer = null;
        if (active <= 0 || dismissed || otherWaitOpen() || !ensureRoot()) return;
        popupOn = true;
        popupShownAt = Date.now();
        asked = false;
        refreshPopup();
        clearInterval(popupTick);
        popupTick = setInterval(refreshPopup, 250);
    }
    function refreshPopup() {
        if (!root) return;
        var asking = askingUser();
        if (asking) asked = true;
        else if (asked) { asked = false; popupShownAt = Date.now(); } // count the wait again from the answer
        if (root.classList.contains("scd-busy-pop-on") === asking) root.classList.toggle("scd-busy-pop-on", !asking);
        // The small note at the bottom would sit on the sheet's buttons.
        if (root.classList.contains("scd-busy-asking") !== asking) root.classList.toggle("scd-busy-asking", asking);
        var waited = Date.now() - popupShownAt;
        popupText(".scd-busy-pop-title", writes > 0 ? "กำลังบันทึก…" : "กำลังโหลด…");
        popupText(".scd-busy-pop-slow", waited >= SLOW_MS ? "รอมาแล้ว " + Math.round(waited / 1000) + " วินาที ระบบยังทำงานอยู่ อินเทอร์เน็ตอาจช้า" : "");
        var hideBtn = root && root.querySelector && root.querySelector(".scd-busy-pop-hide");
        if (hideBtn) hideBtn.hidden = waited < HIDE_OFFER_MS;
    }
    function hidePopup(byUser) {
        if (popupTimer) clearTimeout(popupTimer);
        popupTimer = null;
        if (popupTick) clearInterval(popupTick);
        popupTick = null;
        if (byUser) dismissed = true;
        popupOn = false;
        if (root) { root.classList.remove("scd-busy-pop-on"); root.classList.remove("scd-busy-asking"); }
    }

    function update() {
        if (active > 0) {
            if (popupMode() && !popupTimer && !dismissed && !popupOn) popupTimer = setTimeout(showPopup, POPUP_AFTER_MS);
            if (showTimer || (root && root.classList.contains("scd-busy-on"))) return;
            showTimer = setTimeout(function () {
                showTimer = null;
                if (active > 0 && ensureRoot()) root.classList.add("scd-busy-on");
            }, SHOW_AFTER_MS);
        } else {
            clearTimeout(showTimer);
            showTimer = null;
            if (root) root.classList.remove("scd-busy-on");
            hidePopup(false);
            dismissed = false;
        }
    }

    function markButton(el) {
        var count = Number(el.dataset.scdBusyCount || 0) + 1;
        el.dataset.scdBusyCount = String(count);
        if (count > 1) return;
        el.classList.add("scd-busy");
        el.setAttribute("aria-busy", "true");
        var spin = document.createElement("span");
        spin.className = "scd-busy-spin";
        spin.setAttribute("aria-hidden", "true");
        if (el.tagName !== "INPUT") el.appendChild(spin);
    }

    function releaseButton(el) {
        var count = Math.max(0, Number(el.dataset.scdBusyCount || 0) - 1);
        el.dataset.scdBusyCount = String(count);
        if (count > 0) return;
        delete el.dataset.scdBusyCount;
        el.classList.remove("scd-busy");
        el.removeAttribute("aria-busy");
        var spins = el.querySelectorAll(":scope>.scd-busy-spin");
        for (var i = 0; i < spins.length; i++) spins[i].remove();
    }

    function pressTarget(target) {
        if (!target || !target.closest) return null;
        return target.closest('button,input[type="submit"],input[type="button"],[role="button"],a.btn,a[class*="button"]');
    }

    function noteInteraction(event) {
        lastInteraction = Date.now();
        var el = event.type === "submit" ? (event.submitter || null) : pressTarget(event.target);
        if (el) {
            // A press on a button that is still waiting is ignored, so nothing is sent twice.
            if (el.classList.contains("scd-busy")) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            pressed = { el: el, at: lastInteraction };
        }
    }
    document.addEventListener("click", noteInteraction, true);
    document.addEventListener("submit", noteInteraction, true);
    document.addEventListener("change", function () { lastInteraction = Date.now(); }, true);
    document.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") noteInteraction(event);
    }, true);

    function begin(isWrite) {
        var now = Date.now();
        // A request belongs to the user when it starts soon after a press, during the first page load, or
        // inside a tracked action (photos are shrunk first, so the upload can start seconds after the tap).
        if (now - lastInteraction > INTERACTION_MS && now - loadedAt > PAGE_LOAD_MS && tracked <= 0) return function () {};
        if (isWrite) writes++;
        var button = pressed && now - pressed.at <= BUTTON_MS && pressed.el.isConnected ? pressed.el : null;
        active++;
        if (button) markButton(button);
        update();
        var done = false;
        var giveUp = setTimeout(finish, GIVE_UP_MS);
        function finish() {
            if (done) return;
            done = true;
            clearTimeout(giveUp);
            if (isWrite) writes = Math.max(0, writes - 1);
            active = Math.max(0, active - 1);
            if (button) releaseButton(button);
            update();
        }
        return finish;
    }

    var originalFetch = window.fetch;
    window.fetch = function (input, init) {
        var method = String((init && init.method) || (input && typeof input === "object" && input.method) || "GET").toUpperCase();
        var finish = begin(method !== "GET" && method !== "HEAD");
        var result;
        try {
            result = originalFetch.apply(this, arguments);
        } catch (error) {
            finish();
            throw error;
        }
        return Promise.resolve(result).then(function (response) { finish(); return response; }, function (error) { finish(); throw error; });
    };

    window.ScdBusy = {
        // For waits that are not network requests (for example reading a large file): ScdBusy.track(promise).
        track: function (promise) {
            lastInteraction = Date.now();
            var finish = begin();
            tracked++;
            var end = function () { tracked = Math.max(0, tracked - 1); finish(); };
            return Promise.resolve(promise).then(function (value) { end(); return value; }, function (error) { end(); throw error; });
        },
        // Run a user action (an async function) as one wait from the tap to the end, photo work included.
        run: function (task) {
            lastInteraction = Date.now();
            var p;
            try { p = task(); } catch (error) { p = Promise.reject(error); }
            return this.track(p);
        },
        get active() { return active; }
    };
})();
