/* Admin tab "บัญชีทดสอบ / ฝึก": create practice accounts, list and close them,
 * and print sign-in sheets with a QR code.  Server: src/server/test-accounts.cjs.
 * Uses app.js globals: api, runAction, toast, safeHtml, currentWebUser, applyStaffTab, setStaffTabCount. */
(function () {
    "use strict";
    var ROLES = [
        ["WH_Staff", "พนักงานคลัง WH3", "Inbound · แท็ก/QC · ย้าย Location · Outbound · รูปงาน · ลงเวลา"],
        ["WH3_TeamLeader", "หัวหน้าทีม WH3", "Inbound · แท็ก/QC · ย้าย Location · Outbound · รูปงาน · ลงเวลา"],
        ["Tagging_Staff", "พนักงานติดแท็ก", "แท็ก/QC · รูปงาน · ลงเวลา"],
        ["QA_Inspector", "เจ้าหน้าที่ QC", "แท็ก/QC · รูปงาน · ลงเวลา"],
        ["Check_House", "เจ้าหน้าที่ Check House", "Outbound · แท็ก/QC · รูปงาน · ลงเวลา"],
        ["Team_Transport", "ทีมจัดรถ / Transport", "Inbound · Outbound · รูปงาน · ลงเวลา"],
        ["Driver", "Transport-Driver (คนขับขารับเข้า)", "ลงเวลา · Pickup รับสินค้าเข้า WH3"],
        ["Driver_Warehouse", "Warehouse-Driver (คนขับขาออก)", "ลงเวลา · ขาออก WH3 ไป Terminal"],
        ["Terminal", "พนักงาน Terminal", "Outbound · รูปงาน · ลงเวลา"],
        ["Billing", "บัญชี / Billing", "วางบิล · รูปงาน · ลงเวลา"],
        ["Console_Office", "Console Office", "รูปงาน · ลงเวลา"],
        ["EI_Customer", "ผู้อนุมัติ EI", "Outbound"],
        ["Employee", "พนักงานทั่วไป", "ลงเวลาอย่างเดียว"],
        ["People_Viewer", "ผู้ดูแลทะเบียนบุคลากร", "ลงเวลา · ทะเบียนบุคลากร"]
    ];
    var LABEL = {}, MENUS = {};
    // A Warehouse-group Driver shows as Warehouse-Driver.
    var roleKey = function (a) { return a.role === "Driver" && a.driverGroup === "Warehouse" ? "Driver_Warehouse" : a.role; };
    ROLES.forEach(function (r) { LABEL[r[0]] = r[1]; MENUS[r[0]] = r[2]; });
    var ATTENDANCE_ONLY = { Employee: true, People_Viewer: true };
    var accounts = [];
    var selected = {};
    var lastBatch = null; // {ids, pin} of the batch just created: its PIN is printable until the page reloads.
    var loaded = false;
    var $ = function (s) { return document.querySelector(s); };
    var esc = function (v) { return typeof safeHtml === "function" ? safeHtml(v) : String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };

    function loginUrl(role) {
        var base = location.origin + "/legacy/mobile.html";
        return ATTENDANCE_ONLY[role] ? base : base + "#mobileFieldLogin";
    }

    function fillRoles() {
        var sel = $("#taRole");
        if (!sel || sel.options.length) return;
        sel.innerHTML = ROLES.map(function (r) { return '<option value="' + r[0] + '">' + esc(r[1]) + "</option>"; }).join("");
        sel.value = "WH_Staff";
        hint();
    }

    function hint() {
        var role = $("#taRole").value;
        $("#taRoleHint").textContent = "ในมือถือจะเห็น: " + (MENUS[role] || "-") + " · รหัสที่จะได้: SIT_" + ({ WH_Staff: "WH", WH3_TeamLeader: "WHL", Tagging_Staff: "TAG", QA_Inspector: "QC", Check_House: "CHK", Team_Transport: "TRN", Driver: "DRV", Driver_Warehouse: "WDRV", Terminal: "TML", Billing: "BIL", Console_Office: "CON", EI_Customer: "EI", Employee: "EMP", People_Viewer: "PPL" }[role] || "") + "_01, _02 …";
    }

    function render() {
        var showClosed = $("#taShowClosed").checked;
        var rows = accounts.filter(function (a) { return showClosed || a.status === "Active"; });
        var active = accounts.filter(function (a) { return a.status === "Active"; }).length;
        $("#taSummary").textContent = "บัญชีทดสอบที่ใช้งาน " + active + " บัญชี" + (accounts.length > active ? " · ปิดแล้ว " + (accounts.length - active) : "");
        if (typeof setStaffTabCount === "function") setStaffTabCount("#staffTabCountTest", active);
        if (!rows.length) { $("#taList").innerHTML = '<p class="ta-hint">ยังไม่มีบัญชีทดสอบ สร้างได้จากฟอร์มด้านบน</p>'; updateButtons(); return; }
        $("#taList").innerHTML = '<table><thead><tr><th><span class="sr-only">เลือก</span></th><th>รหัส</th><th>ชื่อ</th><th>บทบาท</th><th>สถานะ</th></tr></thead><tbody>' +
            rows.map(function (a) {
                var off = a.status !== "Active";
                var badge = off ? '<span class="ta-badge off">ปิดแล้ว</span>' : a.fixedPin ? '<span class="ta-badge fixed">PIN ถาวร</span>' : a.firstSignInPending ? '<span class="ta-badge wait">รอเข้าครั้งแรก</span>' : '<span class="ta-badge">ใช้งานแล้ว</span>';
                return '<tr class="' + (off ? "ta-off" : "") + '"><td>' + (off ? "" : '<input type="checkbox" data-ta-id="' + esc(a.id) + '" aria-label="เลือก ' + esc(a.code) + '"' + (selected[a.id] ? " checked" : "") + ">") + "</td><td><code>" + esc(a.code) + "</code></td><td>" + esc(a.name) + "</td><td>" + esc(LABEL[roleKey(a)] || a.role) + "</td><td>" + badge + "</td></tr>";
            }).join("") + "</tbody></table>";
        updateButtons();
    }

    function picked() { return accounts.filter(function (a) { return selected[a.id] && a.status === "Active"; }); }
    function updateButtons() { var n = picked().length; $("#taPrintBtn").disabled = !n; $("#taCloseBtn").disabled = !n; $("#taFixBtn").disabled = !n; $("#taFixBtn").textContent = "ตั้ง PIN ถาวร" + (n ? " · " + n : ""); $("#taPrintBtn").textContent = "พิมพ์ใบเข้าระบบ (QR)" + (n ? " · " + n : ""); $("#taCloseBtn").textContent = "ปิดบัญชีที่เลือก" + (n ? " · " + n : ""); }

    async function load() {
        fillRoles();
        var data = await api("/api/admin/test-accounts", null, "GET");
        accounts = data.accounts || [];
        loaded = true;
        render();
    }

    function sheetHtml(list, pin) {
        var cards = list.map(function (a) {
            var svg = window.QrLite ? window.QrLite.svg(loginUrl(a.role)) : "";
            return '<section class="card"><div class="qr">' + svg + '<p>สแกนเพื่อเปิดหน้าเข้าระบบ</p></div><div class="info">' +
                '<p class="k">รหัสพนักงาน</p><p class="code">' + esc(a.code) + "</p>" +
                '<p class="k">' + (a.fixedPin ? "PIN" : "PIN เริ่มต้น") + "</p>" + '<p class="pin">' + (pin ? esc(pin) : "ตามที่หัวหน้าแจ้ง") + "</p>" +
                '<p class="meta">' + esc(a.name) + "<br>" + esc(LABEL[roleKey(a)] || a.role) + "</p></div>" +
                '<ol><li>สแกน QR แล้วใส่รหัสพนักงานกับ PIN กด "เข้าสู่ระบบ"</li><li>' + (a.fixedPin ? "ใช้ PIN นี้ได้ตลอด ไม่ต้องตั้ง PIN ใหม่ (ห้ามเปลี่ยน PIN เพราะคนอื่นใช้บัญชีนี้ด้วย)" : "ครั้งแรกระบบให้ตั้ง PIN ใหม่ 6 หลัก หลังตั้งแล้ว PIN เริ่มต้นใช้ไม่ได้อีก") + "</li><li>ในมือถือจะเห็น: " + esc(MENUS[a.role] || "-") + "</li></ol>" +
                '<p class="note">บัญชีฝึก: งานที่บันทึกเป็นงานจริง ฝึกเฉพาะงานที่หัวหน้าทีมกำหนด</p><p class="url">' + esc(loginUrl(a.role)) + "</p></section>";
        }).join("");
        return '<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบเข้าระบบบัญชีทดสอบ</title><style>' +
            "@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Kanit,'Noto Sans Thai',Tahoma,sans-serif;color:#152033;line-height:1.5}" +
            ".grid{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.card{border:1.5px solid #0f2747;border-radius:3mm;padding:4mm;break-inside:avoid;height:134mm;display:flex;flex-direction:column;gap:2mm}" +
            ".card>.qr{display:flex;flex-direction:column;align-items:center}.qr svg{width:44mm;height:44mm}.qr p{margin:1mm 0 0;font-size:9pt}" +
            ".info{display:grid;grid-template-columns:auto 1fr;gap:0 3mm;align-items:baseline}.info .k{margin:0;font-size:9pt;color:#4a5568}.code{margin:0;font:600 14pt Menlo,Consolas,monospace}.pin{margin:0;font:600 17pt Menlo,Consolas,monospace;letter-spacing:2px}" +
            ".meta{grid-column:1/-1;margin:1mm 0 0;font-size:10pt}ol{margin:0;padding-left:5mm;font-size:9.5pt}li{margin:.5mm 0}.note{margin:auto 0 0;font-size:8.5pt;color:#4a5568}.url{margin:0;font-size:7.5pt;color:#64748b;word-break:break-all}" +
            ".bar{display:flex;gap:8px;margin-bottom:6mm}@media print{.bar{display:none}}</style></head><body>" +
            '<div class="bar"><button onclick="print()">พิมพ์ / บันทึกเป็น PDF</button></div><div class="grid">' + cards + "</div></body></html>";
    }

    function printSheet(list, pin) {
        var w = window.open("", "_blank");
        if (!w) { toast("เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัปแล้วลองอีกครั้ง"); return; }
        w.document.open(); w.document.write(sheetHtml(list, pin)); w.document.close();
        setTimeout(function () { try { w.focus(); w.print(); } catch (_) { /* the sheet stays open with its own print button */ } }, 300);
    }

    function bind() {
        if (!$("#testAccountPanel")) return;
        fillRoles();
        $("#taRole").addEventListener("change", hint);
        $("#taShowClosed").addEventListener("change", render);
        $("#testAccountRefreshBtn").addEventListener("click", function (e) { runAction(e.currentTarget, load); });
        $("#taList").addEventListener("change", function (e) {
            var box = e.target.closest("[data-ta-id]");
            if (!box) return;
            if (box.checked) selected[box.dataset.taId] = true; else delete selected[box.dataset.taId];
            updateButtons();
        });
        $("#testAccountForm").addEventListener("submit", function (e) {
            e.preventDefault();
            runAction($("#taCreateBtn"), async function () {
                var pin = $("#taPin").value.trim();
                var count = Number($("#taCount").value);
                if (!/^\d{6}$/.test(pin)) throw new Error("PIN เริ่มต้นต้องเป็นตัวเลข 6 หลัก");
                if (!(count >= 1 && count <= 10)) throw new Error("จำนวนบัญชีต้องเป็น 1 ถึง 10");
                var data = await api("/api/admin/test-accounts/create", { role: $("#taRole").value, label: $("#taLabel").value.trim(), count: count, pin: pin, fixedPin: $("#taFixed").checked });
                var made = data.accounts || [];
                lastBatch = { ids: made.map(function (a) { return a.id; }), pin: pin };
                selected = {}; made.forEach(function (a) { selected[a.id] = true; });
                $("#taPin").value = "";
                var box = $("#taResult");
                box.hidden = false;
                box.innerHTML = '<p class="ta-new">สร้างแล้ว ' + made.length + " บัญชี: " + made.map(function (a) { return "<code>" + esc(a.code) + "</code>"; }).join(", ") + ' · ' + ($("#taFixed").checked ? "PIN ถาวรตามที่ใส่ไว้ ไม่ต้องเปลี่ยนตอนเข้าครั้งแรก" : "PIN เริ่มต้นตามที่ใส่ไว้") + '</p><button type="button" id="taPrintNewBtn">พิมพ์ใบเข้าระบบของชุดนี้ (มี PIN)</button>';
                $("#taPrintNewBtn").addEventListener("click", function () { printSheet(made, pin); });
                toast("สร้างบัญชีทดสอบ " + made.length + " บัญชีแล้ว");
                await load();
            });
        });
        $("#taPrintBtn").addEventListener("click", function () {
            var list = picked();
            // The PIN is printed only when every picked account is from the batch just created.
            var pin = lastBatch && list.every(function (a) { return lastBatch.ids.indexOf(a.id) >= 0 && (a.firstSignInPending || a.fixedPin); }) ? lastBatch.pin : "";
            printSheet(list, pin);
        });
        $("#taFixBtn").addEventListener("click", function (e) {
            var list = picked();
            var pin = $("#taFixPin").value.trim();
            if (!list.length) return;
            runAction(e.currentTarget, async function () {
                if (!/^\d{6}$/.test(pin)) throw new Error("PIN ต้องเป็นตัวเลข 6 หลัก");
                if (!window.confirm("ตั้ง PIN ถาวรให้ " + list.length + " บัญชี?\n\n" + list.map(function (a) { return a.code; }).join(", ") + "\n\nPIN เดิมของบัญชีเหล่านี้จะใช้ไม่ได้ และไม่ต้องตั้ง PIN ใหม่ตอนเข้า")) return;
                await api("/api/admin/test-accounts/fixed-pin", { ids: list.map(function (a) { return a.id; }), pin: pin });
                lastBatch = { ids: list.map(function (a) { return a.id; }), pin: pin };
                $("#taFixPin").value = "";
                toast("ตั้ง PIN ถาวรแล้ว " + list.length + " บัญชี");
                await load();
            });
        });
        $("#taCloseBtn").addEventListener("click", function (e) {
            var list = picked();
            if (!list.length) return;
            if (!window.confirm("ปิดบัญชีทดสอบ " + list.length + " บัญชี?\n\n" + list.map(function (a) { return a.code; }).join(", ") + "\n\nบัญชีจะเข้าระบบไม่ได้ ประวัติงานยังอยู่")) return;
            runAction(e.currentTarget, async function () {
                await api("/api/admin/test-accounts/close", { ids: list.map(function (a) { return a.id; }) });
                selected = {};
                toast("ปิดบัญชีทดสอบแล้ว");
                await load();
            });
        });
    }

    window.TestAccounts = { load: function () { if (!loaded) load().catch(function (err) { $("#taSummary").textContent = err.message || "โหลดไม่สำเร็จ"; }); }, reload: load, sheetHtml: sheetHtml, ROLES: ROLES };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})();
