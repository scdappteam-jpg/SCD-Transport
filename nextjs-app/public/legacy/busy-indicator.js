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
        document.body.appendChild(root);
        return root;
    }

    function update() {
        if (active > 0) {
            if (showTimer || (root && root.classList.contains("scd-busy-on"))) return;
            showTimer = setTimeout(function () {
                showTimer = null;
                if (active > 0 && ensureRoot()) root.classList.add("scd-busy-on");
            }, SHOW_AFTER_MS);
        } else {
            clearTimeout(showTimer);
            showTimer = null;
            if (root) root.classList.remove("scd-busy-on");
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

    function begin() {
        var now = Date.now();
        if (now - lastInteraction > INTERACTION_MS && now - loadedAt > PAGE_LOAD_MS) return function () {};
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
            active = Math.max(0, active - 1);
            if (button) releaseButton(button);
            update();
        }
        return finish;
    }

    var originalFetch = window.fetch;
    window.fetch = function () {
        var finish = begin();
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
            return Promise.resolve(promise).then(function (value) { finish(); return value; }, function (error) { finish(); throw error; });
        },
        get active() { return active; }
    };
})();
