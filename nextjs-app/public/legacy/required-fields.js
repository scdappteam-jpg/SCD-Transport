// ช่องที่ต้องกรอกทั้งระบบ: ขึ้นขอบแดงอัตโนมัติเมื่อยังว่าง และกลับเป็นปกติเมื่อกรอกแล้ว
// ใช้กับช่องที่มี attribute `required` หรือ `data-required`
// `data-required` ไม่บล็อกการส่งฟอร์มของเบราว์เซอร์ (ระบบตรวจเองตอนบันทึกอยู่แล้ว)
// `data-required-alt="idA,idB"` = ถือว่ากรอกแล้วถ้าช่องใดช่องหนึ่งในรายการมีค่า
// `data-required-if="idA"` = ต้องกรอกเฉพาะตอนช่อง idA ถูกติ๊กหรือมีค่า
(function () {
    "use strict";
    if (typeof window === "undefined" || window.__scdRequiredFields) return;
    window.__scdRequiredFields = true;

    var SELECTOR = "input[required],select[required],textarea[required],input[data-required],select[data-required],textarea[data-required]";
    var MISSING = "scd-field-missing";

    function injectStyle() {
        if (document.getElementById("scdRequiredFieldsStyle")) return;
        var style = document.createElement("style");
        style.id = "scdRequiredFieldsStyle";
        style.textContent =
            "." + MISSING + "{border-color:#d92d20!important;box-shadow:inset 0 0 0 1px #d92d20!important;background-color:#fff6f5!important}" +
            "." + MISSING + ":focus{outline:2px solid #d92d20!important;outline-offset:1px}";
        (document.head || document.documentElement).appendChild(style);
    }

    function hasValue(el) {
        if (!el) return false;
        var type = (el.type || "").toLowerCase();
        if (type === "checkbox") return el.checked;
        if (type === "radio") {
            if (!el.name) return el.checked;
            var scope = el.form || document;
            return Array.prototype.some.call(scope.querySelectorAll('input[type="radio"]'), function (r) { return r.name === el.name && r.checked; });
        }
        if (type === "file") return Boolean(el.files && el.files.length);
        var value = String(el.value == null ? "" : el.value).trim();
        if (!value) return false;
        if (el.minLength > 0 && value.length < el.minLength) return false;
        if (el.validity && (el.validity.patternMismatch || el.validity.badInput)) return false;
        return true;
    }

    // รูปถ่ายจากกล้องสด: ช่องไฟล์ถูกซ่อน แล้วมีปุ่ม "ถ่ายรูป" แทน ให้ขอบแดงไปอยู่ที่ปุ่มนั้น
    function livePhotoButton(el) {
        if (!el.hidden || !el.getAttribute || el.getAttribute("data-live-photo") !== "1") return null;
        var box = el.nextElementSibling;
        if (!box || !box.classList || !box.classList.contains("live-photo-box")) return null;
        return box.querySelector("button");
    }

    // data-required-if="idA" = ต้องกรอกเฉพาะตอนช่อง idA ถูกติ๊กหรือมีค่า
    function conditionMet(el) {
        var cond = el.getAttribute("data-required-if");
        if (!cond) return true;
        var other = document.getElementById(cond.trim());
        return Boolean(other) && hasValue(other);
    }

    function isMissing(el) {
        if (el.disabled || el.readOnly) return false;
        if ((el.type || "").toLowerCase() === "hidden") return false;
        if (el.hidden && !livePhotoButton(el)) return false;
        if (!conditionMet(el)) return false;
        if (hasValue(el)) return false;
        var alt = el.getAttribute("data-required-alt");
        if (alt) {
            var ids = alt.split(",");
            for (var i = 0; i < ids.length; i += 1) {
                var other = document.getElementById(ids[i].trim());
                if (other && hasValue(other)) return false;
            }
        }
        return true;
    }


    // หน้าต่าง ๆ มี CSS ของช่องกรอกที่ใช้ !important อยู่แล้ว จึงใส่สีขอบแบบ inline !important ให้ชนะทุกหน้า
    function paint(el, missing) {
        if (!el.style || !el.style.setProperty) return;
        if (missing) {
            el.style.setProperty("border-color", "#d92d20", "important");
            el.style.setProperty("box-shadow", "inset 0 0 0 1px #d92d20", "important");
        } else {
            el.style.removeProperty("border-color");
            el.style.removeProperty("box-shadow");
        }
    }

    function check(el) {
        var missing = isMissing(el);
        if (el.classList.contains(MISSING) !== missing) {
            el.classList.toggle(MISSING, missing);
            paint(el, missing);
        }
        var button = livePhotoButton(el);
        if (button && button.classList.contains(MISSING) !== missing) {
            button.classList.toggle(MISSING, missing);
            paint(button, missing);
        }
        if (missing) {
            if (el.getAttribute("aria-invalid") !== "true") { el.setAttribute("aria-invalid", "true"); el.setAttribute("data-scd-aria", "1"); }
        } else if (el.getAttribute("data-scd-aria")) {
            el.removeAttribute("aria-invalid");
            el.removeAttribute("data-scd-aria");
        }
    }

    function scan() {
        var fields = document.querySelectorAll(SELECTOR);
        for (var i = 0; i < fields.length; i += 1) check(fields[i]);
        // ช่องที่เคยเป็นช่องบังคับแต่ถูกถอดออกแล้ว ให้ล้างขอบแดง
        var stale = document.querySelectorAll("." + MISSING);
        for (var j = 0; j < stale.length; j += 1) {
            if (/^(INPUT|SELECT|TEXTAREA)$/.test(stale[j].tagName) && !stale[j].matches(SELECTOR)) { stale[j].classList.remove(MISSING); paint(stale[j], false); if (stale[j].getAttribute("data-scd-aria")) { stale[j].removeAttribute("aria-invalid"); stale[j].removeAttribute("data-scd-aria"); } }
        }
    }

    var queued = false;
    function schedule() {
        if (queued) return;
        queued = true;
        var run = function () { queued = false; scan(); };
        if (window.requestAnimationFrame) window.requestAnimationFrame(run); else setTimeout(run, 16);
    }

    function start() {
        injectStyle();
        scan();
        ["input", "change", "focusout"].forEach(function (name) {
            document.addEventListener(name, schedule, true);
        });
        document.addEventListener("reset", function () { setTimeout(scan, 0); }, true);
        if (window.MutationObserver) {
            new MutationObserver(schedule).observe(document.documentElement, {
                childList: true, subtree: true, attributes: true,
                attributeFilter: ["required", "data-required", "disabled", "readonly", "hidden", "data-live-photo"]
            });
        }
        // ค่าที่โค้ดเติมให้เอง (ไม่มี event) จะอัปเดตภายใน 1 วินาที
        setInterval(function () { if (!document.hidden) scan(); }, 1000);
    }

    window.ScdRequiredFields = { scan: scan, isMissing: isMissing };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
})();
