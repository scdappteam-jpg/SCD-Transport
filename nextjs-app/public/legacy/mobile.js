const storedMobileUserProfile = (() => {
    try { return JSON.parse(localStorage.getItem("smartLogisticsMobileUserProfile") || "null"); } catch (_) { return null; }
})();

const state = {
    dashboard: null,
    users: storedMobileUserProfile?.id ? [ storedMobileUserProfile ] : [],
    currentUserId: localStorage.getItem("smartLogisticsMobileUser") || "u_driver_01",
    lang: localStorage.getItem("smartLogisticsLang") || "th",
    pickupStartTime: null,
    cargoLoaded: false,
    simulatedPickupEvidenceHouse: "",
    outboundUnlockedHouse: "",
    outboundReturnMode: false,
    pickupUnlockedSelection: "",
    inboundUnlockedHouse: "",
    billingUnlockedHouse: ""
};

const $ = selector => document.querySelector(selector);

const $$ = selector => Array.from(document.querySelectorAll(selector));

const AUTH_CONFIG = window.SCD_AUTH_CONFIG || {
    defaultPassword: "1234",
    userPasswords: {},
    companyName: "S.C.D.TRANSPORT Co., LTD"
};

const MOBILE_AUTH_KEY = "scdTransportMobileAuth";
const MOBILE_SESSION_TOKEN_KEY = "scdTransportMobileSession";
const ATTENDANCE_DEVICE_TOKEN_KEY = "scdAttendanceDeviceToken";

const configuredApiBase = window.SMART_LOGISTICS_API_BASE || "";

const API_BASE = configuredApiBase || "";

// Keep direct calls on older mobile tabs authenticated as well.  New code
// should still prefer api(), but this prevents a partial login migration from
// breaking operational screens that use fetch() directly.
const nativeMobileFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
    const requestUrl = typeof input === "string" ? input : input?.url || "";
    const apiPrefix = API_BASE ? `${API_BASE}/api/` : "/api/";
    if (!requestUrl.startsWith(apiPrefix)) return nativeMobileFetch(input, init);
    const token = localStorage.getItem(MOBILE_SESSION_TOKEN_KEY);
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
    const deviceToken = localStorage.getItem(ATTENDANCE_DEVICE_TOKEN_KEY);
    if (deviceToken && !headers.has("X-SCD-Device-Token")) headers.set("X-SCD-Device-Token", deviceToken);
    // Warehouse field writes are accepted only from the mobile app (see mobile-only.cjs).
    headers.set("X-SCD-Client", "mobile");
    return nativeMobileFetch(input, { ...init, headers });
};

const i18nOriginalText = new WeakMap;

// Thai labels for job statuses (same wording as STATUS_META in app.js).
const JOB_STATUS_TH = {"Pending": "รอดำเนินการ", "Assigned": "จ่ายงานแล้ว", "ArrivedAtPickup": "รถถึงจุดรับแล้ว", "Loading": "กำลังรับ/โหลดสินค้า", "PickedUp": "รับสินค้าแล้ว", "ReturningWH3": "สินค้าอยู่ระหว่างกลับ WH3", "AwaitingReleaseDocument": "รอใบตรวจปล่อย", "WaitingForDock": "รอเข้าล็อก", "ReceivedAtWH3": "WH3 รับสินค้าแล้ว", "Pickup": "กำลังรับสินค้า", "PickupStarted": "กำลังรับสินค้า", "CargoLoaded": "ขึ้นสินค้าแล้ว", "Delivered": "ส่งถึงคลัง", "DocumentChecked": "เอกสารผ่าน", "PendingEI": "รอ EI อนุมัติ", "InboundOpened": "เปิดรับเข้า", "HouseIdentified": "สแกน House แล้ว", "Inbound": "รับเข้าคลัง", "Stored": "เก็บเข้าคลังแล้ว", "ReadyForTerminal": "พร้อมส่ง Terminal", "PlanReceived": "รับ Plan Load แล้ว", "ManualExtraEntered": "บันทึกงานเสริม", "PendingCSApproval": "รอ CS อนุมัติ", "ConfirmedByPlan": "ยืนยันโดย Plan", "ManualExtraApproved": "งานเสริมอนุมัติแล้ว", "DocumentReady": "เอกสาร WH3 พร้อม", "BookingRequested": "ส่งคำขอจองรถ", "TerminalConfirmed": "Terminal ยืนยันแล้ว", "LoadedFromWH3": "ออกจาก WH3 แล้ว", "VehicleQueued": "รถเข้าคิว Terminal", "ArrivedAtTerminal": "ถึง Terminal", "UnloadingStarted": "เริ่มลงสินค้า", "UnloadingCompleted": "ลงสินค้าเสร็จ", "OutboundLocated": "กำลังจัดออก", "OutboundPicking": "กำลังหยิบสินค้า", "EIApproved": "แนบเอกสาร EI เซ็นแล้ว", "AOTQueueBooked": "รอคิว AOT", "AOTQueueApproved": "AOT อนุมัติแล้ว", "GoodsLoaded": "โหลดสินค้าแล้ว", "TerminalArrived": "ถึง Terminal", "WeighingCompleted": "ชั่งน้ำหนักแล้ว", "DimensionCompleted": "วัด Dimension แล้ว", "WeightDimensionRecorded": "ชั่ง/วัดแล้ว", "XRayPassed": "ผ่าน X-Ray", "XRayHold": "X-Ray กักตรวจ", "ReXRayRequired": "ต้อง X-Ray ซ้ำ", "PackingConsolidation": "รวมสินค้า", "LoadingCompleted": "Loading เสร็จ", "LoadingDetailCompleted": "Loading Detail ครบ", "LoadingReady": "พร้อมโหลดขึ้นเครื่อง", "Completed": "เสร็จสิ้น", "PendingBillingReview": "รอตรวจเอกสารบิล", "BillingReviewed": "ตรวจบิลแล้ว", "ReadyForBilling": "พร้อมวางบิล", "InvoiceDrafted": "ร่าง Invoice", "InvoiceSent": "ส่ง Invoice แล้ว", "Billed": "วางบิลแล้ว", "Returned": "คืนสินค้าแล้ว", "ReturnInProgress": "กำลังคืนสินค้า", "Cancelled": "ยกเลิกแล้ว"};

function jobStatusTh(status) {
    return JOB_STATUS_TH[status] || status || "-";
}

// The job status stays "opened for receiving" through tag, QC and put-away (those steps do not change it),
// so a list label built from status alone lags behind the warehouse. Show the furthest WH3 step done.
function jobProgressTh(job) {
    if (!job) return "-";
    const inWh3 = job.arrivedWh3At && !job.inboundClosedAt && !job.outboundPickedAt && !["Cancelled", "Billed", "InvoiceSent"].includes(job.status);
    if (inWh3) {
        // Order: tag → put away → QC at the Location → close.
        const located = Boolean(job.warehouseLocation || job.locationId);
        if (located && job.qaVerified === true) return "QC ผ่านแล้ว รอปิดรับเข้า";
        if (located) return "เก็บเข้า Location แล้ว รอ QC";
        if (job.tagInspection || job.qaVerified === true) return "ติดแท็กแล้ว รอเก็บเข้า Location";
    }
    return jobStatusTh(job.status);
}

function localizeText(text) {
    if (!text || !text.includes(" / ")) return text;
    const splitAt = text.indexOf(" / ");
    const left = text.slice(0, splitAt);
    const right = text.slice(splitAt + 3);
    const leftHasThai = /[\u0E00-\u0E7F]/.test(left);
    const rightHasThai = /[\u0E00-\u0E7F]/.test(right);
    if (state.lang === "th") return leftHasThai || !rightHasThai ? left : right;
    return !leftHasThai || rightHasThai ? left : right;
}

function applyLanguage(root = document.body) {
    if (!root) return;
    document.documentElement.lang = state.lang === "en" ? "en" : "th";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest("[data-no-i18n]") || [ "SCRIPT", "STYLE", "TEXTAREA" ].includes(parent.tagName)) return NodeFilter.FILTER_REJECT;
            return node.nodeValue.includes(" / ") || i18nOriginalText.has(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
        if (!i18nOriginalText.has(node)) i18nOriginalText.set(node, node.nodeValue);
        node.nodeValue = localizeText(i18nOriginalText.get(node));
    });
    $$("[placeholder], [title], [aria-label]").forEach(element => {
        [ "placeholder", "title", "aria-label" ].forEach(attr => {
            if (!element.hasAttribute(attr)) return;
            const key = `i18nOriginal${attr.replace(/-./g, match => match[1].toUpperCase())}`;
            if (!element.dataset[key]) element.dataset[key] = element.getAttribute(attr);
            element.setAttribute(attr, localizeText(element.dataset[key]));
        });
    });
    const toggle = $("#mobileLanguageToggle");
    if (toggle) toggle.textContent = state.lang === "en" ? "EN" : "TH";
    if (typeof renderMobileHeaderUser === "function") renderMobileHeaderUser();
}

function isMobileAuthenticated() {
    return localStorage.getItem(MOBILE_AUTH_KEY) === "ok";
}

function attendanceEntryRequested() {
    const params = new URLSearchParams(location.search);
    return params.get("view") === "attendance" || params.get("verified") === "device";
}

function openRequestedMobileView() {
    if (!isMobileAuthenticated()) return false;
    const tabs = allowedMobileTabs(currentUser()?.role);
    const attendance = attendanceEntryRequested() || (tabs.length === 1 && tabs[0] === "attendance");
    document.body.classList.toggle("attendance-entry", attendance);
    const brandTitle = document.querySelector(".mh-name strong");
    const brandSubtitle = document.querySelector(".mh-name span");
    if (brandTitle) brandTitle.textContent = "S.C.D.TRANSPORT";
    if (brandSubtitle) brandSubtitle.textContent = attendance ? "ลงเวลาพนักงาน · Attendance" : "Field Operation · งานภาคสนาม";
    if (!attendance) return driverCheckinFirst() || qualityFirst();
    if (typeof showMnav === "function") showMnav("work");
    if (typeof showTab === "function") showTab("attendance");
    return true;
}

// Tag and QC accounts only do tagging/QC, so they open straight on the Tag/QC screen with their
// waiting list (Home only shows a queue summary, and staff could not find the QC work from it).
function qualityFirst() {
    if (![ "QA_Inspector", "Tagging_Staff" ].includes(currentUser()?.role)) return false;
    if (!qualityFirst.shown) {
        qualityFirst.shown = true;
        if (typeof showMnav === "function") showMnav("work");
        if (typeof showTab === "function") showTab("quality");
        setTimeout(() => document.getElementById("tab-quality")?.scrollIntoView({ block: "start" }), 300);
    }
    return true;
}

// Drivers start every visit on the work screen at check-in. Later page refreshes keep them there
// (instead of sending them to Home) until they pick another screen from the bottom menu themselves.
function driverCheckinFirst() {
    if (currentUser()?.role !== "Driver" || driverCheckinFirst.userMoved) return false;
    if (!driverCheckinFirst.shown) {
        driverCheckinFirst.shown = true;
        if (typeof showMnav === "function") showMnav("work");
        if (typeof showTab === "function") showTab("attendance");
    }
    return true;
}
document.addEventListener("click", event => {
    if (event.target?.closest?.("[data-mnav]")) driverCheckinFirst.userMoved = true;
}, true);

function passwordForUser(userId) {
    return AUTH_CONFIG.userPasswords?.[userId] || AUTH_CONFIG.defaultPassword || "1234";
}

function renderMobileHeaderUser() {
    const headerUser = $("#mobileHeaderUser");
    if (!headerUser) return;
    const user = isMobileAuthenticated() ? mobileUsers().find(item => item.id === state.currentUserId) : null;
    headerUser.hidden = !user;
    headerUser.replaceChildren();
    if (!user) return;
    const name = document.createElement("b");
    name.className = "mh-user-name";
    name.textContent = localizeText(String(user.name || user.code || user.id));
    const role = document.createElement("small");
    role.className = "mh-user-role";
    role.textContent = String(user.role || "").replace(/^QA_Inspector$/, "QC_Inspector").replace(/_/g, " ");
    headerUser.append(name, role);
    headerUser.title = `${user.name || user.id} · ${role.textContent}`;
}

function renderMobileAuthState() {
    const auth = isMobileAuthenticated();
    if (!auth) {
        document.body.classList.remove("attendance-entry");
        delete document.body.dataset.mnav;
    }
    document.documentElement.classList.remove("mobile-auth-pending");
    window.SCDTestUserMode?.render({users:state.users,userId:state.currentUserId,authenticated:auth,
        isAdmin:auth&&currentUser()?.role==='Admin',adminToken:localStorage.getItem(MOBILE_SESSION_TOKEN_KEY),onSwitch:establishMobileLogin});
    document.body.classList.toggle("mobile-locked", !auth);
    const loginCard = document.querySelector(".login-card");
    if (loginCard) loginCard.hidden = auth;
    const logout = $("#mobileLogoutBtn");
    const headerLogout = $("#mobileHeaderLogoutBtn");
    const attendanceLogout = $("#attendanceLogoutBtn");
    const password = $("#mobileLoginPassword");
    if (logout) logout.hidden = !auth;
    if (headerLogout) headerLogout.hidden = !auth;
    if (attendanceLogout) attendanceLogout.hidden = !auth;
    renderMobileHeaderUser();
    if (password && !auth) password.value = "";
    if (auth && typeof showMnav === "function" && !document.body.dataset.mnav) {
        setTimeout(() => {
            if (!openRequestedMobileView()) showMnav("home");
        }, 250);
    }
}

function quickMobileLogin(userId) {
    const sel = document.getElementById("mobileUserSelect");
    const pw = document.getElementById("mobileLoginPassword");
    const user = mobileUsers().find(item => item.id === userId);
    if (sel) sel.value = user?.code || userId;
    if (pw) pw.value = "1234";
    submitMobileLogin();
}

let pendingMobileCredential = null;

// Field sign-in is its own screen, like check-in: the portal shows only the two cards, and the
// "งานภาคสนาม" card opens a sign-in screen (#mobileFieldLogin) with a way back. Most staff only check in,
// and a form under the cards confused them. The phone's back button also returns to the cards.
let fieldLoginFromPortal = false;
function showMobileFieldLoginScreen(open, focus) {
    const form = $("#mobileFieldLogin"), hub = document.querySelector(".employee-mobile-hub");
    if (!form || !hub || $("#mobileFirstCredential:not([hidden])")) return;
    form.toggleAttribute("hidden", !open);
    hub.toggleAttribute("hidden", open);
    document.body.classList.toggle("field-login-screen", open);
    window.scrollTo(0, 0);
    if (open && focus) setTimeout(() => $("#mobileUserSelect")?.focus(), 200);
}
function openMobileFieldLogin(focus) {
    if (location.hash !== "#mobileFieldLogin") history.replaceState(null, "", "#mobileFieldLogin");
    showMobileFieldLoginScreen(true, focus);
}

function setupMobileFieldLoginToggle() {
    const toggle = $("#mobileFieldLoginToggle");
    if (!toggle || toggle.dataset.ready) return;
    toggle.dataset.ready = "1";
    toggle.addEventListener("click", () => { fieldLoginFromPortal = true; }); // the link itself changes the hash
    $("#mobileFieldLoginBack")?.addEventListener("click", event => {
        event.preventDefault();
        if (fieldLoginFromPortal) history.back();
        else { history.replaceState(null, "", location.pathname + location.search); showMobileFieldLoginScreen(false); }
    });
    window.addEventListener("hashchange", () => showMobileFieldLoginScreen(location.hash === "#mobileFieldLogin", true));
    // Links that already point at the sign-in screen open it straight away.
    if (location.hash === "#mobileFieldLogin") showMobileFieldLoginScreen(true, false);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupMobileFieldLoginToggle);
else setupMobileFieldLoginToggle();

// "ใช่คุณหรือไม่" after a right password/PIN: show code, name, nickname and
// position. Resolves true on "ใช่ ฉันเอง"; on "ไม่ใช่ฉัน" the server ends the
// session (/api/auth/not-me), the form is cleared and it resolves false.
function confirmMobileIdentity(data) {
    const modal = $("#mobileIdentityModal");
    if (!modal) return Promise.resolve(true);
    const who = data.identity || { code: data.user?.code || "", name: data.user?.name || "", nickname: data.user?.nickname || "" };
    const job = [ who.position, who.department ].filter(Boolean).join(" · ");
    const card = $("#mobileIdentityCard");
    card.replaceChildren();
    const row = (label, value, cls) => {
        if (!value) return;
        const dt = document.createElement("dt"), dd = document.createElement("dd");
        dt.textContent = label; dd.textContent = value; if (cls) dd.className = cls;
        card.append(dt, dd);
    };
    row("รหัสพนักงาน", who.code || "-", "id-code");
    row("ชื่อ-นามสกุล", who.name || "-", "id-name");
    row("ชื่อเล่น", who.nickname);
    row("ตำแหน่ง", job);
    const yes = $("#mobileIdentityYes"), no = $("#mobileIdentityNo");
    // The busy pop-up of the sign-in must not cover this question.
    window.SCDWaitPopup?.hide?.();
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    yes.focus();
    return new Promise(resolve => {
        const close = () => { modal.classList.remove("show"); modal.setAttribute("aria-hidden", "true"); yes.onclick = null; no.onclick = null; };
        yes.onclick = () => { close(); window.SCDWaitPopup?.show?.("กำลังเข้าสู่ระบบ…"); resolve(true); };
        no.onclick = async () => {
            no.disabled = true; no.textContent = "กำลังยกเลิก…";
            try {
                const res = await mobileFetch(apiUrl("/api/auth/not-me"), { method: "POST", headers: { Authorization: `Bearer ${data.token}` } });
                if (!res.ok && res.status !== 401) throw new Error((await res.json().catch(() => ({}))).error || "ยกเลิกไม่สำเร็จ กรุณากดอีกครั้ง");
            } catch (error) {
                no.disabled = false; no.textContent = "ไม่ใช่ฉัน · กรอกรหัสใหม่";
                toast(error.message || "ยกเลิกไม่สำเร็จ");
                return;
            }
            no.disabled = false; no.textContent = "ไม่ใช่ฉัน · กรอกรหัสใหม่";
            close();
            localStorage.removeItem(MOBILE_SESSION_TOKEN_KEY);
            if ($("#mobileUserSelect")) $("#mobileUserSelect").value = "";
            if ($("#mobileLoginPassword")) $("#mobileLoginPassword").value = "";
            $("#mobileLoginStatus").textContent = "ยกเลิกแล้ว ยังไม่ได้เข้าระบบ กรอกรหัสพนักงานของตัวเองให้ถูก แล้วใส่ PIN อีกครั้ง";
            $("#mobileUserSelect")?.focus();
            resolve(false);
        };
    });
}

function requestMobileCredentialChange(data, fallbackUserId) {
    pendingMobileCredential = { token: data.token, userId: data.user?.id || fallbackUserId };
    localStorage.setItem(MOBILE_SESSION_TOKEN_KEY, data.token);
    document.querySelector(".employee-mobile-hub")?.setAttribute("hidden", "");
    $("#mobileFieldLogin")?.setAttribute("hidden", "");
    $("#mobileFirstCredential")?.removeAttribute("hidden");
    $("#mobileNewCredential")?.focus();
}

// Sign-in and PIN change show a full-screen waiting pop-up (wait-popup.js)
// so people do not tap again while many others sign in at the same time.
function withBusyOverlay(title, work) {
    return window.SCDWaitPopup ? window.SCDWaitPopup.run(title, "กรุณารอสักครู่ อย่ากดซ้ำหรือปิดหน้านี้", work) : work();
}

function saveMobileCredential() {
    return withBusyOverlay("กำลังบันทึก PIN ใหม่…", saveMobileCredentialNow);
}

async function saveMobileCredentialNow() {
    const nextCredential = $("#mobileNewCredential")?.value.trim() || "";
    const confirmation = $("#mobileConfirmCredential")?.value.trim() || "";
    const status = $("#mobileCredentialStatus");
    if (!/^\d{6}$/.test(nextCredential)) return status.textContent = "PIN ต้องเป็นตัวเลข 6 หลัก";
    if (nextCredential !== confirmation) return status.textContent = "PIN ทั้งสองช่องไม่ตรงกัน";
    if (!pendingMobileCredential?.token) return status.textContent = "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่";
    status.textContent = "กำลังบันทึกรหัสเดียวสำหรับทุกระบบ...";
    try {
        const response = await mobileFetch(apiUrl("/api/auth/change-password"), {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${pendingMobileCredential.token}` },
            body: JSON.stringify({ password: nextCredential })
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "บันทึก PIN ไม่สำเร็จ");
        const { userId, token } = pendingMobileCredential;
        pendingMobileCredential = null;
        await establishMobileLogin(userId, token);
    } catch (error) {
        status.textContent = error.message || "บันทึก PIN ไม่สำเร็จ";
    }
}

async function establishMobileLogin(userId, token = "") {
    state.currentUserId = userId;
    localStorage.setItem("smartLogisticsMobileUser", state.currentUserId);
    localStorage.setItem(MOBILE_AUTH_KEY, "ok");
    if (token) localStorage.setItem(MOBILE_SESSION_TOKEN_KEY, token);
    else localStorage.removeItem(MOBILE_SESSION_TOKEN_KEY);
    state.pickupUnlockedSelection = "";
    state.inboundUnlockedHouse = "";
    state.outboundUnlockedHouse = "";
    state.billingUnlockedHouse = "";
    await refresh();
    renderMobileAuthState();
    render();
    toast("เข้าสู่ระบบแล้ว / Logged in");
}

function submitMobileLogin() {
    return withBusyOverlay("กำลังเข้าสู่ระบบ…", submitMobileLoginNow);
}

async function submitMobileLoginNow() {
    const login = $("#mobileUserSelect")?.value.trim() || "";
    const password = $("#mobileLoginPassword")?.value.trim();
    if (!login) {
        $("#mobileLoginStatus").textContent = "กรุณากรอกรหัสพนักงาน";
        $("#mobileUserSelect")?.focus();
        return;
    }
    const loginKey = login.toUpperCase();
    const matchedUser = mobileUsers().find(user => user.id === login || String(user.code || "").toUpperCase() === loginKey || (user.loginAliases || []).some(alias => String(alias || "").toUpperCase() === loginKey));
    const userId = matchedUser?.id || login;
    $("#mobileLoginStatus").textContent = "กำลังตรวจสอบรหัสผ่าน...";
    try {
        if (window.SCDTestUserMode?.available()) {
            if (!matchedUser) throw new Error("ไม่พบรหัสพนักงานนี้");
            const data = await window.SCDTestUserMode.switchUser(userId);
            await establishMobileLogin(data.user?.id || matchedUser?.id || userId, data.token);
            return;
        }
        const res = await mobileFetch(apiUrl("/api/auth/login"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId, password })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.token) {
            // Right password: ask "is this you?" first. "Not me" ends the session.
            if (!(await confirmMobileIdentity(data))) return;
            if (data.user?.mustChangePassword || data.user?.mustChangePin) {
                requestMobileCredentialChange(data, userId);
                return;
            }
            await establishMobileLogin(data.user?.id || userId, data.token);
            return;
        }
        if (data.code === "SERVER_AUTH_NOT_CONFIGURED") {
            if (password !== passwordForUser(userId)) throw new Error("รหัสผ่านไม่ถูกต้อง");
            await establishMobileLogin(userId);
            return;
        }
        throw new Error(data.error || "เข้าสู่ระบบไม่สำเร็จ");
    } catch (error) {
        $("#mobileLoginStatus").textContent = error.message || "เข้าสู่ระบบไม่สำเร็จ";
        $("#mobileLoginPassword")?.focus();
    }
}

function apiUrl(path) {
    return `${API_BASE}${path}`;
}

function assetUrl(path) {
    if (!path) return "";
    return path.startsWith("http") ? path : `${API_BASE}${path}`;
}

// Mobile networks and a cold Render instance can leave a fetch pending long
// enough that a driver sees a permanent "saving" button.  Bound every mobile
// API request and let the caller restore its controls in `finally` instead.
// The server-side actions are idempotent/recovered below where applicable.
// Writes can take longer than a cold-start read because the API persists the
// operational event and refreshes the consolidated job state.  Keep the
// client waiting long enough to receive that authoritative response; a short
// timeout previously showed a false failure even though the write succeeded.
async function mobileFetch(url, options = {}, timeoutMs = 45000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
        if (error?.name === "AbortError") {
            throw new Error("คำขอใช้เวลานานเกิน 45 วินาที กรุณาตรวจสอบสถานะแล้วลองอีกครั้ง");
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

function mobileSessionHeaders() {
    const token = localStorage.getItem(MOBILE_SESSION_TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function recoverCompletedRequest(path, payload) {
    const expectedStatuses = {
        "/api/pickup/complete": [ "PickedUp", "ReturningWH3" ],
        "/api/inbound/document-check": [ "DocumentChecked", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal" ],
        "/api/inbound/open": [ "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal" ],
        "/api/inbound/scan-house": [ "HouseIdentified", "Stored", "ReadyForTerminal" ],
        "/api/inbound/twin-scan": [ "LocationLocked", "Stored", "ReadyForTerminal" ],
        "/api/inbound/close": [ "Stored", "ReadyForTerminal" ],
        "/api/outbound/aot-booking": payload?.approved ? [ "AOTQueueApproved" ] : [ "AOTQueueBooked", "AOTQueueApproved" ],
        "/api/billing/send-email": [ "InvoiceSent", "Billed" ],
        "/api/billing/mark-billed": [ "Billed" ]
    }[path];
    if (!expectedStatuses || !payload?.houseNumber) return null;
    const res = await mobileFetch(apiUrl("/api/mobile/bootstrap"), { headers: mobileSessionHeaders() }, 8000);
    if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) return null;
    const data = await res.json();
    const house = normalizeHouseBarcode(payload.houseNumber);
    const job = (data.dashboard?.jobs || []).find(item => item.houseNumber === house);
    if (!job) return null;
    if (path === "/api/inbound/scan-house") {
        if (!payload.flightChanged || !FlightUI.committed(job, payload)) return null;
    } else if (!expectedStatuses.includes(job.status)) return null;
    if (path === "/api/inbound/close" && !InboundReceipts.closeConfirmed(job, payload)) return null;
    state.meetingSafety = data.meetingSafety || {enabled:false};
    state.hrOnly = data.hrOnly === true;
    state.dashboard = data.dashboard;
    state.users = data.users || state.users;
    return job;
}

// Jobs a save just returned.  The bootstrap that follows can come from a server
// worker that has not seen the save yet; without this the wizard redraws the
// step that was just done and the next tap sends it again.
const freshSavedJobs = new Map();
const FRESH_SAVED_MS = 120000;
function rememberSavedJobs(data) {
    const list = [ data?.job, ...(Array.isArray(data?.jobs) ? data.jobs : []) ].filter(job => job && typeof job === "object" && job.houseNumber);
    if (!list.length) return;
    const at = Date.now();
    for (const job of list) freshSavedJobs.set(job.houseNumber, { job, at });
    if (Array.isArray(state.dashboard?.jobs)) state.dashboard.jobs = mergeSavedJobs(state.dashboard.jobs);
}
function mergeSavedJobs(jobs) {
    const now = Date.now();
    for (const [house, entry] of freshSavedJobs) if (now - entry.at > FRESH_SAVED_MS) freshSavedJobs.delete(house);
    if (!freshSavedJobs.size || !Array.isArray(jobs)) return jobs;
    return jobs.map(job => {
        const entry = freshSavedJobs.get(job.houseNumber);
        if (!entry) return job;
        const listed = Date.parse(job.updatedAt || "") || 0, saved = Date.parse(entry.job.updatedAt || "") || 0;
        return saved > listed ? { ...job, ...entry.job } : job;
    });
}

async function api(path, payload, method = "POST") {
    try {
        const requestPayload = payload && typeof payload === "object" && !Array.isArray(payload) && !payload.userId ? { ...payload, userId: state.currentUserId || "" } : payload;
        // Mutation endpoints otherwise return the complete desktop dashboard
        // (thousands of jobs) even though Mobile immediately refreshes its
        // role-scoped bootstrap.  Ask for the concise response so field
        // actions do not spend most of their time downloading unused data.
        const headers = { "Content-Type": "application/json", "X-SCD-Mobile-Compact": "1", ...mobileSessionHeaders() };
        const res = await mobileFetch(apiUrl(path), {
            method,
            headers,
            body: method === "GET" ? undefined : JSON.stringify(requestPayload)
        });
        const raw = await res.text();
        let data;
        try {
            data = raw ? JSON.parse(raw) : {};
        } catch (_) {
            throw Object.assign(new Error(`เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (HTTP ${res.status}) กรุณารีเฟรชและลองใหม่`), { code: "INVALID_API_RESPONSE" });
        }
        if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), {code:data.code, status:res.status});
        rememberSavedJobs(data);
        return data;
    } catch (error) {
        // An in-memory booking is not proof that the shared database committed.
        if (error.code === "BOOKING_SAVE_UNCONFIRMED") throw error;
        // A mobile connection can drop after Render has finished the write but
        // before its response reaches the phone. Verify the resulting status
        // first, so a driver is not told to submit the same evidence twice.
        try {
            const job = await recoverCompletedRequest(path, payload);
            if (job) {
                toast(`บันทึกสำเร็จแล้ว: ${job.houseNumber} · ${jobStatusTh(job.status)}`);
                return { ok: true, recovered: true, job: job };
            }
        } catch (_) {
            // Fall through to the normal offline/error handling below.
        }
        if (path === "/api/inbound/flight/preview" || (path === "/api/inbound/scan-house" && payload?.flightChanged)) throw error;
        // A clock-in/out is never queued: the time and the live photo would be
        // stale when resent, and the person would believe it had been saved.
        if (!navigator.onLine && (path === "/api/attendance/checkin" || path === "/api/attendance/checkout"))
            throw new Error("ไม่มีสัญญาณอินเทอร์เน็ต ยังไม่ได้บันทึกเวลา กรุณาต่อเน็ตแล้วกดใหม่");
        if (!navigator.onLine) {
            // Reads cannot be replayed; only saves are queued and resent automatically.
            if (method === "GET" || !mobileOfflineQueue) throw new Error("ไม่มีสัญญาณอินเทอร์เน็ต กรุณาลองใหม่เมื่อมีสัญญาณ");
            const queuedPayload = payload && typeof payload === "object" && !Array.isArray(payload) && !payload.userId ? { ...payload, userId: state.currentUserId || "" } : payload;
            mobileOfflineQueue.enqueue(path, queuedPayload, method);
            toast("ไม่มีเน็ต · เก็บงานไว้ ระบบจะส่งให้อัตโนมัติเมื่อเน็ตกลับมา");
            return {
                ok: true,
                queued: true
            };
        }
        if (error instanceof TypeError && /fetch/i.test(error.message || "")) {
            throw new Error("เชื่อมต่อเซิร์ฟเวอร์ขาดตอน และยังยืนยันผลไม่ได้ กรุณารอ 10 วินาทีแล้วรีเฟรชเพื่อตรวจสถานะก่อนกดซ้ำ");
        }
        throw error;
    }
}

// Offline saves: own queue for the mobile app, resent automatically (offline-sync.js).
async function sendQueuedMobile(item) {
    const res = await mobileFetch(apiUrl(item.path), {
        method: item.method || "POST",
        headers: { "Content-Type": "application/json", "X-SCD-Mobile-Compact": "1", "X-SCD-Offline-Replay": "1", ...mobileSessionHeaders() },
        body: JSON.stringify(item.payload)
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    return { ok: res.ok, status: res.status, error: data.error || "" };
}
var MOBILE_QUEUE_LABELS = { "/api/pickup/checkin": "ถึงจุดรับสินค้า", "/api/pickup/load": "โหลดสินค้าขึ้นรถ", "/api/pickup/complete": "ยืนยันรับสินค้า", "/api/pickup/arrive-airport": "ถึงสนามบิน", "/api/pickup/arrive-wh3": "ถึง WH3", "/api/pickup/release-document": "ใบตรวจปล่อย", "/api/attendance/checkin": "เช็คอินเข้างาน", "/api/attendance/checkout": "เช็คเอาท์", "/api/pickup/route-start": "เริ่มรอบรับสินค้า", "/api/pickup/pause": "หยุด/เริ่มเวลา KPI", "/api/inbound/piece-scan": "สแกนนับชิ้น", "/api/inbound/receive-counts": "ยืนยันยอดรับ", "/api/warehouse/inbound-control": "รับเข้าคลัง/ตรวจสภาพ", "/api/inbound/document-check": "ตรวจเอกสารขาเข้า", "/api/warehouse/quality/tag": "ติดแท็ก", "/api/warehouse/quality/scan": "QC สแกนตรวจ", "/api/qa/pair-scan": "สแกนคู่บาร์โค้ด", "/api/outbound/load": "โหลดขาออก/ส่งถึง Terminal", "/api/dock/queue": "เข้าคิวช่องเทียบท่า" };
var mobileOfflineQueue = window.OfflineSync ? window.OfflineSync.create({
    storageKey: "scdMobileOfflineQueue",
    currentUserId: () => state.currentUserId || "",
    notify: result => {
        if (result.sent) { toast(`ส่งงานที่ค้างตอนไม่มีเน็ตแล้ว ${result.sent} งาน`); void refresh(); }
        if (result.refused) toast(`มี ${result.refused} งานที่ระบบไม่รับ กดป้าย "ส่งไม่ผ่าน" มุมขวาล่างเพื่อตรวจ`);
    },
    onChange: () => renderMobileOfflineBadge?.(),
    send: sendQueuedMobile
}) : null;
var renderMobileOfflineBadge = null;
if (mobileOfflineQueue) {
    mobileOfflineQueue.adopt("offlineQueue", entry => ({ path: entry.path, payload: entry.payload, userId: entry.payload?.userId || "" }));
    renderMobileOfflineBadge = window.OfflineSync.mountBadge(mobileOfflineQueue, { label: item => `${MOBILE_QUEUE_LABELS[item.path] || item.path}${item.payload?.houseNumber ? " · House " + item.payload.houseNumber : ""}` });
    window.OfflineSync.autoSync(mobileOfflineQueue);
}

async function refresh() {
    let data;
    try {
        const res = await fetch(apiUrl("/api/mobile/bootstrap"), { headers: mobileSessionHeaders() });
        if (res.status === 401) {
            state.dashboard = null;
            state.users = [];
            state.currentUserId = "";
            localStorage.removeItem(MOBILE_AUTH_KEY);
            localStorage.removeItem(MOBILE_SESSION_TOKEN_KEY);
            localStorage.removeItem("smartLogisticsMobileUser");
            try {
                const usersRes = await fetch(apiUrl("/api/auth/users"), { cache: "no-store" });
                if (usersRes.ok) state.users = (await usersRes.json()).users || [];
            } catch (_) {}
            renderMobileLogin();
            return;
        }
        if (!res.ok) throw new Error("API unavailable");
        if (!res.headers.get("content-type")?.includes("application/json")) throw new Error("API returned HTML");
        data = await res.json();
    } catch (error) {
        if (isMobileAuthenticated() && localStorage.getItem(MOBILE_SESSION_TOKEN_KEY)) {
            state.dashboard = { jobs: [], receiptMasters: [], locations: [], alerts: [], billing: [], attachments: [], metrics: {} };
            state.users = storedMobileUserProfile?.id ? [ storedMobileUserProfile ] : state.users;
            render();
            toast("โหลดข้อมูลลงเวลาไม่สำเร็จ กรุณากดรีเฟรชอีกครั้ง");
            return;
        }
        data = window.SMART_LOGISTICS_DEMO;
        toast("Demo mode: แสดงข้อมูลงานตัวอย่าง 10 งาน");
    }
    state.meetingSafety = data.meetingSafety || {enabled:false};
    const wasLimited = state.hrOnly === true;
    state.hrOnly = data.hrOnly === true;
    state.dashboard = data.dashboard;
    if (Array.isArray(state.dashboard?.jobs)) state.dashboard.jobs = mergeSavedJobs(state.dashboard.jobs);
    state.users = data.users || [];
    // An account without field-work access (attendance-only) gets only check-in, leave/OT and profile,
    // even when it signed in through the field-work screen and the data arrived after the first screen.
    if (state.hrOnly && !document.body.classList.contains("attendance-entry")) {
        openRequestedMobileView();
        if (!wasLimited) toast("บัญชีนี้ยังไม่ได้เปิดสิทธิ์งานภาคสนาม ใช้ได้เฉพาะลงเวลา ลา/โอที และข้อมูลของฉัน");
    }
    const signedInUser = state.users.find(user => user.id === state.currentUserId);
    if (signedInUser) localStorage.setItem("smartLogisticsMobileUserProfile", JSON.stringify(signedInUser));
    renderMobileHeaderUser();
    render();
    updatePickupSafetyButtons();
}

function render() {
    if (!state.dashboard) return;
    renderMobileLogin();
    const jobs = visibleDriverJobs();
    $("#mobileOpenJobs").textContent = jobs.filter(job => job.status !== "Billed").length;
    $("#mobileBillingJobs").textContent = jobs.filter(job => job.readyForBilling).length;
    renderDriverJobSelect();
    // This legacy list remains in the DOM even when Field Operations is the
    // active UI. Rendering every job (thousands for an admin/transport role)
    // freezes the mobile browser and blocks Scan/Outbound. The full dataset is
    // still kept in state for exact House lookups; only the legacy preview is
    // capped.
    // Drivers get their full job cards; other roles only need a short,
    // one-line-per-job preview (the full cards are ~800px each).
    const isDriver = currentUser()?.role === "Driver";
    const mobileListLimit = isDriver ? 100 : 20;
    const visibleList = jobs.slice(0, mobileListLimit);
    $("#mobileJobList").innerHTML = jobs.length
        ? `${visibleList.map((job, index) => isDriver ? foDriverJobCard(job, index) : mobileCompactJobRow(job)).join("")}${jobs.length > mobileListLimit ? `<article class="job"><div><strong>แสดง ${mobileListLimit} จาก ${jobs.length} งาน</strong><br><small>ใช้สแกนหรือค้นหา House เพื่อเปิดงานที่เหลือ</small></div></article>` : ""}`
        : `<article class="job"><div><strong>ยังไม่มีงานตามสิทธิ์ของบัญชีนี้</strong><br><small>No jobs for this role</small></div></article>`;
    $("#locationList").innerHTML = state.dashboard.locations.map(location => `\n    <article class="location">\n      <strong>${location.id}</strong><br>\n      <small>${location.status}${location.currentHouseId ? ` · ${location.currentHouseId}` : ""}</small>\n    </article>\n  `).join("");
    renderBillingReadyList();
    updateInboundInfo();
    updateTerminalRequirements();
    renderGuidedModules();
    // Dashboard loads asynchronously; refresh the SIT control after driver jobs are available.
    if (typeof renderSimulatedCheckinControl === "function") renderSimulatedCheckinControl(attState?.currentRecord || null);
    applyLanguage();
    // The Field Operations shell is rendered separately from the legacy
    // panels.  Explicitly initialise its active view after data arrives;
    // otherwise an authenticated session restored from storage can leave the
    // home card on its initial "กำลังโหลด..." placeholder forever.
    if (!openRequestedMobileView() && typeof showMnav === "function") showMnav(document.body.dataset.mnav || "home");
}

function renderBillingReadyList() {
    const list = $("#billingReadyList");
    if (!list || !state.dashboard) return;
    const jobs = (state.dashboard.jobs || []).filter(job => job.readyForBilling || [ "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "PendingBillingReview" ].includes(job.status));
    list.innerHTML = jobs.length ? jobs.map(job => `\n    <article class="job billing-pick" data-billing-house="${job.houseNumber}">\n      <div>\n        <strong>${job.houseNumber} · ${job.customerName || "-"}</strong><br>\n        <small>${jobStatusTh(job.status)} · ${job.billingReviewStatus || "รอตรวจเอกสาร"} · ${job.flightTimeLabel || ""}</small>\n      </div>\n      <span class="badge">${job.amount || 0}</span>\n    </article>\n  `).join("") : `<article class="job"><div><strong>ยังไม่มีงานพร้อมวางบิล</strong><br><small>No ready billing jobs</small></div></article>`;
    list.querySelectorAll("[data-billing-house]").forEach(item => {
        item.addEventListener("click", () => {
            $("#billingHouse").value = item.dataset.billingHouse;
            state.billingUnlockedHouse = item.dataset.billingHouse;
            // A selected job can already be at InvoiceDrafted / InvoiceSent.
            // Keep the hidden invoice reference in sync so the final two
            // actions never submit an empty invoiceId to the API.
            const selectedJob = findAnyJob(item.dataset.billingHouse);
            $("#invoiceId").value = selectedJob?.invoiceId || "";
            renderBillingGuide();
            toast(`เลือก ${item.dataset.billingHouse}`);
        });
    });
}

function mobileUsers() {
    return (state.users || []).filter(user => user.status !== "Inactive");
}

function driverUsers() {
    return mobileUsers().filter(user => user.role === "Driver");
}

// First letter of each word; skips Thai leading vowels (เ แ โ ใ ไ) so "แอดมิน" → "อ", not "แ".
function nameInitials(name) {
    const letters = String(name || "?").trim().split(/\s+/).map(word => {
        const chars = [ ...word ];
        return chars.find(ch => !/[\u0E40-\u0E44]/.test(ch)) || chars[0] || "";
    });
    return letters.join("").slice(0, 2).toUpperCase() || "?";
}

function currentUser() {
    return mobileUsers().find(user => user.id === state.currentUserId) || mobileUsers()[0];
}

function applyMobileFontScale(scale = localStorage.getItem("scdMobileFontScale") || "normal") {
    const values = { normal: 1, large: 1.08, xlarge: 1.16 };
    const selected = values[scale] ? scale : "normal";
    const main = document.querySelector("main");
    if (main) main.style.zoom = String(values[selected]);
    document.body.dataset.fontScale = selected;
    const button = $("#mobileFontScale");
    if (button) button.textContent = selected === "normal" ? "A" : selected === "large" ? "A+" : "A++";
    localStorage.setItem("scdMobileFontScale", selected);
}

function cycleMobileFontScale() {
    const order = ["normal", "large", "xlarge"];
    const current = document.body.dataset.fontScale || "normal";
    applyMobileFontScale(order[(order.indexOf(current) + 1) % order.length]);
}

function allowedMobileTabs(role) {
    // Staff self-service period: only own attendance until work menus open.
    if (typeof state !== "undefined" && state.hrOnly) return [ "attendance" ];
    if (role === "People_Viewer") return [ "attendance" ];
    if ([ "Tagging_Staff", "QA_Inspector" ].includes(role)) return [ "quality", "photos", "attendance" ];
    if ([ "CS", "Console_Office" ].includes(role)) return [ "photos", "attendance" ];
    if (role === "Employee") return [ "attendance" ];
    if (role === "Driver") return [ "attendance", "pickup" ];
    if (role === "WH_Staff") return [ "inbound", "quality", "move", "photos", "outbound", "attendance" ];
    if (role === "WH3_TeamLeader") return [ "inbound", "quality", "move", "photos", "outbound", "attendance" ];
    if (role === "Team_Transport") return [ "inbound", "outbound", "photos", "attendance" ];
    if (role === "EI_Customer") return [ "outbound" ];
    if (role === "Check_House") return [ "outbound", "quality", "photos", "attendance" ];
    if (role === "Terminal") return [ "outbound", "photos", "attendance" ];
    if (role === "Billing") return [ "billing", "photos", "attendance" ];
    if ([ "Admin", "Executive" ].includes(role)) return [ "pickup", "inbound", "quality", "move", "photos", "outbound", "billing", "attendance" ];
    return [];
}

// "รูปงาน": find a House and open every photo/file of it by work stage (job-photos.js).
let photosTabReady = false;
function openJobPhotosMobile(houseNumber) {
    if (!window.JobPhotos) return;
    window.JobPhotos.open(houseNumber, { url: apiUrl, headers: () => mobileSessionHeaders() });
}
function initPhotosTab() {
    const input = document.getElementById("phHouse");
    if (!input) return;
    const e = escapeHtmlMobile;
    const why = text => { const w = document.getElementById("phWhy"); w.textContent = text || ""; w.hidden = !text; };
    const list = () => {
        const q = input.value.trim().toLowerCase();
        const jobs = (state.dashboard?.jobs || []).filter(j => !q || [ j.houseNumber, j.hawbNumber, j.mawbNumber, j.customerName ].some(v => String(v || "").toLowerCase().includes(q))).slice(0, 20);
        document.getElementById("phList").innerHTML = jobs.length ? `<p class="ph-sub">${q ? "งานที่ตรงกัน" : "งานล่าสุด"} · แตะเพื่อดูรูป</p>` + jobs.map(j => `<button type="button" class="ph-job" data-ph-house="${e(j.houseNumber)}"><b>${e(j.houseNumber)}</b><small>${e([ j.customerName, jobStatusTh(j.status) ].filter(Boolean).join(" · "))}</small></button>`).join("") : "";
    };
    const go = raw => {
        const house = String(raw || input.value || "").trim();
        if (!house) return why("พิมพ์หรือยิงเลข House ก่อน");
        why("");
        openJobPhotosMobile(house);
    };
    if (!photosTabReady) {
        photosTabReady = true;
        input.addEventListener("input", list);
        input.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); go(); } });
        document.getElementById("phGo").addEventListener("click", () => go());
        document.getElementById("phCam").addEventListener("click", () => {
            if (typeof window.openLiveScan !== "function") return why("ตัวสแกนยังไม่พร้อม");
            window.openLiveScan(h => { input.value = h; go(h); });
        });
        document.getElementById("phList").addEventListener("click", ev => { const b = ev.target.closest("[data-ph-house]"); if (b) go(b.getAttribute("data-ph-house")); });
        const st = document.createElement("style");
        st.textContent = "#tab-photos{line-height:1.55}#tab-photos .ph-hint{color:#334155;margin:0 0 12px}#tab-photos .ph-l{display:block;font-weight:700;margin:0 0 6px}" +
            "#tab-photos .ph-row{display:grid;grid-template-columns:1fr auto;gap:8px;margin:0 0 10px}#tab-photos .ph-row input{min-height:48px;font-size:17px}" +
            "#tab-photos .ph-why{color:#b91c1c;font-weight:700}#tab-photos .ph-sub{color:#475569;font-size:14px;margin:14px 0 6px}" +
            "#tab-photos .ph-job{display:block;width:100%;text-align:left;min-height:56px;padding:8px 12px;margin:0 0 8px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#0f172a}" +
            "#tab-photos .ph-job b{display:block;font-size:16px}#tab-photos .ph-job small{color:#475569;font-size:13px}";
        document.head.appendChild(st);
    }
    list();
}

function mobileCompactJobRow(job) {
    const e = escapeHtmlMobile;
    const meta = [ job.customerName, job.flightNo, job.destAirport || job.destination, jobProgressTh(job) ].filter(Boolean).map(e).join(" · ");
    return `<article class="job job-compact"><div><strong>${e(job.houseNumber)}</strong><br><small>${meta}</small></div></article>`;
}

// withCancelled: only the home summary counts jobs cancelled before the truck left;
// they cannot be started, so the job list never offers them.
function visibleDriverJobs(withCancelled = false) {
    const user = currentUser();
    if (!user) return [];
    if (user.role !== "Driver") return state.dashboard?.jobs || [];
    return (state.dashboard?.jobs || []).filter(job => job.driverId === user.id && job.csConfirmed && job.cargoIssuedAt
        && (withCancelled || job.status !== "Cancelled" || job.routeStartedAt));
}

function mobileJobCompleted(job, role = currentUser()?.role) {
    if (role === 'Driver') return DriverDock.completedForDriver(job);
    return ['Billed', 'Completed', 'InvoiceSent'].includes(job.status)
        || (['Terminal', 'Check_House'].includes(role) && job.status === 'ReadyForBilling');
}

function mobilePackingSummary(jobs) {
    const counts = {};
    for (const job of jobs) {
        const plan = InboundReceipts.planned(job);
        if (!plan.known) return 'ยังไม่ยืนยันหน่วยบรรจุ';
        for (const [unit, qty] of Object.entries(plan.counts)) counts[unit] = (counts[unit] || 0) + qty;
    }
    return Object.entries(counts).map(([unit, qty]) => `${qty} ${unit}`).join(' + ') || 'ยังไม่ยืนยันหน่วยบรรจุ';
}

function renderMobileLogin() {
    const input = $("#mobileUserSelect");
    if (!input) return;
    if (!isMobileAuthenticated() && !input.value) input.value = "";
    $("#mobileLoginStatus").textContent = isMobileAuthenticated() ? "เข้าสู่ระบบแล้ว" : "กรอกรหัสพนักงานและรหัสผ่านเพื่อเข้าใช้งาน";
    renderMobileAuthState();
    applyRoleVisibility();
}

function driverDockSelection(jobs=visibleDriverJobs()) {
    return DriverDock.select(jobs,$('#driverJobSelect')?.value||'',localStorage.getItem(`scdDriverSelectedHouse:${currentUser()?.id}`)||'',state.inboundUnlockedHouse||state.outboundUnlockedHouse);
}

function renderDriverJobSelect() {
    const select = $("#driverJobSelect");
    if (!select) return;
    // The picker is only a Driver control.  Populating it for Admin/WH/
    // Transport generated thousands of hidden <option>s and made the mobile
    // UI unresponsive before the user could select Inbound or Outbound.
    if (currentUser()?.role !== "Driver") {
        select.innerHTML = `<option value="manual">กรอกเอง / Manual form</option>`;
        select.value = "manual";
        applyDriverJob("");
        return;
    }
    const current = select.value;
    const groups = pickupGroups();
    const allJobs = visibleDriverJobs();
    const query = String($("#driverJobSearch")?.value || "").trim().toLowerCase();
    const matches = job => !query || [job.houseNumber,job.onhandNumber,job.hawbNumber,job.mawbNumber,job.id,job.customerName].some(v=>String(v||"").toLowerCase().includes(query));
    const jobs = allJobs.filter(job=>matches(job)||job.houseNumber===current);
    select.innerHTML = [ `<option value="manual">กรอกเอง / Manual form</option>`, ...groups.filter(group => group.jobs.length > 1 && (group.jobs.some(matches)||current===`group::${encodeURIComponent(group.key)}`)).map(group => `<option value="group::${encodeURIComponent(group.key)}">กลุ่มรับงาน: ${group.customerName} · ${group.pickupLocation} (${group.jobs.length} งาน)</option>`), ...jobs.map(job => `<option value="${job.houseNumber}">${job.houseNumber} · ${job.customerName}${query&&!matches(job)?" (กำลังเลือกอยู่)":""}</option>`) ].join("");
    const validValues = Array.from(select.options).map(option => option.value);
    const preferred=driverDockSelection(allJobs)?.houseNumber||'';
    select.value = validValues.includes(current)&&current!=='manual' ? current : validValues.includes(preferred)?preferred:validValues.includes(current)?current:'';
    if (select.value !== current) applyDriverJob(select.value);
    updatePickupSafetyButtons();
}

function findJob(houseNumber) {
    return visibleDriverJobs().find(job => job.houseNumber === houseNumber || job.id === houseNumber);
}

function findAnyJob(houseNumber) {
    const normalized = normalizeHouseBarcode(houseNumber);
    return state.dashboard?.jobs.find(job => job.houseNumber === normalized || job.houseNumber === houseNumber || job.id === normalized || job.id === houseNumber);
}

function inboundWdChecklist() {
    return $$(".inbound-wd-check:checked").map(input => input.value);
}

function normalizeHouseBarcode(value) {
    const raw = String(value || "").trim();
    const compact = raw.replace(/\s+/g, "");
    // A manually keyed/scanned test or partner House can contain letters and
    // separators (for example SITUI-20261010-FULL02).  Resolve an exact House
    // already loaded from the shared dashboard before applying the numeric
    // barcode extraction rule used by normal 8-12 digit AWB labels.
    const exactKnownHouse = state.dashboard?.jobs?.find(job =>
        String(job.houseNumber || "").trim().toUpperCase() === compact.toUpperCase()
    )?.houseNumber;
    if (exactKnownHouse) return exactKnownHouse;
    // The barcode reader drops the "+", so a carton label arrives as House + carton
    // digits (48408154310004). Map it to a loaded House when the tail is a 3-4 digit
    // carton number within that House's piece count.
    if (/^\d{11,16}$/.test(compact)) {
        const carton = state.dashboard?.jobs?.find(job => {
            const house = String(job.houseNumber || "").trim();
            const tail = /^\d{8,12}$/.test(house) && compact.startsWith(house) ? compact.slice(house.length) : "";
            const pieces = Number(job.pieceCount) || 0;
            return /^\d{3,4}$/.test(tail) && Number(tail) >= 1 && (!pieces || Number(tail) <= pieces);
        });
        if (carton) return carton.houseNumber;
    }
    // Only parse the numeric barcode form when the entire scan is an AWB/H-AWB
    // number.  Do not strip a valid alphanumeric House just because it embeds
    // an 8+ digit sequence (e.g. SITUI-20261010-FULL02).
    const houseMatch = compact.match(/^(?:H-?)?(\d{8,12})$/i);
    if (houseMatch?.[1]) return houseMatch[1];
    // Carton labels print House + "+" + carton number (e.g. 4840815431+0004).
    const pieceMatch = compact.match(/^(?:H-?)?(\d{8,12})\+\d{1,4}$/i);
    if (pieceMatch?.[1]) return pieceMatch[1];
    return compact.toUpperCase();
}

function terminalHouseValue() {
    return normalizeHouseBarcode($("#terminalHouse")?.value);
}

function stepUserName(userId) {
    return state.users.find(user => user.id === userId)?.name || userId || "-";
}

function renderOutboundStepTrackers() {
    const job = findAnyJob(terminalHouseValue());
    $$("#tab-outbound .step-tracker").forEach(container => {
        const step = outboundTrackedStep(job, container.dataset.stepKey);
        const status = step?.status || "NotStarted";
        const statusLabel = status === "Completed" ? "เสร็จแล้ว" : status === "InProgress" ? "กำลังดำเนินการ" : "ยังไม่เริ่ม";
        const missing = outboundStepMissing(job, container.dataset.stepKey);
        const detail = status === "InProgress" && missing.length ? `ยังต้องทำ: ${missing.join(" · ")}` : step ? `${stepUserName(step.userId)}${step.durationMinutes ? ` · ${step.durationMinutes} นาที` : ""}` : "กดเริ่มงานเพื่อบันทึกผู้ทำและเวลา";
        const controls = container.dataset.manual === "true" ? "" : `\n      <div class="step-tracker-actions">\n        <button type="button" class="step-start" data-step-action="start" ${status === "InProgress" || status === "Completed" ? "disabled" : ""}>เริ่มขั้นตอน</button>\n        <button type="button" class="step-finish" data-step-action="finish" ${status !== "InProgress" || missing.length ? "disabled" : ""}>จบขั้นตอน</button>\n      </div>`;
        container.className = `step-tracker ${status.toLowerCase()}`;
        container.innerHTML = `\n      <div class="step-tracker-state">\n        <span class="step-status-dot"></span>\n        <div><strong>${statusLabel}</strong><small>${detail}</small></div>\n      </div>\n      ${controls}`;
    });
    renderOutboundWorkflow();
}

const OUTBOUND_FLOW_STEPS = [ {
    key: "outbound_locate",
    label: "ค้นหาและยืนยันสินค้า"
}, {
    key: "outbound_picking",
    label: "เบิกสินค้าและแนบเอกสาร EI เซ็น"
}, {
    key: "outbound_delivery",
    label: "จองคิวและนำส่ง"
}, {
    key: "outbound_terminal",
    label: "Terminal, ชั่ง/วัด และ X-Ray"
}, {
    key: "outbound_close",
    label: "Loading Detail และปิดงาน"
} ];

// Mirrors OUTBOUND_STEP_MILESTONES in legacy-api.cjs: what must really be done
// before a stage can be marked finished.
const OUTBOUND_STEP_MILESTONES = {
    outbound_locate: [ [ job => job.outboundFoundAt, "ยืนยันว่าเจอสินค้า" ] ],
    outbound_picking: [ [ job => job.outboundPickedAt, "ยืนยันการเบิกสินค้า" ], [ job => job.eiApproved, "แนบเอกสาร EI เซ็น" ] ],
    outbound_delivery: [ [ job => job.goodsLoadedAt, "ยืนยันขึ้นของ" ], [ job => job.terminalArrivedAt, "บันทึกถึง Terminal" ] ],
    outbound_terminal: [ [ job => job.weighEndedAt, "บันทึกชั่ง/วัด" ], [ job => job.xrayStatus === "Passed", "X-Ray ผ่าน" ] ],
    outbound_close: [ [ job => job.loadingDetailUploaded, "อัปโหลด Loading Detail" ], [ job => job.terminalClosedAt, "ปิดงาน (Close Complete)" ] ]
};

// Buttons whose server route only accepts some roles (see legacy-api.cjs and
// outbound-action-access.cjs). Other roles see who they are waiting for instead.
const OUTBOUND_ROLE_BUTTONS = [
    { ids: [ "eiApproveBtn", "eiProofImage" ], roles: [ "Admin", "Executive", "EI_Customer", "WH3_TeamLeader", "WH_Staff" ], wait: "ให้หัวหน้า WH3 แนบรูปเอกสารที่ EI เซ็น" },
    { ids: [ "aotBookingBtn" ], roles: [ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport" ], wait: "หัวหน้า WH3 หรือทีมขนส่งเป็นผู้จองคิว" },
    { ids: [ "aotApproveBtn" ], roles: [ "Admin", "Executive", "WH3_TeamLeader" ], wait: "รอหัวหน้า WH3 หรือแอดมินอนุมัติคิว" },
    { ids: [ "terminalQueueReceivedBtn", "terminalArrivalBtn" ], roles: [ "Admin", "Executive", "Terminal" ], wait: "ทีม Terminal เป็นผู้บันทึกรับคิวและถึง Terminal" }
];

function applyOutboundRoleButtons() {
    const role = currentUser()?.role || "";
    OUTBOUND_ROLE_BUTTONS.forEach(rule => {
        const allowed = rule.roles.includes(role);
        rule.ids.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.hidden = !allowed;
            const label = document.querySelector(`label[for="${id}"]`);
            if (label) label.hidden = !allowed;
        });
        const anchorEl = document.getElementById(rule.ids[0]);
        if (!anchorEl) return;
        const host = anchorEl.closest(".button-row") || anchorEl;
        let note = host.parentElement.querySelector(`[data-role-wait="${rule.ids[0]}"]`);
        if (!note) {
            note = document.createElement("small");
            note.className = "role-wait-note";
            note.dataset.roleWait = rule.ids[0];
            host.after(note);
        }
        note.hidden = allowed;
        note.textContent = rule.wait;
    });
}

function outboundStepMissing(job, key) {
    return (OUTBOUND_STEP_MILESTONES[key] || []).filter(([done]) => !done(job || {})).map(([, label]) => label);
}

function outboundTrackedStep(job, key) {
    let recorded = job?.stepTracking?.[key];
    // Older records could be "Completed" after a failed action; reopen them so
    // the stage's buttons stay usable until the work is really done.
    if (recorded?.status === "Completed" && outboundStepMissing(job, key).length) recorded = { ...recorded, status: "InProgress", completedAt: "" };
    const completedAt = {
        outbound_locate: job?.outboundFoundAt,
        outbound_picking: job?.outboundPickedAt && job?.eiApproved && job?.eiApprovedAt,
        outbound_delivery: job?.goodsLoadedAt && job?.terminalArrivedAt,
        outbound_terminal: job?.xrayStatus === 'Passed' && job?.weighEndedAt,
        outbound_close: job?.loadingDetailUploaded && job?.terminalClosedAt
    }[key];
    return completedAt ? {...recorded, status:'Completed', completedAt, userId:recorded?.userId || (key==='outbound_locate' ? job?.outboundFoundBy : '') || ''} : recorded;
}

function renderOutboundWorkflow() {
    const job = findAnyJob(terminalHouseValue());
    const unlocked = Boolean(job && state.outboundUnlockedHouse === job.houseNumber);
    const nextStepIndex = unlocked ? OUTBOUND_FLOW_STEPS.findIndex(item => outboundTrackedStep(job,item.key)?.status !== "Completed") : -1;
    const summary = $("#outboundFlowSummary");
    if (summary) {
        summary.innerHTML = OUTBOUND_FLOW_STEPS.map((item, index) => {
            const status = unlocked ? outboundTrackedStep(job,item.key)?.status || "NotStarted" : "Locked";
            const isNext = index === nextStepIndex && status === "NotStarted";
            const statusLabel = status === "Completed" ? "เสร็จ" : status === "InProgress" ? "กำลังทำ" : status === "Locked" ? "รอสแกน" : isNext ? "ขั้นตอนถัดไป" : "ล็อก";
            return `<article class="flow-summary-item ${status.toLowerCase()} ${isNext ? "current" : ""}"><span>${index + 1}</span><div><strong>${item.label}</strong><small>${statusLabel}</small></div></article>`;
        }).join("");
    }
    $("#outboundScanGate").hidden = unlocked;
    $("#openReturnProcessBtn").disabled = !unlocked;
    const details = $$("#tab-outbound .outbound-workflow-detail");
    details.forEach(element => {
        element.hidden = true;
    });
    if (!unlocked) return;
    $("#terminalJobInfo").hidden = false;
    $("#changeOutboundHouseBtn").hidden = false;
    const normalSections = $$("#tab-outbound .inbound-step.outbound-workflow-detail:not(.return-process)");
    const returnSection = $("#tab-outbound .return-process");
    if (state.outboundReturnMode) {
        if (returnSection) returnSection.hidden = false;
        const returnStatus = job.stepTracking?.return_goods?.status || "NotStarted";
        $("#startReturnBtn").disabled = returnStatus !== "NotStarted";
        $("#completeReturnBtn").disabled = returnStatus !== "InProgress";
        return;
    }
    const activeIndex = nextStepIndex;
    const visibleIndex = activeIndex < 0 ? OUTBOUND_FLOW_STEPS.length - 1 : activeIndex;
    normalSections.forEach((section, index) => {
        const isCurrent = index === visibleIndex;
        section.hidden = !isCurrent;
        if (!isCurrent) return;
        const stepStatus = outboundTrackedStep(job,OUTBOUND_FLOW_STEPS[index].key)?.status || "NotStarted";
        section.querySelectorAll("input, select, textarea, button").forEach(control => {
            if (control.closest(".step-tracker")) return;
            control.disabled = stepStatus !== "InProgress";
        });
        // The tracker is rendered dynamically and must remain actionable even
        // while all of the actual form fields are locked.  Set these two
        // controls explicitly after locking the section so the next workflow
        // stage can always be started from Mobile.
        const tracker = section.querySelector(".step-tracker");
        if (tracker) {
            const start = tracker.querySelector('[data-step-action="start"]');
            const finish = tracker.querySelector('[data-step-action="finish"]');
            if (start) start.disabled = stepStatus !== "NotStarted";
            if (finish) finish.disabled = stepStatus !== "InProgress" || outboundStepMissing(job, OUTBOUND_FLOW_STEPS[index].key).length > 0;
        }
    });
    applyOutboundRoleButtons();
    // Close Complete needs a Master (MAWB); say why instead of failing on tap.
    const closeBtn = $("#loadingBtn");
    const closeNote = $("#closeBlockNote");
    if (closeBtn && closeNote) {
        const reason = !job.mawbNumber ? "ยังไม่มีเลข Master (MAWB) ให้แอดมินใส่ในใบงานหรือ Import Consol ก่อน จึงจะปิดงานได้"
            : window.TerminalInspection && !window.TerminalInspection.answer(job) ? "ยังไม่ได้ตอบว่า Master นี้มีเปิดตรวจไหม เลือกแล้วกดบันทึกค่าเปิดตรวจก่อน"
            : job.pairScanRequired ? "Master หรือ Flight เปลี่ยนหลังผ่าน QC ให้หัวหน้า WH3 พนักงาน WH หรือ QC สแกนคู่ House + Master ก่อน จึงจะปิดงานได้" : "";
        closeNote.hidden = !reason;
        closeNote.textContent = reason;
        if (reason) closeBtn.disabled = true;
    }
}

function unlockOutboundWorkflow(value, source = "scanner") {
    const house = normalizeHouseBarcode(value);
    const job = findAnyJob(house);
    if (!job) throw new Error("ไม่พบ House นี้ในระบบ กรุณาตรวจเลขแล้วสแกนใหม่");
    $("#terminalHouse").value = job.houseNumber;
    state.outboundUnlockedHouse = job.houseNumber;
    state.outboundReturnMode = false;
    // The pickup driver and truck are not the outbound ones: only booked values are filled, and the last House's are cleared.
    for (const [id, value] of [ [ "aotDriverName", job.aotDriverName ], [ "aotVehiclePlate", job.aotVehiclePlate ] ]) {
        const input = document.getElementById(id);
        if (!input || input.dataset.prefillHouse === job.houseNumber) continue;
        input.value = value || "";
        input.dataset.prefillHouse = job.houseNumber;
    }
    prefillFromJob("aotVehicleType", job.aotVehicleType || job.vehicleType, job.houseNumber);
    prefillFromJob("aotVehicleModel", job.aotVehicleModel || job.vehicleModel, job.houseNumber);
    const dest = $("#terminalDestination");
    if (job.terminalDestination && dest && dest.dataset.prefillHouse !== job.houseNumber) {
        ScdDest.set(dest, job.terminalDestination);
        dest.dataset.prefillHouse = job.houseNumber;
    }
    updateTerminalRequirements();
    toast(source === "camera" ? `สแกนพบ ${job.houseNumber}` : `เปิดงาน ${job.houseNumber}`);
}

function applyScannedHouse(value, source = "scanner") {
    const house = normalizeHouseBarcode(value);
    if (!house) return;
    $("#scanHouse").value = house;
    unlockInboundWorkflow(house, source);
}

async function ensureJobForScan(house, detail) {
    const existing = findAnyJob(house);
    // Work starts at WH3: a number that is not being received yet opens the "goods arrived" card (wh3-start.js).
    if (window.Wh3Start?.active() && !existing?.arrivedWh3At) {
        await window.Wh3Start.open(house);
        return null;
    }
    if (existing) return existing.houseNumber;
    const ok = window.confirm(
        `ไม่พบ House ${house} ในระบบ\n\nต้องการ "เพิ่มงานใหม่จากการสแกน" เพื่อทดลองกระบวนการเลยหรือไม่?\n(ข้อมูลลูกค้า/รายละเอียดเติมภายหลังได้ และงานจะเข้าคิวรอ CS ตามปกติ)`
    );
    if (!ok) return null;
    const data = await api("/api/admin/job", {
        houseNumber: house,
        customerName: "รอข้อมูล (เพิ่มจากการสแกน)",
        sourceChannel: "ScanQuickAdd",
        pieceCount: detail?.pieceCount || "",
        pickupDate: new Date().toISOString().slice(0, 10)
    });
    if (data.dashboard) state.dashboard = data.dashboard;
    toast(`เพิ่มงาน ${house} เข้าระบบแล้ว — ทดลอง flow ต่อได้เลย`);
    return house;
}

// Fill a field from the job once per House so staff do not retype data the
// system already has; whatever they type afterwards is kept.
function prefillFromJob(id, value, house) {
    const input = document.getElementById(id);
    if (!input || !value || input.dataset.prefillHouse === house) return;
    input.value = value;
    input.dataset.prefillHouse = house;
}

function unlockInboundWorkflow(value, source = "scanner") {
    const house = normalizeHouseBarcode(value);
    const job = findAnyJob(house);
    if (!job) throw new Error("ไม่พบ House นี้ในระบบ กรุณาสแกนใหม่");
    $("#scanHouse").value = job.houseNumber;
    state.inboundUnlockedHouse = job.houseNumber;
    updateInboundInfo();
    renderInboundGuide();
    toast(source === "camera" ? `สแกนพบ ${job.houseNumber}` : `เปิดงานรับเข้า ${job.houseNumber}`);
}

function renderPickupGuide() {
    const selection = $("#driverJobSelect")?.value || "";
    const unlocked = Boolean(selection && state.pickupUnlockedSelection === selection);
    if ($("#pickupWorkflowDetails")) $("#pickupWorkflowDetails").hidden = !unlocked;
    if ($("#openPickupWorkflowBtn")) $("#openPickupWorkflowBtn").disabled = !selection;
    const job = jobsFromSelection(selection)[0];
    const routeStatus = job?.driverRouteStatus || "";
    let active = unlocked ? 1 : 0;
    if (routeStatus === "EnRouteToPickup") active = 2;
    if ([ "ArrivedAtPickup", "Loading" ].includes(routeStatus) || [ "ArrivedAtPickup", "Loading" ].includes(job?.status)) active = 3;
    if ([ "PickedUp", "ReturningWH3", "ArrivedWH3", "ReleasedForDock" ].includes(routeStatus) || [ "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock" ].includes(job?.status)) active = 4;
    $("#tab-pickup .guided-mini-flow")?.querySelectorAll("span").forEach((item, index) => {
        item.classList.toggle("active", index === Math.min(active, 4));
        item.classList.toggle("done", index < active || active === 5);
    });
    renderPickupDriverActions();
    if (unlocked) window.setPickupStep?.(pickupWorkflowStep(job));
}

function pickupWorkflowStep(job) {
    const states = [ job?.driverRouteStatus, job?.status ];
    // A successful load refreshes the job before the driver confirms pickup.
    // Keep the signature/confirmation step visible while that job is Loading.
    return states.some(state => [ "Loading", "PickedUp", "ReturningWH3", "ArrivedWH3", "ReleasedForDock", "AwaitingReleaseDocument", "WaitingForDock" ].includes(state)) ? 4 : 1;
}

function renderPickupDriverActions() {
    const jobs = jobsFromSelection();
    const remaining = pickupRoundJobsForMobile().filter(job => !job.completedAt);
    const routeStatus = jobs[0]?.driverRouteStatus || "";
    const allPickedUp = jobs.length && jobs.every(job => [ "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock" ].includes(job.status));
    const returnActions = $("#driverReturnActions");
    if (returnActions) returnActions.hidden = !allPickedUp;
    if ($('#pickupRoundTitle')) $('#pickupRoundTitle').textContent = remaining.length ? `รับจุดนี้แล้ว ยังเหลือ ${remaining.length} House ในรอบรถ` : 'รับครบทั้งรอบรถแล้ว';
    if ($('#pickupRoundMessage')) $('#pickupRoundMessage').textContent = remaining.length ? 'เลือกจุดรับถัดไปและรับให้ครบก่อนกลับ WH3' : routeStatus === 'ArrivedWH3' ? 'ถึง WH3 แล้ว แนบใบตรวจปล่อยให้ครบทุก House' : routeStatus === 'ReleasedForDock' ? 'รอเข้าท่าและลงสินค้าครบก่อนจบงานคนขับ' : 'กลับ WH3 แล้วจึงกดยืนยันรถถึงคลัง';
    if ($("#startPickupRouteBtn")) $("#startPickupRouteBtn").disabled = !jobs.length || [ "EnRouteToPickup", "ArrivedAtPickup", "Loading", "ReturningWH3", "ArrivedWH3", "ReleasedForDock" ].includes(routeStatus);
    if ($("#checkInBtn")) $("#checkInBtn").disabled = !jobs.length || routeStatus !== "EnRouteToPickup";
    if ($("#arriveAirportBtn")) {
        const atAirport = jobs.length && jobs.every(job => job.arrivedAirportAt);
        $("#arriveAirportBtn").disabled = remaining.length > 0 || routeStatus !== "ReturningWH3" || atAirport;
        $("#arriveAirportBtn").textContent = atAirport ? "ถึงสนามบินแล้ว ✓" : "📷 ถึงสนามบินแล้ว · ถ่ายรูป";
    }
    if ($("#arriveWh3Btn")) $("#arriveWh3Btn").disabled = remaining.length > 0 || routeStatus !== "ReturningWH3";
    if ($("#releaseDocumentBtn")) $("#releaseDocumentBtn").disabled = routeStatus !== "ArrivedWH3";
}

function renderInboundGuide() {
    const job = findAnyJob($("#scanHouse")?.value);
    const unlocked = Boolean(job && state.inboundUnlockedHouse === job.houseNumber);
    if ($("#inboundWorkflowDetails")) $("#inboundWorkflowDetails").hidden = !unlocked;
    if (!unlocked) return;
    state.moveCartons?.render();
    let target = "inbound-doc";
    if ([ "InboundOpened" ].includes(job.status)) target = "inbound-scan";
    if ([ "HouseIdentified" ].includes(job.status)) target = job.trackType === "Pair" && InboundReceipts.house(job).complete ? "inbound-close" : "inbound-putaway";
    if ([ "Stored", "ReadyForTerminal", "Inbound" ].includes(job.status)) target = "inbound-close";
    // Lock Location on a stored House sent the user to Move: stay there until the move is done.
    if (state.inboundMoveHouse === job.houseNumber && job.locationId) target = "inbound-move";
    const targetIndex = {
        "inbound-doc": 1,
        "inbound-scan": 2,
        "inbound-putaway": 3,
        "inbound-move": 3,
        "inbound-close": 4
    }[target] ?? 1;
    $("#inboundFlowSummary")?.querySelectorAll("span").forEach((item, index) => {
        item.classList.toggle("active", index === targetIndex);
        item.classList.toggle("done", index < targetIndex);
    });
    $$("#tab-inbound [data-operation-target]").forEach(button => {
        const optionalMove = button.dataset.operationTarget === "inbound-move" && Boolean(job.locationId);
        const flightReview = button.dataset.operationTarget === "inbound-scan" && [ "Stored", "ReadyForTerminal", "Inbound" ].includes(job.status);
        button.disabled = button.dataset.operationTarget !== target && !optionalMove && !flightReview;
    });
    showOperation(target);
}

function renderBillingGuide() {
    const job = findAnyJob(state.billingUnlockedHouse);
    const unlocked = Boolean(job && state.billingUnlockedHouse === job.houseNumber);
    if ($("#billingWorkflowDetails")) $("#billingWorkflowDetails").hidden = !unlocked;
    if (!unlocked) return;
    const steps = $$("#billingWorkflowDetails .billing-step");
    let active = 0;
    if ([ "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ].includes(job.status)) active = 1;
    if ([ "InvoiceDrafted", "InvoiceSent", "Billed" ].includes(job.status)) active = 2;
    steps.forEach((step, index) => {
        step.hidden = index !== active;
    });
    const labels = [ "ตรวจเอกสาร", "สร้าง Draft", "ส่งและปิด" ];
    $("#billingFlowSummary").querySelectorAll("span").forEach((item, index) => {
        if (index === 0) return;
        item.classList.toggle("active", index - 1 === active);
        item.classList.toggle("done", index - 1 < active);
        if (labels[index - 1]) item.title = labels[index - 1];
    });
}

function renderGuidedModules() {
    renderPickupGuide();
    renderInboundGuide();
    renderBillingGuide();
}

function updateInboundInfo() {
    const house = normalizeHouseBarcode($("#scanHouse")?.value);
    const info = $("#inboundJobInfo");
    const currentLocation = $("#currentLocationInfo");
    if (!info) return;
    const job = findAnyJob(house);
    FlightUI.sync(job);
    const receiptPanel = $("#inboundReceiptPanel");
    if (receiptPanel) {
        receiptPanel.innerHTML = job ? ReceiptUI.panel(state.dashboard?.jobs || [], job, true, state.dashboard?.receiptMasters || []) + (window.ReceiptCorrection ? ReceiptCorrection.wh(job) : "") : "";
        window.ReceiptCorrection?.bindWh(receiptPanel, { api, refresh, toast, runAction });
        receiptPanel.querySelector('[data-receipt-save]')?.addEventListener('click', event => runAction(event.currentTarget, async () => {
            const result = await api('/api/inbound/receive-counts', ReceiptUI.payload(receiptPanel));
            if (result.queued) return toast('เก็บคำขอไว้รอ Sync ยังไม่ยืนยันยอดรับ');
            await refresh();
            toast('บันทึกยอดรับสะสมแล้ว');
        }));
    }
    if ($("#closeInboundBtn")) $("#closeInboundBtn").disabled = !job || !InboundReceipts.house(job).complete;
    if (!job) {
        info.className = "soft-note warning";
        info.innerHTML = "<strong>ไม่พบ House</strong><span>กรุณาสแกนหรือกรอก House Number ให้ถูกต้อง</span>";
        if (currentLocation) {
            currentLocation.className = "soft-note warning";
            currentLocation.innerHTML = "<strong>Location ปัจจุบัน: -</strong><span>ยังไม่พบงานสำหรับ House นี้</span>";
        }
        return;
    }
    const isSpecial = /wd|western digital|special|lithium/i.test(`${job.customerName || ""} ${job.productType || ""}`);
    $("#wdInboundCard")?.classList.toggle("warning", isSpecial);
    info.className = "soft-note ok";
    info.innerHTML = `\n    <strong>${job.houseNumber} · ${jobStatusTh(job.status)}</strong>\n    <span>${job.customerName || "-"} · Flight ${job.flightNo || "-"} · ${job.destination || job.routeType || "WH3"}</span>`;
    if (currentLocation) {
        currentLocation.className = job.locationId ? "soft-note ok" : "soft-note";
        currentLocation.innerHTML = `\n      <strong>Location ปัจจุบัน: ${job.locationId || "ยังไม่ได้จัดเก็บ"}</strong>\n      <span>${job.locationMovedAt ? `ย้ายล่าสุด ${job.locationMovedAt}` : "ล็อกตำแหน่งหรือย้ายตำแหน่งได้จากช่อง Location ID"}</span>\n    `;
    }
}

function scanApiUrl() {
    return window.SMART_LOGISTICS_SCAN_API || `${API_BASE}/api/scan-barcode`;
}

async function uploadScanImage(blob) {
    const res = await fetch(scanApiUrl(), {
        method: "POST",
        headers: {
            "Content-Type": blob.type || "image/jpeg"
        },
        body: blob
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Scanner service unavailable");
    return Array.isArray(data.barcodes) ? data.barcodes : [];
}

async function compressImageFile(file, maxWidth = 1280) {
    if (!file.type.startsWith("image/")) return file;
    const bitmap = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image;
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = reject;
        img.src = url;
    });
    const scale = bitmap.naturalWidth > maxWidth ? maxWidth / bitmap.naturalWidth : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .8));
}

async function handleScanFileUpload(file, options = {}) {
    if (!file) return;
    toast("กำลังถอดรหัสบาร์โค้ด… / Decoding barcode…");
    const blob = await compressImageFile(file);
    const barcodes = await uploadScanImage(blob);
    const match = barcodes.map(normalizeHouseBarcode).find(code => code && findAnyJob(code));
    if (!match) throw new Error("ไม่พบ Barcode ในรูป — ถ่ายให้ชัด/ใกล้ขึ้น / No barcode found in photo");
    if (options.onDetected) options.onDetected(match); else applyScannedHouse(match, "camera");
}

function pickupGroupKey(job) {
    const key = [ job.pickupDate || "", job.customerName || "", job.pickupLocation || job.startPlace || "", job.driverName || job.driverId || "", job.vehiclePlate || "" ].join("|");
    // A House added to a running round is its own pickup, even at a point the driver already loaded.
    return job.roundJoin?.requestId ? `${key}|join:${job.roundJoin.requestId}` : key;
}

function pickupGroups() {
    const map = new Map;
    for (const job of visibleDriverJobs()) {
        const key = pickupGroupKey(job);
        if (!map.has(key)) {
            map.set(key, {
                key: key,
                customerName: job.customerName || "-",
                pickupLocation: job.pickupLocation || job.startPlace || "Customer warehouse",
                jobs: []
            });
        }
        map.get(key).jobs.push(job);
    }
    return Array.from(map.values()).sort((a, b) => b.jobs.length - a.jobs.length);
}

function jobsFromSelection(value = $("#driverJobSelect")?.value) {
    if (!value) return [];
    if (value.startsWith("group::")) {
        const key = decodeURIComponent(value.replace("group::", ""));
        return pickupGroups().find(group => group.key === key)?.jobs || [];
    }
    const job = findJob(value);
    return job ? [ job ] : [];
}

function currentPickupJob() {
    return jobsFromSelection()[0] || findJob($("#driverHouse")?.value);
}

function isSpecialOrWd(job = currentPickupJob()) {
    const pickupCase = $("#driverPickupCase")?.value || job?.pickupCase || "";
    const customer = ($("#driverCustomerName")?.value || job?.customerName || "").toLowerCase();
    return pickupCase === "SpecialMD" || customer.includes("wd") || customer.includes("western digital");
}

function updatePickupFlowNotice(job = currentPickupJob()) {
    const notice = $("#driverFlowNotice");
    if (!notice) return;
    const pickupCase = $("#driverPickupCase").value;
    notice.classList.toggle("warning", pickupCase === "SpecialMD");
    notice.querySelector("strong").textContent = pickupCase === "SpecialMD" ? "งานพิเศษ/MD: คนขับต้องไปรับ Cargo Pickup Form ที่ WH3" : "งานทั่วไป: คนขับกรอก/เขียน Cargo Pickup Form เองได้";
    notice.querySelector("span").textContent = pickupCase === "SpecialMD" ? "หลังรับฟอร์มแล้วให้เริ่มรอบรับสินค้า และกดถึงจุดรับเมื่อรถถึงคลังลูกค้า" : "เริ่มรอบรับสินค้า แล้วกดถึงจุดรับสินค้าเมื่อรถถึงคลังลูกค้า";
}

// A House split over several trucks: this driver carries only their share.
function renderSplitNotice(jobs) {
    const box = $("#driverSplitNotice");
    if (!box) return;
    const split = (jobs || []).filter(job => Number(job.splitLegCount) > 1);
    box.hidden = !split.length;
    box.innerHTML = split.map(job => {
        const after = job.splitFollowsMainTruck ? `<small>ใบตรวจปล่อยครบแล้ว ลงของพร้อมคันหลักที่ Dock${job.driverRouteStatus === "Available" ? " · ลงของเสร็จแล้ว รถว่าง" : ""}</small>` : `<small>House จะเป็น "รับแล้ว" เมื่อทุกคันรับครบ</small>`;
        return `<p><b>${escapeHtmlMobile(job.houseNumber)}</b> แบ่ง ${Number(job.splitLegCount)} คัน · คันนี้ (คันที่ ${Number(job.splitLegIndex)}) รับ <b>${escapeHtmlMobile(job.pieceCount)}</b> จาก ${escapeHtmlMobile(job.splitTotalPieceCount)} กล่อง${after}</p>`;
    }).join("");
}

function checkedPickupItems() {
    return $$(".pickup-check:checked").map(input => input.value);
}

function validatePickupFlow({requireLoaded: requireLoaded = false} = {}) {
    syncPickupItemsText();
    const missing = [];
    if (!state.pickupStartTime) missing.push("กดถึงจุดรับสินค้าแล้วก่อนรับสินค้า");
    if ($$(".pickup-check").length && checkedPickupItems().length < $$(".pickup-check").length) missing.push("ติ๊กตรวจสินค้าให้ครบทุกข้อ");
    if (!$("#driverPickupItems").value.trim()) missing.push("เพิ่ม House/Destination อย่างน้อย 1 งาน");
    if (requireLoaded && !state.cargoLoaded) missing.push("กดโหลดสินค้าขึ้นรถก่อนจบงาน");
    const hasSimulatedEvidence = state.simulatedPickupEvidenceHouse === primaryHouseNumber() && isSimulatedPickupEvidenceEligible();
    if (requireLoaded && !hasSimulatedEvidence && !$("#productImages")?.files?.length) missing.push("แนบรูปสินค้าก่อนจบงาน");
    if (requireLoaded && !hasSimulatedEvidence && !$("#cargoImages")?.files?.length) missing.push("แนบรูปใบ Cargo Pickup Form ที่เซ็นแล้วก่อนจบงาน");
    if (requireLoaded && !hasSimulatedEvidence && !$("#doorClosedImages")?.files?.length) missing.push("แนบรูปปิดประตูตู้/ท้ายรถก่อนจบงาน (กฎ Audit)");
    const _dests = pickupRowsFromInputs().map(row => (row.destination || "").toUpperCase()).filter(Boolean);
    const _nonWh3 = _dests.filter(d => d !== "WH3");
    if (requireLoaded && pickupCountMismatches().length && ($("#pickupCountMismatchReason")?.value || "").trim().length < 3) missing.push("จำนวนรับไม่ตรงแผน กรุณากรอกเหตุผล");
    if (_nonWh3.length) missing.push(`ตามกฎประชุม สินค้าต้องกลับเข้า WH3 ก่อนส่ง Terminal — พบปลายทาง ${[ ...new Set(_nonWh3) ].join(", ")} กรุณาเปลี่ยนเป็น WH3`);
    if (missing.length) throw new Error(missing.join(" / "));
}

function toast(message) {
    const el = $("#toast");
    el.textContent = localizeText(message);
    el.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => el.classList.remove("show"), 3e3);
}

function showMobileActionModal(title, message, kind = "success") {
    const modal = $("#mobileActionModal");
    if (!modal) return;
    // A failure must never look like a success: swap the ✓ for a warning mark.
    const icon = modal.querySelector(".mobile-action-icon");
    if (icon) {
        icon.textContent = kind === "error" ? "!" : "✓";
        icon.classList.toggle("is-error", kind === "error");
    }
    modal.querySelector(".mobile-action-modal")?.setAttribute("role", kind === "error" ? "alertdialog" : "dialog");
    $("#mobileActionTitle").textContent = localizeText(title);
    $("#mobileActionMessage").textContent = localizeText(message);
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
}

function closeMobileActionModal() {
    const modal = $("#mobileActionModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
}

function pickupRoundKeyForMobile(job) {
    const explicit = job?.transportRoundId || job?.pickupBatchId || job?.batchId;
    if (explicit) return `explicit:${explicit}`;
    if (job?.driverId && job?.vehiclePlate && job?.routeStartedAt) {
        const startedAt = new Date(job.routeStartedAt);
        if (Number.isFinite(startedAt.getTime())) return `driver-start:${job.driverId}|${job.vehiclePlate}|${startedAt.toISOString()}`;
    }
    return "";
}

function pickupRoundJobsForMobile() {
    const selected = jobsFromSelection();
    if (!selected.length) return [];
    const keys = new Set(selected.map(pickupRoundKeyForMobile).filter(Boolean));
    const driverIds = new Set(selected.map(job => String(job.driverId || "")));
    const expanded = keys.size ? visibleDriverJobs().filter(job =>
        driverIds.has(String(job.driverId || "")) && keys.has(pickupRoundKeyForMobile(job))
    ) : selected;
    return expanded;
}

function releaseDocumentRoundJobs() {
    const all = pickupRoundJobsForMobile().filter(job => [ "AwaitingReleaseDocument", "WaitingForDock" ].includes(job.status) || [ "ArrivedWH3", "ReleasedForDock" ].includes(job.driverRouteStatus));
    // Partial unload: Houses the WH3 lead kept on the truck wait for their own documents.
    const free = all.filter(job => !job.heldOnTruck);
    return free.some(job => job.status === "AwaitingReleaseDocument") || !all.some(job => job.heldOnTruck) ? free : all.filter(job => job.heldOnTruck);
}

function updateReleaseDocumentProgress() {
    const cards = $$("#releaseDocumentHouseList .release-document-card");
    const complete = cards.filter(card => card.querySelector(".release-document-file")?.files?.length);
    cards.forEach(card => {
        const ready = Boolean(card.querySelector(".release-document-file")?.files?.length);
        card.classList.toggle("complete", ready);
        card.querySelector(".release-document-status").textContent = ready ? "แนบแล้ว" : "ยังไม่แนบ";
    });
    const progress = $("#releaseDocumentProgress");
    if (progress) {
        progress.textContent = `ความครบถ้วน ${complete.length}/${cards.length} House`;
        progress.classList.toggle("complete", cards.length > 0 && complete.length === cards.length);
    }
    if ($("#releaseDocumentSubmitBtn")) $("#releaseDocumentSubmitBtn").disabled = !cards.length || complete.length !== cards.length;
}

function closeReleaseDocumentSheet() {
    const sheet = $("#releaseDocumentSheet");
    if (sheet) sheet.hidden = true;
}

function openReleaseDocumentSheet() {
    const jobs = releaseDocumentRoundJobs().filter(job => job.status === "AwaitingReleaseDocument" && job.driverRouteStatus === "ArrivedWH3");
    if (!jobs.length) return showMobileActionModal("ยังเปิดใบตรวจปล่อยไม่ได้", "ต้องยืนยันว่ารถถึง WH3 ก่อน และงานต้องอยู่ในสถานะรอใบตรวจปล่อย", "error");
    const list = $("#releaseDocumentHouseList");
    list.replaceChildren();
    jobs.forEach(job => {
        const card = document.createElement("article");
        card.className = "release-document-card";
        card.dataset.houseNumber = job.houseNumber;
        card.innerHTML = `
          <div class="release-document-card-head"><strong>${escapeHtmlMobile(job.houseNumber)}</strong><span class="release-document-status">ยังไม่แนบ</span></div>
          <small>${escapeHtmlMobile(job.customerName || "-")} · ตามใบงาน ${escapeHtmlMobile(mobilePackingSummary([job]))}</small>
          <label>เลขที่ใบตรวจปล่อย (ถ้ามี)</label>
          <input class="release-document-number" autocomplete="off" placeholder="เลขอ้างอิงของ House นี้">
          <label>ภาพหรือไฟล์ใบตรวจปล่อย</label>
          <input class="release-document-file" data-required type="file" accept="image/*,application/pdf" capture="environment" multiple>
          ${isTestEvidenceJob(job) ? '<button type="button" class="fo-primary-btn outline release-document-test">ใส่ภาพทดสอบ (งานทดสอบเท่านั้น)</button>' : ""}
        `;
        card.querySelector(".release-document-test")?.addEventListener("click", () => fillTestEvidenceInput(card.querySelector(".release-document-file"), "ใบตรวจปล่อย", job.houseNumber));
        card.querySelector(".release-document-file").addEventListener("change", updateReleaseDocumentProgress);
        list.appendChild(card);
    });
    const first = jobs[0];
    $("#releaseDocumentRoundSummary").textContent = `รถ ${first.vehiclePlate || "ไม่ระบุทะเบียน"} · ${jobs.length} House · ต้องแนบหลักฐานแยกราย House`;
    $("#releaseDocumentSheet").hidden = false;
    updateReleaseDocumentProgress();
}

async function submitReleaseDocuments() {
    const jobs = releaseDocumentRoundJobs().filter(job => job.status === "AwaitingReleaseDocument" && job.driverRouteStatus === "ArrivedWH3");
    const cards = $$("#releaseDocumentHouseList .release-document-card");
    if (!jobs.length || cards.length !== jobs.length) throw new Error("รายการ House บนรอบรถเปลี่ยนแปลง กรุณาปิดแล้วเปิดหน้าต่างใหม่");
    const releaseDocuments = [];
    for (const card of cards) {
        const input = card.querySelector(".release-document-file");
        if (!input.files?.length) throw new Error(`กรุณาแนบใบตรวจปล่อย House ${card.dataset.houseNumber}`);
        releaseDocuments.push({
            houseNumber: card.dataset.houseNumber,
            documentNumber: card.querySelector(".release-document-number").value.trim(),
            files: await filesToCompressedBase64(input)
        });
    }
    const result = await api("/api/pickup/release-document", {
        releaseDocuments,
        houseNumber: jobs[0].houseNumber,
        houseNumbers: jobs.map(job => job.houseNumber),
        userId: state.currentUserId
    });
    closeReleaseDocumentSheet();
    await refresh();
    const count = Number(result.updatedCount || result.jobs?.length || jobs.length);
    showMobileActionModal("ได้รับใบตรวจปล่อยครบแล้ว", `บันทึกหลักฐานแยกครบ ${count} House และส่งรถเข้าคิวรอเข้าล็อกแล้ว งานคนขับยังไม่จบจนกว่าจะลงสินค้าครบ`);
}

// Pickup units per House. Codes match receipt-core, so WH3 receives the same units.
const PICKUP_UNITS = [ [ "PLT", "พาเลท" ], [ "CTN", "กล่อง" ], [ "BUNDLE", "มัด" ] ];

// The plan of a House in pickup units, or null when it is unknown, in other
// units (Mixed, pieces) or split over several trucks.
function pickupPlannedUnits(job) {
    if (!job || (Array.isArray(job.splitLegs) && job.splitLegs.length > 1)) return null;
    const plan = window.InboundReceipts?.planned?.(job);
    if (!plan?.known) return null;
    return Object.keys(plan.counts).every(unit => PICKUP_UNITS.some(([code]) => code === unit)) ? plan.counts : null;
}

function pickupUnitLabel(counts) {
    return PICKUP_UNITS.filter(([code]) => counts[code]).map(([code, name]) => `${counts[code]} ${name}`).join(" + ");
}

// Row values for a House: what the driver already counted, else the plan.
function pickupRowValues(item) {
    return {
        houseNumber: item.houseNumber,
        destination: item.destination || item.routeType || "WH3",
        counts: item.pickupReceivedCounts || pickupPlannedUnits(item) || {}
    };
}

// The only House row cannot be removed, so its remove button is hidden.
function syncPickupRemoveButtons() {
    const rows = $$("#driverPickupItemRows .pickup-item-row");
    rows.forEach(row => { const b = row.querySelector(".remove-row"); if (b) b.hidden = rows.length < 2; });
}

function addPickupItemRow(values = {}) {
    const list = $("#driverPickupItemRows");
    if (!list) return;
    const row = document.createElement("div");
    row.className = "pickup-item-row";
    const counts = values.counts || {};
    const unitInputs = PICKUP_UNITS.map(([code, name]) => `<label class="pickup-unit"><span>${name}</span><input class="pickup-unit-count" data-unit="${code}" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="${counts[code] ?? ""}"></label>`).join("");
    row.innerHTML = `\n    <input class="pickup-house" placeholder="House Number" value="${escapeHtmlMobile(values.houseNumber || "")}">\n    <select class="pickup-destination">\n      <option value="WH3">WH3 เข้าคลัง</option>\n      <option value="TG">TG ส่งออก</option>\n      <option value="TGINT">TGINT ส่งออก</option>\n      <option value="BFS">BFS ส่งออก</option>\n    </select>\n    <div class="pickup-units" role="group" aria-label="จำนวนรับแยกหน่วย">${unitInputs}</div>\n    <small class="pickup-plan"></small>\n    <button class="remove-row" type="button" aria-label="ลบแถว House นี้">ลบแถวนี้</button>\n  `;
    list.appendChild(row);
    row.querySelector(".pickup-destination").value = values.destination || "WH3";
    row.querySelector(".remove-row").addEventListener("click", () => {
        row.remove();
        syncPickupItemsText();
        syncPickupRemoveButtons();
    });
    row.querySelectorAll("input, select").forEach(input => input.addEventListener("input", syncPickupItemsText));
    syncPickupItemsText();
    syncPickupRemoveButtons();
}

function syncPickupItemsText() {
    const target = $("#driverPickupItems");
    if (!target) return "";
    const rows = pickupRowsFromInputs();
    target.value = rows.map(row => `${row.houseNumber},${row.destination},${row.carton}`).join("\n");
    const pieceCount = $("#driverPieceCount");
    if (pieceCount) pieceCount.value = rows.reduce((sum, row) => sum + Number(row.carton || 0), 0) || "";
    rows.forEach(row => {
        const job = findJob(row.houseNumber);
        const plan = pickupPlannedUnits(job);
        const hint = row.element?.querySelector(".pickup-plan");
        if (hint) hint.textContent = plan ? `แผน ${pickupUnitLabel(plan)}` : job ? "ยังไม่มีแผนแยกหน่วย · กรอกตามที่รับจริง" : "";
    });
    const endPlace = $("#driverEndPlace");
    if (endPlace) endPlace.value = computedEndPlaceFromRows(rows) || "คำนวณจากปลายทางของแต่ละ House";
    renderPickupCountMismatch(rows);
    return target.value;
}

// Received vs planned per House. The server refuses a mismatch without a
// reason, so the field appears as soon as a count differs.
function pickupCountMismatches(rows = pickupRowsFromInputs()) {
    return rows.map(row => {
        const plan = pickupPlannedUnits(findJob(row.houseNumber));
        if (!plan || !Object.keys(row.counts).length) return null;
        const same = [ ...new Set([ ...Object.keys(plan), ...Object.keys(row.counts) ]) ].every(unit => (plan[unit] || 0) === (row.counts[unit] || 0));
        return same ? null : { houseNumber: row.houseNumber, planned: plan, received: row.counts };
    }).filter(Boolean);
}

function renderPickupCountMismatch(rows) {
    const box = $("#pickupCountMismatch");
    if (!box) return;
    const list = pickupCountMismatches(rows);
    box.hidden = !list.length;
    const ul = $("#pickupCountMismatchList");
    if (ul) ul.innerHTML = list.map(m => `<li><b>${escapeHtmlMobile(m.houseNumber)}</b> แผน ${escapeHtmlMobile(pickupUnitLabel(m.planned))} · รับจริง ${escapeHtmlMobile(pickupUnitLabel(m.received) || "0")}</li>`).join("");
}

function pickupRowsFromInputs() {
    return $$("#driverPickupItemRows .pickup-item-row").map(row => {
        const houseNumber = row.querySelector(".pickup-house").value.trim();
        const destination = row.querySelector(".pickup-destination").value;
        const counts = {};
        row.querySelectorAll(".pickup-unit-count").forEach(input => {
            const n = Number(input.value);
            if (input.value.trim() !== "" && Number.isInteger(n) && n > 0) counts[input.dataset.unit] = n;
        });
        const carton = Object.values(counts).reduce((sum, n) => sum + n, 0);
        return houseNumber ? {
            houseNumber: houseNumber,
            destination: destination,
            counts: counts,
            carton: carton ? String(carton) : "",
            element: row
        } : null;
    }).filter(Boolean);
}

// Per-House unit counts for /api/pickup/complete, for the Houses of this
// pickup. Boxes are sent as typed so the server can say which one is wrong.
function pickupUnitCountsPayload() {
    const houses = pickupHouseNumbers();
    return $$("#driverPickupItemRows .pickup-item-row").map(row => {
        const houseNumber = row.querySelector(".pickup-house").value.trim();
        if (!houses.includes(houseNumber)) return null;
        const counts = {};
        row.querySelectorAll(".pickup-unit-count").forEach(input => {
            if (input.value.trim() !== "") counts[input.dataset.unit] = input.value.trim();
        });
        return { houseNumber, counts };
    }).filter(Boolean);
}

function computedEndPlaceFromRows(rows) {
    const destinations = Array.from(new Set(rows.map(row => row.destination).filter(Boolean)));
    if (!destinations.length) return "";
    return destinations.length === 1 ? destinations[0] : destinations.join(" / ");
}

function clearPickupItemRows() {
    $("#driverPickupItemRows").innerHTML = "";
    syncPickupItemsText();
}

function renderDriverCsHandoff(jobs) {
    const box = $("#driverCsHandoff");
    if (!box) return;
    box.hidden = !jobs.length;
    box.setAttribute("data-no-i18n", "true");
    box.innerHTML = jobs.map(job => `<div><strong>House ${escapeHtmlMobile(job.hawbNumber || job.houseNumber)}</strong><br>Onhand ${escapeHtmlMobile(job.onhandNumber || job.houseNumber)} · Master ${escapeHtmlMobile(job.mawbNumber || job.masterNumber || "รอยืนยัน")}<br>Invoice: ${escapeHtmlMobile(job.csInvoiceNo || job.invoiceNo || "-")}<br>ผู้ติดต่อ: ${escapeHtmlMobile(job.csContactName || job.contactPerson || job.contact || "-")}<br>โทร: ${escapeHtmlMobile(job.csContactPhone || job.pickupPhone || job.tel || "-")}<br>คนขับ: ${escapeHtmlMobile(job.driverName || "-")} · รถ ${escapeHtmlMobile(job.vehiclePlate || "-")}</div>`).join("<hr>");
}

function resetPickupEvidenceForSelection(selectionKey) {
    if (state.pickupEvidenceSelection === selectionKey) return;
    state.pickupEvidenceSelection = selectionKey;
    state.pickupStartTime = null;
    state.simulatedPickupEvidenceHouse = "";
    $$(".pickup-check").forEach(input => { input.checked = false; });
    [ "productImages", "cargoImages", "doorClosedImages", "driverHandoverName" ].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.value = "";
    });
}

function applyDriverJob(houseNumber) {
    const today = (new Date).toISOString().slice(0, 10);
    $("#driverPickupDate").value ||= today;
    const selectedJobs = jobsFromSelection(houseNumber);
    resetPickupEvidenceForSelection(JSON.stringify(selectedJobs.map(job => job.houseNumber).sort()));
    if(selectedJobs[0]&&currentUser()?.role==='Driver')localStorage.setItem(`scdDriverSelectedHouse:${currentUser().id}`,selectedJobs[0].houseNumber);
    renderDriverCsHandoff(selectedJobs);
    if (!houseNumber || !selectedJobs.length) {
        if ($("#driverGroupSummary")) $("#driverGroupSummary").hidden = true;
        state.cargoLoaded = false;
        $("#loadCargoBtn")?.classList.remove("loaded");
        if ($("#loadCargoBtn")) $("#loadCargoBtn").textContent = "โหลดสินค้าขึ้นรถ / Load Cargo";
        $("#driverHouse").value = "";
        $("#driverPickupCase").value = "GeneralManual";
        $("#driverCustomerName").readOnly = false;
        $("#driverStartPlace").readOnly = false;
        $("#driverVehiclePlate").readOnly = false;
        updatePickupFlowNotice(null);
        return;
    }
    const job = selectedJobs[0];
    const isGroup = selectedJobs.length > 1;
    state.pickupStartTime = job.checkInAt || state.pickupStartTime;
    const summary = $("#driverGroupSummary");
    if (summary) {
        summary.hidden = !isGroup;
        if (isGroup) {
            const destinations = Array.from(new Set(selectedJobs.map(item => item.destination || item.routeType || "WH3"))).join(", ");
            const packing = mobilePackingSummary(selectedJobs);
            summary.innerHTML = `\n        <strong>กลุ่มงานรับที่เดียวกัน ${selectedJobs.length} งาน</strong>\n        <span>${escapeHtmlMobile(job.customerName)} · ${escapeHtmlMobile(job.pickupLocation || job.startPlace || "Customer warehouse")}</span>\n        <span>รวม ${escapeHtmlMobile(packing)} · ปลายทาง ${escapeHtmlMobile(destinations)}</span>\n      `;
        }
    }
    state.cargoLoaded = selectedJobs.every(item => Boolean(item.loadedAt || [ "Loading", "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock" ].includes(item.status)));
    $("#loadCargoBtn")?.classList.toggle("loaded", state.cargoLoaded);
    if ($("#loadCargoBtn")) $("#loadCargoBtn").textContent = state.cargoLoaded ? "โหลดขึ้นรถแล้ว / Cargo loaded" : "โหลดสินค้าขึ้นรถ / Load Cargo";
    $("#driverHouse").value = job.houseNumber;
    $("#driverPickupCase").value = job.pickupCase || (job.customerName?.toLowerCase().includes("wd") ? "SpecialMD" : "GeneralManual");
    $("#driverPickupDate").value = job.pickupDate || today;
    $("#driverCustomerName").value = job.customerName || "";
    $("#driverVehiclePlate").value = job.vehiclePlate || "";
    $("#driverStartPlace").value = job.pickupLocation || job.startPlace || "";
    $("#driverEndPlace").value = "";
    $("#driverCustomerName").readOnly = Boolean(job.adminPrepared || job.cargoFormMode === "AdminPrepared");
    $("#driverStartPlace").readOnly = Boolean(job.adminPrepared || job.cargoFormMode === "AdminPrepared");
    $("#driverVehiclePlate").readOnly = Boolean(job.adminPrepared || job.cargoFormMode === "AdminPrepared");
    clearPickupItemRows();
    const rows = selectedJobs.map(item => {
        const saved = Array.isArray(item.pickupItems) ? item.pickupItems.find(entry => entry.houseNumber === item.houseNumber) : null;
        return { ...pickupRowValues(item), destination: saved?.destination || item.destination || item.routeType || "WH3" };
    });
    rows.forEach(row => addPickupItemRow(row));
    $("#driverEndPlace").value = computedEndPlace() || "คำนวณจากปลายทางของแต่ละ House";
    updatePickupFlowNotice(job);
    renderSplitNotice(selectedJobs);
    renderSimulatedPickupEvidenceControl();
}

function primaryHouseNumber() {
    const selected = $("#driverJobSelect").value;
    const selectedJobs = jobsFromSelection(selected);
    if (selectedJobs.length) return selectedJobs[0].houseNumber;
    syncPickupItemsText();
    const firstRow = $("#driverPickupItems").value.split(/\r?\n/).find(Boolean);
    return firstRow ? firstRow.split(",")[0].trim() : "";
}

function pickupHouseNumbers() {
    syncPickupItemsText();
    return Array.from(new Set($("#driverPickupItems").value.split(/\r?\n/).map(line => line.split(",")[0]?.trim()).filter(Boolean)));
}

function pickupDestinations() {
    return Array.from(new Set(pickupRowsFromInputs().map(row => row.destination).filter(Boolean)));
}

function computedEndPlace() {
    return computedEndPlaceFromRows(pickupRowsFromInputs());
}

function showTab(tab) {
    if (!allowedMobileTabs(currentUser()?.role).includes(tab)) return;
    $$(".action-card").forEach(button => button.classList.toggle("active", button.dataset.mobileTab === tab));
    $$(".mobile-panel[id^='tab-']").forEach(panel => panel.classList.toggle("active", panel.id === `tab-${tab}`));
    if (tab === "attendance") initAttendanceTab();
    if (tab === "quality") window.MobileQuality?.renderQuality();
    if (tab === "move") window.MoveTab?.init();
    if (tab === "photos") initPhotosTab();
}

function applyRoleVisibility() {
    applyMapNavVisibility();
    const user = currentUser();
    const allowed = allowedMobileTabs(user?.role);
    const scanCard = $("#smartScanCard");
    if (scanCard) scanCard.hidden = ![ "pickup", "inbound", "outbound" ].some(tab => allowed.includes(tab));
    $$(".action-card").forEach(button => {
        button.hidden = !allowed.includes(button.dataset.mobileTab);
    });
    // Warehouse drivers take goods from WH3 to the Terminal: their job button says so.
    const jobButton = $('.action-card[data-mobile-tab="pickup"]');
    const outboundDriver = user?.role === "Driver" && user.driverGroup === "Warehouse";
    if (jobButton && outboundDriver !== (jobButton.dataset.outbound === "1")) {
        jobButton.dataset.outbound = outboundDriver ? "1" : "";
        jobButton.querySelector("b").textContent = outboundDriver ? "งานขาออก" : "Pickup";
        jobButton.querySelector("small").textContent = outboundDriver ? "ส่ง Terminal" : "รับสินค้า";
    }
    const active = $(".action-card.active:not([hidden])")?.dataset.mobileTab;
    showTab(active || allowed[0] || "pickup");
}

function showOperation(target) {
    const button = $(`[data-operation-target="${target}"]`);
    const panel = button?.closest(".mobile-panel");
    if (!panel) return;
    panel.querySelectorAll("[data-operation-target]").forEach(item => {
        item.classList.toggle("active", item.dataset.operationTarget === target);
    });
    // Narrow phones scroll the one-row tab bar sideways: keep the chosen tab in sight.
    const menu = button.closest(".operation-menu");
    if (menu && menu.scrollWidth > menu.clientWidth) {
        menu.scrollLeft = button.offsetLeft - (menu.clientWidth - button.offsetWidth) / 2;
    }
    panel.querySelectorAll("[data-operation-section]").forEach(section => {
        section.classList.toggle("active", section.dataset.operationSection === target);
    });
}

// Test evidence on the driver's screen: when every House in the round may use test
// evidence (SIT House, or a registered test Master driven by a SIT account), steps use a
// test location and generated images stamped "ภาพทดสอบ", sent with simulation:true.
// The server accepts that only for those Houses; real jobs keep the camera and GPS.
const TEST_EVIDENCE_GPS = { gpsLat: 13.694, gpsLong: 100.7501 };
function pickupUsesTestEvidence() {
    const houses = pickupHouseNumbers();
    return houses.length > 0 && houses.every(isTestEvidenceHouse);
}
async function testEvidenceFile(title, house) {
    const c = document.createElement("canvas");
    c.width = 960; c.height = 720;
    const g = c.getContext("2d");
    g.fillStyle = "#fff7ed"; g.fillRect(0, 0, 960, 720);
    g.strokeStyle = "#ea580c"; g.lineWidth = 16; g.setLineDash([ 36, 22 ]); g.strokeRect(24, 24, 912, 672);
    g.fillStyle = "#9a3412"; g.textAlign = "center";
    g.font = "700 76px Tahoma, sans-serif"; g.fillText("ภาพทดสอบ", 480, 250);
    g.font = "600 40px Tahoma, sans-serif"; g.fillText("ไม่ใช่ภาพจริง · TEST EVIDENCE", 480, 320);
    g.font = "500 34px Tahoma, sans-serif";
    g.fillText(String(title || "").slice(0, 48), 480, 420);
    g.fillText("House " + (house || "-"), 480, 480);
    g.fillText(new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }), 480, 540);
    const blob = await new Promise(resolve => c.toBlob(resolve, "image/jpeg", .85));
    return new File([ blob ], "test-evidence-" + Date.now() + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
}
async function fillTestEvidenceInput(input, title, house) {
    if (!input) return;
    const box = new DataTransfer();
    box.items.add(await testEvidenceFile(title, house));
    input.files = box.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function requirePickupGps() {
    if (pickupUsesTestEvidence()) return { ...TEST_EVIDENCE_GPS, simulation: true };
    const p = await getGps();
    const valid = v => v !== null && v !== undefined && String(v).trim() !== "" && Number.isFinite(Number(v));
    if (!valid(p.gpsLat) || !valid(p.gpsLong) || Math.abs(Number(p.gpsLat)) > 90 || Math.abs(Number(p.gpsLong)) > 180)
        throw new Error("ไม่พบพิกัด GPS กรุณาเปิดตำแหน่งและลองใหม่ ยังไม่ได้บันทึกขั้นตอนนี้");
    return p;
}

function getGps() {
    return new Promise(resolve => {
        if (!navigator.geolocation) return resolve({});
        navigator.geolocation.getCurrentPosition(pos => resolve({
            gpsLat: pos.coords.latitude,
            gpsLong: pos.coords.longitude
        }), () => resolve({}), {
            enableHighAccuracy: true,
            timeout: 1e4,
            maximumAge: 0
        });
    });
}

// Bangkok time for photo stamps, e.g. "04 ธ.ค. 2569 16:09:12".
function photoStampTime(at = new Date) {
    return new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(at);
}

// GPS for photo stamps. One reading serves photos attached within a minute, so a batch of
// photos does not wait for GPS each time. Resolves null when location is off or not found.
let photoStampGpsCache = null;
function photoStampGps() {
    if (photoStampGpsCache && Date.now() - photoStampGpsCache.at < 60e3) return photoStampGpsCache.ready;
    const ready = new Promise(resolve => {
        if (!navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy }),
            () => resolve(null), { enableHighAccuracy: true, timeout: 6e3, maximumAge: 60e3 });
    });
    photoStampGpsCache = { at: Date.now(), ready };
    ready.then(gps => { if (!gps) photoStampGpsCache = null; });
    return ready;
}

function photoStampGpsText(gps) {
    return gps && Number.isFinite(gps.lat) && Number.isFinite(gps.lon) ? `GPS ${gps.lat.toFixed(5)}, ${gps.lon.toFixed(5)}` + (Number.isFinite(gps.accuracy) ? ` (±${Math.round(gps.accuracy)} ม.)` : "") : "GPS: ไม่มี";
}

// Draws the photo and adds a strip BELOW it with the time it was attached, who attached it and
// the GPS (when given), so nothing in the photo is covered.
function stampedPhotoCanvas(img, scale = 1, at = new Date, gps = undefined) {
    const W = Math.max(1, Math.round(img.width * scale));
    const H = Math.max(1, Math.round(img.height * scale));
    const fs = Math.max(16, Math.round(W / 28));
    const lines = gps === undefined ? 1 : 2;
    const strip = Math.round(fs * (lines === 1 ? 2 : 3.6));
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H + strip;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, W, H);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, H, W, strip);
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${fs}px Kanit, sans-serif`;
    ctx.textBaseline = "middle";
    const user = typeof currentUser === "function" ? currentUser() : null;
    const first = [ `แนบรูป ${photoStampTime(at)} (เวลาไทย)`, user ? [ user.code, user.name ].filter(Boolean).join(" ") : "" ].filter(Boolean).join(" · ");
    if (lines === 1) ctx.fillText(first, Math.round(fs * .6), H + strip / 2);
    else {
        ctx.fillText(first, Math.round(fs * .6), H + fs * 1.1);
        ctx.fillText(photoStampGpsText(gps), Math.round(fs * .6), H + fs * 2.5);
    }
    return canvas;
}

function fileToCompressedBase64(input, maxWidth = 1280, quality = .72) {
    const file = input.files?.[0];
    if (!file) return Promise.resolve({
        base64: "",
        mimeType: ""
    });
    if (file.type === "application/pdf") {
        return new Promise((resolve, reject) => {
            const reader = new FileReader;
            reader.onload = () => resolve({
                base64: reader.result,
                mimeType: file.type
            });
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }
    // uploadMeta returns {} for a photo that did not come from the in-app camera: only a
    // real live-camera capture (captureSource set) skips the strip.
    const meta = window.LivePhoto?.uploadMeta(file);
    const live = meta && meta.captureSource ? meta : null;
    // Live-camera photos already carry time and GPS; every other photo gets them in the strip.
    const gpsReady = live ? Promise.resolve(null) : photoStampGps();
    return new Promise((resolve, reject) => {
        const img = new Image;
        const reader = new FileReader;
        reader.onload = () => {
            img.onload = async () => {
                const scale = Math.min(1, maxWidth / img.width);
                const gps = await gpsReady;
                const canvas = live ? document.createElement("canvas") : null;
                const out = canvas || stampedPhotoCanvas(img, scale, new Date, gps);
                if (canvas) {
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                }
                resolve({
                    base64: out.toDataURL("image/jpeg", quality),
                    mimeType: "image/jpeg",
                    // Live-camera captures carry their capture time for the server check.
                    ...(live || {})
                });
            };
            img.onerror = reject;
            img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// Take one photo with the in-app live camera and prepare it for upload.
async function livePhotoUpload(title) {
    if (pickupUsesTestEvidence()) return fileToCompressedBase64({ files: [ await testEvidenceFile(title, primaryHouseNumber()) ] }, 1600, .85);
    if (!window.LivePhoto) throw new Error("โหลดกล้องในแอปไม่สำเร็จ กรุณารีเฟรชหน้า");
    const file = await window.LivePhoto.capture({ title });
    return fileToCompressedBase64({ files: [ file ] }, 1600, .85);
}

async function filesToCompressedBase64(input) {
    const files = Array.from(input.files || []);
    const results = [];
    for (const file of files) {
        results.push(await fileToCompressedBase64({
            files: [ file ]
        }));
    }
    return results;
}

async function runAction(button, task) {
    button.disabled = true;
    button.scdBusy = true;
    try {
        // One wait pop-up from the tap until the screen is updated, photo shrinking included.
        const work = async () => { await task(); await refresh(); };
        await (window.ScdBusy?.run ? window.ScdBusy.run(work) : work());
    } catch (error) {
        const message = error && error.message ? error.message : "เกิดข้อผิดพลาด กรุณาลองใหม่";
        // The short-lived toast was easy to miss on the final pickup step.
        // Keep it, but also present the actionable reason in a modal.
        showMobileActionModal("ยังดำเนินการไม่สำเร็จ", message, "error");
        toast(message);
    } finally {
        button.scdBusy = false;
        button.disabled = false;
        updatePickupSafetyButtons();
    }
}

function mobileAirportTiming(job, now = Date.now()) {
    const due = Date.parse(job.effectiveAirportDueAt || "");
    if (!Number.isFinite(due)) return {risk: "", label: "ยังไม่ทราบกำหนดถึงสนามบิน"};
    const arrived = Date.parse(job.terminalArrivedAt || job.cargoReceivedAt || "");
    if (Number.isFinite(arrived)) return arrived > due
        ? {risk: "Breached", label: "ถึงสนามบินหลังกำหนด"}
        : {risk: "", label: "ถึงสนามบินตามกำหนด"};
    if (now > due) return {risk: "Breached", label: "เลยกำหนดถึงสนามบิน"};
    const risk = job.flightRiskStatus || "";
    const riskTh = { DueToday: "ต้องส่งวันนี้", Warning: "ใกล้กำหนด", Urgent: "เร่งด่วน", Critical: "วิกฤต ใกล้เลยกำหนด", Breached: "เลยกำหนด" };
    return {risk, label: riskTh[risk] || "ยังไม่ถึงกำหนด"};
}

// Lithium document is uploaded once: Console Office or the Cargo Transfer may already have it.
function lithiumDocStillNeeded(job) {
    return Boolean(job?.requiresLithiumDocs && !(job.lithiumDocumentFileIds || []).length && !job.lithiumConsoleConfirmedAt && !job.cargoTransferLithiumAttached);
}

// What WH3 already confirmed comes pre-ticked at the Terminal; Check House only unticks what is missing.
const WH3_TO_TERMINAL_DOC = { permit: "permit", lithium_document: "lithium_doc" };
// Same rule as src/server/outbound-documents.cjs.
function outboundNeedsLithium(job) {
    return Boolean(job?.requiresLithiumDocs || /lithium|battery/i.test(String(job?.productType || job?.pickupCase || "")));
}
function prefillTerminalDocChecks(job) {
    if (!job || $("#terminalHouse")?.dataset.docPrefill === job.houseNumber) return;
    const done = new Set(Object.entries(WH3_TO_TERMINAL_DOC).filter(([wh3]) => (job.wh3PreDispatchChecklist || []).includes(wh3)).map(([, terminal]) => terminal));
    if (job.cargoTransferIssuedAt) done.add("cargo_transfer");
    $$(".terminal-doc-check").forEach(box => { box.checked = done.has(box.value); });
    if ($("#terminalHouse")) $("#terminalHouse").dataset.docPrefill = job.houseNumber;
}

function updateTerminalRequirements() {
    const job = findAnyJob(terminalHouseValue());
    const terminal = ($("#terminalDestination")?.value || job?.terminalDestination || job?.destination || "TG").toUpperCase();
    const terminalNotes = {
        TG: "TG: จองคิว ยืนยันทะเบียน/ช่องจอด เอกสารตัวจริง ชั่ง X-Ray แล้วโหลด",
        TGINT: "TG Inter: ติดตามเอกสารเข้มขึ้น และเฝ้าระวัง Re-X-Ray",
        BFS: "BFS: ระวังคิว/รถพ่วง เป้าลงสินค้า 30 นาที รวมงานสินค้าเดียวกันหลายคัน"
    };
    if ($("#terminalProfileNote")) $("#terminalProfileNote").textContent = ScdDest.isOther(terminal) ? "คลังอื่น: ทำขั้นตอนเดียวกับ TG และแจ้งชื่อคลังให้คนขับ" : terminalNotes[terminal] || terminalNotes.TG;
    const needsLithium = outboundNeedsLithium(job);
    $$(".lithium-only-check").forEach(item => {
        item.style.display = needsLithium ? "" : "none";
    });
    const aotLink = $("#mobileAotQueueLink");
    if (aotLink) {
        const url = String(window.SCD_AOT_QUEUE_URL || "");
        aotLink.hidden = !/^https:\/\//.test(url);
        if (!aotLink.hidden) aotLink.href = url;
    }
    $("#lithiumDocLabel").textContent = lithiumDocStillNeeded(job) ? "เอกสารลิเธียม (ต้องแนบ) / Lithium document (Required)"
        : job?.requiresLithiumDocs ? "เอกสารลิเธียมแนบไว้แล้ว ไม่ต้องแนบซ้ำ / Lithium document already attached" : "เอกสารเพิ่มเติม / Optional document";
    prefillTerminalDocChecks(job);
    const info = $("#terminalJobInfo");
    const locationInfo = $("#outboundLocationInfo");
    if (!info) return;
    if (!job) {
        info.className = "soft-note warning";
        info.innerHTML = "<strong>ไม่พบ House</strong><span>กรุณากรอก House หรือยิงบาร์โค้ดให้ถูกต้อง</span>";
        if (locationInfo) {
            locationInfo.className = "soft-note warning";
            locationInfo.innerHTML = "<strong>ยังไม่ทราบ Location</strong><span>ต้องเลือก House ที่มีงานในระบบก่อน</span>";
        }
        renderOutboundStepTrackers();
        return;
    }
    const airportTiming = mobileAirportTiming(job);
    const flightRisk = airportTiming.risk;
    const riskActive = [ "DueToday", "Warning", "Urgent", "Critical", "Breached" ].includes(flightRisk);
    info.className = riskActive || job.redFlag ? "soft-note warning" : "soft-note ok";
    info.innerHTML = `\n    <strong>${job.houseNumber} · ${jobStatusTh(job.status)}</strong>\n    <span>${job.mawbNumber ? `Master ${escapeHtmlMobile(job.mawbNumber)}` : "⚠ ยังไม่มี Master ต้องให้แอดมินใส่ก่อนปิดงาน"} · Flight ${job.flightNo || "-"} · ต้องถึงสนามบินก่อน ${job.effectiveAirportDueAt ? formatBangkokMobile(job.effectiveAirportDueAt) : "ยังคำนวณไม่ได้"} · ${escapeHtmlMobile(airportTiming.label)}${riskActive && job.mustNotMissFlight ? " · C/K NO-MISS" : ""}</span>\n  `;
    if (locationInfo) {
        const found = Boolean(job.outboundFoundAt);
        const hasLocation = Boolean(job.locationId);
        locationInfo.className = found ? "soft-note ok" : hasLocation ? "soft-note warning" : "soft-note";
        locationInfo.innerHTML = `\n      <strong>Location: ${job.locationId || "ยังไม่มีพิกัด / No location"}</strong>\n      <span>${found ? "สแกนเจอป้ายแล้ว / Label confirmed" : hasLocation ? "ไปที่ Location นี้ แล้วสแกนป้าย House เพื่อยืนยัน" : "ถ้างานนี้ไม่ได้เก็บใน WH3 ให้ข้ามไปขั้น Pick ได้"}</span>\n    `;
    }
    renderOutboundStepTrackers();
}

function bindEvents() {
    $('#terminalDestination')?.addEventListener('change', updateTerminalRequirements);
    $$(".action-card").forEach(button => button.addEventListener("click", () => showTab(button.dataset.mobileTab)));
    $$("[data-operation-target]").forEach(button => {
        button.addEventListener("click", () => showOperation(button.dataset.operationTarget));
    });
    $("#addDriverPickupItem").addEventListener("click", () => addPickupItemRow());
    $("#driverJobSelect").addEventListener("change", event => {
        state.pickupUnlockedSelection = "";
        applyDriverJob(event.target.value);
        renderPickupGuide();
    });
    $("#openPickupWorkflowBtn").addEventListener("click", () => {
        const selection = $("#driverJobSelect").value;
        if (!selection) return toast("กรุณาเลือกใบงานก่อน");
        state.pickupUnlockedSelection = selection;
        renderPickupGuide();
        $("#pickupWorkflowDetails").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
    $("#scanHouse").addEventListener("input", () => {
        const normalized = normalizeHouseBarcode($("#scanHouse").value);
        if (normalized !== $("#scanHouse").value.trim() && normalized.length >= 8) {
            $("#scanHouse").value = normalized;
        }
        updateInboundInfo();
    });
    $("#scanHouse").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            try {
                applyScannedHouse(event.currentTarget.value);
            } catch (error) {
                toast(error.message);
            }
        }
    });
    $("#confirmInboundHouseBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const typed = normalizeHouseBarcode($("#scanHouse").value);
        const ready = await ensureJobForScan(typed, null);
        if (ready) unlockInboundWorkflow(ready, "manual");
    }));
    $("#cameraScanBtn").addEventListener("click", () => {
        if (typeof openLiveScan === "function") {
            openLiveScan(async (house, detail) => {
                try {
                    const el = $("#scanHouse");
                    if (el) el.value = house;
                    if (detail?.mode === "dual") {
                        toast("⚠ สแกนได้บาร์คู่ (มี Master) — งานนี้เป็น Track คู่สำหรับส่งออก ตรวจสอบก่อนรับเข้าโกดัง");
                    } else if (detail?.pieceCount) {
                        toast(`สแกนแล้ว ${detail.pieceCount} ชิ้น (+${detail.pieces.join(", +")})`);
                    }
                    state.scannedPieces = detail?.pieces || [];
                    state.scannedMode = detail?.mode || "";
                    const ready = await ensureJobForScan(house, detail);
                    if (ready) unlockInboundWorkflow(ready, "camera");
                } catch (err) {
                    toast("เพิ่มงานไม่สำเร็จ: " + (err?.message || "ลองใหม่"));
                }
            });
        } else {
            $("#scanHouseFile")?.click();
        }
    });
    $("#scanHouseFile")?.addEventListener("change", event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) runAction(event.currentTarget, () => handleScanFileUpload(file));
    });
    $("#mobileLoginBtn").addEventListener("click", submitMobileLogin);
    $("#mobileLoginPassword").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            submitMobileLogin();
        }
    });
    const logoutMobile = async () => {
        // ระบบจำการเข้าสู่ระบบไว้ 30 วัน ไม่ต้องออกหลังเลิกงาน กันกดโดนโดยไม่ตั้งใจ
        if (!window.confirm("ออกจากระบบ?\n\nไม่ต้องออกหลังเลิกงาน ระบบจำไว้ให้แล้ว\nถ้าออก ต้องใส่รหัสใหม่เพื่อเข้าอีกครั้ง")) return;
        await stopAttendanceLocationTracking("logout", true);
        // End the session on the server too, so file links stop opening on this phone.
        try { await fetch(`${API_BASE}/api/auth/logout`, { method: "POST" }); } catch { /* offline: the token is still removed below */ }
        localStorage.removeItem(MOBILE_AUTH_KEY);
        localStorage.removeItem(MOBILE_SESSION_TOKEN_KEY);
        renderMobileAuthState();
        renderMobileLogin();
        toast("ออกจากระบบแล้ว / Logged out");
    };
    $("#mobileLogoutBtn").addEventListener("click", logoutMobile);
    $("#mobileHeaderLogoutBtn")?.addEventListener("click", logoutMobile);
    $("#attendanceLogoutBtn")?.addEventListener("click", logoutMobile);
    $("#mobileSaveCredentialBtn")?.addEventListener("click", saveMobileCredential);
    $("#mobileLanguageToggle").addEventListener("click", () => {
        state.lang = state.lang === "th" ? "en" : "th";
        localStorage.setItem("smartLogisticsLang", state.lang);
        applyLanguage();
        toast(state.lang === "en" ? "English mode" : "แสดงภาษาไทย");
    });
    $("#mobileFontScale")?.addEventListener("click", cycleMobileFontScale);
    applyMobileFontScale();
    if (new URLSearchParams(location.search).get("verified") === "device") {
        const camera = $(".att-camera-area"); if (camera) camera.hidden = true;
        const gps = $("#attGpsStatus"); if (gps) gps.insertAdjacentHTML("beforebegin", '<div class="soft-note ok att-pin-note"><b>ยืนยัน PIN และอุปกรณ์ประจำตัวแล้ว</b><br>ลงเวลาเข้าและออกได้อย่างละ 1 ครั้งต่อวัน</div>');
    }
    $("#driverPickupCase").addEventListener("change", () => updatePickupFlowNotice());
    $("#driverCustomerName").addEventListener("input", () => updatePickupFlowNotice());
    $("#terminalHouse").addEventListener("input", updateTerminalRequirements);
    $("#terminalHouse").addEventListener("change", event => {
        event.currentTarget.value = normalizeHouseBarcode(event.currentTarget.value);
        updateTerminalRequirements();
    });
    $("#terminalHouse").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            try {
                unlockOutboundWorkflow(event.currentTarget.value, "scanner");
            } catch (error) {
                toast(error.message);
            }
        }
    });
    $("#confirmOutboundHouseBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        unlockOutboundWorkflow($("#terminalHouse").value, "manual");
    }));
    $("#outboundCameraScanBtn").addEventListener("click", () => {
        if (typeof openLiveScan === "function") {
            openLiveScan((house, detail) => {
                const el = $("#terminalHouse");
                if (el) el.value = house;
                if (detail?.mode === "dual" && detail.master) {
                    state.scannedMasterAwb = detail.master;
                    state.scannedPieces = detail?.pieces || [];
                    toast(`บาร์คู่ ✓ Master ${detail.master} + House ${house}${detail.pieceCount ? ` · ${detail.pieceCount} ชิ้น` : ""}`);
                } else {
                    toast("⚠ ได้บาร์เดี่ยว — งานส่งออกควรมี Master ด้วย ลองสแกนบาร์บนของป้าย");
                }
                unlockOutboundWorkflow(house, "camera");
            });
        } else {
            $("#outboundScanFile")?.click();
        }
    });
    $("#outboundScanFile")?.addEventListener("change", event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) runAction(event.currentTarget, () => handleScanFileUpload(file, {
            onDetected: value => unlockOutboundWorkflow(value, "camera")
        }));
    });
    $("#changeOutboundHouseBtn").addEventListener("click", () => {
        state.outboundUnlockedHouse = "";
        state.outboundReturnMode = false;
        $("#terminalHouse").value = "";
        updateTerminalRequirements();
        $("#terminalHouse").focus();
    });
    $("#openReturnProcessBtn").addEventListener("click", () => {
        if (!state.outboundUnlockedHouse) return toast("กรุณาสแกน House ก่อนเปิดงานตีกลับ");
        state.outboundReturnMode = true;
        renderOutboundWorkflow();
    });
    $("#backToOutboundFlowBtn").addEventListener("click", () => {
        state.outboundReturnMode = false;
        renderOutboundWorkflow();
    });
    $("#tab-outbound").addEventListener("click", event => {
        const button = event.target.closest("[data-step-action]");
        if (!button) return;
        const tracker = button.closest(".step-tracker");
        runAction(button, async () => {
            await api("/api/activity/step", {
                houseNumber: terminalHouseValue(),
                userId: state.currentUserId,
                stepKey: tracker.dataset.stepKey,
                stepName: tracker.dataset.stepName,
                action: button.dataset.stepAction
            });
            toast(button.dataset.stepAction === "start" ? "เริ่มจับเวลาขั้นตอนแล้ว" : "จบขั้นตอนและบันทึกเวลาแล้ว");
        });
    });
    $("#outboundFoundScan").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.value = normalizeHouseBarcode(event.currentTarget.value);
            $("#locateGoodsBtn").click();
        }
    });
    $("#moveLocationId").addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            $("#moveLocationBtn").click();
        }
    });
    $("#closeMobileActionModal")?.addEventListener("click", closeMobileActionModal);
    $("#mobileActionModal")?.addEventListener("click", event => {
        if (event.target.id === "mobileActionModal") closeMobileActionModal();
    });
    $("#startPickupRouteBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await requirePickupGps();
        await api("/api/pickup/route-start", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            ...gps
        });
        await refresh();
        toast("เริ่มรอบรับสินค้าแล้ว");
    }));
    $("#checkInBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await requirePickupGps();
        const arrivalPhoto = await livePhotoUpload("ถึงจุดรับสินค้า · ถ่ายหน้าคลังลูกค้า");
        state.pickupStartTime = (new Date).toISOString();
        const saved = await api("/api/pickup/checkin", {
            arrivalPhoto,
            actionAt: new Date().toISOString(),
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            startTime: state.pickupStartTime,
            startPlace: $("#driverStartPlace").value.trim(),
            ...gps
        });
        await refresh();
        const timeLabel = new Date(state.pickupStartTime).toLocaleTimeString("th-TH", {
            hour: "2-digit",
            minute: "2-digit"
        });
        showMobileActionModal("ถึงจุดรับสินค้าแล้ว", `บันทึกเวลา ${timeLabel} · ${saved.job?.checkInGps ? "มีพิกัด GPS ที่บันทึกแล้ว" : "ยังไม่ยืนยันพิกัด GPS"} ขั้นตอนถัดไปคือสแกน House รับสินค้า`);
        toast("บันทึกถึงจุดรับสินค้าแล้ว");
    }));
    $("#pausePickupBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await getGps();
        await api("/api/pickup/pause", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            action: "pause",
            reason: $("#pickupPauseReason")?.value || "WarehouseDelay",
            note: $("#pickupPauseNote")?.value?.trim() || "",
            ...gps
        });
        toast("Paused KPI timer / หยุดเวลา KPI แล้ว");
    }));
    $("#resumePickupBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await getGps();
        await api("/api/pickup/pause", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            action: "resume",
            reason: $("#pickupPauseReason")?.value || "WarehouseDelay",
            note: $("#pickupPauseNote")?.value?.trim() || "",
            ...gps
        });
        toast("Resumed KPI timer / เริ่มนับเวลา KPI ต่อแล้ว");
    }));
    $("#loadCargoBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        validatePickupFlow();
        const gps = await requirePickupGps();
        await api("/api/pickup/load", {
            actionAt: new Date().toISOString(),
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            pickupCase: $("#driverPickupCase").value,
            checklist: checkedPickupItems(),
            pickupItems: syncPickupItemsText(),
            endPlace: computedEndPlace(),
            handoverName: $("#driverHandoverName").value.trim(),
            productImages: await filesToCompressedBase64($("#productImages")),
            cargoImages: await filesToCompressedBase64($("#cargoImages")),
            doorClosedImages: await filesToCompressedBase64($("#doorClosedImages")),
            ...gps
        });
        state.cargoLoaded = true;
        $("#loadCargoBtn").classList.add("loaded");
        $("#loadCargoBtn").textContent = "โหลดขึ้นรถแล้ว / Cargo loaded";
        showMobileActionModal("โหลดสินค้าขึ้นรถแล้ว", `บันทึกปลายทาง ${computedEndPlace()} แล้ว เก็บ Checklist และรูปครบแล้ว กดจบรับจุดนี้ แล้วตรวจว่ารับครบทุกจุดในรอบรถก่อนกลับ WH3`);
        toast("โหลดสินค้าขึ้นรถแล้ว / Cargo loaded");
    }));
    $("#simulatePickupEvidenceBtn")?.addEventListener("click", async () => {
        if (pickupUsesTestEvidence()) {
            const house = primaryHouseNumber();
            await fillTestEvidenceInput($("#productImages"), "รูปสินค้า/ฉลาก", house);
            await fillTestEvidenceInput($("#cargoImages"), "ใบ Cargo ลงชื่อแล้ว", house);
            await fillTestEvidenceInput($("#doorClosedImages"), "รูปปิดตู้/ท้ายรถ", house);
            $("#simulatePickupEvidenceBtn").textContent = "ใส่ภาพทดสอบแล้ว";
            updatePickupSafetyButtons();
            return toast("ใส่ภาพทดสอบครบ 3 ช่องแล้ว");
        }
        if (!isSimulatedPickupEvidenceEligible()) return toast("หลักฐานจำลองใช้ได้เฉพาะ House SIT ที่มอบหมายให้คนขับเท่านั้น");
        state.simulatedPickupEvidenceHouse = primaryHouseNumber();
        $("#simulatePickupEvidenceBtn").textContent = "สร้างหลักฐานจำลองแล้ว";
        toast("สร้างหลักฐานจำลองสำหรับ SIT แล้ว");
    });
    $("#completePickupBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        validatePickupFlow({
            requireLoaded: true
        });
        const gps = await requirePickupGps();
        const simulation = state.simulatedPickupEvidenceHouse === primaryHouseNumber() && isSimulatedPickupEvidenceEligible();
        const simulatedImage = { base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL7WQAAAABJRU5ErkJggg==", mimeType: "image/png" };
        const productImages = simulation ? [ simulatedImage ] : await filesToCompressedBase64($("#productImages"));
        const cargoImages = simulation ? [ simulatedImage ] : await filesToCompressedBase64($("#cargoImages"));
        const doorClosedImages = simulation ? [ simulatedImage ] : await filesToCompressedBase64($("#doorClosedImages"));
        await api("/api/pickup/complete", {
            actionAt: new Date().toISOString(),
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            startTime: state.pickupStartTime,
            ...gps,
            productImages: productImages,
            cargoImages: cargoImages,
            doorClosedImages: doorClosedImages,
            pickupCase: $("#driverPickupCase").value,
            checklist: checkedPickupItems(),
            pieceCount: $("#driverPieceCount").value,
            pickupItems: syncPickupItemsText(),
            pickupUnitCounts: pickupUnitCountsPayload(),
            handoverName: $("#driverHandoverName").value.trim(),
            endPlace: computedEndPlace(),
            countMismatchReason: pickupCountMismatches().length ? ($("#pickupCountMismatchReason")?.value || "").trim() : "",
            simulation: simulation || pickupUsesTestEvidence()
        });
        await refresh();
        const remaining = pickupRoundJobsForMobile().filter(job => !job.completedAt);
        if (remaining.length) {
            showMobileActionModal("รับสินค้าจุดนี้แล้ว", `ยังเหลือ ${remaining.length} House ในรอบรถนี้ ให้เลือกจุดรับถัดไปและรับให้ครบก่อนยืนยันถึง WH3`);
            toast(`รับจุดนี้แล้ว · เหลือ ${remaining.length} House ในรอบรถ`);
        } else {
            showMobileActionModal("รับสินค้าครบทั้งรอบรถแล้ว", "ครบทุก House ในรอบรถนี้แล้ว ขั้นตอนถัดไปคือเดินทางกลับ WH3 และยืนยันรถถึงคลัง");
            toast("รับครบทั้งรอบรถแล้ว · กลับ WH3");
        }
    }));
    $("#arriveAirportBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await requirePickupGps();
        const arrivalPhoto = await livePhotoUpload("ถึงสนามบิน · ถ่ายรถ/จุดเข้าเขตสนามบิน");
        const result = await api("/api/pickup/arrive-airport", {
            arrivalPhoto,
            actionAt: new Date().toISOString(),
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            ...gps
        });
        await refresh();
        showMobileActionModal("ถึงสนามบินแล้ว", `แจ้ง Shipping แล้ว · ${Number(result.updatedCount || 1)} House ในรอบรถนี้ ขั้นต่อไป กด "ถึง WH3" เมื่อถึงหน้าคลัง`);
        toast("ถึงสนามบินแล้ว · แจ้ง Shipping แล้ว");
    }));
    $("#arriveWh3Btn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await requirePickupGps();
        const arrivalPhoto = await livePhotoUpload("ถึง WH3 · ถ่ายรถหน้าคลัง");
        const result = await api("/api/pickup/arrive-wh3", {
            arrivalPhoto,
            actionAt: new Date().toISOString(),
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: state.currentUserId,
            ...gps
        });
        await refresh();
        const updatedCount = Number(result.updatedCount || result.jobs?.length || 0);
        showMobileActionModal("ถึง WH3 แล้ว", `House บนรอบรถนี้ทั้ง ${updatedCount || 1} งาน เปลี่ยนเป็น รอใบตรวจปล่อยแล้ว`);
    }));
    $("#releaseDocumentBtn")?.addEventListener("click", openReleaseDocumentSheet);
    $("#releaseDocumentSheetClose")?.addEventListener("click", closeReleaseDocumentSheet);
    $("#releaseDocumentCancelBtn")?.addEventListener("click", closeReleaseDocumentSheet);
    $("#releaseDocumentSheet")?.addEventListener("click", event => {
        if (event.target.id === "releaseDocumentSheet") closeReleaseDocumentSheet();
    });
    $("#releaseDocumentSubmitBtn")?.addEventListener("click", event => runAction(event.currentTarget, submitReleaseDocuments));
    const pickFreeSlot = target => window.FreeSlotPicker?.open({
        houseNumber: normalizeHouseBarcode($("#scanHouse").value),
        needPallets: target === "#scanLocation" ? parseInt($("#inboundPallets")?.value) || 0 : 0,
        needCartons: target === "#scanLocation" ? parseInt($("#inboundBoxes")?.value) || 0 : 0,
        onPick: code => { $(target).value = code; toast("เลือก " + code + " แล้ว กดปุ่มยืนยันด้านล่างเพื่อบันทึก"); }
    });
    $("#putawayFreeBtn")?.addEventListener("click", () => pickFreeSlot("#scanLocation"));
    $("#moveFreeBtn")?.addEventListener("click", () => pickFreeSlot("#moveLocationId"));
    $("#twinScanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        if (!$("#scanLocation").value.trim()) throw new Error("กรุณายิงหรือเลือก Location ก่อน");
        if (window.MoveCartons.sendRelocationToMove(findAnyJob($("#scanHouse").value), $("#scanLocation").value, () => {
            // Moving has its own menu now; the old form stays for the full menu.
            if (window.MoveTab?.open(normalizeHouseBarcode($("#scanHouse").value), $("#scanLocation").value.trim())) return;
            state.inboundMoveHouse = normalizeHouseBarcode($("#scanHouse").value);
            showOperation("inbound-move");
        }, toast)) return;
        await api("/api/inbound/twin-scan", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            locationId: $("#scanLocation").value.trim(),
            userId: state.currentUserId,
            pieces: state.scannedPieces || [],
            scanMode: state.scannedMode || "",
            trackType: $("#trackType").value,
            dimensionText: $("#dimensionText").value.trim(),
            wdChecklist: inboundWdChecklist(),
            pallets: parseInt($("#inboundPallets")?.value) || 0,
            boxes: parseInt($("#inboundBoxes")?.value) || 0
        });
        toast("ล็อกตำแหน่งสำเร็จ / Location locked");
    }));
    const moveCartons = window.MoveCartons.create({
        input: $("#moveCartonCode"),
        list: $("#moveCartonList"),
        clear: $("#moveCartonClearBtn"),
        camera: $("#moveCartonCameraBtn"),
        job: () => findAnyJob($("#scanHouse").value),
        toast
    });
    $("#scanHouse")?.addEventListener("change", () => moveCartons.reset());
    state.moveCartons = moveCartons;
    $("#moveLocationBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const newLocationId = ($("#moveLocationId").value || $("#scanLocation").value).trim();
        if (!newLocationId) throw new Error("กรุณากรอก Location ใหม่");
        const cartonScans = moveCartons.codes();
        if (!cartonScans.length) throw new Error("ยิงบาร์โค้ดกล่องที่ย้ายอย่างน้อย 1 กล่องก่อน");
        const desc = $("#confirmSheetDesc");
        if (desc) desc.style.whiteSpace = "pre-line";
        const confirmed = await new Promise(resolve => showConfirmSheet("ยืนยันย้ายของครบแล้ว?", moveCartons.confirmText(newLocationId), () => resolve(true), () => resolve(false)));
        if (!confirmed) return;
        await api("/api/inbound/move-location", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            newLocationId: newLocationId,
            userId: state.currentUserId,
            note: $("#dimensionText").value.trim(),
            cartonScans,
            confirmMoved: true
        });
        moveCartons.reset();
        state.inboundMoveHouse = "";
        toast("ย้าย Location สำเร็จ / Location moved");
    }));
    $("#docCheckBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const documentFiles = await filesToCompressedBase64($("#inboundDocFiles"));
        // The driver brings the Cargo Pickup Form: attach it here, at the start, instead of at closing.
        const pickupFormFiles = $("#inboundPickupFormFiles") ? await filesToCompressedBase64($("#inboundPickupFormFiles")) : [];
        await api("/api/inbound/document-check", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: state.currentUserId,
            documentStatus: $("#inboundDocStatus").value,
            note: $("#inboundDocNote").value.trim(),
            documentFiles: documentFiles,
            pickupFormFiles: pickupFormFiles
        });
        if ($("#inboundPickupFormFiles")) $("#inboundPickupFormFiles").value = "";
        toast($("#inboundDocStatus").value === "Missing" ? "พักงานรอ EI Confirm / Pending EI" : "ตรวจเอกสารแล้ว / Document checked");
    }));
    $("#openInboundBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/inbound/open", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: state.currentUserId,
            eiConfirmed: $("#inboundEiConfirmed").checked
        });
        toast("เปิดงานรับเข้าแล้ว / Inbound opened");
    }));
    $("#flightChanged").addEventListener("change", () => FlightUI.sync(findAnyJob($("#scanHouse").value)));
    $("#previewFlightBtn").addEventListener("click", event => FlightUI.runPreview(event.currentTarget, findAnyJob($("#scanHouse").value), api, toast));
    $("#houseScanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const payload = FlightUI.payload(findAnyJob($("#scanHouse").value));
        await api("/api/inbound/scan-house", payload);
        toast(payload.flightChanged ? "บันทึก Flight แล้ว ยอดรับ สถานะและ Location คงเดิม แจ้งเตือนและเก็บประวัติการเปลี่ยนแล้ว" : "ตรวจ House แล้ว สถานะงานที่ดำเนินการแล้วคงเดิม");
    }));
    $("#closeInboundBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const evidenceFiles = await filesToCompressedBase64($("#inboundEvidenceFiles"));
        await api("/api/inbound/close", {
            requestId: crypto.randomUUID(),
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: state.currentUserId,
            evidenceFiles: evidenceFiles
        });
        toast("ปิดงานรับเข้าแล้ว / Inbound closed");
    }));
    $("#validateDocBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const job = findAnyJob(terminalHouseValue());
        if (lithiumDocStillNeeded(job) && !$("#lithiumDoc").files.length) {
            throw new Error("ต้องแนบเอกสารลิเธียม / Lithium document required");
        }
        const checkedDocs = $$(".terminal-doc-check:checked").map(cb => cb.value);
        const requiredDocs = [ "cargo_transfer", "permit", ...(outboundNeedsLithium(job) ? [ "lithium_doc" ] : []) ];
        const missingDocs = requiredDocs.filter(d => !checkedDocs.includes(d));
        if (missingDocs.length > 0) {
            const labels = {
                permit: "Permit",
                cargo_transfer: "ใบ Cargo (Airway Bill)",
                lithium_doc: "ใบ Lithium"
            };
            throw new Error("ยังไม่ติ๊ก: " + missingDocs.map(d => labels[d]).join(", "));
        }
        const doc = await fileToCompressedBase64($("#lithiumDoc"));
        await api("/api/outbound/validate", {
            houseNumber: terminalHouseValue(),
            lithiumDocBase64: doc.base64,
            mimeType: doc.mimeType,
            terminalDocChecklist: checkedDocs
        });
        toast("ตรวจเอกสารสำเร็จ / Validated");
    }));
    $("#locateGoodsBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        // The label on the goods must be scanned: never fall back to the House typed above.
        const scannedHouse = normalizeHouseBarcode($("#outboundFoundScan").value);
        if (!scannedHouse) throw new Error("กรุณาสแกนป้าย House ที่ตัวสินค้า");
        await api("/api/outbound/confirm-location", {
            houseNumber: terminalHouseValue(),
            scannedHouse: scannedHouse,
            userId: state.currentUserId
        });
        toast("ยืนยันเจอสินค้าแล้ว / Goods found");
    }));
    $("#pickingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const job = findAnyJob(terminalHouseValue());
        if (job?.locationId && !job.outboundFoundAt) {
            throw new Error("ต้องไปที่ Location และสแกนป้าย House ก่อนเบิกสินค้า");
        }
        const documentFiles = await filesToCompressedBase64($("#outboundDocs"));
        await api("/api/outbound/picking", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            note: $("#cargoTransferNote").value.trim(),
            documentFiles: documentFiles
        });
        toast("เบิกสินค้าแล้ว / Goods picked");
    }));
    $("#eiApproveBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const proof = await fileToCompressedBase64($("#eiProofImage"));
        await api("/api/outbound/ei-approve", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            imageBase64: proof.base64,
            mimeType: proof.mimeType
        });
        toast("แนบเอกสาร EI เซ็นแล้ว / EI-signed paper attached");
    }));
    $("#wh3DispatchCheckBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const evidenceFiles = await filesToCompressedBase64($("#wh3DispatchEvidence"));
        const checklist = $$(".wh3-dispatch-check:checked").map(item => item.value).filter(value => value !== "lithium_document" || outboundNeedsLithium(findAnyJob(terminalHouseValue())));
        await api("/api/outbound/wh3-dispatch-check", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            terminalDestination: $("#terminalDestination").value,
            checklist: checklist,
            note: $("#wh3DispatchNote").value.trim(),
            evidenceFiles: evidenceFiles
        });
        toast("ยืนยันเอกสาร WH3 ครบแล้ว / WH3 documents confirmed");
    }));
    $("#aotBookingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/aot-booking", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            terminalDestination: $("#terminalDestination").value,
            vehiclePlate: $("#aotVehiclePlate").value.trim(),
            driverName: $("#aotDriverName").value.trim(),
            vehicleModel: $("#aotVehicleModel").value.trim(),
            vehicleType: $("#aotVehicleType").value.trim(),
            aotQueueNo: $("#aotQueueNo")?.value.trim() || "",
            outboundDriverId: window.OutboundWizard?.pickedDriver?.() || "",
            approved: false
        });
        toast("จองคิว AOT/Terminal แล้ว / Queue booked");
    }));
    $("#aotApproveBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/aot-booking", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            terminalDestination: $("#terminalDestination").value,
            vehiclePlate: $("#aotVehiclePlate").value.trim(),
            driverName: $("#aotDriverName").value.trim(),
            vehicleModel: $("#aotVehicleModel").value.trim(),
            vehicleType: $("#aotVehicleType").value.trim(),
            approved: true
        });
        toast("อนุมัติคิวแล้ว / Queue approved");
    }));
    for (const [selector, phase, message] of [["#wh3LoadStartBtn", "wh3-load-start", "บันทึกเริ่มโหลด WH3 แล้ว"], ["#terminalQueueReceivedBtn", "queue", "บันทึกรับคิว Terminal แล้ว"]]) {
        $(selector)?.addEventListener("click", event => runAction(event.currentTarget, async () => {
            await api("/api/outbound/load-bay", { houseNumber: terminalHouseValue(), phase });
            toast(message);
        }));
    }
    $("#loadBayBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const image = await fileToCompressedBase64($("#preLoadPhoto"));
        await api("/api/outbound/load-bay", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            imageBase64: image.base64,
            mimeType: image.mimeType,
            arrived: false
        });
        toast("โหลดเสร็จและออก WH3 แล้ว / Departed WH3");
    }));
    $("#terminalArrivalBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/load-bay", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            arrived: true
        });
        toast("ส่งถึง Terminal แล้ว / Terminal arrived");
    }));
    $("#terminalUnloadStartBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/weigh-start", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            terminalDestination: $("#terminalDestination").value
        });
        toast("เริ่มลงสินค้าแล้ว");
    }));
    $("#weightDimensionBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/weight-dimension", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            weight: $("#terminalWeight").value.trim(),
            dimension: $("#terminalDimension").value.trim()
        });
        toast("ลงสินค้าเสร็จ บันทึกน้ำหนักและขนาดแล้ว");
    }));
    $("#xrayPassedBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            passed: true,
            requiresRescan: false
        });
        toast("X-Ray ผ่าน / Passed");
    }));
    $("#rescanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            passed: false,
            requiresRescan: true
        });
        toast("ส่ง Alert แล้ว / Alert sent");
    }));
    $("#xrayHoldBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            passed: false,
            requiresRescan: false,
            hold: true
        });
        toast("Hold ตามผลตรวจ / X-Ray hold");
    }));
    $("#packingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/weight-dimension", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            weight: $("#terminalWeight").value.trim(),
            dimension: $("#terminalDimension").value.trim(),
            packing: true
        });
        toast("Packing / Consolidation แล้ว");
    }));
    $("#loadingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        if (!$("#trayNumber").value.trim()) throw new Error("กรุณากรอก Tray / Pallet / Lot Number");
        const image = await fileToCompressedBase64($("#loadingImage"));
        const image2 = await fileToCompressedBase64($("#loadingImage2"));
        const palletPhotos = await filesToCompressedBase64($("#palletPhoto"));
        await api("/api/outbound/loading-detail", {
            houseNumber: terminalHouseValue(),
            imageBase64: image.base64,
            mimeType: image.mimeType,
            loadingImage2Base64: image2.base64,
            loadingImage2MimeType: image2.mimeType,
            palletPhotos: palletPhotos.map(p => ({
                base64: p.base64,
                mimeType: p.mimeType
            })),
            trayNumber: $("#trayNumber").value.trim(),
            loadingDetailCount: 2
        });
        toast("อัปโหลด Loading Detail 2 ใบ เรียบร้อย / Uploaded");
    }));
    $("#startReturnBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/return", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            action: "start",
            reason: $("#returnReason").value,
            destination: $("#returnDestination").value
        });
        toast("เริ่มกระบวนการสินค้าตีกลับแล้ว");
    }));
    $("#completeReturnBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const evidenceFiles = await filesToCompressedBase64($("#returnEvidenceFiles"));
        await api("/api/outbound/return", {
            houseNumber: terminalHouseValue(),
            userId: state.currentUserId,
            action: "complete",
            reason: $("#returnReason").value,
            destination: $("#returnDestination").value,
            evidenceFiles: evidenceFiles
        });
        toast("ยืนยันรับสินค้าตีกลับเรียบร้อยแล้ว");
    }));
    $("#generateBillBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const house = $("#billingHouse").value.trim();
        const job = findAnyJob(house);
        const typed = String($("#billingAmount")?.value || "").replace(/,/g, "").trim();
        let amount;
        if (job && !(Number(job.amount) > 0)) {
            // A job opened at 0 baht: Billing states the charge (0 for a free job) before the invoice.
            if (!typed) {
                $("#billingAmount")?.focus();
                throw new Error(`ใบงาน ${job.houseNumber} ยอด 0 บาท กรอกยอดค่าขนส่งก่อนสร้าง Invoice (ไม่คิดเงินให้พิมพ์ 0)`);
            }
            amount = Number(typed);
            if (!Number.isFinite(amount) || amount < 0) throw new Error("ยอดค่าขนส่งต้องเป็นตัวเลขไม่ติดลบ");
        }
        const data = await api("/api/billing/generate", {
            houseNumber: house,
            ...(amount !== undefined ? { amount } : {})
        });
        if ($("#billingAmount")) $("#billingAmount").value = "";
        $("#invoiceId").value = data.bill.id;
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>Draft · <a href="${assetUrl(data.bill.pdfUrl)}" target="_blank">Preview Invoice</a>`;
        toast("สร้าง Draft แล้ว / Invoice draft created");
    }));
    $("#reviewBillingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/review", {
            houseNumber: $("#billingHouse").value.trim(),
            status: "Reviewed",
            note: $("#billingReviewNote").value.trim()
        });
        $("#billingResult").innerHTML = `<strong>${data.job.houseNumber}</strong><br>เอกสารพร้อมวางบิล / Documents reviewed`;
        toast("เอกสารพร้อมวางบิล / Reviewed");
    }));
    $("#holdBillingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/review", {
            houseNumber: $("#billingHouse").value.trim(),
            status: "Hold",
            note: $("#billingReviewNote").value.trim()
        });
        $("#billingResult").innerHTML = `<strong>${data.job.houseNumber}</strong><br>พักรายการไว้ตรวจเอกสารเพิ่ม / Pending review`;
        toast("พักรายการแล้ว / Hold");
    }));
    $("#sendInvoiceBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/send-email", {
            invoiceId: $("#invoiceId").value.trim()
        });
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>${data.bill.status} · ${data.bill.billingEmail}`;
        toast("ส่งอีเมลแล้ว / Sent");
    }));
    $("#markBilledBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/mark-billed", {
            invoiceId: $("#invoiceId").value.trim()
        });
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>Billed · Due ${data.bill.dueDate}`;
        toast("ปิดเป็น Billed แล้ว");
    }));
}

if ("serviceWorker" in navigator) {
    if ([ "localhost", "127.0.0.1" ].includes(location.hostname)) {
        navigator.serviceWorker.getRegistrations().then(registrations => registrations.forEach(registration => registration.unregister())).catch(() => {});
    } else {
        navigator.serviceWorker.register("sw.js").catch(() => {});
    }
}

document.addEventListener("change",updatePickupSafetyButtons);
document.addEventListener("input",updatePickupSafetyButtons);
document.addEventListener("pointerup",()=>setTimeout(updatePickupSafetyButtons,0));
$("#driverJobSearch")?.addEventListener("input",renderDriverJobSelect);

bindEvents();

renderMobileAuthState();

$("#driverPickupDate").value = (new Date).toISOString().slice(0, 10);

addPickupItemRow({
    houseNumber: "4840779189",
    destination: "WH3",
    carton: "1M"
});

(async () => {
    if (isMobileAuthenticated()) {
        await refresh();
        return;
    }
    try {
        const res = await fetch(apiUrl("/api/auth/users"), { cache: "no-store" });
        if (res.ok) state.users = (await res.json()).users || [];
    } catch (_) {}
    renderMobileLogin();
})();

const attState = {
    stream: null,
    photoBase64: null,
    gpsLat: null,
    gpsLon: null,
    currentRecord: null,
    todayDone: null,
    deviceVerified: false,
    currentLocation: null,
    locationWatchId: null,
    locationHeartbeatTimer: null,
    locationCutoffTimer: null,
    lastLocationSentAt: 0,
    lastLocationSentLat: null,
    lastLocationSentLon: null
};

function initAttendanceTab() {
    if (!$("#attCheckinBtn")) return;
    attState.deviceVerified = new URLSearchParams(location.search).get("verified") === "device";
    loadAttendanceStatus();
    setupAttendanceGps();
    $("#attCheckinBtn").addEventListener("click", submitAttCheckin);
    $("#attSimulatedCheckinBtn")?.addEventListener("click", submitSimulatedAttCheckin);
    $("#attCheckoutBtn").addEventListener("click", submitAttCheckout);
    $("#attOpenGpsBtn")?.addEventListener("click", requestAttendanceGpsPermission);
}

// Test evidence: SIT Houses, or Houses of a registered test Master (the server marks them testEvidence).
function isTestEvidenceJob(job) {
    return /^SIT(?:UI)?[-A-Z0-9]/i.test(String(job?.houseNumber || "")) || job?.testEvidence === true;
}
function isTestEvidenceHouse(house) {
    return isTestEvidenceJob((state.dashboard?.jobs || []).find(job => job.houseNumber === house) || { houseNumber: house });
}

function simulatedCheckinJob() {
    const user = currentUser();
    if (user?.role !== "Driver") return null;
    const selected = currentPickupJob();
    if (isTestEvidenceJob(selected)) return selected;
    return (state.dashboard?.jobs || []).find(job => job.driverId === user.id && isTestEvidenceJob(job)) || null;
}

function isSimulatedCheckinEligible() {
    return Boolean(simulatedCheckinJob());
}

function isSimulatedPickupEvidenceEligible() {
    const job = simulatedCheckinJob();
    return Boolean(job && job.houseNumber === primaryHouseNumber());
}

function renderSimulatedPickupEvidenceControl() {
    const button = $("#simulatePickupEvidenceBtn");
    const hint = $("#simulatePickupEvidenceHint");
    const visible = isSimulatedPickupEvidenceEligible();
    if (button) button.hidden = !visible;
    if (hint) hint.hidden = !visible;
}

function renderSimulatedCheckinControl(record) {
    const button = $("#attSimulatedCheckinBtn");
    const hint = $("#attSimulatedCheckinHint");
    const visible = !record && isSimulatedCheckinEligible();
    if (button) button.hidden = !visible;
    if (hint) hint.hidden = !visible;
}

// After check-out there is nothing left to do today, so the GPS, camera and check-in parts are hidden
// (they used to stay on "รอตรวจ GPS..." and looked like the phone was still waiting).
// "ลงเวลาล่าสุด: เข้างาน 10 ธ.ค. 08:02 · ออกงาน 10 ธ.ค. 17:30" so people know what the system has.
function attLastText(last) {
    if (!last || !last.checkInTime) return "ยังไม่เคยลงเวลาในระบบ";
    const short = iso => escapeHtmlMobile(formatBangkokMobile(iso).replace(/(\d{1,2}:\d{2}):\d{2}$/, "$1"));
    const out = last.checkOutTime ? `ออกงาน <b>${short(last.checkOutTime)}</b>`
        : last.missingCheckOut ? "ไม่ได้เช็คเอาต์ (ระบบปิดรอบให้)" : "ยังไม่เช็คเอาต์";
    return `ลงเวลาล่าสุด: เข้างาน <b>${short(last.checkInTime)}</b> · ${out}`;
}

function renderAttLastLine() {
    const line = $("#attLastLine");
    if (!line) return;
    line.innerHTML = attLastText(attState.myLast);
    line.hidden = false;
    renderAttMissedOut(line);
}

// Matches OPEN_SHIFT_MAX_MS on the server: after 18 hours an open check-in
// can no longer be checked out, so the phone only offers a new check-in.
const ATT_OPEN_SHIFT_MAX_MS = 18 * 60 * 60 * 1000;

// A past check-in that will never get a check-out from the phone.
function attMissedCheckOut(record) {
    if (!record || record.checkOutTime || !record.checkInTime || record.isSimulation) return false;
    if (record.missingCheckOut) return true;
    const age = Date.now() - Date.parse(record.checkInTime);
    return Number.isFinite(age) && age >= ATT_OPEN_SHIFT_MAX_MS;
}

// Open the "forgot to clock" form on that date, set to a missed check-out.
function attFixMissed(date) {
    mhrFix.missed = "checkOut";
    mhrFix.record = null;
    mhrOpenFix(date);
}

// Warning above check-in: an earlier day has no check-out yet.
function renderAttMissedOut(anchor) {
    const list = attState.missedOut || [];
    let box = $("#attMissedOut");
    // Its "cannot check out here any more" text is about an older day, so it waits while a shift is open.
    if (!list.length || attState.currentRecord) { if (box) box.hidden = true; return; }
    if (!box) {
        box = document.createElement("div");
        box.id = "attMissedOut";
        box.className = "att-missed-out";
        box.setAttribute("role", "alert");
        anchor.insertAdjacentElement("afterend", box);
    }
    const first = list[0];
    const time = escapeHtmlMobile(formatBangkokMobile(first.checkInTime).replace(/^.*?(\d{1,2}:\d{2}):\d{2}$/, "$1"));
    const more = list.length > 1 ? `<span>และยังไม่ได้เช็คเอาต์อีก ${list.length - 1} วัน ส่งคำขอทีละวันได้ในเมนู ลา · โอที › ลืมลงเวลา</span>` : "";
    box.innerHTML = `<strong>ยังไม่ได้เช็คเอาต์ ${escapeHtmlMobile(mhrDateTh(first.date))}</strong>` +
        `<span>เข้างาน ${time} แต่ไม่มีเวลาออกงาน เช็คเอาต์ย้อนหลังในหน้านี้ไม่ได้แล้ว ส่งคำขอแก้เวลาออกงานให้หัวหน้าอนุมัติ</span>${more}` +
        `<button type="button" onclick="attFixMissed('${escapeHtmlMobile(first.date)}')">ขอแก้เวลาออกงาน</button>`;
    box.hidden = false;
}

// A same-day record under 30 minutes (check-in then check-out by mistake) does
// not close the day: the server voids it on the next check-in.  Keep in step
// with src/server/attendance-recheckin.cjs.
const ATT_SHORT_RECORD_MS = 30 * 60 * 1000;
function attShortRecord(record) {
    if (!record || record.isSimulation || !record.checkInTime || !record.checkOutTime) return false;
    const span = Date.parse(record.checkOutTime) - Date.parse(record.checkInTime);
    return Number.isFinite(span) && span >= 0 && span < ATT_SHORT_RECORD_MS;
}
function setAttDayDone(record) {
    const short = attShortRecord(record);
    attState.shortRecord = short ? record : null;
    attState.todayDone = short ? null : record || null;
}
function renderAttShortNote(openRecord) {
    const record = openRecord ? null : attState.shortRecord;
    let note = $("#attShortNote");
    if (!record) { if (note) note.hidden = true; return; }
    const anchor = $("#attCheckinBtn");
    if (!note && anchor) {
        note = document.createElement("div");
        note.id = "attShortNote";
        note.className = "att-short-note";
        note.setAttribute("role", "status");
        note.style.cssText = "margin:10px 0;padding:12px 14px;border-radius:12px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;line-height:1.55";
        anchor.insertAdjacentElement("beforebegin", note);
    }
    if (!note) return;
    note.innerHTML = `<strong>เช็คอินใหม่ได้</strong><br>บันทึกเดิมเข้า ${escapeHtmlMobile(formatBangkokMobile(record.checkInTime))} ออก ${escapeHtmlMobile(formatBangkokMobile(record.checkOutTime))} ห่างกันไม่ถึง 30 นาที ระบบจะยกเลิกบันทึกนั้นเมื่อเช็คอินใหม่`;
    note.hidden = false;
}

function renderAttendanceDayDone(record) {
    const panel = $("#tab-attendance");
    if (!panel) return;
    panel.classList.toggle("att-day-done", Boolean(record));
    if (!document.getElementById("attDayDoneStyle")) {
        const style = document.createElement("style");
        style.id = "attDayDoneStyle";
        style.textContent = "#tab-attendance.att-day-done :is(.att-camera-area,#attGpsStatus,#attGeofenceStatus,#attOpenGpsBtn,#attSelectors,#attCheckinBtn,#attTrackingStatus,.att-pin-note){display:none!important}" +
            "#attResult:empty{display:none}#attDayDone{margin:10px 0;padding:14px 16px;border-radius:14px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}#attDayDone strong{display:block;font-size:18px}#attDayDone span{display:block;margin-top:4px}";
        document.head.appendChild(style);
    }
    let box = $("#attDayDone");
    if (!record) { if (box) box.hidden = true; return; }
    if (!box) {
        box = document.createElement("div");
        box.id = "attDayDone";
        box.setAttribute("role", "status");
        panel.querySelector(".guided-module-head")?.insertAdjacentElement("afterend", box);
    }
    box.hidden = false;
    box.innerHTML = `<strong>ลงเวลาครบแล้ววันนี้ ✓</strong><span>เข้างาน ${escapeHtmlMobile(formatBangkokMobile(record.checkInTime))} · ออกงาน ${escapeHtmlMobile(formatBangkokMobile(record.checkOutTime))}</span><span>พรุ่งนี้เช็คอินได้ตามปกติ</span>`;
    const badge = $("#attStatusBadge");
    if (badge) {
        badge.textContent = "เช็คเอาต์แล้ว ✓";
        badge.className = "att-status-badge att-status-in";
    }
}

// Ask the server again when the person comes back to an app left open, so a
// night shift sees its check-out button without reopening the app.  Never while
// a check-in/out is running: the camera also hides and shows the page.
function refreshAttendanceOnReturn() {
    if (document.visibilityState !== "visible" || attState.busy) return;
    if (!$("#tab-attendance")?.classList.contains("active") || !currentUser()) return;
    loadAttendanceStatus();
}

// The status could not be loaded.  Say so and offer check-out as well: the
// server finds the open check-in itself and refuses anything that does not fit.
function renderAttStatusUnknown() {
    const checkoutBtn = $("#attCheckoutBtn");
    let note = $("#attStatusUnknown");
    if (!note && checkoutBtn) {
        note = document.createElement("div");
        note.id = "attStatusUnknown";
        note.className = "att-missed-out";
        note.setAttribute("role", "alert");
        note.innerHTML = `<strong>โหลดสถานะลงเวลาไม่สำเร็จ</strong><span>ถ้าเช็คอินไว้แล้ว กดเช็คเอาต์ได้เลย หรือกดโหลดใหม่เมื่อเน็ตปกติ</span><button type="button">โหลดสถานะใหม่</button>`;
        note.querySelector("button").addEventListener("click", () => loadAttendanceStatus());
        checkoutBtn.parentElement.insertAdjacentElement("beforebegin", note);
    }
    if (note) note.hidden = false;
    if (checkoutBtn) checkoutBtn.hidden = false;
}

async function loadAttendanceStatus(attempt = 0) {
    const user = currentUser();
    if (!user) return;
    clearTimeout(attState.statusRetryTimer);
    try {
        const res = await api("/api/attendance/today", undefined, "GET");
        const record = (res.records || []).find(r => r.userId === user.id && !r.checkOutTime && !r.missingCheckOut);
        attState.currentRecord = record || null;
        attState.shifts = Array.isArray(res.shifts) ? res.shifts : [];
        attState.myLast = res.myLast || null;
        attState.missedOut = Array.isArray(res.myMissedCheckOut) ? res.myMissedCheckOut : [];
        renderAttShiftPicker();
        // One check-in and one check-out per day: after check-out the day is done.
        setAttDayDone(record ? null : (res.records || []).find(r => r.userId === user.id && (r.checkOutTime || r.missingCheckOut) && r.isSimulation !== true) || null);
        attState.statusFor = user.id;
        if ($("#attStatusUnknown")) $("#attStatusUnknown").hidden = true;
        renderAttendanceStatus(record);
    } catch (e) {
        // A screen already showing this person's status stays as it is.
        if (attState.statusFor !== user.id && !attState.busy) renderAttStatusUnknown();
        if (attempt < 3) attState.statusRetryTimer = setTimeout(() => { if (!attState.busy) loadAttendanceStatus(attempt + 1); }, [2000, 5000, 15000][attempt]);
    }
}

// Full-size view of a small photo; tap anywhere to close.
function showAttPhotoFull(src) {
    if (!src) return;
    const box = document.createElement("div");
    box.className = "att-photo-full";
    box.setAttribute("role", "dialog");
    const img = document.createElement("img");
    img.src = src;
    img.alt = "รูปขนาดเต็ม";
    box.appendChild(img);
    box.onclick = () => box.remove();
    document.body.appendChild(box);
}

function renderAttendanceStatus(record) {
    const badge = $("#attStatusBadge");
    const card = $("#attCurrentCard");
    const checkinBtn = $("#attCheckinBtn");
    const checkoutBtn = $("#attCheckoutBtn");
    renderAttLastLine();
    renderAttShortNote(record);
    if (!badge) return;
    renderSimulatedCheckinControl(record);
    if (record && !record.checkOutTime) {
        renderAttendanceDayDone(null);
        badge.textContent = record.isSimulation ? "เช็คอินจำลองแล้ว" : "เช็คอินแล้ว ✓";
        badge.className = "att-status-badge att-status-in";
        if (card) {
            card.hidden = false;
            const thumb = $("#attCheckinThumb");
            if (thumb) thumb.src = record.checkInPhoto || "";
            if (thumb) thumb.hidden = !record.checkInPhoto;
            if (thumb) thumb.onclick = () => showAttPhotoFull(thumb.src);
            const name = $("#attCardName");
            if (name) name.textContent = record.userName || "";
            const timeEl = $("#attCardTime");
            if (timeEl) timeEl.textContent = "เช็คอิน: " + formatBangkokMobile(record.checkInTime);
            const zoneEl = $("#attCardZone");
            if (zoneEl) zoneEl.textContent = (record.shiftName ? "กะ: " + record.shiftName + " (" + record.shiftStart + "–" + record.shiftEnd + ")  " : "") + (record.isSimulation ? "ข้อมูลทดสอบ" : "") + (record.zone ? (record.isSimulation ? " · " : "") + "โซน: " + record.zone : "") + (record.jobType ? "  งาน: " + record.jobType : "");
            const gpsEl = $("#attCardGps");
            if (gpsEl && record.checkInLat) gpsEl.textContent = "GPS: " + record.checkInLat.toFixed(5) + ", " + record.checkInLon.toFixed(5);
        }
        if ($("#attShiftPicker")) $("#attShiftPicker").hidden = true;
        if (checkinBtn) checkinBtn.hidden = true;
        if (checkoutBtn) checkoutBtn.hidden = false;
        if (!record.isSimulation) startAttendanceLocationTracking(record);
        stopAttCamera();
    } else if (attState.todayDone) {
        renderAttendanceDayDone(attState.todayDone);
        if (card) card.hidden = true;
        if (checkinBtn) checkinBtn.hidden = true;
        if (checkoutBtn) checkoutBtn.hidden = true;
        stopAttendanceLocationTracking("inactive", false);
        stopAttCamera();
    } else {
        renderAttendanceDayDone(null);
        badge.textContent = attState.shortRecord ? "เช็คอินใหม่ได้" : "ยังไม่ได้เช็คอิน";
        badge.className = "att-status-badge att-status-out";
        if (card) card.hidden = true;
        if ($("#attShiftPicker")) $("#attShiftPicker").hidden = !(attState.shifts || []).length;
        if (checkinBtn) checkinBtn.hidden = false;
        if (checkoutBtn) checkoutBtn.hidden = true;
        stopAttendanceLocationTracking("inactive", false);
    }
}

// Attendance location: satellite GPS first; if it cannot get a fix in time
// (inside buildings, under the warehouse roof) fall back to Wi-Fi/cell
// location, which Android answers in a few seconds. Permission errors stop at once.
// fresh=true (check-in/out submit): never reuse a stored reading.
function attendancePosition(fresh = false) {
    const ask = options => new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));
    return ask({ enableHighAccuracy: true, maximumAge: fresh ? 0 : 30000, timeout: 15000 })
        .catch(error => {
            if (error && error.code === 1) throw error;
            return ask({ enableHighAccuracy: false, maximumAge: fresh ? 0 : 120000, timeout: 20000 });
        });
}

// Message and fix steps for each geolocation error code.
function attendanceGpsProblem(error) {
    if (error && error.code === 1) return { message: "ยังไม่ได้อนุญาตให้เว็บนี้ใช้ตำแหน่ง", kind: "permission" };
    return { message: "จับสัญญาณตำแหน่งไม่ได้ (มักเกิดในอาคารหรือใต้หลังคา) เปิดตำแหน่งของเครื่องและ Wi‑Fi ไว้ ขยับไปที่โล่งหรือใกล้ประตู แล้วกดเปิด GPS อีกครั้ง", kind: "signal" };
}

function setupAttendanceGps(askedByPerson = false) {
    const gpsText = $("#attGpsText");
    const gpsIcon = $("#attGpsIcon");
    if (!navigator.geolocation) {
        if (gpsText) gpsText.textContent = "ไม่รองรับ GPS";
        renderAttendanceGeofenceError("อุปกรณ์นี้ไม่รองรับ GPS");
        return;
    }
    if (gpsText) gpsText.textContent = "กำลังหาตำแหน่ง…";
    attendancePosition().then(pos => {
        attState.gpsLat = pos.coords.latitude;
        attState.gpsLon = pos.coords.longitude;
        if (gpsText) gpsText.textContent = pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5) + (pos.coords.accuracy ? ` (±${Math.round(pos.coords.accuracy)} ม.)` : "");
        if (gpsIcon) gpsIcon.textContent = "✓";
        const gpsButton = $("#attOpenGpsBtn");
        if (gpsButton) gpsButton.hidden = true;
        updateAttendanceGeofenceStatus(pos.coords.latitude, pos.coords.longitude);
    }, err => {
        const problem = attendanceGpsProblem(err);
        // Opening the page stays quiet; the help sheet comes up only when the person pressed something.
        if (askedByPerson && problem.kind === "permission") window.CameraHelp?.locationFailed?.();
        if (gpsText) gpsText.textContent = problem.kind === "permission" ? "ยังไม่ได้รับสิทธิ์ตำแหน่ง" : "ยังจับสัญญาณตำแหน่งไม่ได้";
        if (gpsIcon) gpsIcon.textContent = "⚠";
        renderAttendanceGeofenceError(problem.message, problem.kind);
    });
}

function renderAttendanceGeofenceError(message, kind = "permission") {
    const status = $("#attGeofenceStatus");
    const button = $("#attCheckinBtn");
    const gpsButton = $("#attOpenGpsBtn");
    if (status) {
        status.className = "att-geofence-status outside";
        status.innerHTML = `<strong>ยังเช็กอินไม่ได้</strong><span>${escapeHtmlMobile(message)}</span>${kind === "signal"
            ? "<small>Android: ปัดแถบด้านบนลง › เปิด “ตำแหน่ง” · การตั้งค่า › ตำแหน่ง › บริการตำแหน่ง › เปิด “ความแม่นยำของตำแหน่ง Google” และ “การสแกน Wi‑Fi”<br>iPhone: เปิด Wi‑Fi ไว้ และออกไปใกล้ประตูหรือที่โล่ง</small>"
            : kind === "none" ? "" : "<small>iPhone: การตั้งค่า › ความเป็นส่วนตัวและความปลอดภัย › บริการหาตำแหน่งที่ตั้ง › Safari Websites › ขณะใช้งาน<br>Android: แตะไอคอนข้างที่อยู่เว็บไซต์ › สิทธิ์ › ตำแหน่ง › อนุญาต</small>"}`;
    }
    if (button) {
        button.disabled = true;
        button.textContent = "รอตรวจ GPS...";
    }
    if (gpsButton) gpsButton.hidden = false;
}

async function updateAttendanceGeofenceStatus(latitude, longitude) {
    const status = $("#attGeofenceStatus");
    const button = $("#attCheckinBtn");
    if (status) {
        status.className = "att-geofence-status checking";
        status.innerHTML = "<strong>กำลังตรวจระยะห่าง...</strong><span>รอผลจากเซิร์ฟเวอร์</span>";
    }
    try {
        const result = await api(`/api/attendance/location-status?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, undefined, "GET");
        const location = result.location;
        attState.currentLocation = location || null;
        if (status && result.geofenceExempt) {
            status.className = "att-geofence-status inside";
            status.innerHTML = `<strong>✓ ${result.geofenceExemptionReason === "test" ? "บัญชีทดสอบ" : "คนขับรถ"}เช็กอินได้ทุกพื้นที่</strong><span>${location ? `ห่าง ${escapeHtmlMobile(location.name)} ${location.distanceMeters} เมตร · ` : ""}ระบบจะเก็บประวัติ GPS จนกว่าจะเช็กเอาต์</span>`;
        } else if (status && location && result.insideAllowedRadius) {
            status.className = "att-geofence-status inside";
            status.innerHTML = `<strong>✓ อยู่ในพื้นที่ ${escapeHtmlMobile(location.name)} — เช็กอินได้</strong><span>ห่างจุดลงเวลา ${location.distanceMeters} เมตร · รัศมีที่อนุญาต ${location.radiusMeters} เมตร</span>`;
        } else if (status && location) {
            status.className = `att-geofence-status ${result.enforcementEnabled ? "outside" : "warning"}`;
            status.innerHTML = `<strong>${result.enforcementEnabled ? "✕ อยู่นอกพื้นที่ — เช็กอินไม่ได้" : "⚠ อยู่นอกพื้นที่ — ยังไม่เปิดบังคับ GPS"}</strong><span>ห่าง ${escapeHtmlMobile(location.name)} ${location.distanceMeters} เมตร · รัศมี ${location.radiusMeters} เมตร</span>`;
        } else if (status) {
            status.className = "att-geofence-status warning";
            status.innerHTML = "<strong>ยังไม่ได้ผูกจุดเช็กอิน</strong><span>แจ้งผู้ดูแลเพื่อกำหนดจุดลงเวลา</span>";
        }
        if (button && !attState.currentRecord && !attState.todayDone) {
            button.disabled = result.canCheckIn === false;
            button.textContent = result.canCheckIn === false ? "อยู่นอกพื้นที่" : "เข้างาน · เช็คอิน";
        }
        const gpsButton = $("#attOpenGpsBtn");
        if (gpsButton) gpsButton.hidden = true;
        return result;
    } catch (error) {
        renderAttendanceGeofenceError(error.message || "ตรวจพื้นที่ไม่สำเร็จ", "none");
        return null;
    }
}

function requestAttendanceGpsPermission() {
    const status = $("#attGeofenceStatus");
    if (status) {
        status.className = "att-geofence-status checking";
        status.innerHTML = "<strong>กำลังขอสิทธิ์ GPS...</strong><span>กดอนุญาตเมื่อเบราว์เซอร์แจ้งเตือน</span>";
    }
    setupAttendanceGps(true);
    if (attState.currentRecord) startAttendanceLocationTracking(attState.currentRecord, true);
}

function attendanceDistanceMeters(lat1, lon1, lat2, lon2) {
    const rad = value => value * Math.PI / 180;
    const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
    return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

function renderAttendanceTracking(active, detail) {
    const box = $("#attTrackingStatus");
    const text = $("#attTrackingDetail");
    if (!box) return;
    box.hidden = !active;
    if (text && detail) text.textContent = detail;
}

async function sendAttendanceLocation(position) {
    const record = attState.currentRecord;
    const user = currentUser();
    if (!record || record.checkOutTime || record.isSimulation || !user) return;
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const now = Date.now();
    const moved = attState.lastLocationSentLat == null ? Infinity : attendanceDistanceMeters(attState.lastLocationSentLat, attState.lastLocationSentLon, latitude, longitude);
    if (now - attState.lastLocationSentAt < 5 * 60 * 1000 && moved < 50) return;
    try {
        const result = await api("/api/attendance/location-ping", {
            userId: user.id,
            gpsLat: latitude,
            gpsLon: longitude,
            accuracy: position.coords.accuracy
        });
        if (result.stopTracking) return stopAttendanceLocationTracking("max_15_hours", false);
        if (result.accepted) {
            attState.lastLocationSentAt = Date.parse(result.latestLocation?.at || new Date().toISOString());
            attState.lastLocationSentLat = latitude;
            attState.lastLocationSentLon = longitude;
        }
        const updated = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date);
        renderAttendanceTracking(true, `ตำแหน่งล่าสุด ${updated} · ความแม่นยำ ±${Math.round(position.coords.accuracy || 0)} ม.`);
    } catch (error) {
        if (error.code === "TRACKING_WINDOW_EXPIRED" || /1[25] ชั่วโมง/.test(error.message || "")) {
            await stopAttendanceLocationTracking("max_15_hours", false);
            renderAttendanceTracking(false);
            return;
        }
        renderAttendanceTracking(true, "ส่งตำแหน่งไม่สำเร็จ · ระบบจะลองใหม่อัตโนมัติ");
    }
}

function captureAttendanceTrackingPosition() {
    if (!navigator.geolocation || !attState.currentRecord) return;
    attendancePosition().then(sendAttendanceLocation, error => {
        renderAttendanceTracking(true, "GPS ขาดสัญญาณ · ตำแหน่งล่าสุดยังแสดงในระบบ");
        const gpsButton = $("#attOpenGpsBtn");
        if (gpsButton && error.code === 1) gpsButton.hidden = false;
    });
}

function startAttendanceLocationTracking(record, force = false) {
    if (!record || record.checkOutTime || record.isSimulation || !navigator.geolocation) return;
    if (attState.locationWatchId !== null && !force) return;
    if (force) stopAttendanceLocationTracking("restart", false);
    const startedAt = Date.parse(record.checkInTime || "");
    const remaining = startedAt + 15 * 60 * 60 * 1000 - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
        renderAttendanceTracking(false);
        return;
    }
    const latest = record.liveLocation || record.latestLocation;
    if (latest) {
        attState.lastLocationSentAt = Date.parse(latest.at || 0) || 0;
        attState.lastLocationSentLat = Number(latest.latitude);
        attState.lastLocationSentLon = Number(latest.longitude);
    }
    renderAttendanceTracking(true, "เริ่มแชร์หลังเช็กอิน · อัปเดตทุก 5 นาทีหรือเมื่อเคลื่อนที่ 50 ม.");
    attState.locationWatchId = navigator.geolocation.watchPosition(sendAttendanceLocation, error => {
        const gpsButton = $("#attOpenGpsBtn");
        if (gpsButton && error.code === 1) gpsButton.hidden = false;
        renderAttendanceTracking(true, error.code === 1 ? "หยุดอัปเดต: กรุณากดเปิด GPS / ตรวจสิทธิ์ตำแหน่ง" : "GPS ขาดสัญญาณ · กำลังรอลองใหม่");
    }, { enableHighAccuracy: true, maximumAge: 6e4, timeout: 2e4 });
    captureAttendanceTrackingPosition();
    attState.locationHeartbeatTimer = setInterval(captureAttendanceTrackingPosition, 5 * 60 * 1000);
    attState.locationCutoffTimer = setTimeout(() => stopAttendanceLocationTracking("max_15_hours", true), remaining);
}

async function stopAttendanceLocationTracking(reason = "manual", notifyServer = false) {
    if (attState.locationWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(attState.locationWatchId);
    if (attState.locationHeartbeatTimer) clearInterval(attState.locationHeartbeatTimer);
    if (attState.locationCutoffTimer) clearTimeout(attState.locationCutoffTimer);
    attState.locationWatchId = null;
    attState.locationHeartbeatTimer = null;
    attState.locationCutoffTimer = null;
    renderAttendanceTracking(false);
    if (notifyServer && currentUser() && attState.currentRecord && !attState.currentRecord.checkOutTime && !attState.currentRecord.isSimulation) {
        try { await api("/api/attendance/location-stop", { userId: currentUser().id, reason }); } catch (_) {}
    }
}

function refreshGpsForAtt() {
    // Clear the previous reading: a failed refresh must not reuse check-in GPS.
    attState.gpsLat = null;
    attState.gpsLon = null;
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error("อุปกรณ์ไม่รองรับ GPS"));
        attendancePosition(true).then(pos => {
            attState.gpsLat = pos.coords.latitude;
            attState.gpsLon = pos.coords.longitude;
            resolve({ gpsLat: pos.coords.latitude, gpsLon: pos.coords.longitude, accuracy: pos.coords.accuracy });
        }, error => {
            const problem = attendanceGpsProblem(error);
            if (problem.kind === "permission") window.CameraHelp?.locationFailed?.();
            reject(Object.assign(new Error(problem.message), { attCode: problem.kind === "permission" ? "GPS_DENIED" : "GPS_SIGNAL" }));
        });
    });
}

function stopAttCamera() {
    attState.stream = null;
}

// What the check-in camera asks for. Staff at a site must show the front of the
// warehouse behind them, so a reviewer can tell the photo was taken there
// (a fake-location app can move the GPS, not the background). Drivers start
// on the road and are not tied to a site.
function attSelfieHint(user, title) {
    if (user?.role === "Driver") return "ถ่ายรูปหน้าตัวเองให้ชัด แล้วกดปุ่มแดงเพื่อ" + title;
    return "⚠ ต้องถ่ายให้เห็นหน้าคุณ และเห็นหน้าคลังด้านหลังเท่านั้น · รูปที่ไม่เห็นหน้าคลังจะถูกตรวจสอบ แล้วกดปุ่มแดงเพื่อ" + title;
}

// Front-camera selfie with name, code, Bangkok time and GPS burned in.
// HR compares it with the register photo later. Returns null when cancelled.
async function takeAttSelfie(kind) {
    const user = currentUser() || {};
    const title = kind === "checkout" ? "เช็คเอาท์" : "เช็คอิน";
    if (!window.LivePhoto?.capture) throw new Error("เปิดกล้องไม่ได้ กรุณาปิดแล้วเปิดหน้าลงเวลาใหม่");
    try {
        const file = await window.LivePhoto.capture({ title, facing: "user", extraLines: [ [ user.code, user.name ].filter(Boolean).join(" ") ], hint: attSelfieHint(user, title), review: true });
        const photo = await new Promise((resolve, reject) => {
            const reader = new FileReader;
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("อ่านรูปไม่สำเร็จ ลองถ่ายใหม่"));
            reader.readAsDataURL(file);
        });
        return { photo, photoMeta: window.LivePhoto.uploadMeta(file), actionAt: new Date().toISOString() };
    } catch (err) {
        if (err && err.cancelled) return null;
        throw err;
    }
}

// Shift picker: shown when Admin has set up shifts; one must be ticked.
function renderAttShiftPicker() {
    const box = $("#attShiftPicker");
    const list = $("#attShiftOptions");
    if (!box || !list) return;
    const shifts = attState.shifts || [];
    const chosen = attState.shiftId && shifts.some(s => s.id === attState.shiftId) ? attState.shiftId : "";
    attState.shiftId = chosen;
    // Grouped by team, each shift a small chip, so 13 shifts fit in about half a screen.
    const groups = [];
    shifts.forEach(s => {
        const team = String(s.team || "").trim();
        let group = groups.find(g => g.team === team);
        if (!group) groups.push(group = { team, shifts: [] });
        group.shifts.push(s);
    });
    const chip = s => {
        const team = String(s.team || "").trim();
        const short = team && s.name.startsWith(team) ? s.name.slice(team.length).trim() : s.name;
        const time = escapeHtmlMobile(s.start) + "–" + escapeHtmlMobile(s.end) + (s.overnight ? " ข้ามคืน" : "");
        return '<label class="att-shift-chip"><input type="radio" name="attShift" value="' + escapeHtmlMobile(s.id) + '"' + (s.id === chosen ? " checked" : "") + ' aria-label="' + escapeHtmlMobile(s.name + " " + s.start + "–" + s.end) + '">'
            + (short ? '<strong>' + escapeHtmlMobile(short) + '</strong>' : "") + '<span>' + time + '</span></label>';
    };
    list.innerHTML = groups.map(g => '<div class="att-shift-group">' + (g.team ? '<div class="att-shift-team">' + escapeHtmlMobile(g.team) + '</div>' : "") + '<div class="att-shift-chips">' + g.shifts.map(chip).join("") + "</div></div>").join("");
    list.querySelectorAll('input[name="attShift"]').forEach(input => input.addEventListener("change", () => {
        attState.shiftId = input.value;
        box.classList.remove("att-shift-missing");
    }));
    if (!shifts.length) box.hidden = true;
}

async function submitAttCheckin() {
    const user = currentUser();
    if (!user) return toast("กรุณาเข้าสู่ระบบก่อน");
    const shifts = attState.shifts || [];
    if (shifts.length && !shifts.some(s => s.id === attState.shiftId)) {
        const box = $("#attShiftPicker");
        if (box) { box.hidden = false; box.classList.add("att-shift-missing"); box.scrollIntoView({ behavior: "smooth", block: "center" }); }
        showAttResult("✕ เลือกกะที่เข้าทำงานก่อนเช็คอิน", true);
        return;
    }
    // No zone / job type to pick: the place comes from GPS, the job type from the role.
    const zone = attState.currentLocation?.name || "";
    const roleJobType = {Driver:"Transport",WH_Staff:"Inbound",WH3_TeamLeader:"Inbound",Team_Transport:"Transport",Terminal:"XRay",Billing:"Other"}[user.role] || "Other";
    const jobType = roleJobType;
    const btn = $("#attCheckinBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "กำลังตรวจตำแหน่ง...";
    }
    let stage = "gps";
    attState.busy = true;
    try {
        const gps = await refreshGpsForAtt();
        stage = "geofence";
        const geofence = await updateAttendanceGeofenceStatus(gps.gpsLat, gps.gpsLon);
        if (!geofence || geofence.canCheckIn === false) throw new Error("อยู่นอกจุดลงเวลาที่กำหนด จึงยังเช็กอินไม่ได้");
        stage = "camera";
        const selfie = await takeAttSelfie("checkin");
        if (!selfie) throw Object.assign(new Error("ยกเลิกการถ่ายรูป ยังไม่ได้เช็คอิน"), { attCode: "CANCELLED" });
        stage = "server";
        if (btn) btn.textContent = "กำลังบันทึก...";
        const res = await api("/api/attendance/checkin", {
            userId: user.id,
            ...selfie,
            ...gps,
            zone: zone,
            jobType: jobType,
            shiftId: attState.shiftId || undefined
        });
        attState.currentRecord = res.record;
        renderAttendanceStatus(res.record);
        loadMyAttTasks();
        showAttResult("✓ เช็คอินสำเร็จ เวลา " + formatBangkokMobile(res.record.checkInTime), false);
    } catch (err) {
        reportAttFailure("checkin", stage, err);
        const msg = err.message || "เกิดข้อผิดพลาด";
        showAttResult("✕ " + msg, true);
        // Already checked in (this screen was out of date): show the check-out button.
        if (err.code === "ATTENDANCE_ALREADY_CHECKED_IN") loadAttendanceStatus();
    } finally {
        attState.busy = false;
        if (btn && !attState.currentRecord) {
            btn.disabled = false;
            btn.textContent = "เข้างาน · เช็คอิน";
        }
    }
}

async function submitSimulatedAttCheckin() {
    const user = currentUser();
    const job = simulatedCheckinJob();
    if (!user || !job) return toast("เช็คอินจำลองใช้ได้เฉพาะงานทดสอบที่มอบหมายให้คุณ");
    const button = $("#attSimulatedCheckinBtn");
    if (button) {
        button.disabled = true;
        button.textContent = "กำลังบันทึกข้อมูลทดสอบ...";
    }
    try {
        const simulatedGps = {
            gpsLat: 13.694,
            gpsLon: 100.7501
        };
        const res = await api("/api/attendance/checkin", {
            userId: user.id,
            photo: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL7WQAAAABJRU5ErkJggg==",
            ...simulatedGps,
            zone: "ทดสอบระบบ",
            jobType: "Pickup",
            simulation: true,
            testHouse: job.houseNumber
        });
        attState.currentRecord = res.record;
        attState.gpsLat = simulatedGps.gpsLat;
        attState.gpsLon = simulatedGps.gpsLon;
        renderAttendanceStatus(res.record);
        loadMyAttTasks();
        showAttResult("เช็คอินจำลองสำเร็จ — ใช้ทดสอบ Flow ของ " + job.houseNumber, false);
        toast("เช็คอินจำลองสำเร็จ");
    } catch (err) {
        showAttResult("✕ " + (err.message || "เช็คอินจำลองไม่สำเร็จ"), true);
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "เช็คอินจำลองสำหรับทดสอบ";
        }
    }
}

// Tell HR why a check-in/out failed on the phone (camera, GPS, network): the server never sees these.
// Server refusals are logged by the server itself. Reason only: no photo, no coordinates.
function reportAttFailure(kind, stage, err) {
    const msg = String(err?.message || "");
    if (stage === "server") {
        if (!(err instanceof TypeError || /เกิน 45 วินาที|Failed to fetch|NetworkError|Load failed|HTTP 5/.test(msg))) return;
        stage = "network";
    }
    try {
        api("/api/attendance/client-failure", { kind, stage, errorName: err?.cameraErrorName || err?.name || "", code: err?.attCode || "", message: msg.slice(0, 200), inApp: window.CameraHelp?.inAppKind?.() || "" }).catch(() => {});
    } catch (e) { /* reporting must never block the person */ }
}

// Past the shift end with no OT request covering it: offer a one-tap OT
// request (shift end → now) before checking out. Resolves "ot" (with a
// reason), "skip" or "cancel". Any error means: just check out as before.
async function askAttOvertime() {
    let suggestion = null;
    try { suggestion = (await api("/api/attendance/overtime-suggestion", undefined, "GET"))?.suggestion || null; } catch (_) { return { choice: "skip" }; }
    if (!suggestion) return { choice: "skip" };
    const hours = Math.floor(suggestion.minutes / 60), mins = suggestion.minutes % 60;
    const over = (hours ? hours + " ชม. " : "") + (mins ? mins + " นาที" : "");
    let sheet = document.getElementById("attOtSheet");
    if (!sheet) {
        sheet = document.createElement("div");
        sheet.id = "attOtSheet";
        sheet.className = "confirm-sheet att-ot-sheet";
        document.body.appendChild(sheet);
    }
    const chips = (suggestion.reasons || []).map((text, i) => `<button type="button" class="att-ot-chip" data-ot-reason="${i}">${escapeHtmlMobile(text)}</button>`).join("");
    sheet.innerHTML = `<div class="confirm-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="attOtTitle">
        <strong id="attOtTitle">เลยเวลาเลิกกะ ${escapeHtmlMobile(over.trim())}</strong>
        <p>กะเลิก ${escapeHtmlMobile(suggestion.shiftEnd)} · ขอโอที <b>${escapeHtmlMobile(suggestion.startTime)}–${escapeHtmlMobile(suggestion.endTime)}</b> ก่อนเช็คเอาต์ไหม? เลือกสาเหตุ 1 ข้อ</p>
        <div class="att-ot-chips">${chips}<button type="button" class="att-ot-chip" data-ot-reason="other">อื่น ๆ (พิมพ์เอง)</button></div>
        <textarea id="attOtOther" class="fo-select" rows="2" maxlength="300" placeholder="พิมพ์สาเหตุสั้น ๆ" hidden></textarea>
        <div class="confirm-sheet-actions">
          <button type="button" data-ot-skip>ไม่ขอ · เช็คเอาต์เลย</button>
          <button type="button" data-ot-send disabled>ขอโอที + เช็คเอาต์</button>
        </div>
      </div>`;
    sheet.hidden = false;
    return new Promise(resolve => {
        let picked = null;
        const other = sheet.querySelector("#attOtOther"), send = sheet.querySelector("[data-ot-send]");
        const reasonText = () => picked === "other" ? other.value.trim() : (suggestion.reasons || [])[picked] || "";
        const refresh = () => { send.disabled = !reasonText(); };
        const done = result => { sheet.hidden = true; sheet.onclick = null; resolve(result); };
        sheet.querySelectorAll("[data-ot-reason]").forEach(chip => chip.addEventListener("click", () => {
            picked = chip.dataset.otReason === "other" ? "other" : Number(chip.dataset.otReason);
            sheet.querySelectorAll("[data-ot-reason]").forEach(item => item.classList.toggle("on", item === chip));
            other.hidden = picked !== "other";
            if (picked === "other") other.focus();
            refresh();
        }));
        other.addEventListener("input", refresh);
        sheet.querySelector("[data-ot-skip]").addEventListener("click", () => done({ choice: "skip" }));
        send.addEventListener("click", () => { if (reasonText()) done({ choice: "ot", suggestion, reason: reasonText() }); });
        sheet.onclick = event => { if (event.target === sheet) done({ choice: "cancel" }); };
    });
}

async function sendAttOvertime(user, picked) {
    try {
        await api("/api/hr/ot", {
            employeeId: user.id, requesterId: user.id, date: picked.suggestion.date,
            startTime: picked.suggestion.startTime, endTime: picked.suggestion.endTime,
            workRef: "ทำงานต่อหลังเลิกกะ (ขอตอนเช็คเอาต์)", reason: picked.reason
        });
        toast("ส่งใบขอโอทีแล้ว รอหัวหน้าอนุมัติ");
    } catch (error) {
        toast((error.message || "ส่งใบขอโอทีไม่สำเร็จ") + " · กำลังเช็คเอาต์ต่อ");
    }
}

async function submitAttCheckout() {
    const user = currentUser();
    if (!user) return toast("กรุณาเข้าสู่ระบบก่อน");
    const btn = $("#attCheckoutBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "กำลังบันทึก...";
    }
    let stage = "gps";
    const openId = attState.currentRecord?.id || "";
    attState.busy = true;
    try {
        // GPS warms up while the person answers the OT question (if any).
        const gpsPending = refreshGpsForAtt();
        gpsPending.catch(() => {});
        const overtime = await askAttOvertime();
        if (overtime.choice === "cancel") return;
        if (overtime.choice === "ot") await sendAttOvertime(user, overtime);
        const gps = await gpsPending;
        stage = "camera";
        const selfie = await takeAttSelfie("checkout");
        if (!selfie) throw Object.assign(new Error("ยกเลิกการถ่ายรูป ยังไม่ได้เช็คเอาท์"), { attCode: "CANCELLED" });
        stage = "server";
        const res = await api("/api/attendance/checkout", {
            userId: user.id,
            ...selfie,
            ...gps
        });
        attState.currentRecord = null;
        setAttDayDone(res.record);
        attState.photoBase64 = null;
        await stopAttendanceLocationTracking("checkout", false);
        renderAttendanceStatus(null);
        showAttResult("เช็คเอาต์สำเร็จ เวลา " + formatBangkokMobile(res.record.checkOutTime), false);
    } catch (err) {
        // The server may have saved the check-out although the reply never
        // arrived (slow network or a busy server).  Ask before showing an error.
        if (stage === "server" && await attCheckoutLanded(user, openId)) return;
        reportAttFailure("checkout", stage, err);
        showAttResult("✕ " + (err.message || "เกิดข้อผิดพลาด"), true);
        // No open check-in: the message already says what was last recorded; reload the screen state.
        if (err.code === "NO_OPEN_CHECKIN") loadAttendanceStatus();
    } finally {
        attState.busy = false;
        if (btn) {
            btn.disabled = false;
            btn.textContent = "ออกงาน · เช็คเอาต์";
        }
    }
}

// After a failed check-out reply: if the server shows this check-in already
// checked out, finish the screen as a success.  Any error here means: unknown.
async function attCheckoutLanded(user, openId) {
    if (!openId) return false;
    try {
        const res = await api("/api/attendance/today", undefined, "GET");
        // myLast covers a night shift dated yesterday, which "today" no longer lists once closed.
        const record = [res.myLast, ...(res.records || [])].find(r => r && r.id === openId && r.checkOutTime && (!r.userId || r.userId === user.id));
        if (!record) return false;
        attState.currentRecord = null;
        setAttDayDone(record);
        attState.photoBase64 = null;
        await stopAttendanceLocationTracking("checkout", false);
        renderAttendanceStatus(null);
        showAttResult("เช็คเอาต์สำเร็จ เวลา " + formatBangkokMobile(record.checkOutTime) + " (ระบบบันทึกไว้แล้ว แม้สัญญาณตอบกลับช้า)", false);
        return true;
    } catch (_) {
        return false;
    }
}

function showAttResult(msg, isError) {
    const el = $("#attResult");
    if (!el) return;
    el.textContent = msg;
    el.className = "result " + (isError ? "error" : "success");
    el.hidden = false;
    // Errors stay until the next try, so the person (or whoever helps them) can read what went wrong.
    clearTimeout(showAttResult.timer);
    if (!isError) showAttResult.timer = setTimeout(() => {
        el.hidden = true;
    }, 5e3);
}

function formatBangkokMobile(iso) {
    if (!iso) return "—";
    try {
        return new Intl.DateTimeFormat("th-TH", {
            timeZone: "Asia/Bangkok",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            day: "2-digit",
            month: "short"
        }).format(new Date(iso));
    } catch (e) {
        return iso;
    }
}

function escapeHtmlMobile(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function loadMyAttTasks() {
    const user = currentUser();
    if (!user) return;
    const container = $("#attMyTasks");
    if (!container) return;
    try {
        const res = await api("/api/taskgroups/my?userId=" + encodeURIComponent(user.id), null, "GET");
        const groups = res.groups || [];
        if (!groups.length) {
            container.innerHTML = `<div class="att-no-tasks">ยังไม่มีงานที่ได้รับมอบหมาย</div>`;
            return;
        }
        container.innerHTML = groups.map(g => `\n      <div class="att-my-task-card" style="border-left:4px solid ${g.color || "#2563eb"}">\n        <div class="att-my-task-name">${escapeHtmlMobile(g.name)}</div>\n        <div class="att-my-task-meta">\n          ${g.zone ? "" + escapeHtmlMobile(g.zone) + "  " : ""}${g.type || ""}\n          <span class="att-my-task-team">${g.assignedUsers.length} คน</span>\n        </div>\n        <button class="att-my-complete-btn" onclick="completeMyTask('${g.id}')">✓ งานเสร็จแล้ว</button>\n      </div>`).join("");
    } catch (e) {
        container.innerHTML = `<div style="font-size:12px;color:red">โหลดไม่ได้: ${escapeHtmlMobile(e.message)}</div>`;
    }
}

async function completeMyTask(groupId) {
    const user = currentUser();
    if (!user || !confirm("ยืนยันว่างานเสร็จสิ้น?")) return;
    try {
        await api("/api/taskgroups/complete", {
            groupId: groupId,
            completedBy: user.name
        });
        showAttResult("✓ รายงานเสร็จงานแล้ว — หัวหน้าได้รับแจ้งเตือนแล้ว", false);
        setTimeout(loadMyAttTasks, 600);
    } catch (err) {
        showAttResult("✕ " + (err.message || "เกิดข้อผิดพลาด"), true);
    }
}

function showConfirmSheet(title, desc, onOk, onCancel) {
    const sheet = document.getElementById("confirmSheet");
    if (!sheet) {
        onOk();
        return;
    }
    document.getElementById("confirmSheetTitle").textContent = title;
    document.getElementById("confirmSheetDesc").textContent = desc;
    sheet.hidden = false;
    const okBtn = document.getElementById("confirmSheetOk");
    const cancelBtn = document.getElementById("confirmSheetCancel");
    const close = () => {
        sheet.hidden = true;
        okBtn.onclick = null;
        cancelBtn.onclick = null;
    };
    okBtn.onclick = () => {
        close();
        onOk();
    };
    cancelBtn.onclick = () => {
        close();
        onCancel?.();
    };
    sheet.onclick = e => {
        if (e.target === sheet) {
            close();
            onCancel?.();
        }
    };
}

(function initPickupStepper() {
    const steps = Array.from(document.querySelectorAll("#pickupWorkflowDetails .mwf-step"));
    const stepper = document.getElementById("mwfStepper");
    if (!steps.length || !stepper) return;
    const labels = [ "เช็คอิน", "รายละเอียดสินค้า", "ตรวจ + ถ่ายรูป", "เซ็น + จบงาน" ];
    let cur = 1;
    let booted = false;
    function render() {
        steps.forEach(s => {
            s.hidden = Number(s.dataset.mstep) !== cur;
        });
        stepper.innerHTML = labels.map((l, i) => {
            const n = i + 1;
            const cls = n === cur ? "active" : "";
            return `<button type="button" class="mwf-dot ${cls}" data-goto="${n}" onclick="setPickupStep(${n})"><span>${n}</span><small>${l}</small></button>`;
        }).join("");
        const prev = document.getElementById("mwfPrev");
        const next = document.getElementById("mwfNext");
        if (prev) prev.style.visibility = cur === 1 ? "hidden" : "visible";
        if (next) next.style.display = cur === steps.length ? "none" : "";
        if (booted) stepper.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
        booted = true;
    }
    document.getElementById("mwfPrev")?.addEventListener("click", () => {
        if (cur > 1) {
            cur -= 1;
            render();
        }
    });
    document.getElementById("mwfNext")?.addEventListener("click", () => {
        if (cur < steps.length) {
            cur += 1;
            render();
        }
    });
    // The mobile view can re-render inside an embedded browser after an
    // authentication refresh.  Keep a direct handler on each visible step so
    // the Pickup flow remains navigable even when delegated events are lost.
    window.setPickupStep = step => {
        cur = Math.max(1, Math.min(steps.length, Number(step) || 1));
        render();
    };
    stepper.addEventListener("click", e => {
        const b = e.target.closest("[data-goto]");
        if (b) {
            window.setPickupStep(b.dataset.goto);
        }
    });
    render();
})();

(function initConfirmGates() {
    const gate = (id, title, desc) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        let passed = false;
        btn.addEventListener("click", e => {
            if (passed) {
                passed = false;
                return;
            }
            e.preventDefault();
            e.stopImmediatePropagation();
            showConfirmSheet(title, desc, () => {
                passed = true;
                btn.click();
            });
        }, true);
    };
    gate("completePickupBtn", "ยืนยันรับสินค้าแล้ว?", "ระบบจะบันทึกเวลา รูปถ่าย และชื่อผู้ตรวจ/ผู้รับ เมื่อรับครบเฉพาะจุดนี้ ให้ทำจุดรับที่เหลือต่อ รถกลับ WH3 ได้หลังรับครบทั้งรอบ");
    gate("loadCargoBtn", "ยืนยันโหลดสินค้าขึ้นรถ?", "ตรวจสินค้าครบตาม checklist และแปะ Sticker (ถ้าเป็นงานพิเศษ) แล้วใช่ไหม");
    gate("arriveWh3Btn", "ยืนยันถึง WH3 แล้ว?", "House ทั้งหมดในรอบจะเปลี่ยนเป็นรอใบตรวจปล่อย");
})();

var foState = {
    nav: "home",
    attToday: [],
    attAt: 0
};

function foMyRecordToday() {
    const user = currentUser();
    // A mis-tap record under 30 minutes does not finish the day (see attShortRecord).
    return (foState.attToday || []).find(r => r.userId === user?.id && !attShortRecord(r)) || null;
}

async function foLoadAttToday(force) {
    if (!force && foState.attToday.length && Date.now() - foState.attAt < 6e4) return;
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(`${API_BASE}/api/attendance/today`, { signal: controller.signal });
        clearTimeout(timeout);
        const data = await res.json();
        foState.attToday = data.records || [];
        attState.myLast = data.myLast || null;
    } catch (e) {
        // Attendance is supplementary on the home screen.  A slow request
        // must never prevent the driver from seeing their assigned work.
        foState.attToday = [];
    } finally {
        foState.attAt = Date.now();
    }
}

function showMnav(nav, opts) {
    const tabs = allowedMobileTabs(currentUser()?.role);
    // Attendance-only accounts get two screens: check-in and their own leave/OT.
    if (tabs.length === 1 && tabs[0] === "attendance" && nav !== "hr" && nav !== "profile") {
        nav = "work";
        showTab("attendance");
    }
    document.querySelectorAll("#attEntrySwitch button").forEach(b => b.classList.toggle("active", b.dataset.mnav === nav));
    foState.nav = nav;
    document.body.dataset.mnav = nav;
    applyMapNavVisibility();
    document.querySelectorAll("#foBottomNav button").forEach(b => b.classList.toggle("active", b.dataset.mnav === nav));
    const moreBtn = document.getElementById("foMoreBtn");
    if (moreBtn) moreBtn.classList.toggle("active", nav === "hr" || nav === "profile");
    foCloseMore();
    document.querySelectorAll(".mnav-panel").forEach(pn => {
        pn.hidden = pn.id !== `mnav-${nav}`;
    });
    const workEls = document.querySelectorAll(".hero-card, .action-grid, .mobile-panel");
    workEls.forEach(el => {
        el.style.display = nav === "work" ? "" : "none";
    });
    if (nav === "work") {
        document.querySelectorAll(".mobile-panel").forEach(el => {
            el.style.display = "";
        });
    }
    if (nav === "home") renderMHome();
    if (nav === "work") renderDriverOutboundLeg(false);
    if (nav === "map") renderMMap(true);
    if (nav === "docs") renderMDocs();
    if (nav === "profile") renderMProfile();
    if (nav === "hr") renderMHr();
    if (nav === "service") renderMService();
    window.scrollTo({
        top: 0
    });
    mnavHistory(nav === "hr" ? { mnav: nav, mhr: mhrState.tab } : { mnav: nav }, opts);
}

// The phone's Back / Forward buttons move between the app's screens instead of
// leaving the page (which reloaded the previous page and dropped the
// "device verified" flag from the address).
function mnavHistory(entry, opts) {
    if (opts && opts.fromHistory) return;
    try {
        const now = history.state || {};
        if (!now.mnav) history.replaceState({ ...now, ...entry }, "", location.href);
        else if (now.mnav !== entry.mnav || (entry.mhr && now.mhr !== entry.mhr)) history.pushState(entry, "", location.href);
    } catch (e) {}
}

window.addEventListener("popstate", event => {
    const entry = event.state;
    if (!entry || !entry.mnav || typeof showMnav !== "function" || !currentUser()) return;
    if (entry.mhr) mhrState.tab = entry.mhr;
    if (entry.mnav !== foState.nav) showMnav(entry.mnav, { fromHistory: true });
    else if (entry.mnav === "hr" && entry.mhr) switchMHr(entry.mhr, { fromHistory: true });
});

function foUntaggedBadge(rec) {
    const tagged = rec && rec.taskGroupId;
    return tagged ? "" : '<span class="fo-badge untagged">ยังไม่ผูกกับงาน</span>';
}

function foJobStatusMeta(job) {
    if(job?.driverDock?.work?.unloadCompletedAt)return {th:'ลงสินค้าเสร็จ',en:'Unloaded',tone:'green'};
    if(job?.driverDock?.work?.unloadStartedAt)return {th:'กำลังลงสินค้า',en:'Unloading',tone:'amber'};
    if(job?.driverDock?.work?.arrivedAt)return {th:'เข้าท่าแล้ว',en:'At Dock',tone:'green'};
    if(job?.driverDock?.phase==='Called')return {th:'เรียกเข้าท่าแล้ว',en:'Called to Dock',tone:'green'};
    const status = job?.status || "Pending";
    const map = {
        AllowToTMO: [ "อนุญาตให้เข้าคลังสินค้า", "Allow to TMO", "green" ],
        ReadyToTMO: [ "รอ TMO อนุมัติ", "Ready to TMO", "amber" ],
        PassCPIn: [ "เข้าพื้นที่คลังสินค้า", "Pass CP (In)", "green" ],
        PassInnerCurbIn: [ "อยู่ในพื้นที่คลังสินค้า", "Pass Inner Curb (In)", "green" ],
        PassInnerCurbOut: [ "ออกจากพื้นที่คลังสินค้า", "Pass Inner Curb (Out)", "amber" ],
        PassCPOut: [ "เสร็จสิ้น", "Pass CP (Out)", "blue" ],
        Completed: [ "เสร็จสิ้น", "Completed", "blue" ],
        Billed: [ "เสร็จสิ้น", "Billed", "blue" ],
        Rejected: [ "ล่าช้าเกินกำหนด", "Rejected", "red" ],
        Cancelled: [ "ยกเลิก", "Cancelled", "red" ],
        Hold: [ "รอตรวจสอบ", "Hold", "amber" ],
        Inbound: [ "ตรวจสอบแล้ว", "Inbound", "green" ],
        Pending: [ "รอดำเนินการ", "Pending", "amber" ]
    };
    const meta = map[status] || [ status, status, "amber" ];
    return {
        th: meta[0],
        en: meta[1],
        tone: meta[2]
    };
}

function foDriverJobCard(job, index = 0) {
    const meta = foJobStatusMeta(job);
    const destination = String(job.routeType || job.destination || "").trim().toUpperCase();
    const outboundLeg = Boolean(job.goodsLoadedAt || job.releasedWh3At || job.terminalArrivedAt || job.terminalClosedAt);
    const direction = outboundLeg ? "ขาออก Terminal" : destination === "WH3" || destination.includes("INBOUND") ? "ขาเข้า WH3" : ["TG", "TGINT", "BFS", "OUTBOUND"].includes(destination) ? "ขาออก Terminal" : "ยังไม่ระบุเส้นทาง";
    // The badge is small, so it shows an arrow, the direction word and the place on separate lines.
    const [directionWord, directionPlace] = direction === "ยังไม่ระบุเส้นทาง" ? ["ไม่ระบุ", "เส้นทาง"] : direction.split(" ");
    const directionTone = direction.startsWith("ขาออก") ? "out" : direction.startsWith("ขาเข้า") ? "in" : "unknown";
    const directionArrow = directionTone === "out" ? "↗" : directionTone === "in" ? "↘" : "•";
    const directionBadge = `<span class="ez-direction ${directionTone}" title="${direction}" aria-label="${direction}"><i aria-hidden="true">${directionArrow}</i><b>${directionWord}</b><small>${directionPlace}</small></span>`;
    const receipt = InboundReceipts.house(job);
    const qaLabel = job.qaVerified === true ? "QC อนุมัติแล้ว" : "QC ยังไม่อนุมัติ";
    const receiptLabel = receipt.complete ? "รับคลังครบแล้ว" : receipt.confirmed ? "รับคลังยังไม่ครบ" : "ยังไม่ยืนยันรับคลัง";
    const pieces = mobilePackingSummary([job]);
    const weight = job.weight || job.grossWeight || "-";
    const bay = job.driverDock?.bayId || "รอเรียก";
    const plate = job.vehiclePlate || currentUser()?.vehiclePlate || "-";
    const flightDate = job.flightTimeLabel || job.flightTime || job.pickupDate || "-";
    const isRejected = [ "Rejected", "Hold" ].includes(job.status);
    const flightRisk = job.flightRiskStatus || "";
    const riskActive = [ "DueToday", "Warning", "Urgent", "Critical", "Breached" ].includes(flightRisk);
    const flightRiskLine = (riskActive ? `<div class="ez-flight-risk ${[ "Critical", "Breached" ].includes(flightRisk) ? "danger" : ""}">${escapeHtmlMobile(flightRisk)}${job.mustNotMissFlight ? " · C/K NO-MISS" : ""}<br><small>ถึงสนามบินก่อน ${escapeHtmlMobile(formatBangkokMobile(job.effectiveAirportDueAt || ""))}</small></div>` : "") + (job.nextTripNotice ? `<div class="soft-note ok"><b>งานถัดไปของรอบรถ</b><br>${escapeHtmlMobile(job.nextTripNotice.nextDestination)}${job.nextTripNotice.expectedAt ? ` · ${escapeHtmlMobile(formatBangkokMobile(job.nextTripNotice.expectedAt))}` : ""}${job.nextTripNotice.note ? `<br><small>${escapeHtmlMobile(job.nextTripNotice.note)}</small>` : ""}</div>` : "");
    const houseToken = encodeURIComponent(job.houseNumber || "");
    return `\n    <article class="ez-driver-job" data-house="${escapeHtmlMobile(job.houseNumber || "")}">\n      <div class="ez-job-strip">\n        ${directionBadge}\n        <div class="ez-job-title">\n          <small>หมายเลขใบขนสินค้า</small>\n          <strong>${escapeHtmlMobile(job.houseNumber || "-")}</strong>\n        </div>\n        <span class="ez-status-pill ${meta.tone}">${escapeHtmlMobile(meta.th)}${meta.en && meta.en !== meta.th ? `<em>${escapeHtmlMobile(meta.en)}</em>` : ""}</span>\n      </div>\n      <div class="ez-job-airline">\n        <span>Booking Airline</span>\n        <b>${escapeHtmlMobile(job.flightNo || "TBC")}</b>\n        <small>${qaLabel}</small>\n        <small>${receiptLabel}</small>\n      </div>\n      ${flightRiskLine}\n      <dl class="ez-job-details">\n        <div><dt>คลังสินค้า</dt><dd>${escapeHtmlMobile(job.terminalDestination || job.destination || "-")}</dd></div>\n        <div><dt>เข้าพื้นที่คลังก่อนเวลา</dt><dd class="${job.redFlag ? "danger" : ""}">${escapeHtmlMobile(flightDate)}</dd></div>\n        <div><dt>อัปเดตล่าสุด</dt><dd>${escapeHtmlMobile(formatBangkokMobile(job.updatedAt || job.createdAt || ""))}</dd></div>\n        <div><dt>ทะเบียนรถ</dt><dd>${escapeHtmlMobile(plate)}</dd></div>\n        <div><dt>เลขคิวหน้าคลัง</dt><dd>${DriverDock.ticket(job.driverDock?.queueNumber)}</dd></div>\n        <div><dt>Dock ที่เรียกเข้า</dt><dd>${escapeHtmlMobile(bay)}</dd></div>\n        <div><dt>${job.locationReleasedAt ? "ตำแหน่งก่อน Pick (ปล่อยแล้ว)" : "ช่องจัดเก็บสินค้า"}</dt><dd>${escapeHtmlMobile(job.locationId || job.slotNo || "รอระบุ")}</dd></div>\n        <div><dt>จำนวนหีบห่อทั้งหมด</dt><dd>${escapeHtmlMobile(String(pieces))}</dd></div>\n        <div><dt>น้ำหนักรวมหีบห่อ</dt><dd>${escapeHtmlMobile(String(weight))}</dd></div>\n        <div><dt>ประเภทสินค้า</dt><dd>${escapeHtmlMobile(job.productType || "-")}</dd></div>\n      </dl>\n      <div class="ez-job-actions">\n        <button type="button" onclick="foFocusDriverJob('${houseToken}')">ดูรายละเอียดงาน</button>\n        ${isRejected ? `<button type="button" class="requeue" onclick="foOpenRequeue('${houseToken}')">รีคิว / Re-Queue</button>` : ""}\n      </div>\n    </article>`;
}

function foFocusDriverJob(houseToken) {
    const houseNumber = decodeURIComponent(houseToken || "");
    const select = $("#driverJobSelect");
    if (select && houseNumber) {
        select.value = houseNumber;
        applyDriverJob(houseNumber);
    }
    showMnav("work");
    // Drivers work in the step-by-step Pickup screen.
    if (currentUser()?.role === "Driver") showTab("pickup");
}

function foOpenRequeue(houseToken) {
    const houseNumber = decodeURIComponent(houseToken || "");
    showMobileActionModal("ยืนยันการรีคิว", `งาน ${houseNumber} ต้องรอ CS/ระบบอนุมัติ Re-Queue ก่อนดำเนินการต่อ`);
}


/* ══════════ ช่องเทียบท่าของฉัน (มือถือ) ══════════ */
let mobileDockRequest=0,mobileDockBusy=false;
// Unload proof photos live here, not in the card: the card is redrawn on every refresh.
const mobileDockProof={key:'',files:[]};
const MOBILE_DOCK_PROOF_MAX=10;
function mobileDockProofFor(key){
    if(mobileDockProof.key!==key){mobileDockProof.files.forEach(item=>URL.revokeObjectURL(item.url));mobileDockProof.key=key;mobileDockProof.files=[];}
    return mobileDockProof.files;
}
function driverDockProofHtml(data,house,sit){
    const files=mobileDockProofFor(`${house}|${data.bay.id}|${data.bay.assignedAt||''}`);
    const thumbs=files.map((item,i)=>`<span style="position:relative;display:inline-block"><img src="${item.url}" alt="รูปที่ ${i+1}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1"><button type="button" data-dock-proof-remove="${i}" aria-label="ลบรูปที่ ${i+1}" style="position:absolute!important;top:-6px!important;right:-6px!important;width:26px!important;height:26px!important;min-width:26px!important;min-height:26px!important;max-width:26px!important;padding:0!important;margin:0!important;border-radius:50%!important;background:#ef4444!important;color:#fff!important;font-size:14px!important;line-height:26px!important;border:0!important;box-shadow:none!important">✕</button></span>`).join('');
    const full=files.length>=MOBILE_DOCK_PROOF_MAX;
    return `<div class="dock-proof"><b>${sit?'รูปลงสินค้าเสร็จ (SIT จำลอง)':'รูปยืนยันลงสินค้าเสร็จ'}</b>
      <p style="margin:4px 0 8px">ถ่ายจากกล้องในแอปเท่านั้น ถ่ายได้หลายรูป (สูงสุด ${MOBILE_DOCK_PROOF_MAX})</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">${thumbs}</div>
      <button type="button" class="fo-primary-btn outline" data-dock-proof-capture ${full||mobileDockBusy?'disabled':''}>📷 ${files.length?`ถ่ายเพิ่ม (มี ${files.length} รูป)`:'ถ่ายรูปด้วยกล้อง'}</button></div>`;
}
async function driverDockCaptureProof(){
    if(mobileDockBusy)return;
    if(!window.LivePhoto)return showMobileActionModal('เปิดกล้องไม่ได้','โหลดกล้องในแอปไม่สำเร็จ กรุณารีเฟรชหน้า');
    if(mobileDockProof.files.length>=MOBILE_DOCK_PROOF_MAX)return;
    const key=mobileDockProof.key;
    try{
        const house=decodeURIComponent(String(key||'').split('|')[0]||'');
        const file=isTestEvidenceHouse(house)?await testEvidenceFile('รูปยืนยันลงสินค้าเสร็จ',house):await window.LivePhoto.capture({title:'รูปยืนยันลงสินค้าเสร็จ'});
        if(mobileDockProof.key!==key)return;
        mobileDockProof.files.push({file,url:URL.createObjectURL(file)});
    }catch(e){if(!e?.cancelled)toast(e?.message||'ถ่ายรูปไม่สำเร็จ');return;}
    void renderMDock();
}
function driverDockControls(data,house){
    if(currentUser()?.role!=='Driver')return '';
    const p=data.progress||{},sit=isTestEvidenceHouse(house);
    const steps=[['arrive','ยืนยันเข้าท่า '+data.bay.id,Boolean(p.arrivedAt),false],['unload-start','เริ่มลงสินค้า',Boolean(p.unloadStartedAt),!p.arrivedAt],['unload-complete','ลงสินค้าเสร็จ',Boolean(p.unloadCompletedAt),!p.unloadStartedAt]];
    const time=v=>v?escapeHtmlMobile(formatBangkokMobile(v)):'ยังไม่บันทึก';
    return `<section class="soft-note" style="margin:12px 0;text-align:left" data-no-i18n><b>${p.unloadCompletedAt?'ลงสินค้าเสร็จแล้ว':p.unloadStartedAt?'กำลังลงสินค้า':p.arrivedAt?'เข้าท่าแล้ว':'รอยืนยันเข้าท่า'}</b>
      <p>ยืนยันด้วยปุ่ม บันทึกเวลาจากเซิร์ฟเวอร์ ไม่ใช่การยืนยันพิกัด GPS</p>
      ${sit?'<p><b>SIT ONLY — ข้อมูลจำลอง ไม่ใช่สินค้าเคลื่อนจริง</b></p>':''}
      ${data.receiptConfirmedAt?'<p>มียอดรับเข้าคลังยืนยันไว้แล้ว ขั้นตอน Dock นี้ไม่แก้ยอดหรือเวลารับเดิม</p>':''}
      <p>เข้าท่า: ${time(p.arrivedAt)}<br>เริ่มลง: ${time(p.unloadStartedAt)}<br>ลงเสร็จ: ${time(p.unloadCompletedAt)}</p>
      ${sit&&!p.unloadCompletedAt?'<label><input type="checkbox" data-dock-simulation> ยืนยันใช้ข้อมูลจำลองเฉพาะ SIT นี้</label>':''}
      ${p.unloadStartedAt&&!p.unloadCompletedAt?driverDockProofHtml(data,house,sit):''}
      ${steps.map(([event,label,done,blocked])=>`<button type="button" class="fo-primary-btn" style="margin-top:8px" data-driver-dock-event="${event}" ${done||blocked||mobileDockBusy?'disabled':''}>${label}${done?' · บันทึกแล้ว':''}</button>`).join('')}
      ${(p.events||[]).filter(e=>e.evidence?.length).map(e=>'<p>'+e.evidence.map(f=>`<a href="${escapeHtmlMobile(f.url)}" target="_blank" rel="noopener">เปิดหลักฐานลงสินค้าเสร็จ</a>`).join(' · ')+'</p>').join('')}
      </section>`;
}
function driverDockStep(button){
    if(mobileDockBusy)return;
    const box=$('#foDockCard'),context=box?.dockContext;
    if(!context)return;
    const event=button.dataset.driverDockEvent,sit=isTestEvidenceHouse(context.house);
    const simulation=sit&&Boolean(box.querySelector('[data-dock-simulation]')?.checked);
    if(sit&&!simulation)return showMobileActionModal('ต้องยืนยันข้อมูล SIT','เลือกยืนยันใช้ข้อมูลจำลองเฉพาะ SIT ก่อนบันทึก');
    const proof=mobileDockProof.files.slice();
    if(event==='unload-complete'&&!proof.length)return showMobileActionModal('ยังไม่มีรูป','ถ่ายรูปยืนยันลงสินค้าเสร็จด้วยกล้องในแอปก่อนบันทึก อย่างน้อย 1 รูป');
    const roundHouses=context.bay.houseNumbers?.length?context.bay.houseNumbers:[context.house];
    const wholeVehicle=roundHouses.length>1;
    showConfirmSheet(button.textContent,`${wholeVehicle?'ทั้งรถ '+roundHouses.length+' House: '+roundHouses.join(', '):'House '+context.house} / ${context.bay.id} / คิว ${DriverDock.ticket(context.bay.queueNumber)}${sit?' / SIT จำลองเท่านั้น':''}`,()=>{
        mobileDockBusy=true;
        void runAction(button,async()=>{
            const actionAt=new Date().toISOString();
            const files=[];
            if(event==='unload-complete')for(const item of proof)files.push(await fileToCompressedBase64({files:[item.file]},1600,.85));
            const dockResult=await api(wholeVehicle?'/api/driver/dock-round-event':'/api/driver/dock-event',{houseNumber:context.house,bayId:context.bay.id,assignedAt:context.bay.assignedAt,expectedRevision:context.progress?.revision||0,event,simulation,requestId:crypto.randomUUID(),actionAt,evidence:files[0],evidenceList:files,note:sit?'SIT ONLY: simulated driver Dock event, no physical goods movement.':''});
            if(event==='unload-complete'){mobileDockProof.files.forEach(item=>URL.revokeObjectURL(item.url));mobileDockProof.files=[];}
            toast(dockResult?.autoReleased?`ลงสินค้าครบแล้ว · คืนช่อง ${dockResult.autoReleased.bayId} อัตโนมัติ ออกจากช่องได้เลย`:event==='unload-complete'?(wholeVehicle?'ลงสินค้าครบทั้งรถ '+roundHouses.length+' House แล้ว':'ลงสินค้า House นี้เสร็จแล้ว · รถจะว่างเมื่อลงครบทั้งรอบ'):'บันทึกขั้นตอน Dock แล้ว');
        }).finally(()=>{mobileDockBusy=false;void renderMDock();});
    });
}
async function renderMDock() {
    const box = $("#foDockCard");
    if (!box) return;
    if(!box.dataset.driverDockBound){box.dataset.driverDockBound='1';box.addEventListener('click',event=>{
        if(event.target.closest('[data-dock-proof-capture]'))return void driverDockCaptureProof();
        const remove=event.target.closest('[data-dock-proof-remove]');
        if(remove){if(mobileDockBusy)return;const [item]=mobileDockProof.files.splice(Number(remove.dataset.dockProofRemove),1);if(item)URL.revokeObjectURL(item.url);return void renderMDock();}
        const button=event.target.closest('[data-driver-dock-event]');if(button&&!button.disabled)driverDockStep(button);});}
    const request=++mobileDockRequest;
    const user = currentUser();
    const house = driverDockSelection()?.houseNumber || "";
    const selectedJob = house ? findAnyJob(house) : null;
    const plate = user?.vehiclePlate || "";
    // Dock booking is the driver's step; other roles (QC, warehouse) never book a bay.
    if (![ "Driver", "Team_Transport" ].includes(user?.role)) { box.hidden = true; return; }
    if (!house && !plate) { box.hidden = true; return; }
    let data = null;
    try {
        const qs = new URLSearchParams();
        if (house) qs.set("houseNumber", house);
        if (plate) qs.set("vehiclePlate", plate);
        const res = await fetch(apiUrl("/api/dock/my?" + qs.toString()));
        if (!res.ok) throw new Error("no dock");
        data = await res.json();
    } catch (e) { if(request===mobileDockRequest)box.hidden = true; return; }
    if(request!==mobileDockRequest||house!==(driverDockSelection()?.houseNumber||''))return;

    if (data.bay) {
        box.dockContext={house,bay:data.bay,progress:data.progress};
        box.hidden = false;
        box.className = "fo-card fo-dock-card ok";
        box.innerHTML = `
          <div class="fo-dock-lbl">ช่องเทียบท่าที่ได้รับ</div>
          <div class="fo-dock-no">Dock ${escapeHtmlMobile(data.bay.id || "-")}</div>
          <div class="fo-dock-kv"><span>เลขคิว</span><b>${DriverDock.ticket(data.bay.queueNumber)}</b></div>
          <div class="fo-dock-kv"><span>ทะเบียนรถ</span><b>${escapeHtmlMobile(data.bay.vehiclePlate || "-")}</b></div>
          <div class="fo-dock-sub">${DriverDock.houses(data.bay).length} House: ${escapeHtmlMobile(DriverDock.houses(data.bay).join(', '))} · ${escapeHtmlMobile(mobilePackingSummary(DriverDock.houses(data.bay).map(h => findAnyJob(h) || {})))}</div>
          <div class="fo-dock-kv"><span>ช่องเก็บปลายทาง</span><b>${escapeHtmlMobile(data.bay.locationId || "รอระบุ")}</b></div>
          <div class="fo-dock-kv"><span>จัดช่องเมื่อ</span><b>${data.bay.assignedAt ? formatBangkokMobile(data.bay.assignedAt).slice(-8, -3) : "-"}</b></div>
          ${driverDockControls(data,house)}
          <button type="button" class="fo-primary-btn" onclick="renderMDock()">รีเฟรชสถานะ</button>`;
        return;
    }
    if (data.queue) {
        box.hidden = false;
        box.className = "fo-card fo-dock-card wait";
        box.innerHTML = `
          <div class="fo-dock-lbl">อยู่ในคิวรอช่องเทียบท่า</div>
          <div class="fo-dock-no">คิว ${DriverDock.ticket(data.queue.queueNumber)}</div>
          <div class="fo-dock-sub">${escapeHtmlMobile(data.queue.houseNumber)} · รออีก ${data.ahead} คัน${data.estimatedWaitMinutes!=null ? ` · ประมาณ ${data.estimatedWaitMinutes} นาที` : ""}</div>
          ${data.queue.suggestedBayId ? `<div class="fo-dock-kv"><span>ช่องที่ระบบเสนอ</span><b>${escapeHtmlMobile(data.queue.suggestedBayId)}</b></div>` : ""}
          <div class="fo-dock-kv"><span>ท่าว่างตอนนี้</span><b>${data.summary?.available ?? "-"} ท่า</b></div>
          <button type="button" class="fo-primary-btn outline" onclick="renderMDock()">รีเฟรชสถานะ</button>`;
        return;
    }
    box.hidden = false;
    box.className = "fo-card fo-dock-card none";
    const nextAction = DriverDock.nextQueueAction(selectedJob);
    const houseToken = encodeURIComponent(house);
    const actionControl = nextAction === "arrive-wh3"
        ? `<button type="button" class="fo-primary-btn" onclick="mobileArriveWh3FromDock(this,'${houseToken}')">📷 แจ้งว่าถึงหน้าคลังแล้ว · ถ่ายรูป</button>`
        : nextAction === "await-release"
            ? `<button type="button" class="fo-primary-btn outline" onclick="foFocusDriverJob('${houseToken}')">ถึง WH3 แล้ว · ไปขั้นรับใบตรวจปล่อย</button>`
            : nextAction === "join-queue"
                ? `<button type="button" class="fo-primary-btn" onclick="mobileJoinDockQueue('${escapeHtmlMobile(house)}')">เข้าคิวรอช่องเทียบท่า</button>`
                : `<button type="button" class="fo-primary-btn outline" onclick="foFocusDriverJob('${houseToken}')">ดูขั้นตอนที่ต้องทำก่อน</button>`;
    box.innerHTML = house ? `
      <div class="fo-dock-lbl">ยังไม่ได้จองช่องเทียบท่า</div>
      <div class="fo-dock-sub">House ${escapeHtmlMobile(house)} · ท่าว่าง ${data.summary?.available ?? "-"} ท่า</div>
      ${actionControl}` : `
      <div class="fo-dock-lbl">ยังจองช่องเทียบท่าไม่ได้</div>
      <div class="fo-dock-sub">ต้องมีใบงานที่มอบหมายให้คุณก่อน · ท่าว่างตอนนี้ ${data.summary?.available ?? "-"} ท่า</div>
      <button type="button" class="fo-primary-btn outline" onclick="showMnav('work')">ไปหน้างานของฉัน</button>`;
}

async function mobileArriveWh3FromDock(button, houseToken) {
    const house = decodeURIComponent(houseToken || "");
    if (!house) return toast("ยังไม่มีเลข House สำหรับยืนยันถึง WH3");
    await runAction(button, async () => {
        const gps = await requirePickupGps();
        const arrivalPhoto = await livePhotoUpload("ถึง WH3 · ถ่ายรถหน้าคลัง");
        const result = await api("/api/pickup/arrive-wh3", {
            arrivalPhoto,
            actionAt: new Date().toISOString(),
            houseNumber: house,
            userId: state.currentUserId,
            ...gps
        });
        await refresh();
        const updatedCount = Number(result.updatedCount || result.jobs?.length || 0);
        showMobileActionModal("ถึง WH3 แล้ว", `House บนรอบรถนี้ทั้ง ${updatedCount || 1} งาน เปลี่ยนเป็น รอใบตรวจปล่อยแล้ว`);
        toast("ถึง WH3 แล้ว · รอใบตรวจปล่อย");
    });
}

async function mobileJoinDockQueue(house) {
    if (!house) return toast("ยังไม่มีเลข House สำหรับจองช่อง");
    try {
        await api("/api/dock/queue", {
            houseNumber: house,
            vehiclePlate: currentUser()?.vehiclePlate || "",
            driverName: currentUser()?.name || "",
            arrived: true
        });
        toast("เข้าคิวแล้ว รอระบบจัดช่องให้");
        renderMDock();
    } catch (e) { toast(e.message || "เข้าคิวไม่สำเร็จ"); }
}

/* ══════════ บอร์ดไฟลท์ด่วน (มือถือ) ══════════ */
function mobileFlightRows() {
    const jobs = (state.dashboard?.jobs || []).filter(j => ![ "Billed", "InvoiceSent", "Completed" ].includes(j.status));
    const now = Date.now();
    const pickDue = j => {
        const list = [ j.effectiveAirportDueAt, j.airportDueAt, j.flightTime, j.closeTime ];
        for (let i = 0; i < list.length; i++) {
            if (!list[i]) continue;
            const t = new Date(list[i]).getTime();
            if (!isNaN(t) && new Date(t).getFullYear() >= 2020) return t;
        }
        return null;
    };
    return jobs.map(j => {
        const t = pickDue(j);
        return { j, min: t === null ? null : (t - now) / 6e4 };
    }).filter(r => r.min !== null && r.min < 12 * 60 && r.min > -120)
      .sort((a, b) => a.min - b.min).slice(0, 6);
}

/* ══════════ สินค้าที่ WH ต้องหา (ออกใบ Cargo Transfer แล้ว) ══════════ */
// Houses whose Cargo Transfer is issued but not yet picked, grouped by truck, for WH staff.
function mobilePickGroups(jobs) {
    const open = (jobs || []).filter(j => j.cargoTransferIssuedAt && !j.outboundPickedAt && !j.goodsLoadedAt
        && ![ "Cancelled", "Rejected", "Billed", "InvoiceSent", "Completed" ].includes(j.status));
    const groups = new Map();
    for (const j of open) {
        const key = (j.cargoTransferGroup || [ j.houseNumber ]).slice().sort().join("|");
        if (!groups.has(key)) groups.set(key, { plate: j.aotVehiclePlate || j.vehiclePlate || "-", to: j.terminalDestination || "-",
            when: [ j.cargoTransferDate, j.cargoTransferTime ].filter(Boolean).join(" "), issuedAt: j.cargoTransferIssuedAt, jobs: [] });
        groups.get(key).jobs.push(j);
    }
    return [ ...groups.values() ].sort((a, b) => String(a.issuedAt).localeCompare(String(b.issuedAt)));
}

function mobilePickQty(job) {
    const packing = mobilePackingSummary([ job ]);
    if (packing !== "ยังไม่ยืนยันหน่วยบรรจุ") return packing;
    return job.pieceCount ? `${job.pieceCount} ชิ้น` : packing;
}

// Text a WH search matches: House, customer, slot, flight and truck.
function mobilePickText(job, group) {
    return [ job.houseNumber, job.customerName, job.locationId, job.slotNo, job.flightNo, group?.plate, group?.to ]
        .filter(Boolean).join(" ").toLowerCase();
}

// Filter by search text and customer, then order rows by slot so staff walk the aisles once; found rows go last.
function mobilePickView(groups, { q = "", customer = "" } = {}) {
    const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
    const slot = j => String(j.locationId || j.slotNo || "￿");
    return groups.map(g => ({ ...g, jobs: g.jobs
        .filter(j => (!customer || (j.customerName || "ไม่ระบุลูกค้า") === customer) && words.every(w => mobilePickText(j, g).includes(w)))
        .sort((x, y) => (!!x.outboundFoundAt - !!y.outboundFoundAt) || slot(x).localeCompare(slot(y), "en", { numeric: true })) }))
        .filter(g => g.jobs.length);
}

const M_PICK_FOLD = 6;
function renderMPick() {
    const box = $("#foPickCard");
    if (!box) return;
    const role = currentUser()?.role;
    const groups = [ "WH_Staff", "WH3_TeamLeader", "Admin", "Executive" ].includes(role) ? mobilePickGroups(state.dashboard?.jobs) : [];
    if (!groups.length) { box.hidden = true; box.innerHTML = ""; return; }
    const all = groups.flatMap(g => g.jobs);
    const filter = state.mPick ||= { q: "", customer: "", open: {} };
    const customers = [ ...all.reduce((m, j) => m.set(j.customerName || "ไม่ระบุลูกค้า", (m.get(j.customerName || "ไม่ระบุลูกค้า") || 0) + 1), new Map()) ]
        .sort((a, b) => b[1] - a[1]);
    if (filter.customer && !customers.some(([c]) => c === filter.customer)) filter.customer = "";
    const found = all.filter(j => j.outboundFoundAt).length;
    const tools = all.length > 4;
    box.hidden = false;
    box.className = "fo-card fo-pick-card";
    box.innerHTML = `
      <div class="fo-pick-head"><b>สินค้าที่ต้องหา</b><span>เจอแล้ว ${found}/${all.length} House · ออกใบ Cargo Transfer แล้ว</span></div>
      ${tools ? `<div class="fo-pick-tools">
        <input type="search" id="foPickSearch" inputmode="search" autocomplete="off" placeholder="ค้นหา House ลูกค้า ช่อง เที่ยวบิน" value="${escapeHtmlMobile(filter.q)}" aria-label="ค้นหาสินค้าที่ต้องหา">
        ${customers.length > 1 ? `<div class="fo-pick-chips" role="group" aria-label="กรองตามลูกค้า">
          <button type="button" data-pick-cust="" aria-pressed="${!filter.customer}">ทั้งหมด ${all.length}</button>
          ${customers.map(([c, n]) => `<button type="button" data-pick-cust="${escapeHtmlMobile(c)}" aria-pressed="${filter.customer === c}">${escapeHtmlMobile(c)} ${n}</button>`).join("")}
        </div>` : ""}
      </div>` : ""}
      <div id="foPickList"></div>`;
    const list = $("#foPickList");
    const draw = () => {
        const view = mobilePickView(groups, filter);
        const searching = !!(filter.q || filter.customer);
        list.innerHTML = view.length ? view.map((g, gi) => {
            const key = g.jobs.map(j => j.houseNumber).join("|") + gi;
            const open = searching || filter.open[key] || g.jobs.length <= M_PICK_FOLD;
            const rows = open ? g.jobs : g.jobs.slice(0, M_PICK_FOLD);
            return `<div class="fo-pick-group">
              <div class="fo-pick-truck">รถ ${escapeHtmlMobile(g.plate)} → ${escapeHtmlMobile(g.to)}${g.when ? ` · ${escapeHtmlMobile(g.when)}` : ""} · ${g.jobs.length} House</div>
              ${rows.map(j => `
                <button type="button" class="fo-pick-row${j.outboundFoundAt ? " done" : ""}" data-pick-house="${escapeHtmlMobile(j.houseNumber)}">
                  <span class="loc">${escapeHtmlMobile(j.locationId || j.slotNo || "?")}</span>
                  <span class="h"><b>${escapeHtmlMobile(j.houseNumber)}</b>${j.customerName ? `<em class="cust">${escapeHtmlMobile(j.customerName)}</em>` : ""}<small>${escapeHtmlMobile(mobilePickQty(j))}${j.flightNo ? ` · ${escapeHtmlMobile(j.flightNo)}` : ""}</small></span>
                  <span class="go">${j.outboundFoundAt ? "เจอแล้ว · เบิก" : "หา →"}</span>
                </button>`).join("")}
              ${open ? "" : `<button type="button" class="fo-pick-more" data-pick-open="${escapeHtmlMobile(key)}">ดูอีก ${g.jobs.length - M_PICK_FOLD} House</button>`}
            </div>`;
        }).join("") : `<p class="fo-pick-empty">ไม่พบ House ที่ตรงกับ "${escapeHtmlMobile(filter.q || filter.customer)}"</p>`;
        list.querySelectorAll("[data-pick-house]").forEach(btn => btn.addEventListener("click", () => {
            const house = btn.dataset.pickHouse;
            smartScanGoTab("outbound");
            const el = $("#terminalHouse");
            if (el) el.value = house;
            try { unlockOutboundWorkflow(house, "manual"); } catch (error) { toast(error.message); }
        }));
        list.querySelectorAll("[data-pick-open]").forEach(btn => btn.addEventListener("click", () => { filter.open[btn.dataset.pickOpen] = true; draw(); }));
    };
    $("#foPickSearch")?.addEventListener("input", e => { filter.q = e.target.value.trim(); draw(); });
    box.querySelectorAll("[data-pick-cust]").forEach(btn => btn.addEventListener("click", () => {
        filter.customer = btn.dataset.pickCust;
        box.querySelectorAll("[data-pick-cust]").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
        draw();
    }));
    draw();
}

function renderMFlight() {
    const box = $("#foFlightCard");
    if (!box) return;
    const rows = mobileFlightRows();
    if (!rows.length) { box.hidden = true; return; }
    const tier = m => m < 0 ? "cr" : m < 120 ? "cr" : m < 240 ? "wn" : "ok";
    const lbl = m => {
        const abs = Math.abs(m), hh = Math.floor(abs / 60), mm = Math.round(abs % 60);
        const txt = hh >= 24 ? Math.floor(hh / 24) + " วัน" : (hh > 0 ? hh + " ชม. " + mm + " น." : mm + " น.");
        return m < 0 ? "เลย " + txt : txt;
    };
    const crit = rows.filter(r => r.min < 120).length;
    box.hidden = false;
    box.className = "fo-card fo-flight-card";
    box.innerHTML = `
      <div class="fo-fl-head"><b>งานด่วนวันนี้</b><span>${crit ? crit + " งานเร่งด่วน" : "ไม่มีงานเร่งด่วน"}</span></div>
      ${rows.map(r => `
        <div class="fo-fl-row ${tier(r.min)}">
          <span class="f">${escapeHtmlMobile(r.j.flightNo || "—")}</span>
          <span class="h">${escapeHtmlMobile(r.j.houseNumber)} · ${escapeHtmlMobile(r.j.destAirport || r.j.destination || "-")}</span>
          <span class="l">${lbl(r.min)}</span>
        </div>`).join("")}`;
}

async function renderMHome() {
    const user = currentUser();
    if (!user) return;
    const nameEl = $("#foUserName");
    if (nameEl) nameEl.textContent = user.name || "-";
    // Render the operational queue immediately.  Attendance can refresh in
    // the background, so a slow endpoint does not leave the whole page on
    // "กำลังโหลด...".
    const attendanceFresh = foState.attAt && Date.now() - foState.attAt < 6e4;
    if (!attendanceFresh) {
        foLoadAttToday(true).then(() => {
            if (foState.nav === "home") renderMHome();
        });
    }
    renderDriverOutboundLeg(false);
    const rec = foMyRecordToday();
    const dayStatus = $("#foDayStatus");
    if (dayStatus) {
        if (!rec) {
            dayStatus.textContent = "พร้อมทำงาน";
            dayStatus.className = "fo-status-chip gray";
        } else if (!rec.checkOutTime) {
            dayStatus.textContent = "กำลังปฏิบัติงาน";
            dayStatus.className = "fo-status-chip green";
        } else {
            dayStatus.textContent = "ออกงานแล้ว";
            dayStatus.className = "fo-status-chip blue";
        }
    }
    const card = $("#foCheckinCard");
    if (card) {
        const gpsIn = rec && rec.checkInLat ? `${Number(rec.checkInLat).toFixed(4)}, ${Number(rec.checkInLon).toFixed(4)}` : "ไม่มีพิกัด";
        const gpsOut = rec && rec.checkOutLat ? `${Number(rec.checkOutLat).toFixed(4)}, ${Number(rec.checkOutLon).toFixed(4)}` : "";
        card.innerHTML = !rec ? `\n      <div class="fo-ci-status"><strong>ยังไม่ได้เช็คอินวันนี้</strong><span>เริ่มงานด้วยการเช็คอิน พร้อมรูปถ่ายและ GPS</span><small class="fo-ci-last">${attLastText(attState.myLast)}</small></div>\n      <button type="button" class="fo-primary-btn big" onclick="foGoCheckin()">→ เข้างาน · เช็คอิน</button>${foForgotLink()}` : `\n      <div class="fo-ci-status">\n        <strong>${rec.checkOutTime ? "จบวันทำงานแล้ว" : "กำลังปฏิบัติงาน"} ${foUntaggedBadge(rec)}</strong>\n        <div class="fo-ci-grid">\n          <div><small>เริ่มงาน</small><b>${formatBangkokMobile(rec.checkInTime).slice(-8, -3) || "-"}</b><span>${gpsIn}</span></div>\n          <div><small>เลิกงาน</small><b>${rec.checkOutTime ? formatBangkokMobile(rec.checkOutTime).slice(-8, -3) : "—"}</b>${gpsOut ? `<span>${gpsOut}</span>` : ""}</div>\n        </div>\n      </div>\n      ${!rec.checkOutTime ? `<button type="button" class="fo-primary-btn big fo-btn-checkout" onclick="foGoCheckin()">ออกงาน · เช็คเอาต์ →</button>` : ""}${foForgotLink()}`;
    }
    const allDriverJobs = visibleDriverJobs(true);
    const runningJobs = allDriverJobs.filter(j => !mobileJobCompleted(j));
    const completedJobs = allDriverJobs.filter(j => mobileJobCompleted(j));
    const cancelledJobs = allDriverJobs.filter(j => [ "Cancelled", "Rejected" ].includes(j.status));
    const jobs = runningJobs.filter(j => ![ "Cancelled", "Rejected" ].includes(j.status));
    const next = driverDockSelection(jobs);
    const jc = $("#foNextJobCard");
    if (jc) {
        jc.classList.add("ez-driver-home-card");
        jc.innerHTML = `\n      <div class="ez-summary-head">\n        <div><strong>สรุปคิว</strong><span>ข้อมูลวันนี้ ${formatBangkokMobile((new Date).toISOString())}</span></div>\n        <button type="button" class="ez-refresh-btn" onclick="refresh()">↻ รีเฟรช</button>\n      </div>\n      <div class="ez-summary-tiles">\n        <button type="button" class="active" onclick="showMnav('work')"><span></span><b>${runningJobs.length}</b><small>กำลังดำเนินการ</small></button>\n        <button type="button" onclick="showMnav('map')"><span></span><b>${completedJobs.length}</b><small>เสร็จสิ้น</small></button>\n        <button type="button" onclick="showMnav('work')"><span>✕</span><b>${cancelledJobs.length}</b><small>ยกเลิก</small></button>\n        <button type="button" onclick="showMnav('work')"><span>▦</span><b>${allDriverJobs.length}</b><small>ทั้งหมด</small></button>\n      </div>\n      <div class="ez-queue-title"><strong>จำนวนคิวทั้งหมด: ${allDriverJobs.length}</strong><span>กำลังดำเนินการ (${runningJobs.length}) · เสร็จสิ้น (${completedJobs.length}) · ยกเลิก (${cancelledJobs.length})</span></div>\n      <div class="ez-driver-tabs" role="tablist">\n        <button type="button" class="active">กำลังดำเนินการ (${runningJobs.length})</button>\n        <button type="button" onclick="showMnav('map')">เสร็จสิ้น (${completedJobs.length})</button>\n        <button type="button" onclick="showMnav('work')">ยกเลิก (${cancelledJobs.length})</button>\n        <button type="button" onclick="showMnav('work')">ทั้งหมด (${allDriverJobs.length})</button>\n      </div>\n      ${next ? foDriverJobCard(next) : `<div class="fo-empty">ไม่มีงานค้างตามสิทธิ์ของบัญชีนี้</div>`}`;
    }
    renderMDock();
    renderMPick();
    renderMFlight();
    const tl = $("#foTimeline");
    if (tl) {
        const events = [];
        if (rec?.checkInTime) events.push({
            t: rec.checkInTime,
            label: "เช็คอินเริ่มงาน",
            icon: ""
        });
        visibleDriverJobs().forEach(j => {
            if (j.updatedAt && String(j.updatedAt).slice(0, 10) === (new Date).toISOString().slice(0, 10)) {
                events.push({
                    t: j.updatedAt,
                    label: `${j.houseNumber} · ${j.status}`,
                    icon: ""
                });
            }
        });
        if (rec?.checkOutTime) events.push({
            t: rec.checkOutTime,
            label: "เช็คเอาท์เลิกงาน",
            icon: ""
        });
        events.sort((a, b) => String(a.t).localeCompare(String(b.t)));
        const sub = $("#foTimelineSub");
        if (sub) sub.textContent = `${events.length} เหตุการณ์`;
        tl.innerHTML = events.length ? events.slice(-8).map(e => `\n      <div class="fo-tl-row"><span>${e.icon}</span><b>${formatBangkokMobile(e.t).slice(-8, -3)}</b><em>${e.label}</em></div>`).join("") : `<div class="fo-empty">ยังไม่มีกิจกรรมวันนี้</div>`;
    }
}

/* ══════════ Driver outbound leg: WH3 → Terminal → documents back at WH3 ══════════ */
const OUTBOUND_LEG_STEPS = [
    { key: "depart", label: "ออกรถจาก WH3", photo: "ถ่ายรูปรถปิดประตูแล้ว ก่อนออกจาก WH3", button: "ออกรถจาก WH3 แล้ว" },
    { key: "arrive", label: "ถึงทางเข้า Terminal", photo: "ถ่ายรูปที่ทางเข้า Terminal", button: "ถึงทางเข้า Terminal แล้ว" },
    { key: "open", label: "เปิดประตูลงของ", photo: "ถ่ายรูปตอนเปิดประตู ที่จุดลงของ", button: "ถึงจุดลงของ เปิดประตูแล้ว" },
    { key: "unloaded", label: "ลงของเสร็จ", photo: "ถ่ายรูปหลังลงของเสร็จ", button: "ลงของเสร็จแล้ว" },
    { key: "signed", label: "Terminal เซ็นใบ Cargo", photo: "ให้ Terminal เซ็นใบ Cargo แล้วถ่ายรูปใบที่เซ็น", button: "Terminal เซ็นใบ Cargo แล้ว" },
    { key: "docs", label: "ส่งใบ Cargo กลับ WH3", photo: "ใส่ใบ Cargo ที่เซ็นแล้วลงตะกร้าที่ WH3 แล้วถ่ายรูป", button: "ใส่ตะกร้าแล้ว จบงาน" },
];
let outboundLegState = { rejects: [], runs: [], at: 0, busy: false, userId: "", failed: false };

async function loadDriverOutboundLeg(force) {
    const userId = currentUser()?.id || "";
    // Another driver signed in on the same phone: never show the last driver's jobs.
    if (outboundLegState.userId !== userId) outboundLegState = { ...outboundLegState, runs: [], rejects: [], at: 0, userId, failed: false };
    const before = outboundLegState.at;
    if (!force && Date.now() - before < 25e3) return outboundLegState.runs;
    try {
        const res = await api("/api/outbound/driver-leg", null, "GET");
        if (userId === (currentUser()?.id || "")) refreshDriverPickupJobs(res.pickupSignature);
        // A step saved, or another driver signed in, while this was loading: keep the newer state.
        if (outboundLegState.userId === userId && outboundLegState.at === before && !outboundLegState.busy) {
            outboundLegState = { ...outboundLegState, runs: Array.isArray(res.runs) ? res.runs : [], rejects: Array.isArray(res.rejects) ? res.rejects : [], at: Date.now(), failed: false };
        }
    } catch (e) {
        if (outboundLegState.userId === userId) outboundLegState = { ...outboundLegState, failed: true };
    }
    return outboundLegState.runs;
}

// A job can be given to this driver while the app is already open on the home or work screen:
// look again every 30 s, and at once when the driver comes back to the app.
function refreshDriverOutboundLeg() {
    if (document.hidden || outboundLegState.busy || currentUser()?.role !== "Driver") return;
    if (foState.nav === "home" || foState.nav === "work") renderDriverOutboundLeg(true);
}

// Pickup jobs: load the list again only when the server says it changed. Nothing the driver is
// filling in is touched: photos, counts and ticks stay, and a change that arrives in the middle
// of a pickup waits until that pickup is confirmed.
const pickupRefresh = { busy: false, told: "" };
async function refreshDriverPickupJobs(signature) {
    const before = state.dashboard, userId = state.currentUserId;
    if (!signature || !before?.pickupSignature || signature === before.pickupSignature) return;
    if (pickupRefresh.busy || Array.from(document.querySelectorAll("button")).some(button => button.scdBusy)) return;
    if (window.DriverWizard?.busyAtPickup?.()) {
        if (pickupRefresh.told !== signature) toast("รายการงานมีการเปลี่ยนแปลง จะอัปเดตหลังรับของจุดนี้เสร็จ");
        pickupRefresh.told = signature;
        return;
    }
    pickupRefresh.busy = true;
    try {
        const res = await fetch(apiUrl("/api/mobile/bootstrap"), { headers: mobileSessionHeaders(), cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        // Something was saved, another driver signed in, or counting began while this was loading.
        if (state.dashboard !== before || state.currentUserId !== userId || !Array.isArray(data.dashboard?.jobs)) return;
        if (window.DriverWizard?.busyAtPickup?.() || Array.from(document.querySelectorAll("button")).some(button => button.scdBusy)) return;
        const known = new Set(visibleDriverJobs().map(job => job.houseNumber));
        state.dashboard = { ...data.dashboard, jobs: mergeSavedJobs(data.dashboard.jobs) };
        renderDriverJobSelect();
        if (foState.nav === "home") renderMHome();
        const added = visibleDriverJobs().filter(job => !known.has(job.houseNumber));
        toast(added.length ? `มีงานรับของใหม่ ${added.length} House: ${added.slice(0, 3).map(job => job.houseNumber).join(", ")}${added.length > 3 ? " …" : ""}` : "อัปเดตรายการงานรับของแล้ว");
    } catch (e) {
        // No signal: the next check tries again.
    } finally {
        pickupRefresh.busy = false;
    }
}
setInterval(refreshDriverOutboundLeg, 30e3);
document.addEventListener("visibilitychange", refreshDriverOutboundLeg);
document.addEventListener("visibilitychange", refreshAttendanceOnReturn);
window.addEventListener("online", refreshAttendanceOnReturn);

// A Warehouse driver with no job yet sees that the phone is checking, not an empty screen.
function driverOutboundLegEmptyHtml() {
    return `<div class="fo-card-head"><strong>ขาออก ส่ง Terminal</strong></div>
      <p class="fo-leg-wait">${outboundLegState.failed ? "โหลดงานขาออกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดเช็คใหม่" : "ยังไม่มีงานขาออก งานจะขึ้นที่นี่เองหลัง WH3 เลือกคุณเป็นคนขับและอนุมัติคิวแล้ว"}</p>
      <button type="button" class="fo-leg-btn fo-leg-check">เช็คงานใหม่</button>`;
}

// Loads going to the same Terminal on the same truck and waiting for the same step share one
// set of photos and one tap; the driver can untick any that are not part of it.
function outboundLegGroups(runs) {
    const groups = [], byKey = new Map();
    let finished = 0;
    for (const run of runs) {
        const waiting = OUTBOUND_LEG_STEPS.some(step => step.key === run.next);
        if (run.next === "done" && ++finished > 2) continue;
        const key = waiting ? JSON.stringify([run.next, run.terminal, run.plate]) : "";
        if (key && byKey.has(key)) { byKey.get(key).push(run); continue; }
        const group = [run];
        groups.push(group);
        if (key) byKey.set(key, group);
    }
    return groups;
}

function driverOutboundLegHtml(runs) {
    const time = value => value ? escapeHtmlMobile(formatBangkokMobile(value).replace(/^.*?(\d{1,2}:\d{2}):\d{2}$/, "$1")) : "";
    const total = runs.reduce((sum, run) => sum + run.houses.length, 0);
    return `<div class="fo-card-head"><strong>ขาออก ส่ง Terminal</strong><span>${total} House</span></div>` + outboundLegGroups(runs).map(group => {
        const run = group[0], many = group.length > 1;
        const at = key => { const times = [...new Set(group.map(r => r[key]).filter(Boolean).sort().map(time))]; return times.length > 1 ? times[0] + "–" + times.at(-1) : times[0] || ""; };
        const steps = [{ label: "WH3 โหลดเสร็จ", at: at("loadedAt") }, ...OUTBOUND_LEG_STEPS.map(step => ({ label: step.label, at: at(step.key) }))];
        const nextStep = OUTBOUND_LEG_STEPS.find(step => step.key === run.next);
        const pick = many ? `<p class="fo-leg-photo">เลือก House ที่ทำพร้อมกัน</p>${group.map(r => `<label class="fo-leg-pick"><input type="checkbox" class="fo-leg-house" value="${escapeHtmlMobile(r.houses[0])}" checked><span>${escapeHtmlMobile(r.houses.join(", "))}</span></label>`).join("")}` : "";
        const hint = run.next === "docs" ? "มีกี่ใบถ่ายให้ครบ กดถ่ายเพิ่มได้" + (many ? " · ใช้กับทุก House ที่เลือก" : "") : many ? "ถ่ายครั้งเดียว ใช้กับทุก House ที่เลือก" : "ถ่ายได้หลายรูป";
        // The papers to carry are named before the truck leaves; the Terminal needs nothing else.
        const papers = run.next === "depart" ? `<p class="fo-leg-wait">เอกสารที่ต้องถือไป: ใบ Cargo (Airway Bill), ใบ Permit${group.some(r => r.lithium) ? ", ใบ Lithium" : ""}</p>` : "";
        const action = run.next === "wait-load"
            ? `<p class="fo-leg-wait">รอ WH3 กด "โหลดเสร็จ ออกจาก WH3" ก่อน</p>`
            : nextStep ? `${pick}<p class="fo-leg-photo">${nextStep.photo}<small>${hint}</small></p><input type="file" class="fo-leg-file" accept="image/*" capture="environment" multiple data-title="${nextStep.photo}" hidden><button type="button" class="fo-leg-btn" data-house="${escapeHtmlMobile(run.houses[0])}" data-event="${nextStep.key}">${nextStep.button}</button>`
            : `<p class="fo-leg-done">ครบแล้ว ✓</p>`;
        return `<div class="fo-leg-run">
          <div class="fo-leg-title"><b>${many ? group.reduce((sum, r) => sum + r.houses.length, 0) + " House" : escapeHtmlMobile(run.houses.join(", "))}</b><span>${escapeHtmlMobile([run.terminal && "ไป " + run.terminal, run.plate, !many && run.queueNo && "คิว " + run.queueNo].filter(Boolean).join(" · "))}</span></div>
          <ol class="fo-leg-steps">${steps.map(step => `<li class="${step.at ? "done" : ""}"><span>${step.label}</span><b>${step.at || "—"}</b></li>`).join("")}</ol>
          ${papers}${action}</div>`;
    }).join("");
}

// The jobs themselves are on "งานของฉัน"; Home only says how many are open and leads there.
function renderOutboundLegLink(runs) {
    const link = $("#foOutboundLegLink");
    if (!link) return;
    const houses = runs.filter(run => run.next !== "done").reduce((sum, run) => sum + run.houses.length, 0) + (runs.rejects || []).length;
    link.hidden = !houses;
    if (!houses) return;
    link.innerHTML = `<span><b>งานขาออก ส่ง Terminal</b><small>${houses} House</small></span><strong>เปิดงาน →</strong>`;
    link.onclick = () => { showMnav("work"); showTab("pickup"); $("#foOutboundLegCard").scrollIntoView({ block: "start" }); };
}

async function renderDriverOutboundLeg(force, saved = false) {
    const card = $("#foOutboundLegCard");
    const user = currentUser();
    if (!card) return;
    if (!user || user.role !== "Driver") { card.hidden = true; renderOutboundLegLink([]); return; }
    const runs = await loadDriverOutboundLeg(force);
    if (currentUser()?.id !== user.id) return;
    const rejects = outboundLegState.rejects;
    renderOutboundLegLink(Object.assign([...runs], { rejects }));
    const empty = !runs.length && !rejects.length;
    card.hidden = empty && user.driverGroup !== "Warehouse";
    if (card.hidden) return;
    if (!document.getElementById("foLegStyle")) {
        const style = document.createElement("style");
        style.id = "foLegStyle";
        style.textContent = ".fo-leg-run{border-top:1px solid #e5e7eb;padding:10px 0 4px}.fo-leg-title b{display:block;font-size:15px;color:#0f2747}.fo-leg-title span{font-size:13px;color:#4b5563}" +
            ".fo-leg-steps{list-style:none;margin:8px 0;padding:0;display:grid;gap:4px}.fo-leg-steps li{display:flex;justify-content:space-between;font-size:14px;color:#6b7280;line-height:1.6}" +
            ".fo-leg-steps li.done{color:#065f46}.fo-leg-steps li.done span::before{content:'✓ '}.fo-leg-btn{width:100%;min-height:48px;border:0;border-radius:12px;background:#1d4ed8;color:#fff;font-size:16px;font-weight:600}" +
            ".fo-leg-photo small{display:block;font-size:14px;font-weight:400;color:#4b5563}.fo-leg-pick{display:flex;align-items:center;gap:12px;min-height:48px;padding:8px 12px;margin:0 0 8px;border:1px solid #cbd5e1;border-radius:12px;font-size:16px;color:#0f2747}.fo-leg-pick input.fo-leg-house{width:24px!important;height:24px!important;min-height:24px!important;flex:0 0 auto;margin:0}.fo-leg-pick span{overflow-wrap:anywhere;min-width:0}" +
            ".fo-leg-photo{display:block;margin:10px 0 4px;font-size:15px;font-weight:600;color:#0f2747;line-height:1.6}.fo-leg-run .live-photo-box>button{min-height:48px;background:#fff!important;color:#0b4ea2!important;border:2px solid #0b4ea2!important;box-shadow:none!important;font-size:16px;font-weight:600}.fo-leg-btn:disabled{opacity:.6}.fo-leg-wait{margin:4px 0;color:#92400e;font-size:14px}.fo-leg-done{margin:4px 0;color:#065f46;font-weight:600}";
        document.head.appendChild(style);
    }
    // Home redraws often: leave the card alone while nothing changed or photos are waiting to be sent.
    const signature = JSON.stringify([user.id, runs, rejects, empty && outboundLegState.failed]);
    if (card.dataset.signature === signature) return;
    const holding = [...card.querySelectorAll(".fo-leg-file")].some(input => input.files?.length);
    if (holding && !saved && card.dataset.user === user.id) return;
    card.dataset.user = user.id;
    card.dataset.signature = signature;
    if (empty) {
        card.innerHTML = driverOutboundLegEmptyHtml();
        card.querySelector(".fo-leg-check").addEventListener("click", async event => {
            const button = event.currentTarget;
            button.disabled = true;
            button.textContent = "กำลังเช็ค…";
            await renderDriverOutboundLeg(true);
            button.disabled = false;
            button.textContent = "เช็คงานใหม่";
            if (button.isConnected) toast(outboundLegState.failed ? "โหลดไม่สำเร็จ ลองใหม่อีกครั้ง" : "ยังไม่มีงานขาออก");
        });
        return;
    }
    card.innerHTML = driverRejectHtml(rejects) + (runs.length ? driverOutboundLegHtml(runs) : "");
    card.querySelectorAll(".fo-leg-file").forEach(input => window.LivePhoto?.attach(input, { title: input.dataset.title }));
    card.querySelectorAll(".fo-leg-btn").forEach(button => button.addEventListener("click", () => button.dataset.reject ? pressDriverReject(button) : pressDriverOutboundLeg(button)));
}

// Goods the Terminal rejected: the driver takes the printed document there and brings the goods back.
function driverRejectHtml(rejects) {
    if (!rejects.length) return "";
    return `<div class="fo-card-head"><strong>รับของ Reject กลับ WH3</strong><span>${rejects.length} House</span></div>` + rejects.map(item => `<div class="fo-leg-run">
          <div class="fo-leg-title"><b>${escapeHtmlMobile(item.house)}</b><span>${escapeHtmlMobile([item.terminal && "ที่ " + item.terminal, item.reason, item.note].filter(Boolean).join(" · "))}</span></div>
          <p class="fo-leg-wait">ถือเอกสาร Reject ที่ WH3 พิมพ์ให้ ไปยืนยันกับ Terminal แล้วรับของกลับ</p>
          <p class="fo-leg-photo">ถ่ายรูปของที่รับคืน และเอกสารที่ Terminal ยืนยัน<small>ถ่ายได้หลายรูป</small></p>
          <input type="file" class="fo-leg-file" accept="image/*" capture="environment" multiple data-title="ถ่ายรูปของที่รับคืน และเอกสารที่ Terminal ยืนยัน" hidden>
          <button type="button" class="fo-leg-btn" data-reject="${escapeHtmlMobile(item.house)}">รับของ Reject แล้ว กลับ WH3</button></div>`).join("");
}

async function pressDriverReject(button) {
    if (outboundLegState.busy) return;
    const input = button.closest(".fo-leg-run")?.querySelector(".fo-leg-file"), label = button.textContent;
    if (!input?.files?.length) return toast("ถ่ายรูปของที่รับคืน และเอกสารที่ Terminal ยืนยัน อย่างน้อย 1 รูปก่อน");
    if (input.files.length > 10) return toast("แนบได้ไม่เกิน 10 รูป");
    outboundLegState.busy = true;
    button.disabled = true;
    button.textContent = "กำลังบันทึก…";
    let saved = false;
    try {
        const res = await api("/api/outbound/terminal-reject", { houseNumber: button.dataset.reject, action: "collected", files: await filesToCompressedBase64(input) });
        outboundLegState = { ...outboundLegState, rejects: Array.isArray(res.rejects) ? res.rejects : [], at: Date.now() };
        saved = true;
        toast("บันทึกแล้ว นำของกลับไปเก็บที่ WH3");
    } catch (e) {
        toast(e.message || "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
        outboundLegState.busy = false;
        button.disabled = false;
        button.textContent = label;
        renderDriverOutboundLeg(false, saved);
    }
}

async function pressDriverOutboundLeg(button) {
    const step = OUTBOUND_LEG_STEPS.find(item => item.key === button.dataset.event);
    if (!step || outboundLegState.busy) return;
    const block = button.closest(".fo-leg-run"), input = block?.querySelector(".fo-leg-file");
    const boxes = [...(block?.querySelectorAll(".fo-leg-house") || [])];
    const houseNumbers = boxes.length ? boxes.filter(box => box.checked).map(box => box.value) : [button.dataset.house];
    if (!houseNumbers.length) return toast("เลือก House อย่างน้อย 1 รายการ");
    if (!input?.files?.length) return toast(step.photo + " อย่างน้อย 1 รูปก่อน");
    if (input.files.length > 10) return toast("แนบได้ไม่เกิน 10 รูปต่อขั้น");
    outboundLegState.busy = true;
    button.disabled = true;
    button.textContent = "กำลังบันทึก…";
    let saved = false;
    try {
        const gps = await getGps();
        const photos = await filesToCompressedBase64(input);
        const res = await api("/api/outbound/driver-leg", { houseNumbers, event: step.key, photos, gpsLat: gps.gpsLat, gpsLon: gps.gpsLong });
        outboundLegState = { ...outboundLegState, runs: Array.isArray(res.runs) ? res.runs : outboundLegState.runs, at: Date.now() };
        saved = true;
        toast(step.label + " บันทึกแล้ว" + (houseNumbers.length > 1 ? " " + res.houses.length + " House" : ""));
    } catch (e) {
        toast(e.message || "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
        outboundLegState.busy = false;
        // Not saved: the same card stays, with the photos still in it, ready to press again.
        button.disabled = false;
        button.textContent = step.button;
        renderDriverOutboundLeg(false, saved);
    }
}

function foGoCheckin() {
    showMnav("work");
    showTab("attendance");
}

function mapLinkUrl(lat, lon) {
    return window.OsmMap ? window.OsmMap.url(lat, lon) : `https://www.openstreetmap.org/?mlat=${Number(lat)}&mlon=${Number(lon)}#map=17/${Number(lat)}/${Number(lon)}`;
}

// The "ตำแหน่ง" tab shows what each role is allowed to see:
//   WH (staff and leader): where goods are, Location by Location.
//   HR: where staff checked in, one person at a time (the server still decides whose records come back).
//   Admin / Executive: both. Everyone else does not get the tab.
// QC and tagging staff look up where goods sit too (read-only).
const MAP_WH_ROLES = [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector", "Tagging_Staff" ];
const MAP_STAFF_ROLES = [ "Admin", "Executive", "HR_Manager" ];
function mapViewsFor(role) {
    return [ ...(MAP_WH_ROLES.includes(role) ? [ "wh" ] : []), ...(MAP_STAFF_ROLES.includes(role) ? [ "staff" ] : []) ];
}
function applyMapNavVisibility() {
    const btn = document.querySelector('#foBottomNav [data-mnav="map"]');
    if (!btn) return;
    const views = mapViewsFor(currentUser()?.role);
    btn.hidden = !views.length;
    btn.setAttribute("aria-label", views.length === 1 && views[0] === "wh" ? "ตำแหน่งของในคลัง" : views.length === 1 ? "ตำแหน่งพนักงาน" : "ตำแหน่ง");
}
function foSetMapView(view) {
    foState.mapView = view;
    renderMMap();
}

async function renderMMap(force) {
    const views = mapViewsFor(currentUser()?.role);
    if (!views.length) return showMnav("home");
    const view = views.includes(foState.mapView) ? foState.mapView : views[0];
    foState.mapView = view;
    const sw = $("#foMapSwitch");
    if (sw) {
        sw.hidden = views.length < 2;
        sw.querySelectorAll("[data-map-view]").forEach(b => {
            const on = b.dataset.mapView === view;
            b.classList.toggle("active", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
        });
    }
    if ($("#foWhLoc")) $("#foWhLoc").hidden = view !== "wh";
    if ($("#foStaffLoc")) $("#foStaffLoc").hidden = view !== "staff";
    if ($("#foMapKicker")) $("#foMapKicker").textContent = view === "wh" ? "คลัง WH3" : "เช็คอิน / เช็คเอาต์วันนี้";
    if ($("#foMapTitle")) $("#foMapTitle").textContent = view === "wh" ? "ตำแหน่งของในคลัง" : "ตำแหน่งพนักงาน";
    if (view === "wh") return foLoadWhLoc(force);
    return renderStaffMap(force);
}

async function foLoadWhLoc(force) {
    if (force || !foState.whZones || Date.now() - (foState.whAt || 0) > 6e4) {
        try {
            const data = await api("/api/warehouse/free-slots", null, "GET");
            foState.whZones = data.zones || [];
            foState.whAt = Date.now();
        } catch (error) {
            const box = $("#foWhZones");
            if (box) box.innerHTML = `<div class="fo-card fo-empty"><strong>โหลด Location ไม่สำเร็จ</strong><br><small>${escapeHtmlMobile(error.message || "")} · กดรีเฟรชอีกครั้ง</small></div>`;
            return;
        }
    }
    foRenderWhLoc();
}

function foRenderWhLoc() {
    const box = $("#foWhZones"), found = $("#foWhFound");
    if (!box) return;
    const zones = foState.whZones || [];
    const q = String($("#foWhSearch")?.value || "").trim().toUpperCase();
    const hit = cell => q && (String(cell.code || "").toUpperCase().includes(q) || (cell.houses || []).some(h => String(h).toUpperCase().includes(q)));
    if (found) {
        const hits = q ? zones.flatMap(z => (z.cells || []).filter(hit).map(c => ({ z, c }))) : [];
        found.textContent = !q ? "" : hits.length ? hits.slice(0, 6).map(({ z, c }) => `${c.code} (${z.name})${c.houses?.length ? " · " + c.houses.join(", ") : " · ว่าง"}`).join("\n") + (hits.length > 6 ? `\nและอีก ${hits.length - 6} ช่อง` : "") : "ไม่พบ House หรือ Location นี้";
    }
    if (!zones.length) { box.innerHTML = `<div class="fo-card fo-empty"><strong>ยังไม่มีโซนในคลัง</strong><br><small>หัวหน้าคลังตั้งโซนได้ที่หน้าเว็บ แผนที่คลัง WH3</small></div>`; return; }
    const label = { free: "ว่าง", partial: "มีของบางส่วน", full: "เต็ม", blocked: "ปิดใช้", mine: "มีของ" };
    box.innerHTML = zones.map(z => {
        const cells = z.cells || [];
        const used = cells.filter(c => (c.houses || []).length || c.state === "full").length;
        return `<div class="fo-card fo-wh-zone"><div class="fo-card-head"><strong><i class="wh-swatch" style="background:${escapeHtmlMobile(z.color || "#e2e8f0")}"></i>${escapeHtmlMobile(z.name)}</strong><span>ใช้ ${used}/${cells.length} ช่อง</span></div>` +
            `<div class="fo-wh-grid" style="grid-template-columns:repeat(${Math.max(1, Math.min(Number(z.cols) || 5, 5))},minmax(0,1fr))">` +
            cells.map(c => `<button type="button" class="wh-cell ${escapeHtmlMobile(c.state)}${hit(c) ? " hit" : ""}" aria-label="${escapeHtmlMobile(c.code)} ${label[c.state] || ""}${(c.houses || []).length ? " House " + escapeHtmlMobile(c.houses.join(", ")) : ""}" onclick="foOpenWhCell('${encodeURIComponent(z.id)}','${encodeURIComponent(c.id)}')"><b>${escapeHtmlMobile(c.code)}</b><small>${(c.houses || []).length ? escapeHtmlMobile(c.houses[0]) + (c.houses.length > 1 ? ` +${c.houses.length - 1}` : "") : label[c.state] || ""}</small></button>`).join("") +
            `</div></div>`;
    }).join("");
}

function foOpenWhCell(zoneId, cellId) {
    const z = (foState.whZones || []).find(item => item.id === decodeURIComponent(zoneId));
    const c = z?.cells?.find(item => item.id === decodeURIComponent(cellId));
    const sheet = $("#mapSheet"), body = $("#mapSheetBody");
    if (!c || !sheet || !body) return;
    const houses = c.houses || [];
    body.innerHTML = `<strong>Location ${escapeHtmlMobile(c.code)}</strong><p>${escapeHtmlMobile(z.name)} · ${houses.length ? `มี ${houses.length} House` : "ว่าง"}</p>` +
        (houses.length ? `<ul class="fo-wh-houses">${houses.map(h => `<li>${escapeHtmlMobile(h)}</li>`).join("")}</ul>` : "") +
        `<button type="button" class="fo-primary-btn" onclick="document.getElementById('mapSheet').hidden=true">ปิด</button>`;
    sheet.hidden = false;
}

async function renderStaffMap(force) {
    await foLoadAttToday(force);
    const map = $("#foMap");
    const list = $("#foMapList");
    if (!map) return;
    const all = foState.attToday || [];
    const pick = $("#foStaffPick");
    if (pick) {
        const chosen = pick.value;
        const people = [ ...new Map(all.map(r => [ r.userId, r ])).values() ].sort((a, b) => String(a.userCode || "").localeCompare(String(b.userCode || "")));
        pick.innerHTML = `<option value="">พนักงานทั้งหมด (${people.length} คน)</option>` + people.map(r => `<option value="${escapeHtmlMobile(r.userId)}">${escapeHtmlMobile([ r.userCode, r.userNickname || r.userName ].filter(Boolean).join(" · "))}</option>`).join("");
        pick.value = people.some(r => r.userId === chosen) ? chosen : "";
    }
    const who = pick?.value || "";
    // The server already limits whose records come back (Admin / Executive: everyone; others: themselves and their team).
    const records = all.filter(r => !who || r.userId === who);
    const points = [];
    records.forEach(r => {
        if (r.checkInLat != null && r.checkInLon != null) points.push({
            type: "in",
            lat: +r.checkInLat,
            lon: +r.checkInLon,
            time: r.checkInTime,
            rec: r
        });
        if (r.checkOutLat != null && r.checkOutLon != null) points.push({
            type: "out",
            lat: +r.checkOutLat,
            lon: +r.checkOutLon,
            time: r.checkOutTime,
            rec: r
        });
    });
    const sub = $("#foMapListSub");
    if (sub) sub.textContent = `${points.length} จุด · ${records.length} คน`;
    if (!points.length) {
        const emptyHtml = `<div class="fo-empty" style="padding:40px 16px"><strong>ยังไม่มีพิกัดวันนี้</strong><br><small>เช็คอินเพื่อบันทึกจุดเริ่มต้น</small></div>`;
        if (!window.OsmMap?.show(map, { overlayHtml: emptyHtml, overlayCenter: true })) map.innerHTML = emptyHtml;
        if (list) list.innerHTML = "";
        return;
    }
    const minLat = Math.min(...points.map(p => p.lat)), maxLat = Math.max(...points.map(p => p.lat));
    const minLon = Math.min(...points.map(p => p.lon)), maxLon = Math.max(...points.map(p => p.lon));
    const latSpan = Math.max(5e-4, maxLat - minLat), lonSpan = Math.max(5e-4, maxLon - minLon);
    const project = p => ({
        x: 10 + (p.lon - minLon) / lonSpan * 80,
        y: 85 - (p.lat - minLat) / latSpan * 70
    });
    const pin = (p, i, left, top) => `<button type="button" class="fo-map-pin ${p.type} ${p.rec.taskGroupId ? "" : "untagged"}"\n      style="left:${left};top:${top}" onclick="foOpenMapSheet(${i})">\n      <span>${p.type === "out" ? "OUT" : nameInitials(p.rec.userName)}</span></button>`;
    if (!window.OsmMap?.show(map, { points: points.map((p, i) => ({ lat: p.lat, lon: p.lon, key: `${p.rec.userId}:${p.type}`, html: pin(p, i, "0", "0") })) })) {
        map.innerHTML = `<div class="fo-map-grid"></div>` + points.map((p, i) => {
            const pos = project(p);
            return pin(p, i, `${pos.x.toFixed(1)}%`, `${pos.y.toFixed(1)}%`);
        }).join("");
    }
    foState._mapPoints = points;
    foRenderPointList();
}

// "SCD012 · ต้น" on the first line; the full name (when a nickname is shown) and position below.
function foPersonLabel(rec) {
    const main = [ rec.userCode, rec.userNickname || rec.userName ].filter(Boolean).join(" · ") || "-";
    const sub = [ rec.userNickname && rec.userName ? rec.userName : "", rec.userPosition || "" ].filter(Boolean).join(" · ");
    return { main, sub };
}

function foPointMatches(p, q) {
    if (!q) return true;
    const r = p.rec;
    return [ r.userCode, r.userName, r.userNickname, r.userPosition, r.zone, r.checkInLocationName ]
        .some(v => String(v || "").toLowerCase().includes(q));
}

function foRenderPointList() {
    const list = $("#foMapList");
    if (!list) return;
    const points = foState._mapPoints || [];
    const q = String($("#foMapSearch")?.value || "").trim().toLowerCase();
    const shown = points.map((p, i) => ({ p, i })).filter(({ p }) => foPointMatches(p, q));
    const sub = $("#foMapListSub");
    if (sub && points.length) {
        const people = new Set(shown.map(({ p }) => p.rec.userId)).size;
        sub.textContent = q ? `พบ ${shown.length}/${points.length} จุด · ${people} คน` : `${points.length} จุด · ${new Set(points.map(p => p.rec.userId)).size} คน`;
    }
    if (!shown.length) {
        list.innerHTML = points.length ? `<div class="fo-empty" style="padding:20px 8px">ไม่พบพนักงานที่ตรงกับ "${escapeHtmlMobile(q)}"</div>` : "";
        return;
    }
    list.innerHTML = shown.map(({ p, i }) => {
        const who = foPersonLabel(p.rec);
        return `<button type="button" class="fo-point-row" onclick="foOpenMapSheet(${i})">` +
            `<span class="ct-att-dot ${p.type === "out" ? "out" : "on"}"></span>` +
            `<span class="fo-point-who"><b>${escapeHtmlMobile(who.main)}</b>${who.sub ? `<small>${escapeHtmlMobile(who.sub)}</small>` : ""}</span>` +
            `<em>${p.type === "out" ? "สิ้นสุด" : "เริ่มงาน"} ${formatBangkokMobile(p.time).slice(-8, -3)}</em></button>`;
    }).join("");
}

function foOpenMapSheet(idx) {
    const p = (foState._mapPoints || [])[idx];
    if (!p) return;
    const sheet = $("#mapSheet");
    const body = $("#mapSheetBody");
    if (!sheet || !body) return;
    const who = foPersonLabel(p.rec);
    body.innerHTML = `\n    <strong>${escapeHtmlMobile(who.main)} ${foUntaggedBadge(p.rec)}</strong>${who.sub ? `<p>${escapeHtmlMobile(who.sub)}</p>` : ""}\n    <p>${p.type === "out" ? "จุดสิ้นสุดงาน" : "จุดเริ่มงาน"} · ${formatBangkokMobile(p.time)}</p>\n    <p>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}${p.rec.zone ? ` · โซน ${p.rec.zone}` : ""}${p.rec.jobType ? ` · ${p.rec.jobType}` : ""}</p>\n    <div class="confirm-sheet-actions">\n      <button type="button" onclick="document.getElementById('mapSheet').hidden=true" style="background:#f1f5f9;border:none;color:#475569">ปิด</button>\n      <button type="button" onclick="window.open('${mapLinkUrl(p.lat, p.lon)}','_blank')" style="background:#0b4ea2;border:none;color:#fff">เปิดแผนที่</button>\n    </div>`;
    sheet.hidden = false;
    sheet.onclick = e => {
        if (e.target === sheet) sheet.hidden = true;
    };
}

function renderMDocs() {
    const sel = $("#foDocJobSelect");
    if (!sel) return;
    const jobs = visibleDriverJobs();
    sel.innerHTML = jobs.length ? jobs.map(j => `<option value="${j.houseNumber}">${j.houseNumber} · ${(j.customerName || "").slice(0, 24)}</option>`).join("") : `<option value="">ไม่มีงานของฉัน</option>`;
}

async function foUploadDocs() {
    const house = $("#foDocJobSelect")?.value;
    const fileType = $("#foDocType")?.value || "FieldPhoto";
    const files = Array.from($("#foDocFile")?.files || []);
    const result = $("#foDocResult");
    if (!house) return toast("เลือกงานก่อน");
    if (!files.length) return toast("เลือกรูป/ไฟล์ก่อน");
    const btn = $("#foDocUploadBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "กำลังอัปโหลด...";
    }
    let ok = 0;
    for (const f of files) {
        try {
            const b64 = /^image\//.test(f.type) ? (await fileToCompressedBase64({ files: [ f ] }, 1800, .85)).base64 : await new Promise((res, rej) => {
                const r = new FileReader;
                r.onload = e => res(e.target.result);
                r.onerror = rej;
                r.readAsDataURL(f);
            });
            await api("/api/jobs/upload-doc", {
                houseNumber: house,
                fileBase64: b64,
                fileType: fileType,
                mimeType: /^image\//.test(f.type) ? "image/jpeg" : f.type,
                userId: currentUser()?.id
            });
            ok += 1;
        } catch (e) {}
    }
    if (btn) {
        btn.disabled = false;
        btn.textContent = "ส่งรูปหรือเอกสาร";
    }
    if (result) result.innerHTML = `<span class="${ok === files.length ? "ok" : "warn"}">✓ อัปโหลดสำเร็จ ${ok}/${files.length} ไฟล์ → ${house}</span>`;
    const fileEl = $("#foDocFile");
    if (fileEl) fileEl.value = "";
}


/* ══════════ ลา / โอที (มือถือ) ══════════ */
var mhrState = { tab: "leave", data: null, at: 0 };
var MHR_LEAVE_TYPES = [ [ "sick", "ลาป่วย" ], [ "personal", "ลากิจ" ], [ "vacation", "ลาพักร้อน" ], [ "other", "ลาอื่น ๆ" ] ];
var MHR_STATUS = {
    pendingLead: [ "รอหัวหน้า", "amber" ], pendingExecutive: [ "รอผู้บริหาร", "amber" ],
    approved: [ "อนุมัติแล้ว", "green" ], rejected: [ "ไม่อนุมัติ", "red" ],
    cancelled: [ "ยกเลิก", "gray" ], closed: [ "ปิดยอดแล้ว", "gray" ], done: [ "ทำแล้ว", "green" ]
};

function mhrToday() { return new Date().toISOString().slice(0, 10); }

function switchMHr(tab, opts) {
    mhrState.tab = tab;
    mnavHistory({ mnav: "hr", mhr: tab }, opts);
    document.querySelectorAll("[data-mhr]").forEach(function (b) {
        b.classList.toggle("on", b.dataset.mhr === tab);
    });
    renderMHrBody();
}

async function renderMHr(force) {
    var user = currentUser();
    if (!user) return;
    if (force || !mhrState.data || Date.now() - mhrState.at > 60000) {
        try {
            var res = await fetch(apiUrl("/api/hr/bootstrap?viewerId=" + encodeURIComponent(user.id)));
            mhrState.data = res.ok ? await res.json() : null;
            mhrState.at = Date.now();
        } catch (e) { mhrState.data = null; }
        await mhrLoadApprovals();
        await mhrLoadAbsences();
    }
    renderMHrQuota();
    renderMHrBody();
    if (window.lucide?.createIcons) { try { lucide.createIcons(); } catch (e) {} }
}

function mhrMine(list) {
    var id = currentUser()?.id;
    return (list || []).filter(function (r) { return r.employeeId === id; });
}

function mhrUsedDays(type) {
    return mhrMine(mhrState.data?.leaveRequests).filter(function (r) {
        return r.type === type && [ "approved", "pendingLead", "pendingExecutive" ].includes(r.status);
    }).reduce(function (s, r) { return s + Number(r.days || 0); }, 0);
}

function renderMHrQuota() {
    var box = $("#mhrQuota");
    if (!box) return;
    var q = (mhrState.data?.settings?.leaveQuota) || { sick: 30, personal: 6, vacation: 6 };
    var items = [ [ "sick", "ลาป่วย" ], [ "personal", "ลากิจ" ], [ "vacation", "พักร้อน" ] ];
    box.innerHTML = items.map(function (it) {
        var left = Math.max(0, Number(q[it[0]] || 0) - mhrUsedDays(it[0]));
        return '<div><b>' + left + '</b><span>' + it[1] + 'คงเหลือ</span></div>';
    }).join("");
}

function renderMHrBody() {
    var box = $("#mhrBody");
    if (!box) return;
    document.querySelectorAll("[data-mhr]").forEach(function (b) { b.classList.toggle("on", b.dataset.mhr === mhrState.tab); });
    mhrApproveBar();
    if (mhrState.tab === "history") return renderMHrHistory(box);
    if (mhrState.tab === "ot") return renderMHrOtForm(box);
    if (mhrState.tab === "fix") return renderMHrFixForm(box);
    if (mhrState.tab === "approve") return renderMHrApprovals(box);
    renderMHrLeaveForm(box);
}

function renderMHrLeaveForm(box) {
    box.innerHTML = '<div class="fo-card">' +
      '<label class="fo-label">ประเภทการลา</label>' +
      '<select id="mhrLeaveType" class="fo-select">' +
        MHR_LEAVE_TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join("") +
      '</select>' +
      '<label class="fo-label">วันที่เริ่ม</label><input id="mhrLeaveStart" type="date" class="fo-select" value="' + mhrToday() + '">' +
      '<label class="fo-label">วันที่สิ้นสุด</label><input id="mhrLeaveEnd" type="date" class="fo-select" value="' + mhrToday() + '">' +
      '<label class="fo-label">ช่วงเวลา</label>' +
      '<div class="mhr-seg" id="mhrLeavePart"><button type="button" class="on" data-part="full">เต็มวัน</button>' +
      '<button type="button" data-part="am">ครึ่งเช้า</button><button type="button" data-part="pm">ครึ่งบ่าย</button><button type="button" data-part="time">ระบุเวลา</button></div>' +
      '<div class="mhr-row" id="mhrLeaveTimes" hidden><div><label class="fo-label">ตั้งแต่</label><input id="mhrLeaveFrom" type="time" class="fo-select" value="13:00"></div>' +
      '<div><label class="fo-label">ถึง</label><input id="mhrLeaveTo" type="time" class="fo-select" value="17:00"></div></div>' +
      '<label class="fo-label">เหตุผล</label><textarea id="mhrLeaveReason" data-required class="fo-select" rows="3" placeholder="เช่น เป็นไข้ พบแพทย์แล้ว"></textarea>' +
      '<div id="mhrCertBox" class="mhr-cert" hidden>' +
        '<b>ต้องแนบใบรับรองแพทย์ แม้ลาเพียง 1 วัน</b>' +
        '<span>แนบตอนนี้หรือแนบภายหลังก็ได้ · ถ้ายังไม่แนบ ใบลาป่วยจะยังไม่สิ้นสุด</span>' +
        '<label class="mhr-cert-pick"><input id="mhrLeaveCert" type="file" accept="image/*,application/pdf" onchange="mhrCertPicked(this)">' +
        '<span id="mhrCertName">เลือกรูปหรือไฟล์ PDF</span></label></div>' +
      '<button type="button" class="fo-primary-btn" onclick="submitMHrLeave()">ส่งใบลา</button>' +
      '<div class="mhr-note">ใบลาจะถูกส่งให้หัวหน้าอนุมัติก่อน แล้วจึงส่งต่อผู้บริหาร</div></div>';
    var typeSel = document.getElementById("mhrLeaveType");
    var certBox = document.getElementById("mhrCertBox");
    if (typeSel && certBox) {
        var syncCert = function () { certBox.hidden = typeSel.value !== "sick"; };
        typeSel.onchange = syncCert;
        syncCert();
    }
    var seg = document.getElementById("mhrLeavePart");
    if (seg) seg.querySelectorAll("button").forEach(function (b) {
        b.onclick = function () {
            seg.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
            b.classList.add("on");
            var times = document.getElementById("mhrLeaveTimes");
            if (times) times.hidden = b.dataset.part !== "time";
        };
    });
}

function renderMHrOtForm(box) {
    box.innerHTML = '<div class="fo-card">' +
      '<label class="fo-label">วันที่ทำโอที</label><input id="mhrOtDate" type="date" class="fo-select" value="' + mhrToday() + '">' +
      '<div class="mhr-row"><div><label class="fo-label">เวลาเริ่ม</label><input id="mhrOtStart" type="time" class="fo-select" value="18:00"></div>' +
      '<div><label class="fo-label">เวลาสิ้นสุด</label><input id="mhrOtEnd" type="time" class="fo-select" value="21:00"></div></div>' +
      '<label class="fo-label">งาน / กลุ่มงาน</label><input id="mhrOtRef" class="fo-select" placeholder="เช่น โหลดสินค้า CX706">' +
      '<label class="fo-label">เหตุผล</label><textarea id="mhrOtReason" data-required class="fo-select" rows="2" placeholder="เช่น ของเข้าคลังเย็น ต้องเคลียร์ให้ทันไฟลท์"></textarea>' +
      '<button type="button" class="fo-primary-btn" onclick="submitMHrOt()">ส่งใบขอโอที</button>' +
      '<div class="mhr-note">ต้องได้รับอนุมัติก่อนทำโอที · ชั่วโมงจริงคิดจากเวลาเช็คอิน–เช็คเอาต์</div></div>';
}

function renderMHrHistory(box) {
    var leaves = mhrMine(mhrState.data?.leaveRequests).map(function (r) {
        return { kind: "ลา", title: (MHR_LEAVE_TYPES.find(function (t) { return t[0] === r.type; }) || [ "", "ลา" ])[1],
                 sub: r.startDate + (r.endDate && r.endDate !== r.startDate ? " – " + r.endDate : "") + (r.part === "time" && r.startTime ? " · " + r.startTime + "–" + r.endTime : "") + " · " + (r.days || 1) + " วัน",
                 status: r.status, at: r.createdAt || r.startDate, id: r.id, cert: mhrCertState(r) };
    });
    var ots = mhrMine(mhrState.data?.otRequests).map(function (r) {
        return { kind: "โอที", title: "โอที " + (r.requestedHours || 0) + " ชม.",
                 sub: r.date + " · " + (r.startTime || "") + "–" + (r.endTime || "") + (r.workRef ? " · " + r.workRef : ""),
                 status: r.status, at: r.createdAt || r.date };
    });
    var fixes = mhrMine(mhrState.data?.attendanceCorrections).map(function (r) {
        return { kind: "เวลา", title: MHR_MISSED[mhrMissed(r)] || "ขอแก้เวลา",
                 sub: mhrDateTh(r.targetDate) + " · " + mhrFixTimes(r),
                 status: r.status, at: r.createdAt || r.targetDate, id: r.id, fix: true, reason: r.rejectionReason };
    });
    var all = leaves.concat(ots, fixes).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    box.innerHTML = all.length
        ? '<div class="fo-card mhr-list">' + all.map(function (r) {
            var st = MHR_STATUS[r.status] || [ r.status, "gray" ];
            var ic = r.kind === "ลา" ? [ "lv", "ล" ] : r.kind === "เวลา" ? [ "tm", "⏱" ] : [ "ot", "O" ];
            return '<div class="mhr-item"><div class="mhr-ic ' + ic[0] + '">' + ic[1] + '</div>' +
              '<div class="mhr-it"><b>' + escapeHtmlMobile(r.title) + '</b><span>' + escapeHtmlMobile(r.sub) + '</span></div>' +
              '<span class="pill ' + st[1] + '">' + st[0] + '</span></div>' + mhrCertRow(r) + mhrFixRow(r);
          }).join("") + '</div>'
        : '<div class="fo-card"><div class="fo-empty">ยังไม่มีประวัติการลา โอที หรือขอแก้เวลา</div></div>';
}

// Sick leave needs a medical certificate; until it is attached the leave stays open.
function mhrCertState(r) {
    if (r.type !== "sick" || r.certificateRequired !== true) return "";
    if ([ "rejected", "cancelled" ].includes(r.status)) return "";
    return r.medicalCertificate && r.medicalCertificate.file ? "attached" : "missing";
}

function mhrCertRow(r) {
    if (r.cert === "attached") {
        return '<div class="mhr-cert-row ok"><span>มีใบรับรองแพทย์แล้ว</span>' +
          '<button type="button" onclick="mhrCertOpen(\'' + escapeHtmlMobile(r.id) + '\')">ดูไฟล์</button>' +
          '<button type="button" onclick="mhrCertAttach(\'' + escapeHtmlMobile(r.id) + '\')">เปลี่ยน</button></div>';
    }
    if (r.cert === "missing") {
        return '<div class="mhr-cert-row wait"><span>ยังไม่สิ้นสุด · รอใบรับรองแพทย์</span>' +
          '<button type="button" class="go" onclick="mhrCertAttach(\'' + escapeHtmlMobile(r.id) + '\')">แนบใบรับรองแพทย์</button></div>';
    }
    return "";
}

function mhrCertPicked(input) {
    var name = document.getElementById("mhrCertName");
    var file = input.files && input.files[0];
    if (name) name.textContent = file ? file.name : "เลือกรูปหรือไฟล์ PDF";
}

async function mhrCertFile(input) {
    var file = input.files && input.files[0];
    if (!file) return "";
    if (file.type !== "application/pdf" && !/^image\//.test(file.type)) throw new Error("แนบได้เฉพาะรูปหรือไฟล์ PDF");
    if (file.type === "application/pdf" && file.size > 8 * 1024 * 1024) throw new Error("ไฟล์ PDF ใหญ่เกิน 8 MB");
    var out = await fileToCompressedBase64({ files: [ file ] }, 1800, .85);
    return out.base64 || "";
}

function mhrCertAttach(id) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,application/pdf";
    input.onchange = async function () {
        try {
            var fileBase64 = await mhrCertFile(input);
            if (!fileBase64) return;
            toast("กำลังแนบใบรับรองแพทย์...");
            var res = await api("/api/hr/leave-certificate", { id: id, fileBase64: fileBase64 });
            if (mhrState.data && res.leaveRequests) mhrState.data.leaveRequests = res.leaveRequests;
            toast("แนบใบรับรองแพทย์แล้ว");
            renderMHrBody();
        } catch (e) { toast(e.message || "แนบไม่สำเร็จ"); }
    };
    input.click();
}

async function mhrCertOpen(id) {
    var win = window.open("", "_blank");
    try {
        var res = await fetch(apiUrl("/api/hr/leave-certificate?id=" + encodeURIComponent(id)));
        if (!res.ok) throw new Error((await res.json().catch(function () { return {}; })).error || "เปิดไฟล์ไม่สำเร็จ");
        var url = URL.createObjectURL(await res.blob());
        if (win) win.location.href = url; else window.location.href = url;
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    } catch (e) {
        if (win) win.close();
        toast(e.message || "เปิดไฟล์ไม่สำเร็จ");
    }
}

/* ══ ลืมลงเวลา: ขออนุมัติแก้เวลาเข้า-ออกงาน หัวหน้าอนุมัติ แล้ว Admin หรือผู้บริหารอนุมัติขั้นสุดท้าย ══ */
var MHR_MISSED = { checkIn: "ลืมลงเวลาเข้างาน", checkOut: "ลืมลงเวลาออกงาน", both: "ลืมลงเวลาเข้าและออก" };
var MHR_FIX_DAYS_BACK = 31;
var mhrFix = { missed: "checkIn", date: "", record: null, loading: false };

function mhrBangkokToday() {
    return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}

function mhrDateTh(ymd) {
    if (!ymd) return "";
    return new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T00:00:00Z"));
}

function mhrMissed(r) {
    if (r.missed && MHR_MISSED[r.missed]) return r.missed;
    if (r.requestedCheckIn && r.requestedCheckOut) return "both";
    return r.requestedCheckOut ? "checkOut" : "checkIn";
}

function mhrFixTimes(r) {
    var parts = [];
    if (r.requestedCheckIn) parts.push("เข้า " + r.requestedCheckIn);
    if (r.requestedCheckOut) parts.push("ออก " + r.requestedCheckOut);
    return parts.join(" · ");
}

function mhrClock(iso) {
    if (!iso) return "";
    return new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

function foForgotLink() {
    return '<button type="button" class="fo-forgot-link" onclick="mhrOpenFix()">ลืมลงเวลา? ขออนุมัติแก้เวลา</button>';
}

function mhrOpenFix(date) {
    if (date) mhrFix.date = date;
    mhrState.tab = "fix";
    showMnav("hr");
}

function mhrFixRow(r) {
    if (!r.fix) return "";
    if ([ "pendingLead", "pendingExecutive" ].includes(r.status)) {
        return '<div class="mhr-cert-row wait"><span>อนุมัติแล้วระบบจะแก้เวลาในวันนั้นให้เอง</span>' +
          '<button type="button" onclick="mhrFixCancel(\'' + escapeHtmlMobile(r.id) + '\')">ยกเลิกคำขอ</button></div>';
    }
    if (r.status === "approved") return '<div class="mhr-cert-row ok"><span>แก้เวลาในระบบแล้ว</span></div>';
    if (r.status === "rejected" && r.reason) return '<div class="mhr-cert-row no"><span>เหตุผล: ' + escapeHtmlMobile(r.reason) + '</span></div>';
    return "";
}

function renderMHrFixForm(box) {
    var today = mhrBangkokToday();
    var earliest = new Date(Date.parse(today + "T00:00:00Z") - MHR_FIX_DAYS_BACK * 864e5).toISOString().slice(0, 10);
    if (!mhrFix.date || mhrFix.date > today || mhrFix.date < earliest) mhrFix.date = today;
    var seg = [ [ "checkIn", "ลืมเข้างาน" ], [ "checkOut", "ลืมออกงาน" ], [ "both", "ลืมทั้งสอง" ] ];
    box.innerHTML = '<div class="fo-card">' +
      '<label class="fo-label">วันที่ลืมลงเวลา</label>' +
      '<input id="mhrFixDate" type="date" class="fo-select" min="' + earliest + '" max="' + today + '" value="' + mhrFix.date + '">' +
      '<div id="mhrFixRecord" class="mhr-fix-record"></div>' +
      '<label class="fo-label">ลืมลงเวลาอะไร</label>' +
      '<div class="mhr-seg" id="mhrFixMissed">' + seg.map(function (s) {
          return '<button type="button" data-missed="' + s[0] + '"' + (s[0] === mhrFix.missed ? ' class="on"' : "") + '>' + s[1] + '</button>';
      }).join("") + '</div>' +
      '<div class="mhr-row">' +
        '<div id="mhrFixInBox"><label class="fo-label">เวลาเข้างานจริง</label><input id="mhrFixIn" type="time" class="fo-select" value="08:00"></div>' +
        '<div id="mhrFixOutBox"><label class="fo-label">เวลาออกงานจริง</label><input id="mhrFixOut" type="time" class="fo-select" value="17:00"></div>' +
      '</div>' +
      '<label class="fo-label">เหตุผล</label>' +
      '<div class="mhr-chips" id="mhrFixChips">' + [ "ลืมกดลงเวลา", "มือถือแบตหมด", "GPS หรือกล้องใช้ไม่ได้", "ออกไปทำงานนอกสถานที่" ].map(function (t) {
          return '<button type="button">' + t + '</button>';
      }).join("") + '</div>' +
      '<textarea id="mhrFixReason" data-required class="fo-select" rows="2" placeholder="เล่าสั้น ๆ เช่น ลืมกดตอนเข้างาน หัวหน้าเห็นว่ามาถึง 07:55"></textarea>' +
      '<button type="button" class="fo-primary-btn" onclick="submitMHrFix()">ส่งขออนุมัติ</button>' +
      '<div class="mhr-note">หัวหน้าอนุมัติก่อน แล้ว HR หรือผู้บริหารอนุมัติขั้นสุดท้าย · อนุมัติแล้วระบบแก้เวลาให้เอง · ขอย้อนหลังได้ไม่เกิน ' + MHR_FIX_DAYS_BACK + ' วัน</div></div>';
    var segBox = document.getElementById("mhrFixMissed");
    segBox.querySelectorAll("button").forEach(function (b) {
        b.onclick = function () { mhrFix.missed = b.dataset.missed; mhrFixSync(); };
    });
    document.getElementById("mhrFixChips").querySelectorAll("button").forEach(function (b) {
        b.onclick = function () {
            var area = document.getElementById("mhrFixReason");
            area.value = area.value.trim() ? area.value.trim() + " · " + b.textContent : b.textContent;
            area.focus();
        };
    });
    document.getElementById("mhrFixDate").onchange = function (e) { mhrFix.date = e.target.value || today; mhrFixLoad(); };
    mhrFixSync();
    mhrFixLoad();
}

function mhrFixSync() {
    var seg = document.getElementById("mhrFixMissed");
    if (!seg) return;
    seg.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b.dataset.missed === mhrFix.missed); });
    document.getElementById("mhrFixInBox").hidden = mhrFix.missed === "checkOut";
    document.getElementById("mhrFixOutBox").hidden = mhrFix.missed === "checkIn";
}

// Show what the system already has for that day, so staff pick the right missing time.
async function mhrFixLoad() {
    var box = document.getElementById("mhrFixRecord");
    var date = mhrFix.date;
    if (!box) return;
    box.className = "mhr-fix-record";
    box.textContent = "กำลังดูเวลาที่ลงไว้...";
    var rec = null;
    try {
        var res = await fetch(apiUrl("/api/hr/attendance-history?from=" + date + "&to=" + date));
        var data = res.ok ? await res.json() : null;
        rec = (data?.records || []).find(function (r) { return r.userId === currentUser()?.id; }) || null;
    } catch (e) {}
    if (date !== mhrFix.date || !document.getElementById("mhrFixRecord")) return;
    mhrFix.record = rec;
    if (!rec || !rec.checkInTime) {
        box.className = "mhr-fix-record none";
        box.textContent = mhrDateTh(date) + " · ยังไม่มีการลงเวลา" + (date === mhrBangkokToday() ? " · เช็คอินตอนนี้ได้เลย แล้วส่งคำขอนี้เพื่อแก้เป็นเวลาที่มาถึงจริง" : "");
        mhrFix.missed = mhrFix.missed === "checkOut" ? "both" : mhrFix.missed;
    } else {
        box.className = "mhr-fix-record has";
        box.textContent = mhrDateTh(date) + " · เข้า " + mhrClock(rec.checkInTime) + " · ออก " + (rec.checkOutTime ? mhrClock(rec.checkOutTime) : "ยังไม่ได้ลง");
        if (!rec.checkOutTime && mhrFix.missed === "checkIn") mhrFix.missed = "checkOut";
    }
    mhrFixSync();
}

async function submitMHrFix() {
    var user = currentUser();
    if (!user) return;
    var date = document.getElementById("mhrFixDate")?.value || mhrBangkokToday();
    var missed = mhrFix.missed;
    var checkIn = missed === "checkOut" ? "" : (document.getElementById("mhrFixIn")?.value || "");
    var checkOut = missed === "checkIn" ? "" : (document.getElementById("mhrFixOut")?.value || "");
    var reason = document.getElementById("mhrFixReason")?.value.trim() || "";
    if (missed !== "checkOut" && !checkIn) return toast("ใส่เวลาเข้างาน");
    if (missed !== "checkIn" && !checkOut) return toast("ใส่เวลาออกงาน");
    if (checkIn && checkOut && checkOut <= checkIn) return toast("เวลาออกต้องหลังเวลาเข้า");
    if (missed === "checkOut" && !(mhrFix.record && mhrFix.record.checkInTime)) return toast("วันนั้นยังไม่มีเวลาเข้างาน เลือก \"ลืมทั้งสอง\"");
    if (!reason) return toast("ใส่เหตุผลสั้น ๆ");
    try {
        var data = await api("/api/hr/attendance-correction", {
            employeeId: user.id, requesterId: user.id, targetDate: date, missed: missed,
            requestedCheckIn: checkIn, requestedCheckOut: checkOut, reason: reason
        });
        if (mhrState.data && Array.isArray(data?.attendanceCorrections)) mhrState.data.attendanceCorrections = data.attendanceCorrections;
        else await renderMHr(true);
        toast("ส่งขออนุมัติแก้เวลาแล้ว รอหัวหน้าอนุมัติ");
        mhrFix.date = "";
        switchMHr("history");
    } catch (e) { toast(e.message || "ส่งคำขอไม่สำเร็จ"); }
}

async function mhrFixCancel(id) {
    if (!confirm("ยกเลิกคำขอแก้เวลานี้?")) return;
    try {
        await api("/api/hr/request-action", { kind: "attendance", id: id, action: "cancel" });
        await renderMHr(true);
        toast("ยกเลิกคำขอแล้ว");
    } catch (e) { toast(e.message || "ยกเลิกไม่สำเร็จ"); }
}

/* ══ อนุมัติคำขอบนมือถือ: หัวหน้า (หรือผู้อนุมัติขั้นแรกที่ HR ตั้ง) อนุมัติขั้นแรก · Admin หรือผู้บริหารอนุมัติขั้นสุดท้าย ══ */
var mhrApprove = { isApprover: false, items: [] };
var MHR_HALF = { am: "ครึ่งเช้า", pm: "ครึ่งบ่าย" };

async function mhrLoadApprovals() {
    try {
        var res = await fetch(apiUrl("/api/hr/approvals"));
        var data = res.ok ? await res.json() : null;
        mhrApprove = { isApprover: !!data?.isApprover, items: Array.isArray(data?.items) ? data.items : [] };
    } catch (e) { mhrApprove = { isApprover: false, items: [] }; }
    mhrApproveBar();
}

function mhrApproveBar() {
    var bar = document.getElementById("mhrApproveBar");
    if (!bar) return;
    bar.hidden = !mhrApprove.isApprover;
    var n = mhrApprove.items.length;
    bar.classList.toggle("has", n > 0);
    bar.classList.toggle("on", mhrState.tab === "approve");
    var label = n ? "รออนุมัติ " + n + " รายการ" : "ไม่มีคำขอรออนุมัติ";
    var html = '<b>อนุมัติคำขอ</b><span>' + label + '</span>' + (n ? '<i>' + n + '</i>' : "");
    // Rewrite only when it changed, so a tap is never lost to a re-render.
    if (bar.innerHTML !== html) bar.innerHTML = html;
    bar.setAttribute("aria-label", "อนุมัติคำขอ · " + label);
    var quota = document.getElementById("mhrQuota");
    if (quota) quota.hidden = mhrState.tab === "approve";
    if (!mhrApprove.isApprover && mhrState.tab === "approve") mhrState.tab = "leave";
}

function mhrApproveTitle(r) {
    if (r.kind === "absence") return "ขาดงานไม่แจ้ง";
    if (r.kind === "leave") return ((MHR_LEAVE_TYPES.find(function (t) { return t[0] === r.type; }) || [ "", "ลา" ])[1]);
    if (r.kind === "ot") return "โอที " + (r.requestedHours || 0) + " ชม.";
    return MHR_MISSED[mhrMissed(r)] || "ขอแก้เวลา";
}

function mhrApproveDetail(r) {
    if (r.kind === "absence") return mhrDateTh(r.date) + " · ไม่เช็คอินและไม่มีใบลา";
    if (r.kind === "leave") {
        var range = mhrDateTh(r.startDate) + (r.endDate && r.endDate !== r.startDate ? " – " + mhrDateTh(r.endDate) : "");
        return range + " · " + (r.part === "time" && r.startTime ? r.startTime + "–" + r.endTime + " (" + r.days + " วัน)" : MHR_HALF[r.part] || (r.days || 1) + " วัน");
    }
    if (r.kind === "ot") return mhrDateTh(r.date) + " · " + (r.startTime || "") + "–" + (r.endTime || "") + (r.workRef ? " · " + r.workRef : "");
    return mhrDateTh(r.targetDate) + " · " + mhrFixTimes(r);
}

function renderMHrApprovals(box) {
    var e = escapeHtmlMobile;
    if (!mhrApprove.items.length) {
        box.innerHTML = '<div class="fo-card"><div class="fo-empty">ไม่มีคำขอรออนุมัติ</div></div>';
        return;
    }
    var u = currentUser() || {};
    var isNew = window.scdNewItems ? window.scdNewItems("hr:" + (u.id || ""), mhrApprove.items.map(function (r) { return r.kind + ":" + r.id; })) : function () { return false; };
    box.innerHTML = mhrApprove.items.map(function (r) {
        var step = r.step === "lead" ? [ "ขั้นแรก", "amber" ] : [ "ขั้นสุดท้าย", "blue" ];
        var kindIc = r.kind === "leave" ? [ "lv", "ล" ] : r.kind === "ot" ? [ "ot", "O" ] : r.kind === "absence" ? [ "tm", "!" ] : [ "tm", "⏱" ];
        var cert = r.certificate === "attached" ? '<button type="button" class="mhr-ap-link" onclick="mhrCertOpen(\'' + e(r.id) + '\')">ดูใบรับรองแพทย์</button>'
            : r.certificate === "missing" ? '<div class="mhr-ap-warn">ยังไม่แนบใบรับรองแพทย์</div>' : "";
        return '<div class="fo-card mhr-ap">' +
          '<div class="mhr-item"><div class="mhr-ic ' + kindIc[0] + '">' + kindIc[1] + '</div>' +
          '<div class="mhr-it"><b>' + e(r.name) + (isNew(r.kind + ":" + r.id) ? window.scdNewBadge : "") + '</b><span>' + e([ r.code, r.position ].filter(Boolean).join(" · ")) + '</span></div>' +
          '<span class="pill ' + step[1] + '">' + step[0] + '</span></div>' +
          '<div class="mhr-ap-what"><b>' + e(mhrApproveTitle(r)) + '</b><span>' + e(mhrApproveDetail(r)) + '</span></div>' +
          (r.reason ? '<div class="mhr-ap-reason">' + (r.kind === "absence" ? "" : "เหตุผล: ") + e(r.reason) + '</div>' : "") +
          (r.leadApprovedBy ? '<div class="mhr-ap-by">หัวหน้าอนุมัติแล้ว: ' + e(r.leadApprovedBy) + '</div>' : "") +
          cert +
          (r.kind === "absence" ? '<div class="mhr-ap-actions">' +
            '<button type="button" class="yes" onclick="mhrAbsenceDecide(\'' + e(r.id) + '\',\'excused\')">ยกเว้น</button>' +
            '<button type="button" class="no" onclick="mhrAbsenceDecide(\'' + e(r.id) + '\',\'violation\')">ยืนยันขาดงาน</button>' +
          '</div></div>' : '<div class="mhr-ap-actions">' +
            '<button type="button" class="no" onclick="mhrDecide(\'' + e(r.kind) + '\',\'' + e(r.id) + '\',\'reject\')">ไม่อนุมัติ</button>' +
            '<button type="button" class="yes" onclick="mhrDecide(\'' + e(r.kind) + '\',\'' + e(r.id) + '\',\'approve\')">อนุมัติ</button>' +
          '</div></div>');
    }).join("");
}

// Supervisor: confirm the no-show as a violation, or excuse it with a reason. Both stay in history.
async function mhrAbsenceDecide(id, action) {
    var item = mhrApprove.items.find(function (r) { return r.id === id; });
    var who = item ? item.name + " วันที่ " + mhrDateTh(item.date) : "รายการนี้";
    var note = prompt(action === "excused" ? "เหตุผลที่ยกเว้น " + who : "บันทึกเพิ่มเติม (ไม่บังคับ) · ยืนยันขาดงาน " + who, "");
    if (note === null) return;
    if (action === "excused" && !note.trim()) return toast("ใส่เหตุผลที่ยกเว้น");
    try {
        await api("/api/hr/absence-action", { id: id, action: action, note: note.trim() });
        toast(action === "excused" ? "ยกเว้นแล้ว แจ้งพนักงานแล้ว" : "บันทึกขาดงานแล้ว แจ้งพนักงานแล้ว");
        await mhrLoadApprovals();
        renderMHrBody();
    } catch (e) { toast(e.message || "บันทึกไม่สำเร็จ"); }
}

// Employee: their own no-shows waiting for an explanation, shown above the leave tabs.
var mhrAbsences = [];
async function mhrLoadAbsences() {
    try {
        var res = await fetch(apiUrl("/api/hr/absences"));
        var data = res.ok ? await res.json() : null;
        var me = currentUser()?.id;
        mhrAbsences = (data?.absences || []).filter(function (r) { return r.employeeId === me; });
    } catch (e) { mhrAbsences = []; }
    renderMHrAbsences();
}

function renderMHrAbsences() {
    var box = document.getElementById("mhrAbsence");
    if (!box) return;
    var e = escapeHtmlMobile;
    var open = mhrAbsences.filter(function (r) { return r.status === "pendingReview"; });
    box.hidden = !open.length;
    box.innerHTML = open.map(function (r) {
        return '<div class="fo-card mhr-absence"><b>ขาดงานโดยไม่ได้แจ้งลา · ' + e(mhrDateTh(r.date)) + '</b>' +
          '<span>ระบบไม่พบการเช็คอินและไม่มีใบลา หัวหน้าจะเป็นผู้ยืนยัน</span>' +
          (r.explanation ? '<span>คุณชี้แจงแล้ว: ' + e(r.explanation) + '</span>' : "") +
          '<button type="button" class="fo-primary-btn" onclick="mhrAbsenceExplain(\'' + e(r.id) + '\')">' + (r.explanation ? "แก้คำชี้แจง" : "ชี้แจง") + '</button></div>';
    }).join("");
}

async function mhrAbsenceExplain(id) {
    var note = prompt("ชี้แจงเหตุผลที่ไม่ได้มาทำงาน/ไม่ได้เช็คอิน", "");
    if (note === null) return;
    if (!note.trim()) return toast("เขียนคำชี้แจง");
    try {
        await api("/api/hr/absence-action", { id: id, action: "explain", note: note.trim() });
        toast("ส่งคำชี้แจงให้หัวหน้าแล้ว");
        await mhrLoadAbsences();
    } catch (e) { toast(e.message || "ส่งไม่สำเร็จ"); }
}

async function mhrDecide(kind, id, action) {
    var item = mhrApprove.items.find(function (r) { return r.id === id; });
    var who = item ? item.name + " · " + mhrApproveTitle(item) : "คำขอนี้";
    var payload = { kind: kind, id: id, action: action };
    if (action === "reject") {
        var why = prompt("เหตุผลที่ไม่อนุมัติ " + who, "");
        if (why === null) return;
        if (!why.trim()) return toast("ใส่เหตุผลที่ไม่อนุมัติ");
        payload.reason = why.trim();
    } else if (!confirm("อนุมัติ " + who + " ?")) return;
    try {
        await api("/api/hr/request-action", payload);
        toast(action === "approve" ? "อนุมัติแล้ว" : "ไม่อนุมัติแล้ว แจ้งพนักงานแล้ว");
        await renderMHr(true);
    } catch (err) {
        toast(err.message || "ทำรายการไม่สำเร็จ");
        await renderMHr(true);
    }
}

async function submitMHrLeave() {
    var user = currentUser();
    if (!user) return;
    var type = document.getElementById("mhrLeaveType")?.value || "personal";
    var start = document.getElementById("mhrLeaveStart")?.value || mhrToday();
    var end = document.getElementById("mhrLeaveEnd")?.value || start;
    var part = document.querySelector("#mhrLeavePart button.on")?.dataset.part || "full";
    var reason = document.getElementById("mhrLeaveReason")?.value.trim() || "-";
    if (end < start) return toast("วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม");
    var days = Math.max(1, Math.round((new Date(end) - new Date(start)) / 864e5) + 1);
    if (part !== "full" && start !== end) return toast(part === "time" ? "ลาแบบระบุเวลาเลือกได้วันเดียว" : "ลาครึ่งวันเลือกได้วันเดียว");
    if (part !== "full" && days === 1) days = 0.5;
    var from = part === "time" ? document.getElementById("mhrLeaveFrom")?.value || "" : undefined;
    var to = part === "time" ? document.getElementById("mhrLeaveTo")?.value || "" : undefined;
    if (part === "time" && (!from || !to || to <= from)) return toast("เวลาสิ้นสุดต้องหลังเวลาเริ่ม");
    try {
        var certificateBase64 = "";
        if (type === "sick") {
            var certInput = document.getElementById("mhrLeaveCert");
            if (certInput) certificateBase64 = await mhrCertFile(certInput);
        }
        mhrState.data = await api("/api/hr/leave", {
            employeeId: user.id, requesterId: user.id, type: type, part: part,
            startDate: start, endDate: end, days: days, startTime: from, endTime: to, reason: reason,
            certificateBase64: certificateBase64 || undefined
        });
        mhrState.at = Date.now();
        toast(type === "sick" && !certificateBase64 ? "ส่งใบลาแล้ว · อย่าลืมแนบใบรับรองแพทย์" : "ส่งใบลาแล้ว รอหัวหน้าอนุมัติ");
        switchMHr("history");
        renderMHrQuota();
    } catch (e) { toast(e.message || "ส่งใบลาไม่สำเร็จ"); }
}

async function submitMHrOt() {
    var user = currentUser();
    if (!user) return;
    var date = document.getElementById("mhrOtDate")?.value || mhrToday();
    var s = document.getElementById("mhrOtStart")?.value || "18:00";
    var e2 = document.getElementById("mhrOtEnd")?.value || "21:00";
    var hours = Math.max(0, (Number(e2.slice(0, 2)) * 60 + Number(e2.slice(3, 5)) - Number(s.slice(0, 2)) * 60 - Number(s.slice(3, 5))) / 60);
    if (!hours) return toast("เวลาสิ้นสุดต้องหลังเวลาเริ่ม");
    try {
        mhrState.data = await api("/api/hr/ot", {
            employeeId: user.id, requesterId: user.id, date: date,
            startTime: s, endTime: e2, requestedHours: Math.round(hours * 10) / 10,
            workRef: document.getElementById("mhrOtRef")?.value.trim() || "งานปฏิบัติการ",
            reason: document.getElementById("mhrOtReason")?.value.trim() || "-"
        });
        mhrState.at = Date.now();
        toast("ส่งใบขอโอทีแล้ว รอหัวหน้าอนุมัติ");
        switchMHr("history");
    } catch (e) { toast(e.message || "ส่งใบขอโอทีไม่สำเร็จ"); }
}

/* ══ ข้อมูลของฉัน: แก้ชื่อและข้อมูลติดต่อเองได้ทุกเมื่อ เงินเดือนดูได้อย่างเดียว และปุ่มแจ้งเงินเดือนไม่ถูกต้อง ══ */
const MY_INFO_FIELDS = [
    [ "name", "ชื่อ-นามสกุล", "text", "ชื่อ นามสกุล" ],
    [ "phone", "เบอร์โทร", "tel", "08xxxxxxxx" ],
    [ "nickname", "ชื่อเล่น", "text", "" ],
    [ "email", "อีเมล", "email", "name@example.com" ],
    [ "address", "ที่อยู่", "textarea", "บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์" ],
    [ "emergencyContactName", "ผู้ติดต่อฉุกเฉิน", "text", "ชื่อ และความสัมพันธ์" ],
    [ "emergencyContactPhone", "เบอร์ผู้ติดต่อฉุกเฉิน", "tel", "08xxxxxxxx" ]
];
const MY_INFO_TOPIC = { profile: "ข้อมูลส่วนตัว", salary: "เงินเดือน" };

function myInfoMoney(n) {
    return Number(n || 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " บาท";
}

function myInfoDate(iso) {
    if (!iso) return "";
    return new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

function renderMyInfoCard(box, me) {
    const e = escapeHtmlMobile;
    const photo = me.photoUrl ? `<img class="mi-photo" src="${e(assetUrl(me.photoUrl))}" alt="รูปของฉัน">` : `<div class="mi-photo mi-initials">${e(nameInitials(me.name))}</div>`;
    const rows = MY_INFO_FIELDS.map(([ key, label ]) => `<div class="mi-row"><span>${label}</span><b>${me[key] ? e(me[key]) : '<i class="mi-none">ยังไม่มี</i>'}</b></div>`).join("");
    const inputs = MY_INFO_FIELDS.map(([ key, label, type, hint ]) => {
        const input = type === "textarea" ? `<textarea name="${key}" rows="3" placeholder="${e(hint)}">${e(me[key] || "")}</textarea>` : `<input name="${key}" type="${type}" ${type === "tel" ? 'inputmode="tel"' : ""} placeholder="${e(hint)}" value="${e(me[key] || "")}">`;
        return `<label class="mi-row mi-empty"><span>${label}</span>${input}</label>`;
    }).join("");
    const work = [ [ "ตำแหน่ง", me.position ], [ "แผนก", me.department ], [ "สาขา", me.branch ], [ "หัวหน้างาน", me.supervisorName ], [ "วันเริ่มงาน", me.startDate ? myInfoDate(me.startDate) : "" ], [ "ประเภทการจ้าง", me.employmentType ] ]
        .map(([ label, value ]) => `<div class="mi-row"><span>${label}</span><b>${value ? e(value) : '<i class="mi-none">ยังไม่มี</i>'}</b></div>`).join("");
    const s = me.salary;
    const salary = s ? `<div class="mi-salary" data-hidden="1">
          <div class="mi-row"><span>ฐานเงินเดือน</span><b class="mi-secret">${myInfoMoney(s.baseSalary)}</b></div>
          ${s.fixedAllowance ? `<div class="mi-row"><span>ค่าเพิ่มประจำ</span><b class="mi-secret">${myInfoMoney(s.fixedAllowance)}</b></div>` : ""}
          ${s.fixedDeduction ? `<div class="mi-row"><span>รายการหักประจำ</span><b class="mi-secret">${myInfoMoney(s.fixedDeduction)}</b></div>` : ""}
          ${s.bankName || s.bankAccountLast4 ? `<div class="mi-row"><span>บัญชีรับเงิน</span><b>${e(s.bankName || "")} ${s.bankAccountLast4 ? "xxx-" + e(s.bankAccountLast4) : ""}</b></div>` : ""}
          <button type="button" class="mi-link" data-mi-toggle>แตะเพื่อดูตัวเลข</button>
        </div>` : `<div class="mi-note">ยังไม่มีข้อมูลเงินเดือนในระบบ กรุณาประสานงานกับ HR</div>`;
    const reports = (me.reports || []).length ? `<div class="mi-reports">${me.reports.map(r => `<div class="mi-report ${r.status}"><b>${MY_INFO_TOPIC[r.topic] || ""}</b> ${e(r.message)}<small>${r.status === "open" ? "รอ HR ตรวจ" : "HR แก้ไขแล้ว" + (r.resolutionNote ? " · " + e(r.resolutionNote) : "")} · ${myInfoDate(r.createdAt)}</small></div>`).join("")}</div>` : "";
    box.innerHTML = `
      <div class="mi-head">${photo}<div><strong>${e(me.name)}</strong><span>${e(me.code)}${me.position ? " · " + e(me.position) : ""}</span>${me.canAddPhoto ? `<button type="button" class="mi-link" data-mi-photo>📷 เพิ่มรูปของฉัน</button>` : ""}</div></div>
      <div class="mi-section" id="miInfoView">
        <h3>ข้อมูลส่วนตัว <button type="button" class="mi-link" data-mi-edit>แก้ไข</button></h3>${rows}
      </div>
      <form class="mi-section" id="miFillForm" hidden>
        <h3>แก้ไขข้อมูลส่วนตัว</h3>${inputs}
        <p class="mi-hint">แก้เองได้ทุกเมื่อ ระบบเก็บประวัติการแก้ไขไว้ให้ HR ตรวจ</p>
        <div class="mi-edit-actions"><button type="button" data-mi-cancel>ยกเลิก</button><button class="fo-primary-btn" type="submit">บันทึก</button></div>
      </form>
      <div class="mi-section"><h3>ข้อมูลงาน</h3>${work}</div>
      <div class="mi-section"><h3>เงินเดือน <small>🔒 ดูได้อย่างเดียว เห็นเฉพาะของตัวเอง</small></h3>${salary}</div>
      <div class="mi-section"><h3>เงินเดือนไม่ถูกต้อง?</h3>
        <div class="mi-actions"><button type="button" data-mi-report="salary">แจ้งเงินเดือนไม่ถูกต้อง</button></div>
        <form id="miReportForm" hidden><label class="fo-label" id="miReportLabel"></label><textarea name="message" data-required minlength="5" rows="3" maxlength="500" placeholder="เช่น ฐานเงินเดือนที่ถูกคือ 16,000 บาท"></textarea><button class="fo-primary-btn" type="submit">ส่งให้ HR</button></form>
        ${reports}
      </div>`;
}

async function renderMyInfo() {
    const box = $("#foMyInfo");
    if (!box || !currentUser()) return;
    box.innerHTML = `<div class="fo-loading">กำลังโหลด...</div>`;
    let me;
    try { me = await api("/api/hr/my-profile", null, "GET"); }
    catch (error) { box.innerHTML = `<div class="fo-empty">${escapeHtmlMobile(error.message || "โหลดไม่สำเร็จ")}</div>`; return; }
    renderMyInfoCard(box, me);
    box.onclick = async event => {
        const toggle = event.target.closest("[data-mi-toggle]");
        if (toggle) {
            const wrap = toggle.closest(".mi-salary");
            wrap.dataset.hidden = wrap.dataset.hidden === "1" ? "0" : "1";
            toggle.textContent = wrap.dataset.hidden === "1" ? "แตะเพื่อดูตัวเลข" : "ซ่อนตัวเลข";
            return;
        }
        if (event.target.closest("[data-mi-edit]") || event.target.closest("[data-mi-cancel]")) {
            const editing = !!event.target.closest("[data-mi-edit]");
            $("#miFillForm").hidden = !editing;
            $("#miInfoView").hidden = editing;
            if (editing) $("#miFillForm").querySelector("input")?.focus();
            return;
        }
        const topicBtn = event.target.closest("[data-mi-report]");
        if (topicBtn) {
            const form = $("#miReportForm");
            form.hidden = false;
            form.dataset.topic = topicBtn.dataset.miReport;
            $("#miReportLabel").textContent = "บอก HR ว่า" + MY_INFO_TOPIC[form.dataset.topic] + "ส่วนไหนไม่ถูกต้อง และที่ถูกคืออะไร";
            form.querySelector("textarea").focus();
            return;
        }
        if (event.target.closest("[data-mi-photo]")) {
            const button = event.target.closest("[data-mi-photo]");
            try {
                if (!window.LivePhoto?.capture) throw new Error("เปิดกล้องไม่ได้ กรุณาปิดแล้วเปิดหน้านี้ใหม่");
                const file = await window.LivePhoto.capture({ title: "รูปโปรไฟล์", facing: "user", extraLines: [ [ me.code, me.name ].filter(Boolean).join(" ") ], hint: "หันหน้าตรง ให้เห็นหน้าชัด แล้วกดปุ่มแดง" });
                const photoBase64 = await new Promise((resolve, reject) => { const r = new FileReader; r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file); });
                button.disabled = true;
                await api("/api/hr/my-profile/fill", { photoBase64, photoMeta: window.LivePhoto.uploadMeta(file), actionAt: new Date().toISOString() });
                toast("บันทึกรูปแล้ว");
                renderMyInfo();
            } catch (error) { if (!error.cancelled) toast(error.message || "บันทึกรูปไม่สำเร็จ"); button.disabled = false; }
        }
    };
    const fillForm = $("#miFillForm");
    fillForm.onsubmit = async event => {
        event.preventDefault();
        const changes = Object.fromEntries([ ...new FormData(fillForm) ].map(([ k, v ]) => [ k, String(v).trim() ]).filter(([ k, v ]) => v !== String(me[k] || "")));
        if (!Object.keys(changes).length) return toast("ยังไม่มีข้อมูลที่เปลี่ยน");
        const button = event.submitter;
        button.disabled = true;
        try {
            await api("/api/hr/my-profile/fill", changes);
            if (changes.name && currentUser()) currentUser().name = changes.name;
            toast("บันทึกแล้ว");
            renderMProfile();
        }
        catch (error) { toast(error.message || "บันทึกไม่สำเร็จ"); button.disabled = false; }
    };
    const reportForm = $("#miReportForm");
    reportForm.onsubmit = async event => {
        event.preventDefault();
        const message = reportForm.querySelector("textarea").value.trim();
        const button = event.submitter;
        button.disabled = true;
        try { await api("/api/hr/my-profile/report", { topic: reportForm.dataset.topic, message }); toast("ส่งเรื่องให้ HR แล้ว"); renderMyInfo(); }
        catch (error) { toast(error.message || "ส่งไม่สำเร็จ"); button.disabled = false; }
    };
}

async function renderMProfile() {
    const user = currentUser();
    renderMyInfo();
    const card = $("#foProfileCard");
    if (card && user) {
        const initials = nameInitials(user.name);
        card.innerHTML = `\n      <div class="fo-avatar">${initials}</div>\n      <div class="fo-profile-info">\n        <strong>${user.name || "-"}</strong>\n        <span>${String(user.role || "-").replace(/^QA_Inspector$/, "QC_Inspector")}${user.vehiclePlate ? ` · ทะเบียน ${user.vehiclePlate}` : ""}</span>\n        <small>ID: ${user.id}</small>\n      </div>`;
    }
    const hist = $("#foAttHistory");
    if (hist && user) {
        try {
            const res = await fetch(`${API_BASE}/api/attendance/all`);
            const data = await res.json();
            const mine = (data.records || []).filter(r => r.userId === user.id).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 7);
            hist.innerHTML = mine.length ? mine.map(r => `\n        <div class="fo-att-row">\n          <b>${r.date}</b>\n          <span>${formatBangkokMobile(r.checkInTime).slice(-8, -3)} → ${r.checkOutTime ? formatBangkokMobile(r.checkOutTime).slice(-8, -3) : attMissedCheckOut(r) ? `<em class="fo-att-missed">ไม่ได้เช็คเอาต์</em>` : "ทำงานอยู่"}</span>\n          ${(attState.missedOut || []).some(m => m.date === r.date) ? `<button type="button" class="fo-att-fix" onclick="attFixMissed('${escapeHtmlMobile(r.date)}')">ขอแก้เวลา</button>` : ""}\n          ${r.checkInLat ? `<a href="${mapLinkUrl(r.checkInLat, r.checkInLon)}" target="_blank" rel="noopener"></a>` : ""}\n        </div>`).join("") : `<div class="fo-empty">ยังไม่มีประวัติ</div>`;
        } catch (e) {
            hist.innerHTML = `<div class="fo-empty">โหลดไม่สำเร็จ</div>`;
        }
    }
    const pinForm = $("#foPinForm");
    if (pinForm && !pinForm.dataset.bound) {
        pinForm.dataset.bound = "true";
        pinForm.addEventListener("submit", async event => {
            event.preventDefault();
            const form = new FormData(pinForm), newPin = String(form.get("newPin") || ""), confirmPin = String(form.get("confirmPin") || ""), status = $("#foPinStatus"), button = event.submitter;
            if (!/^\d{6}$/.test(newPin)) return status.textContent = "PIN ต้องเป็นตัวเลข 6 หลัก";
            if (newPin !== confirmPin) return status.textContent = "PIN ทั้งสองช่องไม่ตรงกัน";
            button.disabled = true;
            try {
                await api("/api/auth/set-pin", { currentPassword: form.get("currentPassword"), newPin });
                pinForm.reset(); status.textContent = "ตั้ง PIN สำเร็จ ใช้ลงทะเบียนอุปกรณ์ประจำตัวได้แล้ว";
            } catch (error) { status.textContent = error.message || "ตั้ง PIN ไม่สำเร็จ"; }
            finally { button.disabled = false; }
        });
    }
}

/* ══ Smart Scan — สแกนปุ่มเดียว ระบบพาไปขั้นตอนถัดไปให้เอง ══ */
function smartScanShowResult(message) {
    const el = $("#smartScanResult");
    if (el) {
        el.hidden = false;
        el.textContent = message;
    }
}

function smartScanGoTab(tab) {
    if (typeof showMnav === "function" && document.body.dataset.mnav !== "work") showMnav("work");
    showTab(tab);
    setTimeout(() => $(`#tab-${tab}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
}

async function smartScanRoute(house, detail) {
    const allowed = allowedMobileTabs(currentUser()?.role);
    state.scannedPieces = detail?.pieces || [];
    state.scannedMode = detail?.mode || "";
    if (detail?.mode === "dual" && detail.master) state.scannedMasterAwb = detail.master;
    let job = findAnyJob(house);
    if (!job) {
        if (!allowed.includes("inbound")) return toast(`ไม่พบงาน ${house} ในระบบ`);
        const ready = await ensureJobForScan(house, detail);
        if (!ready) return;
        smartScanGoTab("inbound");
        try { unlockInboundWorkflow(ready, "camera"); } catch (error) { return toast(error.message); }
        smartScanShowResult(`🆕 ${ready} — งานใหม่จากการสแกน → พาไปขั้นตอนเข้าโกดัง WH3${detail?.pieceCount ? ` · ${detail.pieceCount} ชิ้น` : ""}`);
        return;
    }
    const st = job.status || "";
    const outboundStatuses = [ "Stored", "ReadyForTerminal", "OutboundPicking", "OutboundLocated", "EIApproved",
        "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded",
        "PackingConsolidation", "XRayPassed", "XRayHold", "ReXRayRequired" ];
    const pickupStatuses = [ "Pending", "Assigned", "PickupStarted", "CargoLoaded", "ArrivedAtPickup", "Loading", "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock" ];
    if ((detail?.mode === "dual" || outboundStatuses.includes(st)) && allowed.includes("outbound")) {
        smartScanGoTab("outbound");
        const el = $("#terminalHouse");
        if (el) el.value = job.houseNumber;
        try { unlockOutboundWorkflow(job.houseNumber, "camera"); } catch (error) { return toast(error.message); }
        smartScanShowResult(`${job.houseNumber} → ขั้นตอนส่งออก Terminal (สถานะ: ${st || "-"})${detail?.mode === "dual" ? " · บาร์คู่ ✓" : ""}`);
        return;
    }
    if (pickupStatuses.includes(st) && allowed.includes("pickup")) {
        smartScanGoTab("pickup");
        const sel = $("#driverJobSelect");
        if (sel) {
            const opt = Array.from(sel.options).find(o => `${o.value} ${o.textContent}`.includes(job.houseNumber));
            if (opt) {
                sel.value = opt.value;
                sel.dispatchEvent(new Event("change"));
            }
        }
        smartScanShowResult(`${job.houseNumber} → งานรับสินค้า (สถานะ: ${st || "-"})`);
        return;
    }
    if (allowed.includes("inbound")) {
        smartScanGoTab("inbound");
        try { unlockInboundWorkflow(job.houseNumber, "camera"); } catch (error) { return toast(error.message); }
        smartScanShowResult(`${job.houseNumber} → ขั้นตอนเข้าโกดัง WH3 (สถานะ: ${st || "-"})`);
        return;
    }
    if (allowed.includes("outbound")) {
        smartScanGoTab("outbound");
        const el = $("#terminalHouse");
        if (el) el.value = job.houseNumber;
        try { unlockOutboundWorkflow(job.houseNumber, "camera"); } catch (error) { return toast(error.message); }
        smartScanShowResult(`${job.houseNumber} → ขั้นตอนส่งออก Terminal`);
        return;
    }
    toast(`พบงาน ${job.houseNumber} (สถานะ: ${st || "-"})`);
}

(function bindSmartScan() {
    const btn = document.getElementById("smartScanBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
        if (typeof openLiveScan !== "function") return toast("ตัวสแกนยังไม่พร้อม — ต่ออินเทอร์เน็ตครั้งแรกก่อน");
        openLiveScan((house, detail) => {
            smartScanRoute(house, detail).catch(error => toast(error.message || "สแกนไม่สำเร็จ"));
        });
    });
})();

function foOpenMore() {
    const sheet = document.getElementById("moreSheet");
    if (!sheet) return;
    sheet.hidden = false;
    sheet.classList.add("open");
    sheet.style.opacity = "1";
    if (!foOpenMore._back) {
        foOpenMore._back = true;
        window.addEventListener("popstate", foCloseMore);
    }
    try { if (window.lucide) lucide.createIcons(); } catch (e) {}
}

function foCloseMore() {
    const sheet = document.getElementById("moreSheet");
    if (!sheet || sheet.hidden) return;
    sheet.classList.remove("open");
    setTimeout(() => { sheet.hidden = true; }, 200);
}

(function initFieldOpsNav() {
    const nav = document.getElementById("foBottomNav");
    if (!nav) return;
    nav.addEventListener("click", e => {
        const btn = e.target.closest("button[data-mnav],a[data-mnav]");
        if (btn) {
            showMnav(btn.dataset.mnav);
            // Already checked in: "งานของฉัน" opens the driver's jobs, not the check-in page.
            const shift = foMyRecordToday() || attState.currentRecord;
            if (btn.dataset.mnav === "work" && currentUser()?.role === "Driver" && shift && !shift.checkOutTime) showTab("pickup");
            return;
        }
        if (e.target.closest("#foMoreBtn")) foOpenMore();
    });
    document.getElementById("foMoreClose")?.addEventListener("click", foCloseMore);
    document.getElementById("moreSheet")?.addEventListener("click", e => {
        if (e.target.id === "moreSheet") { foCloseMore(); return; }
        const item = e.target.closest("button[data-mnav],a[data-mnav]");
        if (item) showMnav(item.dataset.mnav);
    });
    document.getElementById("foDocUploadBtn")?.addEventListener("click", foUploadDocs);
    document.getElementById("foLogoutBtn")?.addEventListener("click", () => {
        localStorage.removeItem(MOBILE_AUTH_KEY);
        location.reload();
    });
    setTimeout(() => {
        if (currentUser() && !openRequestedMobileView()) showMnav("home");
    }, 600);
    if (window.lucide?.createIcons) {
        try {
            lucide.createIcons();
        } catch (e) {}
    }
})();


/* ══════════ บันทึกงานบริการหน้างาน (เตรียมวางบิล) ══════════ */
var msvcType = "inspect";
var msvcRates = null;

async function renderMService() {
    var box = document.getElementById("msvcBody");
    if (!box) return;
    box.innerHTML = '<div class="fo-card"><div class="fo-loading">กำลังโหลด...</div></div>';
    try {
        if (!msvcRates) {
            var res = await fetch(API_BASE + "/api/service/rates", {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({})
            });
            var data = await res.json();
            msvcRates = data.rates || {};
        }
        box.innerHTML = msvcHtml();
        if (window.lucide) { try { lucide.createIcons(); } catch (e) {} }
    } catch (e) {
        box.innerHTML = '<div class="fo-card"><div class="fo-empty">โหลดเรทไม่สำเร็จ ลองใหม่อีกครั้ง</div></div>';
    }
}

function msvcHtml() {
    var r = msvcRates || {};
    var today = new Date().toISOString().slice(0, 10);
    var tabs = [ [ "inspect", "เปิดตรวจ" ], [ "wrapping", "พันฟิล์ม" ], [ "stock", "พาเลท" ], [ "load", "โหลด" ] ];
    var fields = "";
    if (msvcType === "inspect") {
        fields = msvcNum("msvcOpen", "OPEN (ชิ้น)") + msvcNum("msvcStrap", "STRAP (ชิ้น)") +
                 msvcNum("msvcWrap", "WRAP (ชิ้น)") + msvcNum("msvcCable", "STEEL CABLE (ชิ้น)") +
                 '<div class="msvc-rate">เรท ' + r.open + " / " + r.strap + " / " + r.wrap + " / " + r.cable + " บาทต่อชิ้น</div>";
    } else if (msvcType === "wrapping") {
        fields = msvcNum("msvcQty", "จำนวน", 1) +
                 '<label class="fo-label">หน่วย</label><select class="fo-select" id="msvcUnit"><option>PLT</option><option>W/CS</option><option>CTN</option></select>' +
                 '<div class="msvc-rate">เรท ' + r.wrappingUnit + " บาท/หน่วย</div>";
    } else if (msvcType === "stock") {
        fields = msvcNum("msvcQty", "จำนวนพาเลท", 1) +
                 '<label class="fo-label">ขนาดพาเลท</label><select class="fo-select" id="msvcPallet"><option value="120*100">120*100</option><option value="120*80">120*80</option></select>' +
                 '<div class="msvc-rate">เรท ' + r.pallet120x100 + " / " + r.pallet120x80 + " บาทต่อใบ</div>";
    } else {
        fields = '<label class="fo-label">สถานี</label><select class="fo-select" id="msvcStation"><option>BFS</option><option>TG</option><option>INTER</option></select>' +
                 msvcNum("msvcWeight", "น้ำหนัก (กก.)") +
                 '<div class="msvc-rate">เรท BFS ' + r.loadBFS + " · TG " + r.loadTG + " · INTER " + r.loadINTER + " บาท/กก.</div>";
    }
    return '<div class="fo-card"><div class="msvc-tabs">' +
        tabs.map(function (t) {
            return '<button type="button" class="msvc-tab' + (msvcType === t[0] ? " active" : "") + '" onclick="msvcSetType(\'' + t[0] + '\')">' + t[1] + '</button>';
        }).join("") + '</div>' +
        '<label class="fo-label">วันที่</label><input class="fo-select" type="date" id="msvcDate" value="' + today + '">' +
        '<label class="fo-label">House (ใบงาน)</label><input class="fo-select" type="text" id="msvcHouse" placeholder="สแกนหรือพิมพ์เลข House">' +
        fields +
        '<button type="button" class="fo-primary-btn" onclick="msvcSave()">บันทึกรายการ</button></div>' +
        '<div class="fo-card"><div class="fo-card-head"><strong>รายการที่บันทึกวันนี้</strong></div><div id="msvcToday"><div class="fo-empty">ยังไม่มีรายการ</div></div></div>';
}

function msvcNum(id, label, def) {
    return '<label class="fo-label">' + label + '</label><input class="fo-select" type="number" min="0" inputmode="decimal" id="' + id + '" value="' + (def === undefined ? 0 : def) + '">';
}

function msvcSetType(t) { msvcType = t; renderMService(); }

async function msvcSave() {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
    var user = currentUser() || {};
    var body = {
        type: msvcType, date: v("msvcDate"), houseNumber: v("msvcHouse"),
        openQty: v("msvcOpen"), strapQty: v("msvcStrap"), wrapQty: v("msvcWrap"), cableQty: v("msvcCable"),
        qty: v("msvcQty"), unit: v("msvcUnit"), palletSize: v("msvcPallet"),
        station: v("msvcStation"), weightKg: v("msvcWeight"),
        actor: user.name || "", role: user.role || ""
    };
    try {
        var res = await fetch(API_BASE + "/api/service/record", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
        toast("บันทึกแล้ว " + Number(data.record.amount).toLocaleString("th-TH") + " บาท");
        msvcLoadToday();
    } catch (e) { toast(e.message || "บันทึกไม่สำเร็จ"); }
}

async function msvcLoadToday() {
    var box = document.getElementById("msvcToday");
    if (!box) return;
    var today = new Date().toISOString().slice(0, 10);
    try {
        var res = await fetch(API_BASE + "/api/service/list", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ from: today, to: today })
        });
        var data = await res.json();
        var rows = data.records || [];
        box.innerHTML = rows.length ? rows.slice(0, 20).map(function (r) {
            return '<div class="fo-att-row"><b>' + escapeHtmlMobile(r.typeLabel) + '</b><span>' +
                escapeHtmlMobile(r.houseNumber || "-") + '</span><em>' +
                Number(r.amount).toLocaleString("th-TH") + ' ฿</em></div>';
        }).join("") + '<div class="msvc-total">รวมวันนี้ ' + Number(data.summary.total).toLocaleString("th-TH") + ' บาท</div>'
            : '<div class="fo-empty">ยังไม่มีรายการ</div>';
    } catch (e) { box.innerHTML = '<div class="fo-empty">โหลดรายการไม่สำเร็จ</div>'; }
}


/* ══════════ ปุ่มเข้าด่วน: เปิดเฉพาะโหมดทดสอบ (?demo=1) ══════════ */
function initQuickStartVisibilityMobile() {
    var wrap = document.getElementById("quickStartWrap");
    if (!wrap) return;
    var params = new URLSearchParams(location.search);
    var demo = params.get("demo") === "1";
    localStorage.removeItem("scdDemoLogin");
    wrap.hidden = !demo;
    if (demo && typeof openMobileFieldLogin === "function") openMobileFieldLogin(false);
}
document.addEventListener("DOMContentLoaded", initQuickStartVisibilityMobile);
setTimeout(initQuickStartVisibilityMobile, 300);


/* ══════════ กด Esc เพื่อปิดแผ่น/ป๊อปอัป (รองรับแป้นพิมพ์ภายนอก) ══════════ */
function bindEscapeToSheets() {
    document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        var more = document.getElementById("moreSheet");
        if (more && !more.hidden) { foCloseMore(); return; }
        var confirmSheet = document.getElementById("confirmSheet");
        if (confirmSheet && !confirmSheet.hidden) { confirmSheet.hidden = true; return; }
        var mapSheet = document.getElementById("mapSheet");
        if (mapSheet && !mapSheet.hidden) { mapSheet.hidden = true; return; }
        var releaseSheet = document.getElementById("releaseDocumentSheet");
        if (releaseSheet && !releaseSheet.hidden) { releaseSheet.hidden = true; return; }
        var modal = document.getElementById("mobileActionModal");
        if (modal && modal.classList.contains("show")) modal.classList.remove("show");
    });
}
document.addEventListener("DOMContentLoaded", bindEscapeToSheets);
setTimeout(bindEscapeToSheets, 500);

function updatePickupSafetyButtons() {
    const selected=jobsFromSelection(),allowed=new Set(state.meetingSafety?.sitHouseNumbers||[]);
    const enabled=state.meetingSafety?.enabled || selected.length>0&&selected.every(j=>/^SIT[-A-Z0-9]/i.test(j.houseNumber||'')&&allowed.has(j.houseNumber));
    if (!enabled || currentUser()?.role!=="Driver") return;
    const ready=checkedPickupItems().length===$$(".pickup-check").length && ["productImages","cargoImages","doorClosedImages"].every(id=>document.getElementById(id)?.files?.length) && document.getElementById("driverHandoverName")?.value.trim();
    const load=document.getElementById("loadCargoBtn"),complete=document.getElementById("completePickupBtn");
    if(load&&!load.scdBusy)load.disabled=Boolean(state.cargoLoaded)||!ready;
    if(complete&&!complete.scdBusy)complete.disabled=!state.cargoLoaded||!ready;
}

// Driver evidence photos: in-app live camera only (no gallery).
(function attachLivePhotoInputs() {
    const run = () => [ [ "productImages", "รูปสินค้า" ], [ "cargoImages", "รูปใบ Cargo ที่ลงชื่อแล้ว" ], [ "doorClosedImages", "รูปปิดประตูตู้/ท้ายรถ" ] ]
        .forEach(([ id, title ]) => window.LivePhoto?.attach(document.getElementById(id), { title }));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
