const APP_VERSION = "v8";

// Dashboard dates: one format everywhere on the page, day/month/year (ค.ศ.), as in the date boxes.
function formatDashDate(value, withTime = false) {
    if (!value) return "";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T00:00:00+07:00`) : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const opts = { timeZone: "Asia/Bangkok", day: "2-digit", month: "2-digit", year: "numeric" };
    if (withTime) Object.assign(opts, { hour: "2-digit", minute: "2-digit", hour12: false });
    return date.toLocaleString("en-GB", opts).replace(",", "");
}

function formatBangkok(iso) {
    if (!iso) return "";
    try {
        return new Date(iso).toLocaleString("th-TH", {
            timeZone: "Asia/Bangkok",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
        });
    } catch (e) {
        return iso;
    }
}

function startSystemClock() {
    const el = $("#systemClock");
    if (!el) return;
    function tick() {
        const now = new Date;
        const time = now.toLocaleTimeString("th-TH", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
        });
        const date = now.toLocaleDateString("th-TH", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
        el.innerHTML = `<strong>${time}</strong><span>${date} · ${APP_VERSION}</span>`;
    }
    tick();
    setInterval(tick, 1e3);
}

function dateInputValue(date = new Date) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 6e4);
    return local.toISOString().slice(0, 10);
}

function dateOffsetValue(days) {
    const date = new Date;
    date.setDate(date.getDate() + days);
    return dateInputValue(date);
}

const state = {
    dashboard: null,
    customers: [],
    contacts: [],
    contactsLoaded: false,
    users: [],
    currentView: "dashboard",
    lang: localStorage.getItem("smartLogisticsLang") || "th",
    orderFilter: localStorage.getItem("smartLogisticsOrderFilter") || "today",
    filters: {
        dateFrom: localStorage.getItem("dashboardDateFrom") || dateOffsetValue(-29),
        dateTo: localStorage.getItem("dashboardDateTo") || dateOffsetValue(0),
        status: localStorage.getItem("dashboardStatusFilter") || "All"
    },
    selectedHouse: "",
    adminQueueGroups: [],
    autoGroupSearch: "",
    adminQueueSearch: "",
    outboundGroupSearch: "",
    groupingTab: "inbound",
    alertSearch: "",
    alertFilter: "all",
    adminFlowMode: "import",
    activeAutoGroupIndex: null,
    selectedManualHouses: [],
    groupWizard: {
        open: false,
        mode: "auto",
        step: 1,
        groupIndex: null,
        jobs: [],
        selectedHouses: [],
        driverId: "",
        search: ""
    },
    selectedGroupLabel: "",
    selectedAlertId: "",
    selectedHistoryHouse: "",
    cargoHistoryFilters: {
        search: "",
        from: "",
        to: ""
    },
    previewClosedHouse: "",
    pickupStartTime: null,
    cargoLoaded: false,
    cargoPreviewZoom: null,
    lastGps: null,
    pendingExportType: null,
    selectedStaffId: null,
    staffRoleFilter: "All",
    staffTab: "list",
    hrTab: "requests",
    contactPage: 0,
    staffSearch: "",
    staffPage: 0,
    deviceRowsShown: 20,
    personnelDirectory: [],
    personnelDirectoryLoaded: false,
    personnelDirectoryLoading: false,
    personnelDirectoryError: "",
    hrFormMode: "leave",
    leaveRequests: [],
    otRequests: [],
    hrEmployeeProfiles: {},
    hrCheckInLocations: [],
    hrAttendanceCorrections: [],
    hrPayrollProfiles: {},
    hrPayrollRuns: [],
    hrProfileEmployeeId: "",
    hrSettings: {
        quotas: {
            sick: 30,
            personal: 6,
            vacation: 10,
            other: 0
        },
        otRates: {
            normal: 1.5,
            holidayWork: 2,
            holidayOt: 3
        }
    },
    billingBatchGroups: [],
    selectedBillingBatchId: "",
    calendarDate: new Date,
    pendingImport: null,
    fleetDemo: {
        loaded: false,
        loading: false,
        vehicles: [],
        fetchedAt: ""
    },
    staff: [ {
        code: "EMP001",
        name: "Somchai Prasert",
        section: "Inbound",
        line: "Connected",
        kpi: 98
    }, {
        code: "EMP002",
        name: "Nattapong Sukhum",
        section: "Customs",
        line: "Connected",
        kpi: 92
    }, {
        code: "EMP003",
        name: "Anucha Wongsuwan",
        section: "Completed",
        line: "Connected",
        kpi: 95
    }, {
        code: "EMP004",
        name: "Kitti Sakorn",
        section: "Inbound",
        line: "Disconnected",
        kpi: 88
    }, {
        code: "EMP005",
        name: "Preecha Chan",
        section: "Customs",
        line: "Connected",
        kpi: 94
    } ]
};

const $ = selector => document.querySelector(selector);

const $$ = selector => Array.from(document.querySelectorAll(selector));

const AUTH_CONFIG = window.SCD_AUTH_CONFIG || {
    defaultPassword: "1234",
    userPasswords: {},
    companyName: "S.C.D.TRANSPORT Co., LTD"
};

const WEB_AUTH_KEY = "scdTransportWebAuth";

const WEB_AUTH_USER_KEY = "scdTransportWebUser";
const WEB_SESSION_TOKEN_KEY = "scdTransportWebSession";

const configuredApiBase = window.SMART_LOGISTICS_API_BASE || "";

const API_BASE = configuredApiBase || "";

// Some legacy screens call fetch() directly rather than the api() helper.
// Attach the session consistently so turning on server authentication cannot
// leave a hidden screen unauthenticated.
const nativeWebFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
    const requestUrl = typeof input === "string" ? input : input?.url || "";
    const apiPrefix = API_BASE ? `${API_BASE}/api/` : "/api/";
    if (!requestUrl.startsWith(apiPrefix)) return nativeWebFetch(input, init);
    const token = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
    if (!token) return nativeWebFetch(input, init);
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
    return nativeWebFetch(input, { ...init, headers });
};

function initializeIcons() {
    const navIcons = {
        dashboard: "layout-dashboard",
        orders: "package-search",
        calendar: "calendar-days",
        staff: "users",
        contacts: "contact-round",
        hr: "calendar-heart",
        mobile: "smartphone",
        admin: "shield-check",
        grouping: "workflow",
        "cargo-history": "file-clock",
        "load-plan": "plane-takeoff",
        alerts: "bell-ring"
    };
    Object.entries(navIcons).forEach(([view, icon]) => {
        const button = $(`.nav-item[data-view="${view}"]`);
        const holder = button?.querySelector("span");
        if (holder && !holder.dataset.iconReady) {
            holder.dataset.iconReady = "true";
            holder.innerHTML = `<i data-lucide="${icon}" aria-hidden="true"></i>`;
        }
    });
    const footerIcons = {
        settings: "settings"
    };
    Object.entries(footerIcons).forEach(([view, icon]) => {
        const button = $(`.side-link[data-view="${view}"]`);
        if (button && !button.dataset.iconReady) {
            button.dataset.iconReady = "true";
            button.innerHTML = `<i data-lucide="${icon}" aria-hidden="true"></i><span>${button.textContent.trim()}</span>`;
        }
    });
    const logout = $("#logoutBtn");
    if (logout && !logout.dataset.iconReady) {
        logout.dataset.iconReady = "true";
        logout.innerHTML = `<i data-lucide="log-out" aria-hidden="true"></i><span>${logout.textContent.trim()}</span>`;
    }
    const searchIcon = $(".search-box span");
    if (searchIcon && !searchIcon.dataset.iconReady) {
        searchIcon.dataset.iconReady = "true";
        searchIcon.innerHTML = `<i data-lucide="search" aria-hidden="true"></i>`;
    }
    const notification = $(".icon-button[aria-label='Notifications']");
    if (notification && !notification.dataset.iconReady) {
        notification.dataset.iconReady = "true";
        notification.title = "Notifications";
        notification.innerHTML = `<i data-lucide="bell" aria-hidden="true"></i>`;
    }
    const metricIcons = [ "package-check", "truck", "clock-3", "triangle-alert", "users", "badge-check", "message-square", "activity", "circle-check", "circle-alert" ];
    $$(".metric-card .icon").forEach((holder, index) => {
        if (holder.dataset.iconReady) return;
        holder.dataset.iconReady = "true";
        holder.innerHTML = `<i data-lucide="${metricIcons[index] || "activity"}" aria-hidden="true"></i>`;
    });
    if (window.lucide?.createIcons) window.lucide.createIcons({
        attrs: {
            "stroke-width": 1.8
        }
    });
}

function isWebAuthenticated() {
    return localStorage.getItem(WEB_AUTH_KEY) === "ok";
}

function passwordForUser(userId) {
    return AUTH_CONFIG.userPasswords?.[userId] || AUTH_CONFIG.defaultPassword || "1234";
}

let _loginRetryCount = 0;

function renderWebLoginUsers() {
    const select = $("#webLoginUser");
    if (!select) return;
    const fallback = new URLSearchParams(window.location.search).get("demo") === "1" ? window.SMART_LOGISTICS_DEMO?.users || [] : [];
    const pool = state.users?.length ? state.users : fallback;
    const users = pool.filter(user => user.status !== "Inactive");
    if (!users.length && _loginRetryCount < 12) {
        _loginRetryCount++;
        setTimeout(renderWebLoginUsers, 400);
        return;
    }
    _loginRetryCount = 0;
    const saved = [select.value, localStorage.getItem(WEB_AUTH_USER_KEY)].find(id => users.some(user => user.id === id)) || "";
    select.innerHTML = users.length ? users.map(user => `<option value="${safeHtml(user.id)}">${user.code ? `${safeHtml(user.code)} · ` : ""}${safeHtml(user.name)}${user.vehiclePlate ? ` (${safeHtml(user.vehiclePlate)})` : ""} · ${staffRoleLabel(user.role)}</option>`).join("") : `<option value="">ไม่พบผู้ใช้งาน</option>`;
    select.value = users.some(user => user.id === saved) ? saved : users[0]?.id || "";
}

function currentWebUser() {
    const userId = localStorage.getItem(WEB_AUTH_USER_KEY) || $("#webLoginUser")?.value || "";
    return (state.users || []).find(user => user.id === userId) || null;
}

function fieldOpsRoleAccess(role) {
    const sections = {
        Team_Transport: ['transfer', 'queue'],
        WH_Staff: ['find', 'pick', 'queue'],
        WH3_TeamLeader: ['transfer', 'find', 'pick', 'queue'],
        EI_Customer: ['pick'],
        Terminal: ['transfer', 'queue', 'terminal', 'close'],
        Executive: ['transfer', 'find', 'pick', 'queue', 'terminal', 'close'],
    }[role];
    if (!sections) return null;
    const prepare = ['Executive', 'WH3_TeamLeader', 'Team_Transport'].includes(role);
    const warehouse = ['Executive', 'WH3_TeamLeader', 'WH_Staff'].includes(role);
    const terminal = ['Executive', 'Terminal'].includes(role);
    return {panel:'Terminal', panels:['WH_Staff','WH3_TeamLeader','Executive'].includes(role) ? ['WH_Staff','Terminal'] : ['Terminal'], sections:sections.map(name=>'web-outbound-'+name), actions:{
        issueTransferBtn:prepare, confirmTransferReturnBtn:prepare,
        saveTransferDetailsBtn:prepare || role === 'Terminal',
        locateGoodsBtn:warehouse, pickingBtn:warehouse,
        eiApproveBtn:role === 'Executive' || role === 'EI_Customer',
        aotBookingBtn:prepare, aotApproveBtn:role === 'Executive' || role === 'WH3_TeamLeader',
        wh3LoadStartBtn:warehouse || terminal || role === 'Team_Transport',
        loadBayBtn:terminal, terminalQueueReceivedBtn:terminal, terminalArrivalBtn:terminal,
    }};
}

function allowedWebViews(role) {
    // Staff self-service period (server decides): own HR only.
    if (typeof state !== "undefined" && state.hrOnly && !["Admin","Executive","People_Viewer"].includes(role)) return ["hr"];
    const operations = ["Admin","Executive","Team_Transport","Terminal","CS","Billing"].includes(role) ? ["operations-control"] : [];
    if (role === "Employee") return ["dashboard","hr"];
    if (role === "People_Viewer") return [];
    if (role === "Driver") return [ "dashboard", "driver-time-log", "contacts", "hr", "flight-board", "dock" ];
    if (role === "WH_Staff") return [ "dashboard", "mobile", "wh-inbound", "wh-quality", "outbound-open", "wh-reservations", "contacts", "hr", "flight-board", "dock" ];
    if (role === "WH3_TeamLeader") return [ "dashboard", "mobile", "orders", "shipping", "warehouse", "wh-inbound", "wh-quality", "outbound-open", "meeting-settings", "driver-time-log", "wh-reservations", "wh-status", "attendance", "contacts", "hr", "flight-board", "dock", "service" ];
    if (role === "Team_Transport") return [ "dashboard", "mobile", "orders", "cs-queue", "admin", "grouping", "cargo-history", "driver-time-log", "wh-status", "load-plan", "outbound-open", "contacts", "hr", "flight-board", "dock", "service" , ...operations];
    if (role === "EI_Customer") return [ "dashboard", "shipping", "orders", "mobile" ];
    if (role === "Check_House" || role === "QA_Inspector") return [ "dashboard", "wh-inbound", "wh-quality", "orders", "alerts", "contacts" ];
    if (role === "Tagging_Staff") return [ "dashboard", "wh-quality" ];
    // Console Office checks Lithium documents and scan-confirms before release.
    if (role === "Console_Office") return [ "dashboard", "orders", "wh-quality", "wh-status", "outbound-open", "alerts", "contacts", "hr" ];
    if (role === "Terminal") return [ "dashboard", "mobile", "orders", "alerts", "contacts", "flight-board", "dock" , ...operations];
    // Billing works in the Field Ops workspace, but only the Billing panel is
    // exposed below.  Without this entry, the account can see its KPI cards
    // but has no UI path to review, draft, send, or close an invoice.
    if (role === "Billing") return [ "dashboard", "orders", "mobile", "cargo-history", "wh-status", "load-plan", "outbound-open", "contacts", "hr", "service" , ...operations];
    // CS owns the confirmation step, but must not be able to open Cargo or
    // operate the Transport workflow after confirmation.
    if (role === "CS") return [ "dashboard", "orders", "shipping", "cs-queue", "contacts" , ...operations];
    if (role === "Executive") return [ "dashboard", "mobile", "orders", "shipping", "alerts", "cargo-history", "warehouse", "wh-inbound", "wh-quality", "meeting-settings", "driver-time-log", "wh-reservations", "wh-status", "load-plan", "outbound-open", "attendance", "contacts", "hr", "flight-board", "dock", "service" , ...operations];
    return [ "dashboard", "orders", "shipping", "calendar", "staff", "contacts", "hr", "mobile", "cs-queue", "admin", "grouping", "cargo-history", "alerts", "warehouse", "wh-inbound", "wh-quality", "meeting-settings", "driver-time-log", "wh-reservations", "wh-status", "settings", "load-plan", "outbound-open", "attendance", "flight-board", "dock", "service" , ...operations];
}

function applyWebRoleVisibility() {
    if (!isWebAuthenticated()) return;
    const user = currentWebUser();
    if (!user) return;
    const allowed = allowedWebViews(user.role);
    // Staff self-service: hide the work shortcuts in the top bar and HR manager tools.
    document.body.classList.toggle("hr-only", allowed.length === 1 && allowed[0] === "hr");
    $$("[data-hr-manager]").forEach(button => button.hidden = !["Admin", "Executive"].includes(user.role));
    $$("[data-hr-attendance]").forEach(button => button.hidden = !allowed.includes("attendance"));
    syncFaceReviewButton();
    if (!allowed.includes("operations-control")) window.OperationsWorkspace?.clear();
    $$('[data-view="operations-control"]').forEach(button => button.hidden = !allowed.includes("operations-control"));
    const alertBell = $("#alertBell");
    if (alertBell) alertBell.hidden = !allowed.includes("alerts");
    $$(".nav-item, .side-link").forEach(button => {
        if (button.dataset.view) button.hidden = !allowed.includes(button.dataset.view);
    });
    $$(".nav-group-label").forEach(label => {
        let next = label.nextElementSibling;
        let hasVisible = false;
        while (next && !next.classList.contains("nav-group-label")) {
            if (next.classList.contains("nav-item") && !next.hidden) hasVisible = true;
            next = next.nextElementSibling;
        }
        label.hidden = !hasVisible;
    });
    const isAdmin = user.role === "Admin";
    const access = fieldOpsRoleAccess(user.role);
    $$(".ops-main-card").forEach(button => {
        button.hidden = !isAdmin && !(access?.panels || [user.role]).includes(button.dataset.roleTarget);
    });
    $$("[data-role-panel]").forEach(panel => {
        panel.hidden = !isAdmin && !(access?.panels || [user.role]).includes(panel.dataset.rolePanel);
    });
    $$('#terminalPanel [data-ops-target]').forEach(button => {
        button.hidden = Boolean(access && !access.sections.includes(button.dataset.opsTarget));
    });
    $$('#terminalPanel [data-ops-section]').forEach(section => {
        section.hidden = Boolean(access && !access.sections.includes(section.dataset.opsSection));
    });
    $$('#terminalPanel [data-open-outbound]').forEach(button => {
        button.hidden = Boolean(access && !access.sections.includes(button.dataset.openOutbound));
    });
    for (const [id, permitted] of Object.entries(fieldOpsRoleAccess('Executive').actions)) {
        const button = $('#'+id);
        if (button) button.hidden = Boolean(access && !access.actions[id]) || !access && !isAdmin && !permitted;
    }
    if (access) {
        const selected = $('[data-role-panel].active:not([hidden])');
        if (!selected || !access.panels.includes(selected.dataset.rolePanel)) showRolePanel(access.panel);
        const active = $('#terminalPanel [data-ops-section].active');
        if (!active || active.hidden) showOpsSection(access.sections[0]);
    }
    if (user.role === "Billing") showRolePanel("Billing");
    if (!allowed.includes(state.currentView)) {
        setView(allowed[0] || "dashboard");
    }
}

function renderWebSessionUser() {
    const user = currentWebUser();
    if (!user) return;
    const initials = (user.name || "SCD").split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
    const card = $(".user-card");
    if (card) {
        const avatar = card.querySelector(".avatar");
        const name = card.querySelector("strong");
        const meta = card.querySelector("span");
        if (avatar) avatar.textContent = initials;
        if (name) name.textContent = user.name || "-";
        if (meta) meta.textContent = `${staffRoleLabel(user.role)}${user.vehiclePlate ? ` · ${user.vehiclePlate}` : ""}`;
    }
    const profile = $(".profile-dot");
    if (profile) profile.textContent = initials;
}

function renderWebLogin() {
    if (!isWebAuthenticated()) window.OperationsWorkspace?.clear();
    renderWebLoginUsers();
    $("#loginScreen")?.classList.toggle("hidden", isWebAuthenticated());
    renderWebSessionUser();
    window.SCDTestUserMode?.render({users:state.users,userId:currentWebUser()?.id,authenticated:isWebAuthenticated(),
        isAdmin:isWebAuthenticated()&&currentWebUser()?.role==='Admin',adminToken:localStorage.getItem(WEB_SESSION_TOKEN_KEY),onSwitch:establishWebLogin});
}

function quickLogin(userId) {
    const select = document.getElementById("webLoginUser");
    const passEl = document.getElementById("webLoginPassword");
    if (select) select.value = userId;
    if (passEl) passEl.value = "1234";
    submitWebLogin();
}

async function establishWebLogin(userId, token = "") {
    localStorage.setItem(WEB_AUTH_KEY, "ok");
    localStorage.setItem(WEB_AUTH_USER_KEY, userId);
    if (token) localStorage.setItem(WEB_SESSION_TOKEN_KEY, token);
    else localStorage.removeItem(WEB_SESSION_TOKEN_KEY);
    const selectedUser = (state.users || []).find(user => user.id === userId || user.code === userId);
    if (selectedUser?.role === "People_Viewer" && token) {
        sessionStorage.setItem("scdPeopleViewerSession", token);
        window.location.href = "/legacy/people-directory.html";
        return;
    }
    await refresh();
    renderWebLogin();
    renderAll();
    applyWebRoleVisibility();
    applyRequestedWebView();
    renderWebSessionUser();
    toast("เข้าสู่ระบบ S.C.D.TRANSPORT แล้ว");
}

let pendingWebCredential = null;

function requestWebCredentialChange(data, fallbackUserId) {
    pendingWebCredential = { token: data.token, userId: data.user?.id || fallbackUserId };
    localStorage.setItem(WEB_SESSION_TOKEN_KEY, data.token);
    $("#webLoginForm").hidden = true;
    $("#quickStartWrap")?.setAttribute("hidden", "");
    $("#webFirstCredentialForm").hidden = false;
    $("#webNewCredential")?.focus();
}

// Sign-in and PIN change show a full-screen waiting pop-up (wait-popup.js)
// so people do not tap again while many others sign in at the same time.
function withBusyOverlay(title, work) {
    return window.SCDWaitPopup ? window.SCDWaitPopup.run(title, "กรุณารอสักครู่ อย่ากดซ้ำหรือปิดหน้านี้", work) : work();
}

function saveWebCredential() {
    return withBusyOverlay("กำลังบันทึก PIN ใหม่…", saveWebCredentialNow);
}

async function saveWebCredentialNow() {
    const nextCredential = $("#webNewCredential")?.value.trim() || "";
    const confirmation = $("#webConfirmCredential")?.value.trim() || "";
    const message = $("#webCredentialMessage");
    if (!/^\d{6}$/.test(nextCredential)) return message.textContent = "PIN ต้องเป็นตัวเลข 6 หลัก";
    if (nextCredential !== confirmation) return message.textContent = "PIN ทั้งสองช่องไม่ตรงกัน";
    if (!pendingWebCredential?.token) return message.textContent = "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่";
    message.textContent = "กำลังบันทึกรหัสเดียวสำหรับทุกระบบ...";
    try {
        const response = await fetch(apiUrl("/api/auth/change-password"), {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${pendingWebCredential.token}` },
            body: JSON.stringify({ password: nextCredential })
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "บันทึก PIN ไม่สำเร็จ");
        const { userId, token } = pendingWebCredential;
        pendingWebCredential = null;
        await establishWebLogin(userId, token);
    } catch (error) {
        message.textContent = error.message || "บันทึก PIN ไม่สำเร็จ";
    }
}

function submitWebLogin() {
    return withBusyOverlay("กำลังเข้าสู่ระบบ…", submitWebLoginNow);
}

async function submitWebLoginNow() {
    const userId = $("#webLoginUser")?.value || "";
    const password = $("#webLoginPassword")?.value.trim();
    const message = $("#webLoginMessage");
    if (!userId) {
        if (message) message.textContent = "กรุณาเลือกผู้ใช้งาน";
        $("#webLoginUser")?.focus();
        return;
    }
    if (message) message.textContent = "กำลังตรวจสอบรหัสผ่าน...";
    try {
        if (window.SCDTestUserMode?.available()) {
            const data = await window.SCDTestUserMode.switchUser(userId);
            await establishWebLogin(userId, data.token);
            return;
        }
        const res = await fetch(apiUrl("/api/auth/login"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId, password })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.token) {
            if (data.user?.mustChangePassword || data.user?.mustChangePin) {
                requestWebCredentialChange(data, userId);
                return;
            }
            if (message) message.textContent = "";
            await establishWebLogin(data.user?.id || userId, data.token);
            return;
        }
        // Preserve access only until Render has per-user hashes configured.
        // This branch is intentionally limited to the migration response.
        if (data.code === "SERVER_AUTH_NOT_CONFIGURED") {
            if (password !== passwordForUser(userId)) throw new Error("รหัสผ่านไม่ถูกต้อง");
            if (message) message.textContent = "";
            await establishWebLogin(userId);
            return;
        }
        throw new Error(data.error || "เข้าสู่ระบบไม่สำเร็จ");
    } catch (error) {
        if (message) message.textContent = error.message || "เข้าสู่ระบบไม่สำเร็จ";
        $("#webLoginPassword")?.focus();
    }
}

function setMobileMenu(open) {
    $(".sidebar")?.classList.toggle("mobile-open", open);
    $("#sidebarBackdrop")?.classList.toggle("show", open);
    $("#mobileMenuBtn")?.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
}

const SIDEBAR_COLLAPSED_KEY = "scd_sidebar_collapsed";

function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle("sidebar-collapsed", collapsed);
    $(".app-shell")?.classList.toggle("sidebar-collapsed", collapsed);
    $("#sidebarCollapseBtn")?.setAttribute("aria-expanded", String(!collapsed));
    $("#sidebarCollapseBtn")?.setAttribute("aria-label", collapsed ? "Expand menu" : "Collapse menu");
    $("#sidebarCollapseBtn i")?.setAttribute("data-lucide", collapsed ? "panel-left-open" : "panel-left-close");
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
    if (window.lucide) window.lucide.createIcons();
}

function initSidebarCollapsed() {
    setSidebarCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
}

function apiUrl(path) {
    return `${API_BASE}${path}`;
}

function assetUrl(path) {
    if (!path) return "";
    return path.startsWith("http") ? path : `${API_BASE}${path}`;
}

const pageCopy = {
    "operations-control": {breadcrumb:"ปฏิบัติการ / Operations",title:"Transport · Terminal · วางบิล"},
    dashboard: {
        breadcrumb: "ภาพรวม / Executive",
        title: "Executive Dashboard"
    },
    orders: {
        breadcrumb: "ติดตามงาน / Shipment Tracking",
        title: "ติดตามงานขนส่ง / Order Tracking"
    },
    calendar: {
        breadcrumb: "ปฏิทินงาน / Monthly Plan",
        title: "ปฏิทินงาน / Operations Calendar"
    },
    staff: {
        breadcrumb: "พนักงาน / Staff Management",
        title: "พนักงานและระบบ / Staff & Admin"
    },
    contacts: {
        breadcrumb: "ทีมงาน / Contact Directory",
        title: "ข้อมูลติดต่อ / Operations Directory"
    },
    hr: {
        breadcrumb: "HR / Leave & OT",
        title: "HR ลาและโอที / Leave & OT"
    },
    "flight-board": {
        breadcrumb: "ปฏิบัติการ / Flight Board",
        title: "บอร์ดแจ้งเตือนไฟลท์ด่วน"
    },
    dock: {
        breadcrumb: "ปฏิบัติการ / Dock Booking",
        title: "ช่องเทียบท่า WH3"
    },
    service: {
        breadcrumb: "การเงิน / Service Billing",
        title: "งานบริการรายวัน · เตรียมวางบิล"
    },
    mobile: {
        breadcrumb: "Operations",
        title: "งานปฏิบัติการ / Operations"
    },
    admin: {
        breadcrumb: "เปิดใบงาน · 1 House / Job Opening",
        title: "เปิดใบงาน · 1 House / งานที่ CS อนุมัติแล้ว"
    },
    warehouse: {
        breadcrumb: "แผนที่คลัง / Warehouse",
        title: "แผนที่คลัง WH3 / Warehouse Map"
    },
    "wh-inbound": {breadcrumb:"WH / Inbound",title:"รับลงรถเข้า WH3"},
    "wh-quality": {breadcrumb:"WH / QC",title:"สแกนแท็กและ QC"},
    "meeting-settings": {breadcrumb:"ตั้งค่ากติกา",title:"กติกาคลังและ Driver"},
    "driver-time-log": {breadcrumb:"รายงาน Driver",title:"Driver Time Log"},
    "wh-reservations": {
        breadcrumb: "WH / Warehouse Planning",
        title: "WH · จองพื้นที่ล่วงหน้า"
    },
    grouping: {
        breadcrumb: "เปิดใบงาน · หลาย House / Cargo Grouping",
        title: "เปิดใบงาน · หลาย House (จัดกลุ่ม)"
    },
    "cargo-history": {
        breadcrumb: "ประวัติใบ Cargo / Cargo History",
        title: "ประวัติใบ Cargo / Cargo History"
    },
    alerts: {
        breadcrumb: "แจ้งเตือน / Notifications",
        title: "ศูนย์แจ้งเตือน / Alerts Center"
    },
    settings: {
        breadcrumb: "ตั้งค่า / Settings",
        title: "ตั้งค่าระบบ / System Settings"
    },
    "wh-status": {
        breadcrumb: "สถานะคลัง / Stock Status",
        title: "สถานะคลังสินค้า WH3 / Warehouse Status"
    },
    "fleet-demo": {
        breadcrumb: "GPS รถ / Cartrack Demo",
        title: "ตำแหน่งรถขนส่ง / Live GPS Demo"
    },
    "load-plan": {
        breadcrumb: "ขาออก / Outbound",
        title: "แผนการจัดโหลดสินค้า / Load Plan"
    },
    "outbound-open": {
        breadcrumb: "ขาออก",
        title: "เปิดใบขาออก"
    },
    shipping: {
        breadcrumb: "Shipping · EI",
        title: "งาน Shipping · EI"
    },
    "cs-queue": {
        breadcrumb: "Transport Queue / ติดตาม CS",
        title: "คิวงาน Transport / รอ CS อนุมัติ"
    },
    attendance: {
        breadcrumb: "การเข้างาน / Attendance",
        title: "การเข้างานประจำวัน / Daily Attendance"
    }
};

const i18nOriginalText = new WeakMap;

function localizeText(text) {
    if (!text || !text.includes(" / ")) return text;
    const splitAt = text.indexOf(" / ");
    const left = text.slice(0, splitAt);
    const right = text.slice(splitAt + 3);
    const leftHasThai = /[\u0E00-\u0E7F]/.test(left);
    const rightHasThai = /[\u0E00-\u0E7F]/.test(right);
    // A slash also separates package units, references, dates and warnings.
    // Only a pair of different-language labels is a translation candidate.
    if (leftHasThai === rightHasThai) return text;
    // "รวม 5 CTN / 3 PLT": the right side is another count + unit, not English.
    if (/^\d[\d,.]*\s*[A-Za-z]{2,5}\b/.test(right) && /\d[\d,.]*\s*[A-Za-z]{2,5}$/.test(left)) return text;
    if (state.lang === "th") return leftHasThai || !rightHasThai ? left : right;
    return !leftHasThai || rightHasThai ? left : right;
}

function labelPair(th, en) {
    return state.lang === "en" ? {
        main: en,
        sub: th
    } : {
        main: th,
        sub: en
    };
}

function labelPairHtml(th, en, cls = "") {
    const label = labelPair(th, en);
    return `<span class="${cls}"><b>${safeHtml(label.main)}</b><em>${safeHtml(label.sub)}</em></span>`;
}

function applyLanguage(root = document.body) {
    if (!root) return;
    document.documentElement.lang = state.lang === "en" ? "en" : "th";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest('.ctf-sheet, [data-i18n-skip]')) return NodeFilter.FILTER_REJECT;
            if ([ "SCRIPT", "STYLE", "TEXTAREA" ].includes(parent.tagName)) return NodeFilter.FILTER_REJECT;
            return node.nodeValue.includes(" / ") || i18nOriginalText.has(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
    });
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach(node => {
        if (!i18nOriginalText.has(node)) i18nOriginalText.set(node, node.nodeValue);
        node.nodeValue = localizeText(i18nOriginalText.get(node));
    });
    $$("[placeholder], [title], [aria-label]").forEach(element => {
        if (element.closest('.ctf-sheet, [data-i18n-skip]')) return;
        [ "placeholder", "title", "aria-label" ].forEach(attr => {
            if (!element.hasAttribute(attr)) return;
            const key = `i18nOriginal${attr.replace(/-./g, match => match[1].toUpperCase())}`;
            if (!element.dataset[key]) element.dataset[key] = element.getAttribute(attr);
            element.setAttribute(attr, localizeText(element.dataset[key]));
        });
    });
    const toggle = $("#languageToggle");
    if (toggle) toggle.textContent = state.lang === "en" ? "EN" : "TH";
}

async function recoverCompletedDesktopRequest(path, payload) {
    const expectedStatuses = {
        "/api/outbound/aot-booking": payload?.approved ? [ "AOTQueueApproved" ] : [ "AOTQueueBooked", "AOTQueueApproved" ],
        "/api/outbound/load-bay": payload?.arrived ? [ "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ] : [ "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ],
        "/api/billing/send-email": [ "InvoiceSent", "Billed" ],
        "/api/billing/mark-billed": [ "Billed" ]
    }[path];
    if (!expectedStatuses || !payload?.houseNumber) return null;
    const response = await fetch(apiUrl("/api/bootstrap"));
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
    const data = await response.json();
    const job = (data.dashboard?.jobs || []).find(item => item.houseNumber === payload.houseNumber);
    if (!job || !expectedStatuses.includes(job.status)) return null;
    state.dashboard = data.dashboard;
    state.users = data.users || state.users;
    return job;
}

function apiErrorMessage(path, status, data, rawText) {
    const serverMessage = data?.error || data?.message || "";
    const text = rawText || data?.raw || "";
    if (path.startsWith("/api/warehouse/quality/") && /^(บริการอ่านบาร์โค้ด|บริการสแกน)/.test(serverMessage)) return serverMessage;
    if (path === "/api/jobs/cs-confirm" && [502, 503, 504].includes(status)) return "การเชื่อมต่อสะดุดหลังส่งคำขอยืนยันงาน";
    if (status === 502 || /bad gateway/i.test(text)) return "ระบบบันทึกงานขัดข้องชั่วคราว กรุณากดทำรายการซ้ำอีกครั้ง หากรายการถูกบันทึกแล้วระบบจะกู้สถานะให้";
    if (status === 503 || status === 504) return "ระบบปลายทางตอบช้าหรือไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่อีกครั้งในอีกสักครู่";
    if (status === 401 || status === 403) return "สิทธิ์เข้าใช้งานหมดอายุหรือไม่พอ กรุณาเข้าสู่ระบบใหม่ด้วย role ที่ถูกต้อง";
    if (status === 409 && path === "/api/outbound/load-bay") return serverMessage || "ต้องอนุมัติคิวรถก่อนจึงโหลดขึ้นรถหรือยืนยันถึง Terminal ได้";
    return serverMessage || `Request failed (${status || "network"})`;
}

async function parseApiResponse(res, path) {
    const contentType = res.headers.get("content-type") || "";
    const rawText = await res.text();
    let data = {};
    if (rawText && contentType.includes("application/json")) {
        try {
            data = JSON.parse(rawText);
        } catch (_) {
            data = {
                raw: rawText
            };
        }
    } else if (rawText) {
        data = {
            raw: rawText
        };
    }
    if (!res.ok) {
        const error = new Error(apiErrorMessage(path, res.status, data, rawText));
        error.status = res.status;
        error.data = data;
        error.code = data.code;
        throw error;
    }
    return data;
}

async function api(path, payload, method) {
    try {
        const m = method || "POST";
        const opts = {
            method: m,
            headers: {
                "Content-Type": "application/json"
            }
        };
        const sessionToken = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
        if (sessionToken) opts.headers.Authorization = `Bearer ${sessionToken}`;
        if (m !== "GET" && m !== "HEAD") {
            const requestPayload = payload && typeof payload === "object" && !Array.isArray(payload) && !payload.userId ? { ...payload, userId: currentWebUser()?.id || "" } : payload;
            opts.body = JSON.stringify(requestPayload);
            // runAction() reloads /api/bootstrap after every save, so the full
            // dashboard a save would otherwise return (every job, ~11 MB) is
            // never read.  Ask for the short response, as Mobile already does.
            opts.headers["X-SCD-Mobile-Compact"] = "1";
        }
        const res = await fetch(apiUrl(path), opts);
        return await parseApiResponse(res, path);
    } catch (error) {
        if (error.code === "BOOKING_SAVE_UNCONFIRMED") throw error;
        try {
            const job = await recoverCompletedDesktopRequest(path, payload);
            if (job) {
                toast(`บันทึกสำเร็จแล้ว: ${job.houseNumber} · ${job.status}`);
                return { ok: true, recovered: true, job };
            }
        } catch (_) {}
        if (path === "/api/inbound/flight/preview" || (path === "/api/inbound/scan-house" && payload?.flightChanged)) throw error;
        if (!navigator.onLine) {
            if ((method || "POST") === "GET") throw new Error("ไม่มีสัญญาณอินเทอร์เน็ต กรุณาลองใหม่เมื่อมีสัญญาณ");
            queueOffline(path, payload, method || "POST");
            return {
                ok: true,
                queued: true
            };
        }
        throw error;
    }
}

// Offline saves: desktop queue, resent automatically with the signed-in session (offline-sync.js).
async function sendQueuedDesktop(item) {
    const headers = { "Content-Type": "application/json", "X-SCD-Offline-Replay": "1" };
    const token = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl(item.path), { method: item.method || "POST", headers, body: JSON.stringify(item.payload) });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    return { ok: res.ok, status: res.status, error: data.error || "" };
}
var webOfflineQueue = window.OfflineSync ? window.OfflineSync.create({
    storageKey: "scdWebOfflineQueue",
    currentUserId: () => currentWebUser()?.id || "",
    notify: result => {
        if (result.sent) { toast(`ส่งงานที่ค้างตอนไม่มีเน็ตแล้ว ${result.sent} งาน`); refresh(); }
        if (result.refused) toast(`มี ${result.refused} งานที่ระบบไม่รับ กดป้าย "ส่งไม่ผ่าน" มุมขวาล่างเพื่อตรวจ`, "error");
    },
    onChange: () => renderWebOfflineBadge?.(),
    send: sendQueuedDesktop
}) : null;
var renderWebOfflineBadge = null;

function queueOffline(path, payload, method = "POST") {
    if (!webOfflineQueue) throw new Error("ไม่มีสัญญาณอินเทอร์เน็ต กรุณาลองใหม่เมื่อมีสัญญาณ");
    const queuedPayload = payload && typeof payload === "object" && !Array.isArray(payload) && !payload.userId ? { ...payload, userId: currentWebUser()?.id || "" } : payload;
    webOfflineQueue.enqueue(path, queuedPayload, method);
    toast("ไม่มีเน็ต · เก็บงานไว้ ระบบจะส่งให้อัตโนมัติเมื่อเน็ตกลับมา");
}

function syncOfflineQueue() {
    return webOfflineQueue ? webOfflineQueue.sync() : Promise.resolve();
}

function startWebOfflineSync() {
    if (!webOfflineQueue || renderWebOfflineBadge) return;
    webOfflineQueue.adopt("offlineQueue", entry => ({ path: entry.path, payload: entry.payload, userId: entry.payload?.userId || currentWebUser()?.id || "" }));
    renderWebOfflineBadge = window.OfflineSync.mountBadge(webOfflineQueue, { label: item => `${item.path}${item.payload?.houseNumber ? " · House " + item.payload.houseNumber : ""}` });
    window.OfflineSync.autoSync(webOfflineQueue);
}

function skeletonRows(count = 4, widths = [ "wide", "mid", "short", "mid" ]) {
    return Array.from({
        length: count
    }, (_, i) => `<div class="skeleton skeleton-row ${widths[i % widths.length]}"></div>`).join("");
}

function showSkeletons() {
    $$(".metric-card strong").forEach(el => el.classList.add("skeleton"));
    $$(".metric-card em").forEach(el => {
        el.textContent = "";
    });
    const oc = $("#orderCards");
    if (oc) oc.innerHTML = `<div style="padding:12px">${skeletonRows(5, [ "wide", "mid", "wide", "short", "mid" ])}</div>`;
    const rot = $("#recentOrdersTable");
    if (rot) rot.innerHTML = Array.from({
        length: 5
    }, () => `<tr>${Array.from({
        length: 5
    }, () => `<td><div class="skeleton skeleton-row mid"></div></td>`).join("")}</tr>`).join("");
}

function clearSkeletons() {
    $$(".metric-card strong").forEach(el => el.classList.remove("skeleton"));
}

async function refresh(options) {
    const quiet = options?.quiet === true;
    if (!quiet) showSkeletons();
    let data;
    let apiOk = false;
    try {
        const res = await fetch(apiUrl("/api/bootstrap"), {
            cache: "no-store"
        });
        if (res.status === 403 || res.status === 428) {
            const meResponse = await fetch(apiUrl("/api/auth/me"), {cache:"no-store"});
            if (meResponse.ok) {
                const me = await meResponse.json();
                const token = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
                if (res.status === 428) {
                    requestWebCredentialChange({token, user:me.user}, me.user.id);
                    clearSkeletons();
                    return;
                }
                if (me.user?.role === "People_Viewer") {
                    sessionStorage.setItem("scdPeopleViewerSession", token);
                    window.location.href = "/legacy/people-directory.html";
                    clearSkeletons();
                    return;
                }
            }
        }
        if (res.status === 403) {
            toast("บัญชีนี้ไม่มีสิทธิ์เปิดหน้านี้ ระบบยังเก็บการเข้าสู่ระบบไว้");
            clearSkeletons();
            return;
        }
        if (res.status === 401) {
            localStorage.removeItem(WEB_AUTH_KEY);
            localStorage.removeItem(WEB_SESSION_TOKEN_KEY);
            const usersResponse = await fetch(apiUrl("/api/auth/users"), {cache:"no-store"});
            if (usersResponse.ok) state.users = (await usersResponse.json()).users || [];
            renderWebLogin();
            renderWebLoginUsers();
            toast("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
            clearSkeletons();
            return;
        }
        if (res.ok) {
            const text = await res.text();
            data = JSON.parse(text);
            apiOk = true;
        }
    } catch (error) {
        console.warn("refresh() API error:", error.message);
    }
    if (!apiOk || !data) {
        if (new URLSearchParams(window.location.search).get("demo") !== "1") {
            toast("โหลดข้อมูลจริงไม่สำเร็จ กรุณาลองใหม่ — ยังไม่ได้อัปเดตข้อมูลบนหน้าจอ");
            clearSkeletons();
            return;
        }
        data = window.SMART_LOGISTICS_DEMO;
        toast("Demo mode: แสดงข้อมูลตัวอย่างตามที่เลือก");
    }
    if (!data) return;
    state.dashboard = data.dashboard;
    primeSeenJobs(state.dashboard?.jobs);
    notifyTargetedAlerts(state.dashboard?.alerts);
    state.customers = data.customers || [];
    state.users = data.users || [];
    state.hrOnly = data.hrOnly === true;
    renderWebLoginUsers();
    if (state.hrOnly) {
        state.loadPlan = null;
        state.lpTodayOutbound = 0;
    } else try {
        const lpData = await api("/api/loadplan/latest", null, "GET");
        state.loadPlan = lpData.latest || null;
        state.lpTodayOutbound = lpData.todayOutbound || 0;
    } catch (e) {
        state.loadPlan = null;
        state.lpTodayOutbound = 0;
    }
    renderAll();
    clearSkeletons();
}

// Alerts addressed to this user's role (EI 2-step, hold, Re-X-Ray) pop up
// once per browser. The first load only records the time.
const SEEN_ALERT_KEY = "scdSeenAlertAt";
function notifyTargetedAlerts(alerts) {
    const role = currentWebUser()?.role || "";
    if (!role) return;
    let since = "";
    try { since = localStorage.getItem(SEEN_ALERT_KEY) || ""; } catch (error) {}
    const latest = (alerts || []).map(alert => alert.createdAt || "").sort().pop() || new Date().toISOString();
    try { localStorage.setItem(SEEN_ALERT_KEY, latest > since ? latest : since); } catch (error) {}
    if (!since) return;
    const fresh = (alerts || []).filter(alert => Array.isArray(alert.audience) && (alert.audience.includes(role) || role === "Executive") && (alert.createdAt || "") > since);
    if (!fresh.length) return;
    let host = document.getElementById("roleAlertPop");
    if (!host) {
        host = document.createElement("div");
        host.id = "roleAlertPop";
        host.setAttribute("role", "alert");
        host.setAttribute("aria-live", "assertive");
        document.body.append(host);
    }
    fresh.slice(0, 4).forEach(alert => {
        const card = document.createElement("div");
        card.className = `role-alert ${alert.severity || "info"}`;
        card.innerHTML = `<strong>${safeHtml(alert.title || "แจ้งเตือน")}</strong><p>${safeHtml(alert.message)}</p><div class="role-alert-actions">${alert.houseCount > 1 ? `<button type="button" data-open-house="">ดูรายการงาน (${safeHtml(alert.houseCount)} House)</button>` : alert.houseNumber ? `<button type="button" data-open-house="${safeHtml(alert.houseNumber)}">ดูงาน</button>` : ""}<button type="button" data-close-alert>ปิด</button></div>`;
        card.addEventListener("click", event => {
            const open = event.target.closest("[data-open-house]");
            if (open) { if (open.dataset.openHouse) state.selectedHouse = open.dataset.openHouse; setView("orders"); renderAll(); card.remove(); }
            if (event.target.closest("[data-close-alert]")) card.remove();
        });
        host.append(card);
    });
}

// Auto refresh every minute (SRS 3.3) while the page is visible and the user
// is not typing or working in a dialog.
window.setInterval(() => {
    if (document.hidden || new URLSearchParams(window.location.search).get("demo") === "1") return;
    let token = "";
    try { token = localStorage.getItem(WEB_SESSION_TOKEN_KEY) || ""; } catch (error) {}
    if (!token || !currentWebUser()) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    if (state.groupWizard?.open || document.querySelector(".modal-backdrop.open, .modal-backdrop.show, .modal-backdrop[aria-hidden='false'], dialog[open]")) return;
    refresh({ quiet: true }).catch(() => {});
}, 60000);

function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = localizeText(message);
    el.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => el.classList.remove("show"), 3200);
}

function jobDateKey(job) {
    const value = job.pickupDate || job.createdAt || job.updatedAt || job.flightTime || "";
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return dateInputValue(date);
    return String(value).slice(0, 10);
}

function isDemoJob(job) {
    const text = [ job?.customerId, job?.customerName, job?.houseNumber, job?.source, job?.planSource ].filter(Boolean).join(" ").toLowerCase();
    return /abc logistics|xyz trading|c_abc_logistics|c_xyz_trading|mock|demo/.test(text);
}

let referenceJobs = null;
let referenceIndex = null;
function jobReferenceIdentifiers(job) {
    const jobs = state.dashboard?.jobs || [];
    if (referenceJobs !== jobs) {
        referenceJobs = jobs;
        referenceIndex = ShipmentReferences.createIndex(jobs);
    }
    return ShipmentReferences.identifiers(job, referenceIndex);
}

function jobReferenceLabel(job) {
    return jobReferenceIdentifiers(job).join(" · ");
}

function jobReferenceMatches(job, query) {
    jobReferenceIdentifiers(job);
    return ShipmentReferences.matches(job, query, referenceIndex);
}

function jobReferenceFieldsHtml(job, options = {}) {
    jobReferenceIdentifiers(job);
    const refs = ShipmentReferences.grouped(job, referenceIndex);
    if (options.compact) {
        // Lists: House first and prominent; Onhand/Master on one muted line, only when present.
        const house = refs.house.join(" · ") || (refs.pendingHouse ? "AIR (รอเลข House)" : "ยังไม่มีเลข House");
        const others = [ [ "Onhand", refs.onhand ], [ "Master", refs.master ] ].filter(([, values]) => values.length).map(([label, values]) => `${label} ${values.join(" · ")}`);
        const otherLine = others.length ? others.join(" · ") : "ยังไม่มีเลข Onhand, Master";
        return `<span class="shipment-reference-fields compact"><b class="ref-house">${safeHtml(house)}</b><span class="ref-others${others.length ? "" : " is-empty"}">${safeHtml(otherLine)}</span></span>`;
    }
    return `<span class="shipment-reference-fields">${[
        ["Onhand", refs.onhand.join(" · ") || "ยังไม่มีเลข"],
        ["Master", refs.master.join(" · ") || "ยังไม่มีเลข"],
        ["House", refs.house.join(" · ") || (refs.pendingHouse ? "AIR (รอเลข House)" : "ยังไม่มีเลข")]
    ].map(([label, value]) => `<span class="shipment-reference-field"><span>${label}</span><b>${safeHtml(value)}</b></span>`).join("")}</span>`;
}

function jobPackingLabel(job) {
    const packages = Object.entries(job.packageCounts || {}).filter(([, qty]) => Number(qty) > 0);
    return packages.length ? packages.map(([unit, qty]) => `${qty} ${unit}`).join(" / ") : `${job.pieceCount || "-"} ${job.packageType || "ชิ้น"}`;
}

// The units CS already set on a House ("90 CTN / 6 PLT"), or "" when it has none.
function houseUnitsLabel(houseNumber) {
    const job = (state.dashboard?.jobs || []).find(item => item.houseNumber === houseNumber);
    return job && Object.values(job.packageCounts || {}).some(qty => Number(qty) > 0) ? jobPackingLabel(job) : "";
}

// Package type that matches the units on a House: two units or more is Mixed.
function packageTypeFromCounts(job) {
    const units = Object.entries(job?.packageCounts || {}).filter(([, qty]) => Number(qty) > 0).map(([unit]) => String(unit).toUpperCase());
    if (units.length > 1) return "Mixed";
    return ({ CTN: "Carton", PLT: "Pallet", BND: "Bundle" })[units[0]] || "";
}

let receiptJobs = null;
let receiptOverview = null;
function receiptState() {
    const jobs = state.dashboard?.jobs || [];
    if (receiptJobs !== jobs) {
        receiptJobs = jobs;
        receiptOverview = InboundReceipts.overview(jobs);
    }
    return receiptOverview;
}

function jobReceiptLabel(job) {
    const row = receiptState().byHouse.get(InboundReceipts.houseKey(job));
    return `${ReceiptUI.label(row)} · รับ ${row.confirmed ? ReceiptUI.format(row.received) : "ยังไม่ยืนยัน"} · ค้าง ${ReceiptUI.format(row.remaining)}`;
}

function renderOrderReceipts(job) {
    const panel = $("#orderReceiptSummary");
    if (!panel) return;
    panel.innerHTML = job ? ReceiptUI.panel(state.dashboard?.jobs || [], job, false) : "";
    if (job && InboundReceipts.masterKey(job) === "20586393230" && ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff"].includes(currentWebUser()?.role)) {
        panel.insertAdjacentHTML("beforeend", '<section class="receipt-card receipt-preview"><strong>ชุดทดสอบยอดรับ ไม่บันทึกข้อมูลจริง</strong><p>Master 205-86393230 ใช้จำนวนตามแผนปัจจุบัน</p><button type="button" onclick="previewMasterReceiptCase(2)">ดูกรณีรับครบ 2/3 House</button> <button type="button" onclick="previewMasterReceiptCase(3)">ดูกรณีรับครบ 3/3 House</button><div id="receiptScenarioResult"></div></section>');
    }
}

async function previewMasterReceiptCase(count) {
    try {
        const group = receiptState().masters.get("20586393230");
        if (!group || group.totalHouses !== 3) throw new Error("จำนวน House ของชุดเทสเปลี่ยน กรุณาตรวจ Master อีกครั้ง");
        const received = [...group.houses].sort((a, b) => a.houseNumber.localeCompare(b.houseNumber)).map((row, index) => ({ houseNumber: row.houseNumber, counts: Object.fromEntries(Object.entries(row.planned).map(([unit, qty]) => [unit, index < count ? qty : 0])) }));
        const result = await api("/api/inbound/receipts/preview", { master: group.master, received });
        if (!result.preview || result.persisted !== false) throw new Error("ยังยืนยันผลชุดทดสอบไม่ได้ กรุณาตรวจการเชื่อมต่อ");
        $("#receiptScenarioResult").innerHTML = '<p><b>ผลจำลองสำหรับทดสอบเท่านั้น ยอดรับจริงไม่เปลี่ยน</b></p><p>House ที่ยังไม่มาในผลจำลองยืนยันยอดเป็น 0 จึงแสดงยังไม่รับสินค้า ต่างจากยอดจริงที่ยังไม่ยืนยัน</p>' + ReceiptUI.master(result.summary, true);
    } catch (error) { toast(error.message); }
}

function renderInboundReceiptPanel(job) {
    const panel = $("#inboundReceiptPanel");
    if (!panel) return;
    panel.innerHTML = job ? ReceiptUI.panel(state.dashboard?.jobs || [], job, true) + (window.ReceiptCorrection ? ReceiptCorrection.wh(job) : "") : "";
    window.ReceiptCorrection?.bindWh(panel, { api, refresh, toast, runAction });
    const close = $("#closeInboundBtn");
    if (close) close.disabled = !job || !InboundReceipts.house(job).complete;
    panel.querySelector('[data-receipt-save]')?.addEventListener('click', event => runAction(event.currentTarget, async () => {
        const result = await api('/api/inbound/receive-counts', ReceiptUI.payload(panel));
        if (result.queued) return toast('เก็บคำขอไว้รอ Sync ยังไม่ยืนยันยอดรับ');
        await refresh();
        toast('บันทึกยอดรับสะสมแล้ว');
    }));
}

function isDemoCustomer(customer) {
    const text = [ customer?.id, customer?.name ].filter(Boolean).join(" ").toLowerCase();
    return /abc logistics|xyz trading|c_abc_logistics|c_xyz_trading|mock|demo/.test(text);
}

function operationalJobs() {
    return (state.dashboard?.jobs || []).filter(job => !isDemoJob(job));
}

function dateRangeKeys(from, to) {
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
    const keys = [];
    const cursor = new Date(start);
    while (cursor <= end) {
        keys.push(dateInputValue(cursor));
        cursor.setDate(cursor.getDate() + 1);
    }
    return keys;
}

function dashboardFilteredJobs() {
    const {dateFrom: dateFrom, dateTo: dateTo, status: status} = state.filters;
    return operationalJobs().filter(job => {
        const key = jobDateKey(job);
        const inDate = (!dateFrom || key >= dateFrom) && (!dateTo || key <= dateTo);
        const inStatus = status === "All" || job.status === status;
        return inDate && inStatus;
    });
}

function isDashboardRiskJob(job) {
    if (!job || [ "Completed", "Billed" ].includes(job.status)) return false;
    return Boolean(job.redFlag) || [ "XRayHold", "ReXRayRequired" ].includes(job.status);
}

function statusOptions() {
    return [ "All", ...new Set((state.dashboard?.jobs || []).map(job => job.status).filter(Boolean)) ];
}

function syncDashboardFilters() {
    const from = $("#dashboardDateFrom");
    const to = $("#dashboardDateTo");
    const status = $("#dashboardStatusFilter");
    if (!from || !to || !status) return;
    from.value = state.filters.dateFrom;
    to.value = state.filters.dateTo;
    const current = state.filters.status;
    status.innerHTML = statusOptions().map(option => {
        const label = option === "All" ? "ทั้งหมด / All" : option;
        return `<option value="${option}">${label}</option>`;
    }).join("");
    status.value = statusOptions().includes(current) ? current : "All";
    state.filters.status = status.value;
}

function persistDashboardFilters() {
    localStorage.setItem("dashboardDateFrom", state.filters.dateFrom);
    localStorage.setItem("dashboardDateTo", state.filters.dateTo);
    localStorage.setItem("dashboardStatusFilter", state.filters.status);
}

function applyDashboardFilterInputs(options = {}) {
    state.filters.dateFrom = $("#dashboardDateFrom")?.value || dateOffsetValue(-29);
    state.filters.dateTo = $("#dashboardDateTo")?.value || dateOffsetValue(0);
    state.filters.status = $("#dashboardStatusFilter")?.value || "All";
    if (state.filters.dateFrom > state.filters.dateTo) {
        [state.filters.dateFrom, state.filters.dateTo] = [ state.filters.dateTo, state.filters.dateFrom ];
    }
    persistDashboardFilters();
    renderAll();
    if (!options.silent) toast("อัปเดตตัวกรองแล้ว / Filters updated");
}

// The dashboard page is shared; only Admin/Executive should see it called
// "Executive Dashboard".
const DASHBOARD_TITLE_BY_ROLE = {
    Billing: { breadcrumb: "ภาพรวม / Billing", title: "ภาพรวมงานวางบิล" },
    CS: { breadcrumb: "ภาพรวม / CS", title: "ภาพรวมงาน CS" },
    Team_Transport: { breadcrumb: "ภาพรวม / Transport", title: "ภาพรวมงานขนส่ง" },
    WH3_TeamLeader: { breadcrumb: "ภาพรวม / WH3", title: "ภาพรวมงานคลัง WH3" },
    WH_Staff: { breadcrumb: "ภาพรวม / WH3", title: "ภาพรวมงานคลัง WH3" },
    Terminal: { breadcrumb: "ภาพรวม / Terminal", title: "ภาพรวมงาน Terminal" }
};

function setView(view) {
    if (!pageCopy[view]) return;
    // Do not rely on hidden navigation alone. Role-specific dashboard cards
    // and direct URL changes can otherwise render a page outside the user's
    // workflow (for example CS opening the Cargo form).
    if (isWebAuthenticated()) {
        const user = currentWebUser();
        const allowed = user ? allowedWebViews(user.role) : [];
        if (user && !allowed.includes(view)) {
            view = allowed[0] || "dashboard";
            toast("ไม่มีสิทธิ์เข้าถึงหน้านี้");
        }
    }
    state.currentView = view;
    const currentUrl = new URL(window.location.href);
    if (currentUrl.pathname.endsWith("/legacy/index.html")) {
        currentUrl.searchParams.set("view", view);
        window.history.replaceState(null, "", currentUrl);
    }
    $$("[data-view]").forEach(item => item.classList.toggle("active", item.dataset.view === view || view === "grouping" && item.dataset.view === "admin" && item.classList.contains("nav-item")));
    $$("[data-open-mode]").forEach(button => { const on = button.dataset.openMode === view; button.classList.toggle("active", on); button.setAttribute("aria-pressed", String(on)); });
    $$(".page").forEach(page => page.classList.toggle("active", page.dataset.page === view));
    const roleTitle = view === "dashboard" ? DASHBOARD_TITLE_BY_ROLE[currentWebUser()?.role || ""] : null;
    $("#breadcrumb").textContent = roleTitle?.breadcrumb || pageCopy[view].breadcrumb;
    $("#pageTitle").textContent = roleTitle?.title || pageCopy[view].title;
    applyLanguage();
    if (view === "operations-control") window.OperationsWorkspace?.open(currentWebUser()?.id);
    if (view === "warehouse") renderWarehouseMap();
    if (view === "wh-status") renderWarehouseStatus();
    if (view === "wh-reservations") WarehouseReservationsPage.render();
    if (view === "wh-inbound") WarehouseInboundPage.render();
    if (view === "wh-quality") MeetingWorkflows.quality();
    if (view === "meeting-settings") MeetingWorkflows.settings();
    if (view === "driver-time-log") MeetingWorkflows.driverLog();
    if (view === "fleet-demo") renderFleetDemo();
    if (view === "shipping") window.ShippingEiPage?.render();
    if (view === "load-plan") renderLoadPlan();
    if (view === "outbound-open") renderObOpenPage();
    if (view === "grouping") renderGroupingTabs();
    if (view === "attendance") renderAttendance();
    mountPersonHistory(view);
    if (view === "cs-queue") renderCsQueue();
    if (view === "hr") renderHR();
    if (view === "flight-board") renderFlightBoard();
    if (view === "dock") renderDockBoard();
    if (view === "service") renderServiceBilling();
    if (view === "contacts") loadContacts();
    if (view === "staff") loadPersonnelDirectoryForStaff();
    if (view === "settings") {
        loadSettingsForm();
        loadIntegrationStatus();
        loadTelegramSettings();
    }
    if (view === "mobile" && currentWebUser()?.role === "Billing") showRolePanel("Billing");
    renderLpWidget();
}

function applyRequestedWebView() {
    const requestedView = new URLSearchParams(window.location.search).get("view") || "";
    if (!pageCopy[requestedView]) return;
    const user = currentWebUser();
    if (user && !allowedWebViews(user.role).includes(requestedView)) return;
    setView(requestedView);
}

function findJob(houseNumber = state.selectedHouse) {
    const jobs = state.dashboard?.jobs || [];
    if (!jobs.length) return null;
    if (!houseNumber) return jobs[0];
    return jobs.find(job => job.houseNumber === houseNumber || job.id === houseNumber) || null;
}

function normalizeHouseBarcode(value) {
    const raw = String(value || "").trim();
    const compact = raw.replace(/\s+/g, "");
    // Preserve a known partner/test House verbatim.  Alphanumeric references
    // such as SITUI-20261010-UAT01 must not be shortened to their embedded
    // numeric sequence before calling the shared API.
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
    // The numeric extraction is only valid for a whole AWB/H-AWB scan.
    const houseMatch = compact.match(/^(?:H-?)?(\d{8,12})$/i);
    if (houseMatch?.[1]) return houseMatch[1];
    // Carton labels print House + "+" + carton number (e.g. 4840815431+0004).
    const pieceMatch = compact.match(/^(?:H-?)?(\d{8,12})\+\d{1,4}$/i);
    if (pieceMatch?.[1]) return pieceMatch[1];
    return compact.toUpperCase();
}

function findExactJob(houseNumber) {
    const normalized = normalizeHouseBarcode(houseNumber);
    return state.dashboard?.jobs.find(job => job.houseNumber === normalized || job.houseNumber === houseNumber || job.id === normalized || job.id === houseNumber);
}

function money(value) {
    return Number(value || 0).toLocaleString("th-TH");
}

function addPickupItemRow(values = {}) {
    const list = $("#driverPickupItemRows");
    if (!list) return;
    const row = document.createElement("div");
    row.className = "pickup-item-row";
    row.innerHTML = `\n    <input class="pickup-house" placeholder="House Number" value="${values.houseNumber || ""}">\n    <select class="pickup-destination">\n      <option value="WH3">WH3 (คลัง)</option>\n      <option value="TG">TG Terminal</option>\n      <option value="TGINT">TG Inter Terminal</option>\n      <option value="BFS">BFS Terminal</option>\n    </select>\n    <input class="pickup-carton" placeholder="Carton/ชิ้น" value="${values.carton || ""}">\n    <button class="remove-row" type="button" aria-label="Remove row">×</button>\n  `;
    list.appendChild(row);
    row.querySelector(".pickup-destination").value = values.destination || "WH3";
    row.querySelector(".remove-row").addEventListener("click", () => {
        row.remove();
        syncPickupItemsText();
    });
    row.querySelectorAll("input, select").forEach(input => input.addEventListener("input", syncPickupItemsText));
    syncPickupItemsText();
}

function syncPickupItemsText() {
    const target = $("#driverPickupItems");
    if (!target) return "";
    const rows = pickupRowsFromInputs();
    target.value = rows.map(row => `${row.houseNumber},${row.destination},${row.carton}`).join("\n");
    const endPlace = $("#driverEndPlace");
    if (endPlace) endPlace.value = computedEndPlaceFromRows(rows) || "";
    return target.value;
}

function pickupRowsFromInputs() {
    return $$("#driverPickupItemRows .pickup-item-row").map(row => {
        const houseNumber = row.querySelector(".pickup-house").value.trim();
        const destination = row.querySelector(".pickup-destination").value;
        const carton = row.querySelector(".pickup-carton").value.trim();
        return houseNumber ? {
            houseNumber: houseNumber,
            destination: destination,
            carton: carton
        } : null;
    }).filter(Boolean);
}

function computedEndPlaceFromRows(rows) {
    const destinations = Array.from(new Set(rows.map(row => row.destination).filter(Boolean)));
    if (!destinations.length) return "";
    return destinations.length === 1 ? destinations[0] : destinations.join(" / ");
}

function checkedPickupItems() {
    return $$(".pickup-check:checked").map(input => input.value);
}

function isPickupSpecialOrWd() {
    const caseType = $("#driverPickupCase")?.value || "";
    const customerName = $("#driverCustomerName")?.value || "";
    return caseType === "SpecialMD" || /wd|western digital/i.test(customerName);
}

function pickupHouseNumbers() {
    syncPickupItemsText();
    return Array.from(new Set($("#driverPickupItems").value.split(/\r?\n/).map(line => line.split(",")[0]?.trim()).filter(Boolean)));
}

function validatePickupFlow({requireLoaded: requireLoaded = false} = {}) {
    syncPickupItemsText();
    const missing = [];
    if (!state.pickupStartTime) missing.push("กดเช็คอินก่อนเริ่มงาน");
    if ($$(".pickup-check").length && checkedPickupItems().length < 10) missing.push("ติ๊กตรวจสินค้า 10 รายการให้ครบ");
    if (!$("#driverPickupItems").value.trim()) missing.push("เพิ่ม House/Destination อย่างน้อย 1 งาน");
    if (requireLoaded && !state.cargoLoaded) missing.push("กดโหลดสินค้าขึ้นรถก่อนจบงาน");
    if (missing.length) throw new Error(missing.join(" / "));
}

function clearPickupItemRows() {
    $("#driverPickupItemRows").innerHTML = "";
    syncPickupItemsText();
}

function renderDriverJobSelect() {
    const select = $("#driverJobSelect");
    if (!select || !state.dashboard) return;
    const current = select.value;
    const jobs = operationalJobs();
    select.innerHTML = [ `<option value="">กรอกเอง / Manual form</option>`, ...jobs.map(job => `<option value="${job.houseNumber}">${job.houseNumber} · ${job.customerName}</option>`) ].join("");
    select.value = current && jobs.some(job => job.houseNumber === current) ? current : "";
    applyDriverJob(select.value);
}

function applyDriverJob(houseNumber) {
    const today = (new Date).toISOString().slice(0, 10);
    $("#driverPickupDate").value ||= today;
    if (!houseNumber) {
        state.cargoLoaded = false;
        $("#loadCargoBtn")?.classList.remove("loaded");
        if ($("#loadCargoBtn")) $("#loadCargoBtn").textContent = "โหลดสินค้าขึ้นรถ / Load Cargo";
        $("#driverHouse").value = "";
        $("#driverPickupCase").value = "GeneralManual";
        $("#driverCustomerName").readOnly = false;
        $("#driverStartPlace").readOnly = false;
        $("#driverVehiclePlate").readOnly = false;
        return;
    }
    const job = findJob(houseNumber);
    if (!job) return;
    state.pickupStartTime = job.checkInAt || state.pickupStartTime;
    state.cargoLoaded = Boolean(job.loadedAt || job.status === "CargoLoaded" || job.status === "Delivered");
    $("#loadCargoBtn")?.classList.toggle("loaded", state.cargoLoaded);
    if ($("#loadCargoBtn")) $("#loadCargoBtn").textContent = state.cargoLoaded ? "โหลดขึ้นรถแล้ว / Cargo loaded" : "โหลดสินค้าขึ้นรถ / Load Cargo";
    $("#driverHouse").value = job.houseNumber;
    $("#driverPickupCase").value = job.pickupCase || (job.customerName?.toLowerCase().includes("wd") ? "SpecialMD" : "GeneralManual");
    $("#driverPickupDate").value = job.pickupDate || today;
    $("#driverCustomerName").value = job.customerName || "";
    $("#driverVehiclePlate").value = job.vehiclePlate || "";
    $("#driverStartPlace").value = job.pickupLocation || job.startPlace || "";
    $("#driverPieceCount").value = job.pieceCount || "";
    $("#driverPackageType").value = job.packageType || "Carton";
    $("#driverEndPlace").value = "";
    const locked = Boolean(job.adminPrepared || job.cargoFormMode === "AdminPrepared");
    $("#driverCustomerName").readOnly = locked;
    $("#driverStartPlace").readOnly = locked;
    $("#driverVehiclePlate").readOnly = locked;
    clearPickupItemRows();
    const rows = Array.isArray(job.pickupItems) && job.pickupItems.length ? job.pickupItems : [ {
        houseNumber: job.houseNumber,
        destination: job.destination || job.routeType || "WH3",
        carton: job.pieceCount || ""
    } ];
    rows.forEach(row => addPickupItemRow(row));
    $("#driverEndPlace").value = computedEndPlaceFromRows(pickupRowsFromInputs()) || "";
}

function primaryHouseNumber() {
    const selected = $("#driverJobSelect").value;
    if (selected) return selected;
    syncPickupItemsText();
    const firstRow = $("#driverPickupItems").value.split(/\r?\n/).find(Boolean);
    return firstRow ? firstRow.split(",")[0].trim() : "";
}

function parsePickupLines(text) {
    return String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
        const [house, dest, carton, pickupDate, route, booking, invoiceNo, contact, tel] = line.split(",").map(cell => cell.trim());
        return {
            house: house,
            houseNumber: house,
            dest: dest,
            destination: dest,
            carton: carton,
            pickupDate: pickupDate,
            route: route,
            booking: booking,
            bookingNo: booking,
            invoiceNo: invoiceNo,
            invoice: invoiceNo,
            contact: contact,
            tel: tel
        };
    });
}

function adminPickupRows() {
    syncAdminPickupRowsText();
    const inputRows = typeof adminRowsFromInputs === "function" ? adminRowsFromInputs() : [];
    return parsePickupLines($("#adminPickupItems").value).map((row, i) => {
        if (inputRows[i]?.driverId && inputRows[i].houseNumber === row.houseNumber) row = { ...row, driverId: inputRows[i].driverId };
        const job = (state.dashboard?.jobs || []).find(job => job.houseNumber === row.houseNumber);
        if (!job) return row;
        return {...row, invoiceNo:job.csInvoiceNo || job.invoiceNo || row.invoiceNo || "",
            contact:job.csContactName || job.contactPerson || job.contact || row.contact || "",
            tel:job.csContactPhone || job.pickupPhone || job.tel || row.tel || "",
            dest:job.destAirport || row.dest || "", booking:job.booking || row.booking || ""};
    });
}

// Row driver: "" follows the batch driver; another driver splits that House
// onto their own truck and round (one company, several trucks).
function adminRowDriverOptions(selected = "") {
    return `<option value="">ใช้คนขับหลักของชุด</option>` + driverUsers().map(user =>
        `<option value="${escapeAttr(user.id)}" ${user.id === selected ? "selected" : ""}>${escapeAttr(user.name || user.id)}${user.vehiclePlate ? " · " + escapeAttr(user.vehiclePlate) : ""}</option>`).join("");
}

function escapeAttr(value) {
    return String(value || "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function addAdminPickupRow(values = {}) {
    const list = $("#adminPickupItemRows");
    if (!list) return;
    const row = document.createElement("div");
    row.className = "admin-job-row";
    row.innerHTML = `\n    <input class="admin-row-house" placeholder="House Number" value="${escapeAttr(values.houseNumber || values.house)}">\n    <select class="admin-row-destination">\n      <option value="WH3">WH3 (คลัง)</option>\n      <option value="TG">TG Terminal</option>\n      <option value="TGINT">TG Inter Terminal</option>\n      <option value="BFS">BFS Terminal</option>\n    </select>\n    <input class="admin-row-carton" placeholder="Carton" value="${escapeAttr(values.carton)}">\n    <input class="admin-row-date" type="date" value="${escapeAttr(values.pickupDate || $("#adminPickupDate")?.value)}">\n    <button class="edit-admin-row" type="button">แก้ไข</button>\n    <button class="remove-admin-row" type="button" aria-label="Remove row">×</button>\n    <select class="admin-row-driver" aria-label="คนขับของ House นี้">${adminRowDriverOptions(values.driverId)}</select>\n  `;
    list.appendChild(row);
    // Show the units CS set on this House under the row (display only).
    const units = document.createElement("small");
    units.className = "admin-row-units";
    const showUnits = () => { const label = houseUnitsLabel(row.querySelector(".admin-row-house").value.trim()); units.textContent = label ? "หน่วย: " + label : ""; units.hidden = !label; };
    row.appendChild(units);
    showUnits();
    row.querySelector(".admin-row-house").addEventListener("input", showUnits);
    row.querySelector(".admin-row-destination").value = values.destination || $("#adminDestination")?.value || "WH3";
    row.querySelector(".edit-admin-row").addEventListener("click", () => openAdminRowModal(row));
    row.querySelector(".remove-admin-row").addEventListener("click", () => {
        row.remove();
        syncAdminPickupRowsText();
        updateAdminBatchSummary();
        renderCargoPreview();
    });
    row.querySelectorAll("input, select").forEach(input => input.addEventListener("input", () => {
        syncAdminPickupRowsText();
        updateAdminBatchSummary();
        renderCargoPreview();
    }));
    syncAdminPickupRowsText();
    updateAdminBatchSummary();
}

function adminRowValuesFromElement(row) {
    return {
        houseNumber: row?.querySelector(".admin-row-house")?.value.trim() || "",
        destination: row?.querySelector(".admin-row-destination")?.value || $("#adminDestination")?.value || "WH3",
        carton: row?.querySelector(".admin-row-carton")?.value.trim() || "",
        pickupDate: row?.querySelector(".admin-row-date")?.value || $("#adminPickupDate")?.value || ""
    };
}

function setAdminRowValues(row, values) {
    row.querySelector(".admin-row-house").value = values.houseNumber || "";
    row.querySelector(".admin-row-destination").value = values.destination || "WH3";
    row.querySelector(".admin-row-carton").value = values.carton || "";
    row.querySelector(".admin-row-date").value = values.pickupDate || "";
}

function currentAdminRowModalValues() {
    return {
        houseNumber: $("#rowModalHouse")?.value.trim() || "",
        destination: $("#rowModalDestination")?.value || "WH3",
        carton: $("#rowModalCarton")?.value.trim() || "",
        pickupDate: $("#rowModalPickupDate")?.value || $("#adminPickupDate")?.value || ""
    };
}

function renderAdminRowModalPreview() {
    const preview = $("#rowModalPreview");
    if (!preview) return;
    const row = currentAdminRowModalValues();
    preview.innerHTML = cargoSheetHtml({
        ...adminCargoData(),
        rows: [ {
            houseNumber: row.houseNumber || "House Number",
            house: row.houseNumber || "House Number",
            destination: row.destination,
            carton: row.carton,
            pickupDate: row.pickupDate
        } ]
    });
}

function openAdminRowModal(row = null) {
    const modal = $("#adminRowModal");
    if (!modal) return;
    state.editingAdminRow = row || null;
    const values = row ? adminRowValuesFromElement(row) : {
        houseNumber: "",
        destination: $("#adminDestination")?.value || "WH3",
        carton: $("#adminPieceCount")?.value || "",
        pickupDate: $("#adminPickupDate")?.value || ""
    };
    $("#adminRowModalTitle").textContent = row ? "แก้ไขรายการ House" : "เพิ่มรายการ House";
    $("#rowModalHouse").value = values.houseNumber || "";
    $("#rowModalDestination").value = values.destination || "WH3";
    $("#rowModalCarton").value = values.carton || "";
    $("#rowModalPickupDate").value = values.pickupDate || "";
    renderAdminRowModalPreview();
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    $("#rowModalHouse").focus();
}

function closeAdminRowModal() {
    const modal = $("#adminRowModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    state.editingAdminRow = null;
}

function saveAdminRowModal() {
    const values = currentAdminRowModalValues();
    if (!values.houseNumber) {
        toast("กรุณากรอก House Number ก่อนบันทึก");
        $("#rowModalHouse")?.focus();
        return;
    }
    if (state.editingAdminRow) {
        setAdminRowValues(state.editingAdminRow, values);
    } else {
        addAdminPickupRow(values);
    }
    syncAdminPickupRowsText();
    updateAdminBatchSummary();
    renderCargoPreview();
    closeAdminRowModal();
    toast("บันทึกรายการ House แล้ว");
}

function adminRowsFromInputs() {
    return $$("#adminPickupItemRows .admin-job-row").map(row => {
        const house = row.querySelector(".admin-row-house").value.trim();
        const destination = row.querySelector(".admin-row-destination").value;
        const carton = row.querySelector(".admin-row-carton").value.trim();
        const pickupDate = row.querySelector(".admin-row-date").value;
        const driverId = row.querySelector(".admin-row-driver")?.value || "";
        return house ? {
            house: house,
            houseNumber: house,
            destination: destination,
            carton: carton,
            pickupDate: pickupDate,
            driverId: driverId
        } : null;
    }).filter(Boolean);
}

function syncAdminPickupRowsText() {
    const target = $("#adminPickupItems");
    if (!target) return "";
    const rows = adminRowsFromInputs();
    target.value = rows.map(row => `${row.houseNumber},${row.destination},${row.carton},${row.pickupDate || ""}`).join("\n");
    return target.value;
}

function applyAdminPickupDateToRows() {
    const date = $("#adminPickupDate")?.value;
    if (!date) return;
    // The header is the bulk pickup-date control. A row may still be edited
    // individually afterwards; never leave an old Flight date hidden in it.
    $$("#adminPickupItemRows .admin-row-date").forEach(input => { input.value = date; });
    syncAdminPickupRowsText();
}

function setAdminPickupRows(rows = []) {
    const list = $("#adminPickupItemRows");
    if (!list) return;
    list.innerHTML = "";
    const normalized = rows.length ? rows : [ {
        houseNumber: $("#adminHouse")?.value || "",
        destination: $("#adminDestination")?.value || "WH3",
        carton: $("#adminPieceCount")?.value || "",
        pickupDate: $("#adminPickupDate")?.value || ""
    } ];
    normalized.forEach(row => addAdminPickupRow(row));
    syncAdminPickupRowsText();
    updateAdminBatchSummary();
}

function cargoSheetHtmlLegacy(data) {
    const previewRows = data.rows?.length ? data.rows : [ {
        house: data.houseNumber,
        destination: data.destination,
        carton: data.pieceCount
    } ];
    return `\n    <div class="cargo-sheet">\n      <header class="cargo-sheet-head">\n        <div>\n          <strong>Expeditors (Thailand) Ltd.</strong>\n          <small>Warehouse Office / Air Export Department</small>\n        </div>\n        <h3>CARGO PICKUP FORM</h3>\n      </header>\n      <div class="cargo-grid">\n        <div><span>Pickup Date</span><b>${data.pickupDate || "-"}</b></div>\n        <div><span>Pickup Time</span><b>${data.pickupTime || "Auto"}</b></div>\n        <div><span>Shipper</span><b>${data.customer || "-"}</b></div>\n        <div><span>Place Loading</span><b>${data.pickupLocation || "-"}</b></div>\n        <div><span>Driver's Name</span><b>${data.driverName || "-"}</b></div>\n        <div><span>Truck License</span><b>${data.vehiclePlate || "-"}</b></div>\n        <div><span>Package Type</span><b>${data.packageType || "-"}</b></div>\n      </div>\n      <table class="cargo-table">\n        <thead>\n          <tr>\n            <th>HAWB / House</th>\n            <th>Destination</th>\n            <th>Total Carton</th>\n            <th>Pickup Date</th>\n            <th>Route</th>\n          </tr>\n        </thead>\n        <tbody>\n          ${previewRows.map(row => `\n            <tr>\n              <td>${row.house || row.houseNumber || "-"}</td>\n              <td>${row.destination || data.destination || "-"}</td>\n              <td>${row.carton || data.pieceCount || "-"}</td>\n              <td>${row.pickupDate || data.pickupDate || "-"}</td>\n              <td>${row.destination || data.destination || "-"}</td>\n            </tr>\n          `).join("")}\n        </tbody>\n      </table>\n      <div class="cargo-checks">\n        <span>□ Carton</span>\n        <span>□ Bundle</span>\n        <span>□ Pallet</span>\n        <span>□ Shipping Document YES</span>\n        <span>□ Airport Checked By</span>\n      </div>\n      <div class="cargo-sign">\n        <div>Released Shipment & Seal by</div>\n        <div>Received by</div>\n        <div>Date / Time</div>\n      </div>\n    <footer>Preview generated from S.C.D.TRANSPORT Admin Form</footer>\n    </div>\n  `;
}

function cargoSheetHtml(data) {
    const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
    const firstValue = (...items) => {
        for (const item of items) {
            if (item !== undefined && item !== null && String(item).trim() !== "") return item;
        }
        return "";
    };
    const normalizeRoute = item => String(item || "").toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9ก-๙]/g, "");
    const rawRows = data.rows?.length ? data.rows : [ {
        house: data.houseNumber,
        houseNumber: data.houseNumber,
        dest: firstValue(data.dest, data.destCity, data.destinationCity, data.destAirport),
        destination: firstValue(data.dest, data.destCity, data.destinationCity, data.destAirport),
        route: firstValue(data.route, data.routeType, data.destination, "WH3"),
        carton: data.pieceCount,
        pickupDate: data.pickupDate,
        booking: firstValue(data.booking, data.bookingNo),
        bookingNo: firstValue(data.booking, data.bookingNo),
        invoiceNo: firstValue(data.invoiceNo, data.invoice),
        invoice: firstValue(data.invoice, data.invoiceNo),
        contact: firstValue(data.contact, data.contactPerson),
        tel: firstValue(data.tel, data.phone, data.pickupPhone)
    } ];
    const visibleRows = rawRows.slice(0, 5);
    const formRows = [ ...visibleRows, ...Array.from({
        length: Math.max(0, 5 - visibleRows.length)
    }, () => ({})) ];
    const primaryRow = visibleRows[0] || {};
    const packageType = String(data.packageType || "").toLowerCase();
    const check = checked => `<span class="cargo-checkbox${checked ? " checked" : ""}">${checked ? "✓" : ""}</span>`;
    const value = item => item ? esc(item) : "&nbsp;";
    const houseValue = row => row.house || row.houseNumber || "";
    const rowCarton = row => row.carton || row.pieceCount || data.pieceCount || "";
    const rowDate = row => row.pickupDate || data.pickupDate || "";
    // Units CS set on each House ("90 CTN / 6 PLT") are shown as they are on the form.
    const unitJob = row => { const house = row.house || row.houseNumber || row.hawb || ""; const job = house && typeof state !== "undefined" ? (state.dashboard?.jobs || []).find(item => item.houseNumber === house) : null; return job && Object.values(job.packageCounts || {}).some(qty => Number(qty) > 0) ? job : null; };
    const unitRows = visibleRows.filter(row => row.house || row.houseNumber || row.hawb);
    const unitJobs = unitRows.map(unitJob).filter(Boolean);
    const allUnits = unitJobs.length && unitJobs.length === unitRows.length;
    const unitSet = new Set(unitJobs.flatMap(job => Object.entries(job.packageCounts || {}).filter(([, qty]) => Number(qty) > 0).map(([unit]) => String(unit).toUpperCase())));
    const hasPackage = name => packageType.includes(name.toLowerCase()) || unitSet.has(({ carton: "CTN", pallet: "PLT", bundle: "BND" })[name.toLowerCase()]);
    const shippingYes = String(data.shippingDocument || "").toUpperCase() === "YES";
    const shippingNo = String(data.shippingDocument || "").toUpperCase() === "NO";
    const tick = checked => `<span class="cargo-chk${checked ? " checked" : ""}">${checked ? "&#10003;" : ""}</span>`;
    const show = item => firstValue(item) ? esc(firstValue(item)) : "&nbsp;";
    const rowHouse = row => firstValue(row.house, row.houseNumber, row.house_number, row.hawb, row.HAWB);
    const rowTotalCarton = row => unitJob(row) ? jobPackingLabel(unitJob(row)) : firstValue(row.carton, row.totalCarton, row.total_carton, row.pieceCount, row.pieces, row.qty, row.QTY, row.amount, data.pieceCount);
    const rowPickupDate = row => firstValue(row.pickupDate, row.pickup_date, row.readyDate, row.READY, data.pickupDate);
    const rowDestCity = row => firstValue(row.dest, row.destCity, row.destinationCity, row.destination_city, row.cityDest, row.airportDest, row.finalDest, row.destAirport, row.DEST, row.destination && ![ "WH3", "TG", "TGINT", "TGINTER", "BFS" ].includes(normalizeRoute(row.destination)) ? row.destination : "", row.flightNo && ![ "TBC" ].includes(row.flightNo) ? row.flightNo : "", data.dest, data.destCity, data.destinationCity, data.destAirport, data.flightNo && ![ "TBC" ].includes(data.flightNo || "") ? data.flightNo : "");
    const rowRouteValue = row => firstValue(row.route, row.routeType, row.route_type, row.terminal, row.destinationRoute, row.destination_route, row.routeDestination, row.route_to_load, row.loadDestination, data.route, data.routeType, data.route_type, data.destination);
    const rowLoadRoute = row => normalizeRoute(rowRouteValue(row) || rowDestCity(row));
    const rowInvoiceNo = row => firstValue(row.invoiceNo, row.invoice_no, row.invoice, row.INVOICE, row["Invoice No."], data.invoiceNo, data.invoice_no, data.invoice);
    const rowBookingNo = row => firstValue(row.booking, row.bookingNo, row.booking_no, row.bookingNumber, row.booking_number, row.BOOKING, data.booking, data.bookingNo, data.booking_no);
    const contactValue = firstValue(data.contact, data.contactPerson, primaryRow.contact, primaryRow.contactName, primaryRow.contact_name, primaryRow.CONTACT_PERSON);
    const telValue = firstValue(data.tel, data.phone, data.pickupPhone, primaryRow.tel, primaryRow.phone, primaryRow.PHONE);
    const customerValue = firstValue(data.customer, primaryRow.customer, primaryRow.customerName, primaryRow.customer_name, primaryRow.PICKUP);
    const pickupPlaceValue = firstValue(data.pickupLocation, primaryRow.pickupLocation, primaryRow.pickup_location, primaryRow.placeLoading, primaryRow.place_loading, primaryRow.Address);
    const totalCartonValue = allUnits ? csPackingSummary(unitJobs) : visibleRows.reduce((sum, row) => sum + (Number(rowTotalCarton(row)) || 0), 0) || firstValue(data.pieceCount, data.amount);
    return `\n    <div class="cargo-sheet cargo-pickup-a4">\n\n      <div class="cargo-letterhead">\n        <div class="cargo-company-block">\n          <strong>Expeditors (Thailand) Ltd.</strong>\n          <small>Head office : 44th Floor, Empire Tower, Park Wing, No. 1 South Sathorn Road,</small>\n          <small>Yannawa, Sathorn, Bangkok 10120, Thailand</small>\n          <small>Warehouse Office : Free Zone, Suvarnabhumi Airport, Samut Prakarn 10540</small>\n          <small>Tel : (66) 2131-2269-72, (66) 2131-2222 ext. 2269-72 Fax : (66) 2670-1037-8</small>\n        </div>\n        <div class="cargo-logo-col"><div class="cargo-logo-text">Expeditors<sup>&#174;</sup></div>${cargoFlightBlock(data, rawRows)}</div>\n      </div>\n\n      <h2 class="cargo-title">CARGO PICKUP FORM</h2>\n\n      <div class="cargo-form-box">\n\n        <table class="cargo-st cargo-top-table">\n          <tbody>\n            <tr>\n              <td style="width:20%"><span>Pickup Date<br><em>(วันที่รับสินค้า)</em></span><b>${show(data.pickupDate)}</b></td>\n              <td style="width:20%"><span>Pickup Time<br><em>(เวลารับสินค้า)</em></span><b>${show(data.pickupTime || "")}</b></td>\n              <td style="width:35%"><span>Contact<br><em>(ติดต่อ)</em></span><b>${show(contactValue)}</b></td>\n              <td style="width:25%"><span>Tel :<br><em>(โทรศัพท์)</em></span><b>${show(telValue)}</b></td>\n            </tr>\n            <tr>\n              <td colspan="2"><span>Shipper<br><em>(ชื่อผู้ส่งออก)</em></span><b>${show(customerValue)}</b></td>\n              <td colspan="2"><span>Place Loading<br><em>(สถานที่รับสินค้า)</em></span><b>${show(pickupPlaceValue)}</b></td>\n            </tr>\n            <tr>\n              <td colspan="2"><span>Driver's Name :<br><em>(ชื่อคนขับรถ)</em></span><b>${show(data.driverName)}</b></td>\n              <td><span>Truck License :<br><em>(ทะเบียนรถ)</em></span><b>${show(data.vehiclePlate)}</b></td>\n              <td><span>Type :<br><em>(ประเภทรถ)</em></span><b>${show(data.vehicleType)}</b></td>\n            </tr>\n          </tbody>\n        </table>\n\n        <table class="cargo-dt cargo-house-top">\n          <tbody>\n            ${formRows.map(row => {
        const hasH = !!rowHouse(row);
        return `\n              <tr>\n                <td style="width:22%"><span>HAWB<br><em>(เฮ้าส์แอร์เวย์บิล)</em></span><b>${show(rowHouse(row))}</b></td>\n                <td style="width:18%"><span>Dest<br><em>(เมืองปลายทาง)</em></span><b>${hasH ? show(rowDestCity(row)) : "&nbsp;"}</b></td>\n                <td style="width:20%"><span>Invoice No.<br><em>(เลขที่อินวอยซ์)</em></span><b>${hasH ? show(rowInvoiceNo(row)) : "&nbsp;"}</b></td>\n                <td style="width:15%"><span>Total Carton<br><em>(จำนวนหีบห่อ)</em></span><b>${hasH ? show(rowTotalCarton(row)) : "&nbsp;"}</b></td>\n                <td style="width:12.5%"><span>Booking<br><em>(จำนวนที่จอง)</em></span><b>${hasH ? show(rowBookingNo(row)) : "&nbsp;"}</b></td>\n                <td style="width:12.5%"><span>Actual<br><em>(จำนวนรับจริง)</em></span><b>&nbsp;</b></td>\n              </tr>`;
    }).join("")}\n          </tbody>\n        </table>\n\n        <table class="cargo-st">\n          <tbody>\n            <tr>\n              <td style="width:80%">\n                <div class="cargo-receive-label">Total Receive From Vendor: <em>(จำนวนหีบห่อของสินค้าหลังผ่านพิธีการตรวจรับสินค้าแล้ว)</em></div>\n                <div class="cargo-receive-checks">\n                  <label>${tick(hasPackage("carton") || hasPackage("กล่อง"))} Carton <em>กล่อง</em></label>\n                  <label>${tick(hasPackage("bundle") || hasPackage("มัด"))} Bundle <em>มัด</em></label>\n                  <label>${tick(hasPackage("pallet") || hasPackage("พาเลท"))} Pallet <em>พาเลท</em></label>\n                </div>\n              </td>\n              <td style="width:20%"><span>Grand Total<br><em>(รวมจำนวนหีบห่อ)</em></span><b>${show(totalCartonValue)}</b></td>\n            </tr>\n          </tbody>\n        </table>\n\n        <table class="cargo-st">\n          <tbody>\n            <tr>\n              <td style="width:25%"><span>Shipping Document<br><em>(เอกสารแนบเครื่อง)</em></span></td>\n              <td style="width:15%;text-align:center">${tick(false)} NO<br><em>(ไม่มี)</em></td>\n              <td style="width:15%;text-align:center">${tick(false)} YES<br><em>(มี)</em></td>\n              <td style="width:25%"><span>Total Envelope<br><em>(จำนวนซองเอกสาร)</em></span></td>\n              <td style="width:20%"><span>Airport Checked By :</span></td>\n            </tr>\n          </tbody>\n        </table>\n\n        <table class="cargo-st cargo-remarks-table">\n          <tbody>\n            <tr>\n              <td class="cargo-remarks-label" style="width:8%">Remarks :</td>\n              <td style="width:92%">\n                <label>${tick(false)} THE EXTERNAL CONDITION OF THE ABOVE PACKAGES IS IN ACCORDANCE TO THE GENERAL STANDARD FOR AIRFREIGHT EXPORT SHIPMENTS.<br>\n                <em class="cargo-th-indent">กล่องสินค้าที่ส่งมอบถูกต้องตามมาตรฐานการส่งออก</em></label>\n                <label>${tick(false)} THE EXTERNAL CONDITION OF THE ABOVE PACKAGES IS NOT IN ACCORDANCE TO THE GENERAL STANDARD FOR AIRFREIGHT EXPORT SHIPMENTS.\n                THERE FOR EXPEDITORS (THAILAND) LTD. REJECTS ANY RESPONSIBILITIES FOR DAMAGES IN TRANSIT OF THE A.M. SHIPMENTS.<br>\n                <em class="cargo-th-indent">มีสินค้าที่ไม่ได้มาตรฐานปะปนอยู่ด้วย และทางบริษัทฯ จะไม่รับผิดชอบหากเกิดการเสียหายระหว่างขนส่ง</em></label>\n                <label>${tick(false)} ALL PACKAGES HAVE BEEN PACKED AND CLOSED/SEALED BY THE SHIPPER AND HAS NOT BEEN CHECKED BY EXPEDITORS REPRESENTATIVE.<br>\n                <em class="cargo-th-indent">โรงงานผู้ส่งออกเป็นผู้จัดการบรรจุและปิดกล่องสินค้าทั้งหมด ตามใบรายการ/ใบอินวอยซ์ ที่ทางโรงงานผู้ส่งออกเป็นผู้ออกเอกสาร โดยทาง บริษัท เอ็กซ์พีดิเตอร์สฯ มิได้ตรวจเช็คภายในกล่องสินค้านั้น</em></label>\n                <label>${tick(false)} OTHERS (PLEASE SPECIFY IN DETAIL): <span class="cargo-line-fill">&nbsp;</span><br>\n                <em class="cargo-th-indent">อื่นๆ โปรดระบุ</em></label>\n              </td>\n            </tr>\n          </tbody>\n        </table>\n\n        <table class="cargo-st">\n          <tbody>\n            <tr>\n              <td style="width:25%"><span>Seal Number<br><em>(ซีล)</em></span></td>\n              <td style="width:25%"><span>Rear door<br><em>ประตูด้านหลัง</em></span></td>\n              <td style="width:25%"><span>Left door<br><em>ประตูด้านซ้าย</em></span></td>\n              <td style="width:25%"><span>Right door<br><em>ประตูด้านขวา</em></span></td>\n            </tr>\n          </tbody>\n        </table>\n\n        <table class="cargo-st cargo-sign-table">\n          <tbody>\n            <tr>\n              <td style="width:70%">Released Shipment &amp; Seal by:<br><em>ผู้ทำการซีลและตรวจปล่อยสินค้าขึ้นรถออกจากโรงงานผู้ส่งสินค้า</em></td>\n              <td style="width:15%"><span>Date<br><em>(วันที่)</em></span></td>\n              <td style="width:15%"><span>Time<br><em>(เวลา)</em></span></td>\n            </tr>\n            <tr>\n              <td>Received by :<br><em>เจ้าหน้าที่ บริษัท เอ็กซ์พีดิเตอร์ส (ประเทศไทย) จำกัด รับมอบสินค้า ณ โรงงาน</em></td>\n              <td><span>Date<br><em>(วันที่)</em></span></td>\n              <td><span>Time<br><em>(เวลา)</em></span></td>\n            </tr>\n          </tbody>\n        </table>\n\n        <div class="cargo-driver-info">\n          <strong>Driver Informations</strong>\n          <div>Start From/<em>ออกจาก</em><span class="dline"></span>Time/<em>เวลา</em><span class="dline short"></span>To/<em>ถึง</em><span class="dline"></span>Time/<em>เวลา</em><span class="dline short"></span></div>\n          <div>Start From/<em>ออกจาก</em><span class="dline"></span>Time/<em>เวลา</em><span class="dline short"></span>To/<em>ถึง</em><span class="dline"></span>Time/<em>เวลา</em><span class="dline short"></span></div>\n        </div>\n\n        <div class="cargo-security-wrap">\n          <div class="cargo-security-main">\n            <div class="cargo-security-top">\n              Container Security Checklist (7 Points Inspection)\n              &nbsp;&nbsp;&nbsp;${tick(data.leftSide)} Left Side\n              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${tick(data.floor)} Floor\n              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${tick(data.doorCheck)} Door - inside and outside\n            </div>\n            <div class="cargo-security-bot">\n              Note :&nbsp;&nbsp;&nbsp;${tick(data.frontWall)} Front Wall\n              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${tick(data.rightSide)} Right Side\n              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${tick(data.ceilingRoof)} Ceiling/Roof\n              &nbsp;&nbsp;&nbsp;&nbsp;${tick(data.outsideUnder)} Outside/Undercarriage\n            </div>\n          </div>\n          <div class="cargo-security-inspector">Inspected by :</div>\n        </div>\n\n        <table class="cargo-dt cargo-house-bottom">\n          <tbody>\n            ${formRows.map(row => {
        const hasHouse = !!rowHouse(row);
        const dest = hasHouse ? rowLoadRoute(row) : "";
        return `<tr>\n                <td style="width:25%"><span>HAWB<br><em>(เฮ้าส์แอร์เวย์บิล)</em></span><b>${show(rowHouse(row))}</b></td>\n                <td style="width:25%"><span>Dest<br><em>(เมืองปลายทาง)</em></span><b>${hasHouse ? show(rowDestCity(row)) : "&nbsp;"}</b></td>\n                <td style="width:35%" class="cargo-route-checks">\n                  ${tick(dest === "TG")} TG &nbsp;&nbsp;\n                  ${tick(dest === "TGINT" || dest === "TGINTER")} TG INT &nbsp;&nbsp;\n                  ${tick(dest === "BFS")} BFS &nbsp;&nbsp;\n                  ${tick(dest === "WH3" || dest === "เข้าคลังWH3")} WH3\n                </td>\n                <td style="width:15%"><span>Total Carton<br><em>(จำนวนหีบห่อ)</em></span><b>${hasHouse ? show(rowTotalCarton(row)) : "&nbsp;"}</b></td>\n              </tr>`;
    }).join("")}\n          </tbody>\n        </table>\n\n      </div>\n\n      <footer class="cargo-footer">\n        <div class="cargo-footer-note">@ ALL ORDER ARE BASED ON OUR STANDARD TRADING CONDITION, A COPY AVAILABLE UPON REQUEST.</div>\n        <div class="cargo-footer-bottom">\n          <span>Document Owner : Air Expeditors, Air Department<br>Source : F:USERCommonLocal Forms &amp; Procedures\formsWarehouse</span>\n          <span>For Expeditors<br>Lastest Revision date : March 05, 2014</span>\n        </div>\n      </footer>\n    </div>\n  `;
}

// Open-job form as four steps, like the group wizard: 1 job, 2 cargo,
// 3 vehicle and driver, 4 flight and confirm. The preview on the right stays live.
const ADMIN_STEP_COUNT = 4;

function adminStepProblem(step) {
    const value = id => String($("#" + id)?.value || "").trim();
    if (step === 1) {
        if (!value("adminHouse")) return "ใส่เลข House หรือเลือกงานจากรายการรอเปิดใบงาน";
        if (!value("adminCustomer")) return "เลือกลูกค้า";
    }
    if (step === 3) {
        if (!value("adminPickupDate")) return "ใส่วันที่รับสินค้า";
        if (!value("adminDriverName")) return "เลือกหรือใส่ชื่อคนขับ";
    }
    return "";
}

function updateAdminStepSummaries() {
    const value = id => String($("#" + id)?.value || "").trim();
    const set = (n, text, fallback) => { const el = $("#adminStepSum" + n); if (el) el.textContent = text || fallback; };
    const rows = typeof adminPickupRows === "function" ? adminPickupRows() : [];
    set(1, [ value("adminHouse"), $("#adminCustomer")?.selectedOptions?.[0]?.textContent?.trim() ].filter(Boolean).join(" · "), "House และลูกค้า");
    const unitJobs = rows.map(row => (state.dashboard?.jobs || []).find(job => job.houseNumber === row.houseNumber)).filter(job => job && Object.values(job.packageCounts || {}).some(qty => Number(qty) > 0));
    const units = unitJobs.length && unitJobs.length === rows.length ? csPackingSummary(unitJobs) : "";
    set(2, [ rows.length > 1 ? `${rows.length} House` : "", units || (value("adminPieceCount") ? `${value("adminPieceCount")} ชิ้น` : "") ].filter(Boolean).join(" · "), "จำนวนและรายการ House");
    const note = $("#adminUnitsNote");
    if (note) { note.hidden = !units; note.innerHTML = units ? `หน่วยจาก CS: <b>${safeHtml(units)}</b>` : ""; }
    set(3, [ value("adminDriverName"), value("adminVehiclePlate"), value("adminVehicleType") ].filter(Boolean).join(" · "), "วันรับ คนขับ ทะเบียน");
    set(4, [ value("adminFlightNo"), value("adminMawb") ? "Master " + value("adminMawb") : "", value("adminFlightTime").replace("T", " ") ].filter(Boolean).join(" · "), "ตรวจแล้วเปิดใบงาน");
    for (let n = 1; n <= ADMIN_STEP_COUNT; n += 1) {
        const tab = $(`[data-admin-step-go="${n}"]`);
        if (tab) tab.classList.toggle("done", n < (state.adminStep || 1) && !adminStepProblem(n));
    }
}

function setAdminStep(step, { force = false } = {}) {
    const current = state.adminStep || 1;
    const target = Math.max(1, Math.min(ADMIN_STEP_COUNT, Number(step) || 1));
    if (!force && target > current) {
        for (let n = current; n < target; n += 1) {
            const problem = adminStepProblem(n);
            if (problem) {
                toast(`ขั้นที่ ${n}: ${problem}`, "warning");
                target !== current && setAdminStep(n, { force: true });
                return;
            }
        }
    }
    state.adminStep = target;
    $$("#adminEditorPanel [data-admin-step]").forEach(section => { section.hidden = Number(section.dataset.adminStep) !== target; });
    $$("#adminSteps [data-admin-step-go]").forEach(tab => {
        const active = Number(tab.dataset.adminStepGo) === target;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    const back = $("#adminStepBack"), next = $("#adminStepNext");
    if (back) back.hidden = target === 1;
    if (next) next.hidden = target === ADMIN_STEP_COUNT;
    updateAdminStepSummaries();
}

function adminCargoData() {
    const rows = adminPickupRows();
    const firstRow = rows[0] || {};
    return {
        houseNumber: $("#adminHouse").value.trim(),
        customer: $("#adminCustomer").selectedOptions[0]?.textContent || "-",
        rows: rows,
        pickupDate: $("#adminPickupDate").value,
        pickupLocation: $("#adminPickupLocation").value,
        driverName: $("#adminDriverName").value,
        vehiclePlate: $("#adminVehiclePlate").value,
        vehicleType: $("#adminVehicleType")?.value || "",
        flightNo: $("#adminFlightNo")?.value.trim() || "",
        mawbNumber: $("#adminMawb")?.value.trim() || "",
        flightTime: $("#adminFlightTime")?.value || "",
        pieceCount: $("#adminPieceCount").value,
        packageType: $("#adminPackageType").value,
        destination: $("#adminDestination").value,
        route: $("#adminDestination").value,
        routeType: $("#adminDestination").value,
        dest: firstRow.dest || firstRow.destination || "",
        booking: firstRow.booking || firstRow.bookingNo || "",
        bookingNo: firstRow.booking || firstRow.bookingNo || "",
        invoiceNo: firstRow.invoiceNo || firstRow.invoice || "",
        contact: firstRow.contact || "",
        tel: firstRow.tel || "",
    };
}

function driverUsers() {
    return (state.users || []).filter(user => user.role === "Driver" && user.status !== "Inactive");
}

function selectedAdminDriver() {
    return driverUsers().find(user => user.id === $("#adminDriverSelect")?.value);
}

function renderAdminDriverOptions() {
    const select = $("#adminDriverSelect");
    if (!select) return;
    const current = select.value;
    const drivers = driverUsers();
    select.innerHTML = drivers.map(driver => `<option value="${driver.id}">${driver.name}${driver.vehiclePlate ? ` / ${driver.vehiclePlate}` : ""}</option>`).join("");
    select.value = drivers.some(driver => driver.id === current) ? current : drivers[0]?.id || "";
    applyAdminDriver(select.value === current);
}

function applyAdminDriver(preserveInputs = false) {
    const driver = selectedAdminDriver();
    if (!driver) return;
    if (preserveInputs !== true || !$("#adminDriverName").value.trim()) $("#adminDriverName").value = driver.name || "";
    if (preserveInputs !== true || !$("#adminVehiclePlate").value.trim()) $("#adminVehiclePlate").value = driver.vehiclePlate || "";
    if (preserveInputs !== true || !$("#adminVehicleType")?.value.trim()) fillAdminVehicleType(driver);
    updateAdminBatchSummary();
    renderCargoPreview();
}

function updateAdminBatchSummary() {
    const el = $("#adminBatchSummary");
    if (!el) return;
    // Driver list can arrive after the rows were drawn.
    if (driverUsers().length) $$("#adminPickupItemRows .admin-row-driver").forEach(select => {
        if (select.options.length <= 1) select.innerHTML = adminRowDriverOptions(select.value);
    });
    const rows = adminPickupRows();
    const count = rows.length || ($("#adminHouse").value.trim() ? 1 : 0);
    const driver = $("#adminDriverName").value.trim() || "-";
    const plate = $("#adminVehiclePlate").value.trim() || "-";
    const dates = Array.from(new Set(rows.map(row => row.pickupDate).filter(Boolean)));
    const dateLabel = dates.length > 1 ? `${dates.length} วัน / days` : dates[0] || $("#adminPickupDate").value || "-";
    const extra = new Set(rows.map(row => row.driverId).filter(id => id && id !== $("#adminDriverSelect")?.value));
    const split = extra.size ? ` · แยกรถเพิ่ม ${extra.size} คัน` : "";
    el.innerHTML = `<strong>Assign batch</strong><span>${count} งาน / jobs -> ${escapeAttr(driver)} / ${escapeAttr(plate)} / ${dateLabel}${split}</span>`;
}

// Vehicle type for a plate: fleet directory first (imported from the SCD sheet),
// then the driver's own record. Plates compare without spaces; a pair like
// "69-0981+71-9905" also matches its head plate.
function vehicleTypeForPlate(plate, driver = null) {
    const key = value => String(value || "").replace(/\s+/g, "").toUpperCase();
    const wanted = key(plate);
    if (wanted) {
        const head = wanted.split("+")[0];
        const hit = (state.fleetPlates || []).find(v => key(v.plate) === wanted || key(v.primaryPlate || v.plate.split("+")[0]) === head);
        if (hit?.vehicleType) return hit.vehicleType;
    }
    if (driver?.vehicleType) return driver.vehicleType;
    const user = wanted ? driverUsers().find(u => key(u.vehiclePlate) === wanted) : null;
    return user?.vehicleType || "";
}

function fillAdminVehicleType(driver = selectedAdminDriver()) {
    const input = $("#adminVehicleType");
    if (!input) return;
    // The fleet list is loaded on first use; the loader fills this field again.
    if (state.fleetPlates === undefined && currentWebUser() && typeof loadWizardFleetPlates === "function") loadWizardFleetPlates();
    input.value = vehicleTypeForPlate($("#adminVehiclePlate")?.value, driver) || "";
}

// "Flight: TG642" + date/time under the logo on the Cargo Pickup Form, once the
// job has a flight. Several Houses on one form list each flight once.
function cargoFlightLabelTime(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text) ? text : toDateTimeInput(text);
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(local);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : "";
}

function cargoFlightBlock(data, rows = []) {
    const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
    const flights = [];
    const add = (no, time) => {
        const flightNo = String(no || "").trim().toUpperCase();
        if (!flightNo || flights.some(f => f.no === flightNo)) return;
        flights.push({ no: flightNo, time: cargoFlightLabelTime(time) });
    };
    add(data.flightNo || data.flightNumber, data.flightTime);
    (rows || []).forEach(row => add(row.flightNo || row.flightNumber, row.flightTime));
    if (!flights.length) return "";
    const shown = flights.slice(0, 3);
    return `<div class="cargo-flight" style="margin-top:1.2mm;text-align:right;font-size:9pt;line-height:1.25;color:#111827">${shown.map(f => `<div><span style="font-size:7pt;color:#4b5563">Flight</span> <b style="font-size:10pt">${esc(f.no)}</b>${f.time ? `<br><span style="font-size:8pt">${esc(f.time)}</span>` : ""}</div>`).join("")}${flights.length > shown.length ? `<div style="font-size:7pt">+${flights.length - shown.length} flight</div>` : ""}</div>`;
}

function jobCargoData(job) {
    const rows = Array.isArray(job.pickupItems) && job.pickupItems.length ? job.pickupItems : [ {
        houseNumber: job.houseNumber,
        dest: job.destAirport || job.destinationCity || "",
        destination: job.destAirport || job.destinationCity || "",
        route: job.routeType || job.destination || "WH3",
        routeType: job.routeType || job.destination || "WH3",
        carton: job.pieceCount || "",
        pickupDate: job.pickupDate || toDateInput(job.flightTime),
        booking: job.booking || job.bookingNo || "",
        invoiceNo: (job.csInvoiceNo || job.invoiceNo) || "",
        contact: (job.csContactName || job.contactPerson || job.contact) || "",
        tel: (job.csContactPhone || job.pickupPhone || job.tel) || ""
    } ];
    return {
        houseNumber: job.houseNumber,
        customer: job.customerName,
        rows: rows,
        pickupDate: job.pickupDate || toDateInput(job.flightTime),
        pickupTime: job.pickupTime || (job.readyTime ? new Date(job.readyTime).toLocaleTimeString("th-TH", {
            hour: "2-digit",
            minute: "2-digit"
        }) : ""),
        pickupLocation: job.pickupLocation,
        contact: (job.csContactName || job.contactPerson || job.contact),
        tel: (job.csContactPhone || job.pickupPhone || job.tel),
        booking: job.booking || job.bookingNo,
        invoiceNo: (job.csInvoiceNo || job.invoiceNo),
        driverName: job.driverName,
        vehiclePlate: job.vehiclePlate,
        vehicleType: job.vehicleType || vehicleTypeForPlate(job.vehiclePlate),
        flightNo: job.flightNo || "",
        flightTime: job.flightTime || "",
        pieceCount: job.pieceCount,
        packageType: job.packageType || "Carton",
        dest: job.destAirport || job.destinationCity || "",
        route: job.routeType || job.destination || "WH3",
        destination: job.routeType || job.destination || "WH3",
    };
}

const CARGO_FORM_W = Math.round(210 * 96 / 25.4);

const CARGO_FORM_H = Math.round(297 * 96 / 25.4);

const HOUSES_PER_PAGE = 5;

let _lastCargoHtml = "";

function getCargoFitZoom() {
    const container = $("#cargoPreview");
    if (!container) return .65;
    const w = (container.clientWidth || 560) - 28;
    return Math.min(1, Math.max(.25, w / CARGO_FORM_W));
}

function renderCargoPreview() {
    syncAdminPickupRowsText();
    if (typeof updateAdminStepSummaries === "function") updateAdminStepSummaries();
    _lastCargoHtml = cargoSheetHtml(adminCargoData());
    applyCargoZoom(state.cargoPreviewZoom ?? getCargoFitZoom());
}

function applyCargoZoom(zoom) {
    state.cargoPreviewZoom = zoom;
    const container = $("#cargoPreview");
    if (!container || !_lastCargoHtml) return;
    const scaledW = Math.ceil(CARGO_FORM_W * zoom);
    const scaledH = Math.ceil(CARGO_FORM_H * zoom);
    container.innerHTML = `\n    <div style="width:${scaledW}px;height:${scaledH}px;overflow:hidden;\n                border-radius:4px;box-shadow:0 6px 20px rgba(0,0,0,.18);flex-shrink:0;">\n      <div id="cargoScaleWrap" style="transform:scale(${zoom});transform-origin:top left;\n                width:${CARGO_FORM_W}px;height:${CARGO_FORM_H}px;">\n        ${_lastCargoHtml}\n      </div>\n    </div>`;
    const label = $("#cargoZoomLabel");
    if (label) label.textContent = Math.round(zoom * 100) + "%";
}

// Save-as-PDF takes its file name from the page title: name it by House and Master,
// e.g. "Cargo_4840816075_312-93482211" or "CTF_4840816075+3_312-93482211+1".
function printFileTitle(prefix, houses) {
    const jobs = state.dashboard?.jobs || [];
    const list = [...new Set((houses || []).map(h => String(h || "").trim()).filter(Boolean))];
    const masters = [...new Set(list.map(h => {
        const job = jobs.find(j => j.houseNumber === h || j.hawbNumber === h || j.onhandNumber === h);
        return String(job?.mawbNumber || job?.masterNumber || "").trim();
    }).filter(Boolean))];
    const part = (items) => items.length > 1 ? `${items[0]}+${items.length - 1}` : (items[0] || "");
    return [prefix, part(list), part(masters)].filter(Boolean).join("_").replace(/[\\/:*?"<>|\s]+/g, "-");
}

// Chrome's Save-as-PDF names the file after the top page's title too, so set it while the dialog is open.
function withPrintTitle(title, print) {
    const previous = document.title;
    document.title = title;
    try { print(); } finally { window.setTimeout(() => { document.title = previous; }, 1500); }
}

function printCargoOnly() {
    syncAdminPickupRowsText();
    const content = _lastCargoHtml || cargoSheetHtml(adminCargoData());
    const fileTitle = printFileTitle("Cargo", adminCargoData().rows.map(row => row.houseNumber));
    const frame = document.createElement("iframe");
    frame.title = "Cargo Pickup Form Print";
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(`<!doctype html>\n    <html lang="th">\n      <head>\n        <meta charset="utf-8">\n        <title>${safeHtml(fileTitle)}</title>\n        <style>\n          @page { size: A4 portrait; margin: 0; }\n          * { box-sizing: border-box; }\n          html, body { margin: 0; padding: 0; background: #fff; color: #111827; font-family: Arial, "Kanit", sans-serif; font-size: 7.6pt; line-height: 1.12; }\n          .cargo-pickup-a4 { width: 210mm; height: 297mm; margin: 0 auto; padding: 5.5mm 6.5mm; border: 0; background: #fffef9; overflow: hidden; page-break-inside: avoid; }\n          .cargo-letterhead { display: grid; grid-template-columns: 1fr auto; gap: 8mm; align-items: start; min-height: 15mm; }\n          .cargo-company-block strong, .cargo-company-block small { display: block; }\n          .cargo-company-block strong { font-size: 8.2pt; font-weight: 600; }\n          .cargo-company-block small { font-size: 5.7pt; line-height: 1.08; }\n          .cargo-logo-text { font-size: 18pt; margin-top: 1mm; }\n          .cargo-title { margin: 0 0 1.2mm; text-align: center; font-size: 9.3pt; text-decoration: underline; font-weight: 600; }\n          .cargo-pickup-a4 span, .cargo-pickup-a4 em { color: #374151; font-size: 6.2pt; font-style: normal; }\n          .cargo-pickup-a4 b, .cargo-pickup-a4 strong { font-weight: 600; }\n          .cargo-form-box { border: .35mm solid #111827; border-bottom: none; }\n          .cargo-st { width: 100%; border-collapse: collapse; table-layout: fixed; }\n          .cargo-st td { border-right: .35mm solid #111827; border-bottom: .35mm solid #111827; padding: .8mm 1.2mm; vertical-align: top; }\n          .cargo-st td:last-child { border-right: none; }\n          .cargo-dt { width: 100%; border-collapse: collapse; table-layout: fixed; }\n          .cargo-dt td { border-right: .3mm dashed #4b5563; border-bottom: .3mm dashed #4b5563; padding: .7mm 1.2mm; vertical-align: top; }\n          .cargo-dt td:last-child { border-right: none; }\n          .cargo-dt tr:last-child td { border-bottom: .35mm solid #111827; }\n          .cargo-top-table td { height: 9.5mm; }\n          .cargo-house-top td { height: 8mm; }\n          .cargo-sign-table td { height: 8mm; }\n          .cargo-house-bottom td { height: 6.5mm; }\n          .cargo-chk { display: inline-grid; place-items: center; width: 2.5mm; height: 2.5mm; border: .3mm solid #111827; font-size: 5.5pt; line-height: 1; vertical-align: -.4mm; margin-right: .4mm; }\n          .cargo-receive-label { margin-bottom: .5mm; }\n          .cargo-receive-checks { display: flex; gap: 3.5mm; margin-top: .4mm; align-items: center; }\n          .cargo-receive-checks label { display: flex; align-items: center; gap: .4mm; margin: 0; }\n          .cargo-remarks-table td { padding: .7mm 1mm; }\n          .cargo-remarks-label { vertical-align: top !important; white-space: nowrap; font-weight: 500; }\n          .cargo-remarks-table label { display: block; margin-bottom: .8mm; line-height: 1.1; }\n          .cargo-th-indent { margin-left: 3.5mm; }\n          .cargo-line-fill { display: inline-block; width: 65mm; border-bottom: .25mm solid #111827; vertical-align: bottom; }\n          .cargo-driver-info { padding: .7mm 1.2mm; border-bottom: .35mm solid #111827; min-height: 9mm; }\n          .cargo-driver-info strong { display: block; margin-bottom: .5mm; }\n          .cargo-driver-info div { display: flex; align-items: flex-end; gap: .8mm; border-bottom: .25mm dashed #4b5563; min-height: 3.8mm; padding-bottom: .3mm; margin-bottom: .4mm; }\n          .cargo-driver-info .dline { flex: 1; border-bottom: .3mm dotted #374151; display: inline-block; }\n          .cargo-driver-info .dline.short { flex: 0 0 13mm; }\n          .cargo-security-wrap { display: flex; border-bottom: .35mm solid #111827; min-height: 9mm; }\n          .cargo-security-main { flex: 1; border-right: .35mm solid #111827; }\n          .cargo-security-top { padding: .6mm 1.2mm; border-bottom: .25mm dashed #4b5563; min-height: 4mm; }\n          .cargo-security-bot { padding: .6mm 1.2mm; min-height: 4mm; }\n          .cargo-security-inspector { width: 28mm; padding: .6mm 1mm; }\n          .cargo-route-checks { vertical-align: middle !important; }\n          .cargo-footer { margin-top: .8mm; font-size: 5.6pt; }\n          .cargo-footer-note { text-align: center; margin-bottom: .5mm; font-size: 6pt; }\n          .cargo-footer-bottom { display: flex; justify-content: space-between; }\n        </style>\n      </head>\n      <body>${content}</body>\n    </html>`);
    doc.close();
    window.setTimeout(() => {
        frame.contentWindow.focus();
        withPrintTitle(fileTitle, () => frame.contentWindow.print());
        window.setTimeout(() => frame.remove(), 1e3);
    }, 200);
}

function printMultipleCargoForms(htmlArray, houses = []) {
    if (!htmlArray?.length) return;
    const fileTitle = printFileTitle("Cargo", houses);
    const frame = document.createElement("iframe");
    frame.title = "Cargo Pickup Form Print";
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    const css = `@page{size:A4 portrait;margin:0;}*{box-sizing:border-box;}html,body{margin:0;padding:0;background:#fff;color:#111827;font-family:Arial,"Kanit",sans-serif;font-size:7.6pt;line-height:1.12;}.cargo-pickup-a4{width:210mm;height:297mm;margin:0 auto;padding:5.5mm 6.5mm;border:0;background:#fffef9;overflow:hidden;page-break-after:always;}.cargo-pickup-a4:last-child{page-break-after:auto;}.cargo-letterhead{display:grid;grid-template-columns:1fr auto;gap:8mm;align-items:start;min-height:15mm;}.cargo-company-block strong,.cargo-company-block small{display:block;}.cargo-company-block strong{font-size:8.2pt;font-weight:600;}.cargo-company-block small{font-size:5.7pt;line-height:1.08;}.cargo-logo-text{font-size:18pt;margin-top:1mm;}.cargo-title{margin:0 0 1.2mm;text-align:center;font-size:9.3pt;text-decoration:underline;font-weight:600;}.cargo-pickup-a4 span,.cargo-pickup-a4 em{color:#374151;font-size:6.2pt;font-style:normal;}.cargo-pickup-a4 b,.cargo-pickup-a4 strong{font-weight:600;}.cargo-form-box{border:.35mm solid #111827;border-bottom:none;}.cargo-st{width:100%;border-collapse:collapse;table-layout:fixed;}.cargo-st td{border-right:.35mm solid #111827;border-bottom:.35mm solid #111827;padding:.8mm 1.2mm;vertical-align:top;}.cargo-st td:last-child{border-right:none;}.cargo-dt{width:100%;border-collapse:collapse;table-layout:fixed;}.cargo-dt td{border-right:.3mm dashed #4b5563;border-bottom:.3mm dashed #4b5563;padding:.7mm 1.2mm;vertical-align:top;}.cargo-dt td:last-child{border-right:none;}.cargo-dt tr:last-child td{border-bottom:.35mm solid #111827;}.cargo-top-table td{height:9.5mm;}.cargo-house-top td{height:8mm;}.cargo-sign-table td{height:8mm;}.cargo-house-bottom td{height:6.5mm;}.cargo-chk{display:inline-grid;place-items:center;width:2.5mm;height:2.5mm;border:.3mm solid #111827;font-size:5.5pt;line-height:1;vertical-align:-.4mm;margin-right:.4mm;}.cargo-receive-label{margin-bottom:.5mm;}.cargo-receive-checks{display:flex;gap:3.5mm;margin-top:.4mm;align-items:center;}.cargo-receive-checks label{display:flex;align-items:center;gap:.4mm;margin:0;}.cargo-remarks-table td{padding:.7mm 1mm;}.cargo-remarks-label{vertical-align:top!important;white-space:nowrap;font-weight:500;}.cargo-remarks-table label{display:block;margin-bottom:.8mm;line-height:1.1;}.cargo-th-indent{margin-left:3.5mm;}.cargo-line-fill{display:inline-block;width:65mm;border-bottom:.25mm solid #111827;vertical-align:bottom;}.cargo-driver-info{padding:.7mm 1.2mm;border-bottom:.35mm solid #111827;min-height:9mm;}.cargo-driver-info strong{display:block;margin-bottom:.5mm;}.cargo-driver-info div{display:flex;align-items:flex-end;gap:.8mm;border-bottom:.25mm dashed #4b5563;min-height:3.8mm;padding-bottom:.3mm;margin-bottom:.4mm;}.cargo-driver-info .dline{flex:1;border-bottom:.3mm dotted #374151;display:inline-block;}.cargo-driver-info .dline.short{flex:0 0 13mm;}.cargo-security-wrap{display:flex;border-bottom:.35mm solid #111827;min-height:9mm;}.cargo-security-main{flex:1;border-right:.35mm solid #111827;}.cargo-security-top{padding:.6mm 1.2mm;border-bottom:.25mm dashed #4b5563;min-height:4mm;}.cargo-security-bot{padding:.6mm 1.2mm;min-height:4mm;}.cargo-security-inspector{width:28mm;padding:.6mm 1mm;}.cargo-route-checks{vertical-align:middle!important;}.cargo-footer{margin-top:.8mm;font-size:5.6pt;}.cargo-footer-note{text-align:center;margin-bottom:.5mm;font-size:6pt;}.cargo-footer-bottom{display:flex;justify-content:space-between;}`;
    doc.open();
    doc.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${safeHtml(fileTitle)}</title><style>${css}</style></head><body>${htmlArray.join("")}</body></html>`);
    doc.close();
    window.setTimeout(() => {
        frame.contentWindow.focus();
        withPrintTitle(fileTitle, () => frame.contentWindow.print());
        window.setTimeout(() => frame.remove(), 1e3);
    }, 200);
}

function transferHouseNumbers() {
    const values = transferSelectedTextNumbers();
    const current = normalizeHouseBarcode($("#terminalHouse")?.value || "");
    return [ ...new Set(values.length ? values : [ current ].filter(Boolean)) ];
}

function transferSelectedTextNumbers() {
    return String($("#transferHouseList")?.value || "").split(/[\n,]+/).map(normalizeHouseBarcode).filter(Boolean);
}

function transferJobs() {
    return transferHouseNumbers().map(findExactJob).filter(Boolean);
}

function transferSheetHtml() {
    return buildCtfPreviewHtml({
        rows:transferHouseNumbers().map(houseNumber=>({houseNumber})), jobs:state.dashboard?.jobs || [],
        date:$("#transferDate")?.value, time:$("#transferTime")?.value, from:$("#transferFrom")?.value,
        tmo:$("#transferTo")?.value, driver:$("#transferDriver")?.value, plate:$("#transferPlate")?.value,
        velType:$("#transferVehicleType")?.value, relBy:$("#transferReleaseBy")?.value
    });
}

function validateTransferSelection(action) {
    const houses = transferHouseNumbers();
    if (!houses.length) throw new Error("กรุณาระบุเลข House อย่างน้อย 1 งาน");
    const selectedJobs = houses.map(house => {
        const job = findExactJob(house);
        if (!job) throw new Error(`ไม่พบ House ${house} กรุณาตรวจทั้งชุดก่อนบันทึก`);
        return job;
    });
    for (const job of selectedJobs) {
        if (action === "return") {
            if (!job.cargoTransferIssuedAt) throw new Error(`House ${job.houseNumber} ยังไม่ออก Cargo Transfer`);
        } else {
            if (!job.csConfirmed) throw new Error(`House ${job.houseNumber} ยังรอ CS ยืนยัน`);
            if (!InboundReceipts.house(job).complete) throw new Error(`House ${job.houseNumber} ยังไม่ยืนยันยอดรับจริงครบทุกหน่วยที่ WH3`);
        }
    }
    return { houses, selectedJobs };
}

function renderTransferPreview() {
    const preview = $("#cargoTransferPreview");
    if (preview) preview.innerHTML = transferSheetHtml();
}

function openCtfPrint(html, title = "") {
    const ticket=crypto.randomUUID();
    for(let i=sessionStorage.length-1;i>=0;i--) {
        const key=sessionStorage.key(i);
        if(key.startsWith("scdCtfPrint-")) {
            try { if(Date.now()-JSON.parse(sessionStorage.getItem(key)).at>1800000)sessionStorage.removeItem(key); } catch { sessionStorage.removeItem(key); }
        }
    }
    sessionStorage.setItem("scdCtfPrint-"+ticket,JSON.stringify({at:Date.now(),html,title}));
    const win=window.open("cargo-transfer-print.html?ticket="+ticket,"_blank");
    if(!win)toast("กรุณาอนุญาตหน้าต่างใหม่เพื่อเปิดหน้าพิมพ์", "error");
}

function printTransferOnly() {
    if(!transferHouseNumbers().length)return toast("กรุณาเลือก House ก่อนพิมพ์", "error");
    openCtfPrint(transferSheetHtml());
}

function pickupItemsToText(job) {
    const rows = Array.isArray(job.pickupItems) && job.pickupItems.length ? job.pickupItems : [ {
        houseNumber: job.houseNumber,
        destination: job.destination || job.routeType || job.destAirport || "WH3",
        carton: job.pieceCount || ""
    } ];
    return rows.map(row => `${row.houseNumber || row.house || job.houseNumber},${row.destination || job.destination || "WH3"},${row.carton || job.pieceCount || ""},${row.pickupDate || job.pickupDate || ""}`).join("\n");
}

function toDateInput(value) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const part = type => parts.find(item => item.type === type).value;
    return `${part("year")}-${part("month")}-${part("day")}`;
}

function toDateTimeInput(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 6e4);
    return local.toISOString().slice(0, 16);
}

function fillAdminFormFromJob(job) {
    if (!job) return;
    if (state.customers?.length) renderAdminCustomerOptions();
    $("#adminHouse").value = job.houseNumber || "";
    $("#adminCustomer").value = job.customerId || "";
    $("#adminPickupCase").value = job.pickupCase || "SpecialMD";
    $("#adminPickupDate").value = job.pickupDate || toDateInput(job.flightTime) || (new Date).toISOString().slice(0, 10);
    $("#adminPickupLocation").value = job.pickupLocation || "";
    $("#adminDriverName").value = job.driverName || "";
    $("#adminVehiclePlate").value = job.vehiclePlate || "";
    if ($("#adminVehicleType")) $("#adminVehicleType").value = job.vehicleType || vehicleTypeForPlate(job.vehiclePlate);
    if (job.driverId && $("#adminDriverSelect")) $("#adminDriverSelect").value = job.driverId;
    $("#adminPieceCount").value = job.pieceCount || "";
    $("#adminPickupItems").value = pickupItemsToText(job);
    setAdminPickupRows(parsePickupLines($("#adminPickupItems").value));
    const packageSelect = $("#adminPackageType");
    packageSelect.value = packageTypeFromCounts(job) || job.packageType || "Carton";
    if (!packageSelect.value) packageSelect.value = "Carton";
    $("#adminDestination").value = job.destination || job.routeType || "WH3";
    $("#adminFlightNo").value = job.flightNo || "";
    if ($("#adminMawb")) $("#adminMawb").value = job.mawbNumber || "";
    window.setTimeout(renderAdminAirlineRule, 0);
    $("#adminFlightTime").value = toDateTimeInput(job.flightTime);
    $("#adminProductType").value = job.productType || "General";
    $("#adminRouteType").value = job.routeType || "WH3";
    $("#adminAmount").value = job.amount || 0;
    renderCargoPreview();
}

function fillAdminFormFromJobs(jobs = []) {
    if (!jobs.length) return;
    const first = jobs[0];
    fillAdminFormFromJob(first);
    setAdminPickupRows(jobs.map(job => ({
        houseNumber: job.houseNumber,
        destination: job.destination || job.routeType || job.destAirport || "WH3",
        carton: job.pieceCount || "",
        pickupDate: job.pickupDate || toDateInput(job.flightTime) || ""
    })));
    $("#adminPieceCount").value = jobs.reduce((sum, job) => sum + Number(job.pieceCount || 0), 0) || "";
    updateAdminBatchSummary();
    renderCargoPreview();
}

const STATUS_META = {
    Pending: {
        cls: "st-gray",
        th: "รอดำเนินการ"
    },
    Assigned: {
        cls: "st-blue",
        th: "จ่ายงานแล้ว"
    },
    ArrivedAtPickup: {
        cls: "st-blue",
        th: "รถถึงจุดรับแล้ว"
    },
    Loading: {
        cls: "st-blue",
        th: "กำลังรับ/โหลดสินค้า"
    },
    PickedUp: {
        cls: "st-blue",
        th: "รับสินค้าแล้ว"
    },
    ReturningWH3: {
        cls: "st-blue",
        th: "สินค้าอยู่ระหว่างกลับ WH3"
    },
    AwaitingReleaseDocument: {
        cls: "st-amber",
        th: "รอใบตรวจปล่อย"
    },
    WaitingForDock: {
        cls: "st-amber",
        th: "รอเข้าล็อก"
    },
    ReceivedAtWH3: {
        cls: "st-green",
        th: "WH3 รับสินค้าแล้ว"
    },
    Pickup: {
        cls: "st-blue",
        th: "กำลังรับสินค้า"
    },
    PickupStarted: {
        cls: "st-blue",
        th: "กำลังรับสินค้า"
    },
    CargoLoaded: {
        cls: "st-blue",
        th: "ขึ้นสินค้าแล้ว"
    },
    Delivered: {
        cls: "st-blue",
        th: "ส่งถึงคลัง"
    },
    DocumentChecked: {
        cls: "st-green",
        th: "เอกสารผ่าน"
    },
    PendingEI: {
        cls: "st-amber",
        th: "รอ EI อนุมัติ"
    },
    InboundOpened: {
        cls: "st-blue",
        th: "เปิดรับเข้า"
    },
    HouseIdentified: {
        cls: "st-blue",
        th: "สแกน House แล้ว"
    },
    Inbound: {
        cls: "st-blue",
        th: "รับเข้าคลัง"
    },
    Stored: {
        cls: "st-blue",
        th: "เก็บเข้าคลังแล้ว"
    },
    ReadyForTerminal: {
        cls: "st-amber",
        th: "พร้อมส่ง Terminal"
    },
    PlanReceived: {
        cls: "st-blue",
        th: "รับ Plan Load แล้ว"
    },
    ManualExtraEntered: {
        cls: "st-amber",
        th: "บันทึกงานเสริม"
    },
    PendingCSApproval: {
        cls: "st-amber",
        th: "รอ CS อนุมัติ"
    },
    ConfirmedByPlan: {
        cls: "st-green",
        th: "ยืนยันโดย Plan"
    },
    ManualExtraApproved: {
        cls: "st-green",
        th: "งานเสริมอนุมัติแล้ว"
    },
    DocumentReady: {
        cls: "st-green",
        th: "เอกสาร WH3 พร้อม"
    },
    BookingRequested: {
        cls: "st-amber",
        th: "ส่งคำขอจองรถ"
    },
    TerminalConfirmed: {
        cls: "st-green",
        th: "Terminal ยืนยันแล้ว"
    },
    LoadedFromWH3: {
        cls: "st-blue",
        th: "ออกจาก WH3 แล้ว"
    },
    VehicleQueued: {
        cls: "st-amber",
        th: "รถเข้าคิว Terminal"
    },
    ArrivedAtTerminal: {
        cls: "st-blue",
        th: "ถึง Terminal"
    },
    UnloadingStarted: {
        cls: "st-blue",
        th: "เริ่มลงสินค้า"
    },
    UnloadingCompleted: {
        cls: "st-green",
        th: "ลงสินค้าเสร็จ"
    },
    OutboundLocated: {
        cls: "st-blue",
        th: "กำลังจัดออก"
    },
    OutboundPicking: {
        cls: "st-blue",
        th: "กำลังหยิบสินค้า"
    },
    EIApproved: {
        cls: "st-green",
        th: "EI อนุมัติแล้ว"
    },
    AOTQueueBooked: {
        cls: "st-amber",
        th: "รอคิว AOT"
    },
    AOTQueueApproved: {
        cls: "st-green",
        th: "AOT อนุมัติแล้ว"
    },
    GoodsLoaded: {
        cls: "st-blue",
        th: "โหลดสินค้าแล้ว"
    },
    TerminalArrived: {
        cls: "st-blue",
        th: "ถึง Terminal"
    },
    WeighingCompleted: {
        cls: "st-blue",
        th: "ชั่งน้ำหนักแล้ว"
    },
    DimensionCompleted: {
        cls: "st-blue",
        th: "วัด Dimension แล้ว"
    },
    WeightDimensionRecorded: {
        cls: "st-blue",
        th: "ชั่ง/วัดแล้ว"
    },
    XRayPassed: {
        cls: "st-green",
        th: "ผ่าน X-Ray"
    },
    XRayHold: {
        cls: "st-red",
        th: "X-Ray กักตรวจ"
    },
    ReXRayRequired: {
        cls: "st-red",
        th: "ต้อง X-Ray ซ้ำ"
    },
    PackingConsolidation: {
        cls: "st-blue",
        th: "รวมสินค้า"
    },
    LoadingCompleted: {
        cls: "st-green",
        th: "Loading เสร็จ"
    },
    LoadingDetailCompleted: {
        cls: "st-green",
        th: "Loading Detail ครบ"
    },
    LoadingReady: {
        cls: "st-green",
        th: "พร้อมโหลดขึ้นเครื่อง"
    },
    Completed: {
        cls: "st-green",
        th: "เสร็จสิ้น"
    },
    PendingBillingReview: {
        cls: "st-amber",
        th: "รอตรวจเอกสารบิล"
    },
    BillingReviewed: {
        cls: "st-green",
        th: "ตรวจบิลแล้ว"
    },
    ReadyForBilling: {
        cls: "st-amber",
        th: "พร้อมวางบิล"
    },
    InvoiceDrafted: {
        cls: "st-amber",
        th: "ร่าง Invoice"
    },
    InvoiceSent: {
        cls: "st-green",
        th: "ส่ง Invoice แล้ว"
    },
    Billed: {
        cls: "st-green",
        th: "วางบิลแล้ว"
    }
};

function statusClass(status) {
    return (STATUS_META[status] || {
        cls: "st-gray"
    }).cls;
}

function statusLabelTh(status) {
    return (STATUS_META[status] || {}).th || status || "-";
}

const PICKUP_DONE_STATUSES = [ "ArrivedAtPickup", "Loading", "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock", "ReceivedAtWH3", "PickupStarted", "CargoLoaded", "Delivered", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal", "Inbound", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "Billed" ];

const LOAD_DONE_STATUSES = [ "Loading", "PickedUp", "ReturningWH3", "AwaitingReleaseDocument", "WaitingForDock", "ReceivedAtWH3", "CargoLoaded", "Delivered", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal", "Inbound", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "Billed" ];

const INBOUND_DONE_STATUSES = [ "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal", "Inbound", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "Billed" ];

const ROLE_LABEL_TH = {
    Admin: "แอดมิน",
    Executive: "ผู้บริหาร",
    Billing: "ฝ่ายบัญชี",
    CS: "ลูกค้าสัมพันธ์",
    Terminal: "Terminal",
    WH3_TeamLeader: "หัวหน้าคลัง WH3",
    Team_Transport: "ทีม Transport",
    Driver: "คนขับ",
    WH_Staff: "พนักงานคลัง",
    Console_Office: "Console Office",
    EI_Customer: "EI / Customer",
    Check_House: "Check House",
    QA_Inspector: "เจ้าหน้าที่ QC"
};

function renderCtKpis() {
    const box = document.getElementById("ctKpiRow");
    if (!box) return;
    const jobs = dashboardFilteredJobs();
    const doneStatuses = [ "Completed", "Billed", "LoadingReady", "InvoiceSent" ];
    const total = jobs.length;
    const done = jobs.filter(j => doneStatuses.includes(j.status)).length;
    const risk = jobs.filter(isDashboardRiskJob).length;
    const awaitBill = jobs.filter(j => [ "ReadyForBilling", "PendingBillingReview" ].includes(j.status) || j.readyForBilling).length;
    const noDriver = jobs.filter(j => !j.driverId && !doneStatuses.includes(j.status)).length;
    const inProgress = Math.max(0, total - done - jobs.filter(j => j.status === "Pending").length);
    const kpis = [ {
        n: total,
        th: "งานทั้งหมด",
        en: "All jobs",
        c: "st-blue",
        icon: "",
        v: "orders"
    }, {
        n: inProgress,
        th: "กำลังดำเนินการ",
        en: "In progress",
        c: "st-blue",
        icon: "",
        v: "orders"
    }, {
        n: done,
        th: "เสร็จแล้ว",
        en: "Completed",
        c: "st-green",
        icon: "✓",
        v: "orders"
    }, {
        n: risk,
        th: "งานเสี่ยง",
        en: "Risk jobs",
        c: "st-red",
        icon: "",
        v: "alerts"
    }, {
        n: awaitBill,
        th: "รอวางบิล",
        en: "Awaiting billing",
        c: "st-amber",
        icon: "",
        v: "cargo-history"
    }, {
        n: noDriver,
        th: "ยังไม่มีคนขับ",
        en: "No driver assigned",
        c: "st-gray",
        icon: "",
        v: "grouping"
    } ];
    box.innerHTML = kpis.map(k => `\n    <button type="button" class="ct-kpi ${k.c}" onclick="setView('${k.v}')">\n      <span class="ct-kpi-ic">${k.icon}</span>\n      <strong>${k.n}</strong>\n      ${labelPairHtml(k.th, k.en, "ct-kpi-t")}\n    </button>`).join("");
}

function renderCtDonut() {
    const svg = document.getElementById("ctDonut");
    const legend = document.getElementById("ctDonutLegend");
    if (!svg || !legend) return;
    const jobs = dashboardFilteredJobs();
    const tiers = [ {
        key: "st-gray",
        label: "รอเริ่ม",
        color: "#94a3b8"
    }, {
        key: "st-blue",
        label: "กำลังทำ",
        color: "#2563eb"
    }, {
        key: "st-amber",
        label: "รอจัดการ",
        color: "#f59e0b"
    }, {
        key: "st-red",
        label: "เสี่ยง/ติดปัญหา",
        color: "#ef4444"
    }, {
        key: "st-green",
        label: "เสร็จ/ผ่าน",
        color: "#10b981"
    } ].map(t => ({
        ...t,
        count: jobs.filter(j => statusClass(j.status) === t.key).length
    }));
    const total = Math.max(1, tiers.reduce((s, t) => s + t.count, 0));
    const R = 74, CX = 100, CY = 100, SW = 30;
    const circ = 2 * Math.PI * R;
    let offset = 0;
    const segs = tiers.filter(t => t.count > 0).map(t => {
        const frac = t.count / total;
        const seg = `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${t.color}" stroke-width="${SW}"\n      stroke-dasharray="${(frac * circ).toFixed(2)} ${circ.toFixed(2)}"\n      stroke-dashoffset="${(-offset * circ).toFixed(2)}" transform="rotate(-90 ${CX} ${CY})"></circle>`;
        offset += frac;
        return seg;
    }).join("");
    svg.innerHTML = segs + `\n    <text x="${CX}" y="${CY - 4}" text-anchor="middle" style="font-size:30px;font-weight:800;fill:#0f172a">${jobs.length}</text>\n    <text x="${CX}" y="${CY + 18}" text-anchor="middle" style="font-size:12px;fill:#64748b">งานทั้งหมด</text>`;
    legend.innerHTML = tiers.map(t => `\n    <div class="ct-dl-row">\n      <span class="ct-dl-dot" style="background:${t.color}"></span>\n      <span class="ct-dl-name">${t.label}</span>\n      <b>${t.count}</b>\n      <em>${(t.count / total * 100).toFixed(0)}%</em>\n    </div>`).join("");
    const sub = document.getElementById("ctDonutSub");
    if (sub) sub.textContent = `${state.filters.dateFrom || ""} ถึง ${state.filters.dateTo || ""}`;
}

function renderCtRisk() {
    const box = document.getElementById("ctRiskList");
    if (!box) return;
    const jobs = dashboardFilteredJobs();
    const risks = jobs.filter(isDashboardRiskJob).sort((a, b) => (a.hoursToFlight ?? 999) - (b.hoursToFlight ?? 999)).slice(0, 8);
    const sub = document.getElementById("ctRiskSub");
    if (sub) sub.textContent = risks.length ? `${risks.length} งานเรียงตามความเร่งด่วน` : "ไม่มีงานเสี่ยงในช่วงที่เลือก";
    box.innerHTML = risks.length ? risks.map(j => `\n    <button type="button" class="ct-risk-item" onclick="openJobQuickView('${safeHtml(j.houseNumber)}')">\n      <b>${safeHtml(j.houseNumber)}</b>\n      <span>${safeHtml(j.customerName || "-")}</span>\n      <em>${j.redFlag ? typeof j.hoursToFlight === "number" ? `เหลือ ${j.hoursToFlight.toFixed(1)} ชม.` : "เสี่ยงตกไฟลท์" : statusLabelTh(j.status)}</em>\n    </button>`).join("") : `<div class="empty-state compact">✓ ไม่มีงานเสี่ยง</div>`;
}

// "Open map" links go to OpenStreetMap (same map as the pages show).
function mapLinkUrl(lat, lon) {
    return window.OsmMap ? window.OsmMap.url(lat, lon) : `https://www.openstreetmap.org/?mlat=${Number(lat)}&mlon=${Number(lon)}#map=17/${Number(lat)}/${Number(lon)}`;
}

async function renderDashAttendance() {
    const map = document.getElementById("dashAttMap");
    const list = document.getElementById("dashAttList");
    if (!map || !list) return;
    try {
        if (!_rhAttCache.data || Date.now() - _rhAttCache.at > 6e4) {
            const res = await fetch(apiUrl("/api/attendance/today")).then(r => r.json());
            _rhAttCache = {
                at: Date.now(),
                data: res.records || []
            };
        }
    } catch (e) {
        map.innerHTML = `<div class="att-map-empty">โหลดข้อมูลไม่สำเร็จ</div>`;
        return;
    }
    const records = (_rhAttCache.data || []).slice().sort((a, b) => String(a.checkInTime || "").localeCompare(String(b.checkInTime || "")));
    const points = records.flatMap(r => {
        const arr = [];
        if (hasAttPoint(r, "in")) arr.push(attPoint(r, "in"));
        if (hasAttPoint(r, "out")) arr.push(attPoint(r, "out"));
        return arr;
    });
    const mapSub = document.getElementById("dashAttMapSub");
    if (mapSub) mapSub.textContent = `${points.length} จุด · ${records.length} คนวันนี้`;
    const listSub = document.getElementById("dashAttListSub");
    const workingCount = records.filter(r => !r.checkOutTime).length;
    if (listSub) listSub.textContent = `${workingCount} คนกำลังทำงาน · ${records.length - workingCount} ออกแล้ว`;
    const dashPin = (p, pos) => {
        const initials = (p.record.userName || "?").split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
        return `<button class="att-map-marker ${p.type === "out" ? "end" : "start"}" style="left:${pos.x};top:${pos.y}"\n        title="${escHtml(p.record.userName || "")} · ${p.label} ${attTimeShort(p.time)}"\n        onclick="window.open('${mapLinkUrl(p.lat, p.lon)}','_blank')">\n        <span>${p.type === "out" ? "OUT" : initials}</span></button>`;
    };
    if (!points.length) {
        const emptyHtml = `<div class="att-map-empty"><strong>ยังไม่มีพิกัดวันนี้</strong><span>จุดเช็คอิน/เอาต์จะแสดงที่นี่ทันที</span></div>`;
        if (!window.OsmMap?.show(map, { overlayHtml: emptyHtml, overlayCenter: true })) map.innerHTML = emptyHtml;
    } else if (!window.OsmMap?.show(map, { points: points.map(p => ({ lat: p.lat, lon: p.lon, key: `${p.record.userId}:${p.type}`, html: dashPin(p, { x: "0", y: "0" }) })) })) {
        const minLat = Math.min(...points.map(p => p.lat)), maxLat = Math.max(...points.map(p => p.lat));
        const minLon = Math.min(...points.map(p => p.lon)), maxLon = Math.max(...points.map(p => p.lon));
        const latSpan = Math.max(5e-4, maxLat - minLat), lonSpan = Math.max(5e-4, maxLon - minLon);
        const project = p => ({
            x: 10 + (p.lon - minLon) / lonSpan * 80,
            y: 86 - (p.lat - minLat) / latSpan * 72
        });
        map.innerHTML = `<div class="att-map-grid-bg"></div>` + points.map(p => {
            const pos = project(p);
            return dashPin(p, { x: `${pos.x.toFixed(1)}%`, y: `${pos.y.toFixed(1)}%` });
        }).join("");
    }
    list.innerHTML = records.length ? records.slice(0, 8).map(r => `\n    <div class="ct-att-row">\n      <span class="ct-att-dot ${r.checkOutTime ? "out" : "on"}"></span>\n      <b>${escHtml(r.userName || "-")}</b>\n      <span>${attTimeShort(r.checkInTime)} → ${r.checkOutTime ? attTimeShort(r.checkOutTime) : "ทำงานอยู่"}</span>\n      <em>${attDurationLabel(r)}</em>\n    </div>`).join("") : `<div class="empty-state compact">ยังไม่มีการเช็คอินวันนี้</div>`;
}

function renderCtBilling() {
    const chips = document.getElementById("ctBillChips");
    const list = document.getElementById("ctBillList");
    if (!chips || !list) return;
    const jobs = dashboardFilteredJobs();
    const seg = [ {
        t: "รอ CS ยืนยัน",
        c: "st-amber",
        n: jobs.filter(j => !j.csConfirmed && j.status !== "Billed").length,
        v: "cs-queue"
    }, {
        t: "รอตรวจเอกสารบิล",
        c: "st-blue",
        n: jobs.filter(j => j.status === "PendingBillingReview").length,
        v: "orders"
    }, {
        t: "พร้อมวางบิล",
        c: "st-amber",
        n: jobs.filter(j => j.status === "ReadyForBilling" || j.readyForBilling).length,
        v: "orders"
    }, {
        t: "ส่ง Invoice แล้ว",
        c: "st-green",
        n: jobs.filter(j => j.status === "InvoiceSent").length,
        v: "cargo-history"
    }, {
        t: "วางบิลแล้ว",
        c: "st-green",
        n: jobs.filter(j => j.status === "Billed").length,
        v: "cargo-history"
    } ];
    chips.innerHTML = seg.map(s => `\n    <button type="button" class="ct-bill-chip ${s.c}" onclick="setView('${s.v}')"><b>${s.n}</b><span>${s.t}</span></button>`).join("");
    const billable = jobs.filter(j => [ "ReadyForBilling", "PendingBillingReview" ].includes(j.status) || j.readyForBilling).slice(0, 8);
    list.innerHTML = billable.length ? `\n    <table class="ct-mini-table">\n      <thead><tr><th>House</th><th>ลูกค้า</th><th>Flight</th><th>สถานะ</th></tr></thead>\n      <tbody>${billable.map(j => `\n        <tr class="clickable-row" onclick="openJobQuickView('${safeHtml(j.houseNumber)}')">\n          <td><strong>${safeHtml(jobReferenceLabel(j))}</strong></td>\n          <td>${safeHtml(j.customerName || "-")}</td>\n          <td>${safeHtml(j.flightNo || "-")}</td>\n          <td><span class="pill ${statusClass(j.status)}">${statusLabelTh(j.status)}</span></td>\n        </tr>`).join("")}</tbody>\n    </table>` : `<div class="empty-state compact">ยังไม่มีงานเข้าคิววางบิลในช่วงที่เลือก</div>`;
}

var _rhAttCache = {
    at: 0,
    data: null
};

async function loadRoleHomeAttendance() {
    const el = document.getElementById("rhStaffStrip");
    if (!el) return;
    try {
        if (!_rhAttCache.data || Date.now() - _rhAttCache.at > 6e4) {
            const [todayRes, usersLen] = [ await fetch(apiUrl("/api/attendance/today")).then(r => r.json()), (state.users || []).length ];
            _rhAttCache = {
                at: Date.now(),
                data: todayRes.records || []
            };
        }
        const records = _rhAttCache.data;
        const fieldRoles = [ "Driver", "WH_Staff", "WH3_TeamLeader", "Team_Transport" ];
        const fieldUsers = (state.users || []).filter(u => fieldRoles.includes(u.role) && u.status !== "Inactive");
        const onDuty = records.filter(r => !r.checkOutTime).length;
        const out = records.filter(r => r.checkOutTime).length;
        const absent = Math.max(0, fieldUsers.length - records.length);
        el.innerHTML = `\n      <span class="rh-staff-label">พนักงานภาคสนามวันนี้</span>\n      <button type="button" class="rh-staff-chip st-green" onclick="setView('attendance')"><b>${onDuty}</b> เข้างานอยู่</button>\n      <button type="button" class="rh-staff-chip st-gray" onclick="setView('attendance')"><b>${out}</b> ออกแล้ว</button>\n      <button type="button" class="rh-staff-chip st-red" onclick="setView('attendance')"><b>${absent}</b> ยังไม่มา</button>\n      <button type="button" class="rh-staff-chip st-blue" onclick="setView('attendance')">ดู Operations Map →</button>`;
    } catch (e) {
        el.innerHTML = "";
    }
}

function renderRoleHome() {
    const box = document.getElementById("roleHomeStrip");
    if (!box) return;
    const user = currentWebUser();
    if (!user) {
        box.innerHTML = "";
        return;
    }
    // Billing works a backlog: ready-to-bill jobs count regardless of the
    // dashboard date range (planned dates can be in the future).
    const jobs = user.role === "Billing" ? operationalJobs() : dashboardFilteredJobs();
    const today = dateInputValue();
    const isToday = j => j.pickupDate === today || String(j.flightTime || "").slice(0, 10) === today;
    const C = fn => jobs.filter(fn).length;
    const waitCs = C(j => !j.csConfirmed && j.status !== "Billed");
    const risk = C(isDashboardRiskJob);
    const todayJobs = C(isToday);
    let cards = [], actions = [];
    const role = user.role;
    if (role === "Admin") {
        cards = [ {
            n: waitCs,
            t: "รอ CS ยืนยัน",
            c: "st-amber",
            v: "cs-queue"
        }, {
            n: C(j => j.csConfirmed && !j.cargoIssuedAt),
            t: "พร้อมเปิดใบ Cargo",
            c: "st-blue",
            v: "grouping"
        }, {
            n: risk,
            t: "งานเสี่ยง / ติดปัญหา",
            c: "st-red",
            v: "orders"
        }, {
            n: todayJobs,
            t: "งานวันนี้",
            c: "st-gray",
            v: "orders"
        } ];
        actions = [ [ "เปิดใบงาน · Import", "admin" ], [ "จัดกลุ่มงาน", "grouping" ], [ "เปิดใบขาออก", "outbound-open" ] ];
    } else if (role === "Executive") {
        const backlog = C(j => ![ "XRayPassed", "LoadingReady", "Completed", "PendingBillingReview", "BillingReviewed", "ReadyForBilling", "InvoiceDrafted", "InvoiceSent", "Billed" ].includes(j.status));
        cards = [ {
            n: todayJobs,
            t: "งานวันนี้ (Throughput)",
            c: "st-blue",
            v: "orders"
        }, {
            n: risk,
            t: "งานเสี่ยง / ตกไฟลท์",
            c: "st-red",
            v: "alerts"
        }, {
            n: backlog,
            t: "Backlog ในกระบวนการ",
            c: "st-gray",
            v: "orders"
        }, {
            n: C(j => [ "ReadyForBilling", "PendingBillingReview" ].includes(j.status) || j.readyForBilling),
            t: "ค้างวางบิล",
            c: "st-amber",
            v: "cargo-history"
        }, {
            n: C(j => [ "Completed", "Billed" ].includes(j.status)),
            t: "เสร็จ / วางบิลแล้ว",
            c: "st-green",
            v: "orders"
        } ];
    } else if (role === "Billing") {
        cards = [ {
            n: C(j => j.status === "ReadyForBilling" || j.readyForBilling),
            t: "พร้อมวางบิล",
            c: "st-amber",
            v: "mobile"
        }, {
            n: C(j => j.status === "PendingBillingReview"),
            t: "เอกสารรอตรวจ",
            c: "st-blue",
            v: "mobile"
        }, {
            n: waitCs,
            t: "ยังไม่ผ่าน CS",
            c: "st-gray",
            v: "cs-queue"
        }, {
            n: C(j => [ "InvoiceSent", "Billed" ].includes(j.status)),
            t: "Invoice ส่งแล้ว",
            c: "st-green",
            v: "cargo-history"
        } ];
    } else if (role === "Terminal") {
        cards = [ {
            n: C(j => [ "ReadyForTerminal", "TerminalArrived" ].includes(j.status)),
            t: "รอตรวจเอกสาร",
            c: "st-amber",
            v: "orders"
        }, {
            n: C(j => [ "WeightDimensionRecorded", "GoodsLoaded" ].includes(j.status)),
            t: "รอ X-Ray",
            c: "st-blue",
            v: "orders"
        }, {
            n: C(j => j.status === "XRayPassed" && !j.loadingDetailUploaded),
            t: "รอ Loading Detail",
            c: "st-amber",
            v: "orders"
        }, {
            n: C(j => j.redFlag),
            t: "เสี่ยงตกไฟลท์ <4 ชม.",
            c: "st-red",
            v: "alerts"
        }, {
            n: C(j => [ "XRayHold", "ReXRayRequired" ].includes(j.status)),
            t: "X-Ray ติดปัญหา",
            c: "st-red",
            v: "alerts"
        } ];
    } else if (role === "CS") {
        cards = [ {
            n: waitCs,
            t: "งานรอยืนยันกับลูกค้า",
            c: "st-amber",
            v: "cs-queue"
        }, {
            n: C(j => j.csConfirmed && isToday(j)),
            t: "ยืนยันแล้ววันนี้",
            c: "st-green",
            v: "orders"
        } ];
        actions = [ [ "ไปหน้ารออนุมัติ", "cs-queue" ] ];
    } else if (role === "WH3_TeamLeader" || role === "Team_Transport") {
        cards = [ {
            n: C(j => [ "Assigned", "CargoLoaded", "Delivered" ].includes(j.status)),
            t: "รอสแกนเข้าคลัง",
            c: "st-amber",
            v: "wh-status"
        }, {
            n: C(j => j.status === "Stored"),
            t: "อยู่ในคลัง",
            c: "st-blue",
            v: "wh-status"
        }, {
            n: C(j => j.status === "ReadyForTerminal"),
            t: "พร้อมส่งออก",
            c: "st-green",
            v: "load-plan"
        } ];
    } else {
        box.innerHTML = "";
        return;
    }
    const riskJobs = jobs.filter(isDashboardRiskJob).slice(0, 5);
    const actionButtons = actions.map(([t, v]) => `<button type="button" onclick="setView('${v}')">${t}</button>`).join("") + (role === "Admin" ? `<details class="rh-admin-tools">
        <summary><i data-lucide="shield-alert" aria-hidden="true"></i><span>เครื่องมือ Admin</span><i data-lucide="chevron-down" aria-hidden="true"></i></summary>
        <div class="rh-admin-menu" role="menu">
          <p>ลบข้อมูลถาวร — ระบบจะถามยืนยันอีกครั้ง</p>
          <button type="button" role="menuitem" class="rh-danger warn" onclick="this.closest('details').open=false;adminPurgeOldJobsKeepToday()"><b>ล้างงานเก่า</b><small>เหลือเฉพาะงานวันนี้</small></button>
          <button type="button" role="menuitem" class="rh-danger" onclick="this.closest('details').open=false;adminResetAllJobs()"><b>ล้างงานทั้งหมด</b><small>ลบใบงานทุกใบเพื่อเริ่มใหม่</small></button>
        </div>
      </details>` : "");
    box.innerHTML = `\n    <section class="role-home card">\n      <div class="rh-head">\n        <div>\n          <strong>สวัสดี ${safeHtml(user.name || "")}</strong>\n          <span>${safeHtml(ROLE_LABEL_TH[role] || role)} · สิ่งที่ต้องโฟกัสตอนนี้ · ${role === "Billing" ? "นับทุกงานที่ค้างวางบิล ไม่จำกัดวันที่" : "เฉพาะช่วงวันที่เลือก"}</span>\n        </div>\n        ${actionButtons ? `<div class="rh-actions">${actionButtons}</div>` : ""}\n      </div>\n      <div class="rh-cards">\n        ${cards.map(c => `\n          <button type="button" class="rh-card ${c.c}" onclick="setView('${c.v}')">\n            <strong>${c.n}</strong><span>${c.t}</span>\n          </button>`).join("")}\n      </div>\n      ${role === "Admin" || role === "Executive" || role === "WH3_TeamLeader" || role === "Team_Transport" ? `<div class="rh-staff-strip" id="rhStaffStrip"></div>` : ""}\n      ${riskJobs.length && (role === "Admin" || role === "Executive" || role === "Terminal") ? `\n        <div class="rh-risk">\n          <span class="rh-risk-title">ต้องจัดการด่วน</span>\n          ${riskJobs.map(j => `\n            <button type="button" class="rh-risk-item" onclick="setView('orders')">\n              <b>${safeHtml(j.houseNumber)}</b>\n              <span>${safeHtml(j.customerName || "-")}</span>\n              <em>${j.redFlag ? "เสี่ยงตกไฟลท์ &lt;4 ชม." : statusLabelTh(j.status)}</em>\n            </button>`).join("")}\n        </div>` : ""}\n    </section>`;
    if (window.lucide?.createIcons) window.lucide.createIcons();
    loadRoleHomeAttendance();
}

// ---------------------------------------------------------------------------
// Dashboard layout: the page had 13 sections stacked (~4,700px) with the date
// filter halfway down. This moves the EXISTING elements (ids, listeners and
// renderers untouched) into: date toolbar on top → role "to-do now" strip →
// overview summary → tabs for the detailed sections. Runs once.
// ---------------------------------------------------------------------------
const DASH_TAB_KEY = "scdDashboardTab";
function organizeDashboard() {
    const page = $("#view-dashboard");
    if (!page || page.dataset.organized) return;
    page.dataset.organized = "1";
    const pick = sel => page.querySelector(sel);
    const sectionOf = el => {
        if (!el) return null;
        let node = el;
        while (node && node.parentElement !== page) node = node.parentElement;
        return node;
    };
    const headBefore = node => {
        const prev = node?.previousElementSibling;
        return prev && prev.classList.contains("ct-sec-head") ? prev : null;
    };

    // 1. Date toolbar first: it scopes every number below.
    const filters = pick(".dashboard-filters");
    if (filters) {
        filters.classList.add("dash-toolbar");
        page.prepend(filters);
        const actions = filters.querySelector(".filter-actions");
        const exports = [ "#exportDashboardPdf", "#exportDashboardExcel", "#exportDashboardImage" ].map(id => filters.querySelector(id)).filter(Boolean);
        if (actions && exports.length) {
            const menu = document.createElement("details");
            menu.className = "dash-export";
            menu.innerHTML = '<summary>ส่งออก</summary><div class="dash-export-menu" role="menu"></div>';
            const list = menu.querySelector(".dash-export-menu");
            exports.forEach(btn => { btn.setAttribute("role", "menuitem"); btn.addEventListener("click", () => { menu.open = false; }); list.append(btn); });
            actions.append(menu);
        }
        if (actions) {
            const quick = document.createElement("div");
            quick.className = "dash-quick-range";
            quick.setAttribute("role", "group");
            quick.setAttribute("aria-label", "ช่วงวันที่ด่วน");
            quick.innerHTML = [ [ 0, "วันนี้" ], [ 6, "7 วัน" ], [ 9, "10 วัน" ], [ 29, "30 วัน" ] ]
                .map(([back, label]) => `<button type="button" class="dash-chip" data-days-back="${back}">${label}</button>`).join("");
            quick.addEventListener("click", event => {
                const chip = event.target.closest("[data-days-back]");
                if (!chip) return;
                const to = new Date();
                const from = new Date(to.getFullYear(), to.getMonth(), to.getDate() - Number(chip.dataset.daysBack));
                const fromEl = $("#dashboardDateFrom"), toEl = $("#dashboardDateTo");
                if (fromEl) fromEl.value = dateInputValue(from);
                if (toEl) toEl.value = dateInputValue(to);
                $("#applyDashboardFilters")?.click();
                quick.querySelectorAll(".dash-chip").forEach(b => b.classList.toggle("active", b === chip));
            });
            actions.prepend(quick);
        }
    }

    // 2. Role strip and summary stay right under the toolbar.
    const role = $("#roleHomeStrip"), exec = $("#executiveSummary"), risk = $("#flightRiskPanel");
    if (filters && role) filters.after(role);
    if (role && exec) role.after(exec);
    if (exec && risk) exec.after(risk);

    // 3. Everything else goes into tabs.
    const opsKpi = $("#ctKpiRow"), riskList = sectionOf($("#ctRiskList")), attMap = sectionOf($("#dashAttMap")),
        bill = sectionOf($("#ctBillChips")), recent = sectionOf(page.querySelector(".table-wrap")),
        changes = sectionOf($("#importChangeList"));
    const groups = [
        [ "ops", "ปฏิบัติการ", [ headBefore(opsKpi), opsKpi, $("#processControlStrip"), pick(".dashboard-grid"), headBefore(riskList), riskList ] ],
        [ "docs", "เอกสาร · ขาออก", [ pick(".document-matrix-card"), $("#lpDashWidget"), changes ] ],
        [ "people", "คนและรถ", [ headBefore(attMap), attMap ] ],
        [ "billing", "การเงิน", [ headBefore(bill), bill ] ],
        [ "recent", "งานล่าสุด", [ recent ] ],
    ];
    const tabs = document.createElement("div");
    tabs.className = "dash-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "รายละเอียดแดชบอร์ด");
    const panels = [];
    for (const [key, label, nodes] of groups) {
        const items = nodes.filter(Boolean);
        if (!items.length) continue;
        const panel = document.createElement("section");
        panel.className = "dash-panel";
        panel.id = `dashPanel-${key}`;
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", `dashTab-${key}`);
        items.forEach(node => panel.append(node));
        panels.push(panel);
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = "dash-tab";
        tab.id = `dashTab-${key}`;
        tab.dataset.dashTab = key;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-controls", panel.id);
        tab.textContent = label;
        tabs.append(tab);
    }
    const anchorNode = risk || exec || role;
    const wrap = document.createElement("div");
    wrap.className = "dash-detail";
    wrap.append(tabs, ...panels);
    if (anchorNode) anchorNode.after(wrap); else page.append(wrap);

    tabs.addEventListener("click", event => {
        const tab = event.target.closest("[data-dash-tab]");
        if (tab) showDashboardTab(tab.dataset.dashTab, true);
    });
    tabs.addEventListener("keydown", event => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        const list = [ ...tabs.querySelectorAll(".dash-tab:not([hidden])") ];
        const i = list.indexOf(document.activeElement);
        if (i < 0) return;
        const next = list[(i + (event.key === "ArrowRight" ? 1 : list.length - 1)) % list.length];
        next.focus();
        showDashboardTab(next.dataset.dashTab, true);
    });
    let saved = "ops";
    try { saved = localStorage.getItem(DASH_TAB_KEY) || "ops"; } catch (e) {}
    showDashboardTab(saved, false);
}

function showDashboardTab(key, remember) {
    const tabs = [ ...document.querySelectorAll("#view-dashboard .dash-tab") ];
    if (!tabs.length) return;
    // A tab whose panel holds nothing visible for this role is hidden.
    tabs.forEach(tab => {
        const panel = document.getElementById(tab.getAttribute("aria-controls"));
        const has = panel && [ ...panel.children ].some(child => !child.hidden && child.style.display !== "none");
        tab.hidden = !has;
    });
    const visible = tabs.filter(tab => !tab.hidden);
    const target = visible.find(tab => tab.dataset.dashTab === key) || visible[0];
    tabs.forEach(tab => {
        const on = tab === target;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
    });
    if (remember && target) {
        try { localStorage.setItem(DASH_TAB_KEY, target.dataset.dashTab); } catch (e) {}
    }
}

function renderAll() {
    if (!state.dashboard) return;
    applyWebRoleVisibility();
    renderLpWidget();
    syncDashboardFilters();
    renderAdminCustomerOptions();
    renderAdminDriverOptions();
    if (!$("#adminPickupItemRows")?.children.length) setAdminPickupRows(parsePickupLines($("#adminPickupItems")?.value || ""));
    renderDriverJobSelect();
    renderRoleHome();
    renderExecutiveSummary();
    renderFlightRiskPanel();
    renderMetrics();
    renderProcessControlStrip();
    renderDocumentMatrix();
    renderCtKpis();
    renderCtDonut();
    renderCtRisk();
    renderDashAttendance();
    renderCtBilling();
    renderRecentOrders();
    renderOrderCards();
    renderTimeline();
    renderStaff();
    renderHR();
    renderLocations();
    renderInvoices();
    renderBillingReadyList();
    renderBillingBatchBuilder();
    renderAlerts();
    renderImportChanges();
    renderImportHistory();
    renderCalendar();
    renderAdminApprovedQueue();
    renderAdminWorkQueue();
    renderManualGroupList();
    renderCargoHistory();
    renderGroupPreview();
    renderOutboundPreparationQueue();
    updateInboundInfo();
    updateTerminalRequirements();
    renderTransferPreview();
    updateAdminBatchSummary();
    renderDailyChart();
    renderStatusDistribution();
    initializeIcons();
    applyLanguage();
    if (state.currentView === "load-plan") renderLoadPlan();
    let dashTab = "ops";
    try { dashTab = localStorage.getItem(DASH_TAB_KEY) || "ops"; } catch (e) {}
    showDashboardTab(dashTab, false);
}

function fleetDemoNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function fleetDemoMapUrl(vehicle) {
    const lat = fleetDemoNumber(vehicle.latitude);
    const lng = fleetDemoNumber(vehicle.longitude);
    return lat === null || lng === null ? "" : mapLinkUrl(lat, lng);
}

function renderFleetDemoContent() {
    const vehicles = state.fleetDemo.vehicles || [];
    const located = vehicles.filter(vehicle => fleetDemoMapUrl(vehicle));
    const moving = vehicles.filter(vehicle => (fleetDemoNumber(vehicle.speedKph) || 0) > 0);
    $("#fleetDemoTotal").textContent = vehicles.length || "0";
    $("#fleetDemoLocated").textContent = located.length || "0";
    $("#fleetDemoMoving").textContent = moving.length || "0";
    $("#fleetDemoFetchedAt").textContent = state.fleetDemo.fetchedAt ? `อัปเดต ${formatBangkok(state.fleetDemo.fetchedAt)}` : "ยังไม่ได้ดึงข้อมูล";
    const list = $("#fleetDemoList");
    const map = $("#fleetDemoMap");
    if (!list || !map) return;
    list.innerHTML = vehicles.length ? vehicles.map(vehicle => {
        const speed = fleetDemoNumber(vehicle.speedKph);
        const mapUrl = fleetDemoMapUrl(vehicle);
        return `<article class="fleet-demo-vehicle"><i data-lucide="truck" aria-hidden="true"></i><div><strong>${safeHtml(vehicle.label)}</strong><span>${safeHtml(vehicle.driver || "ไม่พบข้อมูลคนขับ")} · ${safeHtml(vehicle.status || "ไม่ทราบสถานะ")}</span><small>${speed === null ? "ไม่พบความเร็ว" : `${speed.toFixed(0)} km/h`} · ${safeHtml(vehicle.updatedAt ? formatBangkok(vehicle.updatedAt) : "ไม่พบเวลา GPS")}</small></div>${mapUrl ? `<a href="${mapUrl}" target="_blank" rel="noopener">ดูแผนที่</a>` : ""}</article>`;
    }).join("") : `<p class="fleet-demo-empty">ยังไม่มีข้อมูลรถ — ตรวจสอบการตั้งค่า Cartrack แล้วกดรีเฟรช</p>`;
    const points = located.map(vehicle => ({ vehicle, lat: fleetDemoNumber(vehicle.latitude), lng: fleetDemoNumber(vehicle.longitude) }));
    if (!points.length) {
        const emptyHtml = `<p>${vehicles.length ? "Cartrack ส่งข้อมูลรถมาแล้ว แต่ไม่มีพิกัดที่ระบบอ่านได้" : "กด “รีเฟรชตำแหน่ง” เพื่ออ่าน Cartrack API"}</p>`;
        if (!window.OsmMap?.show(map, { overlayHtml: emptyHtml, overlayCenter: true })) map.innerHTML = emptyHtml;
        return;
    }
    const fleetPin = (point, left, top) => `<a class="fleet-demo-pin" style="left:${left};top:${top}" href="${fleetDemoMapUrl(point.vehicle)}" target="_blank" rel="noopener" title="${safeHtml(point.vehicle.label)}"><i data-lucide="truck"></i><span>${safeHtml(point.vehicle.label)}</span></a>`;
    if (window.OsmMap?.show(map, { points: points.map(point => ({ lat: point.lat, lon: point.lng, key: String(point.vehicle.label || point.vehicle.id || ""), html: fleetPin(point, "0", "0") })), overlayHtml: '<div class="fleet-demo-map-label">ตำแหน่งรถจาก Cartrack · คลิกรถเพื่อเปิดแผนที่</div>' })) {
        initializeIcons();
        return;
    }
    const latitudes = points.map(point => point.lat);
    const longitudes = points.map(point => point.lng);
    const minLat = Math.min(...latitudes);
    const minLng = Math.min(...longitudes);
    const latRange = Math.max(...latitudes) - minLat || .02;
    const lngRange = Math.max(...longitudes) - minLng || .02;
    map.innerHTML = `<div class="fleet-demo-map-label">พิกัดจริง · คลิกจุดเพื่อเปิดแผนที่</div>${points.map(point => {
        const left = 12 + (point.lng - minLng) / lngRange * 76;
        const top = 84 - (point.lat - minLat) / latRange * 68;
        return fleetPin(point, `${left}%`, `${top}%`);
    }).join("")}`;
    initializeIcons();
}

async function renderFleetDemo(force = false) {
    if (state.fleetDemo.loading || (state.fleetDemo.loaded && !force)) {
        renderFleetDemoContent();
        return;
    }
    state.fleetDemo.loading = true;
    const button = $("#fleetDemoRefresh");
    if (button) button.disabled = true;
    try {
        const result = await api(`/api/integrations/cartrack/demo?userId=${encodeURIComponent(currentWebUser()?.id || "")}`, null, "GET");
        state.fleetDemo.vehicles = result.vehicles || [];
        state.fleetDemo.fetchedAt = result.fetchedAt || new Date().toISOString();
        state.fleetDemo.loaded = true;
        renderFleetDemoContent();
    } catch (error) {
        state.fleetDemo.vehicles = [];
        state.fleetDemo.fetchedAt = "";
        renderFleetDemoContent();
        toast(error.message);
    } finally {
        state.fleetDemo.loading = false;
        if (button) button.disabled = false;
    }
}

function renderAdminCustomerOptions() {
    const select = $("#adminCustomer");
    if (!select || !state.customers?.length) return;
    const current = select.value;
    const customers = state.customers.filter(customer => !isDemoCustomer(customer) && !customer.mergedInto);
    select.innerHTML = customers.map(customer => `<option value="${customer.id}">${customer.name}</option>`).join("");
    if (customers.some(customer => customer.id === current)) {
        select.value = current;
    }
}

function countBy(items, keyFn) {
    const map = {};
    items.forEach(item => {
        const key = keyFn(item) || "-";
        map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

function renderExecutiveSummary() {
    const box = $("#executiveSummary");
    if (!box) return;
    const jobs = dashboardFilteredJobs();
    const total = jobs.length;
    const riskJobs = jobs.filter(isDashboardRiskJob);
    const flightCount = new Set(jobs.map(j => j.flightNo).filter(Boolean)).size;
    const topCustomer = countBy(jobs, j => j.customerName)[0];
    const topFlight = countBy(jobs, j => j.flightNo)[0];
    const noDriver = jobs.filter(j => !j.driverId).length;
    const billingReady = jobs.filter(j => j.readyForBilling || [ "ReadyForBilling", "PendingBillingReview", "InvoiceDrafted", "InvoiceSent" ].includes(j.status)).length;
    const completed = jobs.filter(j => [ "Completed", "Billed" ].includes(j.status)).length;
    const inMotion = jobs.filter(j => ![ "Pending", "Completed", "Billed" ].includes(j.status)).length;
    const agingRisk = jobs.filter(j => {
        const d = jobAgeDays(j);
        return d !== null && d >= 4 && ![ "Completed", "Billed" ].includes(j.status);
    }).length;
    const readiness = total ? Math.max(0, Math.min(100, Math.round((completed * 1.2 + billingReady * .85 + inMotion * .55 + (total - riskJobs.length - noDriver) * .18) / total * 100))) : 0;
    $("#execTotalJobs").textContent = total;
    $("#execRiskJobs").textContent = riskJobs.length;
    $("#execFlightCount").textContent = flightCount;
    const topCustomerEl = $("#execTopCustomer");
    topCustomerEl.textContent = topCustomer ? topCustomer[0] : "-";
    topCustomerEl.title = topCustomer ? `${topCustomer[0]} (${topCustomer[1]} jobs)` : "";
    $("#execSummarySubtitle").textContent = `เฉพาะช่วงวันที่เลือก ${formatDashDate(state.filters.dateFrom)} ถึง ${formatDashDate(state.filters.dateTo)} · ${total} งาน (ทั้งระบบ ${(state.dashboard?.jobs || []).length} งาน) · อัปเดต ${new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit"
    }).format(new Date)}`;
    const ring = $("#execHealthRing");
    if (ring) {
        // Colour states the level at a glance; the label says it in words.
        const level = readiness >= 75 ? "good" : readiness >= 50 ? "warn" : "bad";
        ring.style.setProperty("--score", readiness);
        ring.dataset.level = level;
        ring.setAttribute("aria-label", `ความพร้อม ${readiness}%`);
        const levelEl = $("#execHealthLevel");
        if (levelEl) levelEl.textContent = { good: "พร้อมดี", warn: "ต้องติดตาม", bad: "ต้องเร่งจัดการ" }[level];
    }
    $("#execHealthScore").textContent = `${readiness}%`;
    $("#execHealthText").textContent = readiness >= 75 ? "ภาพรวมอยู่ในเกณฑ์ดี ติดตามงานเสี่ยงและงานรอวางบิลเป็นหลัก" : readiness >= 45 ? "มีงานที่ต้องเร่งจัดการ ตรวจสอบงานค้างและการมอบหมายคน" : "งานส่วนใหญ่ยังอยู่ต้นกระบวนการ ควรเร่งจัดกลุ่มและติดตามความพร้อม";
    const healthActionsEl = document.getElementById("execHealthActions");
    if (healthActionsEl) {
        const pendingCsCount = jobs.filter(j => j.approvalStatus === "PendingCSApproval" || j.csApprovalRequired).length;
        const btnStyle = "padding:7px 12px;border:1px solid var(--border,#dbe4ef);border-radius:9px;background:#fff;font-size:12px;font-weight:600;cursor:pointer";
        const healthButtons = [];
        if (pendingCsCount) healthButtons.push(`<button type="button" style="${btnStyle};color:#b45309;border-color:#fde68a;background:#fffbeb" onclick="setView('cs-queue')">ไปยืนยัน CS (${pendingCsCount})</button>`);
        if (noDriver) healthButtons.push(`<button type="button" style="${btnStyle};color:#1d4ed8" onclick="setView('grouping')">ไปจัดกลุ่มงาน (${noDriver})</button>`);
        if (riskJobs.length) healthButtons.push(`<button type="button" style="${btnStyle};color:#b91c1c;border-color:#fecaca;background:#fef2f2" onclick="setView('orders')">ดูงานเสี่ยง (${riskJobs.length})</button>`);
        healthActionsEl.innerHTML = healthButtons.join("") || `<span style="font-size:12px;color:#16a34a;font-weight:600">ไม่มีงานค้างที่ต้องเร่ง</span>`;
    }
    // The risk count is already a KPI above, so the rows start with what it does not show.
    const insights = [ {
        icon: "plane-takeoff",
        cls: "info",
        label: "Flight หลัก",
        value: topFlight ? topFlight[0] : "-",
        hint: topFlight ? `${topFlight[1]} งาน` : "ยังไม่มี Flight"
    }, {
        icon: "users",
        cls: noDriver ? "warn" : "ok",
        label: "ยังไม่จ่ายงาน",
        value: `${noDriver} งาน`,
        hint: "ตรวจในหน้าจัดกลุ่ม/เปิดใบงาน"
    }, {
        icon: "clock-4",
        cls: agingRisk ? "warn" : "ok",
        label: "อายุงาน 4+ วัน",
        value: `${agingRisk} งาน`,
        hint: "ควรตรวจ backlog"
    } ];
    $("#execInsightList").innerHTML = insights.map(item => `\n    <button type="button" class="exec-insight ${item.cls}" onclick="setView('${item.cls === "risk" ? "alerts" : "orders"}')">\n      <i data-lucide="${item.icon}" aria-hidden="true"></i>\n      <span><b>${item.label}</b><em>${safeHtml(item.hint)}</em></span>\n      <strong>${safeHtml(item.value)}</strong>\n    </button>\n  `).join("");
}

// Split flights that are still ahead from those whose airport time has already passed.
// The passed ones usually left already and only lack a status update, so they go in a
// folded list below instead of pushing today's flights out of the top rows.
function splitFlightRisks(risks, now = Date.now()) {
    const upcoming = [], overdue = [];
    for (const job of risks) {
        const due = new Date(job.effectiveAirportDueAt).getTime();
        (Number.isFinite(due) && due < now ? overdue : upcoming).push(job);
    }
    upcoming.sort((a, b) => new Date(a.effectiveAirportDueAt) - new Date(b.effectiveAirportDueAt));
    overdue.sort((a, b) => new Date(b.effectiveAirportDueAt) - new Date(a.effectiveAirportDueAt));
    return { upcoming, overdue };
}

function renderFlightRiskPanel() {
    const panel = $("#flightRiskPanel");
    if (!panel) return;
    const visibleHouses = new Set(dashboardFilteredJobs().map(job => job.houseNumber));
    const risks = (state.dashboard?.flightRiskJobs || []).filter(job => visibleHouses.has(job.houseNumber));
    panel.hidden = !risks.length;
    if (!risks.length) return;
    const { upcoming, overdue } = splitFlightRisks(risks);
    const noMiss = upcoming.filter(job => job.mustNotMissFlight).length;
    const severity = risk => [ "Critical", "Breached" ].includes(risk.flightRiskStatus) ? "#b91c1c" : risk.flightRiskStatus === "Urgent" ? "#c2410c" : "#a16207";
    const row = (job, passed) => `
          <button type="button" class="flight-risk-row${passed ? " is-overdue" : ""}" onclick="openFlightRiskJob('${safeHtml(job.houseNumber)}')" style="border-left-color:${passed ? "#94a3b8" : severity(job)}">
            <strong>${safeHtml(job.houseNumber)}</strong>
            <span>${safeHtml(job.flightNo || "TBC")} · ${safeHtml(job.slaProfile || "-")}${job.mustNotMissFlight ? " · C/K NO-MISS" : ""}</span>
            <span>${passed ? "เลยเวลาถึงสนามบิน" : "ต้องถึงสนามบินก่อน"} <b>${safeHtml(formatDashDate(job.effectiveAirportDueAt, true))}</b></span>
            <b style="color:${passed ? "#475569" : severity(job)}">${passed ? "เลยเวลาแล้ว" : safeHtml(job.flightRiskStatus)}</b>
          </button>`;
    panel.innerHTML = `
      <div class="card-head">
        <div>
          <h2>Flight Risk / งานเสี่ยงตกไฟลท์</h2>
          <p>ยังไม่ถึงเวลา ${upcoming.length} งาน · C/K No-Miss ${noMiss} · เลยเวลาแล้ว ${overdue.length} งาน</p>
        </div>
        <button class="ghost-button" type="button" onclick="setView('alerts')">ดูแจ้งเตือนทั้งหมด</button>
      </div>
      <div class="flight-risk-list">
        ${upcoming.length ? upcoming.slice(0, 8).map(job => row(job, false)).join("") : `<p class="flight-risk-empty">ไม่มีงานที่ยังไม่ถึงเวลาและเสี่ยงตกไฟลท์</p>`}
        ${upcoming.length > 8 ? `<p class="flight-risk-more">และอีก ${upcoming.length - 8} งาน ดูทั้งหมดที่ "ดูแจ้งเตือนทั้งหมด"</p>` : ""}
      </div>
      ${overdue.length ? `
      <details class="flight-risk-overdue">
        <summary>เลยเวลาถึงสนามบินแล้ว ${overdue.length} งาน · ตรวจว่าส่งแล้วแต่ยังไม่อัปเดตสถานะ หรือตกไฟลท์จริง</summary>
        <div class="flight-risk-list">
          ${overdue.slice(0, 20).map(job => row(job, true)).join("")}
          ${overdue.length > 20 ? `<p class="flight-risk-more">แสดง 20 งานล่าสุด จากทั้งหมด ${overdue.length} งาน</p>` : ""}
        </div>
      </details>` : ""}`;
}

function openFlightRiskJob(houseNumber) {
    setView("orders");
    const search = $("#globalSearch");
    if (search) search.value = houseNumber;
    renderRecentOrders();
    renderOrderCards();
}

function renderMetrics() {
    const jobs = dashboardFilteredJobs();
    const allJobs = state.dashboard?.jobs || [];
    const inboundStatuses = [ "Inbound", "Delivered", "PickupStarted", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored" ];
    const outboundStatuses = [ "ReadyForTerminal", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "Billed" ];
    const inboundCount = jobs.filter(j => inboundStatuses.includes(j.status)).length;
    const outboundCount = jobs.filter(j => outboundStatuses.includes(j.status)).length;
    const pendingCount = jobs.filter(j => [ "Pending", "PickupStarted" ].includes(j.status)).length;
    const overdueCount = jobs.filter(j => j.redFlag).length;
    const fromEl = $("#dashboardDateFrom");
    const toEl = $("#dashboardDateTo");
    function calcTrend(cur, prev) {
        if (prev === 0 && cur === 0) return null;
        if (prev === 0) return 100;
        const pct = Math.round((cur - prev) / prev * 100);
        return pct;
    }
    function trendHtml(pct, invertBad) {
        if (pct === null) return "";
        const up = pct >= 0;
        const bad = invertBad ? up : !up;
        const arrow = up ? "↑" : "↓";
        const cls = bad ? "warn" : "good";
        return `<em class="${cls}">${arrow} ${Math.abs(pct)}%</em>`;
    }
    let prevInbound = null, prevOutbound = null, prevPending = null, prevOverdue = null;
    if (fromEl?.value && toEl?.value) {
        const from = new Date(fromEl.value);
        const to = new Date(toEl.value);
        const span = to - from;
        const prevFrom = new Date(from.getTime() - span - 864e5);
        const prevTo = new Date(from.getTime() - 864e5);
        const prev = allJobs.filter(j => {
            const d = new Date(j.createdAt || j.pickupDate || "");
            return d >= prevFrom && d <= prevTo;
        });
        prevInbound = prev.filter(j => inboundStatuses.includes(j.status)).length;
        prevOutbound = prev.filter(j => outboundStatuses.includes(j.status)).length;
        prevPending = prev.filter(j => [ "Pending", "PickupStarted" ].includes(j.status)).length;
        prevOverdue = prev.filter(j => j.redFlag).length;
    }
    $("#metricInbound").textContent = inboundCount;
    $("#metricOutbound").textContent = outboundCount;
    $("#metricPendingJobs").textContent = pendingCount;
    $("#metricOverdue").textContent = overdueCount;
    $("#dashboardFilterCount").textContent = `${jobs.length} ${localizeText("งาน / jobs")}`;
    function setTrend(id, cur, prev, invertBad) {
        const el = document.getElementById(id);
        if (!el) return;
        const pct = calcTrend(cur, prev);
        if (pct === null) {
            el.textContent = "";
            el.className = "";
            return;
        }
        const up = pct >= 0;
        const bad = invertBad ? up : !up;
        el.textContent = `${up ? "↑" : "↓"} ${Math.abs(pct)}%`;
        el.className = bad ? "warn" : "good";
    }
    setTrend("trendInbound", inboundCount, prevInbound, false);
    setTrend("trendOutbound", outboundCount, prevOutbound, false);
    setTrend("trendPending", pendingCount, prevPending, true);
    setTrend("trendOverdue", overdueCount, prevOverdue, true);
}

function renderProcessControlStrip() {
    const box = $("#processControlStrip");
    if (!box) return;
    const s = state.dashboard?.metrics?.approvalSummary || {};
    const terminals = state.dashboard?.metrics?.terminalSummary || [];
    const cards = [ {
        th: "ยืนยันตามแปลน",
        en: "Plan confirmed",
        value: s.inPlan || 0,
        icon: "clipboard-check",
        tone: "ok",
        view: "load-plan",
        hintTh: `รอบ ${s.latestPlanRound || "-"} / ${s.latestPlanRows || 0} แถว`,
        hintEn: `${s.latestPlanRound || "-"} / ${s.latestPlanRows || 0} rows`
    }, {
        th: "งานเสริมกรอกเอง",
        en: "Manual extra",
        value: s.manualExtra || 0,
        icon: "message-square-plus",
        tone: "warn",
        view: "cs-queue",
        hintTh: "มาจาก Line/Email",
        hintEn: "Line / Email source"
    }, {
        th: "รอ CS ยืนยัน",
        en: "Pending CS",
        value: s.pendingCs || 0,
        icon: "user-check",
        tone: "risk",
        view: "cs-queue",
        hintTh: "ต้องตรวจและยืนยัน",
        hintEn: "Need approval"
    }, {
        th: "รอแนบหลักฐาน",
        en: "Need evidence",
        value: s.evidenceRequired || 0,
        icon: "paperclip",
        tone: "warn",
        view: "cs-queue",
        hintTh: "แนบ Line/Email",
        hintEn: "Attach Line / Email"
    }, {
        th: "หลังรอบสุดท้าย",
        en: "After final round",
        value: s.afterFinalRound || 0,
        icon: "clock-4",
        tone: "info",
        view: "cs-queue",
        hintTh: "ไม่มีแปลนรอบถัดไป",
        hintEn: "No next plan"
    }, {
        th: "เอกสาร WH3 พร้อม",
        en: "WH3 docs ready",
        value: s.documentReady || 0,
        icon: "file-check-2",
        tone: "ok",
        view: "orders",
        hintTh: "ใบชั่ง/Security/Airline/Permit",
        hintEn: "Weight / Security / Airline / Permit"
    }, {
        th: "เอกสาร WH3 ค้าง",
        en: "WH3 docs pending",
        value: s.documentPending || 0,
        icon: "file-warning",
        tone: "warn",
        view: "orders",
        hintTh: "ก่อนจอง Terminal",
        hintEn: "Before terminal booking"
    }, {
        th: "ส่งคำขอจองแล้ว",
        en: "Booking requested",
        value: s.bookingRequested || 0,
        icon: "calendar-clock",
        tone: "info",
        view: "orders",
        hintTh: "รอ Terminal ตอบกลับ",
        hintEn: "Waiting terminal"
    }, {
        th: "Terminal ยืนยันแล้ว",
        en: "Terminal confirmed",
        value: s.terminalConfirmed || 0,
        icon: "badge-check",
        tone: "ok",
        view: "orders",
        hintTh: "ทะเบียนรถ / ช่องโหลด",
        hintEn: "Plate / loading bay"
    }, {
        th: "Loading detail ครบ",
        en: "Loading detail",
        value: s.loadingDetailCompleted || 0,
        icon: "clipboard-list",
        tone: "ok",
        view: "cargo-history",
        hintTh: "พร้อมตรวจวางบิล",
        hintEn: "Ready for billing audit"
    }, {
        th: "ขาดรูปเปิดตู้",
        en: "Door photo missing",
        value: s.missingDoorPhoto || 0,
        icon: "camera",
        tone: "risk",
        view: "orders",
        hintTh: "ต้องตรวจหลักฐาน",
        hintEn: "Audit required"
    }, {
        th: "พักเวลา KPI",
        en: "KPI paused",
        value: s.paused || 0,
        icon: "pause-circle",
        tone: "info",
        view: "orders",
        hintTh: "Delay จากคลัง",
        hintEn: "Warehouse delay"
    }, ...terminals.map(item => ({
        th: item.label,
        en: item.key,
        value: item.total || 0,
        icon: item.key === "BFS" ? "route" : "truck",
        tone: item.risks ? "risk" : "ok",
        view: "orders",
        hintTh: `ปิดแล้ว ${item.completed || 0} / เสี่ยง ${item.risks || 0} / SLA ${item.slaMinutes} นาที`,
        hintEn: `${item.completed || 0} closed / ${item.risks || 0} risk / SLA ${item.slaMinutes}m`
    })) ];
    // These counts come from the whole system, not the date range above: say so on the strip.
    box.innerHTML = `<p class="dash-scope-note">ตัวเลขชุดนี้นับ<strong>ทั้งระบบ</strong> ไม่ขึ้นกับช่วงวันที่ที่เลือกด้านบน</p>` + cards.map(card => `\n    <button type="button" class="process-control-card ${card.tone}" onclick="setView('${card.view}')">\n      <i data-lucide="${card.icon}" aria-hidden="true"></i>\n      <span>${labelPairHtml(card.th, card.en)}<em>${safeHtml(labelPair(card.hintTh, card.hintEn).main)}</em></span>\n      <strong>${card.value}</strong>\n    </button>\n  `).join("");
    if (window.lucide?.createIcons) window.lucide.createIcons();
}

function openOrderFromMatrix(houseNumber) {
    state.selectedHouse = houseNumber;
    setView("orders");
    renderOrderCards();
    renderTimeline();
}

function renderDocumentMatrix() {
    const box = $("#documentMatrix");
    if (!box) return;
    const rows = state.dashboard?.metrics?.documentMatrix || [];
    if (!rows.length) {
        box.innerHTML = `<div class="empty-state">${localizeText("ยังไม่มีรายการเอกสารที่ต้องตรวจ / No document checklist items yet")}</div>`;
        return;
    }
    const items = rows.slice(0, 12).map(row => {
        const missingLabels = (row.labels || []).filter(item => !item.checked).map(item => item.label || item.key).slice(0, 3);
        const readyText = row.ready ? labelPair("พร้อมส่ง Terminal", "Ready for terminal") : labelPair("เอกสารยังไม่ครบ", "Documents pending");
        const missingText = missingLabels.length ? `${labelPair("ขาด", "Missing").main}: ${missingLabels.map(safeHtml).join(", ")}` : labelPair("ตรวจครบแล้ว", "All checked").main;
        return `\n      <button type="button" class="document-matrix-row ${row.ready ? "ready" : "pending"}" onclick="openOrderFromMatrix('${safeHtml(row.houseNumber)}')">\n        <span>\n          <b>${safeHtml(row.houseNumber)}</b>\n          <em>${safeHtml(row.customerName || "-")} · ${safeHtml(row.flightNo || "-")}</em>\n        </span>\n        <span>\n          <b>${safeHtml(row.terminal || "-")}</b>\n          <em>${safeHtml(row.workDate || "-")} · ${safeHtml(row.approvalStatus || "-")}</em>\n        </span>\n        <span class="doc-matrix-status">\n          <b>${safeHtml(readyText.main)}</b>\n          <em>${safeHtml(missingText)}</em>\n        </span>\n      </button>`;
    }).join("");
    const pending = rows.filter(row => !row.ready).length;
    box.innerHTML = `\n    <div class="document-matrix-summary">\n      <strong>${rows.length}</strong><span>${localizeText("งานที่อยู่ในเอกสารส่งออก / export document jobs")}</span>\n      <strong>${pending}</strong><span>${localizeText("ยังต้องตรวจเอกสาร / pending document check")}</span>\n    </div>\n    <div class="document-matrix-list">${items}</div>`;
}

function renderDailyChart() {
    const labels = $("#dailyChartLabels");
    const path = $("#dailyChartPath");
    const pointsLayer = $("#dailyChartPoints");
    const valuesLayer = $("#dailyChartValues");
    const subtitle = $("#dailyChartSubtitle");
    if (!labels || !path) return;
    const keys = dateRangeKeys(state.filters.dateFrom, state.filters.dateTo).slice(-31);
    const jobs = dashboardFilteredJobs();
    const counts = keys.map(key => jobs.filter(job => jobDateKey(job) === key).length);
    const max = Math.max(1, ...counts);
    const left = 44;
    const width = 632;
    const top = 24;
    const height = 140;
    const step = keys.length > 1 ? width / (keys.length - 1) : 0;
    const points = keys.map((key, index) => {
        const x = left + step * index;
        const y = top + height - counts[index] / max * height;
        return [ x, y ];
    });
    const linePath = points.length ? points.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(" ") : "M44 164 L676 164";
    path.setAttribute("d", linePath);
    const areaEl = $("#dailyChartArea");
    if (areaEl) {
        if (points.length > 1) {
            const bottom = top + height;
            areaEl.setAttribute("d", linePath + ` L${points[points.length - 1][0].toFixed(1)} ${bottom} L${points[0][0].toFixed(1)} ${bottom} Z`);
        } else {
            areaEl.setAttribute("d", "");
        }
    }
    labels.innerHTML = keys.map((key, index) => {
        const x = left + step * index;
        const labelDate = new Date(`${key}T00:00:00`);
        const text = labelDate.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "2-digit"
        });
        const visible = keys.length <= 14 || index % Math.ceil(keys.length / 10) === 0 || index === keys.length - 1;
        return visible ? `<text x="${x.toFixed(0)}" y="196">${text}</text>` : "";
    }).join("");
    if (pointsLayer) {
        pointsLayer.innerHTML = points.map((point, index) => `<circle cx="${point[0].toFixed(1)}" cy="${point[1].toFixed(1)}" r="5" data-chart-date="${keys[index]}" data-chart-count="${counts[index]}"></circle>`).join("");
        pointsLayer.querySelectorAll("circle").forEach(circle => {
            circle.addEventListener("mousemove", event => showChartTooltip(event, `${circle.dataset.chartDate}: ${circle.dataset.chartCount} งาน`, "Daily order volume"));
            circle.addEventListener("mouseleave", hideChartTooltip);
        });
    }
    if (valuesLayer) {
        const avg = counts.length ? counts.reduce((s, c) => s + c, 0) / counts.length : 0;
        const avgY = top + height - avg / max * height;
        const maxIdx = counts.indexOf(Math.max(...counts));
        valuesLayer.innerHTML = `\n      <line x1="${left}" x2="${left + width}" y1="${avgY.toFixed(1)}" y2="${avgY.toFixed(1)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="5 4"></line>\n      <text x="${(left + width).toFixed(0)}" y="${Math.max(12, avgY - 5).toFixed(1)}" text-anchor="end" fill="#94a3b8">เฉลี่ย ${avg.toFixed(1)}</text>\n    ` + points.map((point, index) => {
            const showLabel = index === maxIdx || index === points.length - 1;
            return showLabel ? `<text x="${point[0].toFixed(1)}" y="${Math.max(14, point[1] - 12).toFixed(1)}">${counts[index]}</text>` : "";
        }).join("");
    }
    if (subtitle) subtitle.textContent = `${formatDashDate(state.filters.dateFrom)} ถึง ${formatDashDate(state.filters.dateTo)} · ${jobs.length} งาน`;
}

function statusBuckets(jobs = dashboardFilteredJobs()) {
    return [ {
        key: "Inbound",
        label: "Inbound",
        color: "#2563eb",
        count: jobs.filter(job => [ "Inbound", "PickupStarted", "DocumentChecked", "InboundOpened", "HouseIdentified" ].includes(job.status)).length
    }, {
        key: "Storage",
        label: "Storage",
        color: "#635bff",
        count: jobs.filter(job => [ "Stored" ].includes(job.status)).length
    }, {
        key: "Prep",
        label: "Prep",
        color: "#a8b4c6",
        count: jobs.filter(job => [ "Pending", "ReadyForTerminal", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved" ].includes(job.status)).length
    }, {
        key: "Terminal",
        label: "Terminal",
        color: "#f59e0b",
        count: jobs.filter(job => [ "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "InvoiceDrafted", "InvoiceSent" ].includes(job.status)).length
    }, {
        key: "Final",
        label: "Final",
        color: "#10b981",
        count: jobs.filter(job => [ "Billed", "Completed" ].includes(job.status)).length
    } ];
}

function jobAgeDays(job) {
    const base = job.pickupDate ? new Date(job.pickupDate + "T00:00:00+07:00") : job.createdAt ? new Date(job.createdAt) : null;
    if (!base || isNaN(base.getTime())) return null;
    return Math.max(0, Math.floor((Date.now() - base.getTime()) / 864e5));
}

function dimensionBuckets(dim) {
    const jobs = dashboardFilteredJobs();
    const palette = [ "#2563eb", "#635bff", "#10b981", "#f59e0b", "#ef4444", "#14b8a6", "#ec4899", "#8b5cf6", "#f97316", "#64748b" ];
    const topN = (keyFn, labelFn) => {
        const map = {};
        jobs.forEach(j => {
            const k = keyFn(j) || "ไม่ระบุ";
            map[k] ||= {
                count: 0,
                risk: 0
            };
            map[k].count += 1;
            if (j.redFlag || [ "XRayHold", "ReXRayRequired" ].includes(j.status)) map[k].risk += 1;
        });
        return Object.entries(map).sort((a, b) => b[1].count - a[1].count).slice(0, 10).map(([k, v], i) => ({
            label: labelFn ? labelFn(k) : k,
            count: v.count,
            risk: v.risk,
            color: palette[i % palette.length]
        }));
    };
    if (dim === "customer") return topN(j => j.customerName);
    if (dim === "flight") return topN(j => j.flightNo);
    if (dim === "aging") {
        const buckets = [ {
            label: "0-1 วัน",
            min: 0,
            max: 1,
            color: "#10b981"
        }, {
            label: "2-3 วัน",
            min: 2,
            max: 3,
            color: "#2563eb"
        }, {
            label: "4-7 วัน",
            min: 4,
            max: 7,
            color: "#f59e0b"
        }, {
            label: "8+ วัน",
            min: 8,
            max: 9e9,
            color: "#ef4444"
        } ];
        return buckets.map(b => ({
            label: b.label,
            color: b.color,
            risk: 0,
            count: jobs.filter(j => {
                const d = jobAgeDays(j);
                return d !== null && d >= b.min && d <= b.max && ![ "Billed", "Completed" ].includes(j.status);
            }).length
        }));
    }
    if (dim === "billing") {
        return [ {
            label: "รอ CS ยืนยัน",
            color: "#f59e0b",
            risk: 0,
            count: jobs.filter(j => !j.csConfirmed).length
        }, {
            label: "ระหว่างปฏิบัติการ",
            color: "#2563eb",
            risk: 0,
            count: jobs.filter(j => j.csConfirmed && ![ "Completed", "PendingBillingReview", "ReadyForBilling", "InvoiceDrafted", "InvoiceSent", "Billed" ].includes(j.status)).length
        }, {
            label: "รอตรวจเอกสารบิล",
            color: "#8b5cf6",
            risk: 0,
            count: jobs.filter(j => j.status === "PendingBillingReview").length
        }, {
            label: "พร้อมวางบิล",
            color: "#f97316",
            risk: 0,
            count: jobs.filter(j => j.status === "ReadyForBilling" || j.readyForBilling).length
        }, {
            label: "ส่ง Invoice แล้ว",
            color: "#14b8a6",
            risk: 0,
            count: jobs.filter(j => j.status === "InvoiceSent").length
        }, {
            label: "วางบิลแล้ว",
            color: "#10b981",
            risk: 0,
            count: jobs.filter(j => j.status === "Billed").length
        } ];
    }
    if (dim === "staff") {
        const users = state.dashboard?.staffStats || [];
        const byDriver = topN(j => {
            if (!j.driverId) return "ยังไม่จ่ายงาน";
            const u = (state.users || []).find(x => x.id === j.driverId);
            return u?.name || j.driverId;
        });
        return byDriver;
    }
    return statusBuckets(jobs);
}

const DIM_TITLES = {
    status: "สัดส่วนสถานะ",
    customer: "งานตามลูกค้า (Top 10)",
    flight: "งานตาม Flight (Top 10)",
    aging: "อายุงานค้าง (ยังไม่จบ)",
    billing: "Billing Readiness",
    staff: "งานตามคนขับ"
};

function renderStatusDistribution() {
    const container = $("#statusBarsContainer");
    const totalLabel = $("#statusTotalLabel");
    if (!container) return;
    const dim = state.dashDim || "status";
    document.querySelectorAll("#dimTabs button").forEach(b => b.classList.toggle("active", b.dataset.dim === dim));
    const buckets = dimensionBuckets(dim);
    const total = Math.max(1, buckets.reduce((sum, b) => sum + b.count, 0));
    if (totalLabel) totalLabel.textContent = `${DIM_TITLES[dim] || ""} · รวม ${total} งาน`;
    const maxCount = Math.max(1, ...buckets.map(b => b.count));
    container.innerHTML = buckets.map(b => {
        const pct = (b.count / total * 100).toFixed(1);
        const w = (b.count / maxCount * 100).toFixed(1);
        return `<div class="shbar-row" data-status-tooltip="${safeHtml(b.label)}" data-status-count="${b.count}">\n      <div class="shbar-label"><span class="shbar-dot" style="background:${b.color}"></span><span title="${safeHtml(b.label)}">${safeHtml(b.label)}</span></div>\n      <div class="shbar-track"><div class="shbar-fill" style="width:${w}%;background:${b.color}"></div></div>\n      <div class="shbar-meta"><span class="shbar-count">${b.count}</span><span class="shbar-pct">${pct}%</span>${b.risk ? `<span class="shbar-risk">${b.risk}</span>` : ""}</div>\n    </div>`;
    }).join("") || `<div class="empty-state compact">ไม่มีข้อมูลในมุมมองนี้</div>`;
    container.querySelectorAll(".shbar-row").forEach(row => {
        row.addEventListener("mousemove", e => showChartTooltip(e, `${row.dataset.statusTooltip}: ${row.dataset.statusCount} งาน`, DIM_TITLES[dim] || ""));
        row.addEventListener("mouseleave", hideChartTooltip);
    });
}

function showChartTooltip(event, title, detail = "") {
    const tooltip = $("#chartTooltip");
    if (!tooltip) return;
    tooltip.innerHTML = `${escapeCell(title)}${detail ? `<span>${escapeCell(detail)}</span>` : ""}`;
    tooltip.style.left = `${Math.min(window.innerWidth - 260, event.clientX + 14)}px`;
    tooltip.style.top = `${Math.max(12, event.clientY + 14)}px`;
    tooltip.classList.add("show");
}

function hideChartTooltip() {
    $("#chartTooltip")?.classList.remove("show");
}

function openExportConfirm(type) {
    state.filters.dateFrom = $("#dashboardDateFrom")?.value || dateOffsetValue(-29);
    state.filters.dateTo = $("#dashboardDateTo")?.value || dateOffsetValue(0);
    state.filters.status = $("#dashboardStatusFilter")?.value || "All";
    if (state.filters.dateFrom > state.filters.dateTo) {
        [state.filters.dateFrom, state.filters.dateTo] = [ state.filters.dateTo, state.filters.dateFrom ];
    }
    persistDashboardFilters();
    renderMetrics();
    renderDailyChart();
    renderStatusDistribution();
    renderRecentOrders();
    state.pendingExportType = type;
    const rows = exportRows();
    $("#exportConfirmType").textContent = type.toUpperCase();
    $("#exportConfirmFrom").textContent = state.filters.dateFrom;
    $("#exportConfirmTo").textContent = state.filters.dateTo;
    $("#exportConfirmStatus").textContent = state.filters.status === "All" ? "ทั้งหมด / All" : state.filters.status;
    $("#exportConfirmCount").textContent = rows.length;
    const modal = $("#exportConfirmModal");
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    applyLanguage(modal);
}

function closeExportConfirm() {
    state.pendingExportType = null;
    const modal = $("#exportConfirmModal");
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
}

function confirmPendingExport() {
    const type = state.pendingExportType;
    closeExportConfirm();
    if (type === "pdf") exportDashboardPdf();
    if (type === "excel") exportDashboardExcel();
    if (type === "image") exportDashboardImage();
}

function loadSettingsForm() {
    if (!$("#settingSystemName")) return;
    $("#settingSystemName").value = localStorage.getItem("smartLogisticsSystemName") || "S.C.D.TRANSPORT";
    $("#settingDefaultLanguage").value = localStorage.getItem("smartLogisticsLang") || state.lang || "th";
    $("#settingDefaultRange").value = localStorage.getItem("smartLogisticsDefaultRange") || "10";
}

// Plan e-mail import rounds (SRS 3.2).
function importScheduleLabel(s) {
    if (!s) return "-";
    if (s.mode === "fixed") return `ตามเวลา ${s.times.join(", ")} น.`;
    if (s.mode === "interval") return `ทุก ${s.intervalMinutes === 60 ? "1 ชั่วโมง" : s.intervalMinutes + " นาที"}`;
    return "ดึงทันที";
}
function renderImportSchedule(s) {
    if (!s) return;
    const round = $("#settingImportRound"), waiting = $("#settingImportWaiting");
    if (round) round.textContent = importScheduleLabel(s);
    if (waiting) { waiting.textContent = s.waitingFiles ? `รอ ${s.waitingFiles} ไฟล์` : "ไม่มีค้าง"; waiting.className = `pill ${s.waitingFiles ? "pending" : "completed"}`; }
    const card = $("#importScheduleCard");
    if (!card) return;
    card.hidden = currentWebUser()?.role !== "Admin";
    const form = $("#importScheduleForm");
    form.querySelectorAll('input[name="mode"]').forEach(input => { input.checked = input.value === s.mode; });
    $("#importTimes").value = (s.times || []).join(", ");
    $("#importInterval").value = String(s.intervalMinutes || 30);
    $("#importScheduleInfo").textContent = `${importScheduleLabel(s)} · ไฟล์รอเข้า ${s.waitingFiles || 0} ไฟล์ · รอบล่าสุด ${s.lastRunAt ? formatBangkok(s.lastRunAt) : "-"} · รอบถัดไป ${s.mode === "immediate" ? "ทันทีที่มีอีเมล" : formatBangkok(s.nextRunAt)}`;
}
document.addEventListener("submit", event => {
    const form = event.target.closest?.("#importScheduleForm");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        const mode = form.querySelector('input[name="mode"]:checked')?.value || "immediate";
        const times = $("#importTimes").value.split(/[\s,]+/).filter(Boolean).map(t => t.length === 4 ? "0" + t : t);
        const data = await api("/api/integrations/import-schedule", { mode, times, intervalMinutes: Number($("#importInterval").value) });
        renderImportSchedule(data.schedule);
        toast(`บันทึกรอบดึงอีเมลแล้ว · ${importScheduleLabel(data.schedule)}`);
    });
});

async function loadIntegrationStatus() {
    const setStatus = (nameId, statusId, name, configured) => {
        const nameEl = $(nameId);
        const statusEl = $(statusId);
        if (nameEl) nameEl.textContent = name;
        if (statusEl) {
            statusEl.textContent = configured ? "Active" : "Not configured";
            statusEl.className = `pill ${configured ? "completed" : "pending"}`;
        }
    };
    try {
        const data = await api("/api/integrations/status", null, "GET");
        setStatus("#settingDatabaseName", "#settingDatabaseStatus", data.persistence?.database || "Server state", Boolean(data.persistence?.configured));
        setStatus("#settingStorageName", "#settingStorageStatus", data.persistence?.storage || "Server storage", Boolean(data.persistence?.configured));
        setStatus("#settingN8nName", "#settingN8nStatus", data.n8n?.configured ? "Webhook configured" : "Webhook key missing", Boolean(data.n8n?.configured));
        setStatus("#settingLineName", "#settingLineStatus", data.line?.configured ? "Webhook configured" : "Webhook URL missing", Boolean(data.line?.configured));
        setStatus("#settingTelegramName", "#settingTelegramStatus", data.telegram?.configured ? (data.telegram.enabled ? "ส่งเข้ากลุ่มแล้ว" : "ปิดการส่งอยู่") : "ยังไม่ได้ตั้งค่า", Boolean(data.telegram?.configured && data.telegram?.enabled));
        renderImportSchedule(data.importFeed?.schedule);
    } catch {
        [ ["#settingDatabaseName", "#settingDatabaseStatus"], ["#settingStorageName", "#settingStorageStatus"], ["#settingN8nName", "#settingN8nStatus"], ["#settingLineName", "#settingLineStatus"], ["#settingTelegramName", "#settingTelegramStatus"] ].forEach(([nameId, statusId]) => {
            setStatus(nameId, statusId, "ตรวจสอบสถานะไม่สำเร็จ", false);
        });
    }
}

/* ══════════ แจ้งเตือน Telegram (Admin) ══════════ */
const TELEGRAM_RESULT_LABEL = { Sent: "ส่งแล้ว", NotConfigured: "ยังไม่ได้ตั้งค่า", Paused: "ปิดการส่งอยู่", Timeout: "หมดเวลา", Failed: "ส่งไม่สำเร็จ" };

function renderTelegramSettings(settings) {
    const pill = $("#telegramStatusPill"), summary = $("#telegramSummary");
    const on = settings.configured && settings.enabled;
    if (pill) { pill.textContent = on ? "เปิดใช้งาน" : settings.configured ? "ปิดอยู่" : "ยังไม่ได้ตั้งค่า"; pill.className = `pill ${on ? "completed" : "pending"}`; }
    const parts = [];
    if (settings.source === "admin") {
        parts.push(`บอท ${settings.botUsername ? "@" + settings.botUsername : "-"} · กลุ่มหลัก ${settings.chatTitle || settings.chatId}`);
        if (settings.whChatId) parts.push(`กลุ่มคลัง ${settings.whChatTitle || settings.whChatId}`);
        const by = state.users?.find?.(u => u.id === settings.updatedBy);
        if (settings.updatedAt) parts.push(`แก้ล่าสุด ${formatBangkok(settings.updatedAt)}${by ? " โดย " + by.name : ""}`);
        if (settings.lastTest) parts.push(`ทดสอบล่าสุด ${formatBangkok(settings.lastTest.at)}: ${settings.lastTest.ok ? "ส่งได้" : "ส่งไม่สำเร็จ"}`);
    } else if (settings.source === "server") {
        parts.push(`ตอนนี้ใช้ค่าที่ตั้งไว้บนเซิร์ฟเวอร์ (กลุ่ม ${settings.chatId}) · บันทึกจากหน้านี้จะใช้แทนค่าบนเซิร์ฟเวอร์`);
    } else {
        parts.push("ยังไม่ได้ตั้งค่า ระบบยังไม่ส่งแจ้งเตือนเข้า Telegram");
    }
    if (summary) summary.textContent = parts.join(" · ");
    const chat = $("#telegramChatId"), wh = $("#telegramWhChatId"), enabled = $("#telegramEnabled"), token = $("#telegramBotToken");
    if (chat && document.activeElement !== chat) chat.value = settings.chatId || "";
    if (wh && document.activeElement !== wh) wh.value = settings.whChatId || "";
    if (enabled) enabled.checked = settings.configured ? settings.enabled : true;
    if (token) { token.value = ""; token.placeholder = settings.source === "admin" ? "บันทึกไว้แล้ว · เว้นว่างเพื่อใช้ token เดิม" : "วาง token ที่ได้จาก @BotFather"; }
    const clear = $("#telegramClearBtn");
    if (clear) clear.hidden = settings.source !== "admin";
    const groups = $("#telegramGroupList");
    if (groups) groups.innerHTML = (settings.categories || []).map(group => `<label class="telegram-group"><input type="checkbox" data-telegram-group="${safeHtml(group.key)}" ${group.enabled ? "checked" : ""}> ${safeHtml(group.label)}<small>${TELEGRAM_GROUP_HINT[group.key] || ""}</small></label>`).join("");
}

const TELEGRAM_GROUP_HINT = {
    transport: "รถออกโรงงาน · ถึงสนามบิน · ถึง WH3 · รถร่วมถึง WH3 · ถึง Terminal",
    documents: "เอกสาร Shipping ครบ · EI ตีกลับใบตรวจปล่อย · ยกเลิกหลังผ่านศุลกากร",
    warehouse: "ใบ Cargo Transfer ให้ WH หาสินค้า · สินค้าถูกพัก · Re-X-Ray · สแกนไม่ตรงแผน",
    import: "งานใหม่ · ไฟล์เปลี่ยนงาน · House หายจากไฟล์ · ไฟล์อาจไม่ครบ",
    consol: "แผน Consol พร้อมดู · Master ใหม่ · ได้เลข Master · เปลี่ยนไฟลท์",
    people: "พนักงานกดลืมรหัส PIN ขอให้แอดมินรีเซ็ต"
};

async function toggleTelegramGroup(input) {
    const key = input.dataset.telegramGroup;
    const on = input.checked;
    input.disabled = true;
    try {
        const data = await api("/api/admin/telegram/categories", { enabled: { [key]: on } });
        renderTelegramSettings(data.settings);
        const label = (data.settings.categories || []).find(group => group.key === key)?.label || key;
        toast(on ? `เปิดส่ง “${label}” เข้า Telegram แล้ว` : `ปิดส่ง “${label}” เข้า Telegram แล้ว`);
    } catch (error) {
        input.checked = !on;
        toast(error.message || "บันทึกไม่สำเร็จ");
    } finally { input.disabled = false; }
}

async function loadTelegramSettings() {
    const card = $("#telegramSettingsCard");
    if (!card) return;
    card.hidden = currentWebUser()?.role !== "Admin";
    if (card.hidden) return;
    try {
        const data = await api("/api/admin/telegram", null, "GET");
        renderTelegramSettings(data.settings);
    } catch (error) {
        const summary = $("#telegramSummary");
        if (summary) summary.textContent = error.message || "โหลดการตั้งค่า Telegram ไม่สำเร็จ";
    }
}

async function saveTelegramSettings(event) {
    event.preventDefault();
    const button = $("#telegramSaveBtn");
    if (button) { button.disabled = true; button.textContent = "กำลังตรวจกับ Telegram…"; }
    try {
        const data = await api("/api/admin/telegram", {
            botToken: $("#telegramBotToken")?.value.trim() || "",
            chatId: $("#telegramChatId")?.value.trim() || "",
            whChatId: $("#telegramWhChatId")?.value.trim() || "",
            enabled: $("#telegramEnabled")?.checked !== false
        });
        renderTelegramSettings(data.settings);
        loadIntegrationStatus();
        toast("บันทึกการตั้งค่า Telegram แล้ว กด “ส่งข้อความทดสอบ” เพื่อเช็กในกลุ่ม");
    } catch (error) {
        toast(error.message || "บันทึกไม่สำเร็จ");
    } finally {
        if (button) { button.disabled = false; button.textContent = "ตรวจกับ Telegram แล้วบันทึก"; }
    }
}

async function testTelegramSettings(button) {
    button.disabled = true;
    try {
        const data = await api("/api/admin/telegram/test", {});
        renderTelegramSettings(data.settings);
        const detail = Object.entries(data.results).map(([group, result]) => `${group === "warehouse" ? "กลุ่มคลัง" : "กลุ่มหลัก"}: ${TELEGRAM_RESULT_LABEL[result] || result}`).join(" · ");
        toast(data.ok ? `ส่งข้อความทดสอบแล้ว ดูในกลุ่ม Telegram · ${detail}` : `ส่งไม่สำเร็จ · ${detail}`);
    } catch (error) {
        toast(error.message || "ส่งข้อความทดสอบไม่สำเร็จ");
    } finally { button.disabled = false; }
}

async function clearTelegramSettings(button) {
    if (!window.confirm("ลบการตั้งค่า Telegram ที่บันทึกจากหน้านี้?\n\nถ้าบนเซิร์ฟเวอร์ไม่มีค่าสำรอง ระบบจะหยุดส่งแจ้งเตือนเข้า Telegram")) return;
    button.disabled = true;
    try {
        const data = await api("/api/admin/telegram/clear", {});
        renderTelegramSettings(data.settings);
        loadIntegrationStatus();
        toast("ลบการตั้งค่า Telegram แล้ว");
    } catch (error) {
        toast(error.message || "ลบไม่สำเร็จ");
    } finally { button.disabled = false; }
}

function escapeCell(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function exportRows() {
    return dashboardFilteredJobs().map(job => ({
        house: job.houseNumber,
        status: job.status,
        customer: job.customerName,
        flight: job.flightNo,
        route: job.destination || job.routeType || "WH3",
        date: jobDateKey(job),
        flightTime: job.flightTimeLabel,
        amount: job.amount || 0,
        driver: job.driverName || "",
        plate: job.vehiclePlate || ""
    }));
}

function exportHtmlTable(rows) {
    return `\n    <table>\n      <thead>\n        <tr>\n          <th>House</th><th>Status</th><th>Customer</th><th>Flight</th><th>Route</th>\n          <th>Date</th><th>Flight Time</th><th>Amount</th><th>Driver</th><th>Vehicle</th>\n        </tr>\n      </thead>\n      <tbody>\n        ${rows.map(row => `\n          <tr>\n            <td>${escapeCell(row.house)}</td>\n            <td>${escapeCell(row.status)}</td>\n            <td>${escapeCell(row.customer)}</td>\n            <td>${escapeCell(row.flight)}</td>\n            <td>${escapeCell(row.route)}</td>\n            <td>${escapeCell(row.date)}</td>\n            <td>${escapeCell(row.flightTime)}</td>\n            <td>${escapeCell(row.amount)}</td>\n            <td>${escapeCell(row.driver)}</td>\n            <td>${escapeCell(row.plate)}</td>\n          </tr>\n        `).join("")}\n      </tbody>\n    </table>\n  `;
}

function exportDashboardPdf() {
    const rows = exportRows();
    const html = `<!doctype html>\n<html><head><meta charset="utf-8"><title>S.C.D.TRANSPORT Report</title>\n<style>\n  body{font-family:"TH Sarabun New","Sarabun","Leelawadee UI",Tahoma,sans-serif;margin:24px;color:#111827;font-size:18px}\n  h1{margin:0 0 8px;font-size:24px}\n  p{margin:0 0 18px;color:#475569}\n  table{width:100%;border-collapse:collapse;font-size:12px}\n  th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}\n  th{background:#eef4ff}\n  @media print{@page{size:A4 landscape;margin:12mm}}\n</style></head><body>\n  <h1>S.C.D.TRANSPORT Dashboard Report</h1>\n  <p>${escapeCell(state.filters.dateFrom)} - ${escapeCell(state.filters.dateTo)} · Status: ${escapeCell(state.filters.status)} · ${rows.length} jobs</p>\n  ${exportHtmlTable(rows)}\n  <script>window.onload=function(){window.print();};<\/script>\n</body></html>`;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
        toast("Browser บล็อกหน้าปริ้น กรุณาอนุญาต popup / Popup blocked");
        return;
    }
    reportWindow.document.write(html);
    reportWindow.document.close();
}

function exportDashboardExcel() {
    const rows = exportRows();
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>\n    <h1>S.C.D.TRANSPORT Dashboard Report</h1>\n    <p>${escapeCell(state.filters.dateFrom)} - ${escapeCell(state.filters.dateTo)} · Status: ${escapeCell(state.filters.status)} · ${rows.length} jobs</p>\n    ${exportHtmlTable(rows)}\n  </body></html>`;
    const blob = new Blob([ html ], {
        type: "application/vnd.ms-excel;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `SCD-Transport-${state.filters.dateFrom}-to-${state.filters.dateTo}.xls`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast("Export Excel แล้ว / Excel exported");
}

function exportDashboardImage() {
    const rows = exportRows();
    const jobs = dashboardFilteredJobs();
    const keys = dateRangeKeys(state.filters.dateFrom, state.filters.dateTo).slice(-10);
    const counts = keys.map(key => jobs.filter(job => jobDateKey(job) === key).length);
    const buckets = statusBuckets(jobs);
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 980;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f3f7fb";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 40, 34, 1320, 900, 24, true);
    ctx.fillStyle = "#111827";
    ctx.font = "700 38px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillText("S.C.D.TRANSPORT Dashboard Report", 80, 92);
    ctx.font = "500 24px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${state.filters.dateFrom} - ${state.filters.dateTo} · Status: ${state.filters.status} · ${rows.length} jobs`, 80, 126);
    const metricData = [ [ "Inbound", $("#metricInbound")?.textContent || "0", "#2563eb" ], [ "Outbound", $("#metricOutbound")?.textContent || "0", "#10b981" ], [ "Pending", $("#metricPendingJobs")?.textContent || "0", "#f59e0b" ], [ "Overdue", $("#metricOverdue")?.textContent || "0", "#ef4444" ] ];
    metricData.forEach((metric, index) => {
        const x = 80 + index * 310;
        ctx.fillStyle = "#f8fbff";
        roundRect(ctx, x, 160, 280, 110, 18, true);
        ctx.fillStyle = metric[2];
        roundRect(ctx, x + 22, 182, 46, 46, 14, true);
        ctx.fillStyle = "#111827";
        ctx.font = "700 42px 'TH Sarabun New', Sarabun, Arial";
        ctx.fillText(metric[1], x + 90, 216);
        ctx.font = "600 22px 'TH Sarabun New', Sarabun, Arial";
        ctx.fillStyle = "#64748b";
        ctx.fillText(metric[0], x + 90, 244);
    });
    drawReportLineChart(ctx, keys, counts, 80, 330, 760, 260);
    drawReportStatusBars(ctx, buckets, 910, 330, 370, 260);
    drawReportTable(ctx, rows.slice(0, 9), 80, 650, 1200);
    const link = document.createElement("a");
    link.download = `SCD-Transport-report-${state.filters.dateFrom}-to-${state.filters.dateTo}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast("ส่งออกภาพรายงานแล้ว / Image exported");
}

function roundRect(ctx, x, y, width, height, radius, fill) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
    if (fill) ctx.fill();
}

function drawReportLineChart(ctx, keys, counts, x, y, width, height) {
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x, y, width, height, 18, true);
    ctx.fillStyle = "#111827";
    ctx.font = "700 28px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillText("Daily Order Volume", x + 24, y + 42);
    const chartX = x + 48;
    const chartY = y + 74;
    const chartW = width - 92;
    const chartH = height - 118;
    ctx.strokeStyle = "#dbe5f1";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
        const gy = chartY + chartH / 3 * i;
        ctx.beginPath();
        ctx.moveTo(chartX, gy);
        ctx.lineTo(chartX + chartW, gy);
        ctx.stroke();
    }
    const max = Math.max(1, ...counts);
    const step = keys.length > 1 ? chartW / (keys.length - 1) : 0;
    const points = keys.map((key, index) => [ chartX + step * index, chartY + chartH - counts[index] / max * chartH ]);
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 5;
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point[0], point[1]) : ctx.moveTo(point[0], point[1]));
    ctx.stroke();
    points.forEach((point, index) => {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(point[0], point[1], 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "#111827";
        ctx.font = "700 20px 'TH Sarabun New', Sarabun, Arial";
        ctx.textAlign = "center";
        ctx.fillText(String(counts[index]), point[0], point[1] - 14);
        const label = new Date(`${keys[index]}T00:00:00`).toLocaleDateString("th-TH", {
            day: "2-digit",
            month: "2-digit"
        });
        ctx.fillStyle = "#64748b";
        ctx.font = "600 18px 'TH Sarabun New', Sarabun, Arial";
        ctx.fillText(label, point[0], y + height - 24);
    });
    ctx.textAlign = "left";
}

function drawReportStatusBars(ctx, buckets, x, y, width, height) {
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x, y, width, height, 18, true);
    ctx.fillStyle = "#111827";
    ctx.font = "700 28px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillText("Status Distribution", x + 24, y + 42);
    const total = Math.max(1, buckets.reduce((sum, bucket) => sum + bucket.count, 0));
    buckets.forEach((bucket, index) => {
        const rowY = y + 78 + index * 34;
        ctx.fillStyle = bucket.color;
        roundRect(ctx, x + 24, rowY, 16, 16, 5, true);
        ctx.fillStyle = "#111827";
        ctx.font = "700 20px 'TH Sarabun New', Sarabun, Arial";
        ctx.fillText(bucket.label, x + 50, rowY + 14);
        ctx.fillStyle = "#e5edf7";
        roundRect(ctx, x + 160, rowY, 130, 16, 8, true);
        ctx.fillStyle = bucket.color;
        roundRect(ctx, x + 160, rowY, Math.max(6, 130 * bucket.count / total), 16, 8, true);
        ctx.fillStyle = "#111827";
        ctx.font = "700 20px 'TH Sarabun New', Sarabun, Arial";
        ctx.fillText(String(bucket.count), x + 306, rowY + 14);
    });
}

function drawReportTable(ctx, rows, x, y, width) {
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x, y, width, 230, 18, true);
    ctx.fillStyle = "#111827";
    ctx.font = "700 28px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillText("Filtered Jobs", x + 24, y + 40);
    const headers = [ "House", "Status", "Customer", "Flight", "Date", "Amount" ];
    const col = [ 0, 160, 330, 650, 790, 940 ];
    ctx.font = "700 18px 'TH Sarabun New', Sarabun, Arial";
    ctx.fillStyle = "#64748b";
    headers.forEach((header, index) => ctx.fillText(header, x + 24 + col[index], y + 76));
    rows.forEach((row, index) => {
        const rowY = y + 108 + index * 24;
        ctx.fillStyle = index % 2 ? "#ffffff" : "#f8fbff";
        ctx.fillRect(x + 16, rowY - 18, width - 32, 24);
        ctx.fillStyle = "#111827";
        ctx.font = "600 17px 'TH Sarabun New', Sarabun, Arial";
        [ row.house, row.status, row.customer, row.flight, row.date, money(row.amount) ].forEach((value, colIndex) => {
            ctx.fillText(String(value || "-").slice(0, colIndex === 2 ? 30 : 16), x + 24 + col[colIndex], rowY);
        });
    });
}

function adminUnopenedJobs() {
    // The queue used to preserve import order and the UI then showed only
    // the first 40 records. A job just confirmed by CS could therefore be
    // absent from the next step. Put newest approvals first so the hand-off
    // from CS to Transport is always visible immediately.
    return operationalJobs()
        .filter(job => job.csConfirmed && !job.cargoIssuedAt)
        .sort((a, b) => new Date(b.csConfirmedAt || b.updatedAt || 0) - new Date(a.csConfirmedAt || a.updatedAt || 0));
}

function adminIssuedCargoJobs() {
    return operationalJobs().filter(job => job.cargoIssuedAt).sort((a, b) => new Date(b.cargoIssuedAt) - new Date(a.cargoIssuedAt));
}

function adminQueueKey(job) {
    return [ job.pickupDate || toDateInput(job.flightTime) || "", job.customerName || "", job.pickupLocation || job.startPlace || "", job.flightNo || "" ].join("|");
}

function adminUnopenedGroups() {
    const map = new Map;
    for (const job of adminUnopenedJobs()) {
        const key = adminQueueKey(job);
        if (!map.has(key)) {
            map.set(key, {
                key: key,
                pickupDate: job.pickupDate || toDateInput(job.flightTime) || "-",
                customerName: job.customerName || "-",
                pickupLocation: job.pickupLocation || job.startPlace || "-",
                flightNo: job.flightNo || "-",
                jobs: []
            });
        }
        map.get(key).jobs.push(job);
    }
    return Array.from(map.values()).sort((a, b) => b.jobs.length - a.jobs.length);
}

function groupLabelFromJobs(jobs = []) {
    const first = jobs[0] || {};
    if (!jobs.length) return localizeText("ยังไม่ได้เลือกกลุ่มงาน / No group selected");
    const customer = first.customerName || "-";
    const date = first.pickupDate || toDateInput(first.flightTime) || "-";
    const flight = first.flightNo || "-";
    const place = first.pickupLocation || first.startPlace || "-";
    return `กลุ่มของ: ${customer} / ${date} / ${flight} / ${place}`;
}

function setGroupingContext(jobs = []) {
    state.selectedGroupLabel = groupLabelFromJobs(jobs);
    const label = $("#groupContextLabel");
    if (label) label.textContent = state.selectedGroupLabel;
}

function selectedWizardDriver() {
    const users = assignableUsers();
    const driverId = state.groupWizard.driverId || users[0]?.id || "";
    return users.find(user => user.id === driverId) || users[0] || null;
}

// "Add a House from another day or an affiliate": the auto group is one company, date and flight, but
// Houses of the same company on another day, or of a sister company (same leading name, e.g.
// CELESTICA ...), are often picked up on the same truck. Candidates are the same pool as the manual
// group (CS-confirmed, no Cargo yet); typing searches every waiting House.
const COMPANY_STOPWORDS = new Set([ "THE", "THAILAND", "THAI", "CO", "COMPANY", "LTD", "LIMITED", "PUBLIC", "PCL", "INC", "CORP", "CORPORATION", "GROUP", "INTERNATIONAL", "บริษัท", "จำกัด", "มหาชน" ]);
function companyRoot(name) {
    const words = String(name || "").toUpperCase().replace(/\([^)]*\)/g, " ").replace(/[^A-Z0-9\u0E00-\u0E7F]+/g, " ").split(" ").filter(Boolean);
    return words.find(word => word.length >= 3 && !COMPANY_STOPWORDS.has(word)) || "";
}
function companyName(name) { return String(name || "").trim().toUpperCase().replace(/\s+/g, " "); }
function groupWizardAddCandidates() {
    const group = state.groupWizard || {};
    const inGroup = new Set((group.jobs || []).map(job => job.houseNumber));
    const names = new Set((group.jobs || []).map(job => companyName(job.customerName)));
    const roots = new Set((group.jobs || []).map(job => companyRoot(job.customerName)).filter(Boolean));
    const keyword = String(group.addSearch || "").trim().toLowerCase();
    const rank = { same: 0, affiliate: 1, other: 2 };
    return adminUnopenedJobs().filter(job => !inGroup.has(job.houseNumber)).map(job => ({
        job, kind: names.has(companyName(job.customerName)) ? "same" : roots.has(companyRoot(job.customerName)) ? "affiliate" : "other"
    })).filter(item => keyword
        ? [ item.job.houseNumber, item.job.customerName, item.job.flightNo, item.job.pickupDate, item.job.onhandNumber ].join(" ").toLowerCase().includes(keyword)
        : item.kind !== "other")
      .sort((a, b) => rank[a.kind] - rank[b.kind] || String(a.job.pickupDate || "").localeCompare(String(b.job.pickupDate || "")) || String(a.job.houseNumber).localeCompare(String(b.job.houseNumber)))
      .slice(0, 30);
}
function groupWizardAddListHtml() {
    const items = groupWizardAddCandidates();
    const label = { same: "บริษัทเดียวกัน วันอื่น", affiliate: "บริษัทในเครือ", other: "บริษัทอื่น" };
    if (!items.length) return `<p class="wizard-add-empty">${state.groupWizard.addSearch ? "ไม่พบงานที่รอออกใบตามคำค้น" : "ไม่มีงานของบริษัทเดียวกันหรือบริษัทในเครือที่รอออกใบ พิมพ์ค้นหาเพื่อเลือกงานอื่น"}</p>`;
    return items.map(({ job, kind }) => `<div class="wizard-add-row">
        <span><strong>${safeHtml(job.houseNumber)}</strong><small>${safeHtml(job.customerName || "-")}</small></span>
        <span><small>${safeHtml(label[kind])}</small><small>รับ ${safeHtml(job.pickupDate || toDateInput(job.flightTime) || "-")} · ${safeHtml(job.flightNo || "-")} · ${safeHtml(jobPackingLabel(job))}</small></span>
        <button type="button" class="secondary" data-group-add-house="${safeHtml(job.houseNumber)}">+ เพิ่ม</button></div>`).join("");
}
function groupWizardAddPanelHtml() {
    const group = state.groupWizard;
    const base = new Set(group.baseHouses || []);
    const added = (group.jobs || []).filter(job => !base.has(job.houseNumber));
    const firstDate = (group.jobs || [])[0]?.pickupDate || "";
    const otherPlace = new Set((group.jobs || []).filter(job => (group.selectedHouses || []).includes(job.houseNumber)).map(job => job.pickupLocation || "")).size > 1;
    const otherDay = added.some(job => (job.pickupDate || "") !== firstDate);
    return `<section class="wizard-panel wizard-add-panel">
        <h4>เพิ่ม House วันอื่น / บริษัทในเครือ ให้ไปรถคันเดียวกัน</h4>
        <p>แสดงงานที่ CS ยืนยันแล้วและยังไม่ออกใบ ของบริษัทเดียวกันวันอื่นและบริษัทในเครือ (ชื่อขึ้นต้นเหมือนกัน) พิมพ์ค้นหาเพื่อเลือกงานของบริษัทอื่น</p>
        ${added.length ? `<p class="wizard-cs-warn">เพิ่มเข้ากลุ่มแล้ว ${added.length} House: ${added.map(job => safeHtml(job.houseNumber)).join(", ")}${otherDay ? " · มีงานต่างวันรับ ตรวจวันที่หัวใบในขั้น Preview" : ""}${otherPlace ? " · จุดรับสินค้าไม่เหมือนกัน ตรวจที่อยู่รับในขั้น Preview" : ""}</p>` : ""}
        <label class="wizard-add-search">ค้นหา House / บริษัท / Flight<input type="search" data-group-add-search value="${safeHtml(group.addSearch || "")}" placeholder="เช่น 4840 หรือ CELESTICA"></label>
        <div id="groupWizardAddList" class="wizard-add-list">${groupWizardAddListHtml()}</div>
      </section>`;
}
function groupWizardAddHouse(houseNumber) {
    const group = state.groupWizard;
    const job = adminUnopenedJobs().find(item => item.houseNumber === houseNumber);
    if (!group?.open || !job || (group.jobs || []).some(item => item.houseNumber === houseNumber)) return;
    group.jobs = [ ...(group.jobs || []), job ];
    group.selectedHouses = [ ...new Set([ ...(group.selectedHouses || []), houseNumber ]) ];
    group.issuePlan = null;
    updateGroupWizardPreview();
    renderGroupWizard();
    toast(`เพิ่ม ${houseNumber} เข้ากลุ่มแล้ว`);
}

function groupWizardSourceJobs() {
    return state.groupWizard.mode === "manual" ? adminUnopenedJobs() : state.groupWizard.jobs || [];
}

function groupWizardSelectedJobs() {
    const selected = new Set(state.groupWizard.selectedHouses || []);
    return groupWizardSourceJobs().filter(job => selected.has(job.houseNumber));
}

function wizardDragStart(event, houseNumber) {
    event.dataTransfer.setData("text/plain", houseNumber);
    event.dataTransfer.effectAllowed = "move";
}

function wizardDropJob(event, laneIndex) {
    event.preventDefault();
    const container = event.currentTarget;
    container.classList.remove("drag-over");
    const houseNumber = event.dataTransfer.getData("text/plain");
    if (!houseNumber) return;
    if (!state.groupWizard.jobLaneMap) state.groupWizard.jobLaneMap = {};
    state.groupWizard.jobLaneMap[houseNumber] = laneIndex;
    renderGroupWizard();
}

function wizardSetDriverCount(count) {
    count = Math.max(1, Math.min(30, Number(count) || 1));
    const users = driverUsers();
    const current = state.groupWizard.laneDrivers || [ state.groupWizard.driverId ];
    const newLanes = [];
    for (let i = 0; i < count; i++) {
        newLanes.push(current[i] || users[i]?.id || users[0]?.id || "");
    }
    state.groupWizard.laneDrivers = newLanes;
    state.groupWizard.laneVehicles = Array.from({ length: count }, (_, i) => (state.groupWizard.laneVehicles || [])[i] || "");
    state.groupWizard.driverCount = count;
    const jlm = state.groupWizard.jobLaneMap || {};
    Object.keys(jlm).forEach(house => {
        if (jlm[house] >= count) jlm[house] = 0;
    });
    renderGroupWizard();
}

function computeWizardPagesAndDrivers(selectedJobs) {
    const laneDrivers = state.groupWizard.laneDrivers || [ state.groupWizard.driverId ];
    const laneVehicles = state.groupWizard.mode === "outbound" ? [] : state.groupWizard.laneVehicles || [];
    const jobLaneMap = state.groupWizard.jobLaneMap || {};
    const _hpp = state.groupWizard?.mode === "outbound" ? 15 : HOUSES_PER_PAGE;
    if (laneDrivers.length <= 1) {
        return chunkArray(selectedJobs, _hpp).map(jobs => ({
            jobs: jobs,
            driverId: laneDrivers[0] || state.groupWizard.driverId,
            vehiclePlate: laneVehicles[0] || ""
        }));
    }
    const byLane = laneDrivers.map(() => []);
    const splits = state.groupWizard.mode === "outbound" ? {} : state.groupWizard.jobSplits || {};
    selectedJobs.forEach(job => {
        const shares = splits[job.houseNumber];
        if (Array.isArray(shares) && shares.filter(n => Number(n) > 0).length > 1) {
            shares.forEach((n, lane) => {
                if (Number(n) > 0 && lane < laneDrivers.length) byLane[lane].push({ ...job, pieceCount: Number(n), splitPieces: Number(n), splitOf: Number(job.pieceCount || 0) });
            });
            return;
        }
        const li = jobLaneMap[job.houseNumber] ?? 0;
        const idx = Math.min(li, laneDrivers.length - 1);
        byLane[idx].push(job);
    });
    const pages = [];
    byLane.forEach((laneJobs, i) => {
        if (!laneJobs.length) return;
        chunkArray(laneJobs, _hpp).forEach(chunk => {
            pages.push({
                jobs: chunk,
                driverId: laneDrivers[i],
                vehiclePlate: laneVehicles[i] || ""
            });
        });
    });
    return pages.length ? pages : [ {
        jobs: selectedJobs,
        driverId: laneDrivers[0],
        vehiclePlate: laneVehicles[0] || ""
    } ];
}

// A lane can run on a company fleet vehicle instead of the driver's own one.
function laneDriverWithPlate(user, plate) {
    return user && plate ? { ...user, vehiclePlate: plate } : user;
}

// Spread Houses over the lanes so each truck carries a similar number of pieces
// (largest House first onto the lightest lane).
function wizardAutoSplitByPieces() {
    const jobs = groupWizardSelectedJobs();
    const laneCount = (state.groupWizard.laneDrivers || [ state.groupWizard.driverId ]).length;
    if (laneCount < 2 || !jobs.length) return;
    const load = Array.from({ length: laneCount }, () => ({ pieces: 0, count: 0 }));
    const map = {};
    const splitSet = new Set(wizardSplitHouses());
    jobs.filter(job => splitSet.has(job.houseNumber)).forEach(job => {
        (state.groupWizard.jobSplits[job.houseNumber] || []).forEach((n, i) => { if (i < laneCount) load[i].pieces += Number(n) || 0; });
    });
    [ ...jobs ].filter(job => !splitSet.has(job.houseNumber)).sort((a, b) => Number(b.pieceCount || 0) - Number(a.pieceCount || 0)).forEach(job => {
        let best = 0;
        load.forEach((lane, i) => {
            if (lane.pieces < load[best].pieces || lane.pieces === load[best].pieces && lane.count < load[best].count) best = i;
        });
        map[job.houseNumber] = best;
        load[best].pieces += Number(job.pieceCount || 0);
        load[best].count += 1;
    });
    state.groupWizard.jobLaneMap = map;
    renderGroupWizard();
}

// Split one House over several lanes (trucks). Shares are cartons per lane and
// must add up to the House plan before the wizard can continue.
function wizardSplitHouses() {
    const splits = state.groupWizard.jobSplits || {};
    return Object.keys(splits).filter(house => Array.isArray(splits[house]));
}

function wizardStartSplit(house) {
    const job = groupWizardSourceJobs().find(item => item.houseNumber === house);
    const laneCount = (state.groupWizard.laneDrivers || [ state.groupWizard.driverId ]).length;
    if (!job || laneCount < 2) return;
    const total = Number(job.pieceCount || 0);
    const from = Math.min(state.groupWizard.jobLaneMap?.[house] ?? 0, laneCount - 1);
    const to = from === 0 ? 1 : 0;
    const shares = Array.from({ length: laneCount }, () => 0);
    shares[from] = Math.ceil(total / 2);
    shares[to] = total - shares[from];
    state.groupWizard.jobSplits = { ...(state.groupWizard.jobSplits || {}), [house]: shares };
    renderGroupWizard();
}

function wizardSplitProblems() {
    const splits = state.groupWizard.jobSplits || {};
    const laneCount = (state.groupWizard.laneDrivers || [ state.groupWizard.driverId ]).length;
    const selected = new Set(groupWizardSelectedJobs().map(job => job.houseNumber));
    return wizardSplitHouses().filter(house => selected.has(house)).map(house => {
        const job = groupWizardSourceJobs().find(item => item.houseNumber === house);
        const shares = splits[house].slice(0, laneCount).map(n => Number(n) || 0);
        const sum = shares.reduce((a, b) => a + b, 0), total = Number(job?.pieceCount || 0);
        if (shares.filter(n => n > 0).length < 2) return `${house} ต้องแบ่งอย่างน้อย 2 คัน`;
        if (shares.some(n => n < 0 || !Number.isInteger(n))) return `${house} จำนวนกล่องต้องเป็นจำนวนเต็ม`;
        if (sum !== total) return `${house} แบ่งรวม ${sum} จาก ${total} กล่อง`;
        const drivers = (state.groupWizard.laneDrivers || []).filter((_, i) => shares[i] > 0);
        if (new Set(drivers).size !== drivers.length) return `${house} ต้องแบ่งให้คนขับต่างคนกัน`;
        return "";
    }).filter(Boolean);
}

async function loadWizardFleetPlates() {
    if (state.fleetPlates) return;
    state.fleetPlates = [];
    if (![ "Admin", "Executive", "Team_Transport" ].includes(currentWebUser()?.role)) return;
    try {
        const data = await api("/api/fleet/directory", undefined, "GET");
        state.fleetPlates = (data?.vehicles || []).filter(v => v.plate).map(v => ({ plate: v.plate, primaryPlate: v.primaryPlate || "", vehicleType: v.vehicleType || "" }));
        if ($("#adminVehicleType") && !$("#adminVehicleType").value && $("#adminVehiclePlate")?.value) {
            fillAdminVehicleType();
            if (typeof renderCargoPreview === "function" && $("#view-admin")?.classList.contains("active")) renderCargoPreview();
            if (typeof updateAdminStepSummaries === "function") updateAdminStepSummaries();
        }
        if (state.groupWizard?.open && state.groupWizard.step === 2) renderGroupWizard();
    } catch (error) {
        state.fleetPlates = null;
    }
}

function updateGroupWizardPreview() {
    const jobs = groupWizardSelectedJobs();
    setGroupingContext(jobs);
    setGroupPreview(jobs, selectedWizardDriver());
}

function openGroupWizard({mode: mode = "auto", groupIndex: groupIndex = null, jobs: jobs = [], flightKey: flightKey = null, flight: flight = null} = {}) {
    const users = driverUsers();
    const firstDriver = users[0]?.id || "";
    let initDriverId = firstDriver;
    let initCrewCount = 1;
    let initLaneDrivers = [ firstDriver ];
    if (mode === "outbound") {
        const obSel = document.getElementById("obDriver");
        const obCrew = document.getElementById("obCrewCount");
        if (obSel?.value) initDriverId = obSel.value;
        initCrewCount = Math.max(1, Math.min(4, Number(obCrew?.value || 1)));
        initLaneDrivers = Array.from({
            length: initCrewCount
        }, (_, i) => users[i]?.id || initDriverId);
    }
    state.groupWizard = {
        open: true,
        mode: mode,
        step: 1,
        groupIndex: groupIndex,
        jobs: jobs,
        baseHouses: jobs.map(job => job.houseNumber),
        addSearch: "",
        selectedHouses: mode === "auto" || mode === "outbound" ? jobs.map(job => job.houseNumber) : [],
        driverId: initDriverId,
        laneDrivers: initLaneDrivers,
        laneVehicles: [],
        jobSplits: {},
        driverCount: initCrewCount,
        jobLaneMap: {},
        pageDrivers: {},
        currentPage: 0,
        search: "",
        pickFilter: "",
        pickCustomer: "",
        previewZoom: .82,
        ctfMeta: {},
        flightKey: flightKey,
        flight: flight
    };
    state.activeAutoGroupIndex = groupIndex;
    updateGroupWizardPreview();
    renderGroupWizard();
    $("#autoGroupModal")?.classList.add("show");
    $("#autoGroupModal")?.setAttribute("aria-hidden", "false");
}

function closeGroupWizard() {
    state.groupWizard.open = false;
    $("#autoGroupModal")?.classList.remove("show");
    $("#autoGroupModal")?.setAttribute("aria-hidden", "true");
}

// Step 1 filter: a customer picked from the list and/or typed text that matches
// House, customer, Flight, pickup date or destination.
function wizardPickVisibleJobs(jobs, text = "", customer = "") {
    const words = String(text || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    return jobs.filter(job => {
        if (customer && (job.customerName || "") !== customer) return false;
        if (!words.length) return true;
        const hay = [ job.houseNumber, job.customerName, job.flightNo, job.pickupDate, job.destination || job.routeType ].join(" ").toLowerCase();
        return words.every(word => hay.includes(word));
    });
}

function renderGroupWizard() {
    const modal = $("#autoGroupModal");
    if (!modal || !state.groupWizard.open) return;
    const mode = state.groupWizard.mode;
    const step = state.groupWizard.step;
    const selectedJobs = groupWizardSelectedJobs();
    const driver = selectedWizardDriver();
    const title = mode === "manual" ? "จัดกลุ่มเอง" : "จัดกลุ่มงานอัตโนมัติ";
    $("#autoGroupTitle").textContent = title;
    $("#autoGroupSummary").textContent = groupLabelFromJobs(selectedJobs.length ? selectedJobs : state.groupWizard.jobs);
    const _stepLabels = mode === "outbound" ? [ [ "สรุปกลุ่ม", "เลือกงาน" ], [ "แบ่งคนขับ", "Lane" ], [ "Preview CTF", "Preview" ] ] : [ [ "สรุปกลุ่ม", "เลือกงาน" ], [ "แบ่งคนขับ", "Lane" ], [ "Preview ใบ Cargo", "Preview" ] ];
    $("#autoGroupSteps").innerHTML = _stepLabels.map(([label, sub], index) => {
        const number = index + 1;
        return `<article class="wizard-step ${number === step ? "active" : ""} ${number < step ? "done" : ""}">\n      <strong>${number}</strong><span>${label}</span><small>${sub}</small>\n    </article>`;
    }).join("");
    if (step === 1) {
        const allGroupJobs = state.groupWizard.jobs || [];
        const selected = state.groupWizard.selectedHouses || [];
        const totalPcs = allGroupJobs.reduce((s, j) => s + Number(j.pieceCount || 0), 0);
        const selPicked = allGroupJobs.filter(j => selected.includes(j.houseNumber));
        const selPcs = selPicked.length ? csPackingSummary(selPicked) : "ยังไม่เลือก";
        const group = state.groupWizard;
        const pickText = group.pickFilter || "";
        const pickCustomer = group.pickCustomer || "";
        const visibleJobs = wizardPickVisibleJobs(allGroupJobs, pickText, pickCustomer);
        const filtering = Boolean(pickText.trim() || pickCustomer);
        const customerCounts = countBy(allGroupJobs, j => j.customerName || "-");
        const selectedJobsHere = allGroupJobs.filter(j => selected.includes(j.houseNumber));
        const selectedCustomers = [ ...new Set(selectedJobsHere.map(j => j.customerName || "-")) ];
        // Cards describe the picked jobs; several values read "N Flight" instead of showing only the first.
        const summaryOf = (key, unit) => {
            const pool = selectedJobsHere.length ? selectedJobsHere : allGroupJobs.slice(0, 1);
            const values = [ ...new Set(pool.map(key).filter(Boolean)) ];
            return values.length > 1 ? `${values.length} ${unit}` : (values[0] || "-");
        };
        const customerLabel = selectedCustomers.length > 1 ? `${selectedCustomers.length} บริษัท` : (selectedCustomers[0] || allGroupJobs[0]?.customerName || "-");
        const pickBar = allGroupJobs.length > 1 ? `
        <div class="wizard-pick-filter">
          <label class="wpf-field"><span>ค้นหา</span><input id="wizardPickFilter" type="search" autocomplete="off" value="${safeHtml(pickText)}" placeholder="พิมพ์ชื่อบริษัท เลข House หรือ Flight"></label>
          <label class="wpf-field"><span>บริษัท</span><select id="wizardPickCustomer">
            <option value="">ทุกบริษัท (${allGroupJobs.length} งาน)</option>
            ${customerCounts.map(([name, count]) => `<option value="${safeHtml(name)}" ${name === pickCustomer ? "selected" : ""}>${safeHtml(name)} (${count})</option>`).join("")}
          </select></label>
          ${filtering ? `<p class="wpf-result">แสดง ${visibleJobs.length} จาก ${allGroupJobs.length} งาน <button type="button" class="wpf-clear" data-wpf-clear>ล้างตัวกรอง</button></p>` : ""}
        </div>` : "";
        $("#autoGroupDetails").innerHTML = `\n      <section class="wizard-panel wizard-overview-panel">\n        <h3>1. สรุปกลุ่มงาน — เลือกงานที่จะออกใบรอบนี้</h3>\n        <div class="wizard-group-summary">\n          <article><span>บริษัท</span><strong>${safeHtml(customerLabel)}</strong></article>\n          <article><span>วันที่รับ</span><strong>${safeHtml(summaryOf(j => j.pickupDate, "วัน"))}</strong></article>\n          <article><span>Flight</span><strong>${safeHtml(summaryOf(j => j.flightNo, "Flight"))}</strong></article>\n          <article class="wos-sel"><span>เลือกแล้ว</span><strong>${selected.length} / ${allGroupJobs.length} งาน · ${safeHtml(selPcs)}</strong></article>\n        </div>${pickBar}\n        <div class="wizard-overview-actions">\n          <button class="woa-btn" type="button" data-woa-select="all">${filtering ? `เลือกที่แสดง (${visibleJobs.length})` : "เลือกทั้งหมด"}</button>\n          <button class="woa-btn secondary" type="button" data-woa-select="none">${filtering ? "ยกเลิกที่แสดง" : "ยกเลิกทั้งหมด"}</button>\n          <small class="woa-hint">งานที่ไม่เลือกจะยังอยู่ใน queue รอรอบถัดไป</small>\n        </div>\n        ${(() => {
            const waitCs = allGroupJobs.filter(j => !j.csConfirmed && selected.includes(j.houseNumber));
            return waitCs.length ? `<div class="wizard-cs-warn">${waitCs.length} งานที่เลือกยังไม่ผ่าน CS ยืนยัน — ติดตามใน "คิวงาน Transport" ก่อนจึงเปิดใบงานได้</div>` : "";
        })()}\n        <div class="wizard-overview-list">\n          <div class="wizard-overview-head">\n            <span></span><span>House</span><span>ลูกค้า / Flight</span><span>ปลายทาง</span><span>จำนวน</span>\n          </div>\n          ${visibleJobs.length ? "" : `<p class="wpf-empty">ไม่พบงานที่ตรงกับตัวกรอง</p>`}${visibleJobs.map(job => {
            const isSelected = selected.includes(job.houseNumber);
            return `<label class="wizard-overview-row ${isSelected ? "selected" : ""}">\n              <input type="checkbox" class="wizard-overview-check" value="${safeHtml(job.houseNumber)}" ${isSelected ? "checked" : ""}>\n              <span><strong>${safeHtml(job.houseNumber)}</strong>${job.csConfirmed ? "" : '<em class="cs-wait-badge">รอ CS</em>'}</span>\n              <span>${safeHtml(job.customerName || "-")}<small>${safeHtml(job.pickupDate || "-")} · ${safeHtml(job.flightNo || "-")}</small></span>\n              <span>${safeHtml(job.destination || job.routeType || "WH3")}</span>\n              <span>${safeHtml(jobPackingLabel(job))}</span>\n            </label>`;
        }).join("")}\n        </div>\n      </section>${group.mode === "auto" ? groupWizardAddPanelHtml() : ""}`;
    } else if (step === 2) {
        // Lanes carry only the Houses picked in step 1, not every unopened job.
        const sourceJobs = groupWizardSelectedJobs();
        const users = driverUsers();
        const laneDrivers = state.groupWizard.laneDrivers || [ state.groupWizard.driverId ];
        const driverCount = laneDrivers.length;
        const jobLaneMap = state.groupWizard.jobLaneMap || {};
        const lanePalette = [ "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16" ];
        const laneColors = {
            at: i => lanePalette[i % lanePalette.length]
        };
        const laneNames = {
            at: i => i < 26 ? String.fromCharCode(65 + i) : "A" + String.fromCharCode(39 + i)
        };
        const MAX_LANES = 30;
        const laneVehicles = state.groupWizard.laneVehicles || [];
        const showVehicle = state.groupWizard.mode !== "outbound";
        if (showVehicle) loadWizardFleetPlates();
        const fleetPlates = state.fleetPlates || [];
        const usedPlates = new Map();
        laneDrivers.forEach((did, i) => {
            const plate = laneVehicles[i] || users.find(u => u.id === did)?.vehiclePlate || "";
            if (plate && !usedPlates.has(plate)) usedPlates.set(plate, i);
        });
        const totalPiecesAll = sourceJobs.length ? csPackingSummary(sourceJobs) : "-";
        const splitMap = showVehicle ? state.groupWizard.jobSplits || {} : {};
        const splitProblems = showVehicle ? wizardSplitProblems() : [];
        const lanes = laneDrivers.map((did, i) => ({
            driverId: did,
            plate: laneVehicles[i] || "",
            driver: users.find(u => u.id === did),
            index: i,
            color: laneColors.at(i),
            letter: laneNames.at(i),
            jobs: sourceJobs.filter(job => !splitMap[job.houseNumber] && (jobLaneMap[job.houseNumber] ?? 0) === i),
            splitJobs: sourceJobs.filter(job => splitMap[job.houseNumber])
        }));
        lanes.forEach(lane => {
            lane.pieces = lane.jobs.reduce((sum, job) => sum + Number(job.pieceCount || 0), 0)
                + lane.splitJobs.reduce((sum, job) => sum + (Number(splitMap[job.houseNumber]?.[lane.index]) || 0), 0);
            lane.count = lane.jobs.length + lane.splitJobs.filter(job => Number(splitMap[job.houseNumber]?.[lane.index]) > 0).length;
            // Split shares are cartons per lane.
            const splitCtn = lane.splitJobs.reduce((sum, job) => sum + (Number(splitMap[job.houseNumber]?.[lane.index]) || 0), 0);
            lane.packing = lane.count ? csPackingSummary(lane.jobs, { CTN: splitCtn }) : "";
        });
        const splitCard = (lane, job) => {
            const total = Number(job.pieceCount || 0), shares = splitMap[job.houseNumber] || [];
            const sum = shares.slice(0, driverCount).reduce((a, b) => a + (Number(b) || 0), 0);
            return `<div class="wizard-job-card wizard-split-card ${sum !== total ? "invalid" : ""}" style="border-left:3px solid ${lane.color}">
                <strong>${safeHtml(job.houseNumber)} <em class="wizard-split-tag">แบ่งคัน</em></strong>
                <label class="wizard-split-row"><input type="number" min="0" step="1" inputmode="numeric" class="wizard-split-input" data-split-input="${safeHtml(job.houseNumber)}" data-lane-index="${lane.index}" value="${Number(shares[lane.index]) || 0}" aria-label="จำนวนกล่อง ${safeHtml(job.houseNumber)} บนสาย ${lane.letter}"><span>จาก ${total} กล่อง · รวม ${sum}</span></label>
                ${lane.index === 0 ? `<button type="button" class="wizard-split-cancel" data-split-cancel="${safeHtml(job.houseNumber)}">ยกเลิกแบ่ง</button>` : ""}
            </div>`;
        };
        const vehicleSelect = lane => {
            if (!showVehicle) return "";
            const own = lane.driver?.vehiclePlate ? `รถประจำ · ${safeHtml(lane.driver.vehiclePlate)}` : "รถประจำคนขับ";
            const opts = fleetPlates.filter(v => v.plate !== lane.driver?.vehiclePlate).map(v => {
                const taken = usedPlates.has(v.plate) && usedPlates.get(v.plate) !== lane.index;
                return `<option value="${safeHtml(v.plate)}" ${v.plate === lane.plate ? "selected" : ""} ${taken ? "disabled" : ""}>${safeHtml(v.plate)}${v.vehicleType ? " · " + safeHtml(v.vehicleType) : ""}${taken ? " (ใช้แล้ว)" : ""}</option>`;
            }).join("");
            return `<select class="wizard-lane-vehicle-select" data-lane-index="${lane.index}" aria-label="รถของสาย ${lane.letter}"><option value="">${own}</option>${opts}</select>`;
        };
        const unassigned = sourceJobs.filter(job => {
            const li = jobLaneMap[job.houseNumber] ?? 0;
            return li < 0 || li >= driverCount;
        });
        $("#autoGroupDetails").innerHTML = `\n      <section class="wizard-panel wizard-assign-panel">\n        <h3>2. แบ่งงานให้คนขับ</h3>\n        <div class="wizard-driver-count-bar">\n          <span class="wdc-label">เลือกจำนวนคนขับ</span>\n          <div class="wdc-segmented">\n            ${[ 1, 2, 3, 4 ].map(n => `\n              <button class="wdc-seg ${driverCount === n ? "active" : ""}" type="button" data-driver-count="${n}">\n                <strong>${n}</strong><small>คนขับ</small>\n              </button>`).join("")}\n            <div class="wdc-custom ${driverCount > 4 ? "active" : ""}" title="ระบุจำนวนเอง (สูงสุด 30)">\n              <button type="button" class="wdc-stepbtn" data-wdc-step="-1" aria-label="ลดจำนวนคนขับ">−</button>\n              <input id="wdcCustomCount" type="number" min="1" max="30" value="${driverCount}" aria-label="จำนวนคนขับ">\n              <button type="button" class="wdc-stepbtn" data-wdc-step="1" aria-label="เพิ่มจำนวนคนขับ">+</button>\n              <small>คนขับ</small>\n            </div>\n          </div>\n          <div class="wdc-info">\n            <span>${sourceJobs.length} งาน</span>\n            <span>·</span>\n            <span>ออก Cargo ประมาณ ${Math.ceil(sourceJobs.length / 5) + (driverCount > 1 ? " +" : "")} ใบ</span>\n            <span>·</span>\n            <span>รวม ${safeHtml(totalPiecesAll)}</span>\n          </div>\n          ${driverCount > 1 ? `<button type="button" class="wizard-auto-split" data-wizard-auto-split title="วาง House ใหญ่ก่อน ลงสายที่ชิ้นน้อยที่สุด">แบ่งอัตโนมัติตามจำนวนชิ้น</button>` : ""}\n        </div>\n        ${splitProblems.length ? `<p class="wizard-split-warning" role="alert">ตรวจการแบ่งคัน: ${splitProblems.map(safeHtml).join(" · ")}</p>` : ""}\n        <div class="wizard-lane-container" id="wizardLaneContainer">\n          ${lanes.map((lane, i) => `\n            <div class="wizard-driver-lane" data-lane-index="${i}"\n                 ondragover="event.preventDefault();event.currentTarget.classList.add('drag-over')"\n                 ondragleave="event.currentTarget.classList.remove('drag-over')"\n                 ondrop="wizardDropJob(event,${i})">\n              <div class="wizard-lane-header" style="border-left:3px solid ${lane.color}">\n                <span class="wizard-lane-badge" style="background:${lane.color}">${lane.letter}</span>\n                <select class="wizard-lane-driver-select" data-lane-index="${i}">\n                  ${users.map(u => `<option value="${safeHtml(u.id)}" ${u.id === lane.driverId ? "selected" : ""}>${safeHtml(u.name)}${u.vehiclePlate ? " · " + u.vehiclePlate : ""}</option>`).join("")}\n                </select>\n                ${vehicleSelect(lane)}\n                <span class="wizard-lane-count">${lane.count} งาน${lane.packing ? ` · ${safeHtml(lane.packing)}` : ""}</span>\n              </div>\n              <div class="wizard-lane-jobs">\n                ${lane.jobs.map(job => `\n                  <div class="wizard-job-card" draggable="true" data-house="${safeHtml(job.houseNumber)}"\n                       ondragstart="wizardDragStart(event,'${safeHtml(job.houseNumber)}')"\n                       style="border-left:3px solid ${lane.color}">\n                    <strong>${safeHtml(job.houseNumber)}</strong>\n                    <small>${safeHtml(job.pickupDate || "-")} · ${safeHtml(jobPackingLabel(job))}</small>${showVehicle && driverCount > 1 && Number(job.pieceCount) > 1 ? `<button type="button" class="wizard-split-btn" data-split-house="${safeHtml(job.houseNumber)}">แบ่งหลายคัน</button>` : ""}\n                  </div>`).join("")}${lane.splitJobs.map(job => splitCard(lane, job)).join("")}\n                ${lane.count === 0 && !lane.splitJobs.length ? `<div class="wizard-lane-empty">ลากงานมาวางที่นี่</div>` : ""}\n              </div>\n            </div>`).join("")}\n        </div>\n      </section>`;
    } else if (mode === "outbound") {
        const ctfMeta = state.groupWizard.ctfMeta || {};
        const totalPieces = selectedJobs.length ? csPackingSummary(selectedJobs) : "";
        const previewZoom = Number(state.groupWizard.previewZoom || .82);
        const previewPercent = Math.round(previewZoom * 100);
        const _computedPages = computeWizardPagesAndDrivers(selectedJobs);
        state.groupWizard._computedPages = _computedPages;
        const pages = _computedPages.map(p => p.jobs);
        const pageCount = pages.length || 1;
        const currentPage = Math.min(state.groupWizard.currentPage || 0, Math.max(0, pageCount - 1));
        const pageJobs = pages[currentPage] || [];
        const pageDriver = getPageDriver(currentPage);
        const users = driverUsers();
        const pageDriverId = pageDriver?.id ?? state.groupWizard.driverId;
        const ctfDriver = ctfMeta.driver || pageDriver?.name || "";
        const ctfPlate = ctfMeta.plate || pageDriver?.vehiclePlate || "";
        const ctfRows = pageJobs.map(j => ({
            houseNumber: j.houseNumber,
            flightNumber: j.flightNo || j.flightNumber || "",
            customerName: j.customerName || "",
            destination: j.destination || j.destAirport || "",
            pieces: j.pieceCount || j.pieces || "",
            awbNumber: j.awbNumber || ""
        }));
        const ctfHtml = pageJobs.length ? buildCtfPreviewHtml({
            driver: ctfDriver,
            plate: ctfPlate,
            velType: ctfMeta.velType || "6 ล้อ",
            tmo: ctfMeta.tmo || "INTER",
            relBy: ctfMeta.relBy || "",
            unloadBy: ctfMeta.unloadBy || "",
            rows: ctfRows,
            jobs: state.dashboard?.jobs || []
        }) : "";
        const flightSet = [ ...new Set(selectedJobs.map(j => j.flightNo || j.flightNumber).filter(Boolean)) ];
        const velTypeOpts = [ "6 ล้อ", "10 ล้อ", "รถตู้", "รถเก๋ง", "รถมอเตอร์ไซค์" ].map(v => `<option value="${v}" ${(ctfMeta.velType || "6 ล้อ") === v ? "selected" : ""}>${v}</option>`).join("");
        const tmoOpts = [ "INTER", "DOME", "OTHER" ].map(v => `<option value="${v}" ${(ctfMeta.tmo || "INTER") === v ? "selected" : ""}>${v}</option>`).join("");
        $("#autoGroupDetails").innerHTML = `\n      <section class="wizard-preview-layout">\n        <div class="wizard-left-panel">\n          <h3>3. ข้อมูลใบ Cargo Transfer Form</h3>\n          <div class="wizard-summary-grid wizard-summary-grid--3">\n            <article><span>จำนวน House</span><strong>${selectedJobs.length}</strong></article>\n            <article><span>Flight</span><strong>${flightSet.join(", ") || "-"}</strong></article>\n            <article><span>รวมจำนวน</span><strong>${safeHtml(totalPieces || "-")}</strong></article>\n          </div>\n          <div class="wizard-cargo-meta">\n            <h4>ข้อมูลผู้ขนส่ง / Carrier Info</h4>\n            <div class="wizard-meta-grid">\n              <label>คนขับ<input type="text" value="${safeHtml(ctfDriver)}" placeholder="ชื่อคนขับ" data-ctf-meta="driver" oninput="updateCtfWizardPreview()"></label>\n              <label>ทะเบียนรถ<input type="text" value="${safeHtml(ctfPlate)}" placeholder="ทะเบียน" data-ctf-meta="plate" oninput="updateCtfWizardPreview()"></label>\n              <label>ประเภทรถ<select data-ctf-meta="velType" onchange="updateCtfWizardPreview()">${velTypeOpts}</select></label>\n              <label>TMO<select data-ctf-meta="tmo" onchange="updateCtfWizardPreview()">${tmoOpts}</select></label>\n              <label>ผู้ปล่อย (WH)<input type="text" value="${safeHtml(ctfMeta.relBy || "")}" placeholder="ชื่อผู้ปล่อยของ" data-ctf-meta="relBy" oninput="updateCtfWizardPreview()"></label>\n              <label>ผู้รับ (Unload)<input type="text" value="${safeHtml(ctfMeta.unloadBy || "")}" placeholder="ชื่อผู้รับ" data-ctf-meta="unloadBy" oninput="updateCtfWizardPreview()"></label>\n            </div>\n          </div>\n          ${pageCount > 1 ? `<div class="wizard-page-nav">\n            <button type="button" class="wizard-page-btn" data-wizard-page="prev" ${currentPage === 0 ? "disabled" : ""}>‹ ก่อนหน้า</button>\n            <span class="wizard-page-label">ใบที่ <strong>${currentPage + 1}</strong> / ${pageCount}</span>\n            <button type="button" class="wizard-page-btn" data-wizard-page="next" ${currentPage >= pageCount - 1 ? "disabled" : ""}>ถัดไป ›</button>\n          </div>` : ""}\n          <div class="wizard-page-driver-row">\n            <label>คนขับ${pageCount > 1 ? ` — ใบที่ ${currentPage + 1}` : ""}</label>\n            <select id="wizardPageDriverSelect">\n              ${users.map(u => `<option value="${u.id}" ${u.id === pageDriverId ? "selected" : ""}>${safeHtml(u.name)}${u.vehiclePlate ? " / " + safeHtml(u.vehiclePlate) : ""}</option>`).join("")}\n            </select>\n          </div>\n          <div class="wizard-house-review">\n            <div class="wizard-review-head"><span>House</span><span>ลูกค้า / Flight</span><span>ปลายทาง</span><span>ชิ้น</span></div>\n            ${pageJobs.length ? pageJobs.map(job => `\n              <div class="wizard-review-row">\n                <span><strong>${safeHtml(job.houseNumber || "-")}</strong></span>\n                <span>${safeHtml(job.customerName || "-")}<small>${safeHtml(job.flightNo || job.flightNumber || "-")}</small></span>\n                <span>${safeHtml(job.destination || job.destAirport || "-")}</span>\n                <span>${safeHtml(job.pieceCount || job.pieces || "-")}</span>\n              </div>`).join("") : `<div class="empty-state compact">ไม่มีงานในหน้านี้</div>`}\n          </div>\n          ${pageCount > 1 ? `<p class="wizard-page-hint">CTF จะพิมพ์ทั้ง ${pageCount} ใบในคราวเดียว</p>` : ""}\n        </div>\n        <aside class="wizard-preview-side">\n          <div class="wizard-preview-toolbar">\n            <strong>Preview ใบ CTF${pageCount > 1 ? ` (ใบ ${currentPage + 1}/${pageCount})` : ""}</strong>\n            <div class="wizard-zoom-controls">\n              <button type="button" data-wizard-zoom="out">-</button>\n              <span>${previewPercent}%</span>\n              <button type="button" data-wizard-zoom="in">+</button>\n              <button type="button" data-wizard-zoom="reset">พอดี</button>\n            </div>\n          </div>\n          <div class="wizard-paper-preview wizard-paper-preview-side" style="--wizard-preview-zoom:${previewZoom}">\n            ${pageJobs.length ? `<div class="wizard-paper-canvas">${ctfHtml}</div>` : `<div class="empty-state">เลือก House ก่อนดู Preview CTF</div>`}\n          </div>\n        </aside>\n      </section>`;
    } else {
        const totalPieces = selectedJobs.length ? csPackingSummary(selectedJobs) : "";
        const previewZoom = Number(state.groupWizard.previewZoom || .82);
        const previewPercent = Math.round(previewZoom * 100);
        const _computedPages = computeWizardPagesAndDrivers(selectedJobs);
        state.groupWizard._computedPages = _computedPages;
        const pages = _computedPages.map(p => p.jobs);
        const pageCount = pages.length || 1;
        const currentPage = Math.min(state.groupWizard.currentPage || 0, Math.max(0, pageCount - 1));
        const pageJobs = pages[currentPage] || [];
        const pageDriver = getPageDriver(currentPage);
        const users = driverUsers();
        const pageDriverId = pageDriver?.id ?? state.groupWizard.driverId;
        const meta = state.groupWizard.meta || {};
        const baseData = cargoDataFromJobs(pageJobs.length ? pageJobs : [], pageDriver);
        const mergedContact = meta.contact ?? baseData.contact;
        const mergedTel = meta.tel ?? baseData.tel;
        const mergedPickupDate = meta.pickupDate ?? baseData.pickupDate;
        const mergedPickupTime = meta.pickupTime ?? baseData.pickupTime;
        const previewData = {
            ...baseData,
            contact: mergedContact,
            tel: mergedTel,
            pickupDate: mergedPickupDate,
            pickupTime: mergedPickupTime
        };
        const missingContact = !mergedContact;
        const missingTel = !mergedTel;
        $("#autoGroupDetails").innerHTML = `\n      <section class="wizard-preview-layout">\n        <div class="wizard-left-panel">\n          <h3>3. ยอดรวมและ Preview</h3>\n          <div class="wizard-summary-grid wizard-summary-grid--3">\n            <article><span>จำนวนใบ Cargo</span><strong>${pageCount} ใบ</strong></article>\n            <article><span>รวม House</span><strong>${selectedJobs.length}</strong></article>\n            <article><span>รวมจำนวน</span><strong>${safeHtml(totalPieces || "-")}</strong></article>\n          </div>\n          <div class="wizard-cargo-meta">\n            <h4>ข้อมูลในใบ Cargo</h4>\n            <div class="wizard-meta-grid">\n              <label class="${missingContact ? "meta-missing" : ""}">\n                ผู้ติดต่อ${missingContact ? " ⚠" : ""}\n                <input id="wizardMetaContact" type="text" value="${safeHtml(mergedContact)}" placeholder="ชื่อผู้ติดต่อ" data-wizard-meta="contact">\n              </label>\n              <label class="${missingTel ? "meta-missing" : ""}">\n                เบอร์โทร${missingTel ? " ⚠" : ""}\n                <input id="wizardMetaTel" type="tel" value="${safeHtml(mergedTel)}" placeholder="เบอร์โทรศัพท์" data-wizard-meta="tel">\n              </label>\n              <label>\n                วันที่รับ\n                <input id="wizardMetaPickupDate" type="date" value="${safeHtml(mergedPickupDate)}" data-wizard-meta="pickupDate">\n              </label>\n              <label>\n                เวลารับ\n                <input id="wizardMetaPickupTime" type="time" value="${safeHtml(mergedPickupTime)}" data-wizard-meta="pickupTime">\n              </label>\n            </div>\n          </div>\n          ${pageCount > 1 ? `\n          <div class="wizard-page-nav">\n            <button type="button" class="wizard-page-btn" data-wizard-page="prev" ${currentPage === 0 ? "disabled" : ""}>‹ ก่อนหน้า</button>\n            <span class="wizard-page-label">ใบที่ <strong>${currentPage + 1}</strong> / ${pageCount}</span>\n            <button type="button" class="wizard-page-btn" data-wizard-page="next" ${currentPage >= pageCount - 1 ? "disabled" : ""}>ถัดไป ›</button>\n          </div>` : ""}\n          <div class="wizard-page-driver-row">\n            <label>คนขับ${pageCount > 1 ? ` — ใบที่ ${currentPage + 1}` : ""}</label>\n            <select id="wizardPageDriverSelect">\n              ${users.map(u => `<option value="${u.id}" ${u.id === pageDriverId ? "selected" : ""}>${safeHtml(u.name)}${u.vehiclePlate ? ` / ${safeHtml(u.vehiclePlate)}` : ""} - ${safeHtml(staffRoleLabel(u.role))}</option>`).join("")}\n            </select>\n          </div>\n          ${wizardJoinRoundHtml(pageDriver, pageJobs)}\n          <div class="wizard-house-review">\n            <div class="wizard-review-head">\n              <span>House</span>\n              <span>ลูกค้า / Flight</span>\n              <span>ปลายทาง</span>\n              <span>จำนวน</span>\n            </div>\n            ${pageJobs.length ? pageJobs.map(job => `\n              <div class="wizard-review-row">\n                <span><strong>${safeHtml(job.houseNumber || "-")}</strong></span>\n                <span>${safeHtml(job.customerName || "-")}<small>${safeHtml(job.flightNo || "-")} · ${safeHtml(job.pickupDate || toDateInput(job.flightTime) || "-")}</small></span>\n                <span>${safeHtml(job.destination || job.routeType || "WH3")}</span>\n                <span>${safeHtml(jobPackingLabel(job))}</span>\n              </div>`).join("") : `<div class="empty-state compact">เลือก House ก่อนออกใบ Cargo</div>`}\n          </div>\n          ${pageCount > 1 ? `<p class="wizard-page-hint">ใบ Cargo จะถูกพิมพ์ทั้ง ${pageCount} ใบในคราวเดียว</p>` : ""}\n        </div>\n        <aside class="wizard-preview-side">\n          <div class="wizard-preview-toolbar">\n            <strong>Preview ใบ Cargo${pageCount > 1 ? ` (ใบ ${currentPage + 1}/${pageCount})` : ""}</strong>\n            <div class="wizard-zoom-controls">\n              <button type="button" data-wizard-zoom="out">-</button>\n              <span>${previewPercent}%</span>\n              <button type="button" data-wizard-zoom="in">+</button>\n              <button type="button" data-wizard-zoom="reset">พอดี</button>\n            </div>\n          </div>\n          <div class="wizard-paper-preview wizard-paper-preview-side" style="--wizard-preview-zoom:${previewZoom}">\n            ${pageJobs.length ? `<div class="wizard-paper-canvas">${cargoSheetHtml(previewData)}</div>` : `<div class="empty-state">เลือก House ก่อนออกใบ Cargo</div>`}\n          </div>\n        </aside>\n      </section>`;
    }
    $("#editAutoGroupBtn").textContent = "ย้อนกลับ";
    // Step 1 has nothing to go back to; the Cancel button is already there.
    $("#editAutoGroupBtn").hidden = step === 1;
    const _issueLabel = mode === "outbound" ? "พิมพ์ CTF" : "ออกใบ Cargo";
    $("#printAutoGroupBtn").textContent = step < 3 ? "ถัดไป" : _issueLabel;
    $("#printAutoGroupBtn").disabled = step === 3 && !selectedJobs.length;
    initializeIcons();
}

function groupWizardBackOrEdit() {
    if (!state.groupWizard.open) return;
    if (state.groupWizard.step > 1) {
        state.groupWizard.step -= 1;
        renderGroupWizard();
    } else {
        closeAutoGroupModal();
    }
}

async function groupWizardNextOrIssue() {
    if (!state.groupWizard.open) return;
    if (state.groupWizard.step < 3) {
        if (state.groupWizard.step === 1 && !groupWizardSelectedJobs().length) throw new Error("กรุณาเลือกงานอย่างน้อย 1 รายการ");
        if (state.groupWizard.step === 2 && !groupWizardSelectedJobs().length) throw new Error("กรุณาเลือก House อย่างน้อย 1 งาน");
        if (state.groupWizard.step === 2 && wizardSplitProblems().length) throw new Error(`ตรวจการแบ่งคันก่อน: ${wizardSplitProblems().join(" · ")}`);
        state.groupWizard.step += 1;
        renderGroupWizard();
        updateGroupWizardPreview();
        return;
    }
    const jobs = groupWizardSelectedJobs();
    if (!jobs.length) throw new Error("กรุณาเลือก House อย่างน้อย 1 งานก่อนออกใบ Cargo");
    const unconfirmed = jobs.filter(j => !j.csConfirmed);
    if (unconfirmed.length) throw new Error(`งาน ${unconfirmed.map(j => j.houseNumber).join(", ")} ยังรอ CS ยืนยัน Invoice — ไม่สามารถออกใบได้`);
    if (state.groupWizard.mode === "outbound") {
        const _pages = computeWizardPagesAndDrivers(jobs);
        const ctfMeta = state.groupWizard.ctfMeta || {};
        openCtfPrint(_pages.map((p, i) => {
            const pd = getPageDriver(i);
            return buildCtfPreviewHtml({
                driver: ctfMeta.driver || pd?.name || "",
                plate: ctfMeta.plate || pd?.vehiclePlate || "",
                velType: ctfMeta.velType || "6 ล้อ",
                tmo: ctfMeta.tmo || "INTER",
                relBy: ctfMeta.relBy || "",
                unloadBy: ctfMeta.unloadBy || "",
                rows: p.jobs.map(j => ({
                    houseNumber: j.houseNumber,
                    flightNumber: j.flightNo || j.flightNumber || "",
                    customerName: j.customerName || "",
                    destination: j.destination || j.destAirport || "",
                    pieces: j.pieceCount || j.pieces || "",
                    awbNumber: j.awbNumber || ""
                })),
                jobs: state.dashboard?.jobs || []
            });
        }).join(""));
        closeGroupWizard();
        toast(`เปิดหน้าพิมพ์ Cargo Transfer ${_pages.length} ชุดแล้ว`);
        return;
    }
    const pages = computeWizardPagesAndDrivers(jobs).map(page => {
        const driver = laneDriverWithPlate(assignableUsers().find(user => user.id === page.driverId), page.vehiclePlate);
        if (!driver) throw new Error("ไม่พบคนขับในแผน กรุณาเลือกใหม่");
        return { jobs: page.jobs.slice(), driver };
    });
    const meta = state.groupWizard.meta || {};
    const forms = pages.map(page => {
        const baseData = cargoDataFromJobs(page.jobs, page.driver);
        return cargoSheetHtml({
            ...baseData,
            contact: meta.contact ?? baseData.contact,
            tel: meta.tel ?? baseData.tel,
            pickupDate: meta.pickupDate ?? baseData.pickupDate,
            pickupTime: meta.pickupTime ?? baseData.pickupTime
        });
    });
    const planPages = pages.map(page => ({
        driverId: page.driver.id,
        driverName: page.driver.name || "", vehiclePlate: page.driver.vehiclePlate || "",
        jobs: page.jobs.map(job => ({ houseNumber: job.houseNumber, updatedAt: job.updatedAt || "", ...(job.splitPieces ? { splitPieces: job.splitPieces } : {}) })),
        ...(() => {
            const choice = page.jobs.some(job => job.splitPieces) ? null : wizardRoundChoice(page.driver.id);
            return choice ? { [choice.kind === "join" ? "joinBatchId" : "afterBatchId"]: choice.batchId } : {};
        })(),
        ...(String(state.groupWizard.driverNotes?.[page.driver.id] || "").trim() ? { driverNote: String(state.groupWizard.driverNotes[page.driver.id]).trim().slice(0, 300) } : {})
    }));
    const cargoHeader = { ...meta };
    if (JSON.stringify(state.groupWizard.issuePlan?.pages) !== JSON.stringify(planPages) || JSON.stringify(state.groupWizard.issuePlan?.cargoHeader) !== JSON.stringify(cargoHeader)) {
        state.groupWizard.issuePlan = { requestId: crypto.randomUUID(), pages: planPages, cargoHeader };
    }
    const data = await api("/api/admin/cargo-issue-plan", state.groupWizard.issuePlan);
    if (!data.ok || data.pageCount !== pages.length || data.jobs?.length !== jobs.length) throw new Error("ผลออกใบไม่ตรงแผน กรุณาโหลดข้อมูลตรวจสอบก่อนทำต่อ");
    const createdJobs = data.jobs;
    if (pages.some(page => page.jobs.some(job => !createdJobs.some(saved => saved.houseNumber === job.houseNumber && (Array.isArray(saved.splitLegs) && saved.splitLegs.length > 1
        ? saved.splitLegs.some(leg => leg.driverId === page.driver.id && (leg.vehiclePlate || "") === (page.driver.vehiclePlate || "") && Number(leg.pieceCount) === Number(job.splitPieces))
        : saved.driverId === page.driver.id && (saved.vehiclePlate || "") === (page.driver.vehiclePlate || "")))))) throw new Error("คนขับหรือทะเบียนในผลบันทึกไม่ตรง Preview กรุณาโหลดข้อมูลตรวจสอบ");
    if (data.dashboard) state.dashboard = data.dashboard;
    state.selectedManualHouses = state.selectedManualHouses.filter(house => !createdJobs.some(job => job.houseNumber === house));
    printMultipleCargoForms(forms, createdJobs.map(job => job.houseNumber));
    closeGroupWizard();
    renderAll();
    state.selectedHistoryHouse = createdJobs[0]?.houseNumber || jobs[0]?.houseNumber || "";
    setView("cargo-history");
    renderCargoHistory();
    const joinedCount = planPages.filter(page => page.joinBatchId).length;
    const nextTripCount = planPages.filter(page => page.afterBatchId).length;
    toast(`ออกใบ Cargo แล้ว ${createdJobs.length || jobs.length} งาน (${pages.length} ใบ)${joinedCount ? ` · เพิ่มเข้ารอบรถเดิม ${joinedCount} ใบ` : ""}${nextTripCount ? ` · เที่ยวถัดไป ${nextTripCount} ใบ` : ""} และย้ายไปประวัติใบ Cargo`);
}

function outboundPreparationJobs() {
    const closed = new Set([ "Billed", "ReadyForBilling" ]);
    return (state.dashboard?.jobs || []).filter(job => {
        if (closed.has(job.status)) return false;
        const route = String(job.terminalDestination || job.destination || job.routeType || job.destAirport || "").toUpperCase();
        if ([ "TG", "TGINT", "BFS", "CROSSDOCK" ].some(value => route.includes(value)) || job.trackType === "Pair" || Boolean(job.cargoTransferIssuedAt)) return true;
        // Jobs routed through WH3 get their terminal only at AOT, so a WH3 job shows once the Load Plan has matched it.
        return route.includes("WH3") && Boolean(job.planMatched);
    });
}

function renderOutboundPreparationQueue() {
    const list = $("#outboundPreparationQueue");
    const filter = $("#outboundPrepFlightFilter");
    if (!list || !filter) return;
    const jobs = outboundPreparationJobs();
    const currentFlight = filter.value || "All";
    const flights = [ ...new Set(jobs.map(job => job.flightNo).filter(Boolean)) ].sort();
    filter.innerHTML = `<option value="All">ทุกเที่ยวบิน / All flights</option>${flights.map(flight => `<option value="${flight}">${flight}</option>`).join("")}`;
    filter.value = flights.includes(currentFlight) ? currentFlight : "All";
    const visible = jobs.filter(job => filter.value === "All" || job.flightNo === filter.value);
    const selected = new Set(transferSelectedTextNumbers());
    $("#outboundPrepCount").textContent = `${visible.length} ${localizeText("งาน / jobs")}`;
    list.innerHTML = visible.length ? visible.map(job => `\n    <label class="outbound-prep-item ${selected.has(job.houseNumber) ? "selected" : ""}">\n      <input class="outbound-prep-check" type="checkbox" value="${job.houseNumber}" ${selected.has(job.houseNumber) ? "checked" : ""}>\n      <span class="prep-house"><strong>${safeHtml(jobReferenceLabel(job))}</strong><small>${job.customerName || "-"}</small></span>\n      <span><b>${job.flightNo || "No flight"}</b><small>${job.terminalDestination || job.destination || job.routeType || "-"}</small></span>\n      <span class="prep-docs">\n        <em class="${job.cargoTransferIssuedAt ? "ready" : "waiting"}">${job.cargoTransferIssuedAt ? "Cargo issued" : "รอออก Cargo"}</em>\n        <em class="${job.requiresLithiumDocs ? "danger" : "ready"}">${job.requiresLithiumDocs ? "Lithium required" : "General"}</em>${job.mawbNumber || job.masterNumber ? "" : `<em class="danger" title="ปิดงาน Close Complete ไม่ได้จนกว่าจะนำเข้า Consol Planning">ยังไม่มี Master</em>`}\n      </span>\n    </label>`).join("") : `<div class="empty-state">${localizeText("ไม่มีงาน Outbound ตามตัวกรอง / No outbound jobs")}</div>`;
    const lithiumRequired = visible.some(job => selected.has(job.houseNumber) && transferNeedsLithiumDoc(job));
    $("#transferLithiumHint").textContent = localizeText(lithiumRequired ? "ชุดงานนี้มี Lithium: ต้องแนบเอกสารก่อนออกใบ / Lithium items: attach docs first" : "แนบเมื่อในชุดงานมีสินค้าลิเทียม / Attach when lithium items present");
    $("#transferLithiumHint").classList.toggle("required-hint", lithiumRequired);
}

// Lithium document is asked once (same rule as the server, lithium-control.hasDocument): not again when
// Console Office already attached it to the House.
function transferNeedsLithiumDoc(job) {
    if (!(job?.requiresLithiumDocs || /lithium/i.test(job?.productType || ""))) return false;
    if ((job.lithiumDocumentFileIds || []).length) return false;
    return !(state.dashboard?.attachments || []).some(file => file.houseNumber === job.houseNumber && /^(LithiumDocument|LithiumMSDS|MSDS)/i.test(file.fileType || ""));
}

function syncOutboundSelection() {
    const houses = $$(".outbound-prep-check:checked").map(input => input.value);
    $("#transferHouseList").value = houses.join("\n");
    const first = findExactJob(houses[0]);
    if (first) {
        $("#terminalHouse").value = first.houseNumber;
        $("#transferTo").value = [ "TG", "TGINT", "BFS" ].includes(first.terminalDestination || first.destination) ? first.terminalDestination || first.destination : "TG";
    }
    renderOutboundPreparationQueue();
    renderTransferPreview();
}

let whMapState = {
    zones: [],
    locations: [],
    overlays: [],
    buildingOutlines: [],
    selectedColor: "#dbeafe",
    selectedOverlayType: "aisle",
    activeTool: "select"
};

let whViewportState = { zoom: 1 };

let whProfiles = [];

let whCapData = {};

let whCapRatio = 10;

async function loadWhProfiles() {
    try {
        const data = await api("/api/warehouse/profiles", {}, "GET");
        whProfiles = data.profiles || [];
    } catch (e) {
        whProfiles = [];
    }
}

async function saveWhAsProfile(name, description = "") {
    if (!name) return;
    await api("/api/warehouse/profiles/save", {
        name: name,
        description: description
    });
    await loadWhProfiles();
    toast("บันทึกแผนที่: " + name);
}

async function loadWhProfile(profileId, profileName) {
    if (!await showWhConfirm(`โหลดแผนที่ "${profileName}"? แผนที่ปัจจุบันจะถูกแทนที่`)) return;
    const data = await api("/api/warehouse/profiles/load", {
        id: profileId
    });
    if (data.ok) {
        whMapState.zones = data.map.zones || [];
        whMapState.locations = data.map.locations || [];
        whMapState.overlays = data.map.overlays || [];
        whMapState.buildingOutlines = data.map.buildingOutlines || [];
        toast(`โหลด "${profileName}" แล้ว`);
        collapseWhEditorToCard();
    }
}

async function deleteWhProfile(profileId, profileName) {
    if (!await showWhConfirm(`ลบแผนที่ "${profileName}"?`)) return;
    await api("/api/warehouse/profiles/delete/" + encodeURIComponent(profileId), {}, "POST");
    await loadWhProfiles();
    collapseWhEditorToCard();
    toast(`ลบ "${profileName}" แล้ว`);
}

async function loadWarehouseMap() {
    try {
        const [data, capData, cfgData] = await Promise.all([ api("/api/warehouse/map", {}), fetch(API_BASE + "/api/warehouse/zones/capacity").then(r => r.json()).catch(() => ({
            zones: []
        })), fetch(API_BASE + "/api/warehouse/config").then(r => r.json()).catch(() => ({
            config: {
                palletToBoxRatio: 10
            }
        })) ]);
        if (data?.map) {
            whMapState.zones = data.map.zones || [];
            whMapState.locations = data.map.locations || [];
            whMapState.overlays = data.map.overlays || [];
            whMapState.buildingOutlines = data.map.buildingOutlines || [];
        }
        whMapState.jobStats = data?.jobStats || {
            inbound: 0,
            stored: 0,
            readyTerminal: 0,
            total: 0
        };
        whMapState.inboundJobs = data?.inboundJobs || [];
        whCapData = {};
        for (const z of capData.zones || []) {
            whCapData[z.id] = z;
        }
        whCapRatio = (cfgData.config || {}).palletToBoxRatio || 10;
    } catch (e) {
        console.warn("loadWarehouseMap:", e);
    }
}

async function applyWarehouseLayout202609() {
    const confirmed = await showWhConfirm("ใช้แปลนรวม WH3 ตามเอกสารหรือไม่? ระบบจะสร้างโซน R001–R004, Lithium, เก็บสินค้า, WD, Receiving, Dock D1–D11 และ WH ด้านหลัง 6 ประตูในแผนเดียวกัน โดยทำได้เฉพาะเมื่อยังไม่มีสินค้าอยู่ในตำแหน่งเก็บ");
    if (!confirmed) return;
    try {
        const data = await api("/api/warehouse/layouts/2026-09-01/apply", {
            userId: currentWebUser()?.id || "admin"
        });
        whMapState.zones = data.map.zones || [];
        whMapState.locations = data.map.locations || [];
        whMapState.overlays = data.map.overlays || [];
        whMapState.buildingOutlines = data.map.buildingOutlines || [];
        renderWarehouseEditor();
        toast("ใช้แปลนรวม WH3 และ WH ด้านหลังแล้ว");
    } catch (error) {
        toast(error.message || "ใช้แปลนคลังไม่ได้", "error");
    }
}

async function applyRearWarehouseLayout() {
    const confirmed = await showWhConfirm("เพิ่ม/อัปเดตแปลน WH ด้านหลัง 6 ประตูหรือไม่? ระบบจะเพิ่มลานพาเลท 4 กลุ่ม กลุ่มละ 4×2 = 8 พาเลท, Office, ทางคนเดิน และเส้นทางรถโฟล์คลิฟท์ โดยไม่เขียนทับโซน WH3 เดิม");
    if (!confirmed) return;
    try {
        const data = await api("/api/warehouse/layouts/rear-2026-10-13/apply", {
            userId: currentWebUser()?.id || "admin"
        });
        whMapState.zones = data.map.zones || [];
        whMapState.locations = data.map.locations || [];
        whMapState.overlays = data.map.overlays || [];
        whMapState.buildingOutlines = data.map.buildingOutlines || [];
        renderWarehouseEditor();
        const viewport = $("#whMapCanvas");
        if (viewport) viewport.scrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        toast("เพิ่มแปลน WH ด้านหลัง · 6 ประตูแล้ว");
    } catch (error) {
        toast(error.message || "เพิ่มแปลน WH ด้านหลังไม่ได้", "error");
    }
}

function showWhConfirm(message) {
    return new Promise(resolve => {
        const el = document.getElementById("whConfirmModal");
        const msgEl = document.getElementById("whConfirmMsg");
        const okBtn = document.getElementById("whConfirmOk");
        const cancelBtn = document.getElementById("whConfirmCancel");
        if (!el) {
            resolve(window.confirm(message));
            return;
        }
        msgEl.textContent = message;
        el.style.display = "flex";
        const cleanup = result => {
            el.style.display = "none";
            okBtn.removeEventListener("click", onOk);
            cancelBtn.removeEventListener("click", onCancel);
            resolve(result);
        };
        const onOk = () => cleanup(true);
        const onCancel = () => cleanup(false);
        okBtn.addEventListener("click", onOk);
        cancelBtn.addEventListener("click", onCancel);
    });
}

function renderLpWidget() {
    const widget = document.getElementById("lpDashWidget");
    if (!widget) return;
    const plan = state.loadPlan;
    widget.style.display = "";
    if (!plan) {
        const set2 = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.textContent = v;
        };
        set2("lpWidgetTotal", "—");
        set2("lpWidgetMatched", "—");
        set2("lpWidgetToday", "—");
        const t = document.getElementById("lpWidgetTime");
        if (t) t.textContent = "ยังไม่มี Load Plan — ไปที่หน้าขาออกเพื่อ import";
        const ch = document.getElementById("lpWidgetChange");
        if (ch) ch.style.display = "none";
        return;
    }
    const set = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
    };
    set("lpWidgetTotal", plan.totalRows || 0);
    set("lpWidgetMatched", plan.matchedCount || 0);
    set("lpWidgetToday", state.lpTodayOutbound ?? "—");
    const timeEl = document.getElementById("lpWidgetTime");
    if (timeEl) timeEl.textContent = "อัปเดต: " + formatBangkok(plan.importedAt);
    const chEl = document.getElementById("lpWidgetChange");
    if (chEl) {
        if (plan.changes?.hasChanges) {
            const a = plan.changes.added?.length || 0;
            const r = plan.changes.removed?.length || 0;
            chEl.style.display = "";
            chEl.textContent = `⚠ มีการเปลี่ยนแปลงจากครั้งก่อน: +${a} เพิ่ม, -${r} ลบ`;
        } else {
            chEl.style.display = "none";
        }
    }
}

function setGroupingTab(tab) {
    state.groupingTab = tab;
    const inBtn = document.getElementById("tabGroupInbound");
    const outBtn = document.getElementById("tabGroupOutbound");
    if (inBtn) {
        inBtn.style.background = tab === "inbound" ? "#2563eb" : "#f1f5f9";
        inBtn.style.color = tab === "inbound" ? "#fff" : "#64748b";
    }
    if (outBtn) {
        outBtn.style.background = tab === "outbound" ? "#0f766e" : "#f1f5f9";
        outBtn.style.color = tab === "outbound" ? "#fff" : "#64748b";
    }
    const autoPanel = document.querySelector(".auto-group-panel:not(#outboundGroupPanel)");
    const manualSec = document.getElementById("manualGroupSection");
    const outPanel = document.getElementById("outboundGroupPanel");
    if (autoPanel) autoPanel.style.display = tab === "inbound" ? "" : "none";
    if (manualSec) manualSec.style.display = tab === "inbound" ? "" : "none";
    if (outPanel) outPanel.style.display = tab === "outbound" ? "" : "none";
    const titleEl = document.getElementById("groupPreviewTitle");
    const ctfInputs = document.getElementById("groupCtfInputs");
    const previewPanel = document.getElementById("groupPreviewPanel");
    if (titleEl) titleEl.textContent = tab === "inbound" ? "Preview ใบ Cargo Pickup Form" : "Preview ใบ Cargo Transfer Form";
    if (ctfInputs) ctfInputs.style.display = "none";
    if (previewPanel) previewPanel.style.display = "";
    state._groupCtfJobs = [];
    const target = document.getElementById("groupCargoPreview");
    const lbl = document.getElementById("groupContextLabel");
    if (lbl) lbl.textContent = "ยังไม่ได้เลือกกลุ่มงาน / No group selected";
    if (target) target.innerHTML = `<div class="empty-state">${tab === "inbound" ? "เลือกกลุ่มงานเพื่อดู Preview ใบ Cargo Pickup Form" : "คลิกกลุ่มงานเพื่อดู Preview ใบ Cargo Transfer Form"}</div>`;
    if (tab === "outbound") {
        renderObDriverOptions();
        renderOutboundGroups();
    }
}

function renderGroupingTabs() {
    setGroupingTab(state.groupingTab || "inbound");
}

function outboundGroupsByFlight() {
    const rows = state.loadPlan?.rows || [];
    const jobs = state.dashboard?.jobs || [];
    const overrides = state.outboundGroupOverrides || {};
    const map = new Map;
    for (const r of rows) {
        const job = jobs.find(j => j.houseNumber === r.houseNumber) || {};
        // Load Plan is a snapshot; the House owns its current Flight.
        const currentFlight = String(job.flightNo || job.flightNumber || "").trim();
        const origFlight = currentFlight || r.flightNumber || "—";
        const origDest = r.destination || "";
        const origKey = `${origFlight}|${origDest}`;
        const override = overrides[r.houseNumber];
        const overrideApplies = !!override && (!currentFlight || override === "__new__" || override.split("|")[0] === currentFlight);
        const effectiveKey = overrideApplies ? (override === "__new__" && currentFlight ? `${currentFlight}|` : override) : origKey;
        let flight, dest;
        if (effectiveKey === "__new__") {
            flight = "(กลุ่มใหม่)";
            dest = "";
        } else {
            [flight, dest] = effectiveKey.split("|");
        }
        if (!map.has(effectiveKey)) {
            map.set(effectiveKey, {
                flight: flight,
                dest: dest,
                key: effectiveKey,
                rows: []
            });
        }
        map.get(effectiveKey).rows.push({
            houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
            flightNumber: flight !== "(กลุ่มใหม่)" ? flight : "",
            customerName: r.customerName || job.customerName || "",
            destination: dest || job.destAirport || job.destination || "",
            pieces: r.pieces || job.pieceCount || "",
            awbNumber: r.awbNumber || job.awbNumber || "",
            warehouseLocation: r.warehouseLocation || "",
            jobStatus: job.status || r.jobStatus || "",
            moved: overrideApplies
        });
    }
    return Array.from(map.values()).sort((a, b) => a.flight.localeCompare(b.flight));
}

function renderOutboundGroups() {
    const groups = outboundGroupsByFlight();
    const listEl = document.getElementById("outboundGroupList");
    const emptyEl = document.getElementById("outboundGroupEmpty");
    const countEl = document.getElementById("outboundGroupCount");
    const total = groups.reduce((s, g) => s + g.rows.length, 0);
    const keyword = (state.outboundGroupSearch || "").trim().toLowerCase();
    const jobs = state.dashboard?.jobs || [];
    // Keep each group's index in the full list: the card's click handler looks it up there.
    const visible = groups.map((g, idx) => ({ g, idx })).filter(({ g }) => !keyword || groupSearchMatches([
        g.flight, g.dest, ...g.rows.map(r => {
            const job = jobs.find(j => j.houseNumber === r.houseNumber) || {};
            return `${r.houseNumber} ${r.awbNumber || ""} ${job.mawbNumber || job.masterNumber || ""} ${r.customerName || ""} ${r.destination || ""}`;
        })
    ].join(" "), keyword));
    const visibleTotal = visible.reduce((s, item) => s + item.g.rows.length, 0);
    if (countEl) countEl.textContent = keyword ? `${visibleTotal}/${total} งาน` : `${total} งาน`;
    if (!groups.length) {
        if (emptyEl) emptyEl.style.display = "";
        if (listEl) listEl.innerHTML = "";
        return;
    }
    if (emptyEl) emptyEl.style.display = "none";
    if (!listEl) return;
    if (!visible.length) {
        listEl.innerHTML = `<div class="empty-state compact">ไม่พบกลุ่มที่ตรงกับคำค้น / No matching group</div>`;
        return;
    }
    listEl.innerHTML = visible.map(({ g, idx }) => {
        const custs = [ ...new Set(g.rows.map(r => r.customerName).filter(Boolean)) ].join(" / ") || "—";
        const movedCount = g.rows.filter(r => r.moved).length;
        return `\n    <button type="button" onclick="toggleObGroup(${idx})"\n      class="group-card-btn" id="obg-${idx}"\n      style="width:100%;text-align:left;background:#fff;border:1.5px solid #e2e8f0;border-radius:11px;padding:13px 15px;cursor:pointer;transition:all .15s"\n      onmouseover="this.style.borderColor='#0f766e';this.style.background='#f0fdf4'"\n      onmouseout="this.style.borderColor='#e2e8f0';this.style.background='#fff'">\n      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">\n        <div style="font-weight:800;font-size:13px;color:#0f766e">${g.flight}${g.dest ? " → " + g.dest : ""}</div>\n        <span style="background:#f0fdf4;color:#166534;font-size:11px;font-weight:700;padding:3px 9px;border-radius:6px">${g.rows.length} งาน</span>\n      </div>\n      <div style="font-size:11px;color:#475569;margin-bottom:3px">${custs}</div>\n      ${movedCount ? `<div style="font-size:10px;color:#d97706">↷ ย้ายแล้ว ${movedCount} งาน</div>` : ""}\n    </button>`;
    }).join("");
}

function selectOutboundGroup(idx) {
    const groups = outboundGroupsByFlight();
    const group = groups[idx];
    if (!group) return;
    state.outboundExpandedIdx = idx;
    document.querySelectorAll("[id^='obg-']").forEach(el => {
        el.style.borderColor = "#e2e8f0";
        el.style.background = "#fff";
    });
    const sel = document.getElementById(`obg-${idx}`);
    if (sel) {
        sel.style.borderColor = "#0f766e";
        sel.style.background = "#f0fdf4";
    }
    const lbl = document.getElementById("groupContextLabel");
    if (lbl) lbl.textContent = `${group.flight}${group.dest ? " → " + group.dest : ""} — ${group.rows.length} รายการ`;
    state._groupCtfJobs = group.rows.map(r => ({
        houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
        flightNo: r.flightNumber || group.flight,
        flightNumber: r.flightNumber || group.flight,
        customerName: r.customerName || "",
        destAirport: r.destination || group.dest || "",
        destination: r.destination || group.dest || "",
        pieceCount: r.pieces || "",
        awbNumber: r.awbNumber || ""
    }));
    refreshGroupCtfPreview();
}

function buildCtfPreviewHtml(opts) {
    return CargoTransferDocument.render(opts);
}

function updateCtfPreview() {
    const rows = state.loadPlan?.rows || [];
    const jobs = state.dashboard?.jobs || [];
    const previewEl = document.getElementById("ctfPreviewArea");
    if (!previewEl) return;
    previewEl.innerHTML = buildCtfPreviewHtml({
        driver: document.getElementById("ctfDriver")?.value || "",
        plate: document.getElementById("ctfPlate")?.value || "",
        velType: document.getElementById("ctfVelType")?.value || "6 ล้อ",
        tmo: document.getElementById("ctfTmo")?.value || "INTER",
        relBy: document.getElementById("ctfReleasedBy")?.value || "",
        unloadBy: document.getElementById("ctfUnloadBy")?.value || "",
        rows: rows,
        jobs: jobs
    });
}

function openCargoTransferModal() {
    const rows = state.loadPlan?.rows || [];
    const modal = document.getElementById("cargoTransferModal");
    if (!modal) return;
    const countEl = document.getElementById("ctfJobCount");
    if (countEl) countEl.textContent = rows.length;
    const driverField = document.getElementById("ctfDriver");
    if (driverField && !driverField.value) driverField.value = state.user?.name || "";
    modal.style.display = "flex";
    renderCtfPermitFields();
    updateCtfPreview();
}

// Weight slip: one "Customs Permit No" box per Master on the Load Plan, prefilled
// from what was saved on its Houses. Saved again when the slip is printed.
function ctfPlanJobs() {
    const jobs = state.dashboard?.jobs || [];
    return (state.loadPlan?.rows || []).map(r => jobs.find(j => j.houseNumber === r.houseNumber)).filter(Boolean);
}
function ctfPermitGroups(jobs) {
    const groups = new Map();
    for (const job of jobs) {
        const key = String(job.mawbNumber || "").trim() || `house:${job.houseNumber}`;
        if (!groups.has(key)) groups.set(key, { key, label: job.mawbNumber ? `MAWB ${job.mawbNumber}` : `House ${job.houseNumber}`, jobs: [] });
        groups.get(key).jobs.push(job);
    }
    return [ ...groups.values() ];
}
function renderCtfPermitFields() {
    const box = document.getElementById("ctfPermitList");
    if (!box) return;
    const groups = ctfPermitGroups(ctfPlanJobs());
    box.innerHTML = groups.map(g => {
        const saved = [ ...new Set(g.jobs.map(j => String(j.customsPermitNo || "").trim()).filter(Boolean)) ].join(", ");
        return `<label class="ctf-permit-row">${escapeAttr(g.label)}<input type="text" maxlength="60" autocomplete="off" data-permit-key="${escapeAttr(g.key)}" value="${escapeAttr(saved)}" placeholder="เลขที่ใบขน (ถ้ามี)"></label>`;
    }).join("") || "<small>ยังไม่มีงานใน Load Plan</small>";
}
async function saveCtfPermits(groups) {
    const inputs = [ ...document.querySelectorAll("#ctfPermitList input[data-permit-key]") ];
    const failed = [];
    for (const input of inputs) {
        const group = groups.find(g => g.key === input.dataset.permitKey);
        if (!group) continue;
        const value = input.value.trim();
        const saved = [ ...new Set(group.jobs.map(j => String(j.customsPermitNo || "").trim()).filter(Boolean)) ].join(", ");
        if (value === saved) continue;
        try {
            await api("/api/jobs/customs-permit", { houseNumbers: group.jobs.map(j => j.houseNumber), customsPermitNo: value });
            for (const job of group.jobs) job.customsPermitNo = value;
        } catch (error) { failed.push(`${group.label}: ${error.message}`); }
    }
    if (failed.length) toast(`บันทึกเลขที่ใบขนไม่สำเร็จ ${failed.join(" · ")}`, "error");
}

// Export Weight Slip: one A4 per Master for the jobs on the current Load Plan.
function printWeightSlips() {
    const rows = state.loadPlan?.rows || [];
    const jobs = state.dashboard?.jobs || [];
    const picked = rows.map(r => jobs.find(j => j.houseNumber === r.houseNumber)).filter(Boolean);
    if (!picked.length) return toast("ไม่มีงานใน Load Plan — import CSV หรือแท็กงานก่อน", "error");
    if (!window.WeightSlip) return toast("โหลดแบบฟอร์มใบขอชั่งไม่สำเร็จ ลองรีเฟรชหน้า", "error");
    const groups = ctfPermitGroups(picked);
    const permitOf = new Map();
    for (const input of document.querySelectorAll("#ctfPermitList input[data-permit-key]")) {
        const group = groups.find(g => g.key === input.dataset.permitKey);
        if (group) for (const job of group.jobs) permitOf.set(job.houseNumber, input.value.trim());
    }
    void saveCtfPermits(groups);
    const plate = document.getElementById("ctfPlate")?.value || "";
    const driver = document.getElementById("ctfDriver")?.value || "";
    const filled = picked.map(j => ({ ...j, customsPermitNo: permitOf.has(j.houseNumber) ? permitOf.get(j.houseNumber) : j.customsPermitNo, aotVehiclePlate: j.aotVehiclePlate || plate, vehiclePlate: j.vehiclePlate || plate, driverName: driver || j.driverName }));
    const frame = document.createElement("iframe");
    frame.title = "Export Weight Slip Print";
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(window.WeightSlip.documentHtml(filled));
    doc.close();
    window.setTimeout(() => {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        window.setTimeout(() => frame.remove(), 1e3);
    }, 300);
}

function printCargoTransferForm() {
    const rows = state.loadPlan?.rows || [];
    const jobs = state.dashboard?.jobs || [];
    if (!rows.length) {
        toast("ไม่มีรายการใน Load Plan — import CSV หรือแท็กงานก่อน", "error");
        return;
    }
    const csWait = rows.map(r => jobs.find(j => j.houseNumber === r.houseNumber)).filter(j => j && !j.csConfirmed);
    if (csWait.length) {
        toast(`${csWait.length} งานยังไม่ผ่าน CS ยืนยัน: ${csWait.slice(0, 5).map(j => j.houseNumber).join(", ")}${csWait.length > 5 ? " ..." : ""}`, "error");
        return;
    }
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>Cargo Transfer Form</title>\n<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;padding:12px}@media print{.no-print{display:none!important}}</style>\n</head><body>\n${buildCtfPreviewHtml({
        driver: document.getElementById("ctfDriver")?.value || "",
        plate: document.getElementById("ctfPlate")?.value || "",
        velType: document.getElementById("ctfVelType")?.value || "6 ล้อ",
        tmo: document.getElementById("ctfTmo")?.value || "INTER",
        relBy: document.getElementById("ctfReleasedBy")?.value || "",
        unloadBy: document.getElementById("ctfUnloadBy")?.value || "",
        rows: rows,
        jobs: jobs
    })}\n<div class="no-print" style="text-align:center;margin-top:20px">\n  <button onclick="window.print()" style="padding:12px 32px;background:#0f766e;color:#fff;border:none;border-radius:8px;font-size:16px;font-weight:700;cursor:pointer;margin-right:12px">พิมพ์</button>\n  <button onclick="window.close()" style="padding:12px 24px;background:#64748b;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer">ปิด</button>\n</div></body></html>`;
    openCtfPrint(html, printFileTitle("CTF", rows.map(r => r.houseNumber)));
}

let lpCurrentPlan = null;

let lpFlightFilter = null;

async function renderLoadPlan() {
    try {
        const data = await api("/api/loadplan/latest", null, "GET");
        lpCurrentPlan = data.latest;
        renderLpKpi(data);
        renderLpFlightSummaryCards(data.latest);
        renderLpTable(data.latest);
        renderLpHistory();
        renderLpChangeBanner(data.latest);
    } catch (e) {
        console.error("renderLoadPlan:", e);
    }
}

function renderLpKpi(data) {
    const plan = data.latest;
    const kpiEl = document.getElementById("lpKpiRow");
    if (!kpiEl) return;
    const hasCh = plan?.changes?.hasChanges;
    const addN = plan?.changes?.added?.length || 0;
    const remN = plan?.changes?.removed?.length || 0;
    const matchedPct = plan && plan.totalRows > 0 ? Math.round(plan.matchedCount / plan.totalRows * 100) : 0;
    const todayVal = data.todayOutbound ?? 0;
    const chLabel = !plan ? "—" : !hasCh ? `<span style="display:flex;align-items:center;gap:5px;color:#22c55e"><i data-lucide="check-circle-2" style="width:14px;height:14px"></i>ไม่มีการเปลี่ยนแปลง</span>` : `<span style="color:#f59e0b;font-size:13px;font-weight:700">+${addN} เพิ่ม &nbsp;&nbsp; −${remN} ลบ</span>`;
    const lastImport = plan ? `<div style="font-size:11px;color:var(--muted);margin-top:4px">${formatBangkok(plan.importedAt)}</div>` : "";
    const READY = [ "ReadyForTerminal", "LoadingReady", "XRayPassed", "Completed" ];
    const now = Date.now();
    let onTime = 0, atRisk = 0, missed = 0, noEtd = 0;
    for (const r of plan?.rows || []) {
        if (!r.matched) continue;
        const isReady = READY.includes(r.jobStatus);
        const ft = r.flightTime || (state.dashboard?.jobs || []).find(j => j.houseNumber === r.houseNumber)?.flightTime;
        if (!ft) {
            if (isReady) onTime++; else noEtd++;
            continue;
        }
        const etdMs = new Date(ft).getTime();
        const diffH = (etdMs - now) / 36e5;
        if (isReady) {
            onTime++;
        } else if (etdMs < now) {
            missed++;
        } else if (diffH < 6) {
            atRisk++;
        } else {
            noEtd++;
        }
    }
    const onTimeColor = missed > 0 ? "#ef4444" : atRisk > 0 ? "#f59e0b" : "#22c55e";
    const onTimeIcon = missed > 0 ? "circle-x" : atRisk > 0 ? "alarm-clock" : "circle-check-big";
    let onTimeDetail = "";
    if (plan?.rows?.length) {
        const parts = [];
        if (onTime > 0) parts.push(`<span style="color:#22c55e;font-size:11px;font-weight:700">✓ ${onTime} พร้อม</span>`);
        if (atRisk > 0) parts.push(`<span style="color:#f59e0b;font-size:11px;font-weight:700">⚠ ${atRisk} เสี่ยง</span>`);
        if (missed > 0) parts.push(`<span style="color:#ef4444;font-size:11px;font-weight:700">✕ ${missed} พลาด</span>`);
        onTimeDetail = `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${parts.join("")}</div>`;
    }
    kpiEl.innerHTML = `\n    <div class="lp-kpi-card" style="--kpi-accent:#2563eb">\n      <div class="lp-kpi-icon"><i data-lucide="list-checks"></i></div>\n      <div class="lp-kpi-body">\n        <div class="lp-kpi-label">รายการทั้งหมดใน Plan</div>\n        <div class="lp-kpi-val">${plan ? plan.totalRows : "—"}</div>\n      </div>\n    </div>\n    <div class="lp-kpi-card" style="--kpi-accent:#22c55e">\n      <div class="lp-kpi-icon"><i data-lucide="database-zap"></i></div>\n      <div class="lp-kpi-body">\n        <div class="lp-kpi-label">พบใน System</div>\n        <div class="lp-kpi-val" style="color:#22c55e">${plan ? plan.matchedCount : "—"}</div>\n        ${plan ? `<div style="font-size:11px;color:#22c55e;margin-top:2px;font-weight:600">${matchedPct}% match rate</div>` : ""}\n      </div>\n    </div>\n    <div class="lp-kpi-card" style="--kpi-accent:#8b5cf6">\n      <div class="lp-kpi-icon"><i data-lucide="plane-takeoff"></i></div>\n      <div class="lp-kpi-body">\n        <div class="lp-kpi-label">ส่งออกวันนี้</div>\n        <div class="lp-kpi-val" style="color:#8b5cf6">${todayVal}</div>\n      </div>\n    </div>\n    <div class="lp-kpi-card" style="--kpi-accent:${onTimeColor}">\n      <div class="lp-kpi-icon"><i data-lucide="${onTimeIcon}"></i></div>\n      <div class="lp-kpi-body">\n        <div class="lp-kpi-label">ทันเวลา / ไม่ทันเวลา</div>\n        <div style="display:flex;align-items:baseline;gap:6px">\n          <span class="lp-kpi-val" style="color:${onTimeColor}">${plan ? onTime : "—"}</span>\n          ${plan && atRisk + missed > 0 ? `<span style="font-size:15px;color:#ef4444;font-weight:800">/ ${atRisk + missed}</span>` : ""}\n        </div>\n        ${onTimeDetail}\n      </div>\n    </div>\n    <div class="lp-kpi-card" style="--kpi-accent:${hasCh ? "#f59e0b" : "#22c55e"}">\n      <div class="lp-kpi-icon"><i data-lucide="${hasCh ? "bell-ring" : "bell"}"></i></div>\n      <div class="lp-kpi-body">\n        <div class="lp-kpi-label">การเปลี่ยนแปลง</div>\n        <div style="margin-top:2px">${chLabel}</div>\n        ${lastImport}\n      </div>\n    </div>`;
    if (window.lucide) lucide.createIcons();
}

function renderLpChangeBanner(plan) {
    const banner = document.getElementById("lpChangeBanner");
    if (!banner || !plan) return;
    if (plan.changes?.hasChanges) {
        const addN = plan.changes.added?.length || 0;
        const remN = plan.changes.removed?.length || 0;
        banner.style.display = "flex";
        const t = document.getElementById("lpChangeBannerTitle");
        const d = document.getElementById("lpChangeBannerDetail");
        if (t) t.textContent = `⚠ Load Plan เปลี่ยนแปลงจาก import ครั้งก่อน`;
        if (d) d.textContent = `เพิ่ม ${addN} รายการ (${(plan.changes.added || []).map(r => r.houseNumber).slice(0, 3).join(", ")}${addN > 3 ? "..." : ""}) | ลบ ${remN} รายการ (${(plan.changes.removed || []).map(r => r.houseNumber).slice(0, 3).join(", ")}${remN > 3 ? "..." : ""})`;
    } else {
        banner.style.display = "none";
    }
}

function renderLpTable(plan) {
    const tbody = document.getElementById("lpTableBody");
    if (!tbody) return;
    if (!plan || !plan.rows?.length) {
        tbody.innerHTML = `<tr><td colspan="8" style="padding:48px;text-align:center;color:var(--muted)">\n      <div style="font-size:32px;margin-bottom:8px"></div>\n      ยังไม่มีข้อมูล — กด <b>Import CSV</b> เพื่อโหลด Load Plan</td></tr>`;
        return;
    }
    const q = (document.getElementById("lpTableSearch")?.value || "").toLowerCase();
    const statusFilter = document.getElementById("lpStatusFilter")?.value || "";
    const addedSet = new Set((plan.changes?.added || []).map(r => r.houseNumber));
    let allRows = plan.rows;
    if (lpFlightFilter) {
        const [fNum, fDest] = lpFlightFilter.split("|");
        allRows = allRows.filter(r => (r.flightNumber || "—") === fNum && (r.destination || "") === fDest);
    }
    if (q) allRows = allRows.filter(r => (r.houseNumber || "").toLowerCase().includes(q) || (r.flightNumber || "").toLowerCase().includes(q) || (r.customerName || "").toLowerCase().includes(q) || (r.destination || "").toLowerCase().includes(q));
    if (statusFilter === "matched") allRows = allRows.filter(r => r.matched); else if (statusFilter === "unmatched") allRows = allRows.filter(r => !r.matched); else if (statusFilter === "ready") allRows = allRows.filter(r => [ "ReadyForTerminal", "LoadingReady", "XRayPassed", "Completed" ].includes(r.jobStatus)); else if (statusFilter === "pending") allRows = allRows.filter(r => ![ "ReadyForTerminal", "LoadingReady", "XRayPassed", "Completed" ].includes(r.jobStatus) && r.matched);
    if (!allRows.length) {
        tbody.innerHTML = `<tr><td colspan="8" style="padding:40px;text-align:center;color:var(--muted)">ไม่พบรายการที่ค้นหา</td></tr>`;
        return;
    }
    const rows = allRows.map((r, i) => {
        const isNew = addedSet.has(r.houseNumber);
        const lpJob = r.matched ? (state.dashboard?.jobs || []).find(j => j.houseNumber === r.houseNumber) : null;
        const noMaster = lpJob && !(lpJob.mawbNumber || lpJob.masterNumber) ? `<span title="ปิดงาน Close Complete ไม่ได้จนกว่าจะนำเข้า Consol Planning" style="display:inline-flex;margin-left:4px;background:#fee2e2;color:#b91c1c;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700">ยังไม่มี Master</span>` : "";
        const matchBadge = r.matched ? `<span style="display:inline-flex;align-items:center;gap:4px;background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700">✓ พบ</span>${noMaster}` : `<span style="display:inline-flex;align-items:center;gap:4px;background:#fee2e2;color:#dc2626;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700">✕ ไม่พบ</span>`;
        const locBadge = r.warehouseLocation ? `<span style="background:#eff6ff;color:#1d4ed8;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:700">${r.warehouseLocation}</span>` : `<span style="color:var(--muted);font-size:12px">—</span>`;
        const statusColor = {
            Completed: "#22c55e",
            LoadingReady: "#2563eb",
            XRayPassed: "#8b5cf6",
            ReadyForTerminal: "#f59e0b",
            Stored: "#94a3b8",
            Inbound: "#64748b"
        }[r.jobStatus] || "#94a3b8";
        const statusBadge = r.jobStatus ? `<span style="color:${statusColor};font-weight:600;font-size:12px">${r.jobStatus}</span>` : `<span style="color:var(--muted);font-size:12px">—</span>`;
        const newBadge = isNew ? `<span style="background:#fef3c7;color:#d97706;padding:2px 7px;border-radius:4px;font-size:10px;font-weight:700;margin-left:4px">ใหม่</span>` : "";
        return `<tr data-lp-idx="${i}" onclick="lpShowDetail(${i})" style="border-bottom:1px solid var(--line);cursor:pointer;transition:background .15s${isNew ? ";background:#fffbeb" : ""}" onmouseover="this.style.background='#f0f9ff'" onmouseout="this.style.background='${isNew ? "#fffbeb" : ""}'" >\n      <td style="padding:10px 16px;color:var(--muted);font-size:12px">${i + 1}</td>\n      <td style="padding:10px 16px;font-weight:700;font-family:monospace;font-size:13px">${safeHtml(r.houseNumber)}${newBadge}</td>\n      <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f766e">${safeHtml(r.flightNumber || "—")}</td>\n      <td style="padding:10px 16px;font-size:13px">${safeHtml(r.customerName || "—")}</td>\n      <td style="padding:10px 16px;font-size:13px;font-weight:600">${safeHtml(r.destination || "—")}</td>\n      <td style="padding:10px 16px">${locBadge}</td>\n      <td style="padding:10px 16px">${statusBadge}</td>\n      <td style="padding:10px 16px">${matchBadge}</td>\n    </tr>`;
    }).join("");
    tbody.innerHTML = rows;
}

function lpFilterByFlight(key) {
    lpFlightFilter = lpFlightFilter === key ? null : key;
    renderLpFlightSummaryCards(lpCurrentPlan);
    renderLpTable(lpCurrentPlan);
    const chip = document.getElementById("lpActiveFilter");
    if (chip) {
        if (lpFlightFilter) {
            const [flight, dest] = lpFlightFilter.split("|");
            chip.innerHTML = `<span style="background:#dbeafe;color:#1d4ed8;padding:4px 12px;border-radius:99px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:6px">\n        ${safeHtml(flight)}${dest ? " → " + safeHtml(dest) : ""} &nbsp;\n        <button onclick="lpFilterByFlight('${lpFlightFilter}')" style="background:none;border:none;cursor:pointer;color:#1d4ed8;font-size:14px;padding:0;line-height:1">✕</button>\n      </span>`;
            chip.style.display = "block";
        } else {
            chip.style.display = "none";
        }
    }
}

function renderLpFlightSummaryCards(plan) {
    const container = document.getElementById("lpFlightSummaryCards");
    if (!container) return;
    if (!plan?.rows?.length) {
        container.innerHTML = `<div style="color:var(--muted);font-size:13px;padding:8px 0">ยังไม่มีข้อมูล — Import CSV เพื่อโหลด</div>`;
        return;
    }
    const jobsMap = new Map((state.dashboard?.jobs || []).map(j => [ j.houseNumber, j ]));
    const flights = new Map;
    for (const r of plan.rows) {
        const dest = r.destination || "";
        const key = `${r.flightNumber || "—"}|${dest}`;
        if (!flights.has(key)) flights.set(key, {
            key: key,
            flight: r.flightNumber || "—",
            dest: dest,
            total: 0,
            matched: 0,
            readyCount: 0,
            notMatchedCount: 0,
            flightTime: r.flightTime || null
        });
        const g = flights.get(key);
        g.total++;
        if (r.matched) g.matched++; else g.notMatchedCount++;
        if (!g.flightTime) g.flightTime = r.flightTime || jobsMap.get(r.houseNumber)?.flightTime || null;
        if ([ "ReadyForTerminal", "LoadingReady", "XRayPassed", "Completed" ].includes(r.jobStatus)) g.readyCount++;
    }
    const now = Date.now();
    const cards = Array.from(flights.values()).map(g => {
        const pct = g.total > 0 ? Math.round(g.matched / g.total * 100) : 0;
        const readyPct = g.total > 0 ? Math.round(g.readyCount / g.total * 100) : 0;
        const notReadyCount = g.matched - g.readyCount;
        const isSelected = lpFlightFilter === g.key;
        let etdHtml = '<div style="font-size:11px;color:var(--muted);margin-bottom:8px;height:18px">ไม่มีข้อมูลเวลาบิน</div>';
        if (g.flightTime) {
            const etdMs = new Date(g.flightTime).getTime();
            const diffMs = etdMs - now;
            const diffH = Math.floor(Math.abs(diffMs) / 36e5);
            const diffM = Math.floor(Math.abs(diffMs) % 36e5 / 6e4);
            const etdLbl = formatBangkok(g.flightTime);
            if (diffMs < 0) {
                etdHtml = `<div style="font-size:11px;color:#94a3b8;margin-bottom:8px">บินไปแล้ว · ${etdLbl}</div>`;
            } else if (diffH < 2) {
                etdHtml = `<div style="margin-bottom:8px;padding:5px 10px;background:#fef2f2;border-radius:8px;font-size:11px;font-weight:700;color:#ef4444;display:flex;align-items:center;gap:5px;animation:pulse 1.5s infinite">\n          <i data-lucide="alarm-clock" style="width:11px;height:11px"></i> บินใน ${diffH}ชม.${diffM}น. &nbsp;·&nbsp; ${etdLbl}</div>`;
            } else if (diffH < 6) {
                etdHtml = `<div style="margin-bottom:8px;padding:5px 10px;background:#fffbeb;border-radius:8px;font-size:11px;font-weight:600;color:#d97706;display:flex;align-items:center;gap:5px">\n          <i data-lucide="clock" style="width:11px;height:11px"></i> บินใน ${diffH}ชม.${diffM}น. &nbsp;·&nbsp; ${etdLbl}</div>`;
            } else {
                etdHtml = `<div style="margin-bottom:8px;padding:5px 10px;background:#f0fdf4;border-radius:8px;font-size:11px;color:#15803d;display:flex;align-items:center;gap:5px">\n          <i data-lucide="clock" style="width:11px;height:11px"></i> ETD: ${etdLbl}</div>`;
            }
        }
        const isUrgent = g.flightTime && new Date(g.flightTime).getTime() - now < 72e5 && g.readyCount < g.total;
        const allReady = g.readyCount >= g.total && g.total > 0;
        const cardBorder = isSelected ? "2px solid #2563eb;box-shadow:0 0 0 4px rgba(37,99,235,.15)" : isUrgent ? "1.5px solid #ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.1)" : "1.5px solid var(--line)";
        const inProgressCount = g.matched - g.readyCount;
        const rW = g.total > 0 ? Math.round(g.readyCount / g.total * 100) : 0;
        const iW = g.total > 0 ? Math.round(inProgressCount / g.total * 100) : 0;
        const nW = g.total > 0 ? Math.round(g.notMatchedCount / g.total * 100) : 0;
        return `<div onclick="lpFilterByFlight('${g.key}')" style="background:var(--surface);border:${cardBorder};border-radius:14px;padding:16px 18px;min-width:210px;flex:1;max-width:300px;cursor:pointer;transition:transform .15s,box-shadow .15s;${isSelected ? "background:#eff6ff" : ""}" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform=''">\n      \x3c!-- Header --\x3e\n      <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:6px">\n        <div>\n          <div style="display:flex;align-items:center;gap:6px">\n            <i data-lucide="plane-takeoff" style="width:14px;height:14px;color:#0f766e;flex-shrink:0"></i>\n            <span style="font-weight:800;font-size:15px;color:var(--ink)">${safeHtml(g.flight)}</span>\n            ${g.dest ? `<span style="font-size:13px;color:var(--muted)">→ <b style="color:var(--ink)">${safeHtml(g.dest)}</b></span>` : ""}\n          </div>\n        </div>\n        ${allReady ? `<span style="background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:99px;font-size:10px;font-weight:800;flex-shrink:0">✓ พร้อม</span>` : `<span style="background:${isUrgent ? "#fef2f2" : "#fef3c7"};color:${isUrgent ? "#dc2626" : "#d97706"};padding:3px 10px;border-radius:99px;font-size:10px;font-weight:800;flex-shrink:0">${g.readyCount}/${g.total} พร้อม</span>`}\n      </div>\n\n      \x3c!-- ETD --\x3e\n      ${etdHtml}\n\n      \x3c!-- Stats --\x3e\n      <div style="display:flex;gap:0;margin-bottom:10px;background:#f8fafc;border-radius:10px;overflow:hidden">\n        <div style="flex:1;padding:10px 12px;border-right:1px solid var(--line)">\n          <div style="font-size:10px;color:var(--muted);margin-bottom:2px">รวม</div>\n          <div style="font-size:22px;font-weight:800;color:var(--ink);line-height:1">${g.total}</div>\n        </div>\n        <div style="flex:1;padding:10px 12px;border-right:1px solid var(--line)">\n          <div style="font-size:10px;color:var(--muted);margin-bottom:2px">พบ</div>\n          <div style="font-size:22px;font-weight:800;color:#22c55e;line-height:1">${g.matched}</div>\n        </div>\n        <div style="flex:1;padding:10px 12px">\n          <div style="font-size:10px;color:var(--muted);margin-bottom:2px">พร้อมส่ง</div>\n          <div style="font-size:22px;font-weight:800;color:#2563eb;line-height:1">${g.readyCount}</div>\n        </div>\n      </div>\n\n      \x3c!-- Stacked progress bar --\x3e\n      <div style="background:#f1f5f9;border-radius:99px;height:6px;overflow:hidden;display:flex;margin-bottom:5px">\n        <div style="background:#22c55e;width:${rW}%;transition:width .4s"></div>\n        <div style="background:#f59e0b;width:${iW}%;transition:width .4s"></div>\n        <div style="background:#e2e8f0;width:${nW}%;transition:width .4s"></div>\n      </div>\n      <div style="display:flex;gap:10px;font-size:10px;color:var(--muted)">\n        <span style="display:flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#22c55e;display:inline-block"></span>พร้อม ${rW}%</span>\n        <span style="display:flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#f59e0b;display:inline-block"></span>กำลังดำเนินการ ${iW}%</span>\n        ${nW > 0 ? `<span style="display:flex;align-items:center;gap:3px"><span style="width:7px;height:7px;border-radius:50%;background:#e2e8f0;display:inline-block"></span>ไม่พบ ${nW}%</span>` : ""}\n      </div>\n\n      ${isSelected ? `<div style="margin-top:10px;font-size:11px;color:#2563eb;font-weight:600;text-align:center">● กำลังแสดงเฉพาะ Flight นี้ &nbsp;<span style="opacity:.7">(คลิกอีกครั้งเพื่อยกเลิก)</span></div>` : `<div style="margin-top:10px;font-size:11px;color:var(--muted);text-align:center">คลิกเพื่อกรองตาราง</div>`}\n    </div>`;
    }).join("");
    container.innerHTML = cards;
    if (window.lucide) lucide.createIcons();
    clearInterval(window._lpFlightTimer);
    window._lpFlightTimer = setInterval(() => renderLpFlightSummaryCards(lpCurrentPlan), 6e4);
}

function updateLpFlightSelect() {
    const sel = document.getElementById("lpCtfFlightSel");
    if (!sel) return;
    const plan = lpCurrentPlan;
    if (!plan?.rows?.length) {
        sel.innerHTML = '<option value="">— ยังไม่มี Load Plan —</option>';
        const area = document.getElementById("lpCtfPreviewArea");
        if (area) area.innerHTML = '<div style="color:#6b7280;text-align:center;padding:80px 20px;font-size:14px">Import Load Plan CSV ก่อน</div>';
        return;
    }
    const flights = new Map;
    for (const r of plan.rows) {
        const key = `${r.flightNumber || "—"}|${r.destination || ""}`;
        if (!flights.has(key)) flights.set(key, {
            flight: r.flightNumber || "—",
            dest: r.destination || "",
            count: 0
        });
        flights.get(key).count++;
    }
    const prev = sel.value;
    sel.innerHTML = '<option value="">— เลือกเที่ยวบิน —</option>' + Array.from(flights.entries()).map(([key, g]) => `<option value="${key}">${g.flight}${g.dest ? " → " + g.dest : ""} (${g.count} งาน)</option>`).join("");
    if (prev && [ ...flights.keys() ].includes(prev)) sel.value = prev; else if (flights.size > 0) sel.value = [ ...flights.keys() ][0];
    renderLpCtfPreview();
}

function renderLpCtfPreview() {
    const area = document.getElementById("lpCtfPreviewArea");
    if (!area) return;
    const flightKey = document.getElementById("lpCtfFlightSel")?.value || "";
    const plan = lpCurrentPlan;
    if (!flightKey || !plan?.rows?.length) {
        area.innerHTML = '<div style="color:#6b7280;text-align:center;padding:80px 20px;font-size:14px">เลือกเที่ยวบินเพื่อดู Preview CTF</div>';
        return;
    }
    const [flightNum, dest] = flightKey.split("|");
    const rows = plan.rows.filter(r => (r.flightNumber || "—") === flightNum && (r.destination || "") === dest);
    const driver = document.getElementById("lpCtfDriver")?.value || "";
    const plate = document.getElementById("lpCtfPlate")?.value || "";
    const velType = document.getElementById("lpCtfVelType")?.value || "6 ล้อ";
    const tmo = document.getElementById("lpCtfTmo")?.value || "INTER";
    const html = buildCtfPreviewHtml({
        driver: driver,
        plate: plate,
        velType: velType,
        tmo: tmo,
        relBy: "",
        unloadBy: "",
        rows: rows.map(r => ({
            houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
            flightNumber: r.flightNumber || flightNum,
            customerName: r.customerName || "",
            destination: r.destination || dest || "",
            pieces: r.pieces || "",
            awbNumber: r.awbNumber || ""
        })),
        jobs: state.dashboard?.jobs || []
    });
    area.innerHTML = `<div style="transform:scale(0.78);transform-origin:top center;width:128%;margin-left:-14%;pointer-events:none">${html}</div>`;
}

function printLpCtfPreview() {
    const area = document.getElementById("lpCtfPreviewArea");
    if (!area) return;
    const inner = area.querySelector("div");
    if (!inner) {
        toast("เลือกเที่ยวบินก่อนพิมพ์", "error");
        return;
    }
    const flightKey = document.getElementById("lpCtfFlightSel")?.value || "";
    if (!flightKey) {
        toast("เลือกเที่ยวบินก่อนพิมพ์", "error");
        return;
    }
    const plan = lpCurrentPlan;
    const [flightNum, dest] = flightKey.split("|");
    const rows = (plan?.rows || []).filter(r => (r.flightNumber || "—") === flightNum && (r.destination || "") === dest);
    const html = buildCtfPreviewHtml({
        driver: document.getElementById("lpCtfDriver")?.value || "",
        plate: document.getElementById("lpCtfPlate")?.value || "",
        velType: document.getElementById("lpCtfVelType")?.value || "6 ล้อ",
        tmo: document.getElementById("lpCtfTmo")?.value || "INTER",
        relBy: "",
        unloadBy: "",
        rows: rows.map(r => ({
            houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
            flightNumber: r.flightNumber || flightNum,
            customerName: r.customerName || "",
            destination: r.destination || dest || "",
            pieces: r.pieces || "",
            awbNumber: r.awbNumber || ""
        })),
        jobs: state.dashboard?.jobs || []
    });
    openCtfPrint(html);
}

function lpShowDetail(idx) {
    const plan = lpCurrentPlan;
    const q = (document.getElementById("lpTableSearch")?.value || "").toLowerCase();
    let rows = plan?.rows || [];
    if (q) rows = rows.filter(r => (r.houseNumber || "").toLowerCase().includes(q) || (r.flightNumber || "").toLowerCase().includes(q) || (r.customerName || "").toLowerCase().includes(q) || (r.destination || "").toLowerCase().includes(q));
    const r = rows[idx];
    if (!r) return;
    let etdBlock = "";
    if (r.flightTime) {
        const diff = new Date(r.flightTime).getTime() - Date.now();
        const h = Math.floor(diff / 36e5);
        const m = Math.floor(diff % 36e5 / 6e4);
        const color = diff < 0 ? "#94a3b8" : diff < 72e5 ? "#ef4444" : diff < 216e5 ? "#f59e0b" : "#22c55e";
        const label = diff < 0 ? "บินแล้ว" : `บินใน ${h}ชม.${m}น.`;
        etdBlock = `<div style="margin-top:12px;padding:10px 14px;background:#f8fafc;border-radius:10px;border-left:3px solid ${color}">\n      <div style="font-size:11px;color:var(--muted);margin-bottom:2px">เวลาบิน (ETD)</div>\n      <div style="font-weight:700;color:${color};font-size:14px">${formatBangkok(r.flightTime)}</div>\n      <div style="font-size:12px;color:${color}">${label}</div>\n    </div>`;
    }
    const statusColor = {
        Completed: "#22c55e",
        LoadingReady: "#2563eb",
        XRayPassed: "#8b5cf6",
        ReadyForTerminal: "#f59e0b",
        Stored: "#94a3b8",
        Inbound: "#64748b",
        Assigned: "#64748b",
        Pickup: "#f59e0b",
        Pending: "#94a3b8"
    }[r.jobStatus] || "#94a3b8";
    const html = `<div style="position:fixed;inset:0;z-index:9000;display:flex;justify-content:flex-end" onclick="if(event.target===this)this.remove()">\n    <div style="width:380px;background:var(--surface);box-shadow:-4px 0 32px rgba(0,0,0,.15);overflow-y:auto;animation:slideInRight .2s ease">\n      \x3c!-- Header --\x3e\n      <div style="padding:20px 22px 16px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;background:var(--surface);z-index:1">\n        <div>\n          <div style="font-size:11px;color:var(--muted);margin-bottom:3px">รายละเอียด House</div>\n          <div style="font-size:18px;font-weight:800;font-family:monospace;color:var(--ink)">${safeHtml(r.houseNumber)}</div>\n        </div>\n        <button onclick="this.closest('[style*=fixed]').remove()" style="background:#f1f5f9;border:none;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:16px;color:var(--muted)">✕</button>\n      </div>\n\n      <div style="padding:20px 22px">\n        \x3c!-- Match status --\x3e\n        <div style="margin-bottom:16px">\n          ${r.matched ? `<span style="background:#dcfce7;color:#15803d;padding:5px 14px;border-radius:99px;font-size:12px;font-weight:700">✓ พบใน System</span>` : `<span style="background:#fee2e2;color:#dc2626;padding:5px 14px;border-radius:99px;font-size:12px;font-weight:700">✕ ไม่พบใน System</span>`}\n        </div>\n\n        \x3c!-- Flight + ETD --\x3e\n        <div style="margin-bottom:16px;padding:14px;background:#f0fdfa;border-radius:12px;border:1px solid #99f6e4">\n          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">\n            <i data-lucide="plane-takeoff" style="width:16px;height:16px;color:#0f766e"></i>\n            <span style="font-weight:800;font-size:15px;color:#0f766e">${safeHtml(r.flightNumber || "—")}</span>\n            ${r.destination ? `<span style="font-size:13px;color:#0f766e">→ ${safeHtml(r.destination)}</span>` : ""}\n          </div>\n          ${etdBlock}\n        </div>\n\n        \x3c!-- Info Grid --\x3e\n        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">ลูกค้า</div>\n            <div style="font-size:13px;font-weight:600;color:var(--ink)">${safeHtml(r.customerName || "—")}</div>\n          </div>\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">สถานะงาน</div>\n            <div style="font-size:13px;font-weight:700;color:${statusColor}">${safeHtml(r.jobStatus || "ไม่พบ")}</div>\n          </div>\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">WH Location</div>\n            <div style="font-size:13px;font-weight:700;color:#1d4ed8">${safeHtml(r.warehouseLocation || "—")}</div>\n          </div>\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">Zone</div>\n            <div style="font-size:13px;font-weight:600;color:var(--ink)">${safeHtml(r.zoneId || "—")}</div>\n          </div>\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">จำนวน (PCS)</div>\n            <div style="font-size:13px;font-weight:700;color:var(--ink)">${r.pieces || "—"}</div>\n          </div>\n          <div style="padding:12px;background:#f8fafc;border-radius:10px">\n            <div style="font-size:10px;color:var(--muted);margin-bottom:4px">น้ำหนัก (KG)</div>\n            <div style="font-size:13px;font-weight:700;color:var(--ink)">${r.weight || "—"}</div>\n          </div>\n        </div>\n\n        ${r.awbNumber ? `<div style="padding:12px 14px;background:#eff6ff;border-radius:10px;margin-bottom:16px">\n          <div style="font-size:10px;color:#2563eb;margin-bottom:2px">AWB Number</div>\n          <div style="font-size:14px;font-weight:700;font-family:monospace;color:#1d4ed8">${safeHtml(r.awbNumber)}</div>\n        </div>` : ""}\n\n        \x3c!-- Action buttons --\x3e\n        ${r.matched ? `<div style="display:flex;gap:8px;flex-wrap:wrap">\n          <button onclick="setView('orders');setTimeout(()=>{ const s=document.getElementById('searchInput');if(s){s.value='${safeHtml(r.houseNumber)}';s.dispatchEvent(new Event('input'));}},300);this.closest('[style*=fixed]').remove()" \n            style="flex:1;padding:10px;background:#0f766e;color:#fff;border:none;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer">\n            <i data-lucide="external-link" style="width:13px;height:13px"></i> เปิดใบงาน\n          </button>\n        </div>` : `<div style="padding:12px;background:#fef2f2;border-radius:10px;font-size:12px;color:#dc2626;text-align:center">\n          ⚠ House นี้ยังไม่มีใน System — กรุณาสร้างใบงานก่อน\n        </div>`}\n      </div>\n    </div>\n  </div>`;
    const overlay = document.createElement("div");
    overlay.innerHTML = html;
    document.body.appendChild(overlay.firstElementChild);
    if (window.lucide) lucide.createIcons();
}

const obOpenState = {
    zoom: .78,
    flightKey: null,
    mode: "import"
};

async function renderObOpenPage() {
    obOpenRenderHistory();
    try {
        const data = await api("/api/loadplan/latest", null, "GET");
        lpCurrentPlan = data.latest;
        if (lpCurrentPlan?.rows?.length) {
            obOpenRenderFlightGroups();
        }
    } catch (e) {
        console.warn("renderObOpenPage:", e);
    }
}

function obOpenRenderFlightGroups() {
    const plan = lpCurrentPlan;
    const sec = document.getElementById("obOpenFlightSection");
    const list = document.getElementById("obOpenGroupList");
    if (!sec || !list) return;
    if (!plan?.rows?.length) {
        sec.hidden = true;
        return;
    }
    sec.hidden = false;
    const flights = new Map;
    for (const r of plan.rows) {
        const key = `${r.flightNumber || "—"}|${r.destination || ""}`;
        if (!flights.has(key)) flights.set(key, {
            flight: r.flightNumber || "—",
            dest: r.destination || "",
            rows: []
        });
        flights.get(key).rows.push(r);
    }
    list.innerHTML = Array.from(flights.entries()).map(([key, g]) => {
        const isActive = obOpenState.flightKey === key;
        const custs = [ ...new Set(g.rows.map(r => r.customerName).filter(Boolean)) ].slice(0, 3).join(" / ") || "—";
        return `<button type="button" onclick="obOpenSelectFlight('${key.replace(/'/g, "'")}',this)"\n      style="width:100%;text-align:left;padding:10px 13px;border:1.5px solid ${isActive ? "#0f766e" : "#e2e8f0"};border-radius:10px;background:${isActive ? "#f0fdf4" : "#fff"};cursor:pointer;transition:all .15s"\n      onmouseover="if(!this.classList.contains('ob-active'))this.style.borderColor='#94a3b8'"\n      onmouseout="if(!this.classList.contains('ob-active'))this.style.borderColor='#e2e8f0'"\n      ${isActive ? 'class="ob-active"' : ""}>\n      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">\n        <span style="font-weight:800;font-size:13px;color:#0f766e">${g.flight}${g.dest ? " → " + g.dest : ""}</span>\n        <span style="background:#f0fdf4;color:#166534;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px">${g.rows.length} งาน</span>\n      </div>\n      <div style="font-size:11px;color:#475569">${custs}</div>\n    </button>`;
    }).join("");
    if (!obOpenState.flightKey && flights.size > 0) {
        const firstKey = [ ...flights.keys() ][0];
        obOpenState.flightKey = firstKey;
        obOpenUpdatePreview();
        list.querySelector("button")?.classList.add("ob-active");
    }
}

function obOpenSelectFlight(key, btn) {
    obOpenState.flightKey = key;
    document.querySelectorAll("#obOpenGroupList button").forEach(b => {
        b.style.borderColor = "#e2e8f0";
        b.style.background = "#fff";
        b.classList.remove("ob-active");
    });
    if (btn) {
        btn.style.borderColor = "#0f766e";
        btn.style.background = "#f0fdf4";
        btn.classList.add("ob-active");
    }
    obOpenUpdatePreview();
}

function obOpenUpdatePreview() {
    const area = document.getElementById("obOpenCtfArea");
    if (!area) return;
    const mode = obOpenState.mode;
    let rows = [];
    let driver = "", plate = "", velType = "6 ล้อ", tmo = "INTER", relBy = "", unloadBy = "";
    if (mode === "import") {
        const plan = lpCurrentPlan;
        const key = obOpenState.flightKey;
        if (!key || !plan?.rows?.length) {
            area.innerHTML = '<div class="empty-state">เลือก Flight Group เพื่อดู Preview ใบ CTF</div>';
            return;
        }
        const [flightNum, dest] = key.split("|");
        const planRows = plan.rows.filter(r => (r.flightNumber || "—") === flightNum && (r.destination || "") === dest);
        rows = planRows.map(r => ({
            houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
            flightNumber: r.flightNumber || flightNum,
            customerName: r.customerName || "",
            destination: r.destination || dest || "",
            pieces: r.pieces || "",
            awbNumber: r.awbNumber || ""
        }));
        driver = document.getElementById("obOpenDriver")?.value || "";
        plate = document.getElementById("obOpenPlate")?.value || "";
        velType = document.getElementById("obOpenVelType")?.value || "6 ล้อ";
        tmo = document.getElementById("obOpenTmo")?.value || "INTER";
        relBy = document.getElementById("obOpenRelBy")?.value || "";
        unloadBy = document.getElementById("obOpenUnloadBy")?.value || "";
    } else {
        const houses = (document.getElementById("obCreateHouses")?.value || "").split(/\n/).map(s => s.trim()).filter(Boolean);
        const flight = document.getElementById("obCreateFlight")?.value || "";
        const dest = document.getElementById("obCreateDest")?.value || "";
        if (!houses.length) {
            area.innerHTML = '<div class="empty-state">กรอก House Numbers เพื่อดู Preview CTF</div>';
            return;
        }
        rows = houses.map(h => ({
            houseNumber: h,
            flightNumber: flight,
            customerName: "",
            destination: dest,
            pieces: "",
            awbNumber: ""
        }));
        driver = document.getElementById("obCreateDriver")?.value || "";
        plate = document.getElementById("obCreatePlate")?.value || "";
        velType = document.getElementById("obCreateVelType")?.value || "6 ล้อ";
        tmo = document.getElementById("obCreateTmo")?.value || "INTER";
    }
    const html = buildCtfPreviewHtml({
        driver: driver,
        plate: plate,
        velType: velType,
        tmo: tmo,
        relBy: relBy,
        unloadBy: unloadBy,
        rows: rows,
        jobs: state.dashboard?.jobs || []
    });
    const z = obOpenState.zoom;
    const w = Math.round(100 / z);
    const ml = Math.round((100 - w) / 2);
    area.innerHTML = `<div style="transform:scale(${z});transform-origin:top center;width:${w}%;margin-left:${ml}%;pointer-events:none">${html}</div>`;
}

function obOpenZoom(dir) {
    const cur = obOpenState.zoom;
    if (dir === "out") obOpenState.zoom = Math.max(.45, +(cur - .07).toFixed(2)); else if (dir === "in") obOpenState.zoom = Math.min(1.4, +(cur + .07).toFixed(2)); else obOpenState.zoom = .78;
    const pctEl = document.getElementById("obOpenZoomPct");
    if (pctEl) pctEl.textContent = Math.round(obOpenState.zoom * 100) + "%";
    obOpenUpdatePreview();
}

function obOpenPrint() {
    const mode = obOpenState.mode;
    let rows = [], driver = "", plate = "", velType = "6 ล้อ", tmo = "INTER", relBy = "", unloadBy = "";
    if (mode === "import") {
        const plan = lpCurrentPlan;
        const key = obOpenState.flightKey;
        if (!key || !plan?.rows?.length) {
            toast("เลือก Flight Group ก่อนพิมพ์", "error");
            return;
        }
        const [flightNum, dest] = key.split("|");
        rows = plan.rows.filter(r => (r.flightNumber || "—") === flightNum && (r.destination || "") === dest).map(r => ({
            houseNumber: r.houseNumber,
            icNumber: r.icNumber || "",
            packageType: r.packageType || r.unit || "",
            flightNumber: r.flightNumber || flightNum,
            customerName: r.customerName || "",
            destination: r.destination || dest || "",
            pieces: r.pieces || "",
            awbNumber: r.awbNumber || ""
        }));
        driver = document.getElementById("obOpenDriver")?.value || "";
        plate = document.getElementById("obOpenPlate")?.value || "";
        velType = document.getElementById("obOpenVelType")?.value || "6 ล้อ";
        tmo = document.getElementById("obOpenTmo")?.value || "INTER";
        relBy = document.getElementById("obOpenRelBy")?.value || "";
        unloadBy = document.getElementById("obOpenUnloadBy")?.value || "";
    } else {
        const houses = (document.getElementById("obCreateHouses")?.value || "").split(/\n/).map(s => s.trim()).filter(Boolean);
        if (!houses.length) {
            toast("กรอก House Numbers ก่อนพิมพ์", "error");
            return;
        }
        const flight = document.getElementById("obCreateFlight")?.value || "";
        const dest = document.getElementById("obCreateDest")?.value || "";
        rows = houses.map(h => ({
            houseNumber: h,
            flightNumber: flight,
            customerName: "",
            destination: dest,
            pieces: "",
            awbNumber: ""
        }));
        driver = document.getElementById("obCreateDriver")?.value || "";
        plate = document.getElementById("obCreatePlate")?.value || "";
        velType = document.getElementById("obCreateVelType")?.value || "6 ล้อ";
        tmo = document.getElementById("obCreateTmo")?.value || "INTER";
    }
    const html = buildCtfPreviewHtml({
        driver: driver,
        plate: plate,
        velType: velType,
        tmo: tmo,
        relBy: relBy,
        unloadBy: unloadBy,
        rows: rows,
        jobs: state.dashboard?.jobs || []
    });
    openCtfPrint(html);
}

async function obOpenRenderHistory() {
    try {
        const data = await api("/api/loadplan/history", null, "GET");
        const el = document.getElementById("obOpenHistory");
        if (!el) return;
        if (!data.plans?.length) {
            el.innerHTML = '<span style="font-size:12px;color:var(--muted)">ยังไม่มีประวัติ</span>';
            return;
        }
        el.innerHTML = data.plans.slice(0, 5).map(p => {
            const dt = formatBangkok(p.importedAt).replace(/:\d\d$/, "");
            const chClass = p.hasChanges ? "background:#fef3c7;border-color:#f59e0b;color:#92400e" : "background:#f0fdf4;border-color:#86efac;color:#15803d";
            return `<div style="padding:6px 12px;border-radius:8px;border:1px solid;font-size:11px;${chClass}">\n        ${dt} · ${p.totalRows} รายการ${p.hasChanges ? ` · ⚠ เปลี่ยน+${p.added}/-${p.removed}` : " · ✓"}\n      </div>`;
        }).join("");
    } catch (e) {}
}

async function renderLpHistory() {
    try {
        const data = await api("/api/loadplan/history", null, "GET");
        const el = document.getElementById("lpHistoryList");
        if (!el) return;
        if (!data.plans?.length) {
            el.innerHTML = `<span style="font-size:12px;color:var(--muted)">ยังไม่มีประวัติ</span>`;
            return;
        }
        el.innerHTML = data.plans.slice(0, 8).map(p => {
            const dt = formatBangkok(p.importedAt).replace(/:\d\d$/, "");
            const chClass = p.hasChanges ? "background:#fef3c7;border-color:#f59e0b;color:#92400e" : "background:#f0fdf4;border-color:#86efac;color:#15803d";
            return `<div style="padding:6px 12px;border-radius:8px;border:1px solid;font-size:11px;cursor:pointer;${chClass}" title="${p.totalRows} รายการ, match ${p.matchedCount}">\n        ${dt} · ${p.totalRows} รายการ${p.hasChanges ? ` · ⚠ เปลี่ยน+${p.added}/-${p.removed}` : " · ✓"}\n      </div>`;
        }).join("");
    } catch (e) {}
}

async function lpImportCsv(file) {
    if (!file) return;
    const reader = new FileReader;
    reader.onload = async e => {
        const csvText = e.target.result;
        try {
            toast("กำลัง import...", "info");
            const res = await api("/api/loadplan/import", {
                csvText: csvText,
                importedBy: state.user?.id
            });
            if (res.ok) {
                const msg = res.changed ? `Import สำเร็จ — มีการเปลี่ยนแปลง: +${res.added} เพิ่ม, -${res.removed} ลบ` : `Import สำเร็จ — ${res.plan.totalRows} รายการ, ไม่มีการเปลี่ยนแปลง`;
                toast(msg, res.changed ? "warning" : "success");
                renderLoadPlan();
            }
        } catch (err) {
            toast(err.message, "error");
        }
    };
    reader.readAsText(file, "utf-8");
}

function updateWhZonePreview() {
    const r = parseInt(document.getElementById("whZoneRows")?.value) || 5;
    const c = parseInt(document.getElementById("whZoneCols")?.value) || 10;
    const l = parseInt(document.getElementById("whZoneLevels")?.value) || 2;
    const total = r * c * l;
    const el = document.getElementById("whZonePreviewText");
    if (el) el.innerHTML = `จะสร้าง <b>${total.toLocaleString()}</b> ช่องเก็บสินค้า (${r} แถว × ${c} คอลัมน์ × ${l} ชั้น)`;
}

async function seedWh3SketchZones() {
    const zones = [ {
        name: "Zone A",
        prefix: "A",
        rows: 1,
        cols: 3,
        color: "#fecaca",
        gridCol: 0,
        gridRow: 0
    }, {
        name: "Zone B",
        prefix: "B",
        rows: 1,
        cols: 3,
        color: "#fed7aa",
        gridCol: 0,
        gridRow: 1
    }, {
        name: "Zone C",
        prefix: "C",
        rows: 1,
        cols: 3,
        color: "#fef08a",
        gridCol: 0,
        gridRow: 2
    }, {
        name: "Rack Row 1",
        prefix: "1",
        rows: 1,
        cols: 10,
        color: "#bfdbfe",
        gridCol: 2,
        gridRow: 0
    }, {
        name: "Rack Row 2",
        prefix: "2",
        rows: 1,
        cols: 10,
        color: "#bfdbfe",
        gridCol: 2,
        gridRow: 1
    }, {
        name: "Rack Row 3",
        prefix: "3",
        rows: 1,
        cols: 10,
        color: "#bfdbfe",
        gridCol: 2,
        gridRow: 2
    }, {
        name: "Rack Row 4",
        prefix: "4",
        rows: 1,
        cols: 10,
        color: "#bfdbfe",
        gridCol: 2,
        gridRow: 3
    }, {
        name: "Rack Row 5",
        prefix: "5",
        rows: 1,
        cols: 10,
        color: "#bfdbfe",
        gridCol: 2,
        gridRow: 4
    } ];
    for (const zone of zones) {
        try {
            await api("/api/warehouse/zone/create", {
                ...zone,
                defaultLevels: 1,
                userId: state.user?.id || "system"
            });
        } catch (e) {}
    }
    try {
        await api("/api/warehouse/overlay/create", {
            type: "office",
            label: "Office",
            color: "#e0f2fe",
            canvasX: 20,
            canvasY: 30
        });
        await api("/api/warehouse/overlay/create", {
            type: "door",
            label: "ทางเข้า WH3",
            color: "#fef9c3",
            canvasX: 320,
            canvasY: 10
        });
        await api("/api/warehouse/overlay/create", {
            type: "aisle",
            label: "ทางเดิน",
            color: "#f1f5f9",
            canvasX: 270,
            canvasY: 50,
            ovW: 40,
            ovH: 400
        });
    } catch (e) {}
    toast("สร้างแผนที่ WH3 จากแบบร่างแล้ว ✓");
}

async function renderWarehouseStatus() {
    const container = document.querySelector("#view-wh-status");
    if (!container) return;
    let zonesData = [];
    try {
        const capRes = await fetch(API_BASE + "/api/warehouse/zones/capacity");
        zonesData = (await capRes.json()).zones || [];
    } catch (e) {
        container.innerHTML = loadErrorHtml("โหลดสถานะคลังไม่สำเร็จ", e, "renderWarehouseStatus()");
        return;
    }
    if (!whMapState.zones?.length) await loadWarehouseMap();
    const isAdmin = state.currentRole === "Admin";
    // Kept only while the legacy toolbar template is being rendered below.
    // Cartons are no longer converted to pallets for warehouse capacity.
    const ratio = 0;
    const statsHtml = `\n    <div class="wh-status-header">\n      <div class="wh-stat-card">\n        <i data-lucide="warehouse"></i>\n        <div><div class="wh-stat-num">${zonesData.length}</div><small>โซน</small></div>\n      </div>\n      <div class="wh-stat-card">\n        <i data-lucide="layers"></i>\n        <div><div class="wh-stat-num">${zonesData.reduce((s, z) => s + z.usedPallets, 0)}</div><small>พาเลทในคลัง</small></div>\n      </div>\n      <div class="wh-stat-card">\n        <i data-lucide="package"></i>\n        <div><div class="wh-stat-num">${zonesData.reduce((s, z) => s + z.usedBoxes, 0)}</div><small>กล่องในคลัง</small></div>\n      </div>\n      <div class="wh-stat-card ${whMapState.locations?.filter(l => l.occupiedBy?.length === 0).length > 0 ? "free" : ""}">\n        <i data-lucide="layout-grid"></i>\n        <div>\n          <div class="wh-stat-num">${whMapState.locations?.filter(l => l.occupiedBy?.length === 0).length || 0}</div>\n          <small>ช่องว่าง</small>\n        </div>\n      </div>\n    </div>`;
    const toolbarHtml = `\n    <div class="whs-tabs">\n      <button class="whs-tab active" id="whsTabMap" onclick="whsShowTab('map')">\n        <i data-lucide="map" style="width:14px"></i> แผนที่คลัง\n      </button>\n      <button class="whs-tab" id="whsTabCap" onclick="whsShowTab('cap')">\n        <i data-lucide="layers" style="width:14px"></i> ความจุโซน\n      </button>\n      <div style="flex:1"></div>\n      <button class="btn btn-sm" onclick="renderWarehouseStatus()" style="margin-left:8px">\n        <i data-lucide="refresh-cw" style="width:13px"></i> รีเฟรช\n      </button>\n      ${isAdmin ? `\n        <button class="btn btn-sm btn-outline" onclick="openZoneCapTable()">\n          <i data-lucide="table-2" style="width:13px"></i> ตั้งค่าความจุ\n        </button>\n        <button class="btn btn-sm btn-outline" onclick="openZoneRatioModal(${ratio})">อัตราส่วน</button>\n      ` : ""}\n    </div>`;
    const WH_OVERLAY_ICONS = {
        door: "log-in",
        aisle: "footprints",
        office: "building-2",
        pillar: "square",
        wall: "minus",
        label: "tag"
    };
    const overlays = whMapState.overlays || [];
    const mapZones = whMapState.zones || [];
    const mapLocs = whMapState.locations || [];
    const zoneBlocks = mapZones.map(zone => {
        const locs = mapLocs.filter(l => l.zoneId === zone.id);
        const x = zone.canvasX ?? 20;
        const y = zone.canvasY ?? 20;
        const cap = whCapData[zone.id];
        const capLight = cap?.trafficLight || "green";
        const lightDot = {
            green: "#22c55e",
            yellow: "#f59e0b",
            red: "#ef4444"
        }[capLight] || "#22c55e";
        const lightBg = {
            green: "#dcfce7",
            yellow: "#fef9c3",
            red: "#fee2e2"
        }[capLight] || "#dcfce7";
        const capFill = cap?.fillPct || 0;
        const palletTxt = cap ? cap.maxPallets ? `${cap.usedPallets}/${cap.maxPallets}P` : cap.usedPallets ? `${cap.usedPallets}P` : "" : "";
        const cells = Array.from({
            length: zone.rows
        }, (_, r) => Array.from({
            length: zone.cols
        }, (_, c) => {
            const loc = locs.find(l => l.row === r && l.col === c);
            if (!loc) return `<div class="whs-cell empty"></div>`;
            const occ = loc.occupiedBy?.length || 0;
            const max = loc.maxLevels || 1;
            const cls = occ === 0 ? "free" : occ >= max ? "full" : "partial";
            const houses = (loc.occupiedBy || []).map(o => o.houseNumber || o).join(", ");
            const houseShort = occ > 0 ? `<span class="whs-cell-hn">${(loc.occupiedBy[0]?.houseNumber || "").slice(-4)}</span>` : "";
            return `<div class="whs-cell ${cls}" title="${loc.code}: ${houses || "ว่าง"}"\n          onclick="whsShowLocDetail('${loc.id}','${loc.code}','${houses.replace(/'/g, "\\'")}',${occ},${max})">\n          <span class="whs-cell-code">${loc.code}</span>\n          ${houseShort}\n        </div>`;
        }).join("")).map(row => `<div class="whs-row">${row}</div>`).join("");
        const capFillEl = capFill > 0 ? `<div style="position:absolute;bottom:0;left:0;right:0;height:${capFill}%;background:${lightBg};pointer-events:none;z-index:0;transition:height .4s"></div>` : "";
        return `<div class="whs-zone-block" style="position:absolute;left:${x}px;top:${y}px;border-color:${zone.color};background:${zone.color}18;overflow:hidden">\n      ${capFillEl}\n      <div class="whs-zone-head" style="position:relative;z-index:1">\n        <span class="whs-zone-name">${safeHtml(zone.name)}</span>\n        ${palletTxt ? `<span class="whs-cap-pill" style="background:${lightBg};color:${lightDot}">\n          <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${lightDot};margin-right:3px;vertical-align:middle"></span>${palletTxt}\n        </span>` : ""}\n      </div>\n      <div class="whs-cells" style="position:relative;z-index:1">${cells}</div>\n    </div>`;
    }).join("");
    const overlayBlocks = overlays.filter(o => o.type !== "rowbreak").map(o => {
        const x = o.canvasX ?? 20, y = o.canvasY ?? 20;
        const w = o.ovW || 100, h = o.ovH || 100;
        const icon = WH_OVERLAY_ICONS[o.type] || "square";
        return `<div class="whs-overlay whs-overlay-${o.type}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${o.color}">\n      <i data-lucide="${icon}" style="width:18px;height:18px;opacity:.6"></i>\n      <span class="whs-overlay-label">${safeHtml(o.label)}</span>\n    </div>`;
    }).join("");
    const allX = [ ...mapZones.map(z => (z.canvasX ?? 20) + 500), ...overlays.map(o => (o.canvasX ?? 20) + (o.ovW || 100) + 20) ];
    const allY = [ ...mapZones.map(z => (z.canvasY ?? 20) + 400), ...overlays.map(o => (o.canvasY ?? 20) + (o.ovH || 100) + 20) ];
    const canvasW = Math.max(800, ...allX);
    const canvasH = Math.max(400, ...allY);
    const legendHtml = `\n    <div class="whs-legend">\n      <span class="whs-legend-item"><span class="whs-legend-dot free"></span>ว่าง</span>\n      <span class="whs-legend-item"><span class="whs-legend-dot partial"></span>บางส่วน</span>\n      <span class="whs-legend-item"><span class="whs-legend-dot full"></span>เต็ม</span>\n    </div>`;
    const mapViewHtml = `\n    <div class="whs-map-wrap" id="whsMapWrap">\n      ${legendHtml}\n      <div class="whs-canvas" style="min-width:${canvasW}px;min-height:${canvasH}px;position:relative">\n        ${zoneBlocks}${overlayBlocks}\n      </div>\n    </div>`;
    const lightColors = {
        green: "#dcfce7",
        yellow: "#fef9c3",
        red: "#fee2e2"
    };
    const darkColors = {
        green: "#16a34a",
        yellow: "#ca8a04",
        red: "#dc2626"
    };
    const capBlocks = zonesData.map(z => {
        const light = z.trafficLight || "green";
        const fillPct = z.fillPct || 0;
        const palletText = z.capacityUnit === "Area" ? `${z.usedAreaSqm || 0} / ${z.maxAreaSqm || 0} ตร.ม.` : z.capacityUnit === "Volume" ? `${z.usedVolumeCbm || 0} / ${z.maxVolumeCbm || 0} ลบ.ม.` : z.maxPallets ? `จัดเก็บจริง ${z.usedPallets} / ${z.maxPallets} พาเลท<br><small>จอง ${z.reservedPallets || 0} พาเลท · ${z.reservedHouseCount || 0} House · เหลือ ${z.availablePallets || 0} พาเลท</small>` : `จัดเก็บจริง ${z.usedPallets} พาเลท<br><small>จอง ${z.reservedPallets || 0} พาเลท · ${z.reservedHouseCount || 0} House</small>`;
        const boxText = z.maxBoxes ? `${z.usedBoxes} / ${z.maxBoxes} กล่อง` : z.usedBoxes ? `${z.usedBoxes} กล่อง` : "";
        const tags = z.houses.slice(0, 8).map(h => `<span class="zcb-tag">${h.houseNumber}${h.pallets || h.boxes ? ` (${h.pallets || 0}P ${h.boxes || 0}B)` : ""}</span>`).join("") + (z.houses.length > 8 ? `<span class="zcb-tag-more">+${z.houses.length - 8}</span>` : "");
        const editBtn = isAdmin ? `<button class="zcb-edit" onclick="openZoneCapModal('${z.id}','${z.name.replace(/'/g, "\\'")}',${z.maxPallets},${z.maxBoxes},${z.maxAreaSqm || 0},${z.maxVolumeCbm || 0},'${z.capacityUnit || "Pallet"}')"></button>` : "";
        return `\n      <div class="zcb" style="--zone-color:${z.color || "#dbeafe"};--fill:${fillPct}%;--light-bg:${lightColors[light]};--dark-c:${darkColors[light]}">\n        <div class="zcb-fill"></div>\n        <div class="zcb-inner">\n          <div class="zcb-head">\n            <span class="zcb-name">${z.name}</span>\n            <span class="zcb-traffic" style="background:${darkColors[light]}" title="${fillPct}% เต็ม"></span>\n            ${editBtn}\n          </div>\n          <div class="zcb-nums">\n            <div class="zcb-num-row"><span class="zcb-icon"></span><span class="zcb-big">${palletText}</span></div>\n            ${boxText ? `<div class="zcb-num-row"><span class="zcb-icon"></span><span class="zcb-big">${boxText}</span></div>` : ""}\n          </div>\n          <div class="zcb-tags">${tags || "<span style='color:var(--muted);font-size:12px'>ว่าง</span>"}</div>\n          <div class="zcb-foot">\n            <span>${z.houseCount} รายการ · ${fillPct}% เต็ม</span>\n            <button class="zcb-map-btn" onclick="whsShowTab('map')" title="ดูในแผนที่คลัง">แผนที่</button>\n          </div>\n        </div>\n      </div>`;
    }).join("");
    const capViewHtml = `<div class="zcb-grid" id="whsCapView">\n    ${zonesData.length ? capBlocks : "<div style='padding:40px;text-align:center;color:var(--muted)'>ยังไม่มีโซน</div>"}\n  </div>`;
    const totalStoredPallets = zonesData.reduce((sum, zone) => sum + (Number(zone.usedPallets) || 0), 0);
    const totalReservedPallets = zonesData.reduce((sum, zone) => sum + (Number(zone.reservedPallets) || 0), 0);
    const totalAvailablePallets = zonesData.reduce((sum, zone) => sum + (Number(zone.availablePallets) || 0), 0);
    const atRiskZones = zonesData.filter(zone => zone.fillPct >= 70);
    const pendingReservations = zonesData.flatMap(zone => (zone.reservedHouses || []).map(house => ({ ...house, zoneName: zone.name }))).sort((a, b) => String(a.reservedAt || "").localeCompare(String(b.reservedAt || "")));
    const controlTowerHtml = `<section style="border:1px solid #dbeafe;border-radius:16px;padding:18px;background:linear-gradient(135deg,#eff6ff,#fff);display:grid;gap:14px"><div style="display:flex;justify-content:space-between;gap:12px;align-items:start;flex-wrap:wrap"><div><strong style="font-size:18px">WH3 Control Tower</strong><small style="display:block;color:var(--muted);margin-top:2px">สถานะพื้นที่จัดเก็บและพื้นที่จองล่วงหน้า</small></div><span style="padding:5px 10px;border-radius:999px;background:${atRiskZones.length ? "#fef3c7" : "#dcfce7"};color:${atRiskZones.length ? "#92400e" : "#166534"};font-size:12px;font-weight:700">${atRiskZones.length ? `ต้องติดตาม ${atRiskZones.length} โซน` : "ทุกโซนปกติ"}</span></div><div style="display:grid;grid-template-columns:repeat(4,minmax(130px,1fr));gap:10px"><div style="padding:12px;border-radius:12px;background:#fff"><b style="font-size:22px">${totalStoredPallets}</b><small style="display:block;color:var(--muted)">พาเลทจัดเก็บจริง</small></div><div style="padding:12px;border-radius:12px;background:#fff7df"><b style="font-size:22px;color:#b45309">${totalReservedPallets}</b><small style="display:block;color:var(--muted)">พาเลทจองล่วงหน้า</small></div><div style="padding:12px;border-radius:12px;background:#f0fdf4"><b style="font-size:22px;color:#166534">${totalAvailablePallets}</b><small style="display:block;color:var(--muted)">พาเลทคงเหลือ</small></div><div style="padding:12px;border-radius:12px;background:#fff"><b style="font-size:22px">${pendingReservations.length}</b><small style="display:block;color:var(--muted)">House รอเข้าคลัง</small></div></div>${atRiskZones.length ? `<div style="padding:10px 12px;border-left:4px solid #f59e0b;border-radius:8px;background:#fffbeb;font-size:13px"><b>โซนเสี่ยง:</b> ${atRiskZones.map(zone => `${safeHtml(zone.name)} ${zone.fillPct}%`).join(" · ")}</div>` : ""}${pendingReservations.length ? `<div style="display:grid;gap:7px"><b style="font-size:13px">House ที่จองพื้นที่แล้ว รอรับเข้าคลัง</b>${pendingReservations.slice(0, 8).map(item => `<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;font-size:12px"><span><b>${safeHtml(item.houseNumber)}</b> · ${safeHtml(item.customerName || "-")}</span><span style="color:#b45309">${safeHtml(item.zoneName)} · ${item.reservedPallets || "ยังไม่ระบุ"}${item.reservedPallets ? " พาเลท" : ""}</span></div>`).join("")}${pendingReservations.length > 8 ? `<small style="color:var(--muted)">และอีก ${pendingReservations.length - 8} House</small>` : ""}</div>` : ""}</section>`;
    const noZonesHtml = !mapZones.length && !zonesData.length ? `\n    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:60px 20px;gap:16px;text-align:center">\n      <i data-lucide="warehouse" style="width:48px;height:48px;color:#94a3b8"></i>\n      <div style="font-size:18px;font-weight:700;color:var(--ink)">ยังไม่มีโซนคลัง</div>\n      <div style="font-size:13px;color:var(--muted);max-width:320px">ไปที่ <b>แผนที่คลัง</b> เพื่อสร้างโซนและช่องจัดเก็บก่อน แล้วค่อยกลับมาดูสถานะที่หน้านี้</div>\n      <button onclick="setView('warehouse')" style="padding:10px 20px;background:#2563eb;color:#fff;border:none;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:8px">\n        <i data-lucide="map" style="width:14px;height:14px"></i> ไปที่แผนที่คลัง →\n      </button>\n    </div>` : "";
    container.innerHTML = `\n    <div class="wh-status-layout" style="padding:20px;display:flex;flex-direction:column;gap:16px;min-height:calc(100vh - 120px)">\n      ${statsHtml}\n      ${noZonesHtml || toolbarHtml + `\n      <div id="whsMapPanel" style="min-height:520px;display:flex;flex-direction:column">${mapViewHtml}</div>\n      <div id="whsCapPanel" style="display:none">${capViewHtml}</div>`}\n    </div>`;
    container.querySelector(".wh-status-layout")?.insertAdjacentHTML("afterbegin", controlTowerHtml);
    container.querySelector('[onclick^="openZoneRatioModal"]')?.remove();
    lucide.createIcons();
}

function whsShowTab(tab) {
    document.getElementById("whsMapPanel").style.display = tab === "map" ? "flex" : "none";
    document.getElementById("whsCapPanel").style.display = tab === "cap" ? "" : "none";
    document.getElementById("whsTabMap")?.classList.toggle("active", tab === "map");
    document.getElementById("whsTabCap")?.classList.toggle("active", tab === "cap");
    document.getElementById("whsCapPanel").style.flexDirection = "column";
}

function whsShowLocDetail(locId, code, houses, occ, max) {
    const existing = document.getElementById("whsLocPopup");
    if (existing) existing.remove();
    const popup = document.createElement("div");
    popup.id = "whsLocPopup";
    popup.className = "modal-overlay show";
    const houseList = houses ? houses.split(", ").map(h => `<div class="wh-house-tag">${h}</div>`).join("") : `<p style="color:var(--muted);font-size:13px">ช่องนี้ว่างอยู่</p>`;
    popup.innerHTML = `\n    <div class="modal-box" style="max-width:360px">\n      <div class="modal-header">\n        <span>${code}</span>\n        <button class="modal-close" onclick="document.getElementById('whsLocPopup').remove()">✕</button>\n      </div>\n      <div class="modal-body" style="padding:16px 20px">\n        <p style="font-size:12px;color:var(--muted);margin:0 0 10px">ใช้ ${occ}/${max} ระดับ</p>\n        <div style="display:flex;flex-wrap:wrap;gap:6px">${houseList}</div>\n      </div>\n    </div>`;
    popup.addEventListener("click", e => {
        if (e.target === popup) popup.remove();
    });
    document.body.appendChild(popup);
}

function openZoneCapModal(zoneId, zoneName, maxPallets, maxBoxes, maxAreaSqm = 0, maxVolumeCbm = 0, capacityUnit = "Pallet") {
    const existing = document.getElementById("zoneCapModal");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.id = "zoneCapModal";
    modal.className = "modal-overlay show";
    modal.innerHTML = `\n    <div class="modal-box" style="max-width:400px">\n      <div class="modal-header">\n        <span>ตั้งค่าความจุโซน: ${zoneName}</span>\n        <button class="modal-close" onclick="document.getElementById('zoneCapModal').remove()">✕</button>\n      </div>\n      <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;padding:20px">\n        <label style="font-size:13px;font-weight:600">จำนวนพาเลทสูงสุด\n          <input id="zcMaxPallets" type="number" min="0" value="${maxPallets}" class="form-input" style="margin-top:4px">\n          <small style="color:var(--muted)">ใส่ 0 = ไม่จำกัด</small>\n        </label>\n        <label style="font-size:13px;font-weight:600">จำนวนกล่องสูงสุด\n          <input id="zcMaxBoxes" type="number" min="0" value="${maxBoxes}" class="form-input" style="margin-top:4px">\n          <small style="color:var(--muted)">ใส่ 0 = ไม่จำกัด</small>\n        </label>\n      </div>\n      <div class="modal-footer">\n        <button class="btn" onclick="saveZoneCapacity('${zoneId}')">บันทึก</button>\n        <button class="btn btn-outline" onclick="document.getElementById('zoneCapModal').remove()">ยกเลิก</button>\n      </div>\n    </div>`;
    document.body.appendChild(modal);
    modal.querySelector(".modal-body")?.insertAdjacentHTML("beforeend", `
      <label style="font-size:13px;font-weight:600">หน่วยหลักสำหรับแจ้งความจุ
        <select id="zcCapacityUnit" class="form-input" style="margin-top:4px">
          <option value="Pallet" ${capacityUnit === "Pallet" ? "selected" : ""}>พาเลท</option>
          <option value="Area" ${capacityUnit === "Area" ? "selected" : ""}>พื้นที่ (ตร.ม.)</option>
          <option value="Volume" ${capacityUnit === "Volume" ? "selected" : ""}>ปริมาตร (ลบ.ม.)</option>
        </select>
      </label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label style="font-size:13px;font-weight:600">พื้นที่สูงสุด (ตร.ม.)
          <input id="zcMaxAreaSqm" type="number" min="0" step="0.01" value="${maxAreaSqm}" class="form-input" style="margin-top:4px">
        </label>
        <label style="font-size:13px;font-weight:600">ปริมาตรสูงสุด (ลบ.ม.)
          <input id="zcMaxVolumeCbm" type="number" min="0" step="0.01" value="${maxVolumeCbm}" class="form-input" style="margin-top:4px">
        </label>
      </div>
      <small style="color:var(--muted);margin-top:-8px">ข้อมูลพื้นที่/ปริมาตรเป็นค่าเตรียมไว้ ใช้เมื่อเริ่มบันทึกขนาด Lot</small>`);
}

async function saveZoneCapacity(zoneId) {
    const maxPallets = parseInt(document.getElementById("zcMaxPallets")?.value) || 0;
    const maxBoxes = parseInt(document.getElementById("zcMaxBoxes")?.value) || 0;
    const maxAreaSqm = Number(document.getElementById("zcMaxAreaSqm")?.value) || 0;
    const maxVolumeCbm = Number(document.getElementById("zcMaxVolumeCbm")?.value) || 0;
    const capacityUnit = document.getElementById("zcCapacityUnit")?.value || "Pallet";
    try {
        await api("/api/warehouse/zone/update", {
            zoneId: zoneId,
            maxPallets: maxPallets,
            maxBoxes: maxBoxes,
            maxAreaSqm: maxAreaSqm,
            maxVolumeCbm: maxVolumeCbm,
            capacityUnit: capacityUnit,
            userId: state.currentUserId
        });
        document.getElementById("zoneCapModal")?.remove();
        toast("บันทึกความจุโซนแล้ว ✓");
        renderWarehouseStatus();
    } catch (e) {
        toast("Error: " + e.message, "error");
    }
}

function openZoneRatioModal(currentRatio) {
    const existing = document.getElementById("zoneRatioModal");
    if (existing) existing.remove();
    const modal = document.createElement("div");
    modal.id = "zoneRatioModal";
    modal.className = "modal-overlay show";
    modal.innerHTML = `\n    <div class="modal-box" style="max-width:360px">\n      <div class="modal-header">\n        <span>ตั้งค่าอัตราส่วนพาเลท/กล่อง</span>\n        <button class="modal-close" onclick="document.getElementById('zoneRatioModal').remove()">✕</button>\n      </div>\n      <div class="modal-body" style="padding:20px;display:flex;flex-direction:column;gap:12px">\n        <p style="font-size:13px;color:var(--muted);margin:0">1 พาเลท มีกี่กล่อง? (ใช้คำนวณ % ความจุรวม)</p>\n        <input id="zrRatio" type="number" min="1" value="${currentRatio}" class="form-input">\n      </div>\n      <div class="modal-footer">\n        <button class="btn" onclick="saveZoneRatio()">บันทึก</button>\n        <button class="btn btn-outline" onclick="document.getElementById('zoneRatioModal').remove()">ยกเลิก</button>\n      </div>\n    </div>`;
    document.body.appendChild(modal);
}

async function saveZoneRatio() {
    const ratio = parseInt(document.getElementById("zrRatio")?.value) || 10;
    try {
        await api("/api/warehouse/config", {
            palletToBoxRatio: ratio
        });
        document.getElementById("zoneRatioModal")?.remove();
        toast("บันทึกอัตราส่วนแล้ว ✓");
        renderWarehouseStatus();
    } catch (e) {
        toast("Error: " + e.message, "error");
    }
}

function renderWarehouseMap(forceEditor = false) {
    Promise.all([ loadWarehouseMap(), loadWhProfiles() ]).then(async () => {
        if (!whMapState.zones?.length && !whProfiles?.length) {
            await seedWh3SketchZones();
            await loadWarehouseMap();
        }
        if (!forceEditor && whMapState.zones && whMapState.zones.length > 0) {
            collapseWhEditorToCard();
        } else {
            renderWhZoneGrid();
            updateWhZoneListWithReorder();
            renderWhOverlayList();
            updateWhMapStats();
            loadWhLog();
        }
    });
}

function renderWarehouseEditor() {
    renderWhZoneGrid();
    updateWhZoneListWithReorder();
    renderWhOverlayList();
    updateWhMapStats();
    loadWhLog();
}

const WH_OVERLAY_ICONS = {
    door: "log-in",
    aisle: "footprints",
    office: "building-2",
    pillar: "square",
    wall: "minus",
    label: "tag",
    rowbreak: "corner-down-left"
};

const WH_OVERLAY_LABEL = {
    door: "ประตู",
    aisle: "ทางเดิน",
    office: "ออฟฟิศ",
    pillar: "เสา",
    wall: "กำแพง",
    label: "ป้าย",
    rowbreak: "แถวใหม่"
};

const WH_SNAP = 10;

function snapGrid(v) {
    return Math.round(v / WH_SNAP) * WH_SNAP;
}

let _whDragCleanup = null;

function renderWhZoneGrid() {
    const canvas = $("#whZoneGrid");
    if (!canvas) return;
    const zoneHtml = whMapState.zones.map(zone => {
        const locs = whMapState.locations.filter(l => l.zoneId === zone.id);
        const rows = zone.rows, cols = zone.cols;
        const isFlexible = zone.storageMode === "Flexible";
        const x = zone.canvasX ?? 20;
        const y = zone.canvasY ?? 20;
        const occTotal = locs.reduce((s, l) => s + l.occupiedBy.length, 0);
        const lvlTotal = locs.reduce((s, l) => s + l.maxLevels, 0);
        const cells = Array.from({
            length: rows
        }, (_, r) => Array.from({
            length: cols
        }, (_, c) => {
            const loc = locs.find(l => l.row === r && l.col === c);
            if (!loc) return `<div class="wh-cell empty"></div>`;
            const occ = loc.occupiedBy.length, max = loc.maxLevels;
            const cls = occ === 0 ? "free" : isFlexible ? "partial" : occ >= max ? "full" : "partial";
            const lvl = max > 1 ? `<span class="wh-levels">${max}L</span>` : "";
            const houses = loc.occupiedBy.map(o => o.houseNumber || o).join(", ");
            const pieces = loc.occupiedBy.reduce((sum, item) => sum + (Number(item.pieces) || 0), 0);
            const occTxt = occ > 0 ? `<span class="wh-occ" title="${houses}">${isFlexible ? `${occ} Lot${pieces ? ` · ${pieces} ชิ้น` : ""}` : `${occ}/${max}`}</span>` : "";
            const houseTags = occ > 0 ? loc.occupiedBy.map(o => `<span class="wh-house-mini">${safeHtml(o.houseNumber || o)}</span>`).join("") : "";
            return `<div class="wh-cell ${cls}" data-loc-id="${loc.id}" title="${loc.code}: ${houses || "ว่าง"}">\n          <span class="wh-cell-code">${loc.code}</span>${lvl}${occTxt}${houseTags}\n        </div>`;
        }).join("")).map(row => `<div class="wh-row">${row}</div>`).join("");
        const cap = whCapData[zone.id];
        const capLight = cap?.trafficLight || "green";
        const capFill = cap?.fillPct || 0;
        const lightDot = {
            green: "#22c55e",
            yellow: "#f59e0b",
            red: "#ef4444"
        }[capLight] || "#22c55e";
        const lightBg = {
            green: "#dcfce7",
            yellow: "#fef9c3",
            red: "#fee2e2"
        }[capLight] || "#dcfce7";
        const palletTxt = cap ? cap.maxPallets ? `${cap.usedPallets}/${cap.maxPallets}P` : `${cap.usedPallets}P` : "";
        const boxTxt = cap ? cap.maxBoxes ? ` · ${cap.usedBoxes}/${cap.maxBoxes}B` : cap.usedBoxes ? ` · ${cap.usedBoxes}B` : "" : "";
        const capBadge = cap ? `<span class="wh-cap-badge" style="background:${lightBg};color:${lightDot}" onclick="event.stopPropagation();setView('wh-status')" title="ดูสถานะความจุ">\n           <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${lightDot};margin-right:4px;vertical-align:middle"></span>${palletTxt}${boxTxt}\n         </span>` : "";
        const capFillHtml = capFill > 0 ? `<div class="wh-zone-cap-fill" style="height:${capFill}%;background:${lightBg}"></div>` : "";
        const flexibleSummary = isFlexible ? `${occTotal} Lot · ${locs.reduce((sum, location) => sum + (location.occupiedBy || []).reduce((inner, item) => inner + (Number(item.pieces) || 0), 0), 0)} ชิ้น · พื้นที่ยืดหยุ่น` : `${rows}×${cols} · ${occTotal}/${lvlTotal}`;
        return `<div class="wh-canvas-item wh-zone-block"\n        style="border-color:${zone.color};background:${zone.color}18;left:${x}px;top:${y}px;overflow:hidden;position:absolute"\n        data-wh-id="${zone.id}" data-wh-type="zone">\n      ${capFillHtml}\n      <div class="wh-zone-header wh-drag-handle" style="position:relative;z-index:1">\n        <span class="wh-zone-title">${safeHtml(zone.name)}</span>\n        <span style="font-size:10px;color:var(--muted);font-weight:400;margin-left:4px">${flexibleSummary}</span>\n        ${capBadge}\n        <div class="wh-zone-actions">\n          <button class="icon-button" data-edit-zone="${zone.id}" title="แก้ไข"><i data-lucide="pencil"></i></button>\n          <button class="icon-button danger" data-delete-zone="${zone.id}" title="ลบ"><i data-lucide="trash-2"></i></button>\n        </div>\n      </div>\n      <div class="wh-zone-cells" style="position:relative;z-index:1">${cells}</div>\n    </div>`;
    }).join("");
    const overlayHtml = whMapState.overlays.map(ov => {
        const x = ov.canvasX ?? 20;
        const y = ov.canvasY ?? 20;
        if (ov.type === "rowbreak") return "";
        const icon = WH_OVERLAY_ICONS[ov.type] || "square";
        const ovDefaults = {
            door: {
                w: 100,
                h: 160
            },
            aisle: {
                w: 80,
                h: 220
            },
            office: {
                w: 160,
                h: 160
            },
            pillar: {
                w: 60,
                h: 60
            },
            wall: {
                w: 200,
                h: 40
            },
            label: {
                w: 120,
                h: 60
            }
        };
        const def = ovDefaults[ov.type] || {
            w: 100,
            h: 140
        };
        const ovW = ov.ovW || def.w, ovH = ov.ovH || def.h;
        return `<div class="wh-canvas-item wh-overlay-block wh-overlay-${ov.type} wh-drag-handle"\n        style="background:${ov.color};border-color:${ov.color === "#f1f5f9" ? "#cbd5e1" : ov.color}88;left:${x}px;top:${y}px;width:${ovW}px;height:${ovH}px"\n        data-wh-id="${ov.id}" data-wh-type="overlay" data-ov-w="${ovW}" data-ov-h="${ovH}">\n      <i data-lucide="${icon}" style="pointer-events:none;width:24px;height:24px;opacity:.7"></i>\n      <span class="wh-overlay-name" style="pointer-events:none">${safeHtml(ov.label)}</span>\n      ${ov.sublabel ? `<span class="wh-overlay-sub" style="pointer-events:none">${safeHtml(ov.sublabel)}</span>` : ""}\n      <div class="wh-item-actions" style="pointer-events:all">\n        <button class="icon-button" data-edit-overlay="${ov.id}" title="แก้ไข"><i data-lucide="pencil"></i></button>\n        <button class="icon-button danger" data-del-overlay="${ov.id}" title="ลบ"><i data-lucide="x"></i></button>\n      </div>\n      <div class="wh-resize-handle" data-resize-id="${ov.id}" title="ลากเพื่อขยาย/หด"></div>\n    </div>`;
    }).join("");
    const buildingHtml = (whMapState.buildingOutlines || []).map(building => `<div aria-label="${safeHtml(building.label)}" style="pointer-events:none;position:absolute;left:${building.canvasX}px;top:${building.canvasY}px;width:${building.width}px;height:${building.height}px;border:3px solid ${building.color || "#64748b"};border-radius:18px;background:${building.background || "transparent"};z-index:0"><span style="position:absolute;top:-30px;left:8px;padding:3px 8px;border-radius:7px;background:#fff;color:${building.color || "#334155"};font-size:12px;font-weight:800;white-space:nowrap">${safeHtml(building.label)}</span></div>`).join("");
    const allX = [ ...whMapState.zones.map(z => (z.canvasX ?? 20) + 600), ...whMapState.overlays.map(o => (o.canvasX ?? 20) + 100), ...(whMapState.buildingOutlines || []).map(b => b.canvasX + b.width) ];
    const allY = [ ...whMapState.zones.map(z => (z.canvasY ?? 20) + 500), ...whMapState.overlays.map(o => (o.canvasY ?? 20) + 200), ...(whMapState.buildingOutlines || []).map(b => b.canvasY + b.height) ];
    canvas.style.minWidth = Math.max(900, ...allX) + "px";
    canvas.style.minHeight = Math.max(520, ...allY) + "px";
    canvas.innerHTML = buildingHtml + zoneHtml + overlayHtml;
    canvas.querySelectorAll("[aria-label]").forEach((element, index) => {
        const building = whMapState.buildingOutlines[index];
        if (!building) return;
        element.dataset.whBuildingId = building.id || `building-${index + 1}`;
        element.title = "ลากกรอบหรือชื่ออาคารเพื่อย้ายทุกโซนภายในอาคารพร้อมกัน";
        element.style.pointerEvents = "auto";
        element.style.cursor = "grab";
    });
    canvas.querySelectorAll(".wh-zone-block").forEach(block => {
        const handle = document.createElement("button");
        handle.type = "button";
        handle.dataset.zoneResizeId = block.dataset.whId;
        handle.title = "ลากเพื่อเพิ่ม/ลดความกว้างของโซน";
        handle.textContent = "↔";
        handle.style.cssText = "position:absolute;right:3px;bottom:3px;z-index:6;width:20px;height:24px;padding:0;border:0;border-radius:4px;color:#fff;background:#2563eb;font-size:13px;line-height:1;cursor:ew-resize";
        block.append(handle);
    });
    applyWarehouseZoom(whViewportState.zoom);
    canvas.querySelectorAll("[data-loc-id]").forEach(cell => cell.addEventListener("click", e => {
        if (!e._wasDrag) openWhLocationDetail(cell.dataset.locId);
    }));
    canvas.querySelectorAll("[data-edit-zone]").forEach(btn => btn.addEventListener("click", e => {
        e.stopPropagation();
        openWhZoneEdit(btn.dataset.editZone);
    }));
    canvas.querySelectorAll("[data-delete-zone]").forEach(btn => btn.addEventListener("click", e => {
        e.stopPropagation();
        deleteWhZone(btn.dataset.deleteZone);
    }));
    canvas.querySelectorAll("[data-edit-overlay]").forEach(btn => btn.addEventListener("click", e => {
        e.stopPropagation();
        openWhOverlayEdit(btn.dataset.editOverlay);
    }));
    canvas.querySelectorAll("[data-del-overlay]").forEach(btn => btn.addEventListener("click", e => {
        e.stopPropagation();
        deleteWhOverlay(btn.dataset.delOverlay);
    }));
    lucide.createIcons();
    initWhDrag(canvas);
    initWarehouseViewport();
}

function applyWarehouseZoom(zoom = 1) {
    whViewportState.zoom = Math.min(1.6, Math.max(.55, Math.round(zoom * 100) / 100));
    const grid = $("#whZoneGrid");
    const label = $("#whZoomLabel");
    if (grid) grid.style.zoom = whViewportState.zoom;
    if (label) label.textContent = `${Math.round(whViewportState.zoom * 100)}%`;
}

function resetWarehouseViewport() {
    applyWarehouseZoom(1);
    const viewport = $("#whMapCanvas");
    if (viewport) {
        viewport.scrollLeft = 0;
        viewport.scrollTop = 0;
    }
}

function initWarehouseViewport() {
    const viewport = $("#whMapCanvas");
    const grid = $("#whZoneGrid");
    if (!viewport || !grid || viewport.dataset.viewportBound === "true") return;
    viewport.dataset.viewportBound = "true";
    let panning = null;
    grid.addEventListener("pointerdown", event => {
        if (event.button !== 0 || event.target !== grid || whMapState.activeTool !== "select") return;
        panning = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
        grid.style.cursor = "grabbing";
        grid.setPointerCapture?.(event.pointerId);
    });
    grid.addEventListener("pointermove", event => {
        if (!panning) return;
        viewport.scrollLeft = panning.left - (event.clientX - panning.x);
        viewport.scrollTop = panning.top - (event.clientY - panning.y);
    });
    const stopPan = () => {
        if (!panning) return;
        panning = null;
        grid.style.cursor = whMapState.activeTool === "select" ? "grab" : "crosshair";
    };
    grid.addEventListener("pointerup", stopPan);
    grid.addEventListener("pointercancel", stopPan);
    viewport.addEventListener("wheel", event => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        applyWarehouseZoom(whViewportState.zoom + (event.deltaY < 0 ? .1 : -.1));
    }, { passive: false });
    grid.style.cursor = "grab";
}

function initWhDrag(canvas) {
    if (_whDragCleanup) _whDragCleanup();
    let dragging = null, startMX, startMY, startL, startT, moved = false;
    function onMouseDown(e) {
        if (e.target.closest("button") || e.target.closest(".wh-cell") || e.target.closest(".wh-cap-badge")) return;
        const handle = e.target.closest(".wh-drag-handle");
        if (!handle) return;
        const item = handle.classList.contains("wh-canvas-item") ? handle : handle.closest(".wh-canvas-item");
        if (!item || !item.dataset.whId) return;
        e.preventDefault();
        dragging = item;
        moved = false;
        dragging.classList.add("wh-dragging");
        startMX = e.clientX;
        startMY = e.clientY;
        startL = parseInt(dragging.style.left) || 0;
        startT = parseInt(dragging.style.top) || 0;
    }
    function onMouseMove(e) {
        if (!dragging) return;
        const dx = (e.clientX - startMX) / whViewportState.zoom;
        const dy = (e.clientY - startMY) / whViewportState.zoom;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        const newL = snapGrid(Math.max(0, startL + dx));
        const newT = snapGrid(Math.max(0, startT + dy));
        dragging.style.left = newL + "px";
        dragging.style.top = newT + "px";
    }
    function onMouseUp(e) {
        if (!dragging) return;
        const id = dragging.dataset.whId;
        const type = dragging.dataset.whType;
        const x = parseInt(dragging.style.left) || 0;
        const y = parseInt(dragging.style.top) || 0;
        dragging.classList.remove("wh-dragging");
        const wasMoved = moved;
        dragging = null;
        if (wasMoved) {
            e._wasDrag = true;
            (async () => {
                try {
                    if (type === "zone") {
                        await api("/api/warehouse/zone/update", {
                            zoneId: id,
                            canvasX: x,
                            canvasY: y
                        });
                        const z = whMapState.zones.find(z => z.id === id);
                        if (z) {
                            z.canvasX = x;
                            z.canvasY = y;
                        }
                    } else {
                        await api("/api/warehouse/overlay/update", {
                            overlayId: id,
                            canvasX: x,
                            canvasY: y
                        });
                        const o = whMapState.overlays.find(o => o.id === id);
                        if (o) {
                            o.canvasX = x;
                            o.canvasY = y;
                        }
                    }
                } catch (err) {
                    toast("ย้ายไม่ได้: " + err.message, "error");
                }
            })();
        }
    }
    let resizing = null, resStartX, resStartY, resStartW, resStartH;
    let buildingDragging = null;
    function onBuildingMouseDown(e) {
        const buildingElement = e.target.closest("[data-wh-building-id]");
        if (!buildingElement || e.target.closest(".wh-canvas-item")) return;
        e.preventDefault();
        buildingDragging = {
            id: buildingElement.dataset.whBuildingId,
            element: buildingElement,
            startX: e.clientX,
            startY: e.clientY,
            left: parseInt(buildingElement.style.left) || 0,
            top: parseInt(buildingElement.style.top) || 0
        };
        buildingElement.style.cursor = "grabbing";
    }
    function onBuildingMouseMove(e) {
        if (!buildingDragging) return;
        const dx = snapGrid((e.clientX - buildingDragging.startX) / whViewportState.zoom);
        const dy = snapGrid((e.clientY - buildingDragging.startY) / whViewportState.zoom);
        buildingDragging.element.style.left = Math.max(0, buildingDragging.left + dx) + "px";
        buildingDragging.element.style.top = Math.max(0, buildingDragging.top + dy) + "px";
        for (const item of canvas.querySelectorAll("[data-wh-id]")) {
            const zone = whMapState.zones.find(entry => entry.id === item.dataset.whId);
            const overlay = whMapState.overlays.find(entry => entry.id === item.dataset.whId);
            if ((zone || overlay)?.buildingId === buildingDragging.id) item.style.transform = `translate(${dx}px, ${dy}px)`;
        }
    }
    async function onBuildingMouseUp(e) {
        if (!buildingDragging) return;
        const active = buildingDragging;
        buildingDragging = null;
        active.element.style.cursor = "grab";
        const deltaX = snapGrid((e.clientX - active.startX) / whViewportState.zoom);
        const deltaY = snapGrid((e.clientY - active.startY) / whViewportState.zoom);
        if (!deltaX && !deltaY) return renderWhZoneGrid();
        try {
            const data = await api("/api/warehouse/building/move", {
                buildingId: active.id,
                deltaX: deltaX,
                deltaY: deltaY,
                userId: currentWebUser()?.id || "admin"
            });
            whMapState.zones = data.map.zones || [];
            whMapState.locations = data.map.locations || [];
            whMapState.overlays = data.map.overlays || [];
            whMapState.buildingOutlines = data.map.buildingOutlines || [];
            renderWhZoneGrid();
        } catch (error) {
            renderWhZoneGrid();
            toast(error.message || "ย้ายอาคารไม่ได้", "error");
        }
    }
    let zoneResizing = null;
    function onZoneResizeDown(e) {
        const handle = e.target.closest("[data-zone-resize-id]");
        if (!handle) return;
        e.preventDefault();
        e.stopPropagation();
        const zone = whMapState.zones.find(item => item.id === handle.dataset.zoneResizeId);
        const item = handle.closest(".wh-zone-block");
        if (!zone || !item) return;
        zoneResizing = {
            id: zone.id,
            item: item,
            startX: e.clientX,
            startWidth: item.getBoundingClientRect().width / whViewportState.zoom,
            cols: zone.cols
        };
        item.classList.add("wh-resizing");
    }
    function onZoneResizeMove(e) {
        if (!zoneResizing) return;
        const width = Math.max(120, zoneResizing.startWidth + (e.clientX - zoneResizing.startX) / whViewportState.zoom);
        zoneResizing.item.style.width = width + "px";
    }
    async function onZoneResizeUp() {
        if (!zoneResizing) return;
        const active = zoneResizing;
        zoneResizing = null;
        active.item.classList.remove("wh-resizing");
        const width = parseInt(active.item.style.width) || active.startWidth;
        const cols = Math.max(1, Math.round((width - 12) / 56));
        if (cols === active.cols) return renderWhZoneGrid();
        try {
            const data = await api("/api/warehouse/zone/update", { zoneId: active.id, cols: cols });
            const zone = whMapState.zones.find(item => item.id === active.id);
            if (zone) zone.cols = data.zone.cols;
            renderWhZoneGrid();
            whShowSaveStatus(`ปรับความกว้างเป็น ${cols} ช่องแล้ว`);
        } catch (error) {
            renderWhZoneGrid();
            toast(error.message || "ปรับความกว้างโซนไม่ได้", "error");
        }
    }
    function onResizeDown(e) {
        const handle = e.target.closest(".wh-resize-handle");
        if (!handle) return;
        e.preventDefault();
        e.stopPropagation();
        const item = handle.closest(".wh-canvas-item");
        if (!item) return;
        resizing = {
            item: item,
            id: item.dataset.whId
        };
        resStartX = e.clientX;
        resStartY = e.clientY;
        resStartW = parseInt(item.dataset.ovW) || 100;
        resStartH = parseInt(item.dataset.ovH) || 140;
        item.classList.add("wh-resizing");
    }
    function onResizeMove(e) {
        if (!resizing) return;
        const dw = (e.clientX - resStartX) / whViewportState.zoom, dh = (e.clientY - resStartY) / whViewportState.zoom;
        const newW = Math.max(60, snapGrid(resStartW + dw));
        const newH = Math.max(40, snapGrid(resStartH + dh));
        resizing.item.style.width = newW + "px";
        resizing.item.style.height = newH + "px";
        resizing.item.dataset.ovW = newW;
        resizing.item.dataset.ovH = newH;
    }
    async function onResizeUp() {
        if (!resizing) return;
        const item = resizing.item;
        item.classList.remove("wh-resizing");
        const w = parseInt(item.dataset.ovW), h = parseInt(item.dataset.ovH);
        try {
            await api("/api/warehouse/overlay/update", {
                overlayId: resizing.id,
                ovW: w,
                ovH: h
            });
            const ov = whMapState.overlays.find(o => o.id === resizing.id);
            if (ov) {
                ov.ovW = w;
                ov.ovH = h;
            }
        } catch (e) {
            console.warn("resize save failed:", e);
        }
        resizing = null;
    }
    async function onCanvasClick(e) {
        const tool = whMapState.activeTool;
        if (tool === "select" || tool === "zone") return;
        if (e.target.closest(".wh-canvas-item") || e.target.closest("button")) return;
        const rect = canvas.getBoundingClientRect();
        const viewport = $("#whMapCanvas");
        const x = snapGrid((e.clientX - rect.left + (viewport?.scrollLeft || 0)) / whViewportState.zoom);
        const y = snapGrid((e.clientY - rect.top + (viewport?.scrollTop || 0)) / whViewportState.zoom);
        const colors = {
            aisle: "#f1f5f9",
            door: "#fef9c3",
            office: "#e0f2fe",
            pillar: "#e5e7eb",
            wall: "#e5e7eb",
            label: "#fef9c3"
        };
        const defLabels = {
            aisle: "ทางเดิน",
            door: "ประตู",
            office: "ออฟฟิศ",
            pillar: "เสา",
            wall: "กำแพง",
            label: "ป้าย"
        };
        try {
            await api("/api/warehouse/overlay/create", {
                type: tool,
                label: defLabels[tool] || tool,
                color: colors[tool] || "#f1f5f9",
                canvasX: x,
                canvasY: y,
                mapOrder: Date.now()
            });
            setWhTool("select");
            renderWarehouseMap();
        } catch (e) {
            toast(e.message || "เพิ่มไม่ได้", "error");
        }
    }
    function cancelDrag() {
        if (dragging) {
            dragging.classList.remove("wh-dragging");
            dragging = null;
        }
        if (resizing) {
            resizing.item.classList.remove("wh-resizing");
            resizing = null;
        }
        if (zoneResizing) {
            zoneResizing.item.classList.remove("wh-resizing");
            zoneResizing = null;
        }
        buildingDragging = null;
    }
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mousedown", onResizeDown);
    canvas.addEventListener("mousedown", onZoneResizeDown);
    canvas.addEventListener("mousedown", onBuildingMouseDown);
    canvas.addEventListener("click", onCanvasClick);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mousemove", onResizeMove);
    document.addEventListener("mousemove", onZoneResizeMove);
    document.addEventListener("mousemove", onBuildingMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("mouseup", onResizeUp);
    document.addEventListener("mouseup", onZoneResizeUp);
    document.addEventListener("mouseup", onBuildingMouseUp);
    window.addEventListener("blur", cancelDrag);
    document.addEventListener("visibilitychange", cancelDrag);
    _whDragCleanup = () => {
        canvas.removeEventListener("mousedown", onMouseDown);
        canvas.removeEventListener("mousedown", onResizeDown);
        canvas.removeEventListener("mousedown", onZoneResizeDown);
        canvas.removeEventListener("mousedown", onBuildingMouseDown);
        canvas.removeEventListener("click", onCanvasClick);
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mousemove", onResizeMove);
        document.removeEventListener("mousemove", onZoneResizeMove);
        document.removeEventListener("mousemove", onBuildingMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.removeEventListener("mouseup", onResizeUp);
        document.removeEventListener("mouseup", onZoneResizeUp);
        document.removeEventListener("mouseup", onBuildingMouseUp);
        window.removeEventListener("blur", cancelDrag);
        document.removeEventListener("visibilitychange", cancelDrag);
    };
}

function openWhZoneModal() {
    const m = $("#whZoneCreateModal");
    if (!m) return;
    const inp = id => {
        const el = $("#" + id);
        if (el) el.value = "";
    };
    inp("whZoneName");
    inp("whZonePrefix");
    const rows = $("#whZoneRows");
    if (rows) rows.value = "5";
    const cols = $("#whZoneCols");
    if (cols) cols.value = "10";
    const lvl = $("#whZoneLevels");
    if (lvl) lvl.value = "2";
    document.querySelectorAll(".wh-color-btn").forEach((b, i) => b.classList.toggle("active", i === 0));
    whMapState.selectedColor = "#dbeafe";
    const res = $("#whCreateResult");
    if (res) res.textContent = "";
    m.classList.add("show");
    m.setAttribute("aria-hidden", "false");
}

function closeWhZoneModal() {
    const m = $("#whZoneCreateModal");
    if (m) {
        m.classList.remove("show");
        m.setAttribute("aria-hidden", "true");
    }
}

function setWhTool(tool) {
    whMapState.activeTool = tool;
    document.querySelectorAll(".wh-tool-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.tool === tool);
    });
    const canvas = $("#whZoneGrid");
    if (canvas) {
        canvas.dataset.activeTool = tool;
        canvas.style.cursor = tool === "select" ? "default" : "crosshair";
    }
    const qp = $("#whZoneQuickCreate");
    if (qp) qp.hidden = true;
    if (tool === "zone") {
        openWhZoneModal();
        whMapState.activeTool = "select";
        document.querySelectorAll(".wh-tool-btn").forEach(b => b.classList.toggle("active", b.dataset.tool === "select"));
        if (canvas) {
            canvas.dataset.activeTool = "select";
            canvas.style.cursor = "default";
        }
    }
}

function whShowSaveStatus(msg, ok = true) {
    const el = $("#whSaveStatus");
    if (!el) return;
    el.textContent = ok ? "✓ " + msg : "⚠ " + msg;
    el.style.color = ok ? "#16a34a" : "#dc2626";
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => {
        el.style.opacity = "0";
    }, 2500);
}

function updateWhZoneListWithReorder() {
    const el = document.getElementById("whZoneList");
    if (!el) return;
    const zones = whMapState.zones || [];
    if (!zones.length) {
        el.innerHTML = '<p style="font-size:12px;color:var(--muted);padding:8px 4px">ยังไม่มีโซน — คลิก +โซน</p>';
        return;
    }
    el.innerHTML = zones.map((z, i) => {
        const locs = (whMapState.locations || []).filter(l => l.zoneId === z.id);
        const occ = locs.filter(l => l.occupiedBy?.length > 0).length;
        const pct = locs.length ? Math.round(occ / locs.length * 100) : 0;
        return `<div class="wh-zone-item" style="border-left:4px solid ${z.color};flex-direction:column;align-items:stretch;gap:8px">\n      <div style="display:flex;align-items:center;justify-content:space-between">\n        <div style="display:flex;align-items:center;gap:8px;min-width:0">\n          <span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${z.color};flex-shrink:0"></span>\n          <span style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${safeHtml(z.name)}</span>\n        </div>\n        <span style="font-size:11px;color:var(--muted);flex-shrink:0">${z.rows}×${z.cols} · ${occ}/${locs.length}</span>\n      </div>\n      <div style="display:flex;gap:6px">\n        <button onclick="openWhZoneEdit('${z.id}')"\n          style="flex:1;height:30px;border-radius:7px;border:1.5px solid #2563eb;background:#eff6ff;color:#2563eb;font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px">\n          <i data-lucide="pencil" style="width:12px;height:12px"></i> แก้ไข\n        </button>\n        <button onclick="deleteWhZone('${z.id}')"\n          style="flex:1;height:30px;border-radius:7px;border:1.5px solid #dc2626;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px">\n          <i data-lucide="trash-2" style="width:12px;height:12px"></i> ลบ\n        </button>\n      </div>\n    </div>`;
    }).join("");
    if (window.lucide?.createIcons) lucide.createIcons();
}

function renderWhOverlayList() {
    const el = document.getElementById("whOverlayList");
    if (!el) return;
    const ovs = whMapState.overlays || [];
    if (!ovs.length) {
        el.innerHTML = '<p style="font-size:12px;color:var(--muted);padding:8px 4px">ยังไม่มีองค์ประกอบ</p>';
        return;
    }
    const icons = {
        door: "log-in",
        aisle: "footprints",
        office: "building-2",
        pillar: "square",
        wall: "minus",
        label: "tag"
    };
    const labels = {
        door: "ประตู",
        aisle: "ทางเดิน",
        office: "ออฟฟิศ",
        pillar: "เสา",
        wall: "กำแพง",
        label: "ป้าย"
    };
    el.innerHTML = ovs.map(o => `\n    <div class="wh-zone-item" style="flex-direction:column;align-items:stretch;gap:8px">\n      <div style="display:flex;align-items:center;gap:8px">\n        <i data-lucide="${icons[o.type] || "layout-template"}" style="width:14px;height:14px;flex-shrink:0;color:var(--muted)"></i>\n        <span style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${safeHtml(o.label || labels[o.type] || o.type)}</span>\n        <span style="font-size:10px;color:var(--muted);flex-shrink:0">${labels[o.type] || o.type}</span>\n      </div>\n      <div style="display:flex;gap:6px">\n        <button onclick="openWhOverlayEdit('${o.id}')"\n          style="flex:1;height:28px;border-radius:7px;border:1.5px solid #2563eb;background:#eff6ff;color:#2563eb;font-size:12px;font-weight:600;cursor:pointer">\n          แก้ไข\n        </button>\n        <button onclick="deleteWhOverlay('${o.id}')"\n          style="flex:1;height:28px;border-radius:7px;border:1.5px solid #dc2626;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:600;cursor:pointer">\n          ลบ\n        </button>\n      </div>\n    </div>`).join("");
    if (window.lucide?.createIcons) lucide.createIcons();
}

function updateWhMapStats() {
    const el = document.getElementById("whMapStats");
    if (!el) return;
    const locs = whMapState.locations || [];
    const used = locs.filter(l => l.occupiedBy?.length > 0).length;
    el.textContent = `${locs.length} ช่อง · ${used} ใช้งาน`;
}

function openWhZoneEdit(zoneId) {
    const zone = (whMapState.zones || []).find(z => z.id === zoneId);
    if (!zone) return;
    const m = document.getElementById("whZoneEditModal");
    if (!m) return;
    document.getElementById("whZoneEditId").value = zone.id;
    document.getElementById("whZoneEditName").value = zone.name || "";
    const lvlEl = document.getElementById("whZoneEditLevels");
    if (lvlEl) lvlEl.value = zone.defaultLevels || 2;
    const mpEl = document.getElementById("whZoneEditMaxPallets");
    if (mpEl) mpEl.value = zone.maxPallets || 0;
    const mbEl = document.getElementById("whZoneEditMaxBoxes");
    if (mbEl) mbEl.value = zone.maxBoxes || 0;
    whMapState._editZoneColor = zone.color;
    m.querySelectorAll(".wh-color-swatch").forEach(sw => {
        sw.classList.toggle("selected", sw.dataset.color === zone.color);
    });
    m.style.display = "";
    m.setAttribute("aria-hidden", "false");
    m.classList.add("show");
}

function openWhOverlayEdit(overlayId) {
    const ov = (whMapState.overlays || []).find(o => o.id === overlayId);
    if (!ov) return;
    const m = document.getElementById("whOvEditModal");
    if (!m) return;
    document.getElementById("whOvEditId").value = ov.id;
    const lbl = document.getElementById("whOvEditLabel");
    if (lbl) lbl.value = ov.label || "";
    const sub = document.getElementById("whOvEditSublabel");
    if (sub) sub.value = ov.sublabel || "";
    m.style.display = "";
    m.classList.add("show");
}

function openWhLocationDetail(locId) {
    const loc = (whMapState.locations || []).find(l => l.id === locId);
    if (!loc) return;
    const m = document.getElementById("whLocDetailModal");
    if (!m) return;
    const title = document.getElementById("whLocDetailTitle");
    const body = document.getElementById("whLocDetailBody");
    if (title) title.textContent = loc.code || loc.id;
    if (body) {
        const occ = loc.occupiedBy || [];
        const zone = (whMapState.zones || []).find(item => item.id === loc.zoneId);
        const isFlexible = zone?.storageMode === "Flexible";
        body.innerHTML = occ.length ? occ.map(o => `<div class="wh-house-tag">${safeHtml(o.houseNumber || o)}<span style="color:var(--muted);font-size:10px">${isFlexible ? ` Lot · ${Number(o.pieces) || 0} ชิ้น` : ` ชั้น ${o.level || 1}`}</span></div>`).join("") : `<p style="color:var(--muted);font-size:13px">${isFlexible ? "พื้นที่ยืดหยุ่น — เพิ่ม Lot ได้ตามขนาดสินค้า" : "ช่องนี้ว่างอยู่"}</p>`;
    }
    m.style.display = "";
    m.classList.add("show");
}

async function reorderWhZone(zoneId, dir) {
    const zones = whMapState.zones || [];
    const idx = zones.findIndex(z => z.id === zoneId);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= zones.length) return;
    [zones[idx], zones[newIdx]] = [ zones[newIdx], zones[idx] ];
    try {
        await api("/api/warehouse/zone/reorder", {
            zoneId: zoneId,
            direction: dir
        });
        await loadWarehouseMap();
        updateWhZoneListWithReorder();
    } catch (e) {
        toast(e.message, "error");
    }
}

function whCatalogFallback(message) {
    var container = document.getElementById("whCatalogContainer");
    if (!container) return;
    container.removeAttribute("hidden");
    container.hidden = false;
    container.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px;padding:28px;align-items:start";
    container.innerHTML = '<div class="wh-catalog-card">' +
        '<div class="wh-catalog-info"><div class="wh-catalog-name">สร้างแผนที่คลังใหม่</div>' +
        '<div class="wh-catalog-meta">' + (message || "ยังไม่มีแผนที่ที่ใช้งานได้") + '</div></div>' +
        '<div class="wh-catalog-actions">' +
        '<button type="button" class="primary" onclick="startNewWarehouseMap()" style="width:100%;height:44px">สร้างแผนที่ใหม่</button>' +
        '<button type="button" onclick="showWarehouseEditor()" style="width:100%;height:38px;margin-top:8px">เปิดตัวแก้ไขแผนที่</button>' +
        '</div></div>';
}

function collapseWhEditorToCard() {
    try {
        return collapseWhEditorToCardInner();
    } catch (error) {
        console.error("collapseWhEditorToCard failed:", error);
        whCatalogFallback("โหลดรายการแผนที่ไม่สำเร็จ — ยังสร้างแผนที่ใหม่ได้");
    }
}

function collapseWhEditorToCardInner() {
    const zones = whMapState.zones || [];
    const locs = whMapState.locations || [];
    const ovs = whMapState.overlays || [];
    const total = locs.length;
    const used = locs.filter(l => l.occupiedBy?.length > 0).length;
    const pct = total ? Math.round(used / total * 100) : 0;
    const mapName = document.querySelector("#whPageTitle")?.textContent || "แผนที่คลัง WH3";
    const miniZones = zones.slice(0, 6).map(z => {
        const zlocs = locs.filter(l => l.zoneId === z.id);
        const zocc = zlocs.filter(l => l.occupiedBy?.length > 0).length;
        const zpct = zlocs.length ? Math.round(zocc / zlocs.length * 100) : 0;
        return `<div class="wh-card-zone" style="border-color:${z.color};background:${z.color}22">\n      <div style="display:flex;align-items:center;gap:5px;margin-bottom:3px">\n        <span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${z.color}"></span>\n        <span style="font-size:11px;font-weight:700;color:var(--text)">${safeHtml(z.name)}</span>\n      </div>\n      <span style="font-size:10px;color:var(--muted)">${z.rows}×${z.cols} &nbsp;·&nbsp; ${zpct}%</span>\n    </div>`;
    }).join("");
    const container = document.getElementById("whCatalogContainer");
    if (!container) return;
    const mapAreaEl = document.querySelector(".wh-map-area");
    let hdr = document.getElementById("whCatalogHeader");
    if (!hdr && mapAreaEl) {
        hdr = document.createElement("div");
        hdr.id = "whCatalogHeader";
        hdr.className = "wh-catalog-header";
        mapAreaEl.insertBefore(hdr, container);
    }
    if (hdr) hdr.innerHTML = `\n    <h2>แผนที่คลังสินค้า</h2>\n    <p>เลือกแผนที่เพื่อแก้ไข หรือสร้างแผนที่ใหม่</p>`;
    const barColor = pct > 80 ? "#ef4444" : pct > 50 ? "#f59e0b" : "#22c55e";
    const existingCard = `\n    <div class="wh-catalog-card" id="whCatalogCard">\n      <div class="wh-catalog-thumb">\n        <div class="wh-catalog-badge">${zones.length} โซน · ${ovs.length} องค์ประกอบ</div>\n        <div class="wh-catalog-zones">${miniZones}</div>\n      </div>\n      <div class="wh-catalog-info">\n        <div class="wh-catalog-name">${safeHtml(mapName)}</div>\n        <div style="display:flex;align-items:center;justify-content:space-between;margin:4px 0">\n          <span class="wh-catalog-meta">${total} ช่องจัดเก็บ</span>\n          <span style="font-size:13px;font-weight:700;color:${barColor}">${pct}% ใช้งาน</span>\n        </div>\n        <div style="height:8px;border-radius:4px;background:var(--bg);overflow:hidden;margin-bottom:8px">\n          <div style="height:100%;width:${pct}%;background:${barColor};border-radius:4px;transition:width .4s"></div>\n        </div>\n        <div class="wh-catalog-saved"><i data-lucide="check-circle-2" style="width:14px"></i> บันทึกแล้ว</div>\n      </div>\n      <div class="wh-catalog-actions">\n        <button onclick="showWarehouseEditor()"\n          style="width:100%;height:44px;border-radius:10px;border:none;background:#2563eb;color:#fff;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px">\n          <i data-lucide="pencil" style="width:16px;height:16px"></i> แก้ไขแผนที่\n        </button>\n      </div>\n    </div>\n\n    \x3c!-- New map card --\x3e\n    <div class="wh-catalog-card wh-catalog-new-card" id="whCatalogNewCard">\n      <div class="wh-catalog-thumb wh-catalog-new-thumb">\n        <i data-lucide="plus-circle" style="width:56px;height:56px;color:#94a3b8"></i>\n      </div>\n      <div class="wh-catalog-info">\n        <div class="wh-catalog-name" style="color:var(--text)">สร้างแผนที่ใหม่</div>\n        <div class="wh-catalog-meta">ออกแบบผังคลังสินค้าใหม่ทั้งหมด</div>\n        <div class="wh-catalog-meta" style="color:#ef4444;font-size:11px;margin-top:4px">⚠ จะลบแผนที่เดิมทั้งหมด</div>\n      </div>\n      <div class="wh-catalog-actions">\n        <button onclick="startNewWarehouseMap()"\n          style="width:100%;height:44px;border-radius:10px;border:2px dashed #94a3b8;background:transparent;color:#64748b;font-size:14px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px">\n          <i data-lucide="file-plus-2" style="width:16px;height:16px"></i> สร้างแผนที่ใหม่\n        </button>\n      </div>\n    </div>`;
    const newCard = `\n    <div class="wh-catalog-card wh-catalog-new-card" id="whCatalogNewCard">\n      <div class="wh-catalog-thumb wh-catalog-new-thumb">\n        <i data-lucide="plus-circle" style="width:56px;height:56px;color:#94a3b8"></i>\n      </div>\n      <div class="wh-catalog-info">\n        <div class="wh-catalog-name" style="color:var(--text)">สร้างแผนที่ใหม่</div>\n        <div class="wh-catalog-meta">ออกแบบผังคลังสินค้าใหม่</div>\n      </div>\n      <div class="wh-catalog-actions">\n        <button onclick="startNewWarehouseMap()"\n          style="width:100%;height:44px;border-radius:10px;border:2px dashed #94a3b8;background:transparent;color:#64748b;font-size:14px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px">\n          <i data-lucide="file-plus-2" style="width:16px;height:16px"></i> สร้างแผนที่ใหม่\n        </button>\n      </div>\n    </div>`;
    const saveCard = `\n    <div class="wh-catalog-card" style="border:1.5px dashed #94a3b8;background:var(--bg)">\n      <div class="wh-catalog-thumb wh-catalog-new-thumb" style="min-height:80px">\n        <i data-lucide="bookmark-plus" style="width:40px;height:40px;color:#94a3b8"></i>\n      </div>\n      <div class="wh-catalog-info">\n        <div class="wh-catalog-name" style="color:var(--text)">บันทึกแผนที่ปัจจุบัน</div>\n        <div class="wh-catalog-meta">เก็บแผนที่ไว้ใช้ในอนาคต ไม่ลบเก่า</div>\n        <input id="whSaveProfileName" type="text" placeholder="ชื่อแผนที่ เช่น WH3 ชั้น 2"\n          style="width:100%;border:1.5px solid var(--line);border-radius:8px;padding:6px 10px;font-size:12px;margin-top:6px;box-sizing:border-box">\n      </div>\n      <div class="wh-catalog-actions">\n        <button onclick="saveWhAsProfile(document.getElementById('whSaveProfileName')?.value)"\n          style="width:100%;height:36px;border-radius:8px;border:none;background:#16a34a;color:#fff;font-size:13px;font-weight:700;cursor:pointer">\n          บันทึกเป็นโปรไฟล์\n        </button>\n      </div>\n    </div>`;
    const profileCards = (Array.isArray(whProfiles) ? whProfiles : []).filter(p => p && p.id).map(p => `\n    <div class="wh-catalog-card" style="border:1.5px solid #bfdbfe;background:#f0f7ff">\n      <div class="wh-catalog-thumb" style="background:linear-gradient(135deg,#eff6ff,#dbeafe);min-height:80px;display:flex;flex-direction:column;justify-content:center;padding:12px;gap:4px">\n        <div style="font-size:11px;font-weight:700;color:#1d4ed8">${p.zoneCount} โซน · ${p.locationCount} ตำแหน่ง</div>\n        <div style="background:#bfdbfe;color:#1e40af;font-size:10px;font-weight:800;padding:3px 8px;border-radius:20px;display:inline-block">${safeHtml(p.name)}</div>\n      </div>\n      <div class="wh-catalog-info">\n        <div class="wh-catalog-name">${safeHtml(p.name || "แผนที่ไม่มีชื่อ")}</div>\n        <div class="wh-catalog-meta">${p.description ? safeHtml(p.description) : "แผนที่บันทึกไว้"}</div>\n        <div class="wh-catalog-saved" style="color:#64748b">${p.createdAt ? new Date(p.createdAt).toLocaleDateString("th-TH") : "-"}</div>\n      </div>\n      <div class="wh-catalog-actions" style="display:flex;flex-direction:column;gap:6px">\n        <button onclick="loadWhProfile('${p.id}','${String(p.name || "").replace(/'/g, "\\'")}')"\n          style="width:100%;height:36px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-size:13px;font-weight:700;cursor:pointer">\n          ▶ โหลดแผนที่นี้\n        </button>\n        <button onclick="deleteWhProfile('${p.id}','${String(p.name || "").replace(/'/g, "\\'")}')"\n          style="width:100%;height:28px;border-radius:8px;border:1.5px solid #fca5a5;background:#fff;color:#dc2626;font-size:12px;cursor:pointer">\n          ลบ\n        </button>\n      </div>\n    </div>`).join("");
    container.removeAttribute("hidden");
    container.hidden = false;
    container.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px;padding:28px;align-items:start";
    container.innerHTML = existingCard + saveCard + profileCards + newCard;
    const hdrEl2 = document.getElementById("whCatalogHeader");
    if (hdrEl2) hdrEl2.style.display = "block";
    const toolbar = document.getElementById("whToolbar");
    const canvas = document.getElementById("whMapCanvas");
    const aside = document.querySelector("#view-warehouse aside");
    if (toolbar) toolbar.style.display = "none";
    if (canvas) canvas.style.display = "none";
    if (aside) aside.classList.add("wh-aside-hidden");
    const mapArea = document.querySelector(".wh-map-area");
    if (mapArea) mapArea.style.gridColumn = "1 / -1";
    try { if (window.lucide) lucide.createIcons(); } catch (e) {}
}

function showWarehouseEditor() {
    const container = document.getElementById("whCatalogContainer");
    const toolbar = document.getElementById("whToolbar");
    const canvas = document.getElementById("whMapCanvas");
    const aside = document.querySelector("#view-warehouse aside");
    if (container) { container.style.display = "none"; container.hidden = true; }
    const hdrEl = document.getElementById("whCatalogHeader");
    if (hdrEl) hdrEl.style.display = "none";
    if (toolbar) toolbar.style.display = "flex";
    if (canvas) canvas.style.display = "block";
    if (aside) aside.classList.remove("wh-aside-hidden");
    const mapArea = document.querySelector(".wh-map-area");
    if (mapArea) mapArea.style.gridColumn = "";
    renderWarehouseEditor();
}

async function startNewWarehouseMap() {
    const saveFirst = whMapState.zones?.length > 0;
    if (saveFirst) {
        const name = await scdPrompt({ title: "บันทึกแผนที่ปัจจุบัน", note: "เว้นว่างหรือกดยกเลิกเพื่อข้าม", label: "ชื่อแผนที่", placeholder: "เช่น WH3 ชั้น 2" });
        if (name) await saveWhAsProfile(name);
    }
    if (!await showWhConfirm("สร้างแผนที่ใหม่? โซนปัจจุบันจะถูกล้าง")) return;
    try {
        for (const z of [ ...whMapState.zones || [] ]) {
            await api("/api/warehouse/zone/delete", {
                zoneId: z.id
            });
        }
        for (const o of [ ...whMapState.overlays || [] ]) {
            await api("/api/warehouse/overlay/delete", {
                overlayId: o.id
            });
        }
        await loadWarehouseMap();
        showWarehouseEditor();
        setTimeout(() => openWhZoneModal(), 300);
    } catch (e) {
        toast(e.message, "error");
    }
}

async function loadWhLog() {
    try {
        const data = await api("/api/warehouse/map", {});
        const log = data?.map?.log || [];
        renderWhLog(log);
    } catch (e) {}
}

function renderWhLog(log) {
    const el = $("#whLogList");
    if (!el) return;
    if (!log.length) {
        el.innerHTML = '<p class="wh-log-empty">ยังไม่มีประวัติ</p>';
        return;
    }
    const actionLabel = {
        assign: "จัดเก็บ",
        move: "ย้าย",
        release: "ปล่อย",
        zone_create: "สร้างโซน",
        zone_update: "แก้ไขโซน"
    };
    el.innerHTML = log.map(entry => {
        const label = actionLabel[entry.action] || entry.action;
        const detail = entry.houseNumber ? `${entry.houseNumber} → ${entry.locationCode || ""}${entry.level ? `-L${entry.level}` : ""}` : entry.zoneName || JSON.stringify(entry.changes || {});
        const ts = entry.ts ? formatBangkok(entry.ts) : "";
        const who = entry.userId || "system";
        return `<div class="wh-log-row">\n      <span class="wh-log-action ${entry.action}">${label}</span>\n      <span class="wh-log-detail">${safeHtml(detail)}</span>\n      <span class="wh-log-meta">${safeHtml(who)} · ${ts}</span>\n    </div>`;
    }).join("");
}

function openLocationPicker(houseNumber) {
    const modal = $("#whPickerModal");
    if (!modal) return;
    $("#whPickerHouseLabel").textContent = `House: ${houseNumber}`;
    modal._houseNumber = houseNumber;
    modal._selectedLoc = null;
    $("#whPickerLevelRow").hidden = true;
    renderPickerCanvas();
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
}

function renderPickerCanvas() {
    const canvas = $("#whPickerCanvas");
    if (!canvas) return;
    if (whMapState.zones.length === 0) {
        canvas.innerHTML = '<div class="wh-empty-map">ยังไม่มีโซน — ให้ Admin สร้างแผนที่ก่อน</div>';
        return;
    }
    canvas.innerHTML = whMapState.zones.map(zone => {
        const locs = whMapState.locations.filter(l => l.zoneId === zone.id);
        const rows = zone.rows, cols = zone.cols;
        const isFlexible = zone.storageMode === "Flexible";
        const cells = Array.from({
            length: rows
        }, (_, r) => Array.from({
            length: cols
        }, (_, c) => {
            const loc = locs.find(l => l.row === r && l.col === c);
            if (!loc) return `<div class="wh-cell empty"></div>`;
            const occ = loc.occupiedBy.length;
            const max = loc.maxLevels;
            const full = !isFlexible && occ >= max;
            const cls = occ === 0 ? "free" : full ? "full" : "partial";
            const title = isFlexible ? "กดเพื่อเพิ่ม Lot" : full ? "เต็ม" : "กดเพื่อเลือก";
            return `<div class="wh-cell ${cls}${full ? "" : " pickable"}" data-pick-loc="${loc.id}" title="${loc.code} — ${title}">\n          <span class="wh-cell-code">${loc.code}</span>\n          ${max > 1 ? `<span class="wh-levels">${occ}/${max}</span>` : ""}\n        </div>`;
        }).join("")).map(row => `<div class="wh-row">${row}</div>`).join("");
        return `<div class="wh-zone-block" style="--zone-cols:${cols};border-color:${zone.color};background:${zone.color}22">\n      <div class="wh-zone-label">${safeHtml(zone.name)}</div>\n      <div class="wh-zone-cells">${cells}</div>\n    </div>`;
    }).join("");
    canvas.querySelectorAll(".wh-cell.pickable").forEach(cell => {
        cell.addEventListener("click", () => selectPickerLocation(cell.dataset.pickLoc));
    });
}

function selectPickerLocation(locId) {
    const loc = whMapState.locations.find(l => l.id === locId);
    if (!loc) return;
    const modal = $("#whPickerModal");
    modal._selectedLoc = locId;
    $("#whPickerCanvas").querySelectorAll(".wh-cell").forEach(c => c.classList.remove("selected"));
    $("#whPickerCanvas").querySelector(`[data-pick-loc="${locId}"]`)?.classList.add("selected");
    const levelRow = $("#whPickerLevelRow");
    const levelBtns = $("#whPickerLevelBtns");
    if (!levelRow || !levelBtns) return;
    $("#whPickerLocLabel").textContent = loc.code;
    const zone = (whMapState.zones || []).find(item => item.id === loc.zoneId);
    if (zone?.storageMode === "Flexible") {
        levelBtns.innerHTML = '<button class="wh-level-btn" type="button" data-level="1">+ เพิ่ม Lot ในพื้นที่นี้</button>';
        levelBtns.querySelector("button")?.addEventListener("click", () => confirmPickerAssign(locId, 1, true));
        levelRow.hidden = false;
        return;
    }
    const takenLevels = new Set(loc.occupiedBy.map(o => o.level));
    levelBtns.innerHTML = Array.from({
        length: loc.maxLevels
    }, (_, i) => {
        const lvl = i + 1;
        const taken = takenLevels.has(lvl);
        return `<button class="wh-level-btn${taken ? " taken" : ""}" type="button"\n      ${taken ? "disabled" : ""} data-level="${lvl}">\n      L${lvl}${taken ? " (ไม่ว่าง)" : ""}\n    </button>`;
    }).join("");
    levelBtns.querySelectorAll(".wh-level-btn:not(.taken)").forEach(btn => {
        btn.addEventListener("click", () => confirmPickerAssign(locId, Number(btn.dataset.level)));
    });
    levelRow.hidden = false;
}

async function confirmPickerAssign(locId, level, isFlexible = false) {
    const modal = $("#whPickerModal");
    const houseNumber = modal._houseNumber;
    const loc = whMapState.locations.find(l => l.id === locId);
    if (!houseNumber || !loc) return;
    // A House already stored elsewhere is a move: scan one of its cartons, then confirm.
    let moveFields = {};
    const heldLoc = whMapState.locations.find(l => l.id !== locId && (l.occupiedBy || []).some(o => o.houseNumber === houseNumber));
    if (heldLoc) {
        const job = findExactJob(houseNumber) || { houseNumber };
        const code = String(await scdPrompt({ required: true, title: `ย้าย ${houseNumber} จาก ${heldLoc.code} ไป ${loc.code}`, note: "House นี้มีที่เก็บแล้ว การย้ายต้องยิงกล่องและยืนยัน", label: "ยิงบาร์โค้ดกล่องของ House นี้ (อย่างน้อย 1 กล่อง)", placeholder: "เช่น " + houseNumber + "+0001" }) ?? "").trim();
        if (!code) return toast("ยังไม่ย้าย: ต้องยิงบาร์โค้ดกล่องอย่างน้อย 1 กล่อง", "error");
        if (window.MoveCartons.cartonOf(code, job) === null) return toast(`บาร์โค้ด ${code} ไม่ใช่กล่องของ House ${houseNumber}`, "error");
        const total = Number(job.pieceCount) || 0;
        const msg = $("#whConfirmMsg");
        if (msg) msg.style.whiteSpace = "pre-line";
        if (!await showWhConfirm(`ย้าย House ${houseNumber} จาก ${heldLoc.code} ไป ${loc.code}\nยิงแล้ว 1${total ? "/" + total : ""} กล่อง\nกด ยืนยัน = ยืนยันว่าย้ายของ House นี้ไปครบทุกกล่องแล้ว`)) return;
        moveFields = { cartonScans: [code], confirmMoved: true };
    }
    const pieces = isFlexible ? Number(await scdPrompt({ required: true, title: "จองพื้นที่แบบยืดหยุ่น", label: "จำนวนชิ้นของ Lot นี้", type: "number", value: "1" })) || 0 : 0;
    if (isFlexible && pieces < 1) return toast("กรุณาระบุจำนวนชิ้นมากกว่า 0", "error");
    const areaSqm = isFlexible ? Number(await scdPrompt({ title: "จองพื้นที่แบบยืดหยุ่น", label: "พื้นที่ใช้โดยประมาณ (ตร.ม.)", note: "เว้นว่างได้", type: "number" })) || 0 : 0;
    const volumeCbm = isFlexible ? Number(await scdPrompt({ title: "จองพื้นที่แบบยืดหยุ่น", label: "ปริมาตรโดยประมาณ (ลบ.ม.)", note: "เว้นว่างได้", type: "number" })) || 0 : 0;
    try {
        await api("/api/warehouse/location/assign", {
            locationId: locId,
            level: level,
            houseNumber: houseNumber,
            pieces: pieces,
            areaSqm: areaSqm,
            volumeCbm: volumeCbm,
            ...moveFields
        });
        toast(`จัดเก็บ ${houseNumber} ที่ ${loc.code}${isFlexible ? ` · ${pieces} ชิ้น` : `-L${level}`} แล้ว`);
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
        await loadWarehouseMap();
    } catch (e) {
        toast(e.message || "เกิดข้อผิดพลาด", "error");
    }
}

function renderAdminIssuedHistory() {
    const list = $("#adminIssuedQueue");
    const count = $("#adminIssuedCount");
    if (!list) return;
    const jobs = adminIssuedCargoJobs();
    if (count) count.textContent = jobs.length;
    list.innerHTML = jobs.length ? jobs.slice(0, 10).map(job => `\n    <button class="queue-job history-job" type="button" data-admin-issued-house="${job.houseNumber}">\n      <span class="queue-main">\n        <strong>${safeHtml(jobReferenceLabel(job))}</strong>\n        <small>${job.customerName || "-"} / ${job.driverName || "-"} / ${job.vehiclePlate || "-"}</small>\n      </span>\n      <span class="queue-tags">\n        <b class="ok">${localizeText("ออกใบแล้ว / Issued")}</b>\n        <b>${new Date(job.cargoIssuedAt).toLocaleDateString(state.lang === "en" ? "en-GB" : "th-TH")}</b>\n      </span>\n    </button>\n  `).join("") : `<div class="empty-state compact">${localizeText("ยังไม่มีประวัติออกใบ Cargo / No cargo history")}</div>`;
}

function assignableUsers() {
    return (state.users || []).filter(user => [ "Driver", "WH_Staff", "Admin" ].includes(user.role));
}

function selectedManualJobs() {
    return state.selectedManualHouses.map(findExactJob).filter(Boolean);
}

function manualGroupVisibleJobs() {
    const search = ($("#manualGroupSearch")?.value || "").trim().toLowerCase();
    return adminUnopenedJobs().filter(job => {
        if (!search) return true;
        return [ jobReferenceLabel(job), job.customerName, job.flightNo, job.pickupLocation, job.driverName ].filter(Boolean).join(" ").toLowerCase().includes(search);
    });
}

function chunkArray(arr, n) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += n) chunks.push(arr.slice(i, i + n));
    return chunks;
}

// Houses can join a truck round that is still on the road (nothing at WH3 yet) instead of opening a new round.
function loadWizardOpenRounds(driverId) {
    const cache = state.groupWizard.openRounds ||= {};
    if (!driverId || cache[driverId]) return;
    cache[driverId] = "loading";
    api(`/api/admin/open-rounds?driverId=${encodeURIComponent(driverId)}`, null, "GET")
        .then(data => { cache[driverId] = Array.isArray(data.rounds) ? data.rounds : []; })
        .catch(() => { cache[driverId] = []; })
        .finally(() => { if (state.groupWizard.open && state.groupWizard.step === 3) renderGroupWizard(); });
}

// The round choice for a driver is stored as "join:<batchId>" (add to the running round) or
// "after:<batchId>" (next trip once that round reaches WH3); empty means a new round now.
function wizardRoundChoice(driverId) {
    const value = String(state.groupWizard.joinRounds?.[driverId] || "");
    const match = value.match(/^(join|after):(.+)$/);
    return match ? { kind: match[1], batchId: match[2] } : null;
}

// Houses on a next trip whose WH3 due time is near: the first round may not finish in time.
function wizardNextTripRisk(pageJobs, now = Date.now()) {
    return pageJobs.filter(job => {
        const due = Date.parse(job.wh3DueAt || job.effectiveAirportDueAt || "");
        return Number.isFinite(due) && due - now < 4 * 3600000;
    });
}

function wizardJoinRoundHtml(driver, pageJobs) {
    if (!driver?.id || state.groupWizard.mode === "outbound") return "";
    const noteBox = wizardDriverNoteHtml(driver);
    loadWizardOpenRounds(driver.id);
    const rounds = state.groupWizard.openRounds?.[driver.id];
    if (!Array.isArray(rounds) || !rounds.length) return noteBox;
    const plate = driver.vehiclePlate || "";
    const usable = rounds.filter(round => round.vehiclePlate === plate);
    const joins = state.groupWizard.joinRounds ||= {};
    const current = wizardRoundChoice(driver.id);
    // A truck already at WH3 (onRoad false) can only take a next trip, not a joining House.
    if (joins[driver.id] && (!current || !usable.some(round => round.batchId === current.batchId && (current.kind === "after" || round.onRoad !== false)))) delete joins[driver.id];
    const split = pageJobs.some(job => job.splitPieces);
    const choice = split ? null : wizardRoundChoice(driver.id);
    const chosen = choice ? `${choice.kind}:${choice.batchId}` : "";
    const roundText = round => `${round.houses.length} House: ${round.houses.slice(0, 4).join(", ")}${round.houses.length > 4 ? " …" : ""}${round.vehiclePlate ? ` · ${round.vehiclePlate}` : ""}`;
    // Joining a next trip that has not started yet delays these Houses just like a next trip.
    const joinWaiting = choice?.kind === "join" && usable.some(round => round.batchId === choice.batchId && round.waitingAfter);
    const late = choice?.kind === "after" || joinWaiting ? wizardNextTripRisk(pageJobs) : [];
    const note = split ? "ใบนี้มี House ที่แบ่งหลายคัน จึงเพิ่มเข้ารอบเดิมหรือตั้งเป็นเที่ยวถัดไปไม่ได้"
        : !usable.length ? `คนขับคนนี้มีรอบรถที่ยังวิ่งอยู่ แต่ใช้ทะเบียน ${safeHtml(rounds[0].vehiclePlate || "-")} ถ้าจะเพิ่มเข้ารอบเดิมหรือต่อเที่ยว ให้เลือกทะเบียนเดียวกัน`
        : joinWaiting ? "House ในใบนี้จะรวมกับเที่ยวถัดไปที่รออยู่ คนขับเริ่มได้หลังรอบก่อนหน้าขนลงที่ WH3 เสร็จ"
        : choice?.kind === "join" ? "House ในใบนี้จะขึ้นในรอบรถเดิมของคนขับ คนขับไปรับต่อได้เลย ไม่ต้องจบรอบก่อน"
        : choice?.kind === "after" ? "เที่ยวถัดไป: คนขับเห็นงานนี้แต่ยังเริ่มไม่ได้ จนกว่ารอบแรกขนลงที่ WH3 เสร็จ คิวเข้าท่าจะดันรถคันนี้ขึ้นให้ทันเที่ยวต่อ"
        : "รอบใหม่: คนขับเริ่มงานนี้ได้ทันที แยกจากรอบที่วิ่งอยู่";
    const warn = late.length ? `<small class="wizard-next-trip-warn" role="alert">เที่ยวถัดไปอาจไม่ทันไฟลท์: ${late.map(job => safeHtml(job.houseNumber)).join(", ")} ต้องถึง WH3 ภายใน 4 ชั่วโมง ควรใช้รถคันอื่น</small>` : "";
    return `<div class="wizard-join-round${chosen ? " on" : ""}${late.length ? " warn" : ""}">
        <label for="wizardJoinRound">รอบรถ</label>
        <select id="wizardJoinRound" class="wizard-join-round-select" data-driver-id="${safeHtml(driver.id)}" ${split || !usable.length ? "disabled" : ""}>
          <option value="">รอบใหม่ เริ่มได้ทันที</option>
          ${usable.map(round => `${round.onRoad === false ? "" : `<option value="join:${safeHtml(round.batchId)}" ${`join:${round.batchId}` === chosen ? "selected" : ""}>${round.waitingAfter ? "เพิ่มเข้าเที่ยวถัดไปที่รออยู่ ยังไม่เริ่ม" : "เพิ่มเข้ารอบที่กำลังวิ่ง"} (${safeHtml(roundText(round))})</option>`}
          <option value="after:${safeHtml(round.batchId)}" ${`after:${round.batchId}` === chosen ? "selected" : ""}>เที่ยวถัดไป หลังรอบนี้ขนลง WH3 เสร็จ (${safeHtml(roundText(round))})</option>`).join("")}
        </select>
        <small>${note}</small>${warn}
      </div>${noteBox}`;
}

function wizardDriverNoteHtml(driver) {
    const value = state.groupWizard.driverNotes?.[driver.id] || "";
    return `<div class="wizard-driver-note">
        <label for="wizardDriverNote">หมายเหตุถึงคนขับ <span>(ไม่บังคับ)</span></label>
        <textarea id="wizardDriverNote" class="wizard-driver-note-input" data-driver-id="${safeHtml(driver.id)}" maxlength="300" rows="2" placeholder="เช่น ส่ง WH3 แล้วไปรับต่อที่ลาดกระบัง">${safeHtml(value)}</textarea>
      </div>`;
}

function getPageDriver(pageIndex) {
    const users = assignableUsers();
    const computed = state.groupWizard?._computedPages;
    if (computed && computed[pageIndex]) {
        const did = computed[pageIndex].driverId;
        return laneDriverWithPlate(users.find(u => u.id === did) || users[0] || null, computed[pageIndex].vehiclePlate);
    }
    const pageDriverId = state.groupWizard?.pageDrivers?.[pageIndex];
    const driverId = pageDriverId ?? state.groupWizard?.driverId;
    return users.find(u => u.id === driverId) || users[0] || null;
}

function cargoDataFromJobs(jobs, driver = null) {
    const first = jobs[0] || {};
    return {
        houseNumber: first.houseNumber || "",
        customer: [ ...new Set(jobs.map(job => String(job.customerName || "").trim()).filter(Boolean)) ].join(" / ") || first.customerName || "",
        rows: jobs.map(job => ({
            houseNumber: job.houseNumber,
            dest: job.destAirport || job.destinationCity || job.flightNo || "",
            destAirport: job.destAirport || job.flightNo || "",
            destinationCity: job.destinationCity || "",
            destination: job.destAirport || job.destinationCity || job.flightNo || "",
            route: job.routeType || job.destination || "WH3",
            routeType: job.routeType || job.destination || "WH3",
            flightNo: job.flightNo || "",
            flightTime: job.flightTime || "",
            // A pallet House reads "1 PLT / 70 CTN", not a bare "1".
            carton: Object.entries(job.packageCounts || {}).filter(([, qty]) => Number(qty) > 0).map(([unit, qty]) => `${qty} ${unit}`).join(" / ") || job.pieceCount || "",
            pickupDate: job.pickupDate || toDateInput(job.flightTime),
            booking: job.booking || job.bookingNo || "",
            invoiceNo: job.invoiceNo || "",
            contact: job.contactPerson || "",
            tel: job.pickupPhone || ""
        })),
        pickupDate: first.pickupDate || toDateInput(first.flightTime) || dateInputValue(new Date),
        pickupTime: first.pickupTime || "",
        pickupLocation: first.pickupLocation || "",
        contact: first.contactPerson || "",
        tel: first.pickupPhone || "",
        booking: first.booking || first.bookingNo || "",
        invoiceNo: first.invoiceNo || "",
        driverName: driver?.name || first.driverName || $("#adminDriverName")?.value || "",
        vehiclePlate: driver ? driver.vehiclePlate || "" : first.vehiclePlate || $("#adminVehiclePlate")?.value || "",
        vehicleType: driver ? vehicleTypeForPlate(driver.vehiclePlate, driver) : first.vehicleType || vehicleTypeForPlate(first.vehiclePlate),
        pieceCount: jobs.reduce((sum, job) => sum + Number(job.pieceCount || 0), 0) || "",
        packageType: first.packageType || "Carton",
        dest: first.destAirport || first.destinationCity || first.flightNo || "",
        destAirport: first.destAirport || first.flightNo || "",
        route: first.routeType || first.destination || "WH3",
        destination: first.routeType || first.destination || "WH3",
    };
}

function manualGroupDriver() {
    const select = $("#manualGroupDriver");
    const users = assignableUsers();
    return users.find(user => user.id === select?.value) || users[0] || null;
}

function renderManualGroupDriverOptions() {
    const select = $("#manualGroupDriver");
    if (!select) return;
    const current = select.value;
    const users = assignableUsers();
    select.innerHTML = users.map(user => `\n    <option value="${user.id}">${user.name}${user.vehiclePlate ? ` / ${user.vehiclePlate}` : ""} - ${staffRoleLabel(user.role)}</option>\n  `).join("");
    select.value = users.some(user => user.id === current) ? current : users[0]?.id || "";
}

function renderObDriverOptions() {
    const sel = document.getElementById("obDriver");
    if (!sel) return;
    const users = assignableUsers();
    const cur = sel.value || state.outboundDriverId;
    sel.innerHTML = '<option value="">— เลือกคนขับ —</option>' + users.map(u => `<option value="${u.id}">${u.name}${u.vehiclePlate ? " / " + u.vehiclePlate : ""}</option>`).join("");
    if (cur && users.some(u => u.id === cur)) sel.value = cur;
}

function onObDriverChange() {
    const sel = document.getElementById("obDriver");
    if (!sel) return;
    state.outboundDriverId = sel.value;
    if (state._groupCtfJobs?.length) refreshGroupCtfPreview();
}

function openObMoveModal(houseNumber, fromKey) {
    const groups = outboundGroupsByFlight();
    const modal = document.getElementById("obMoveModal");
    const lbl = document.getElementById("obMoveJobLabel");
    const opts = document.getElementById("obMoveOptions");
    if (!modal || !opts) return;
    if (lbl) lbl.textContent = `House: ${houseNumber}  (จากกลุ่ม ${fromKey.split("|")[0]})`;
    opts.innerHTML = groups.filter(g => g.key !== fromKey).map(g => `\n      <button type="button" onclick="doMoveObJob('${houseNumber}','${fromKey}','${g.key}')"\n        style="width:100%;text-align:left;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:9px;background:#fff;cursor:pointer;font-size:13px;transition:background .12s"\n        onmouseover="this.style.background='#f0fdf4'" onmouseout="this.style.background='#fff'">\n        <b style="color:#0f766e">${g.flight}</b>\n        <span style="color:#64748b;font-size:11px;margin-left:6px">${g.dest || ""} · ${g.rows.length} งาน</span>\n      </button>`).join("") + `<button type="button" onclick="doMoveObJob('${houseNumber}','${fromKey}','__new__')"\n        style="width:100%;text-align:left;padding:10px 12px;border:1.5px dashed #94a3b8;border-radius:9px;background:#f8fafc;cursor:pointer;font-size:13px"\n        onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='#f8fafc'">\n        + กลุ่มใหม่ (ไม่มีเที่ยวบิน)\n    </button>`;
    modal.style.display = "flex";
}

function doMoveObJob(houseNumber, fromKey, toKey) {
    const job = (state.dashboard?.jobs || []).find(j => j.houseNumber === houseNumber);
    const currentFlight = String(job?.flightNo || job?.flightNumber || "").trim();
    if (currentFlight && toKey !== "__new__" && toKey.split("|")[0] !== currentFlight) {
        toast(`House ${houseNumber} ใช้ Flight ล่าสุด ${currentFlight} กรุณาเลือกกลุ่ม Flight เดียวกัน`, "error");
        return;
    }
    state.outboundGroupOverrides[houseNumber] = toKey;
    document.getElementById("obMoveModal").style.display = "none";
    renderOutboundGroups();
    if (state.outboundExpandedIdx !== null) {
        const groups = outboundGroupsByFlight();
        if (groups[state.outboundExpandedIdx]) selectOutboundGroup(state.outboundExpandedIdx);
    }
}

function getGroupPreviewFitZoom() {
    const container = $("#groupCargoPreview");
    if (!container) return .55;
    const w = (container.clientWidth || 500) - 24;
    return Math.min(1, Math.max(.25, w / CARGO_FORM_W));
}

function applyGroupZoom(zoom) {
    state.groupPreviewZoom = zoom;
    const container = $("#groupCargoPreview");
    if (!container || !state._lastGroupHtml) return;
    const scaledW = Math.ceil(CARGO_FORM_W * zoom);
    const scaledH = Math.ceil(CARGO_FORM_H * zoom);
    container.innerHTML = `<div style="width:${scaledW}px;height:${scaledH}px;overflow:hidden;border-radius:4px;box-shadow:0 4px 16px rgba(0,0,0,.15);">\n    <div style="transform:scale(${zoom});transform-origin:top left;width:${CARGO_FORM_W}px;height:${CARGO_FORM_H}px;">${state._lastGroupHtml}</div>\n  </div>`;
    const label = $("#groupZoomLabel");
    if (label) label.textContent = Math.round(zoom * 100) + "%";
    const bar = $("#groupZoomBar");
    if (bar) bar.style.display = "flex";
}

function setGroupPreview(jobs, driver = null) {
    const target = $("#groupCargoPreview");
    if (!target) return;
    state._groupCtfJobs = jobs;
    if (!jobs.length) {
        target.innerHTML = `<div class="empty-state">เลือกกลุ่มงานหรือเลือก House เพื่อดู Preview</div>`;
        return;
    }
    if (state.groupingTab === "outbound") {
        if (driver) {
            const dEl = $("#groupCtfDriver");
            if (dEl && !dEl.value) dEl.value = driver.name || "";
            const pEl = $("#groupCtfPlate");
            if (pEl && !pEl.value) pEl.value = driver.vehiclePlate || "";
        }
        refreshGroupCtfPreview();
    } else {
        state._lastGroupHtml = cargoSheetHtml(cargoDataFromJobs(jobs, driver));
        applyGroupZoom(state.groupPreviewZoom ?? getGroupPreviewFitZoom());
    }
}

function refreshGroupCtfPreview() {
    const target = $("#groupCargoPreview");
    if (!target) return;
    const jobs = state._groupCtfJobs || [];
    if (!jobs.length) return;
    const allJobs = state.dashboard?.jobs || [];
    const users = assignableUsers();
    const obSel = document.getElementById("obDriver");
    const driver = users.find(u => u.id === obSel?.value) || null;
    const velType = document.getElementById("obVelType")?.value || "6 ล้อ";
    const tmo = document.getElementById("obTmo")?.value || "INTER";
    target.innerHTML = buildCtfPreviewHtml({
        driver: driver?.name || "",
        plate: driver?.vehiclePlate || "",
        velType: velType,
        tmo: tmo,
        relBy: "",
        unloadBy: "",
        rows: jobs.map(j => ({
            houseNumber: j.houseNumber,
            flightNumber: j.flightNo || j.flightNumber || "",
            customerName: j.customerName || "",
            destination: j.destAirport || j.destination || "",
            pieces: j.pieceCount || "",
            awbNumber: j.awbNumber || ""
        })),
        jobs: allJobs
    });
}

function toggleObGroup(idx) {
    selectOutboundGroup(idx);
}

function updateCtfWizardPreview() {
    if (!state.groupWizard.open || state.groupWizard.mode !== "outbound") return;
    state.groupWizard.ctfMeta = state.groupWizard.ctfMeta || {};
    document.querySelectorAll("[data-ctf-meta]").forEach(el => {
        state.groupWizard.ctfMeta[el.dataset.ctfMeta] = el.value;
    });
    const canvas = document.querySelector(".wizard-paper-canvas");
    if (!canvas) return;
    const selJobs = groupWizardSelectedJobs();
    if (!selJobs.length) return;
    const _pages = computeWizardPagesAndDrivers(selJobs);
    state.groupWizard._computedPages = _pages;
    const cur = Math.min(state.groupWizard.currentPage || 0, _pages.length - 1);
    const pageJobs = _pages[cur]?.jobs || selJobs;
    const pd = getPageDriver(cur);
    const m = state.groupWizard.ctfMeta;
    canvas.innerHTML = buildCtfPreviewHtml({
        driver: m.driver || pd?.name || "",
        plate: m.plate || pd?.vehiclePlate || "",
        velType: m.velType || "6 ล้อ",
        tmo: m.tmo || "INTER",
        relBy: m.relBy || "",
        unloadBy: m.unloadBy || "",
        rows: pageJobs.map(j => ({
            houseNumber: j.houseNumber,
            flightNumber: j.flightNo || j.flightNumber || "",
            customerName: j.customerName || "",
            destination: j.destination || j.destAirport || "",
            pieces: j.pieceCount || j.pieces || "",
            awbNumber: j.awbNumber || ""
        })),
        jobs: state.dashboard?.jobs || []
    });
}

function renderGroupPreview() {
    if (state.groupWizard.open) {
        updateGroupWizardPreview();
        return;
    }
    setGroupingContext([]);
    setGroupPreview([], null);
}

function renderManualGroupList() {
    const list = $("#manualGroupList");
    const count = $("#manualGroupCount");
    if (count) count.textContent = `${adminUnopenedJobs().length} งาน`;
    if (!list || list.classList.contains("hidden-legacy")) return;
    renderManualGroupDriverOptions();
    const availableJobs = adminUnopenedJobs();
    const jobs = manualGroupVisibleJobs();
    state.selectedManualHouses = state.selectedManualHouses.filter(house => availableJobs.some(job => job.houseNumber === house));
    $("#manualGroupCount").textContent = state.selectedManualHouses.length ? `${state.selectedManualHouses.length} ${localizeText("เลือก / selected")}` : `${jobs.length} ${localizeText("งาน / jobs")}`;
    list.innerHTML = jobs.length ? jobs.slice(0, 120).map(job => `\n    <label class="manual-group-item ${state.selectedManualHouses.includes(job.houseNumber) ? "selected" : ""}">\n      <input type="checkbox" value="${job.houseNumber}" ${state.selectedManualHouses.includes(job.houseNumber) ? "checked" : ""}>\n      <span>\n        <strong>${safeHtml(jobReferenceLabel(job))}</strong>\n        <small>${job.customerName || "-"} / ${job.pickupDate || toDateInput(job.flightTime) || "-"} / ${job.flightNo || "-"}</small>\n      </span>\n      <b>${job.destination || job.routeType || "WH3"}</b>\n    </label>\n  `).join("") : `<div class="empty-state compact">${localizeText("ไม่มี House ที่ยังไม่ได้ออกใบ Cargo / No unissued houses")}</div>`;
}

function prepareAdminFormForJobs(jobs, driver = null) {
    if (!jobs.length) return;
    fillAdminFormFromJobs(jobs);
    if (driver) {
        $("#adminDriverSelect").value = driver.id;
        $("#adminDriverName").value = driver.name || "";
        $("#adminVehiclePlate").value = driver.vehiclePlate || "";
        fillAdminVehicleType(driver);
    } else if (!$("#adminDriverName").value.trim()) {
        applyAdminDriver();
    }
    renderCargoPreview();
    updateAdminBatchSummary();
}

function adminPayloadFromCurrentForm() {
    const rows = adminPickupRows();
    return {
        rows: rows,
        payload: {
            houseNumber: $("#adminHouse").value.trim(),
            customerId: $("#adminCustomer").value,
            pickupCase: $("#adminPickupCase").value,
            cargoFormMode: $("#adminPickupCase").value === "SpecialMD" ? "AdminPrepared" : "DriverWrites",
            adminPrepared: $("#adminPickupCase").value === "SpecialMD",
            pickupDate: rows[0]?.pickupDate || $("#adminPickupDate").value,
            pickupLocation: $("#adminPickupLocation").value.trim(),
            driverId: $("#adminDriverSelect").value,
            driverName: $("#adminDriverName").value.trim(),
            vehiclePlate: $("#adminVehiclePlate").value.trim(),
            vehicleType: $("#adminVehicleType")?.value.trim() || "",
            pieceCount: $("#adminPieceCount").value,
            pickupItems: rows,
            invoiceNo: rows[0]?.invoiceNo || "",
            contact: rows[0]?.contact || "",
            contactPerson: rows[0]?.contact || "",
            tel: rows[0]?.tel || "",
            pickupPhone: rows[0]?.tel || "",
            packageType: $("#adminPackageType").value,
            destination: $("#adminDestination").value,
            flightNo: $("#adminFlightNo").value.trim(),
            mawbNumber: $("#adminMawb")?.value.trim() || "",
            flightTime: datetimeLocalToIso($("#adminFlightTime").value),
            productType: $("#adminProductType").value,
            routeType: $("#adminRouteType").value,
            amount: $("#adminAmount").value,
            ...(rows.length === 1 && rows[0].driverId && rows[0].driverId !== $("#adminDriverSelect").value ? adminSingleRowDriver(rows[0].driverId) : {})
        }
    };
}

function adminSingleRowDriver(driverId) {
    const user = driverUsers().find(item => item.id === driverId);
    return user ? { driverId: user.id, driverName: user.name || "", vehiclePlate: user.vehiclePlate || "", vehicleType: vehicleTypeForPlate(user.vehiclePlate, user) } : {};
}

async function issueAdminCargoFromCurrentForm() {
    const {rows: rows, payload: payload} = adminPayloadFromCurrentForm();
    const data = await api(rows.length > 1 ? "/api/admin/job-batch" : "/api/admin/job", payload);
    if (data.dashboard) state.dashboard = data.dashboard;
    const createdJobs = data.jobs || (data.job ? [ data.job ] : []);
    if (createdJobs[0]) state.selectedHouse = createdJobs[0].houseNumber;
    state.selectedManualHouses = state.selectedManualHouses.filter(house => !createdJobs.some(job => job.houseNumber === house));
    renderAll();
    return createdJobs;
}

function cargoHistoryFilteredJobs() {
    const search = (state.cargoHistoryFilters.search || "").trim().toLowerCase();
    const from = state.cargoHistoryFilters.from;
    const to = state.cargoHistoryFilters.to;
    return adminIssuedCargoJobs().filter(job => {
        const issuedDate = job.cargoIssuedAt ? dateInputValue(new Date(job.cargoIssuedAt)) : "";
        if (from && issuedDate < from) return false;
        if (to && issuedDate > to) return false;
        if (!search) return true;
        return [ jobReferenceLabel(job), job.customerName, job.driverName, job.vehiclePlate ].filter(Boolean).join(" ").toLowerCase().includes(search);
    });
}

function renderCargoHistory() {
    const list = $("#adminIssuedQueue");
    const count = $("#adminIssuedCount");
    if (!list) return;
    const jobs = cargoHistoryFilteredJobs();
    if (count) count.textContent = `${jobs.length} ${localizeText("ใบ / docs")}`;
    if (!jobs.some(job => job.houseNumber === state.selectedHistoryHouse)) {
        state.selectedHistoryHouse = jobs[0]?.houseNumber || "";
    }
    list.innerHTML = jobs.length ? jobs.slice(0, 80).map(job => `\n    <button class="queue-job history-job ${state.selectedHistoryHouse === job.houseNumber ? "selected" : ""}" type="button" data-admin-issued-house="${job.houseNumber}">\n      <span class="queue-main">\n        <strong>${safeHtml(jobReferenceLabel(job))}</strong>\n        <small>${job.customerName || "-"} / ${job.driverName || "-"} / ${job.vehiclePlate || "-"}</small>\n      </span>\n      <span class="queue-tags">\n        <b class="ok">ออกใบแล้ว</b>\n        <b>${job.cargoIssuedAt ? new Date(job.cargoIssuedAt).toLocaleDateString("th-TH") : "-"}</b>\n      </span>\n    </button>\n  `).join("") : `<div class="empty-state compact">ยังไม่มีประวัติใบ Cargo ตามตัวกรอง</div>`;
    renderHistoryCargoPreview();
}

function renderHistoryCargoPreview() {
    const target = $("#historyCargoPreview");
    if (!target) return;
    const job = findExactJob(state.selectedHistoryHouse);
    target.innerHTML = job ? cargoSheetHtml(jobCargoData(job)) : `<div class="empty-state">เลือกประวัติใบ Cargo เพื่อดู Preview</div>`;
}

function openAutoGroupModal(index) {
    const group = state.adminQueueGroups[Number(index)];
    if (!group) return;
    openGroupWizard({
        mode: "auto",
        groupIndex: Number(index),
        jobs: group.jobs
    });
    return;
    state.activeAutoGroupIndex = Number(index);
    $("#autoGroupTitle").textContent = group.customerName || localizeText("กลุ่มงานอัตโนมัติ / Auto Group");
    $("#autoGroupSummary").textContent = `${group.jobs.length} งาน / ${group.pickupDate || "-"} / ${group.pickupLocation || "-"} / ${group.flightNo || "-"}`;
    $("#autoGroupDetails").innerHTML = group.jobs.slice(0, 20).map(job => `\n    <div class="auto-group-row">\n      <strong>${safeHtml(jobReferenceLabel(job))}</strong>\n      <span>${job.customerName || "-"} / ${job.destination || job.routeType || "WH3"} / ${job.pieceCount || "-"} pcs</span>\n    </div>\n  `).join("");
    setGroupPreview(group.jobs, manualGroupDriver());
    $("#autoGroupModal")?.classList.add("show");
    $("#autoGroupModal")?.setAttribute("aria-hidden", "false");
}

const NEXT_STEP_TH = {
    Pending: "CS ยืนยัน + จ่ายงานคนขับ",
    Assigned: "คนขับเช็คอินรับสินค้า",
    ArrivedAtPickup: "คนขับตรวจและรับสินค้า",
    Loading: "คนขับยืนยันรับสินค้าแล้ว",
    PickedUp: "ระบบกำลังเปลี่ยนเป็นกลับ WH3",
    ReturningWH3: "คนขับเดินทางกลับ WH3",
    AwaitingReleaseDocument: "รอใบตรวจปล่อย",
    WaitingForDock: "รอ WH3 เรียกรถเข้าล็อก",
    ReceivedAtWH3: "ส่งต่อขั้นตอนคลัง / ขาออก",
    Pickup: "ส่งสินค้าเข้าคลัง WH3",
    PickupStarted: "ส่งสินค้าเข้าคลัง WH3",
    CargoLoaded: "ส่งสินค้าเข้าคลัง WH3",
    Delivered: "สแกนรับเข้าคลัง (Twin-scan)",
    Inbound: "เก็บเข้า Location",
    HouseIdentified: "เก็บเข้า Location",
    Stored: "รอจัดออก / เตรียมส่ง Terminal",
    ReadyForTerminal: "ส่งเข้า Terminal + ตรวจเอกสาร Lithium",
    TerminalArrived: "ชั่งน้ำหนัก + X-Ray",
    WeightDimensionRecorded: "ผ่าน X-Ray",
    XRayPassed: "อัป Loading Detail",
    XRayHold: "⚠ แก้ปัญหา X-Ray ด่วน",
    ReXRayRequired: "⚠ ส่ง X-Ray ซ้ำ",
    LoadingReady: "ปิดงานขึ้นเครื่อง",
    Completed: "ตรวจเอกสารวางบิล",
    PendingBillingReview: "Billing ตรวจเอกสาร",
    ReadyForBilling: "ออก Invoice",
    InvoiceSent: "รอลูกค้าชำระ",
    Billed: "จบงานครบวงจร ✓"
};

const ACT_TH = {
    CSConfirm: "CS ยืนยัน Invoice",
    PickupCheckin: "คนขับเช็คอินรับสินค้า",
    Pickup: "รับสินค้า",
    ScanHouse: "สแกน House",
    TwinScan: "Twin-scan เข้าคลัง",
    MoveLocation: "ย้าย Location",
    InboundClose: "ปิดรับเข้า",
    DocumentCheck: "ตรวจเอกสาร",
    XRay: "X-Ray",
    Weigh: "ชั่งน้ำหนัก",
    LoadingDetail: "อัป Loading Detail",
    ImportConsol: "Import Consol",
    ActionName: "ดำเนินการ"
};

async function loadJobTimeline(job) {
    const nextEl = document.getElementById("jqvNext");
    if (nextEl) {
        const nx = NEXT_STEP_TH[job.status] || "-";
        nextEl.innerHTML = `<span>ขั้นถัดไป</span><strong>${safeHtml(nx)}</strong>`;
    }
    const tl = document.getElementById("jqvTimeline");
    if (!tl) return;
    try {
        const res = await fetch(apiUrl(`/api/jobs/timeline?houseNumber=${encodeURIComponent(job.houseNumber)}`));
        const data = await res.json();
        if (state.quickViewHouse !== job.houseNumber) return;
        const acts = data.activities || [];
        const files = data.files || [];
        tl.innerHTML = `\n      <div class="jqv-tl-head">\n        <strong>ประวัติการทำงาน</strong>\n        <span>${files.length ? `เอกสาร/รูป ${files.length} ไฟล์` : "ยังไม่มีไฟล์แนบ"}</span>\n      </div>\n      ${acts.length ? acts.map(a => `\n        <div class="jqv-tl-item">\n          <span class="jqv-tl-dot"></span>\n          <div>\n            <strong>${safeHtml(ACT_TH[a.activityType] || a.activityType || "-")}${a.location ? ` · ${safeHtml(a.location)}` : ""}</strong>\n            <small>${safeHtml(a.userName || "-")} · ${safeHtml(a.timeLabel || "")}</small>\n          </div>\n        </div>`).join("") : `<small class="jqv-tl-empty">ยังไม่มีประวัติการทำงาน</small>`}`;
    } catch (e) {
        tl.innerHTML = `<small class="jqv-tl-empty">โหลดประวัติไม่สำเร็จ</small>`;
    }
}

function openJobQuickView(houseNumber) {
    const job = findExactJob(houseNumber) || findJob(houseNumber);
    if (!job) return;
    state.quickViewHouse = job.houseNumber;
    const stages = [ {
        label: "รับงาน / Accept",
        statuses: [ "Pending", "Assigned" ]
    }, {
        label: "รับเข้า / Inbound",
        statuses: [ "Inbound", "PickupStarted", "DocumentChecked", "InboundOpened", "HouseIdentified" ]
    }, {
        label: "คลัง / Storage",
        statuses: [ "Stored", "ReadyForTerminal", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved" ]
    }, {
        label: "Terminal",
        statuses: [ "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "InvoiceDrafted", "InvoiceSent" ]
    }, {
        label: "เสร็จสิ้น / Done",
        statuses: [ "Billed", "Completed" ]
    } ];
    const currentStage = stages.findIndex(s => s.statuses.includes(job.status));
    const pipelineHtml = stages.map((s, i) => {
        const cls = i < currentStage ? "done" : i === currentStage ? "current" : "";
        const line = i > 0 ? `<div class="jqv-line${i <= currentStage ? " done" : ""}"></div>` : "";
        return `${line}<div class="jqv-stage ${cls}"><span>${i + 1}</span><small>${localizeText(s.label)}</small></div>`;
    }).join("");
    const issued = Boolean(job.cargoIssuedAt);
    const lh = typeof job.hoursToFlight === "number" ? job.hoursToFlight.toFixed(1) : null;
    const el = id => document.getElementById(id);
    if (el("jqvTitle")) el("jqvTitle").textContent = job.houseNumber;
    if (el("jqvSubtitle")) el("jqvSubtitle").textContent = job.customerName || "-";
    if (el("jqvStatus")) el("jqvStatus").innerHTML = `<span class="pill ${statusClass(job.status)}" title="${job.status}">${statusLabelTh(job.status)}</span>`;
    if (el("jqvPipeline")) el("jqvPipeline").innerHTML = pipelineHtml;
    if (el("jqvBody")) el("jqvBody").innerHTML = `\n    <div class="jqv-grid">\n      <div class="jqv-row"><span>Flight</span><strong>${safeHtml(job.flightNo || "-")}</strong></div>\n      <div class="jqv-row"><span>Destination</span><strong>${safeHtml(job.destination || job.routeType || "WH3")}</strong></div>\n      <div class="jqv-row"><span>กำหนดบิน / Flight Time</span><strong>${safeHtml(job.flightTimeLabel || "-")}</strong></div>\n      <div class="jqv-row"><span>Lead Time</span><strong class="${lh !== null && parseFloat(lh) < 0 ? "jqv-red" : "jqv-blue"}">${lh ? lh + " " + localizeText("ชม. / hrs") : "-"}</strong></div>\n      <div class="jqv-row"><span>Cargo</span><strong class="${issued ? "jqv-green" : "jqv-orange"}">${issued ? localizeText("✓ ออกใบแล้ว / ✓ Issued") : localizeText("⚠ ยังไม่ออกใบ / ⚠ Not issued")}</strong></div>\n      <div class="jqv-row"><span>Red Flag</span><strong class="${job.redFlag ? "jqv-red" : "jqv-muted"}">${job.redFlag ? localizeText("⚠ เสี่ยงเกินเวลา / ⚠ At risk") : localizeText("ปกติ / Normal")}</strong></div>\n    </div>\n  `;
    if (el("jqvGoGroup")) el("jqvGoGroup").style.display = issued ? "none" : "";
    if (el("jqvBody")) {
        el("jqvBody").insertAdjacentHTML("beforeend", `\n      <div class="jqv-next" id="jqvNext"></div>\n      <div class="jqv-timeline" id="jqvTimeline"><small class="jqv-tl-empty">กำลังโหลดประวัติ...</small></div>`);
    }
    // Every photo and file of this House by work stage (view, save, ZIP).
    if (el("jqvBody") && JOB_PHOTO_ROLES.includes(currentWebUser()?.role) && window.JobPhotos) {
        el("jqvBody").insertAdjacentHTML("afterbegin", `<button type="button" class="jqv-photos" id="jqvPhotos" data-no-i18n>ดูรูปทั้งหมดของงาน</button>`);
        el("jqvPhotos").addEventListener("click", () => openJobPhotosWeb(job.houseNumber));
    }
    const modal = $("#jobQuickModal");
    modal?.classList.add("show");
    modal?.setAttribute("aria-hidden", "false");
    loadJobTimeline(job);
}

const JOB_PHOTO_ROLES = [ "Admin", "Executive", "CS", "Team_Transport", "WH3_TeamLeader", "WH_Staff", "Tagging_Staff", "QA_Inspector", "Check_House", "Console_Office", "Terminal", "Billing" ];

// "See all photos" on the Orders page job detail.
function renderSelectedOrderPhotos(job) {
    const btn = document.getElementById("selectedOrderPhotos");
    if (!btn) return;
    btn.hidden = !job || !window.JobPhotos || !JOB_PHOTO_ROLES.includes(currentWebUser()?.role);
    btn.dataset.house = job ? job.houseNumber : "";
    if (!btn.dataset.wired) {
        btn.dataset.wired = "1";
        btn.addEventListener("click", () => { if (btn.dataset.house) openJobPhotosWeb(btn.dataset.house); });
    }
}

// Search a person's history (check-in/out, work, leave, OT) on these overview pages.
const PERSON_HISTORY_VIEWS = ["dashboard", "attendance", "staff", "hr"];
function mountPersonHistory(view) {
    if (PERSON_HISTORY_VIEWS.includes(view)) window.PersonHistory?.mount(document.getElementById(`view-${view}`), jobPhotoWebOptions());
}
// person-history.js loads after this file, so the first page shown needs a second try.
window.addEventListener("load", () => mountPersonHistory(state.currentView));

function jobPhotoWebOptions(extra) {
    return Object.assign({
        url: apiUrl,
        headers: () => {
            const token = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
            return token ? { Authorization: `Bearer ${token}` } : {};
        }
    }, extra || {});
}

// Operation timeline: each step shows "รูป N" and opens only that step's photos.
function fillTimelinePhotos(job) {
    const list = document.getElementById("timelineList");
    if (!list || !job || !window.JobPhotos || !JOB_PHOTO_ROLES.includes(currentWebUser()?.role)) return;
    const house = job.houseNumber;
    if (!list.dataset.photosWired) {
        list.dataset.photosWired = "1";
        list.addEventListener("click", event => {
            const btn = event.target.closest("[data-step-photos]");
            if (btn) openJobPhotosWeb(btn.dataset.house, btn.dataset.stepPhotos);
        });
    }
    window.JobPhotos.counts(house, jobPhotoWebOptions()).then(counts => {
        list.querySelectorAll("[data-photo-step]").forEach(card => {
            if (list.dataset.photoHouse !== house) return;
            const key = card.dataset.photoStep;
            const n = counts[key] || 0;
            let btn = card.querySelector(".op-step-photos");
            if (!n) { if (btn) btn.remove(); return; }
            if (!btn) {
                btn = document.createElement("button");
                btn.type = "button";
                btn.className = "op-step-photos";
                btn.setAttribute("data-no-i18n", "");
                card.querySelector(".operation-step-copy").appendChild(btn);
            }
            btn.dataset.stepPhotos = key;
            btn.dataset.house = house;
            btn.textContent = `ดูรูป ${n}`;
            btn.setAttribute("aria-label", `ดูรูปขั้นนี้ ${n} ไฟล์`);
        });
    }).catch(() => {});
}

function openJobPhotosWeb(houseNumber, step) {
    if (!window.JobPhotos) return;
    window.JobPhotos.open(houseNumber, jobPhotoWebOptions(step ? { step } : null));
}

function closeJobQuickView() {
    const modal = $("#jobQuickModal");
    modal?.classList.remove("show");
    modal?.setAttribute("aria-hidden", "true");
    state.quickViewHouse = null;
}

function closeAutoGroupModal() {
    closeGroupWizard();
    return;
    $("#autoGroupModal")?.classList.remove("show");
    $("#autoGroupModal")?.setAttribute("aria-hidden", "true");
}

function renderRecentOrders() {
    const jobs = dashboardFilteredJobs();
    $("#recentOrdersTable").innerHTML = jobs.slice(0, 10).map(job => `\n    <tr class="clickable-row" data-quick-house="${job.houseNumber}">\n      <td><strong>${safeHtml(jobReferenceLabel(job))}</strong><small>${job.id}</small></td>\n      <td><span class="pill ${statusClass(job.status)}" title="${job.status}">${statusLabelTh(job.status)}</span></td>\n      <td>${job.customerName}</td>\n      <td>${job.flightNo}<small>${job.destination || job.routeType || "WH3"} · ${job.flightTimeLabel}</small></td>\n      <td><div class="lead-bar"><span style="width:${Math.max(8, Math.min(100, 100 - job.hoursToFlight * 8))}%"></span></div>${job.hoursToFlight} hrs</td>\n    </tr>\n  `).join("") || `<tr><td colspan="5">${localizeText("ไม่พบงานตามตัวกรอง / No orders match filter")}</td></tr>`;
}

function orderMatchesFilter(job, filter = state.orderFilter) {
    const today = dateInputValue(new Date);
    if (filter === "today") return jobDateKey(job) === today;
    if (filter === "pending") return [ "st-gray", "st-amber" ].includes(statusClass(job.status)) || [ "Pending", "PickupStarted" ].includes(job.status);
    if (filter === "overdue") return Boolean(job.redFlag) || statusClass(job.status) === "st-red";
    if (filter === "stale") return orderIsStale(job);
    if (ORDER_ALERTS[filter]) return ORDER_ALERTS[filter].match(job, Date.now());
    return true;
}

// The alert boxes above the job list. Each one has its own filter, so "ดูทั้งหมด"
// shows exactly the jobs the box counts (before, all three opened "เกินกำหนด").
const ORDER_ALERT_DONE = [ "XRayPassed", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed", "Cancelled", "Closed" ];
const ORDER_ALERTS = {
    reXray: { tone: "danger", title: "ต้อง X-Ray ใหม่", hint: "นำสินค้ากลับไปสแกน X-Ray อีกครั้งก่อนส่งขึ้นเครื่อง",
        match: job => Boolean(job.requiresRescan || job.status === "ReXRayRequired" || job.status === "XRayHold") },
    flightSoon: { tone: "warning", title: "เครื่องออกภายใน 4 ชั่วโมง", hint: "ยังไม่ผ่าน X-Ray · เร่งงานที่ใกล้เวลาที่สุดก่อน",
        match: (job, now) => {
            const ft = job.flightTime ? new Date(job.flightTime).getTime() : 0;
            const hours = ft ? (ft - now) / 36e5 : 99;
            return Boolean(ft) && hours < 4 && hours > 0 && !ORDER_ALERT_DONE.includes(job.status);
        } },
    pendingEI: { tone: "notice", title: "รอ EI ยืนยัน", hint: "รอ EI ยืนยันเอกสารก่อนปล่อยสินค้า",
        match: job => job.status === "PendingEI" || job.inboundDocStatus === "Missing" }
};
const ORDER_ALERT_PREVIEW = 6;

function orderFlightClock(job) {
    const at = job.flightTime ? new Date(job.flightTime) : null;
    return at && !isNaN(at) ? at.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }) : "";
}

function orderAlertBox(key, jobs) {
    const def = ORDER_ALERTS[key];
    const sorted = jobs.slice().sort((a, b) => (new Date(a.flightTime).getTime() || Infinity) - (new Date(b.flightTime).getTime() || Infinity));
    const chips = sorted.slice(0, ORDER_ALERT_PREVIEW).map(job => {
        const clock = orderFlightClock(job);
        return `<button type="button" class="order-alert-chip" data-quick-house="${safeHtml(job.houseNumber)}">${safeHtml(job.houseNumber)}${clock ? `<small>${clock}</small>` : ""}</button>`;
    }).join("");
    const more = jobs.length > ORDER_ALERT_PREVIEW ? `<span class="order-alert-more">และอีก ${jobs.length - ORDER_ALERT_PREVIEW} งาน</span>` : "";
    const active = state.orderFilter === key;
    return `<section class="order-alert ${def.tone}">
    <div class="order-alert-head"><div><b>${def.title} · ${jobs.length} งาน</b><span>${def.hint}</span></div>
    <button type="button" class="order-alert-all" onclick="state.orderFilter='${active ? "all" : key}';renderOrderCards()">${active ? "แสดงทุกงาน" : `ดูทั้ง ${jobs.length} งาน`}</button></div>
    <div class="order-alert-chips">${chips}${more}</div>
  </section>`;
}

var orderStaleDays = 7;

function orderIsStale(job) {
    if (![ "Pending", "PickupStarted", "Assigned" ].includes(job.status)) return false;
    var key = job.workDate || job.pickupDate || job.createdAt || "";
    var at = new Date(key).getTime();
    if (isNaN(at)) return false;
    return at < Date.now() - orderStaleDays * 864e5;
}

function orderFilterCounts() {
    const jobs = operationalJobs();
    return {
        today: jobs.filter(job => orderMatchesFilter(job, "today")).length,
        pending: jobs.filter(job => orderMatchesFilter(job, "pending")).length,
        overdue: jobs.filter(job => orderMatchesFilter(job, "overdue")).length,
        stale: jobs.filter(orderIsStale).length,
        all: jobs.length
    };
}

function renderOrderAlertSummary() {
    const el = $("#orderAlertSummary");
    if (!el || !state.dashboard) return;
    const jobs = operationalJobs();
    const staleEl = $("#orderFilterStale");
    const staleJobs = jobs.filter(orderIsStale);
    if (staleEl) staleEl.textContent = staleJobs.length;
    const now = Date.now();
    let html = "";
    if (state.orderFilter === "stale" && staleJobs.length) {
        var role = (currentWebUser() || {}).role || "";
        var canClose = [ "Admin", "Executive" ].includes(role);
        html += '<div class="stale-banner"><div><b>งานค้างเกิน ' + orderStaleDays + ' วัน · ' + staleJobs.length + ' ใบ</b>' +
            '<span>ส่วนใหญ่มาจากไฟล์ที่ import เข้ามาแล้วไม่มีใครรับงานต่อ ปิดทิ้งเพื่อให้คิวงานจริงอ่านง่ายขึ้นได้</span></div>' +
            (canClose ? '<button type="button" onclick="closeStaleJobs()">ปิดงานค้างทั้งหมด</button>' : '') + '</div>';
    }
    for (const key of Object.keys(ORDER_ALERTS)) {
        const matched = jobs.filter(job => ORDER_ALERTS[key].match(job, now));
        if (matched.length) html += orderAlertBox(key, matched);
    }
    el.innerHTML = html;
    el.style.display = html ? "flex" : "none";
}

function renderOrderFilterCounts() {
    const counts = orderFilterCounts();
    $("#orderFilterToday").textContent = counts.today;
    $("#orderFilterPending").textContent = counts.pending;
    $("#orderFilterOverdue").textContent = counts.overdue;
    $("#orderFilterAll").textContent = counts.all;
    $$("[data-order-filter]").forEach(button => {
        button.classList.toggle("active", button.dataset.orderFilter === state.orderFilter);
    });
}

function orderVisibleJobs() {
    const query = ($("#orderSearch")?.value || $("#globalSearch")?.value || "").toLowerCase();
    return operationalJobs().filter(job => {
        const haystack = `${jobReferenceLabel(job)} ${job.customerName} ${job.flightNo} ${job.status}`.toLowerCase();
        return orderMatchesFilter(job) && (haystack.includes(query) || jobReferenceMatches(job, query));
    });
}

var orderPageSize = 60;

function orderShowMore() {
    orderPageSize += 60;
    renderOrderCards();
    toast("แสดงเพิ่มอีก 60 ใบ");
}

function orderResetPaging() { orderPageSize = 60; }

function renderOrderCards() {
    renderOrderFilterCounts();
    renderOrderAlertSummary();
    const jobs = orderVisibleJobs();
    if (!jobs.some(job => job.houseNumber === state.selectedHouse) && jobs[0]) {
        state.selectedHouse = jobs[0].houseNumber;
    }
    if (!jobs.length) {
        state.selectedHouse = "";
        // empty state ต้องบอกทางออก ไม่ใช่แค่บอกว่าไม่มีข้อมูล
        $("#orderCards").innerHTML = `<div class="empty-state compact">
            <b>ไม่พบงานตามตัวกรองนี้</b>
            <span>ลองเปลี่ยนตัวกรองด้านบน หรือดูงานทั้งหมด</span>
            <button type="button" class="empty-action" onclick="state.orderFilter='all';localStorage.setItem('smartLogisticsOrderFilter','all');renderOrderCards()">ดูงานทั้งหมด</button>
        </div>`;
        renderTimeline();
        applyLanguage();
        return;
    }
    // แสดงทีละชุดเพื่อไม่ให้หน้าหนักเกินไปเมื่อมีงานหลายพันใบ
    const shown = jobs.slice(0, orderPageSize);
    $("#orderCards").innerHTML = shown.map(job => {
        const now = Date.now();
        const ftMs = job.flightTime ? new Date(job.flightTime).getTime() : 0;
        const diffH = ftMs ? (ftMs - now) / 36e5 : 99;
        const doneStatuses = [ "XRayPassed", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ];
        const isUrgent = ftMs && diffH < 4 && diffH > 0 && !doneStatuses.includes(job.status);
        const isMissed = ftMs && diffH <= 0 && !doneStatuses.includes(job.status);
        const isReXray = job.requiresRescan || job.xrayStatus === "Hold" || job.status === "ReXRayRequired" || job.status === "XRayHold";
        let urgentBadge = "";
        if (isReXray) urgentBadge = `<span style="background:#fef2f2;color:#dc2626;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px;animation:pulse 1.5s infinite">⚠ RE-XRAY</span>`; else if (isMissed) urgentBadge = `<span style="background:#fef2f2;color:#dc2626;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px">✕ เลยเวลาบิน</span>`; else if (isUrgent) urgentBadge = `<span style="background:#fffbeb;color:#d97706;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px">⏰ ${Math.floor(diffH)}ชม.${Math.floor(diffH % 1 * 60)}น.</span>`;
        const cardBorder = isReXray || isMissed ? "border-left:3px solid #ef4444" : isUrgent ? "border-left:3px solid #f59e0b" : "";
        return `<button class="order-card ${job.houseNumber === state.selectedHouse ? "active" : ""}" type="button" data-house="${job.houseNumber}" style="${cardBorder}">\n      <span class="cube" aria-hidden="true"></span>\n      ${jobReferenceFieldsHtml(job, { compact: true })}\n      <small class="receipt-line">${jobReceiptLabel(job)}</small>\n      <small>${job.customerName || "-"} / ${job.flightTimeLabel || "-"}</small>\n      <div style="display:flex;gap:4px;flex-wrap:wrap;margin:2px 0">\n        <span class="pill ${statusClass(job.status)}" title="${job.status}">${statusLabelTh(job.status)}</span>\n        ${urgentBadge}\n        ${!job.csConfirmed ? '<span style="background:#fef3c7;color:#92400e;font-size:9px;font-weight:800;padding:2px 5px;border-radius:4px">รอ CS</span>' : ""}\n        ${job.invoicePending ? '<span class="job-flag invoice-pending" title="ปล่อยรถกรณีพิเศษ ต้องใส่ Invoice ก่อนวางบิล">รอ Invoice</span>' : ""}${job.heldOnTruck ? '<span class="job-flag invoice-pending" title="เอกสารยังไม่ครบ ห้ามลงคลัง">ค้างบนรถ</span>' : ""}\n        ${nextTripTagHtml(job)}${jobChangeBadge(job)}\n        ${(state.loadPlan?.rows || []).some(r => r.houseNumber === job.houseNumber) ? '<span style="background:#eff6ff;color:#1d4ed8;font-size:9px;font-weight:800;padding:2px 5px;border-radius:4px">LP</span>' : ""}\n      </div>\n    </button>`;
    }).join("");
    if (jobs.length > shown.length) {
        $("#orderCards").insertAdjacentHTML("beforeend",
            '<button type="button" class="order-more" onclick="orderShowMore()">' +
            'แสดงเพิ่ม · เหลืออีก ' + (jobs.length - shown.length).toLocaleString("th-TH") + ' ใบ</button>');
    } else if (jobs.length > 60) {
        $("#orderCards").insertAdjacentHTML("beforeend",
            '<div class="order-more-end">แสดงครบ ' + jobs.length.toLocaleString("th-TH") + ' ใบแล้ว</div>');
    }
    $$(".order-card").forEach(card => {
        card.addEventListener("click", () => {
            state.selectedHouse = card.dataset.house;
            state.previewClosedHouse = "";
            renderOrderCards();
            renderTimeline();
        });
    });
    renderTimeline();
}

function renderTimelineLegacyUnused() {
    const job = findJob();
    if (!job) {
        $("#selectedOrderTitle").textContent = localizeText("ยังไม่มีงาน / No order");
        $("#selectedOrderSubtitle").textContent = "Import file or create a job first";
        renderNextTripBanner(null);
        $("#timelineList").innerHTML = `<div class="empty-state">${localizeText("เลือกงานด้านซ้าย หรือ import CSV เพื่อดูรายละเอียด / Select an order or import CSV.")}</div>`;
        return;
    }
    $("#selectedOrderTitle").textContent = job.houseNumber;
    $("#selectedOrderSubtitle").textContent = `${job.customerName} · ID: ${job.id}`;
    renderNextTripBanner(job);
    $("#hazardInfo").textContent = job.requiresLithiumDocs ? "Yes / Lithium" : "No";
    $("#pickupCaseInfo").textContent = job.pickupCase || "-";
    $("#destinationInfo").textContent = job.destination || job.routeType || "-";
    $("#driverInfo").textContent = [ job.driverName, job.vehiclePlate ].filter(Boolean).join(" / ") || "-";
    $("#piecesInfo").textContent = job.pieceCount || "-";
    $("#pickupItemsInfo").textContent = Array.isArray(job.pickupItems) && job.pickupItems.length ? `${job.pickupItems.length} rows` : "-";
    $("#packageInfo").textContent = job.packageType || "-";
    const steps = [ [ "Pickup", "รับสินค้าจากลูกค้า / Cargo picked up", PICKUP_DONE_STATUSES.includes(job.status) ], [ "Load Cargo", localizeText("ตรวจ 10 รายการ แปะ Sticker ถ้าจำเป็น / Check 10 items & attach sticker"), LOAD_DONE_STATUSES.includes(job.status) ], [ "Inbound Receive", "รับเข้าคลัง WH3 และจัดตำแหน่ง / Received at WH3", InboundReceipts.house(job).complete ], [ "Document Check", "ตรวจเอกสาร Permit/Cargo Transfer/Lithium", Boolean(job.documentValidated || job.inboundDocStatus || job.eiApproved) ], [ "X-Ray", "ตรวจ X-Ray ก่อนเข้าถาดโหลด / Terminal security scan", job.xrayStatus === "Passed" ], [ "Loading Detail", localizeText("รวม flight และอัปโหลด Loading Detail / Upload Loading Detail"), Boolean(job.loadingDetailUploaded) ], [ "Billing", "สร้างเอกสารวางบิล / Invoice generated", job.status === "Billed" ] ];
    $("#timelineList").innerHTML = steps.map((step, index) => `\n    <div class="timeline-item ${step[2] ? "done" : index === 0 ? "active" : ""}">\n      <span>${step[2] ? "✓" : index + 1}</span>\n      <div>\n        <strong>${step[0]}</strong>\n        <p>${step[1]}</p>\n        <small>${step[2] ? "Completed" : "Pending"}</small>\n      </div>\n    </div>\n  `).join("");
    const lpRows = state.loadPlan?.rows || [];
    const inPlan = lpRows.some(r => r.houseNumber === job.houseNumber);
    const lpBtn = document.getElementById("tlLpTagBtn");
    if (lpBtn) {
        lpBtn.textContent = inPlan ? "อยู่ใน Load Plan แล้ว (คลิกเพื่อลบ)" : "เพิ่มเข้า Load Plan";
        lpBtn.style.background = inPlan ? "#dcfce7" : "#eff6ff";
        lpBtn.style.color = inPlan ? "#15803d" : "#1d4ed8";
        lpBtn.style.borderColor = inPlan ? "#86efac" : "#bfdbfe";
        lpBtn.onclick = async () => {
            const action = inPlan ? "remove" : "add";
            try {
                const res = await api("/api/loadplan/tag", {
                    houseNumber: job.houseNumber,
                    action: action,
                    userId: state.user?.id
                });
                if (res.ok) {
                    state.loadPlan = res.plan;
                    toast(action === "add" ? `เพิ่ม ${job.houseNumber} เข้า Load Plan แล้ว` : `ลบ ${job.houseNumber} ออกจาก Load Plan แล้ว`, "success");
                    renderTimeline();
                    renderOrderCards();
                }
            } catch (e) {
                toast(e.message, "error");
            }
        };
    }
}

function staffStat(userId) {
    return state.dashboard?.staffStats?.find(item => item.userId === userId) || {
        totalJobs: 0,
        completedJobs: 0,
        errors: 0,
        averageDurationMinutes: 0,
        kpi: 0
    };
}

function staffRoleLabel(role) {
    const labels = {
        Driver: "คนขับรถ / Driver",
        WH_Staff: "คลัง WH3 / WH Staff",
        Terminal: "Terminal",
        Billing: "บัญชี / Billing",
        Admin: "แอดมิน / Admin",
        Executive: "ผู้บริหาร / Executive",
        QA_Inspector: "เจ้าหน้าที่ QC / QC Inspector"
    };
    return localizeText(labels[role] || role || "-");
}

function durationLabel(minutes) {
    const value = Number(minutes || 0);
    if (!value) return "-";
    const hours = Math.floor(value / 60);
    const mins = value % 60;
    return hours ? `${hours} ชม. ${mins} นาที` : `${mins} นาที`;
}

function renderStaffDetail(user) {
    if (!user) return;
    const stat = staffStat(user.id);
    state.selectedStaffId = user.id;
    const avatar = $("#staffDetailAvatar");
    if (user.photoUrl) {
        avatar.innerHTML = `<img src="${safeHtml(window.SCDPersonnelPhotos.previewUrl(user.photoUrl))}" data-original-source="${safeHtml(user.photoUrl)}" loading="lazy" decoding="async" alt="รูป ${safeHtml(user.name || "พนักงาน")}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit" data-initial="${safeHtml((user.name || "-")[0])}" onerror="if(!window.SCDPersonnelPhotos.retryOriginal(this)){const p=this.parentElement;p.textContent=this.dataset.initial;}">`;
    } else {
        avatar.textContent = (user.name || "-")[0].toUpperCase();
    }
    $("#staffDetailName").textContent = user.name || "-";
    const identity = [user.nickname ? `ชื่อเล่น ${user.nickname}` : "", user.position, user.department, user.phone].filter(Boolean).join(" · ");
    $("#staffDetailMeta").textContent = `${user.code || user.id}${identity ? ` · ${identity}` : ""}`;
    $("#staffDetailJobs").textContent = stat.totalJobs;
    $("#staffDetailCompleted").textContent = stat.completedJobs;
    $("#staffDetailDuration").textContent = durationLabel(stat.averageDurationMinutes);
    $("#staffDetailKpi").textContent = `${stat.kpi}%`;
    $("#staffCompletedMetric").textContent = stat.completedJobs;
    $("#staffErrorMetric").textContent = stat.errors;
    const resetPin = $("#staffResetPinBtn");
    if (resetPin) resetPin.hidden = currentWebUser()?.role !== "Admin" || user.id === currentWebUser()?.id || user.active === false;
}

async function resetStaffPin(button, requested = null) {
    const user = requested || (state.personnelDirectory || []).find(person => person.id === state.selectedStaffId);
    if (!user) return toast("กรุณาเลือกพนักงานก่อน");
    const label = `${user.code || user.id} ${user.name || ""}`.trim();
    // A random temporary PIN is filled in; the Admin may type another.
    const suggested = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const pin = await scdPrompt({ required: true,
        value: suggested,
        title: `รีเซ็ต PIN · ${label}`,
        note: "พิมพ์ PIN ชั่วคราว 6 หลัก แล้วแจ้งเจ้าของบัญชี ระบบจะให้เขาตั้ง PIN ใหม่ทันทีที่เข้าสู่ระบบ และออกจากระบบทุกเครื่องที่ค้างอยู่",
        label: "PIN ชั่วคราว",
        placeholder: "ตัวเลข 6 หลัก",
        okText: "รีเซ็ต PIN"
    });
    if (pin === null) return;
    const value = String(pin).trim();
    if (!/^\d{6}$/.test(value)) return toast("PIN ชั่วคราวต้องเป็นตัวเลข 6 หลัก");
    await runAction(button, async () => {
        const result = await api("/api/admin/users/reset-pin", { userId: user.id, pin: value });
        // Keep the temporary PIN on screen until the next reset, so it can be read out to the person.
        const done = $("#pinResetResult");
        if (done && requested) {
            done.hidden = false;
            done.innerHTML = `รีเซ็ตแล้ว: <strong>${safeHtml(result.code || label)}</strong> ${safeHtml(user.name || "")} · PIN ชั่วคราว <strong class="pin-reset-code">${safeHtml(value)}</strong><br><small>แจ้งรหัสนี้ให้เจ้าตัวโดยตรง หน้าลงเวลาของเขาจะขึ้นว่าแอดมินรีเซ็ตแล้ว และให้ตั้ง PIN ใหม่ตอนเข้าระบบ</small>`;
        }
        toast(`รีเซ็ต PIN ของ ${result.code || label} แล้ว — ต้องตั้ง PIN ใหม่เมื่อเข้าสู่ระบบ${result.sessionsEnded ? ` (ออกจากระบบ ${result.sessionsEnded} เครื่อง)` : ""}`);
    });
    if (currentWebUser()?.role === "Admin") loadPinResetRequests();
}

function renderStaff() {
    const codeButton = $("#assignScdCodesBtn");
    if (codeButton) codeButton.hidden = currentWebUser()?.role !== "Admin";
    const accessPanel = $("#staffAccessPanel");
    if (accessPanel) {
        accessPanel.hidden = currentWebUser()?.role !== "Admin";
        if (!accessPanel.hidden && !state.staffAccessLoaded) loadStaffAccess();
    }
    const pinPanel = $("#pinResetPanel");
    if (pinPanel) {
        pinPanel.hidden = currentWebUser()?.role !== "Admin";
        if (!pinPanel.hidden && !state.pinResetLoaded) loadPinResetRequests();
    }
    const devicePanel = $("#deviceChangePanel");
    if (devicePanel) {
        devicePanel.hidden = !DEVICE_LOG_ROLES.has(currentWebUser()?.role);
        if (!devicePanel.hidden && !state.deviceEventsLoaded) loadDeviceEvents();
    }
    const spoofPanel = $("#spoofPanel");
    if (spoofPanel) {
        spoofPanel.hidden = !DEVICE_LOG_ROLES.has(currentWebUser()?.role);
        if (!spoofPanel.hidden && !state.spoofLoaded) loadSpoofList();
    }
    const users = state.personnelDirectoryLoaded ? state.personnelDirectory : [];
    if (!state.personnelDirectoryLoaded) {
        $("#staffTotal").textContent = state.personnelDirectoryLoading ? "…" : "0";
        $("#staffTable").innerHTML = `<tr><td colspan="8"><div class="empty-state">${safeHtml(state.personnelDirectoryError || "กำลังเชื่อมข้อมูลทะเบียนบุคลากร…")}</div></td></tr>`;
        renderTeamDepartments([]);
        applyStaffTab();
        return;
    }
    const activeIds = new Set(users.map(user => user.id));
    const stats = (state.dashboard?.staffStats || []).filter(item => activeIds.has(item.userId || item.id));
    $("#staffTotal").textContent = users.length;
    renderStaffCheckedIn(users);
    $("#staffLineConnected").textContent = new Set(users.map(user => user.department).filter(Boolean)).size;
    renderTeamDepartments(users);
    renderStaffDeptOptions(users);
    const visibleUsers = staffListVisible(users, state.staffRoleFilter, state.staffSearch);
    const pageCount = Math.max(1, Math.ceil(visibleUsers.length / STAFF_PAGE_SIZE));
    state.staffPage = Math.min(Math.max(0, state.staffPage || 0), pageCount - 1);
    const pageStart = state.staffPage * STAFF_PAGE_SIZE;
    const pageUsers = visibleUsers.slice(pageStart, pageStart + STAFF_PAGE_SIZE);
    const filtered = visibleUsers.length !== users.length;
    $("#staffListCount").textContent = visibleUsers.length
        ? `${filtered ? `พบ ${visibleUsers.length} จาก ${users.length} คน` : `ทั้งหมด ${users.length} คน`} · แสดงคนที่ ${pageStart + 1}–${pageStart + pageUsers.length}`
        : `ไม่พบพนักงานที่ตรงกับคำค้น (ทั้งหมด ${users.length} คน)`;
    const countList = $("#staffTabCountList");
    if (countList) countList.textContent = users.length;
    const pager = $("#staffPager");
    if (pager) {
        pager.hidden = pageCount <= 1;
        $("#staffPageInfo").textContent = `หน้า ${state.staffPage + 1} / ${pageCount}`;
        $("#staffPrevPage").disabled = state.staffPage === 0;
        $("#staffNextPage").disabled = state.staffPage >= pageCount - 1;
    }
    $("#staffTable").innerHTML = pageUsers.map(staff => {
        const stat = staffStat(staff.id);
        const code = staff.code || `EMP${String(users.indexOf(staff) + 1).padStart(3, "0")}`;
        const avatar = staff.photoUrl ? `<span class="mini-avatar personnel-photo" style="overflow:hidden"><img src="${safeHtml(window.SCDPersonnelPhotos.previewUrl(staff.photoUrl))}" data-original-source="${safeHtml(staff.photoUrl)}" loading="lazy" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover" data-initial="${safeHtml((staff.name || "-")[0])}" onerror="if(!window.SCDPersonnelPhotos.retryOriginal(this)){const p=this.parentElement;p.textContent=this.dataset.initial;}"></span>` : `<span class="mini-avatar">${safeHtml((staff.name || "-")[0])}</span>`;
        return `\n    <tr>\n      <td><strong>${safeHtml(code)}</strong></td>\n      <td>${avatar}<strong>${safeHtml(staff.name)}</strong>${staff.nickname ? `<small>ชื่อเล่น ${safeHtml(staff.nickname)}</small>` : ""}</td>\n      <td>${safeHtml(staff.position || "-")}</td>\n      <td><span class="pill inbound">${safeHtml(staff.department || "ไม่ระบุแผนก")}</span></td>\n      <td>${safeHtml(staff.phone || "-")}</td>\n      <td>${stat.totalJobs}</td>\n      <td>${stat.completedJobs}</td>\n      <td><button class="staff-row-action" type="button" data-staff-id="${safeHtml(staff.id)}" title="ดูข้อมูล"><i data-lucide="eye"></i></button></td>\n    </tr>\n  `;
    }).join("");
    const selected = users.find(user => user.id === state.selectedStaffId) || users[0];
    if (selected) renderStaffDetail(selected);
    applyStaffTab();
}

// The staff page used to stack every panel and all ~400 people in one column (47,000px).
// Now the panels are tabs, the list is searchable and shows 25 people a page.
const STAFF_PAGE_SIZE = 25;

function staffListVisible(users, department = "All", text = "") {
    const words = String(text || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    return users.filter(user => {
        if (department !== "All" && user.department !== department) return false;
        if (!words.length) return true;
        const hay = [ user.code, user.name, user.nickname, user.englishName, user.position, user.department, user.phone ].join(" ").toLowerCase();
        return words.every(word => hay.includes(word));
    });
}

function renderStaffDeptOptions(users) {
    const select = $("#staffDeptFilter");
    if (!select) return;
    const counts = countBy(users, user => user.department || "ไม่ระบุแผนก");
    const current = state.staffRoleFilter || "All";
    select.innerHTML = `<option value="All">ทุกแผนก (${users.length})</option>` + counts.map(([name, count]) => `<option value="${safeHtml(name)}" ${name === current ? "selected" : ""}>${safeHtml(name)} (${count})</option>`).join("");
    select.value = counts.some(([name]) => name === current) ? current : "All";
}

function applyStaffTab() {
    const panes = $$("#view-staff [data-staff-pane]");
    const available = new Set(panes.filter(pane => !pane.hidden).map(pane => pane.dataset.staffPane));
    available.add("list");
    if (!available.has(state.staffTab)) state.staffTab = "list";
    panes.forEach(pane => pane.classList.toggle("staff-pane-off", pane.dataset.staffPane !== state.staffTab));
    const bar = $("#staffTabs");
    if (!bar) return;
    bar.hidden = available.size < 2;
    bar.querySelectorAll("[data-staff-tab]").forEach(tab => {
        tab.hidden = !available.has(tab.dataset.staffTab);
        const on = tab.dataset.staffTab === state.staffTab;
        tab.classList.toggle("active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
    });
}

function setStaffTabCount(id, count) {
    const el = $(id);
    if (!el) return;
    el.textContent = count;
    el.hidden = !count;
}

async function loadPersonnelDirectoryForStaff(force = false) {
    if (state.personnelDirectoryLoading || (!force && state.personnelDirectoryLoaded)) {
        renderStaff();
        return;
    }
    state.personnelDirectoryLoading = true;
    state.personnelDirectoryError = "";
    renderStaff();
    try {
        const data = await api("/api/people-directory", null, "GET");
        state.personnelDirectory = (data.items || []).map(person => ({
            ...person,
            code: person.employeeCode || person.id,
            name: [person.firstName, person.lastName].filter(Boolean).join(" ") || person.id,
            department: person.department || "ไม่ระบุแผนก",
            position: person.position || "ไม่ระบุตำแหน่ง"
        }));
        state.personnelDirectoryLoaded = true;
        if (state.selectedStaffId && !state.personnelDirectory.some(person => person.id === state.selectedStaffId)) state.selectedStaffId = null;
    } catch (error) {
        state.personnelDirectoryError = `เชื่อมทะเบียนบุคลากรไม่สำเร็จ: ${error.message}`;
    } finally {
        state.personnelDirectoryLoading = false;
        renderStaff();
        initializeIcons();
    }
}

async function standardizeEmployeeCodes(button) {
    await runAction(button, async () => {
        const preview = await api("/api/admin/people-codes", { preview: true });
        const examples = (preview.first || []).map(item => `${item.newCode} ${item.name} (${item.department})`).join("\n");
        if (!window.confirm(`ยืนยันกำหนดรหัสพนักงาน ${preview.total} คน เป็น SCD001–${preview.lastCode}?\n\nเริ่มจากฝ่ายบริหาร และเก็บรหัสเดิมเป็น Login Alias\n\nตัวอย่าง:\n${examples}`)) return;
        const result = await api("/api/admin/people-codes", { preview: false });
        state.personnelDirectoryLoaded = false;
        state.staffRoleFilter = "All";
        await loadPersonnelDirectoryForStaff(true);
        toast(`กำหนดรหัส SCD สำเร็จ ${result.changed} คน`);
    });
}

async function loadContacts(force = false) {
    const loading = $("#contactsLoading");
    const table = $("#contactsTableWrap");
    if (!force && state.contactsLoaded) {
        renderContacts();
        return;
    }
    if (loading) {
        loading.hidden = false;
        loading.textContent = "กำลังโหลดข้อมูลติดต่อ…";
    }
    if (table) table.hidden = true;
    try {
        const data = await api("/api/contacts", null, "GET");
        state.contacts = data.contacts || [];
        state.contactsLoaded = true;
        const select = $("#contactCategory");
        const current = select?.value || "All";
        if (select) {
            select.innerHTML = `<option value="All">ทั้งหมด / All</option>${(data.categories || []).map(category => `<option value="${safeHtml(category)}">${safeHtml(category)}</option>`).join("")}`;
            if ([...select.options].some(option => option.value === current)) select.value = current;
        }
        const importButton = $("#contactImportBtn");
        if (importButton) importButton.hidden = !data.canImport;
        renderContacts();
    } catch (error) {
        if (loading) loading.textContent = `โหลดข้อมูลไม่สำเร็จ: ${error.message}`;
    }
}

const CONTACTS_PAGE_SIZE = 30;

// Every word typed must appear somewhere in the contact ("tg cargo" finds TG's cargo desk).
function contactsVisible(contacts, query = "", category = "All") {
    const words = String(query || "").trim().toLocaleLowerCase("th-TH").split(/\s+/).filter(Boolean);
    return contacts.filter(contact => {
        if (category !== "All" && contact.category !== category) return false;
        if (!words.length) return true;
        const hay = [contact.category, contact.organization, contact.name, contact.role, contact.phone, contact.email, contact.airlineCode, contact.terminal, contact.note]
            .filter(Boolean).join(" ").toLocaleLowerCase("th-TH");
        return words.every(word => hay.includes(word));
    });
}

function renderContacts() {
    const loading = $("#contactsLoading");
    const table = $("#contactsTableWrap");
    const body = $("#contactsTableBody");
    if (!body || !state.contactsLoaded) return;
    const query = String($("#contactSearch")?.value || "").trim().toLocaleLowerCase("th-TH");
    const category = $("#contactCategory")?.value || "All";
    const rows = contactsVisible(state.contacts, query, category);
    $("#contactResultCount").textContent = rows.length;
    // 491 contacts made one 29,000px table: show them 30 at a time.
    const pageCount = Math.max(1, Math.ceil(rows.length / CONTACTS_PAGE_SIZE));
    state.contactPage = Math.min(Math.max(0, state.contactPage || 0), pageCount - 1);
    const pageStart = state.contactPage * CONTACTS_PAGE_SIZE;
    const pageRows = rows.slice(pageStart, pageStart + CONTACTS_PAGE_SIZE);
    const pager = $("#contactsPager");
    if (pager) {
        pager.hidden = pageCount <= 1;
        $("#contactsPageInfo").textContent = `หน้า ${state.contactPage + 1} / ${pageCount} · รายการที่ ${pageStart + 1}–${pageStart + pageRows.length} จาก ${rows.length}`;
        $("#contactsPrevPage").disabled = state.contactPage === 0;
        $("#contactsNextPage").disabled = state.contactPage >= pageCount - 1;
    }
    if (!rows.length) {
        body.innerHTML = `<tr><td colspan="6"><div class="contacts-empty">ไม่พบข้อมูลติดต่อที่ตรงกับคำค้น</div></td></tr>`;
    } else {
        body.innerHTML = pageRows.map(contact => {
            const firstPhone = String(contact.phone || "").match(/\+?\d[\d\s().-]{6,}\d/)?.[0] || "";
            const phoneHref = firstPhone.replace(/[^\d+]/g, "");
            const identity = [contact.name, contact.role].filter(Boolean).join(" · ") || "-";
            const extra = [contact.airlineCode ? `Code ${contact.airlineCode}` : "", contact.terminal, contact.note].filter(Boolean).join(" · ") || "-";
            return `<tr>
              <td><span class="contact-category">${safeHtml(contact.category || "Other")}</span></td>
              <td><strong>${safeHtml(contact.organization || "-")}</strong></td>
              <td>${safeHtml(identity)}</td>
              <td>${contact.phone ? `<a class="contact-link" href="${phoneHref ? `tel:${phoneHref}` : "#"}">${safeHtml(contact.phone)}</a>` : "-"}</td>
              <td>${contact.email ? `<a class="contact-link" href="mailto:${encodeURIComponent(contact.email)}">${safeHtml(contact.email)}</a>` : "-"}</td>
              <td><span class="contact-note">${safeHtml(extra)}</span></td>
            </tr>`;
        }).join("");
    }
    if (loading) loading.hidden = true;
    if (table) table.hidden = false;
    initializeIcons();
}

// The old "average performance" card averaged a job KPI that only 4 of ~190 people had (3 were test
// accounts), so it showed 1%. Today's check-ins are real data for every person.
async function loadStaffCheckins(force = false) {
    const cached = state.staffCheckins;
    if (!force && cached && Date.now() - cached.at < 60e3) return cached;
    if (state.staffCheckinsLoading) return cached;
    state.staffCheckinsLoading = true;
    try {
        const data = await api("/api/attendance/today", null, "GET");
        state.staffCheckins = staffCheckinSummary(data.records || []);
    } catch (error) {
        state.staffCheckins = cached || null;
        state.staffCheckinsError = error.message || "โหลดการลงเวลาไม่สำเร็จ";
    } finally { state.staffCheckinsLoading = false; }
    return state.staffCheckins;
}

function staffCheckinSummary(records, at = Date.now()) {
    const ids = new Set(), onDuty = new Set();
    records.forEach(record => {
        if (!record.userId) return;
        ids.add(record.userId);
        if (!record.checkOutTime) onDuty.add(record.userId);
    });
    return { at, ids, onDuty };
}

function renderStaffCheckedIn(users) {
    const box = $("#staffCheckedIn"), note = $("#staffCheckedInNote");
    if (!box) return;
    const paint = () => {
        const summary = state.staffCheckins;
        if (!summary) {
            box.textContent = "-";
            if (note) note.textContent = state.staffCheckinsError || "";
            return;
        }
        const inList = users.filter(user => summary.ids.has(user.id));
        const working = inList.filter(user => summary.onDuty.has(user.id)).length;
        box.textContent = `${inList.length} / ${users.length}`;
        if (note) note.textContent = `ยังอยู่ในงาน ${working} · ออกงานแล้ว ${inList.length - working}`;
    };
    paint();
    const before = state.staffCheckins?.at;
    loadStaffCheckins().then(() => {
        if (state.staffCheckins?.at === before) return;
        paint();
        renderTeamDepartments(users);
        initializeIcons();
    });
}

function renderTeamDepartments(users = state.personnelDirectory || []) {
    const grid = $("#teamDepartmentGrid");
    if (!grid) return;
    const departments = [...new Set(users.map(user => user.department || "ไม่ระบุแผนก"))]
        .sort((a, b) => a.localeCompare(b, "th"))
        .map(label => ({ role: label, label, icon: /ขนส่ง|driver/i.test(label) ? "truck" : /คลัง|warehouse|WH/i.test(label) ? "warehouse" : /บัญชี|billing/i.test(label) ? "receipt-text" : /บริหาร|admin/i.test(label) ? "shield-check" : "users" }));
    if (!departments.length) {
        grid.innerHTML = `<div class="empty-state">กำลังโหลดแผนกจากทะเบียนบุคลากร…</div>`;
        return;
    }
    grid.innerHTML = departments.map(department => {
        const members = users.filter(user => user.department === department.role);
        const stats = members.map(member => staffStat(member.id));
        const jobs = stats.reduce((sum, stat) => sum + stat.totalJobs, 0);
        const completed = stats.reduce((sum, stat) => sum + stat.completedJobs, 0);
        const pending = Math.max(0, jobs - completed);
        const checkedIn = state.staffCheckins ? members.filter(member => state.staffCheckins.ids.has(member.id)).length : null;
        const riskClass = pending > Math.max(3, members.length * 3) ? "capacity-risk" : "";
        return `\n      <button class="team-department-card ${state.staffRoleFilter === department.role ? "active" : ""} ${riskClass}" type="button" data-team-role="${department.role}">\n        <span class="team-department-icon"><i data-lucide="${department.icon}" aria-hidden="true"></i></span>\n        <span class="team-department-name"><strong>${localizeText(department.label)}</strong><small>${members.length} คน / ppl</small></span>\n        <span class="team-stat"><small>งานค้าง / Pending</small><strong>${pending}</strong></span>\n        <span class="team-stat"><small>เสร็จ / Done</small><strong>${completed}</strong></span>\n        <span class="team-stat"><small>ลงเวลาวันนี้</small><strong>${checkedIn === null ? "-" : checkedIn}</strong></span>\n      </button>`;
    }).join("");
}

const HR_LEAVE_TYPES = {
    sick: {
        th: "ลาป่วย",
        en: "Sick",
        tone: "red",
        rule: "โควตารายปีตามนโยบายที่บันทึกในระบบ"
    },
    personal: {
        th: "ลากิจ",
        en: "Personal",
        tone: "amber",
        rule: "โควตารายปีตามนโยบายที่บันทึกในระบบ"
    },
    vacation: {
        th: "ลาพักร้อน",
        en: "Vacation",
        tone: "green",
        rule: "โควตารายปีตามนโยบายที่บันทึกในระบบ"
    },
    other: {
        th: "ลาอื่นๆ",
        en: "Other",
        tone: "blue",
        rule: "กำหนดเองตามนโยบายบริษัท"
    }
};

const HR_STATUS_META = {
    pendingLead: {
        label: "รอหัวหน้าทีม",
        en: "Pending Lead",
        cls: "pending"
    },
    pendingExecutive: {
        label: "รอผู้บริหาร",
        en: "Pending Executive",
        cls: "pending"
    },
    approved: {
        label: "อนุมัติแล้ว",
        en: "Approved",
        cls: "approved"
    },
    done: {
        label: "บันทึกเวลาจริงแล้ว",
        en: "Actual Recorded",
        cls: "approved"
    },
    closed: {
        label: "ปิดรอบแล้ว",
        en: "Closed",
        cls: "closed"
    },
    rejected: {
        label: "ไม่อนุมัติ",
        en: "Rejected",
        cls: "rejected"
    },
    cancelled: {
        label: "ยกเลิก",
        en: "Cancelled",
        cls: "closed"
    },
    expired: {
        label: "หมดอายุ",
        en: "Expired",
        cls: "closed"
    }
};

function hrEmployees() {
    return (state.users?.length ? state.users : window.SMART_LOGISTICS_DEMO?.users || []).filter(user => user.status !== "Inactive");
}

function hrEmployee(userId) {
    return hrEmployees().find(user => user.id === userId) || {};
}

function hrEmployeeName(userId) {
    const user = hrEmployee(userId);
    return user.name || userId || "-";
}

function hrSeedRequests() {
    state.leaveRequests ||= [];
    state.otRequests ||= [];
}

function applyHrData(data) {
    if (Array.isArray(data?.leaveRequests)) state.leaveRequests = data.leaveRequests;
    if (Array.isArray(data?.otRequests)) state.otRequests = data.otRequests;
    if (data?.settings) state.hrSettings = data.settings;
    if (data?.employeeProfiles) { state.hrEmployeeProfiles = data.employeeProfiles; syncFaceReviewButton(); }
    if (Array.isArray(data?.checkInLocations)) state.hrCheckInLocations = data.checkInLocations;
    if (data && "workArea" in data) state.hrWorkArea = data.workArea;
    if (Array.isArray(data?.attendanceCorrections)) state.hrAttendanceCorrections = data.attendanceCorrections;
    if (Array.isArray(data?.notifications)) state.hrNotifications = data.notifications;
    if (data?.payrollProfiles) state.hrPayrollProfiles = data.payrollProfiles;
    if (Array.isArray(data?.payrollRuns)) state.hrPayrollRuns = data.payrollRuns;
    if (data?.policy) state.hrPolicy = data.policy;
    if ('readiness' in data) state.hrReadiness = data.readiness;
    if (Array.isArray(data?.auditLogs)) state.hrAuditLogs = data.auditLogs;
}

async function loadHrData() {
    const data = await api(`/api/hr/bootstrap?viewerId=${encodeURIComponent(currentWebUser()?.id || "")}`, null, "GET");
    applyHrData(data);
}

function hrStatusPill(status) {
    const meta = HR_STATUS_META[status] || HR_STATUS_META.pendingLead;
    return `<span class="hr-status ${meta.cls}">${safeHtml(labelPair(meta.label, meta.en).main)}</span>`;
}

function hrLeaveTypeLabel(type) {
    const meta = HR_LEAVE_TYPES[type] || HR_LEAVE_TYPES.other;
    return `${meta.th} / ${meta.en}`;
}

function hrRequestDays(startDate, endDate, part) {
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate || startDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return part === "full" ? 1 : .5;
    const wholeDays = Math.max(1, Math.floor((end - start) / 864e5) + 1);
    return part === "full" ? wholeDays : .5;
}

function hrUsedLeaveDays(employeeId, type) {
    const year = ($("#hrLeaveStart")?.value || dateInputValue()).slice(0, 4);
    return (state.leaveRequests || []).filter(req => req.employeeId === employeeId && req.type === type && [ "approved", "pendingLead", "pendingExecutive" ].includes(req.status)).reduce((sum, req) => {
        if (req.dayEntries) return sum + req.dayEntries.filter(day => day.day.startsWith(year + "-")).reduce((total, day) => total + day.amount, 0);
        return sum + (String(req.startDate || "").startsWith(year + "-") ? Number(req.days || 0) : 0);
    }, 0);
}

function hrQuotaRemaining(employeeId, type) {
    const quota = Number(state.hrSettings.quotas[type] || 0);
    if (!quota) return 0;
    return Math.max(0, quota - hrUsedLeaveDays(employeeId, type));
}

function hrOtHours(startTime, endTime) {
    const [ sh, sm ] = String(startTime || "00:00").split(":").map(Number);
    const [ eh, em ] = String(endTime || "00:00").split(":").map(Number);
    const start = sh * 60 + sm;
    let end = eh * 60 + em;
    if (end < start) end += 1440;
    return Math.max(0, Math.round((end - start) / 6) / 10);
}

function updateHrEmployeeSelects() {
    const viewer = currentWebUser();
    const selectableEmployees = hrCanManageCore() ? hrEmployees() : hrEmployees().filter(user => user.id === viewer?.id);
    const options = selectableEmployees.map(user => `<option value="${safeHtml(user.id)}">${safeHtml(user.name || user.id)} · ${safeHtml(staffRoleLabel(user.role))}${user.vehiclePlate ? ` · ${safeHtml(user.vehiclePlate)}` : ""}</option>`).join("");
    [ "#hrLeaveEmployee", "#hrOtEmployee", "#hrAttendanceEmployee" ].forEach(selector => {
        const select = $(selector);
        if (!select) return;
        const previous = select.value;
        select.innerHTML = options || `<option value="">ไม่พบพนักงาน</option>`;
        if ([ ...select.options ].some(option => option.value === previous)) select.value = previous;
        else if (viewer?.id && [ ...select.options ].some(option => option.value === viewer.id)) select.value = viewer.id;
    });
    if ($("#hrLeaveStart") && !$("#hrLeaveStart").value) $("#hrLeaveStart").value = dateInputValue();
    if ($("#hrLeaveEnd") && !$("#hrLeaveEnd").value) $("#hrLeaveEnd").value = dateInputValue();
    if ($("#hrOtDate") && !$("#hrOtDate").value) $("#hrOtDate").value = dateInputValue();
    if ($("#hrCorrectionDate") && !$("#hrCorrectionDate").value) $("#hrCorrectionDate").value = dateInputValue();
}

function switchHrForm(mode) {
    state.hrFormMode = [ "leave", "ot", "attendance" ].includes(mode) ? mode : "leave";
    $$("[data-hr-form-tab]").forEach(button => button.classList.toggle("active", button.dataset.hrFormTab === state.hrFormMode));
    $("#hrLeaveForm").hidden = state.hrFormMode !== "leave";
    $("#hrOtForm").hidden = state.hrFormMode !== "ot";
    $("#hrAttendanceCorrectionForm").hidden = state.hrFormMode !== "attendance";
}

async function submitHrAttendanceCorrection(event) {
    event?.preventDefault();
    try {
        const data = await api("/api/hr/attendance-correction", { employeeId: $("#hrAttendanceEmployee")?.value || currentWebUser()?.id || "", requesterId: currentWebUser()?.id || "", targetDate: $("#hrCorrectionDate")?.value || dateInputValue(), requestedCheckIn: $("#hrCorrectionCheckIn")?.value || "", requestedCheckOut: $("#hrCorrectionCheckOut")?.value || "", reason: $("#hrCorrectionReason")?.value.trim() || "" });
        applyHrData(data);
        $("#hrCorrectionReason").value = "";
        renderHR();
        toast("ส่งคำขอแก้ไขเวลาแล้ว");
    } catch (error) { toast(error.message || "ส่งคำขอแก้ไขเวลาไม่สำเร็จ"); }
}

// Show the time boxes only for "ระบุเวลา".
function syncHrLeavePart() {
    const timed = $("#hrLeavePart")?.value === "time";
    document.querySelectorAll(".hr-leave-time").forEach(label => { label.hidden = !timed; });
}

async function submitHrLeave(event) {
    event?.preventDefault();
    const employeeId = $("#hrLeaveEmployee")?.value || currentWebUser()?.id || "";
    const type = $("#hrLeaveType")?.value || "personal";
    const startDate = $("#hrLeaveStart")?.value || dateInputValue();
    const endDate = $("#hrLeaveEnd")?.value || startDate;
    const part = $("#hrLeavePart")?.value || "full";
    const days = hrRequestDays(startDate, endDate, part);
    const startTime = part === "time" ? $("#hrLeaveFrom")?.value || "" : undefined;
    const endTime = part === "time" ? $("#hrLeaveTo")?.value || "" : undefined;
    if (part !== "full" && endDate !== startDate) return toast("ลาครึ่งวันหรือลาแบบระบุเวลา เลือกได้วันเดียว");
    try {
        const data = await api("/api/hr/leave", {
            employeeId, requesterId: currentWebUser()?.id || "", type, part, startDate, endDate, days, startTime, endTime,
            reason: $("#hrLeaveReason")?.value.trim() || "-",
            remainingQuotaAtSubmit: hrQuotaRemaining(employeeId, type)
        });
        applyHrData(data);
        $("#hrLeaveReason").value = "";
        renderHR();
        toast("ส่งคำขอลาแล้ว / Leave request submitted");
    } catch (error) {
        toast(error.message || "ส่งคำขอลาไม่สำเร็จ");
    }
}

async function submitHrOt(event) {
    event?.preventDefault();
    const employeeId = $("#hrOtEmployee")?.value || currentWebUser()?.id || "";
    const startTime = $("#hrOtStart")?.value || "18:00";
    const endTime = $("#hrOtEnd")?.value || "19:00";
    const requestedHours = hrOtHours(startTime, endTime);
    try {
        const data = await api("/api/hr/ot", {
            otType: $("#hrOtType")?.value || "normal",
            employeeId, requesterId: currentWebUser()?.id || "", date: $("#hrOtDate")?.value || dateInputValue(), startTime, endTime, requestedHours,
            workRef: $("#hrOtWorkRef")?.value.trim() || "งานปฏิบัติการ",
            reason: $("#hrOtReason")?.value.trim() || "-"
        });
        applyHrData(data);
        $("#hrOtReason").value = "";
        renderHR();
        toast("ส่งคำขอโอทีแล้ว / OT request submitted");
    } catch (error) {
        toast(error.message || "ส่งคำขอโอทีไม่สำเร็จ");
    }
}

function hrFindRequest(kind, id) {
    const list = kind === "leave" ? state.leaveRequests : kind === "attendance" ? state.hrAttendanceCorrections : state.otRequests;
    return (list || []).find(req => req.id === id);
}

async function approveHrRequest(kind, id) {
    const req = hrFindRequest(kind, id);
    if (!req) return;
    let action = "approve";
    let actualHours;
    if (kind === "ot" && req.status === "approved") {
        const actual = Number(await scdPrompt({ title: "อนุมัติโอที", label: "ชั่วโมงทำจริง", note: "ขอไว้ " + (req.requestedHours || 0) + " ชม. — จ่ายตามจริงแต่ไม่เกินที่อนุมัติ", type: "number", value: String(req.requestedHours || 0) }));
        if (!Number.isFinite(actual)) return;
        action = "recordActual";
        actualHours = Math.max(0, actual);
    } else if (kind === "ot" && req.status === "done") {
        action = "close";
    }
    try {
        const user = currentWebUser();
        const data = await api("/api/hr/request-action", { kind, id, action, actualHours, actorId: user?.id || "", actorName: user?.name || "" });
        applyHrData(data);
        renderHR();
        toast("อัปเดตสถานะ HR แล้ว / HR status updated");
    } catch (error) {
        toast(error.message || "อัปเดตสถานะ HR ไม่สำเร็จ");
    }
}

async function rejectHrRequest(kind, id) {
    const req = hrFindRequest(kind, id);
    if (!req) return;
    const reason = await scdPrompt({ title: "ไม่อนุมัติคำขอ", label: "เหตุผลที่ไม่อนุมัติ", placeholder: "ระบุเหตุผลให้พนักงานทราบ" });
    if (reason === null) return;
    try {
        const user = currentWebUser();
        const data = await api("/api/hr/request-action", { kind, id, action: "reject", reason, actorId: user?.id || "", actorName: user?.name || "" });
        applyHrData(data);
        renderHR();
        toast("บันทึกผลไม่อนุมัติแล้ว / Rejected");
    } catch (error) {
        toast(error.message || "ไม่สามารถบันทึกผลได้");
    }
}

async function cancelHrRequest(kind, id) {
    const req = hrFindRequest(kind, id);
    if (!req || !confirm("ยืนยันยกเลิกคำขอนี้?")) return;
    try {
        const user = currentWebUser();
        const data = await api("/api/hr/request-action", { kind, id, action: "cancel", actorId: user?.id || "", actorName: user?.name || "" });
        applyHrData(data);
        renderHR();
    } catch (error) {
        toast(error.message || "ไม่สามารถยกเลิกคำขอได้");
    }
}

function renderHrKpis() {
    const leaves = state.leaveRequests || [];
    const ots = state.otRequests || [];
    const pending = leaves.concat(ots).filter(req => [ "pendingLead", "pendingExecutive" ].includes(req.status)).length;
    const approvedLeave = leaves.filter(req => req.status === "approved").reduce((sum, req) => sum + Number(req.days || 0), 0);
    const paidOt = ots.reduce((sum, req) => sum + Number(req.paidHours || 0), 0);
    const cards = [ {
        icon: "users",
        label: "พนักงานทั้งหมด",
        en: "Employees",
        value: hrEmployees().length,
        tone: "blue"
    }, {
        icon: "hourglass",
        label: "รออนุมัติ",
        en: "Pending",
        value: pending,
        tone: "amber"
    }, {
        icon: "calendar-check",
        label: "วันลาที่อนุมัติ",
        en: "Approved leave",
        value: approvedLeave,
        tone: "green"
    }, {
        icon: "clock-3",
        label: "OT จ่ายจริง",
        en: "Paid OT hours",
        value: paidOt,
        tone: "purple"
    } ];
    $("#hrKpiGrid").innerHTML = cards.map(card => `\n    <article class="hr-kpi ${card.tone}">\n      <i data-lucide="${card.icon}" aria-hidden="true"></i>\n      <span>${safeHtml(labelPair(card.label, card.en).main)}</span>\n      <strong>${safeHtml(card.value)}</strong>\n    </article>`).join("");
}

const HR_LEAVE_PART = { full: "เต็มวัน", am: "ครึ่งเช้า", pm: "ครึ่งบ่าย", time: "ระบุเวลา" };
// "13:00–17:00" for timed leave, otherwise the day-part name.
function hrLeavePartText(req) {
    return req.part === "time" && req.startTime ? `${req.startTime}–${req.endTime}` : HR_LEAVE_PART[req.part] || "เต็มวัน";
}

// Sick leave needs a medical certificate; without one it stays open ("ยังไม่สิ้นสุด").
function hrCertificateState(req) {
    if (req.type !== "sick" || req.certificateRequired !== true || [ "rejected", "cancelled" ].includes(req.status)) return "";
    return req.medicalCertificate?.file ? "attached" : "missing";
}

function hrCertificateLine(req) {
    const state = hrCertificateState(req);
    if (state === "attached") return `<span class="hr-cert ok">มีใบรับรองแพทย์ <button type="button" onclick="openLeaveCertificate('${safeHtml(req.id)}')">ดูไฟล์</button></span>`;
    if (state === "missing") return `<span class="hr-cert wait">ยังไม่สิ้นสุด · รอใบรับรองแพทย์${currentWebUser()?.id === req.employeeId || hrCanManageCore() ? ` <button type="button" onclick="attachLeaveCertificate('${safeHtml(req.id)}')">แนบไฟล์</button>` : ""}</span>`;
    return "";
}

async function openLeaveCertificate(id) {
    const win = window.open("", "_blank");
    try {
        const res = await fetch(`/api/hr/leave-certificate?id=${encodeURIComponent(id)}`);
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "เปิดไฟล์ไม่สำเร็จ");
        const url = URL.createObjectURL(await res.blob());
        if (win) win.location.href = url; else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
        if (win) win.close();
        toast(error.message || "เปิดไฟล์ไม่สำเร็จ");
    }
}

function attachLeaveCertificate(id) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,application/pdf";
    input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        if (file.type === "application/pdf" && file.size > 8 * 1024 * 1024) return toast("ไฟล์ PDF ใหญ่เกิน 8 MB");
        try {
            const { base64 } = await fileToCompressedBase64(input, 1800, .85);
            const data = await api("/api/hr/leave-certificate", { id, fileBase64: base64 });
            if (Array.isArray(data.leaveRequests)) state.leaveRequests = data.leaveRequests;
            renderHR();
            toast("แนบใบรับรองแพทย์แล้ว");
        } catch (error) { toast(error.message || "แนบไม่สำเร็จ"); }
    };
    input.click();
}

async function openOpenSickCertificates() {
    const old = document.querySelector(".face-review");
    if (old) old.parentNode.removeChild(old);
    const back = document.createElement("div");
    back.className = "face-review";
    back.innerHTML = `<section class="face-review-box" role="dialog" aria-label="ลาป่วยรอใบรับรองแพทย์">
        <header><div><h2>ลาป่วยรอใบรับรองแพทย์</h2><p>ใบลาป่วยที่ยังไม่แนบใบรับรองแพทย์ ถือว่ายังไม่สิ้นสุด ตามให้พนักงานแนบจากมือถือ หรือแนบแทนได้</p></div><button type="button" class="ghost-button" data-mc-close>ปิด</button></header>
        <div class="face-review-tools"><span id="sickCertCount"></span></div>
        <div id="sickCertList"></div></section>`;
    document.body.appendChild(back);
    const onKey = event => { if (event.key === "Escape") close(); };
    const close = () => { document.removeEventListener("keydown", onKey); if (back.parentNode) back.parentNode.removeChild(back); };
    document.addEventListener("keydown", onKey);
    back.addEventListener("click", event => { if (event.target === back || event.target.closest("[data-mc-close]")) close(); });
    const list = back.querySelector("#sickCertList");
    list.innerHTML = `<p class="face-review-empty">กำลังโหลด…</p>`;
    try {
        const data = await api("/api/hr/leave-certificates/open", null, "GET");
        const leaves = data.leaves || [];
        back.querySelector("#sickCertCount").textContent = `${leaves.length} ใบ`;
        list.innerHTML = leaves.length ? leaves.map(l => `<article class="face-row">
            <div class="face-who"><b>${safeHtml(l.code)}</b> ${safeHtml(l.name)} <span class="face-badge is-todo">${safeHtml(HR_STATUS_META[l.status]?.label || l.status)}</span></div>
            <p class="profile-report-msg">ลาป่วย ${safeHtml(l.startDate)}${l.endDate !== l.startDate ? ` ถึง ${safeHtml(l.endDate)}` : ""} · ${safeHtml(l.days)} วัน</p>
            ${hrCanManageCore() ? `<div class="face-actions"><button type="button" class="ghost-button" onclick="attachLeaveCertificate('${safeHtml(l.id)}')">แนบแทนพนักงาน</button></div>` : ""}
          </article>`).join("") : `<p class="face-review-empty">ไม่มีใบลาป่วยที่รอใบรับรองแพทย์</p>`;
    } catch (error) {
        list.innerHTML = `<p class="face-review-empty">${safeHtml(error.message || "โหลดไม่สำเร็จ")}</p>`;
    }
}

// Step-1 approvers for staff who have no supervisor yet; any one of them may approve (Admin or Executive picks).
function renderHrFirstApprover() {
    const box = $("#hrFirstApprover");
    if (!box) return;
    box.hidden = !hrCanManageCore();
    if (box.hidden) return;
    const settings = state.hrSettings || {};
    const current = Array.isArray(settings.firstApproverIds) ? settings.firstApproverIds : [ settings.firstApproverId ].filter(Boolean);
    const people = (state.users || []).filter(user => user.status !== "Inactive" && user.name).sort((a, b) => String(a.code || "").localeCompare(String(b.code || "")));
    const chosen = current.map(id => people.find(user => user.id === id)).filter(Boolean);
    box.innerHTML = `<label><span>ผู้อนุมัติขั้นแรก · สำหรับพนักงานที่ยังไม่มีหัวหน้า (เลือกได้หลายคน ใครอนุมัติก่อนก็ได้)</span>
      <select id="hrFirstApproverSelect" multiple size="6">${people.map(user => `<option value="${safeHtml(user.id)}"${current.includes(user.id) ? " selected" : ""}>${safeHtml([ user.code, user.name ].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>
      <p class="muted">ตอนนี้: ${chosen.length ? chosen.map(user => safeHtml([ user.code, user.name ].filter(Boolean).join(" "))).join(", ") : "ไม่ตั้ง (ส่งให้ Admin และผู้บริหาร)"} · กด Ctrl/⌘ ค้างเพื่อเลือกหลายคน</p>
      <button type="button" class="primary-button" onclick="saveHrFirstApprover()">บันทึก</button>`;
}

async function saveHrFirstApprover() {
    const userIds = Array.from($("#hrFirstApproverSelect")?.selectedOptions || []).map(option => option.value);
    try {
        const data = await api("/api/hr/first-approver", { userIds });
        if (data?.settings) state.hrSettings = data.settings;
        renderHrFirstApprover();
        toast(data?.firstApprovers?.length ? `ตั้ง ${data.firstApprovers.map(user => user.name).join(", ")} เป็นผู้อนุมัติขั้นแรกแล้ว` : "ยกเลิกผู้อนุมัติขั้นแรกแล้ว");
    } catch (error) { toast(error.message || "บันทึกไม่สำเร็จ"); }
}

function renderHrApprovalQueue() {
    renderHrFirstApprover();
    const combined = [ ...(state.leaveRequests || []).map(req => ({
        ...req,
        kind: "leave"
    })), ...(state.otRequests || []).map(req => ({
        ...req,
        kind: "ot"
    })), ...(state.hrAttendanceCorrections || []).map(req => ({
        ...req,
        kind: "attendance"
    })) ].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const visible = combined.slice(0, 18);
    const isNewHr = window.scdNewItems ? window.scdNewItems("hr:" + newBadgeViewer(), combined.filter(req => [ "pendingLead", "pendingExecutive" ].includes(req.status)).map(req => req.kind + ":" + req.id)) : () => false;
    $("#hrApprovalQueue").innerHTML = visible.length ? visible.map(req => {
        const isLeave = req.kind === "leave";
        const isAttendance = req.kind === "attendance";
        const primary = isLeave ? hrLeaveTypeLabel(req.type) : isAttendance ? ({ checkIn: "ลืมลงเวลาเข้างาน", checkOut: "ลืมลงเวลาออกงาน", both: "ลืมลงเวลาเข้าและออก" }[req.missed] || "แก้ไขเวลาเข้างาน") : `OT ${req.requestedHours} ชม.`;
        const detail = isLeave ? `${req.startDate} ถึง ${req.endDate} · ${req.days} วัน · ${hrLeavePartText(req)}` : isAttendance ? `${req.targetDate} · เข้า ${req.requestedCheckIn || "ไม่แก้"} · ออก ${req.requestedCheckOut || "ไม่แก้"} · เหตุผล: ${req.reason || "-"}` : `${req.date} · ${req.startTime}-${req.endTime} · จ่ายจริง ${req.paidHours || 0}/${req.requestedHours} ชม.`;
        const canApprove = hrCanActOnRequest(req) && (isAttendance ? [ "pendingLead", "pendingExecutive" ].includes(req.status) : [ "pendingLead", "pendingExecutive", "approved", "done" ].includes(req.status));
        const canCancel = (currentWebUser()?.id === req.employeeId || hrCanManageCore()) && [ "pendingLead", "pendingExecutive", "approved" ].includes(req.status);
        return `\n      <article class="hr-request-row ${req.kind}">\n        <div class="hr-row-main">\n          <strong>${safeHtml(hrEmployeeName(req.employeeId))}${isNewHr(req.kind + ":" + req.id) ? window.scdNewBadge : ""}</strong>\n          <span>${safeHtml(primary)}</span>\n          <small>${safeHtml(detail)}${req.workRef ? ` · ${safeHtml(req.workRef)}` : ""}</small>\n          ${req.rejectionReason ? `<em>เหตุผลปฏิเสธ: ${safeHtml(req.rejectionReason)}</em>` : ""}\n          ${isLeave ? hrCertificateLine(req) : ""}\n        </div>\n        <div class="hr-row-status">${hrStatusPill(req.status)}</div>\n        <div class="hr-row-actions">\n          ${canApprove ? `<button type="button" onclick="approveHrRequest('${req.kind}','${req.id}')">${req.status === "approved" && req.kind === "ot" ? "บันทึกจริง" : req.status === "done" ? "ปิดรอบ" : "อนุมัติ"}</button>` : ""}\n          ${[ "pendingLead", "pendingExecutive" ].includes(req.status) ? `<button class="danger" type="button" onclick="rejectHrRequest('${req.kind}','${req.id}')">ไม่อนุมัติ</button>` : ""}\n          ${[ "pendingLead", "pendingExecutive", "approved" ].includes(req.status) ? `<button class="ghost" type="button" onclick="cancelHrRequest('${req.kind}','${req.id}')">ยกเลิก</button>` : ""}\n        </div>\n      </article>`;
    }).join("") : `<div class="empty-state compact">ยังไม่มีคำขอ HR</div>`;
    hrListMore("hrApprovalQueue");
}

// Phones show the first 5 items of a long HR list; this button shows the rest (CSS hides it on desktop).
function hrListMore(id) {
    const list = document.getElementById(id);
    if (!list) return;
    const total = list.querySelectorAll(":scope > article").length;
    let button = document.getElementById(id + "More");
    if (total <= 5) { button?.remove(); list.classList.remove("hr-list-all"); return; }
    if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.id = id + "More";
        button.className = "ghost-button hr-list-more";
        button.addEventListener("click", () => { list.classList.toggle("hr-list-all"); hrListMore(id); });
        list.after(button);
    }
    button.textContent = list.classList.contains("hr-list-all") ? "ย่อรายการ" : `ดูทั้งหมด (${total} รายการ)`;
}

function renderHrCalendar() {
    const approved = (state.leaveRequests || []).filter(req => [ "approved", "pendingLead", "pendingExecutive" ].includes(req.status)).slice(0, 10);
    $("#hrCalendarList").innerHTML = approved.length ? approved.map(req => `\n    <article class="hr-calendar-item ${HR_LEAVE_TYPES[req.type]?.tone || "blue"}">\n      <div><strong>${safeHtml(req.startDate)}${req.endDate !== req.startDate ? ` - ${safeHtml(req.endDate)}` : ""}</strong><span>${safeHtml(hrEmployeeName(req.employeeId))} · ${safeHtml(hrLeaveTypeLabel(req.type))}</span></div>\n      <b>${safeHtml(req.zone || "Operations")}</b>\n      ${hrStatusPill(req.status)}\n    </article>`).join("") : `<div class="empty-state compact">ยังไม่มีวันลาที่ต้องจัดกำลังคน</div>`;
}

function hrCanActOnRequest(req) {
    const viewer = currentWebUser();
    if (!viewer) return false;
    if (viewer.id === req.employeeId) return false;
    if ([ "Admin", "Executive" ].includes(viewer.role)) return true;
    const profile = state.hrEmployeeProfiles?.[req.employeeId] || {};
    return ["pendingLead", "approved", "done"].includes(req.status) && profile.supervisorId === viewer.id;
}

function renderHrNotifications() {
    const container = $("#hrNotificationList");
    if (!container) return;
    const notifications = state.hrNotifications || [];
    container.innerHTML = notifications.length ? notifications.map(item => `<article class="hr-request-row"><div class="hr-row-main"><strong>${safeHtml(item.title || "HR")}</strong><span>${safeHtml(item.body || "")}</span><small>${safeHtml(formatBangkok(item.createdAt) || "")}</small></div>${item.read ? `<div class="hr-row-status">อ่านแล้ว</div>` : `<div class="hr-row-status"><button class="ghost" type="button" onclick="markHrNotificationRead('${item.id}')">อ่านแล้ว</button></div>`}</article>`).join("") : `<div class="empty-state compact">ไม่มีการแจ้งเตือน HR</div>`;
    hrListMore("hrNotificationList");
}

async function markHrNotificationRead(id) {
    try { await api("/api/notifications/mark-read", { ids: [ id ] }); await loadHrData(); renderHrNotifications(); }
    catch (error) { toast(error.message || "อัปเดตการแจ้งเตือนไม่สำเร็จ"); }
}

function renderHrSettings() {
    const q = state.hrSettings.quotas;
    const r = state.hrSettings.otRates;
    $("#hrSettingsPanel").innerHTML = `\n    <div class="hr-policy-grid">\n      ${Object.entries(HR_LEAVE_TYPES).map(([type, meta]) => `\n        <article class="hr-policy ${meta.tone}">\n          <strong>${safeHtml(meta.th)} / ${safeHtml(meta.en)}</strong>\n          <span>โควตา ${safeHtml(q[type] || 0)} วัน</span>\n          <small>${safeHtml(meta.rule)}</small>\n        </article>`).join("")}\n    </div>\n    <div class="hr-rate-grid">\n      <article><span>OT วันปกติ</span><strong>x${r.normal}</strong></article>\n      <article><span>ทำงานวันหยุด</span><strong>x${r.holidayWork}</strong></article>\n      <article><span>OT วันหยุด</span><strong>x${r.holidayOt}</strong></article>\n    </div>\n    <p class="hr-note">OT ต้องผ่านอนุมัติ 2 ขั้น บันทึกชั่วโมงจริงได้ไม่เกินชั่วโมงที่อนุมัติ เงินเดือนยังเป็นร่างตรวจสอบ</p>`;
}

function hrCanManageCore() {
    return [ "Admin", "Executive" ].includes(currentWebUser()?.role);
}

// One readiness check: a short status line; long name lists stay folded.
function hrReadinessRow(check) {
    const ids = check.employeeIds || [];
    const names = ids.length ? `<details><summary>ดูรายชื่อ ${ids.length} คน</summary><p>${safeHtml(ids.map(hrEmployeeName).join(", "))}</p></details>` : "";
    let note = "";
    if (check.key === "supervisors" && check.coveredBy?.length) {
        note = ids.length ? `พนักงาน ${ids.length} คนที่ยังไม่มีหัวหน้าตรง ส่งคำขอไปที่ ${check.coveredBy.join(", ")} (ใครอนุมัติก่อนก็ได้)` : `ผู้อนุมัติขั้นแรก: ${check.coveredBy.join(", ")}`;
    } else if (check.key === "supervisors" && ids.length) {
        note = `พนักงาน ${ids.length} คนยังไม่มีหัวหน้าตรง ตั้งหัวหน้าในโปรไฟล์ หรือเลือกผู้อนุมัติขั้นแรกในหน้าอนุมัติ`;
    } else if (ids.length) {
        note = `ยังขาดอีก ${ids.length} คน`;
    }
    return `<article class="hr-request-row"><div><strong>${check.ok ? "✓" : "ต้องตั้งค่า ·"} ${safeHtml(check.label)}</strong>${note ? `<p>${safeHtml(note)}</p>` : ""}${names}</div></article>`;
}

function renderHrOperationsSetup() {
    let container = document.getElementById("hrOperationsSetup");
    if (!hrCanManageCore()) { container?.remove(); return; }
    if (!container) {
        container = document.createElement("section");
        container.id = "hrOperationsSetup";
        container.className = "hr-layout lower";
        document.getElementById("hrCoreSetup")?.after(container);
    }
    const policy = state.hrPolicy || {};
    const quotas = state.hrSettings.quotas || {};
    const rates = state.hrSettings.otRates || {};
    const workdays = policy.workdays || [0, 1, 2, 3, 4, 5, 6];
    const checks = state.hrReadiness?.checks || [];
    const money = value => value == null ? "ยังไม่คำนวณ" : Number(value).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    container.innerHTML = `
      <section class="card hr-request-card">
        <div class="card-head"><div><h2>นโยบายบริษัท</h2><p>${policy.calendarConfigured ? "บันทึกนโยบายแล้ว" : "ยังไม่ได้ยืนยันนโยบาย — ขณะนี้นับทุกวันเป็นวันทำงาน"}</p></div></div>
        <form onsubmit="saveHrCompanyPolicy(event)">
          <label>วันทำงาน</label><div class="hr-form-grid">${["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"].map((name, day) => `<label><input type="checkbox" name="hrWorkday" value="${day}" ${workdays.includes(day) ? "checked" : ""}>${name}</label>`).join("")}</div>
          <label>วันหยุดบริษัท (YYYY-MM-DD หนึ่งวันต่อบรรทัด)<textarea id="hrCompanyHolidays" rows="4">${safeHtml((policy.holidays || []).join("\n"))}</textarea></label>
          <div class="hr-form-grid">${Object.entries(HR_LEAVE_TYPES).map(([key, value]) => `<label>${safeHtml(value.th)} วัน/ปี<input id="hrQuota-${key}" type="number" min="0" max="366" step="0.5" required value="${safeHtml(quotas[key] ?? 0)}"></label>`).join("")}</div>
          <p class="hr-note">ลาอื่น ๆ โควตา 0 หมายถึงไม่จำกัดโควตา คำขอรออนุมัติจะสำรองวันลาไว้ และคืนเมื่อยกเลิก/ไม่อนุมัติ</p>
          <div class="hr-form-grid">${[["normal", "OT วันปกติ"], ["holidayWork", "ทำงานวันหยุด"], ["holidayOt", "OT วันหยุด"]].map(([key, label]) => `<label>${label} (เท่า)<input id="hrRate-${key}" type="number" min="0" max="10" step="0.01" required value="${safeHtml(rates[key] ?? 0)}"></label>`).join("")}
          <label>ฐานชั่วโมงรายเดือนสำหรับคำนวณ OT ร่าง<input id="hrMonthlyOtDivisor" type="number" min="1" max="744" step="0.01" value="${safeHtml(policy.monthlyOtHoursDivisor ?? "")}" placeholder="เว้นว่างจนกว่าบริษัทจะยืนยัน"></label></div>
          <button class="primary-button" type="submit">บันทึกนโยบายบริษัท</button>
        </form>
      </section>
      <section class="card hr-request-card">
        <div class="card-head"><div><h2>ตรวจความพร้อม HR</h2><p>เงินเดือนเป็นร่างตรวจสอบเท่านั้น ยังไม่เปิดจ่ายจริง</p></div></div>
        ${checks.map(hrReadinessRow).join("")}
        <h3>รอบเงินเดือนร่างล่าสุด</h3>
        ${(state.hrPayrollRuns || []).slice(0, 3).map(run => `<article><strong>${safeHtml(run.periodStart)} – ${safeHtml(run.periodEnd)}</strong><p>${safeHtml((run.warnings || ["ร่างเดิม ต้องสร้างใหม่เพื่อใช้การตรวจสอบล่าสุด"]).join(" · "))}</p>
          <div style="overflow:auto"><table class="hr-rep-tbl"><thead><tr><th>พนักงาน</th><th>OT ชม.</th><th>OT ร่าง</th><th>สุทธิร่าง</th></tr></thead><tbody>${(run.rows || []).map(row => `<tr><td>${safeHtml(hrEmployeeName(row.employeeId))}</td><td>${safeHtml(row.otHours)}</td><td>${safeHtml(money(row.otAmount))}</td><td>${safeHtml(money(row.netPay))}</td></tr>`).join("")}</tbody></table></div></article>`).join("") || '<p>ยังไม่มีรอบเงินเดือน</p>'}
        <h3>ประวัติการดำเนินการล่าสุด</h3>
        ${(state.hrAuditLogs || []).slice(0, 10).map(log => `<p>${safeHtml(formatBangkok(log.at))} · ${safeHtml(hrEmployeeName(log.actorId))} · ${safeHtml(log.action)} ${safeHtml(log.detail)} ${safeHtml(log.entityId)}</p>`).join("") || '<p>ยังไม่มีประวัติในระบบใหม่</p>'}
      </section>`;
}

async function saveHrCompanyPolicy(event) {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
        const quotas = Object.fromEntries(Object.keys(HR_LEAVE_TYPES).map(key => [key, document.getElementById("hrQuota-" + key).value]));
        const otRates = Object.fromEntries(["normal", "holidayWork", "holidayOt"].map(key => [key, document.getElementById("hrRate-" + key).value]));
        await api("/api/hr/policy", {
            workdays: Array.from(document.querySelectorAll('input[name="hrWorkday"]:checked'), input => Number(input.value)),
            holidays: document.getElementById("hrCompanyHolidays").value.split(/\r?\n/).map(day => day.trim()).filter(Boolean),
            quotas, otRates, monthlyOtHoursDivisor: document.getElementById("hrMonthlyOtDivisor").value
        });
        await renderHR();
        toast("บันทึกนโยบายบริษัทแล้ว เงินเดือนยังเป็นร่างตรวจสอบ");
    } catch (error) { toast(error.message || "บันทึกนโยบายไม่สำเร็จ"); }
    finally { if (button) button.disabled = false; }
}

function selectHrProfile(employeeId) {
    state.hrProfileEmployeeId = employeeId;
    renderHrCoreSetup();
}

function renderHrCoreSetup() {
    const container = $("#hrCoreSetup");
    if (!container) return;
    state.hrEditingLocationId = null;
    if (!hrCanManageCore()) {
        container.innerHTML = `<section class="card"><h2>ข้อมูล HR ส่วนกลาง</h2><p>โปรไฟล์พนักงานและจุดเช็กอินจัดการโดยผู้ดูแลระบบ</p></section>`;
        return;
    }
    const employees = hrEmployees();
    const employeeId = employees.some(user => user.id === state.hrProfileEmployeeId) ? state.hrProfileEmployeeId : employees[0]?.id || "";
    state.hrProfileEmployeeId = employeeId;
    const profile = state.hrEmployeeProfiles[employeeId] || {};
    const payroll = state.hrPayrollProfiles[employeeId] || {};
    const assignments = new Set(profile.assignedLocationIds || []);
    const locationRows = state.hrCheckInLocations.length ? state.hrCheckInLocations.map(location => `<article class="hr-calendar-item ${location.active === false ? "amber" : "green"}"><div><strong>${safeHtml(location.name)}</strong><span>${safeHtml(location.branch || "ไม่ระบุสาขา")} · ${safeHtml(location.latitude)}, ${safeHtml(location.longitude)} · รัศมี ${safeHtml(location.radiusMeters)} ม.${location.testOnly === true ? " · เฉพาะบัญชีทดสอบ" : ""}${hrLocationOnlyCodes(location).length ? " · เฉพาะ " + safeHtml(hrLocationOnlyCodes(location).join(", ")) : ""}</span></div><div><b>${location.active === false ? "ปิดใช้" : "ใช้งาน"}</b><button type="button" class="ghost-button" onclick="editHrCheckinLocation('${safeHtml(location.id)}')">แก้ไข</button><button type="button" class="ghost-button" onclick="toggleHrCheckinLocation('${safeHtml(location.id)}')">${location.active === false ? "เปิดใช้" : "ปิดใช้"}</button></div></article>`).join("") : `<p class="empty-state compact">ยังไม่มีจุดเช็กอิน — ระบบยังไม่บังคับรัศมี</p>`;
    container.innerHTML = `
      <section class="card hr-request-card">
        <div class="card-head"><div><h2>โปรไฟล์พนักงาน / Employee Profile</h2><p>ข้อมูลปฏิบัติงานสำหรับผูกหัวหน้างาน สาขา และจุดเช็กอิน</p></div></div>
        <label>พนักงาน<select onchange="selectHrProfile(this.value)">${employees.map(user => `<option value="${safeHtml(user.id)}" ${user.id === employeeId ? "selected" : ""}>${safeHtml(user.name)} · ${safeHtml(user.code || user.id)}</option>`).join("")}</select></label>
        <div class="hr-form-grid">
          <label>ชื่อเล่น<input id="hrProfileNickname" value="${safeHtml(profile.nickname || "")}"></label>
          <label>อีเมล<input id="hrProfileEmail" type="email" value="${safeHtml(profile.email || "")}"></label>
          <label>แผนก<input id="hrProfileDepartment" value="${safeHtml(profile.department || "")}" placeholder="เช่น Transport"></label>
          <label>ตำแหน่ง<input id="hrProfilePosition" value="${safeHtml(profile.position || "")}"></label>
          <label>ระดับพนักงาน<input id="hrProfileLevel" value="${safeHtml(profile.employeeLevel || "")}" placeholder="Employee / Supervisor"></label>
          <label>หัวหน้างาน<select id="hrProfileSupervisor"><option value="">ไม่ระบุ</option>${employees.filter(user => user.id !== employeeId).map(user => `<option value="${safeHtml(user.id)}" ${profile.supervisorId === user.id ? "selected" : ""}>${safeHtml(user.name)}</option>`).join("")}</select></label>
          <label>สาขา<input id="hrProfileBranch" value="${safeHtml(profile.branch || "")}" placeholder="เช่น WH3"></label>
          <label>วันเริ่มงาน<input id="hrProfileStartDate" type="date" value="${safeHtml(profile.startDate || "")}"></label>
          <label>ประเภทการจ้าง<input id="hrProfileEmploymentType" value="${safeHtml(profile.employmentType || "")}" placeholder="ประจำ / รายวัน"></label>
          <label>ผู้ติดต่อฉุกเฉิน<input id="hrProfileEmergencyName" value="${safeHtml(profile.emergencyContactName || "")}"></label>
          <label>เบอร์ผู้ติดต่อฉุกเฉิน<input id="hrProfileEmergencyPhone" inputmode="tel" value="${safeHtml(profile.emergencyContactPhone || "")}"></label>
          <label class="hr-span-2">ที่อยู่<textarea id="hrProfileAddress" rows="2">${safeHtml(profile.address || "")}</textarea></label>
        </div>
        <label>จุดเช็กอินที่อนุญาต<select id="hrProfileLocations" multiple size="${Math.min(4, Math.max(2, state.hrCheckInLocations.length || 2))}">${state.hrCheckInLocations.map(location => `<option value="${safeHtml(location.id)}" ${assignments.has(location.id) ? "selected" : ""}>${safeHtml(location.name)} (${safeHtml(location.radiusMeters)} ม.)</option>`).join("")}</select></label>
        <button type="button" class="primary-button" onclick="saveHrProfile()">บันทึกโปรไฟล์พนักงาน</button>
        <div class="hr-form-grid">
          <label>ฐานเงินเดือน<input id="hrPayrollBaseSalary" type="number" min="0" step="0.01" value="${safeHtml(payroll.baseSalary || "")}"></label>
          <label>ค่าเพิ่มประจำ<input id="hrPayrollAllowance" type="number" min="0" step="0.01" value="${safeHtml(payroll.fixedAllowance || "")}"></label>
          <label>รายการหักประจำ<input id="hrPayrollDeduction" type="number" min="0" step="0.01" value="${safeHtml(payroll.fixedDeduction || "")}"></label>
          <label>ธนาคาร<input id="hrPayrollBankName" value="${safeHtml(payroll.bankName || "")}"></label>
          <label>เลขบัญชี 4 ตัวท้าย<input id="hrPayrollBankLast4" inputmode="numeric" maxlength="4" value="${safeHtml(payroll.bankAccountLast4 || "")}"></label>
        </div>
        <button type="button" class="ghost-button" onclick="saveHrPayrollProfile()">บันทึกข้อมูลเงินเดือน</button>
      </section>
      <section class="card hr-request-card">
        <div class="card-head"><div><h2>จุดเช็กอิน / Check-in Locations</h2><p>กำหนดพิกัดและรัศมีที่พนักงานต้องอยู่ภายในก่อนเปิดใช้การบังคับ GPS</p></div></div>
        <div class="hr-form-grid">
          <label>ชื่อจุด<input id="hrLocationName" data-required placeholder="เช่น WH3"></label>
          <label>สาขา/หน่วยงาน<input id="hrLocationBranch" placeholder="เช่น สุวรรณภูมิ"></label>
          <label>Latitude<input id="hrLocationLatitude" data-required type="number" step="any" placeholder="13.6900"></label>
          <label>Longitude<input id="hrLocationLongitude" data-required type="number" step="any" placeholder="100.7501"></label>
          <label>รัศมี (เมตร)<input id="hrLocationRadius" data-required type="number" min="20" max="5000" value="${safeHtml(state.hrSettings.attendance?.defaultRadiusMeters || 200)}"></label>
          <label>เฉพาะพนักงาน (รหัส SCD คั่นด้วยจุลภาค)<input id="hrLocationOnlyCodes" placeholder="ว่างไว้ = ทุกคนใช้ได้ · เช่น SCD230"></label>
          <label class="hr-check-inline"><input id="hrLocationTestOnly" type="checkbox"> เฉพาะบัญชีทดสอบและแอดมิน (พนักงานจริงเช็กอินที่จุดนี้ไม่ได้)</label>
        </div>
        <button type="button" class="primary-button" onclick="saveHrCheckinLocation()">บันทึกจุดเช็กอิน</button>
        <div id="hrLocationList" class="hr-calendar-list">${locationRows}</div>
        <div class="hr-form-grid">
          <label>รัศมีเริ่มต้น (เมตร)<input id="hrAttendanceDefaultRadius" type="number" min="20" max="5000" value="${safeHtml(state.hrSettings.attendance?.defaultRadiusMeters || 200)}"></label>
          <label><span>บังคับ GPS ตามจุดที่กำหนด</span><select id="hrAttendanceEnforce"><option value="false" ${state.hrSettings.attendance?.enforceAssignedLocations ? "" : "selected"}>ยังไม่บังคับ</option><option value="true" ${state.hrSettings.attendance?.enforceAssignedLocations ? "selected" : ""}>บังคับเมื่ออยู่นอกจุด</option></select></label>
          <label><span>รูปหน้าตอนเช็คอิน/เช็คเอาท์</span><select id="hrAttendanceSelfie"><option value="true" ${state.hrSettings.attendance?.requireSelfie === false ? "" : "selected"}>บังคับถ่ายด้วยกล้องหน้า</option><option value="false" ${state.hrSettings.attendance?.requireSelfie === false ? "selected" : ""}>ไม่บังคับ</option></select></label>
        </div>
        <button type="button" class="ghost-button" onclick="saveHrAttendanceSettings()">บันทึกนโยบายเช็กอิน</button>
        ${hrShiftEditor()}
      </section>
      ${hrWorkAreaCard()}`;
    setTimeout(renderHrWorkAreaPreview, 0);
}

async function saveHrProfile() {
    try {
        const assignedLocationIds = [ ...$("#hrProfileLocations")?.selectedOptions || [] ].map(option => option.value);
        const data = await api("/api/hr/profile", {
            employeeId: state.hrProfileEmployeeId,
            nickname: $("#hrProfileNickname").value,
            email: $("#hrProfileEmail").value,
            department: $("#hrProfileDepartment").value,
            position: $("#hrProfilePosition").value,
            employeeLevel: $("#hrProfileLevel").value,
            supervisorId: $("#hrProfileSupervisor").value,
            branch: $("#hrProfileBranch").value,
            startDate: $("#hrProfileStartDate").value,
            employmentType: $("#hrProfileEmploymentType").value,
            emergencyContactName: $("#hrProfileEmergencyName").value,
            emergencyContactPhone: $("#hrProfileEmergencyPhone").value,
            address: $("#hrProfileAddress").value,
            assignedLocationIds
        });
        state.hrEmployeeProfiles = data.employeeProfiles || state.hrEmployeeProfiles;
        await renderHR();
        toast("บันทึกโปรไฟล์พนักงานแล้ว");
    } catch (error) { toast(error.message || "บันทึกโปรไฟล์ไม่สำเร็จ"); }
}

async function saveHrPayrollProfile() {
    try {
        const data = await api("/api/hr/payroll-profile", { actorId: currentWebUser()?.id || "", employeeId: state.hrProfileEmployeeId, baseSalary: $("#hrPayrollBaseSalary").value, fixedAllowance: $("#hrPayrollAllowance").value, fixedDeduction: $("#hrPayrollDeduction").value, bankName: $("#hrPayrollBankName").value, bankAccountLast4: $("#hrPayrollBankLast4").value });
        state.hrPayrollProfiles = data.payrollProfiles || state.hrPayrollProfiles;
        renderHrCoreSetup();
        toast("บันทึกข้อมูลเงินเดือนแล้ว");
    } catch (error) { toast(error.message || "บันทึกข้อมูลเงินเดือนไม่สำเร็จ"); }
}

// Employee codes of a personal check-in site (stored as user ids).
function hrLocationOnlyCodes(location) {
    return (location?.onlyEmployeeIds || []).map(id => (state.users || []).find(user => user.id === id)?.code || id);
}

async function saveHrCheckinLocation() {
    try {
        const data = await api("/api/hr/checkin-location", {
            id: state.hrEditingLocationId || undefined,
            active: state.hrCheckInLocations.find(item => item.id === state.hrEditingLocationId)?.active !== false,
            name: $("#hrLocationName").value,
            branch: $("#hrLocationBranch").value,
            latitude: $("#hrLocationLatitude").value,
            longitude: $("#hrLocationLongitude").value,
            radiusMeters: $("#hrLocationRadius").value,
            testOnly: Boolean($("#hrLocationTestOnly")?.checked),
            onlyEmployeeCodes: $("#hrLocationOnlyCodes")?.value || ""
        });
        state.hrCheckInLocations = data.checkInLocations || state.hrCheckInLocations;
        renderHrCoreSetup();
        state.hrEditingLocationId = null;
        await loadHrData();
        renderHrOperationsSetup();
        toast("บันทึกจุดเช็กอินแล้ว");
    } catch (error) { toast(error.message || "เพิ่มจุดเช็กอินไม่สำเร็จ"); }
}

function editHrCheckinLocation(id) {
    const location = state.hrCheckInLocations.find(item => item.id === id);
    if (!location) return;
    state.hrEditingLocationId = id;
    $("#hrLocationName").value = location.name;
    $("#hrLocationBranch").value = location.branch || "";
    $("#hrLocationLatitude").value = location.latitude;
    $("#hrLocationLongitude").value = location.longitude;
    $("#hrLocationRadius").value = location.radiusMeters;
    if ($("#hrLocationTestOnly")) $("#hrLocationTestOnly").checked = location.testOnly === true;
    if ($("#hrLocationOnlyCodes")) $("#hrLocationOnlyCodes").value = hrLocationOnlyCodes(location).join(", ");
    $("#hrLocationName").focus();
}

async function toggleHrCheckinLocation(id) {
    const location = state.hrCheckInLocations.find(item => item.id === id);
    if (!location) return;
    try {
        await api("/api/hr/checkin-location", { ...location, active: location.active === false });
        await renderHR();
    } catch (error) { toast(error.message || "เปลี่ยนสถานะจุดลงเวลาไม่สำเร็จ"); }
}

// Work shifts: staff must pick one at check-in once at least one is active.
function hrShiftRow(shift = {}) {
    const id = safeHtml(shift.id || "");
    return `<div class="hr-shift-row" data-shift-id="${id}">
        <label>ทีม<input class="hr-shift-team" maxlength="40" placeholder="เช่น WH" value="${safeHtml(shift.team || "")}"></label>
        <label>ชื่อกะ<input class="hr-shift-name" data-required maxlength="60" placeholder="เช่น กะเช้า" value="${safeHtml(shift.name || "")}"></label>
        <label>เวลาเข้า<input class="hr-shift-start" data-required type="time" value="${safeHtml(shift.start || "")}"></label>
        <label>เวลาออก<input class="hr-shift-end" data-required type="time" value="${safeHtml(shift.end || "")}"></label>
        <label class="hr-shift-active"><input type="checkbox" class="hr-shift-on" ${shift.active === false ? "" : "checked"}> ใช้งาน</label>
        <button type="button" class="ghost-button" onclick="this.closest('.hr-shift-row').remove()" aria-label="ลบกะนี้">ลบ</button>
      </div>`;
}

const HR_SHIFT_EDITOR_HEAD = `<div class="hr-shift-head" aria-hidden="true"><span>ทีม</span><span>ชื่อกะ</span><span>เวลาเข้า</span><span>เวลาออก</span><span></span><span></span></div>`;

function hrShiftEditor() {
    const shifts = state.hrSettings?.attendance?.shifts || [];
    return `<div class="hr-shift-editor">
        <h4>กะทำงาน</h4>
        <p class="hint">เมื่อมีกะที่เปิดใช้งานอย่างน้อย 1 กะ พนักงานทุกคนยกเว้นคนขับต้องเลือกกะก่อนเช็คอิน · กะที่เวลาออกน้อยกว่าเวลาเข้าคือกะข้ามคืน (เช่น 19:00–07:00) · หน้าเช็คอินจัดกลุ่มกะตามช่อง "ทีม"</p>
        ${shifts.length ? HR_SHIFT_EDITOR_HEAD : ""}
        <div id="hrShiftRows">${shifts.map(hrShiftRow).join("") || `<p class="empty-state compact" id="hrShiftEmpty">ยังไม่มีกะ — ตอนนี้เช็คอินได้โดยไม่ต้องเลือกกะ</p>`}</div>
        <div class="hr-shift-actions">
          <button type="button" class="ghost-button" onclick="addHrShiftRow()">+ เพิ่มกะ</button>
          <button type="button" class="primary-button" onclick="saveHrShifts()">บันทึกกะทำงาน</button>
        </div>
      </div>`;
}

function addHrShiftRow() {
    $("#hrShiftEmpty")?.remove();
    if (!$(".hr-shift-head")) $("#hrShiftRows")?.insertAdjacentHTML("beforebegin", HR_SHIFT_EDITOR_HEAD);
    $("#hrShiftRows")?.insertAdjacentHTML("beforeend", hrShiftRow({}));
    $("#hrShiftRows .hr-shift-row:last-child .hr-shift-name")?.focus();
}

async function saveHrShifts() {
    const shifts = [ ...document.querySelectorAll("#hrShiftRows .hr-shift-row") ].map(row => ({
        id: row.dataset.shiftId || "",
        team: row.querySelector(".hr-shift-team").value.trim(),
        name: row.querySelector(".hr-shift-name").value.trim(),
        start: row.querySelector(".hr-shift-start").value,
        end: row.querySelector(".hr-shift-end").value,
        active: row.querySelector(".hr-shift-on").checked
    }));
    try {
        const data = await api("/api/hr/attendance-shifts", { actorId: currentWebUser()?.id || "", shifts });
        state.hrSettings = data.settings || state.hrSettings;
        await renderHR();
        toast(shifts.length ? `บันทึกกะทำงาน ${shifts.length} กะแล้ว` : "ลบกะทั้งหมดแล้ว เช็คอินได้โดยไม่ต้องเลือกกะ");
    } catch (error) { toast(error.message || "บันทึกกะทำงานไม่สำเร็จ"); }
}

// Work-area geofence (Suvarnabhumi): staff who are not drivers must stay inside
// between check-in and check-out; HR is told in-app. On by default; an Admin can turn it off.
function hrWorkAreaCard() {
    const w = state.hrWorkArea || state.hrSettings.attendance?.workArea || {};
    const num = (value, fallback) => Number.isFinite(Number(value)) && value !== "" && value != null ? Number(value) : fallback;
    const polygon = Array.isArray(w.polygon) ? w.polygon.map(pt => `${pt[0]}, ${pt[1]}`).join("\n") : "";
    return `
      <section class="card hr-request-card" id="hrWorkAreaCard">
        <div class="card-head"><div><h2>พื้นที่ทำงาน / Work Area (Geofence)</h2><p>พนักงานที่ไม่ใช่คนขับต้องอยู่ในพื้นที่นี้ระหว่างเช็คอิน–เช็คเอาต์ ถ้าออกนอกพื้นที่ ระบบแจ้ง Admin/ผู้บริหาร และหัวหน้าขั้นที่ 1 ในแอป · ไม่ตรวจนอกเวลางานและไม่ตรวจคนขับ (PDPA)</p></div></div>
        <div class="hr-form-grid">
          <label><span>สถานะ</span><select id="hrWorkAreaEnabled"><option value="false" ${w.enabled === false ? "selected" : ""}>ปิด</option><option value="true" ${w.enabled === false ? "" : "selected"}>เปิดใช้</option></select></label>
          <label>ชื่อพื้นที่<input id="hrWorkAreaName" value="${safeHtml(w.name || "สนามบินสุวรรณภูมิ")}"></label>
          <label>ระยะเผื่อ GPS (เมตร)<input id="hrWorkAreaMargin" type="number" min="0" max="2000" value="${safeHtml(num(w.marginMeters, 150))}"></label>
          <label>อยู่นอกพื้นที่นานกี่นาทีจึงแจ้ง<input id="hrWorkAreaOutside" type="number" min="5" max="240" value="${safeHtml(num(w.outsideMinutes, 15))}"></label>
          <label>เลยเวลาเลิกงานกี่นาทีจึงแจ้ง "อาจลืมเช็คเอาต์"<input id="hrWorkAreaAfterShift" type="number" min="15" max="600" value="${safeHtml(num(w.afterShiftMinutes, 60))}"></label>
        </div>
        <label class="hr-work-area-points">ขอบเขต (ละติจูด, ลองจิจูด บรรทัดละจุด · ว่างไว้ = ขอบเขตสนามบินสุวรรณภูมิจาก OpenStreetMap)<textarea id="hrWorkAreaPolygon" rows="5" placeholder="13.65432, 100.7221">${safeHtml(polygon)}</textarea></label>
        <div id="hrWorkAreaMap" class="hr-work-area-map" aria-label="แผนที่ขอบเขตพื้นที่ทำงาน"></div>
        <div class="hr-work-area-actions">
          <button type="button" class="primary-button" onclick="saveHrWorkArea()">บันทึกพื้นที่ทำงาน</button>
          <button type="button" class="ghost-button" onclick="saveHrWorkArea(true)">คืนค่าขอบเขตสนามบิน</button>
        </div>
      </section>`;
}

function hrWorkAreaPolygonInput() {
    const text = String($("#hrWorkAreaPolygon")?.value || "").trim();
    if (!text) return "default";
    return text.split(/\n+/).map(line => line.trim()).filter(Boolean).map(line => line.split(/[\s,]+/).filter(Boolean).slice(0, 2).map(Number));
}

function renderHrWorkAreaPreview() {
    const box = $("#hrWorkAreaMap");
    if (!box || !window.OsmMap?.available()) { if (box) box.hidden = true; return; }
    const polygon = hrWorkAreaPolygonInput();
    const ring = Array.isArray(polygon) && polygon.length >= 3 ? polygon : state.hrWorkArea?.polygon || [];
    window.OsmMap.show(box, { areas: ring.length >= 3 ? [ { polygon: ring, color: "#2563eb" } ] : [] });
}

async function saveHrWorkArea(resetPolygon = false) {
    try {
        const data = await api("/api/hr/work-area", {
            enabled: $("#hrWorkAreaEnabled")?.value === "true",
            name: $("#hrWorkAreaName")?.value || "",
            marginMeters: $("#hrWorkAreaMargin")?.value,
            outsideMinutes: $("#hrWorkAreaOutside")?.value,
            afterShiftMinutes: $("#hrWorkAreaAfterShift")?.value,
            polygon: resetPolygon ? "default" : hrWorkAreaPolygonInput()
        });
        state.hrSettings = data.settings || state.hrSettings;
        state.hrWorkArea = data.workArea || state.hrWorkArea;
        await renderHR();
        toast("บันทึกพื้นที่ทำงานแล้ว");
    } catch (error) { toast(error.message || "บันทึกพื้นที่ทำงานไม่สำเร็จ"); }
}

async function saveHrAttendanceSettings() {
    try {
        const data = await api("/api/hr/attendance-settings", { actorId: currentWebUser()?.id || "", defaultRadiusMeters: $("#hrAttendanceDefaultRadius").value, enforceAssignedLocations: $("#hrAttendanceEnforce").value === "true", requireSelfie: $("#hrAttendanceSelfie") ? $("#hrAttendanceSelfie").value !== "false" : undefined });
        state.hrSettings = data.settings || state.hrSettings;
        await renderHR();
        toast("บันทึกนโยบายเช็กอินแล้ว");
    } catch (error) { toast(error.message || "บันทึกนโยบายเช็กอินไม่สำเร็จ"); }
}

// The HR page stacked requests, settings, absences and a full report (16,600px).
// Its sections are tabs now; sections that are created later get their tab when they appear.
function hrPaneOf(el) {
    if (el.id === "hrReportBox") return "report";
    if (el.id === "hrAbsenceCard") return "absence";
    if (el.id === "hrCoreSetup" || el.id === "hrOperationsSetup") return "setup";
    if (el.matches(".hr-layout, .hr-queue-card")) return "requests";
    return null;
}

function applyHrTab() {
    const view = $("#view-hr");
    const bar = $("#hrTabs");
    if (!view || !bar) return;
    const panes = [ ...view.children ].map(el => [ el, hrPaneOf(el) ]).filter(([, pane]) => pane);
    const available = new Set(panes.map(([, pane]) => pane));
    if (!available.has(state.hrTab)) state.hrTab = "requests";
    panes.forEach(([el, pane]) => el.classList.toggle("staff-pane-off", pane !== state.hrTab));
    bar.querySelectorAll("[data-hr-tab]").forEach(tab => {
        tab.hidden = !available.has(tab.dataset.hrTab);
        const on = tab.dataset.hrTab === state.hrTab;
        tab.classList.toggle("active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
    });
}

function ensureHrTabs() {
    const view = $("#view-hr");
    if (!view || view.dataset.hrTabsReady) return;
    view.dataset.hrTabsReady = "1";
    new MutationObserver(applyHrTab).observe(view, { childList: true });
    $("#hrTabs")?.addEventListener("click", event => {
        const tab = event.target.closest("[data-hr-tab]");
        if (!tab) return;
        state.hrTab = tab.dataset.hrTab;
        applyHrTab();
    });
}

async function renderHR() {
    ensureHrTabs();
    applyHrTab();
    if (!$("#hrKpiGrid")) return;
    try {
        await loadHrData();
    } catch (error) {
        toast("โหลดข้อมูล HR ไม่สำเร็จ / HR data unavailable");
        return;
    }
    hrSeedRequests();
    updateHrEmployeeSelects();
    switchHrForm(state.hrFormMode);
    renderHrKpis();
    renderHrApprovalQueue();
    renderHrCalendar();
    renderHrSettings();
    renderHrCoreSetup();
    renderHrOperationsSetup();
    loadHrAbsences();
    renderHrNotifications();
    renderHrReport();
    if (window.lucide) window.lucide.createIcons();
}

// No-show without leave: settings for Admin/Executive, and the history with confirm/excuse for supervisors.
const HR_ABSENCE_STATUS = { pendingReview: "รอหัวหน้ายืนยัน", violation: "ยืนยันขาดงาน", excused: "ยกเว้นแล้ว" };
async function loadHrAbsences() {
    try {
        const data = await api("/api/hr/absences", null, "GET");
        state.hrAbsences = data.absences || [];
        state.hrAbsenceSettings = data.settings || {};
        state.hrAbsenceRoles = data.roles || [];
    } catch (error) { state.hrAbsences = []; }
    renderHrAbsenceCard();
}

function renderHrAbsenceCard() {
    let box = document.getElementById("hrAbsenceCard");
    const rows = state.hrAbsences || [];
    const manage = hrCanManageCore();
    if (!manage && !rows.length) { box?.remove(); return; }
    if (!box) {
        box = document.createElement("section");
        box.id = "hrAbsenceCard";
        box.className = "hr-layout lower";
        const after = document.getElementById("hrOperationsSetup") || document.getElementById("hrCoreSetup");
        if (!after) return;
        after.after(box);
    }
    const config = state.hrAbsenceSettings || {};
    const open = rows.filter(row => row.status === "pendingReview");
    const settingsHtml = manage ? `<form onsubmit="saveHrAbsenceSettings(event)" class="hr-form">
        <label><input type="checkbox" id="hrAbsenceOn" ${config.enabled ? "checked" : ""}> เปิดตรวจขาดงานไม่แจ้ง (ตรวจเช้าวันถัดไป 08:00)</label>
        <label>เริ่มนับตั้งแต่วันที่<input type="date" id="hrAbsenceStart" data-required data-required-if="hrAbsenceOn" value="${safeHtml(config.startDate || "")}"></label>
        <p class="hr-note">ใช้กับพนักงานที่ยังเปิดบัญชีอยู่ ยกเว้น Admin, ผู้บริหาร และบัญชีทดสอบ SIT · ระบบดูเฉพาะวันทำงานตามนโยบายบริษัท · ${config.checkedThrough ? `ตรวจแล้วถึง ${safeHtml(config.checkedThrough)}` : "ยังไม่เคยตรวจ"}</p>
        <button class="primary-button" type="submit">บันทึก</button>
      </form>` : "";
    const list = rows.slice(0, 200).map(row => `<article class="hr-request-row"><div>
        <strong>${safeHtml([ row.code, row.name ].filter(Boolean).join(" "))} · ${safeHtml(row.date)}</strong>
        <p>${safeHtml(HR_ABSENCE_STATUS[row.status] || row.status)}${row.explanation ? ` · พนักงานชี้แจง: ${safeHtml(row.explanation)}` : ""}${row.decisionNote ? ` · หัวหน้า: ${safeHtml(row.decisionNote)}` : ""}</p>
      </div>${row.canDecide ? `<div class="face-actions"><button type="button" class="ghost-button" onclick="decideHrAbsence('${safeHtml(row.id)}','excused')">ยกเว้น</button><button type="button" class="primary-button" onclick="decideHrAbsence('${safeHtml(row.id)}','violation')">ยืนยันขาดงาน</button></div>` : ""}</article>`).join("");
    box.innerHTML = `<section class="card hr-request-card">
      <div class="card-head"><div><h2>ขาดงานไม่แจ้ง</h2><p>ไม่เช็คอินและไม่มีใบลา/คำขอแก้เวลา · แจ้งพนักงานและหัวหน้า · หัวหน้ายืนยันหรือยกเว้น · เก็บประวัติทุกรายการ</p></div></div>
      ${settingsHtml}
      <h3>${open.length ? `รอหัวหน้ายืนยัน ${open.length} รายการ` : "ประวัติ"}</h3>
      ${list || "<p>ยังไม่มีรายการ</p>"}
    </section>`;
}

async function saveHrAbsenceSettings(event) {
    event?.preventDefault();
    try {
        const data = await api("/api/hr/absence-settings", { enabled: !!$("#hrAbsenceOn")?.checked, startDate: $("#hrAbsenceStart")?.value || "", roles: state.hrAbsenceSettings?.roles });
        state.hrAbsenceSettings = data.settings;
        state.hrAbsences = data.absences || state.hrAbsences;
        renderHrAbsenceCard();
        toast(data.settings?.enabled ? `เปิดตรวจขาดงานแล้ว เริ่มนับ ${data.settings.startDate}` : "ปิดตรวจขาดงานแล้ว");
    } catch (error) { toast(error.message || "บันทึกไม่สำเร็จ"); }
}

async function decideHrAbsence(id, action) {
    const note = await scdPrompt({ required: action === "excused", title: action === "excused" ? "ยกเว้นการขาดงาน" : "ยืนยันขาดงานไม่แจ้ง", label: action === "excused" ? "เหตุผลที่ยกเว้น" : "บันทึกเพิ่มเติม (ไม่บังคับ)", value: "" });
    if (note === null || note === undefined) return;
    try {
        const data = await api("/api/hr/absence-action", { id, action, note });
        state.hrAbsences = data.absences || state.hrAbsences;
        renderHrAbsenceCard();
        toast(action === "excused" ? "ยกเว้นแล้ว แจ้งพนักงานแล้ว" : "บันทึกขาดงานแล้ว แจ้งพนักงานแล้ว");
    } catch (error) { toast(error.message || "บันทึกไม่สำเร็จ"); }
}


/* ══════════ รายงาน HR : ตัวกรอง + ส่งออกไฟล์ ══════════ */
var hrReportFilter = { from: "", to: "", dept: "", type: "all", employees: [], preset: "month" };

function hrDeptOf(emp) {
    var p = (state.hrProfiles || {})[emp.id] || {};
    return p.department || emp.department || emp.zone || hrRoleDept(emp.role);
}

function hrRoleDept(role) {
    if (role === "Driver" || role === "Team_Transport") return "ขนส่ง";
    if (role === "WH_Staff" || role === "WH3_TeamLeader") return "คลังสินค้า WH3";
    if (role === "Terminal") return "Terminal";
    if (role === "Billing" || role === "CS" || role === "Admin") return "ธุรการ";
    return "อื่น ๆ";
}

function hrDeptList() {
    var set = {};
    hrEmployees().forEach(function (e) { set[hrDeptOf(e)] = 1; });
    return Object.keys(set).sort();
}

function hrPresetRange(preset) {
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var fmt = function (d) { return d.toISOString().slice(0, 10); };
    if (preset === "week") {
        var day = (now.getDay() + 6) % 7;
        var s = new Date(now); s.setDate(now.getDate() - day);
        return { from: fmt(s), to: fmt(now) };
    }
    if (preset === "lastmonth") return { from: fmt(new Date(y, m - 1, 1)), to: fmt(new Date(y, m, 0)) };
    if (preset === "quarter") { var q = Math.floor(m / 3) * 3; return { from: fmt(new Date(y, q, 1)), to: fmt(new Date(y, q + 3, 0)) }; }
    if (preset === "year") return { from: fmt(new Date(y, 0, 1)), to: fmt(new Date(y, 11, 31)) };
    return { from: fmt(new Date(y, m, 1)), to: fmt(new Date(y, m + 1, 0)) };
}

function hrSetPreset(preset) {
    hrReportFilter.preset = preset;
    if (preset !== "custom") {
        var r = hrPresetRange(preset);
        hrReportFilter.from = r.from;
        hrReportFilter.to = r.to;
    }
    renderHrReport();
}

function hrReportApply() {
    hrReportFilter.from = document.getElementById("hrRepFrom")?.value || "";
    hrReportFilter.to = document.getElementById("hrRepTo")?.value || "";
    hrReportFilter.dept = document.getElementById("hrRepDept")?.value || "";
    hrReportFilter.type = document.getElementById("hrRepType")?.value || "all";
    hrReportFilter.preset = "custom";
    renderHrReport();
}

function hrReportAddEmp() {
    var sel = document.getElementById("hrRepEmp");
    var id = sel?.value;
    if (!id) return;
    if (!hrReportFilter.employees.includes(id)) hrReportFilter.employees.push(id);
    renderHrReport();
}

function hrReportDelEmp(id) {
    hrReportFilter.employees = hrReportFilter.employees.filter(function (x) { return x !== id; });
    renderHrReport();
}

function hrReportClear() {
    hrReportFilter = { from: "", to: "", dept: "", type: "all", employees: [], preset: "month" };
    hrSetPreset("month");
}

function hrInRange(dateStr) {
    if (!dateStr) return false;
    var d = String(dateStr).slice(0, 10);
    if (hrReportFilter.from && d < hrReportFilter.from) return false;
    if (hrReportFilter.to && d > hrReportFilter.to) return false;
    return true;
}

function hrReportEmployees() {
    return hrEmployees().filter(function (e) {
        if (!hrCanManageCore() && e.id !== currentWebUser()?.id && !(state.hrEmployeeProfiles || {})[e.id]) return false;
        if (hrReportFilter.dept && hrDeptOf(e) !== hrReportFilter.dept) return false;
        if (hrReportFilter.employees.length && !hrReportFilter.employees.includes(e.id)) return false;
        return true;
    });
}

function hrReportRows() {
    hrSeedRequests();
    var emps = hrReportEmployees();
    var wantLeave = hrReportFilter.type === "all" || hrReportFilter.type === "leave";
    var wantOt = hrReportFilter.type === "all" || hrReportFilter.type === "ot";
    return emps.map(function (e) {
        var leaves = wantLeave ? (state.leaveRequests || []).filter(function (r) {
            return r.employeeId === e.id && r.status === "approved" && r.startDate <= hrReportFilter.to && r.endDate >= hrReportFilter.from;
        }) : [];
        var ots = wantOt ? (state.otRequests || []).filter(function (r) {
            return r.employeeId === e.id && ["closed", "done"].includes(r.status) && hrInRange(r.date);
        }) : [];
        var byType = function (t) { return leaves.filter(function (r) { return r.type === t; }).reduce(function (s, r) { return s + hrLeaveDaysInReport(r); }, 0); };
        var otHours = ots.reduce(function (s, r) { return s + Number(r.paidHours ?? 0); }, 0);
        var salary = Number(((state.hrPayrollProfiles || {})[e.id] || {}).baseSalary);
        var divisor = Number(state.hrPolicy?.monthlyOtHoursDivisor);
        var costKnown = Number.isFinite(salary) && divisor > 0 && ots.every(function (r) { return Number.isFinite(Number(r.rate)); });
        var otPay = !ots.length ? 0 : costKnown ? Math.round(ots.reduce(function (sum, r) { return sum + Number(r.paidHours ?? 0) * Number(r.rate) * salary / divisor; }, 0) * 100) / 100 : null;
        var attend = new Set((state.attendanceAll || []).filter(function (a) { return a.userId === e.id && !a.isSimulation && hrInRange(a.date); }).map(function (a) { return a.date; })).size;
        return {
            id: e.id, name: e.name, dept: hrDeptOf(e),
            workDays: attend,
            sick: byType("sick"), personal: byType("personal"), vacation: byType("vacation"),
            otHours: Math.round(otHours * 10) / 10,
            otPay: otPay
        };
    });
}

function hrLeaveDaysInReport(request) {
    var entries = request.dayEntries;
    if (!entries) {
        entries = [];
        var start = Date.parse(request.startDate + "T00:00:00Z");
        var end = Date.parse((request.endDate || request.startDate) + "T00:00:00Z");
        for (var at = start; at <= end && at - start <= 366 * 86400000; at += 86400000) entries.push({ day: new Date(at).toISOString().slice(0, 10), amount: request.part && request.part !== "full" ? 0.5 : 1 });
    }
    return entries.filter(function (entry) { return hrInRange(entry.day); }).reduce(function (sum, entry) { return sum + entry.amount; }, 0);
}

function hrBkkTime(iso) {
    var t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "";
    var d = new Date(t + 7 * 3600000);
    return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
}

function hrTimesheetRows() {
    var emps = {};
    hrReportEmployees().forEach(function (e) { emps[e.id] = e; });
    return (state.attendanceAll || []).filter(function (a) {
        return !a.isSimulation && emps[a.userId] && hrInRange(a.date);
    }).map(function (a) {
        var e = emps[a.userId];
        var start = Date.parse(a.checkInTime || ""), end = Date.parse(a.checkOutTime || "");
        var hours = Number.isFinite(start) && Number.isFinite(end) && end >= start ? Math.round((end - start) / 36000) / 100 : null;
        var note = !Number.isFinite(start) ? "ไม่มีเวลาเข้า" : !Number.isFinite(end) ? (a.missingCheckOut ? "ไม่ได้เช็คเอาต์ (ปิดโดยระบบ)" : "ยังไม่ลงเวลาออก")
            : hours !== null && hours < 0.1 ? "เข้า-ออกทันที (ตรวจสอบ)" : hours !== null && hours > 16 ? "เกิน 16 ชม. (ตรวจสอบ)" : "";
        var shift = a.shiftName ? "กะ " + a.shiftName + " " + a.shiftStart + "–" + a.shiftEnd + (a.shiftLateMinutes > 0 ? " · สาย " + a.shiftLateMinutes + " นาที" : "") : "";
        note = [shift, note].filter(Boolean).join(" · ");
        return {
            date: String(a.date || "").slice(0, 10), code: e.code || "", name: e.name || a.userName || "", dept: hrDeptOf(e),
            location: a.checkInLocationName || "", checkIn: hrBkkTime(a.checkInTime), checkOut: hrBkkTime(a.checkOutTime),
            hours: hours, note: note
        };
    }).sort(function (x, y) { return x.date.localeCompare(y.date) || x.code.localeCompare(y.code) || x.checkIn.localeCompare(y.checkIn); });
}

var HR_TIMESHEET_HEAD = ["วันที่", "รหัส", "พนักงาน", "แผนก", "จุดลงเวลา", "เวลาเข้า", "เวลาออก", "ชม.ทำงาน", "หมายเหตุ"];

function hrTimesheetCells(r) {
    return [r.date, r.code, r.name, r.dept, r.location, r.checkIn, r.checkOut, r.hours === null ? "" : r.hours.toFixed(2), r.note];
}

function hrTimesheetSection(sheet) {
    var people = new Set(sheet.map(function (r) { return r.code || r.name; })).size;
    var done = sheet.filter(function (r) { return r.hours !== null; });
    var counted = done.filter(function (r) { return r.hours >= 0.1; });
    var total = counted.reduce(function (s, r) { return s + r.hours; }, 0);
    var open = sheet.length - done.length;
    var kpi = '<div class="hr-rep-kpi">' +
        '<div><span>ครั้งที่ลงเวลา</span><b>' + sheet.length + '</b><em>' + people + ' คน</em></div>' +
        '<div><span>ลงเวลาออกครบ</span><b>' + done.length + '</b><em>ยังไม่ลงเวลาออก ' + open + '</em></div>' +
        '<div><span>ชั่วโมงทำงานรวม</span><b>' + (Math.round(total * 10) / 10) + '</b><em>เฉพาะรายการที่ออกครบ</em></div>' +
        '<div><span>เฉลี่ยต่อครั้ง</span><b>' + (counted.length ? (total / counted.length).toFixed(2) : "-") + '</b><em>ไม่นับรายการเข้า-ออกทันที</em></div>' +
      '</div>';
    if (!sheet.length) return kpi + '<div class="empty-state compact"><p>ไม่พบการลงเวลาในช่วงที่เลือก</p></div>';
    return kpi + '<div class="hr-rep-tblwrap"><table class="hr-rep-tbl" style="white-space:nowrap"><thead><tr>' +
        HR_TIMESHEET_HEAD.map(function (h) { return '<th>' + safeHtml(h) + '</th>'; }).join("") + '</tr></thead><tbody>' +
        sheet.map(function (r) {
            return '<tr>' + hrTimesheetCells(r).map(function (c, i) {
                return '<td>' + (i === 8 && c ? '<b>' + safeHtml(c) + '</b>' : safeHtml(c)) + '</td>';
            }).join("") + '</tr>';
        }).join("") + '</tbody></table></div>';
}

// Shift choices per person: which shift each person picked at check-in, most often first.
// Used to find each person's real team before shifts are tied to teams.
function hrShiftSummaryRows() {
    var emps = {};
    hrReportEmployees().forEach(function (e) { emps[e.id] = e; });
    var by = {};
    (state.attendanceAll || []).forEach(function (a) {
        if (a.isSimulation || !emps[a.userId] || !hrInRange(a.date)) return;
        var p = by[a.userId] || (by[a.userId] = { e: emps[a.userId], total: 0, noShift: 0, late: 0, lateMin: 0, shifts: {} });
        p.total++;
        if (!a.shiftName) { p.noShift++; return; }
        var key = a.shiftName + " " + a.shiftStart + "–" + a.shiftEnd;
        p.shifts[key] = (p.shifts[key] || 0) + 1;
        if (a.shiftLateMinutes > 0) { p.late++; p.lateMin += a.shiftLateMinutes; }
    });
    return Object.keys(by).map(function (id) {
        var p = by[id], list = Object.keys(p.shifts).map(function (k) { return [k, p.shifts[k]]; }).sort(function (x, y) { return y[1] - x[1] || x[0].localeCompare(y[0]); });
        var withShift = p.total - p.noShift, top = list[0];
        return {
            code: p.e.code || "", name: p.e.name || "", dept: hrDeptOf(p.e), total: p.total, withShift: withShift,
            top: top ? top[0] : "", topShare: top && withShift ? Math.round(top[1] * 100 / withShift) : null,
            others: list.slice(1).map(function (x) { return x[0] + " (" + x[1] + ")"; }).join(", "),
            late: p.late, avgLate: p.late ? Math.round(p.lateMin / p.late) : 0, noShift: p.noShift
        };
    }).sort(function (x, y) { return x.top.localeCompare(y.top) || x.code.localeCompare(y.code); });
}

var HR_SHIFT_HEAD = ["รหัส", "พนักงาน", "แผนก", "เช็คอิน (ครั้ง)", "กะที่เลือกบ่อยสุด", "% ของครั้งที่เลือกกะ", "กะอื่นที่เคยเลือก (ครั้ง)", "สาย (ครั้ง)", "สายเฉลี่ย (นาที)", "ไม่ได้เลือกกะ (ครั้ง)"];

function hrShiftCells(r) {
    return [r.code, r.name, r.dept, r.total, r.top || "-", r.topShare === null ? "" : r.topShare + "%", r.others, r.late, r.late ? r.avgLate : "", r.noShift];
}

function hrShiftSection(rows) {
    var people = rows.length, mixed = rows.filter(function (r) { return r.topShare !== null && r.topShare < 80; }).length;
    var noShift = rows.reduce(function (s, r) { return s + r.noShift; }, 0);
    var kpi = '<div class="hr-rep-kpi">' +
        '<div><span>พนักงานที่เช็คอิน</span><b>' + people + '</b><em>ในช่วงที่เลือก</em></div>' +
        '<div><span>เลือกกะไม่คงที่</span><b>' + mixed + '</b><em>กะบ่อยสุดต่ำกว่า 80%</em></div>' +
        '<div><span>เช็คอินไม่มีกะ</span><b>' + noShift + '</b><em>คนขับ หรือก่อนเริ่มใช้กะ</em></div>' +
      '</div>';
    if (!rows.length) return kpi + '<div class="empty-state compact"><p>ไม่พบการลงเวลาในช่วงที่เลือก</p></div>';
    return kpi + '<p class="hint">ใช้ดูว่าแต่ละคนอยู่กะ/ทีมไหนจริง ก่อนผูกกะกับทีม · ตัวเลขสายมาจากกะที่พนักงานเลือกเอง ยังไม่ควรใช้ประเมินผล</p>' +
      '<div class="hr-rep-tblwrap"><table class="hr-rep-tbl" style="white-space:nowrap"><thead><tr>' +
        HR_SHIFT_HEAD.map(function (h) { return '<th>' + safeHtml(h) + '</th>'; }).join("") + '</tr></thead><tbody>' +
        rows.map(function (r) {
            return '<tr>' + hrShiftCells(r).map(function (c, i) {
                return '<td>' + (i === 4 ? '<b>' + safeHtml(c) + '</b>' : safeHtml(c)) + '</td>';
            }).join("") + '</tr>';
        }).join("") + '</tbody></table></div>';
}

// Failed check-ins/outs per person, with the reason (camera, GPS, outside area, PIN…).
function hrAttFailRows() {
    var emps = {};
    hrReportEmployees().forEach(function (e) { emps[e.id] = e; });
    var by = {};
    (state.attFailures || []).forEach(function (f) {
        if (!emps[f.userId] || !hrInRange(f.date)) return;
        var p = by[f.userId] || (by[f.userId] = { e: emps[f.userId], total: 0, checkin: 0, checkout: 0, reasons: {}, last: null });
        p.total++;
        if (f.kind === "checkout") p.checkout++; else p.checkin++;
        p.reasons[f.reasonLabel] = (p.reasons[f.reasonLabel] || 0) + 1;
        if (!p.last || f.at > p.last.at) p.last = f;
    });
    return Object.keys(by).map(function (id) {
        var p = by[id], list = Object.keys(p.reasons).map(function (k) { return [k, p.reasons[k]]; }).sort(function (x, y) { return y[1] - x[1]; });
        return {
            code: p.e.code || "", name: p.e.name || "", dept: hrDeptOf(p.e), total: p.total, checkin: p.checkin, checkout: p.checkout,
            top: list[0] ? list[0][0] : "", others: list.slice(1).map(function (x) { return x[0] + " (" + x[1] + ")"; }).join(", "),
            lastAt: p.last ? formatBangkok(p.last.at) : "", lastReason: p.last ? p.last.reasonLabel : ""
        };
    }).sort(function (x, y) { return y.total - x.total || x.code.localeCompare(y.code); });
}

var HR_ATTFAIL_HEAD = ["รหัส", "พนักงาน", "แผนก", "ไม่ผ่าน (ครั้ง)", "เช็คอิน", "เช็คเอาต์", "สาเหตุหลัก", "สาเหตุอื่น (ครั้ง)", "ครั้งล่าสุด", "สาเหตุครั้งล่าสุด"];

function hrAttFailCells(r) {
    return [r.code, r.name, r.dept, r.total, r.checkin, r.checkout, r.top, r.others, r.lastAt, r.lastReason];
}

function hrAttFailSection(rows) {
    var total = rows.reduce(function (s, r) { return s + r.total; }, 0);
    var ids = {}, counts = {};
    hrReportEmployees().forEach(function (e) { ids[e.id] = true; });
    (state.attFailures || []).forEach(function (f) { if (ids[f.userId] && hrInRange(f.date)) counts[f.reasonLabel] = (counts[f.reasonLabel] || 0) + 1; });
    var top = Object.keys(counts).map(function (k) { return [k, counts[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 3);
    var kpi = '<div class="hr-rep-kpi">' +
        '<div><span>ลงเวลาไม่ผ่าน</span><b>' + total + '</b><em>ครั้ง ในช่วงที่เลือก</em></div>' +
        '<div><span>พนักงานที่ติดปัญหา</span><b>' + rows.length + '</b><em>คน</em></div>' +
        top.map(function (t) { return '<div><span>' + safeHtml(t[0]) + '</span><b>' + t[1] + '</b><em>ครั้ง</em></div>'; }).join("") +
      '</div>';
    if (!rows.length) return kpi + '<div class="empty-state compact"><p>ไม่พบการลงเวลาไม่ผ่านในช่วงที่เลือก (เก็บย้อนหลัง 30 วัน เริ่มเก็บ 9 ธ.ค. 2569)</p></div>';
    return kpi + '<p class="hint">นับทุกครั้งที่กดเช็คอิน/เช็คเอาต์แล้วไม่สำเร็จ ทั้งที่มือถือ (กล้อง, GPS, เน็ต) และที่ระบบปฏิเสธ (นอกพื้นที่, PIN, รูป) · ใช้ดูว่าใครต้องช่วยเรื่องอะไร</p>' +
      '<div class="hr-rep-tblwrap"><table class="hr-rep-tbl" style="white-space:nowrap"><thead><tr>' +
        HR_ATTFAIL_HEAD.map(function (h) { return '<th>' + safeHtml(h) + '</th>'; }).join("") + '</tr></thead><tbody>' +
        rows.map(function (r) {
            return '<tr>' + hrAttFailCells(r).map(function (c, i) {
                return '<td>' + (i === 6 ? '<b>' + safeHtml(c) + '</b>' : safeHtml(c)) + '</td>';
            }).join("") + '</tr>';
        }).join("") + '</tbody></table></div>';
}

async function renderHrReport() {
    var box = document.getElementById("hrReportBox");
    if (!box) return;
    if (!hrReportFilter.from) { var r = hrPresetRange("month"); hrReportFilter.from = r.from; hrReportFilter.to = r.to; }
    const requestId = state.hrReportRequestId = (state.hrReportRequestId || 0) + 1;
    const rangeKey = hrReportFilter.from + "/" + hrReportFilter.to;
    state.hrReportLoading = true;
    try {
        const data = await api("/api/hr/attendance-history?from=" + encodeURIComponent(hrReportFilter.from) + "&to=" + encodeURIComponent(hrReportFilter.to), null, "GET");
        if (requestId !== state.hrReportRequestId || rangeKey !== hrReportFilter.from + "/" + hrReportFilter.to) return;
        state.attendanceAll = data.records || [];
        if (hrReportFilter.type === "attfail") {
            const fails = await api("/api/attendance/failures?from=" + encodeURIComponent(hrReportFilter.from) + "&to=" + encodeURIComponent(hrReportFilter.to), null, "GET");
            if (requestId !== state.hrReportRequestId) return;
            state.attFailures = fails.rows || [];
        }
        state.hrReportReadyRange = rangeKey + "/" + hrReportFilter.type;
    } catch (error) {
        if (requestId !== state.hrReportRequestId) return;
        state.hrReportReadyRange = "";
        box.innerHTML = '<div class="empty-state">' + safeHtml(error.message || "โหลดรายงานไม่สำเร็จ") + '</div>';
        return;
    } finally { if (requestId === state.hrReportRequestId) state.hrReportLoading = false; }
    var timesheet = hrReportFilter.type === "timesheet", shiftView = hrReportFilter.type === "shifts", failView = hrReportFilter.type === "attfail";
    var sheet = timesheet ? hrTimesheetRows() : [];
    var rows = timesheet || shiftView || failView ? [] : hrReportRows();
    var tot = rows.reduce(function (a, r) {
        a.sick += r.sick; a.personal += r.personal; a.vacation += r.vacation;
        a.ot += r.otHours; a.pay += r.otPay; return a;
    }, { sick: 0, personal: 0, vacation: 0, ot: 0, pay: 0 });
    var presets = [["week", "สัปดาห์นี้"], ["month", "เดือนนี้"], ["lastmonth", "เดือนที่แล้ว"], ["quarter", "ไตรมาสนี้"], ["year", "ปีนี้"]];
    var deptOpts = ['<option value="">ทุกแผนก</option>'].concat(hrDeptList().map(function (d) {
        return '<option value="' + safeHtml(d) + '"' + (hrReportFilter.dept === d ? " selected" : "") + '>' + safeHtml(d) + '</option>';
    })).join("");
    var empOpts = ['<option value="">+ เลือกพนักงาน</option>'].concat(hrEmployees().map(function (e) {
        return '<option value="' + safeHtml(e.id) + '">' + safeHtml(e.name) + '</option>';
    })).join("");

    box.innerHTML = '<div class="hr-rep-head"><h3>รายงาน HR</h3>' +
      '<span>เลือกช่วงวันที่ แผนก หรือรายบุคคล แล้วส่งออกเป็นไฟล์ได้ทันที</span></div>' +
      '<div class="hr-rep-filter">' +
        '<label>วันที่เริ่มต้น<input type="date" id="hrRepFrom" value="' + hrReportFilter.from + '" onchange="hrReportApply()"></label>' +
        '<label>วันที่สิ้นสุด<input type="date" id="hrRepTo" value="' + hrReportFilter.to + '" onchange="hrReportApply()"></label>' +
        '<label>แผนก<select id="hrRepDept" onchange="hrReportApply()">' + deptOpts + '</select></label>' +
        '<label>ประเภท<select id="hrRepType" onchange="hrReportApply()">' +
          '<option value="all"' + (hrReportFilter.type === "all" ? " selected" : "") + '>ลา + โอที</option>' +
          '<option value="leave"' + (hrReportFilter.type === "leave" ? " selected" : "") + '>เฉพาะการลา</option>' +
          '<option value="ot"' + (hrReportFilter.type === "ot" ? " selected" : "") + '>เฉพาะโอที</option>' +
          '<option value="timesheet"' + (hrReportFilter.type === "timesheet" ? " selected" : "") + '>ตารางลงเวลารายวัน (เข้า-ออก)</option>' +
          '<option value="shifts"' + (hrReportFilter.type === "shifts" ? " selected" : "") + '>สรุปกะที่เลือก (รายคน)</option>' +
          '<option value="attfail"' + (hrReportFilter.type === "attfail" ? " selected" : "") + '>ลงเวลาไม่ผ่าน (สาเหตุ รายคน)</option></select></label>' +
        '<label class="wide">พนักงาน (เลือกได้หลายคน)<select id="hrRepEmp" onchange="hrReportAddEmp()">' + empOpts + '</select></label>' +
      '</div>' +
      '<div class="hr-rep-chips">' + (hrReportFilter.employees.length
          ? hrReportFilter.employees.map(function (id) {
              return '<i>' + safeHtml(hrEmployeeName(id)) + '<b onclick="hrReportDelEmp(\'' + safeHtml(id) + '\')">×</b></i>';
            }).join("")
          : '<span class="hr-rep-none">ยังไม่เลือกรายบุคคล — แสดงทุกคนในแผนกที่เลือก</span>') + '</div>' +
      '<div class="hr-rep-preset"><em>ช่วงเวลาด่วน:</em>' +
        presets.map(function (p) {
          return '<span class="' + (hrReportFilter.preset === p[0] ? "on" : "") + '" onclick="hrSetPreset(\'' + p[0] + '\')">' + p[1] + '</span>';
        }).join("") +
        '<span class="rt" onclick="hrReportClear()">ล้างตัวกรอง</span></div>' +
      (failView ? hrAttFailSection(hrAttFailRows()) : shiftView ? hrShiftSection(hrShiftSummaryRows()) : timesheet ? hrTimesheetSection(sheet) : '<div class="hr-rep-kpi">' +
        '<div><span>พนักงานในรายงาน</span><b>' + rows.length + '</b></div>' +
        '<div><span>วันลารวม</span><b>' + (tot.sick + tot.personal + tot.vacation) + '</b><em>ป่วย ' + tot.sick + ' · กิจ ' + tot.personal + ' · พักร้อน ' + tot.vacation + '</em></div>' +
        '<div><span>ชั่วโมงโอทีรวม</span><b>' + Math.round(tot.ot * 10) / 10 + '</b></div>' +
        '<div><span>ค่า OT ร่างรวม</span><b>฿' + (rows.some(function (r) { return r.otPay === null; }) ? 'ยังไม่คำนวณ' : tot.pay.toLocaleString("th-TH")) + '</b></div>' +
      '</div>' +
      (rows.length ? '<div class="hr-rep-tblwrap"><table class="hr-rep-tbl"><thead><tr>' +
        '<th>พนักงาน</th><th>แผนก</th><th>วันเข้างาน</th><th>ลาป่วย</th><th>ลากิจ</th><th>พักร้อน</th><th>ชม. โอที</th><th>ค่า OT ร่าง</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + safeHtml(r.name) + '</td><td>' + safeHtml(r.dept) + '</td><td>' + r.workDays + '</td>' +
            '<td>' + r.sick + '</td><td>' + r.personal + '</td><td>' + r.vacation + '</td>' +
            '<td>' + r.otHours + '</td><td><b>' + (r.otPay === null ? "ยังไม่คำนวณ" : r.otPay.toLocaleString("th-TH")) + '</b></td></tr>';
        }).join("") + '</tbody></table></div>'
        : '<div class="empty-state compact"><p>ไม่พบข้อมูลตามเงื่อนไขที่เลือก</p></div>')) +
      '<div class="hr-rep-export"><div><b>ส่งออกรายงาน</b><span>ไฟล์จะมีช่วงวันที่และตัวกรองกำกับหัวรายงานเสมอ</span></div>' +
        '<div class="rt"><button type="button" onclick="hrExportReport(\'xls\')">Excel</button>' +
        '<button type="button" onclick="hrExportReport(\'csv\')">CSV</button>' +
        '<button type="button" onclick="hrExportReport(\'pdf\')">PDF / พิมพ์</button></div></div>';
}

function hrReportTitle() {
    var parts = ["รายงาน HR", hrReportFilter.from + " ถึง " + hrReportFilter.to];
    if (hrReportFilter.dept) parts.push("แผนก: " + hrReportFilter.dept);
    if (hrReportFilter.employees.length) parts.push("พนักงาน: " + hrReportFilter.employees.map(hrEmployeeName).join(", "));
    parts.push(hrReportFilter.type === "attfail" ? "ลงเวลาไม่ผ่าน (สาเหตุ)" : hrReportFilter.type === "shifts" ? "สรุปกะที่เลือก" : hrReportFilter.type === "timesheet" ? "ตารางลงเวลารายวัน" : hrReportFilter.type === "leave" ? "เฉพาะการลา" : hrReportFilter.type === "ot" ? "เฉพาะโอที" : "ลา + โอที");
    return parts.join(" | ");
}

function hrExportReport(kind) {
    if (state.hrReportLoading || state.hrReportReadyRange !== hrReportFilter.from + "/" + hrReportFilter.to + "/" + hrReportFilter.type) return toast("กรุณารอรายงานโหลดสำเร็จก่อนส่งออก");
    var timesheet = hrReportFilter.type === "timesheet", shiftView = hrReportFilter.type === "shifts", failView = hrReportFilter.type === "attfail";
    var rows = failView ? hrAttFailRows() : shiftView ? hrShiftSummaryRows() : timesheet ? hrTimesheetRows() : hrReportRows();
    if (!rows.length) return toast("ไม่มีข้อมูลให้ส่งออก");
    var head = failView ? HR_ATTFAIL_HEAD : shiftView ? HR_SHIFT_HEAD : timesheet ? HR_TIMESHEET_HEAD : ["พนักงาน", "แผนก", "วันเข้างาน", "ลาป่วย", "ลากิจ", "พักร้อน", "ชม.โอที", "ค่า OT ร่าง"];
    var body = failView ? rows.map(hrAttFailCells) : shiftView ? rows.map(hrShiftCells) : timesheet ? rows.map(hrTimesheetCells) : rows.map(function (r) { return [r.name, r.dept, r.workDays, r.sick, r.personal, r.vacation, r.otHours, r.otPay === null ? "ยังไม่คำนวณ" : r.otPay]; });
    var stamp = (failView ? "AttendanceFailures-" : shiftView ? "Shifts-" : timesheet ? "Timesheet-" : "") + (hrReportFilter.from || "") + "_" + (hrReportFilter.to || "");

    if (kind === "pdf") {
        var w = window.open("", "_blank");
        if (!w) return toast("เบราว์เซอร์บล็อกหน้าต่างใหม่");
        w.document.write('<html><head><meta charset="utf-8"><title>' + hrReportTitle() + '</title>' +
          '<style>body{font-family:Kanit,sans-serif;padding:26px;color:#0f1b2d}h1{font-size:18px;margin:0 0 4px}' +
          'p{font-size:12px;color:#64748b;margin:0 0 16px}table{width:100%;border-collapse:collapse;font-size:12px}' +
          'th{text-align:left;background:#eef2f8;padding:8px;border-bottom:1px solid #d9e0ea}' +
          'td{padding:8px;border-bottom:1px solid #eef2f8}</style></head><body>' +
          '<h1>รายงาน HR — S.C.D.TRANSPORT</h1><p>' + hrReportTitle() + '</p><table><thead><tr>' +
          head.map(function (h) { return "<th>" + safeHtml(h) + "</th>"; }).join("") + '</tr></thead><tbody>' +
          body.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + safeHtml(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
          '</tbody></table></body></html>');
        w.document.close();
        setTimeout(function () { w.print(); }, 350);
        return;
    }

    if (kind === "xls") {
        var tbl = '<table border="1"><tr><td colspan="' + head.length + '">' + hrReportTitle() + '</td></tr><tr>' +
          head.map(function (h) { return "<th>" + safeHtml(h) + "</th>"; }).join("") + "</tr>" +
          body.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + safeHtml(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
        var blobX = new Blob(["﻿<html><head><meta charset='utf-8'></head><body>" + tbl + "</body></html>"], { type: "application/vnd.ms-excel" });
        hrDownload(blobX, "SCD-HR-Report-" + stamp + ".xls");
        return;
    }

    var lines = [[hrReportTitle()], head].concat(body)
        .map(function (row) { return row.map(function (v) { return '"' + String(v ?? "").replaceAll('"', '""') + '"'; }).join(","); }).join("\n");
    hrDownload(new Blob(["﻿" + lines], { type: "text/csv;charset=utf-8" }), "SCD-HR-Report-" + stamp + ".csv");
}

function hrDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast("ส่งออกไฟล์ " + filename + " แล้ว");
}

function exportHrMonthlyCsv() {
    hrSeedRequests();
    const rows = [ [ "type", "id", "employee", "date", "detail", "status", "requestedHours", "paidHours", "reason" ], ...(state.leaveRequests || []).map(req => [ "leave", req.id, hrEmployeeName(req.employeeId), `${req.startDate} - ${req.endDate}`, hrLeaveTypeLabel(req.type), HR_STATUS_META[req.status]?.label || req.status, "", "", req.reason ]), ...(state.otRequests || []).map(req => [ "ot", req.id, hrEmployeeName(req.employeeId), req.date, req.workRef, HR_STATUS_META[req.status]?.label || req.status, req.requestedHours, req.paidHours || 0, req.reason ]) ];
    const csv = rows.map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([ "\ufeff" + csv ], {
        type: "text/csv;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SCD-HR-Summary-${dateInputValue()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Export สรุป HR แล้ว / HR summary exported");
}

async function closeHrMonth() {
    if (!hrCanManageCore()) return toast("เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น");
    const month = await scdPrompt({ required: true, title: "ปิดรอบ OT", label: "เดือนที่ต้องการปิด (YYYY-MM)", value: dateInputValue().slice(0, 7) });
    if (!month) return;
    try {
        const data = await api("/api/hr/close-month", { month });
        applyHrData(data);
        renderHR();
        toast(`ปิดรอบ OT รายเดือนแล้ว ${data.closed || 0} รายการ`);
    } catch (error) {
        toast(error.message || "ปิดรอบ OT ไม่สำเร็จ");
    }
}

async function createHrPayrollRun() {
    if (!hrCanManageCore()) return toast("เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น");
    const periodStart = await scdPrompt({ required: true, title: "สร้างรอบเงินเดือน", label: "วันเริ่มรอบจ่าย", type: "date", value: `${dateInputValue().slice(0, 8)}01` });
    if (!periodStart) return;
    const periodEnd = await scdPrompt({ required: true, title: "สร้างรอบเงินเดือน", label: "วันสิ้นสุดรอบจ่าย", type: "date", value: dateInputValue() });
    if (!periodEnd) return;
    try {
        const data = await api("/api/hr/payroll-run", { actorId: currentWebUser()?.id || "", periodStart, periodEnd });
        state.hrPayrollRuns = data.payrollRuns || state.hrPayrollRuns;
        await loadHrData();
        renderHrOperationsSetup();
        toast(`สร้างรอบเงินเดือนแบบร่างแล้ว ${data.run?.rows?.length || 0} คน`);
    } catch (error) { toast(error.message || "สร้างรอบเงินเดือนไม่สำเร็จ"); }
}

function setStaffVehicleVisibility() {
    $("#staffVehicleField").hidden = $("#staffRole").value !== "Driver";
    const eiField = $("#staffEiCustomersField");
    if (eiField) eiField.hidden = $("#staffRole").value !== "EI_Customer";
}

// Admin links an EI account to the customers it handles (SRS 4.1).
function renderStaffEiCustomers(selectedIds = null) {
    const list = $("#staffEiCustomerList");
    if (!list) return;
    const selected = new Set(selectedIds || [...list.querySelectorAll("input:checked")].map(box => box.value));
    const query = String($("#staffEiCustomerSearch")?.value || "").trim().toLowerCase();
    const customers = (state.customers || []).filter(c => !isDemoCustomer(c) && !c.mergedInto).sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)) || String(a.name).localeCompare(String(b.name), "th"));
    list.innerHTML = customers.map(c => {
        const hidden = query && !String(c.name || "").toLowerCase().includes(query) && !selected.has(c.id);
        return `<label${hidden ? " hidden" : ""}><input type="checkbox" value="${escapeAttr(c.id)}"${selected.has(c.id) ? " checked" : ""}> ${escapeAttr(c.name || c.id)}</label>`;
    }).join("") || "<small>ยังไม่มีรายชื่อลูกค้าในระบบ</small>";
    updateStaffEiCustomerHint();
}

function updateStaffEiCustomerHint() {
    const hint = $("#staffEiCustomerHint");
    if (!hint) return;
    const count = $$("#staffEiCustomerList input:checked").length;
    hint.textContent = count ? `เลือก ${count} ลูกค้า · บัญชีนี้จะเห็นงานเฉพาะลูกค้าที่เลือก` : "ยังไม่เลือก = บัญชีนี้เห็นงานของทุกลูกค้า";
}

function openStaffEditor(user = null) {
    $("#staffEditor").hidden = false;
    $("#staffEditor").dataset.editId = user?.id || "";
    $("#staffFormTitle").textContent = user ? "แก้ไขพนักงาน / Edit Staff" : "เพิ่มพนักงาน / Add Staff";
    $("#staffCode").value = user?.code || `EMP${String((state.users?.length || 0) + 1).padStart(3, "0")}`;
    $("#staffName").value = user?.name || "";
    $("#staffEnglishName").value = user?.englishName || "";
    $("#staffNickname").value = user?.nickname || "";
    $("#staffNationality").value = user?.nationality || "";
    $("#staffRole").value = user?.role || "Driver";
    $("#staffVehiclePlate").value = user?.vehiclePlate || "";
    $("#staffPhone").value = user?.phone || "";
    $("#staffLineId").value = user?.lineUserId || "";
    $("#staffStatus").value = user?.status === "Inactive" ? "Inactive" : "Active";
    $("#staffInitialPinField").hidden = Boolean(user);
    $("#staffInitialPin").value = "";
    $("#staffInitialPin").required = !user;
    const directoryUser = user ? (state.users || []).find(item => item.id === user.id) : null;
    if ($("#staffEiCustomerSearch")) $("#staffEiCustomerSearch").value = "";
    renderStaffEiCustomers(directoryUser?.eiCustomerIds || user?.eiCustomerIds || []);
    setStaffVehicleVisibility();
    $("#staffName").focus();
}

function closeStaffEditor() {
    $("#staffEditor").hidden = true;
    $("#staffEditor").reset();
    $("#staffEditor").dataset.editId = "";
}

function renderLocations() {
    $("#locationList").innerHTML = state.dashboard.locations.map(location => `\n    <article class="location">\n      <strong>${location.id}</strong>\n      <small>${location.status}${location.currentHouseId ? ` · ${location.currentHouseId}` : ""}</small>\n    </article>\n  `).join("");
}

function renderInvoices() {
    const html = state.dashboard.billing.length ? state.dashboard.billing.map(bill => `\n      <article class="invoice">\n        <strong>${bill.id}</strong>\n        <small>${bill.customerName} · ${money(bill.amount)} บาท · ${bill.status}</small>\n        ${bill.pdfUrl ? `<a href="${assetUrl(bill.pdfUrl)}" target="_blank" rel="noreferrer">เปิดเอกสาร / Open document</a>` : ""}\n      </article>\n    `).join("") : `<article class="invoice">ยังไม่มี Invoice / No invoices</article>`;
    $$("#invoiceList").forEach(el => el.innerHTML = html);
}

function renderBillingReadyList() {
    const list = $("#billingReadyList");
    if (!list || !state.dashboard) return;
    const jobs = state.dashboard.jobs.filter(job => job.readyForBilling || [ "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "PendingBillingReview" ].includes(job.status));
    $("#billingReadyMetric").textContent = jobs.filter(job => job.readyForBilling).length;
    $("#billingBilledMetric").textContent = state.dashboard.billing.filter(bill => bill.status === "Billed").length;
    $("#billingBilledAmountMetric").textContent = money(state.dashboard.metrics?.billedAmount || 0);
    $("#billingPendingAmountMetric").textContent = money(state.dashboard.metrics?.pendingAmount || 0);
    const nowTs = Date.now();
    list.innerHTML = jobs.length ? jobs.map(job => {
        const bill = state.dashboard.billing?.find(b => b.houseNumbers?.includes(job.houseNumber) || b.jobs?.includes(job.houseNumber) || b.houseNumber === job.houseNumber);
        const dueDateMs = bill?.dueDate ? new Date(bill.dueDate).getTime() : job.dueDate ? new Date(job.dueDate).getTime() : 0;
        const isOverdue = dueDateMs && bill?.status !== "Draft" && !bill?.testOnly && new Date(dueDateMs).toLocaleDateString("en-CA",{timeZone:"Asia/Bangkok"}) < new Date(nowTs).toLocaleDateString("en-CA",{timeZone:"Asia/Bangkok"}) && ![ "Paid", "Billed" ].includes(job.status);
        const diffDays = dueDateMs ? Math.ceil((dueDateMs - nowTs) / 864e5) : null;
        let dueBadge = "";
        if (isOverdue) dueBadge = `<span style="background:#fef2f2;color:#dc2626;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px">⚠ OVERDUE ${Math.abs(diffDays)}วัน</span>`; else if (diffDays !== null && diffDays <= 3) dueBadge = `<span style="background:#fffbeb;color:#d97706;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px">⏰ ครบกำหนด ${diffDays}วัน</span>`; else if (dueDateMs) dueBadge = `<span style="color:#64748b;font-size:9px">Due ${new Date(dueDateMs).toLocaleDateString("th-TH")}</span>`;
        return `<article class="invoice billing-pick" data-billing-house="${job.houseNumber}" style="${isOverdue ? "border-left:3px solid #ef4444;background:#fff8f8" : diffDays !== null && diffDays <= 3 ? "border-left:3px solid #f59e0b" : ""}">\n      <div style="display:flex;justify-content:space-between;align-items:start">\n        <strong>${job.houseNumber} · ${job.customerName || "-"}</strong>\n        ${dueBadge}\n      </div>\n      <small>${job.status} · ${job.billingReviewStatus || "รอตรวจเอกสาร"} · ${money(job.amount || 0)} บาท</small>\n    </article>`;
    }).join("") : `<article class="invoice">ยังไม่มีงานพร้อมวางบิล / No ready billing jobs</article>`;
    list.querySelectorAll("[data-billing-house]").forEach(item => {
        item.addEventListener("click", () => {
            $("#billingHouse").value = item.dataset.billingHouse;
            renderBillingContext();
            toast(`เลือก ${item.dataset.billingHouse}`);
        });
    });
    renderBillingContext();
}

function billingJobDate(job) {
    return String(job.pickupDate || job.terminalClosedAt || job.flightTime || job.updatedAt || "").slice(0, 10);
}

function billingPeriodForJob(job) {
    const day = Number(billingJobDate(job).slice(8, 10));
    if (!day) return "Unknown";
    if (day <= 10) return "1-10";
    if (day <= 20) return "11-20";
    return "21-End";
}

function billingPlanForJob(job) {
    const explicit = String(job.billingPlan || "");
    if (explicit) return explicit;
    const vehicle = String(job.vehicleType || "").toLowerCase();
    if (Number(job.amount) === 1e4 || job.fixedRate === 1e4) return "Fixed10000";
    if (/18|trailer|เทเลอร์/.test(vehicle)) return "Trailer";
    if (/6|six|6ล้อ/.test(vehicle) && (job.charter || Number(job.amount) >= 2e3)) return "Charter6";
    return "General";
}

function billingPlanLabel(plan) {
    return {
        General: "งานทั่วไป",
        Trailer: "เหมาเทเลอร์",
        Charter6: "เหมา 6 ล้อ",
        Fixed10000: "เหมา 10,000"
    }[plan] || plan;
}

function billingPeriodLabel(period) {
    if (period === "FullMonth") return "รวมทั้งเดือน";
    if (/^\d{4}-\d{2}-\d{2}$/.test(period)) return `วันที่ ${period}`;
    if (/^\d{4}-W\d{2}$/.test(period)) return `สัปดาห์ ${period}`;
    return `รอบ ${period}`;
}

// Daily / weekly billing rounds (SRS 4.5.2), next to the 10-day and monthly ones.
function billingWeekLabel(dateText) {
    const d = new Date(`${dateText}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return "Unknown";
    const day = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - day + 3);
    const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round(((d - firstThursday) / 864e5 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function billingTripKey(job) { return TransportRounds.billingKey(job); }

// A House split over several trucks bills one trip per truck.
function billingTruckRecords(job) {
    if (!Array.isArray(job.splitLegs) || job.splitLegs.length < 2) return [ job ];
    return job.splitLegs.map(leg => ({ ...job, transportRoundId: leg.transportRoundId, pickupBatchId: leg.pickupBatchId, batchId: leg.batchId,
        driverId: leg.driverId, driverName: leg.driverName, vehiclePlate: leg.vehiclePlate, routeStartedAt: leg.routeStartedAt, splitLegId: leg.legId,
        pieceCount: leg.pickupReceivedCount || leg.pieceCount }));
}

function buildBillingBatchGroups() {
    const dateFrom = $("#batchDateFrom")?.value || "";
    const dateTo = $("#batchDateTo")?.value || "";
    const periodFilter = $("#batchPeriodFilter")?.value || "All";
    const planFilter = $("#batchPlanFilter")?.value || "All";
    const eligible = (state.dashboard?.jobs || []).filter(job => job.readyForBilling || [ "BillingReviewed", "InvoiceDrafted", "PendingBillingReview" ].includes(job.status)).filter(job => {
        const date = billingJobDate(job);
        return (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
    }).filter(job => [ "All", "FullMonth", "Daily", "Weekly" ].includes(periodFilter) || billingPeriodForJob(job) === periodFilter).filter(job => planFilter === "All" || billingPlanForJob(job) === planFilter);
    const grouped = new Map;
    eligible.forEach(job => {
        const period = periodFilter === "FullMonth" ? "FullMonth" : periodFilter === "Daily" ? billingJobDate(job).slice(0, 10) : periodFilter === "Weekly" ? billingWeekLabel(billingJobDate(job).slice(0, 10)) : billingPeriodForJob(job);
        const plan = billingPlanForJob(job);
        const key = `${job.customerId || job.customerName}|${billingJobDate(job).slice(0, 7)}|${period}|${plan}`;
        if (!grouped.has(key)) grouped.set(key, {
            id: `BG-${grouped.size + 1}`,
            key: key,
            customerId: job.customerId,
            customerName: job.customerName || "-",
            month: billingJobDate(job).slice(0, 7),
            period: period,
            plan: plan,
            jobs: [],
            trips: [], unresolvedTrips: []
        });
        grouped.get(key).jobs.push(job);
    });
    const groups = [ ...grouped.values() ];
    groups.forEach(group => {
        const trips = new Map;
        group.truckRecords = group.jobs.flatMap(billingTruckRecords);
        group.truckRecords.forEach(job => {
            const key = billingTripKey(job);
            if (!key) { group.unresolvedTrips.push(job.houseNumber); return; }
            if (!trips.has(key)) trips.set(key, {
                key: key,
                jobs: [],
                amount: 0
            });
            const trip = trips.get(key);
            trip.jobs.push(job);
            trip.amount = Math.max(trip.amount, Number(job.amount || 0));
        });
        group.tripCountKnown = group.unresolvedTrips.length === 0;
        group.trips = [ ...trips.values() ];
        group.amount = TransportRounds.batchAmount(group.truckRecords);
        group.reviewed = group.jobs.every(job => job.billingReviewStatus === "Reviewed" || [ "BillingReviewed", "InvoiceDrafted" ].includes(job.status));
    });
    return groups;
}

function renderBillingBatchBuilder() {
    if (!$("#billingBatchGroupList")) return;
    // Leave the batch dates empty (= all ready jobs) so future-dated work is not hidden.
    state.billingBatchGroups = buildBillingBatchGroups();
    if (!state.billingBatchGroups.some(group => group.id === state.selectedBillingBatchId)) state.selectedBillingBatchId = "";
    $("#billingBatchCount").textContent = `${state.billingBatchGroups.length} ${localizeText("กลุ่ม / groups")}`;
    $("#billingBatchGroupList").innerHTML = state.billingBatchGroups.length ? state.billingBatchGroups.map(group => `\n    <button class="billing-batch-card ${group.id === state.selectedBillingBatchId ? "active" : ""}" type="button" data-batch-id="${group.id}">\n      <span>${group.period === "FullMonth" ? "เดือน" : group.period}</span>\n      <span><strong>${group.customerName}</strong><small>${group.month} · ${billingPlanLabel(group.plan)}</small></span>\n      <span class="billing-batch-stat"><small>เที่ยว</small><strong>${group.tripCountKnown ? group.trips.length : "รอผูกรอบ"}</strong></span>\n      <span class="billing-batch-stat"><small>House</small><strong>${group.jobs.length}</strong></span>\n      <span class="billing-batch-stat"><small>ยอด</small><strong>${money(group.amount)}</strong></span>\n    </button>`).join("") : `<div class="empty-state">ไม่พบงานพร้อมวางบิลในตัวกรองนี้</div>`;
    renderBillingBatchPreview();
}

function selectedBillingBatch() {
    return state.billingBatchGroups.find(group => group.id === state.selectedBillingBatchId);
}

function renderBillingBatchPreview() {
    const group = selectedBillingBatch();
    const preview = $("#billingBatchPreview");
    [ "matchBillingBatchBtn", "reviewBillingBatchBtn", "generateBillingBatchBtn", "exportBillingBatchBtn" ].forEach(id => {
        $("#" + id).disabled = !group;
    });
    if (!group) {
        preview.innerHTML = `<div class="empty-state">เลือกกลุ่มเพื่อ Preview</div>`;
        return;
    }
    preview.innerHTML = `\n    <h3>${group.customerName}</h3>${!group.tripCountKnown ? `<p role="alert">ยังมี ${group.unresolvedTrips.length} House ไม่ผูกรอบรถ ตอนกดสร้าง Draft ระบบจะให้กรอกจำนวนรอบรถจริง (ห้ามใช้จำนวน House)</p>` : ""}<p>${group.month} · ${billingPeriodLabel(group.period)} · ${billingPlanLabel(group.plan)}</p>\n    <dl><dt>จำนวนเที่ยว</dt><dd>${group.tripCountKnown ? group.trips.length : "รอผูกรอบรถ"}</dd><dt>จำนวน House</dt><dd>${group.jobs.length}</dd><dt>เอกสาร</dt><dd>${group.reviewed ? "พร้อม" : "รอตรวจ"}</dd><dt>ยอดรวม</dt><dd>${money(group.amount)} บาท</dd></dl>\n    <label>ปรับยอดรวม (ถ้าจำเป็น)<input id="billingBatchAmount" type="number" min="0" value="${group.amount}"></label>\n    <div class="batch-house-list">${group.jobs.map(job => `<span>${job.houseNumber}</span>`).join("")}</div>`;
}

function exportSelectedBillingBatch() {
    const group = selectedBillingBatch();
    if (!group) return;
    const headers = [ "DATE", "HAWB", "SHIPPER", "PLACE LOAD", "CTN", "WEIGHT KGS.", "ทะเบียนรถ", "ประเภทรถ", "เที่ยว", "ค่าบริการ" ];
    const rows = (group.truckRecords || group.jobs).map(job => {
        const trip = group.trips.find(item => item.jobs.includes(job));
        const firstInTrip = trip?.jobs[0] === job;
        return [ billingJobDate(job), job.houseNumber, job.customerName, job.routeType || job.destination || "", job.pieceCount || "", job.terminalWeight || job.weight || "", job.vehiclePlate || "", job.vehicleType || "", trip?.key || "", firstInTrip ? trip.amount : 0 ];
    });
    const csv = [ headers, ...rows ].map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([ "\ufeff" + csv ], {
        type: "application/vnd.ms-excel;charset=utf-8"
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Billing_${group.month}_${group.period}_${group.plan}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
}

function billingSelectedJob() {
    return findExactJob($("#billingHouse")?.value || "");
}

function selectedInvoice() {
    const invoiceId = $("#invoiceId")?.value.trim();
    const job = billingSelectedJob();
    return state.dashboard?.billing.find(bill => bill.id === invoiceId) || state.dashboard?.billing.find(bill => bill.houseNumber === job?.houseNumber && bill.status !== "Billed") || state.dashboard?.billing.find(bill => bill.houseNumber === job?.houseNumber);
}

function billingCustomerForJob(job) {
    return state.customers.find(customer => customer.id === job?.customerId) || state.customers.find(customer => customer.name === job?.customerName) || {};
}

function confirmBillingClose(invoice) {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        dialog.className = "billing-close-dialog";
        dialog.setAttribute("aria-labelledby", "billingCloseTitle");
        dialog.innerHTML = '<h2 id="billingCloseTitle"></h2><p class="billing-close-detail"></p><div class="billing-close-actions"><button type="button" data-close-cancel></button><button type="button" data-close-confirm>ยืนยันปิด Billed</button></div>';
        const alreadyBilled = invoice.status === "Billed";
        dialog.querySelector("h2").textContent = alreadyBilled ? `${invoice.id} ปิดเป็น Billed แล้ว` : `ปิด ${invoice.id} เป็น Billed?`;
        dialog.querySelector("p").textContent = alreadyBilled ? `เวลาปิดครั้งแรก: ${invoice.billedDate ? new Date(invoice.billedDate).toLocaleString("th-TH") : "ไม่มีเวลาที่บันทึกไว้"} ไม่ปิดซ้ำและไม่เปลี่ยนเวลาเดิม` : "รายการจะออกจากคิวรอวางบิล ตรวจย้อนหลังได้จากทะเบียน Invoice การปิดครั้งนี้ไม่ใช่การรับชำระเงิน";
        const cancel = dialog.querySelector("[data-close-cancel]");
        const confirm = dialog.querySelector("[data-close-confirm]");
        cancel.textContent = alreadyBilled ? "ปิด" : "ยกเลิก";
        confirm.hidden = alreadyBilled;
        confirm.disabled = alreadyBilled;
        let settled = false;
        const finish = value => {
            if (settled) return;
            settled = true;
            dialog.close();
            dialog.remove();
            resolve(value);
        };
        cancel.addEventListener("click", () => finish(false));
        confirm.addEventListener("click", () => { if (!alreadyBilled) finish(true); });
        dialog.addEventListener("cancel", event => { event.preventDefault(); finish(false); });
        dialog.addEventListener("close", () => finish(false));
        document.body.append(dialog);
        dialog.showModal();
        cancel.focus();
    });
}

function updateBillingCloseButton() {
    const invoice = state.dashboard?.billing.find(bill => bill.id === $("#invoiceId")?.value.trim());
    $("#markBilledBtn").textContent = invoice?.status === "Billed" ? "ดูสถานะ Billed" : "ปิดเป็น Billed";
}

function billingAttachmentFiles(invoice, files) {
    const fallback = invoice?.pdfUrl ? [{
        fileId: invoice.id ? `INVOICE-DOC-${invoice.id}` : "",
        fileType: "InvoiceDocument",
        url: invoice.pdfUrl,
        createdAt: invoice.draftedAt || invoice.sentAt || new Date().toISOString()
    }] : [];
    const seenIds = new Set();
    const seenUrls = new Set();
    return [...files, ...fallback].filter(file => {
        if (file.fileType !== "InvoiceDocument") return true;
        const id = String(file.fileId || "");
        let url = String(file.url || "");
        if (url) {
            try { url = new URL(url, window.location.href).href; } catch { /* Keep the original URL if it cannot be resolved. */ }
        }
        const duplicate = (id && seenIds.has(id)) || (url && seenUrls.has(url));
        if (id) seenIds.add(id);
        if (url) seenUrls.add(url);
        return !duplicate;
    });
}

function billingSitOptions() {
    return String(currentWebUser()?.id || '').startsWith('sit-role-') ? {testOnly:true,billingAddress:'SIT ONLY - Full Loop UI test; NOT FOR PAYMENT'} : {};
}

function billingPreviewRows(invoice, jobs) {
    return jobs.map((job, index) => {
        // A grouped invoice has one confirmed charge; House rates are not
        // invoice allocations and must not be repeated as line totals.
        const amount = invoice
            ? (index === 0 ? `<td class="right" rowspan="${jobs.length}">${money(invoice.amount ?? 0)}</td>` : '')
            : `<td class="right">${money(job.amount || 0)}</td>`;
        return `<tr><td>${escapeCell(job.houseNumber)}</td><td>${escapeCell(job.flightNo || '-')}</td><td>${escapeCell(job.status || '-')}</td>${amount}</tr>`;
    }).join('');
}

function renderBillingContext(preserveCustomerInputs = false) {
    const sitNotice = $("#billingSitNotice");
    if (sitNotice) sitNotice.hidden = !billingSitOptions().testOnly;

    updateBillingCloseButton();
    const job = billingSelectedJob();
    const customer = billingCustomerForJob(job);
    if ($("#billingCustomerName") && !preserveCustomerInputs) {
        $("#billingCustomerName").value = customer.name || job?.customerName || "";
        $("#billingCustomerEmail").value = customer.billingEmail || customer.email || job?.customerEmail || "";
        $("#billingCustomerPhone").value = customer.phone || job?.pickupPhone || job?.tel || "";
        $("#billingCustomerTaxId").value = customer.taxId || "";
        $("#billingCustomerCreditTerm").value = customer.creditTerm ?? "";
        $("#billingCustomerAddress").value = customer.address || "";
    }
    const preview = $("#billingPreview");
    if (preview) {
        const invoice = selectedInvoice();
        const previewCustomer = $("#billingCustomerName")?.value || customer.name || job?.customerName || "-";
        const previewEmail = $("#billingCustomerEmail")?.value || customer.billingEmail || "-";
        const previewPhone = $("#billingCustomerPhone")?.value || customer.phone || "-";
        const previewTax = $("#billingCustomerTaxId")?.value || customer.taxId || "-";
        const previewAddress = escapeCell(invoice?.billingAddress || $("#billingCustomerAddress")?.value || customer.address || "-");
        const previewJobs = (invoice?.houseNumbers || [job?.houseNumber]).map(h => state.dashboard.jobs.find(j => j.houseNumber === h) || {houseNumber:h});
        const previewRows = billingPreviewRows(invoice, previewJobs);
        const previewTotal = invoice ? invoice.amount : job?.amount || 0;
        const previewCredit = $("#billingCustomerCreditTerm")?.value || customer.creditTerm || 0;
        const invoiceId = invoice?.id || $("#invoiceId")?.value || "Draft not created";
        const dueDate = invoice?.dueDate ? new Date(invoice.dueDate).toLocaleDateString("th-TH") : "-";
        preview.innerHTML = job ? `\n      <article class="invoice-paper-preview">\n        <header>\n          <div>\n            <strong>S.C.D.TRANSPORT</strong>\n            <span>${invoice?.testOnly ? "SIT ONLY — TEST INVOICE (NOT FOR PAYMENT)" : "Invoice / ใบวางบิล"}</span>\n          </div>\n          <div>\n            <b>${invoiceId}</b>\n            <small>${invoice ? invoice.status : "Draft preview"}</small>\n          </div>\n        </header>\n        <section class="invoice-party">\n          <div>\n            <small>Bill To / ลูกค้า</small>\n            <b>${previewCustomer}</b>\n            <span>${previewAddress}</span>\n          </div>\n          <div>\n            <small>Contact</small>\n            <span>${previewEmail}</span>\n            <span>${previewPhone}</span>\n            <span>Tax ID: ${previewTax}</span>\n          </div>\n        </section>\n        <table>\n          <thead><tr><th>House</th><th>Flight</th><th>Status</th><th class="right">ยอดรวมในใบ (บาท)</th></tr></thead>\n          <tbody>\n            ${previewRows}\n          </tbody>\n        </table>\n        <footer>\n          <span>Credit Term: ${previewCredit} วัน</span>\n          <span>Due Date: ${dueDate}</span>\n          <strong>Total ${money(previewTotal)} บาท</strong>\n        </footer>\n        ${invoice?.pdfUrl ? `<a href="${assetUrl(invoice.pdfUrl)}" target="_blank" rel="noreferrer">เปิดเอกสาร Invoice</a>` : ""}\n      </article>\n    ` : `<strong>เลือก House เพื่อ Preview / Select House</strong>`;
    }
    const attachmentList = $("#billingAttachmentList");
    if (attachmentList) {
        const invoice = selectedInvoice();
        const files = (state.dashboard.attachments || []).filter(file => file.houseNumber === job?.houseNumber);
        const allFiles = billingAttachmentFiles(invoice, files);
        attachmentList.innerHTML = allFiles.length ? allFiles.map(file => `\n      <article class="attachment-item">\n        <div><strong>${file.fileType}</strong><br><span>${new Date(file.createdAt).toLocaleString("th-TH")}</span></div>\n        <a href="${assetUrl(file.url)}" target="_blank" rel="noreferrer">เปิดดู</a>\n      </article>\n    `).join("") : `<article class="attachment-item"><div><strong>ยังไม่มีเอกสารแนบ</strong><br><span>No attachments</span></div></article>`;
    }
}

function safeHtml(value) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function alertActionItems() {
    const changeItems = (state.dashboard?.importChanges || []).map((change, index) => {
        const job = findExactJob(change.houseNumber);
        const issued = Boolean(job?.cargoIssuedAt);
        const changed = Boolean(change.changes?.length);
        return {
            id: change.id || `change-${index}`,
            type: changed ? "flight-change" : "not-issued",
            category: issued ? "issued-review" : changed ? "flight-change" : "not-issued",
            severity: issued || changed ? "danger" : "warning",
            title: changed ? localizeText("ไฟล์บินเปลี่ยน / Flight updated") : localizeText("ยังไม่ออกใบงาน / Not issued"),
            message: change.message || change.houseNumber || "SCD update",
            houseNumber: change.houseNumber || "",
            customerName: change.customerName || job?.customerName || "-",
            createdAt: change.createdAt,
            changes: change.changes || [],
            job: job,
            raw: change
        };
    });
    const systemItems = (state.dashboard?.alerts || []).map((alert, index) => ({
        id: alert.id || `alert-${index}`,
        type: "system",
        category: String(alert.message || "").toLowerCase().includes("cargo form issued") ? "issued-review" : "system",
        severity: alert.severity || "info",
        title: String(alert.message || "").toLowerCase().includes("cargo form issued") ? "ออกใบแล้ว / ต้องตรวจสอบ" : "เหตุการณ์ระบบ",
        message: alert.message || "System event",
        houseNumber: "",
        customerName: "-",
        createdAt: alert.createdAt,
        changes: [],
        job: null,
        raw: alert
    }));
    return [ ...changeItems, ...systemItems ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 60);
}

function alertItemById(id) {
    return alertActionItems().find(item => item.id === id);
}

function closeAlertDetail() {
    $("#alertDetailModal")?.classList.remove("show");
    $("#alertDetailModal")?.setAttribute("aria-hidden", "true");
}

function openAlertDetail(id) {
    const item = alertItemById(id);
    if (!item) return;
    state.selectedAlertId = id;
    $("#alertDetailTitle").textContent = item.title;
    $("#alertDetailSubtitle").textContent = item.createdAt ? new Date(item.createdAt).toLocaleString("th-TH") : "รายละเอียดแจ้งเตือน";
    const issued = Boolean(item.job?.cargoIssuedAt);
    $("#alertDetailBody").innerHTML = `\n    <div class="alert-detail-grid">\n      <article><span>House</span><strong>${safeHtml(item.houseNumber || item.job?.houseNumber || "-")}</strong></article>\n      <article><span>ลูกค้า</span><strong>${safeHtml(item.customerName || "-")}</strong></article>\n      <article><span>สถานะใบ Cargo</span><strong>${issued ? "ออกใบแล้ว" : "ยังไม่ออกใบ"}</strong></article>\n      <article><span>ประเภทแจ้งเตือน</span><strong>${safeHtml(item.title)}</strong></article>\n    </div>\n    <section class="alert-detail-message">\n      <h3>${safeHtml(item.message)}</h3>\n      ${(item.changes || []).length ? `<ul>${item.changes.map(change => `<li>${safeHtml(change)}</li>`).join("")}</ul>` : `<p>ไม่มีรายละเอียดการเปลี่ยนแปลงเพิ่มเติม</p>`}\n    </section>\n    ${issued ? `<div class="alert-compare-preview">${cargoSheetHtml(jobCargoData(item.job))}</div>` : ""}\n  `;
    $("#secondaryAlertActionBtn").style.display = issued ? "" : "none";
    $("#primaryAlertActionBtn").textContent = issued ? "ยืนยันใช้ไฟล์ใหม่" : "ไปจัดกลุ่มอัตโนมัติ";
    $("#alertDetailModal")?.classList.add("show");
    $("#alertDetailModal")?.setAttribute("aria-hidden", "false");
}

function focusGroupingFromAlert() {
    const item = alertItemById(state.selectedAlertId);
    closeAlertDetail();
    if (!item) return;
    setView("grouping");
    renderAdminWorkQueue();
    const index = state.adminQueueGroups.findIndex(group => group.jobs.some(job => job.houseNumber === item.houseNumber));
    if (index >= 0) {
        openAutoGroupModal(index);
    } else {
        toast("งานนี้ออกใบแล้วหรือไม่อยู่ในกลุ่มงานรอเปิด");
    }
}

function confirmAlertUpdate() {
    const item = alertItemById(state.selectedAlertId);
    if (!item?.job?.cargoIssuedAt) {
        focusGroupingFromAlert();
        return;
    }
    closeAlertDetail();
    toast("บันทึกการยืนยันใช้ไฟล์ใหม่ใน mock state แล้ว");
}

function renderImportHistory() {
    const target = $("#importHistoryList");
    if (!target) return;
    const history = state.dashboard.importHistory || [];
    target.innerHTML = history.length ? history.map(item => `\n    <article class="import-history-item">\n      <div class="import-history-file">\n        <span class="import-file-icon"><i data-lucide="file-spreadsheet" aria-hidden="true"></i></span>\n        <div>\n          <strong>${safeHtml(item.fileName)}</strong>\n          <small>${new Date(item.importedAt).toLocaleString("th-TH")} · ${safeHtml(item.source || "Manual")}</small>\n        </div>\n      </div>\n      <div class="import-history-stats">\n        <span class="new">ใหม่ ${item.newJobs || 0}</span>\n        <span class="changed">เปลี่ยน ${item.changedJobs || 0}</span>\n        <span class="duplicate">ซ้ำ ${item.duplicateJobs || 0}</span>\n      </div>\n    </article>\n  `).join("") : `<article class="empty-import-history">ยังไม่มีประวัติการอัปโหลดไฟล์</article>`;
}

function showImportSummary(data, fileName) {
    const modal = $("#importSummaryModal");
    $("#importSummaryFile").textContent = fileName || "SCD Pickup Report.csv";
    $("#importSummaryGrid").innerHTML = `\n    <article><span>แถวข้อมูลทั้งหมด</span><strong>${data.totalRows || 0}</strong></article>\n    <article class="summary-new"><span>งานใหม่</span><strong>${data.newJobs || 0}</strong></article>\n    <article class="summary-changed"><span>ข้อมูลเปลี่ยนแปลง</span><strong>${data.changed || 0}</strong></article>\n    <article class="summary-duplicate"><span>ข้อมูลซ้ำ</span><strong>${data.duplicateJobs || 0}</strong></article>\n    <article><span>House ไม่ซ้ำ</span><strong>${data.uniqueRows || 0}</strong></article>\n    <article><span>ยังไม่ออกใบ Cargo</span><strong>${data.notIssued || 0}</strong></article>\n  `;
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
}

function closeImportSummary() {
    const modal = $("#importSummaryModal");
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
}

function parseCsvPreview(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const source = String(text || "").replace(/^\uFEFF/, "");
    for (let index = 0; index < source.length; index += 1) {
        const char = source[index];
        const next = source[index + 1];
        if (char === '"' && quoted && next === '"') {
            cell += '"';
            index += 1;
        } else if (char === '"') {
            quoted = !quoted;
        } else if (char === "," && !quoted) {
            row.push(cell.trim());
            cell = "";
        } else if ((char === "\n" || char === "\r") && !quoted) {
            if (char === "\r" && next === "\n") index += 1;
            row.push(cell.trim());
            if (row.some(value => value)) rows.push(row);
            row = [];
            cell = "";
        } else {
            cell += char;
        }
    }
    row.push(cell.trim());
    if (row.some(value => value)) rows.push(row);
    return rows;
}

function previewTableHtml(rows, limit = 50) {
    if (!rows.length) return `<div class="empty-import-history">ไม่พบข้อมูลในไฟล์</div>`;
    const columnCount = Math.min(Math.max(...rows.map(row => row.length)), 15);
    const header = rows[0].slice(0, columnCount);
    const dataRows = rows.slice(1, limit + 1);
    const colWidths = {
        ONHAND: 90,
        DATE: 90,
        HAWB: 110,
        DEST: 60,
        PICKUP: 140,
        PHONE: 120,
        CONTACT_PERSON: 140,
        OWNER: 100,
        CARRIER: 130,
        DRA: 55,
        QTY: 55,
        CTN: 55,
        WEIGHT: 80
    };
    const thStyle = col => {
        const w = colWidths[col.toUpperCase()];
        return w ? ` style="min-width:${w}px;max-width:${w}px"` : "";
    };
    return `<div class="import-preview-table"><table>\n    <thead><tr>${header.map(value => `<th${thStyle(value || "")} title="${safeHtml(value || "")}">${safeHtml(value || "-")}</th>`).join("")}</tr></thead>\n    <tbody>${dataRows.map(row => `<tr>${Array.from({
        length: columnCount
    }, (_, i) => {
        const v = safeHtml(row[i] || "-");
        return `<td title="${v}">${v}</td>`;
    }).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function openImportPreview(type, csvText, fileName) {
    const rows = parseCsvPreview(csvText);
    if (rows.length < 2) throw new Error("ไม่พบแถวข้อมูลสำหรับ Import");
    state.pendingImport = {
        type: type,
        csvText: csvText,
        fileName: fileName,
        rows: rows
    };
    $("#importPreviewFileName").textContent = fileName;
    $("#importPreviewRowCount").textContent = Math.max(0, rows.length - 1).toLocaleString("th-TH");
    $("#importPreviewTable").innerHTML = previewTableHtml(rows);
    const modal = $("#importPreviewModal");
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    initializeIcons();
}

function openXlsxImportPreview(file, fileBase64) {
    if (!file || !fileBase64) throw new Error("ไม่พบไฟล์ Excel สำหรับ Import");
    const guessedKind = /pickup/i.test(file.name) ? "Pickup Report" : /consol|planning/i.test(file.name) ? "Consol Planning" : "Auto detect";
    state.pendingImport = {
        type: "xlsx",
        fileBase64: fileBase64,
        fileName: file.name,
        rows: []
    };
    $("#importPreviewFileName").textContent = file.name;
    $("#importPreviewRowCount").textContent = "Excel";
    $("#importPreviewTable").innerHTML = `\n    <div class="import-preview-summary">\n      <strong>ตรวจสอบไฟล์ Excel ก่อน Import</strong>\n      <span>${safeHtml(guessedKind)}</span>\n      <small>ระบบจะตรวจรูปแบบ Consol Planning / Pickup Report ตอนยืนยัน และจะแสดงสรุปงานใหม่ งานซ้ำ และงานที่อัปเดตหลังนำเข้า</small>\n    </div>\n    <div class="import-preview-table">\n      <table>\n        <thead><tr><th>รายการตรวจสอบ</th><th>สถานะ</th></tr></thead>\n        <tbody>\n          <tr><td>ชื่อไฟล์</td><td>${safeHtml(file.name)}</td></tr>\n          <tr><td>ขนาดไฟล์</td><td>${Math.round(file.size / 1024).toLocaleString("th-TH")} KB</td></tr>\n          <tr><td>ชนิดที่คาดว่าจะเป็น</td><td>${safeHtml(guessedKind)}</td></tr>\n          <tr><td>ขั้นตอนถัดไป</td><td>กด “นำเข้าข้อมูล / Import” เพื่อให้ระบบอ่านไฟล์และสรุปความเปลี่ยนแปลง</td></tr>\n        </tbody>\n      </table>\n    </div>`;
    const modal = $("#importPreviewModal");
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    initializeIcons();
}

function closeImportPreview() {
    const modal = $("#importPreviewModal");
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
}

async function confirmPendingImport() {
    const pending = state.pendingImport;
    if (!pending) return;
    closeImportPreview();
    if (pending.type === "scd") {
        const data = await api("/api/admin/import-scd", {
            csvText: pending.csvText,
            fileName: pending.fileName
        });
        if (data.duplicateFile) {
            state.pendingImport = null;
            toast(data.message);
            return;
        }
        showImportSummary(data, pending.fileName);
        toast(`Import สำเร็จ: ใหม่ ${data.newJobs} · ซ้ำ ${data.duplicateJobs} · เปลี่ยน ${data.changed}`);
    } else if (pending.type === "xlsx") {
        const data = await api("/api/admin/import-xlsx", {
            fileBase64: pending.fileBase64,
            fileName: pending.fileName
        });
        if (data.duplicateFile) {
            state.pendingImport = null;
            toast(data.message);
            return;
        }
        if (data.dashboard) state.dashboard = data.dashboard;
        const kindLabel = data.kind === "pickup" ? "Pickup Report" : "Consol Planning";
        showImportSummary({
            totalRows: data.imported || 0,
            uniqueRows: data.imported || 0,
            newJobs: data.newJobs || 0,
            changed: data.changedJobs || 0,
            duplicateJobs: Math.max(0, (data.imported || 0) - (data.newJobs || 0) - (data.changedJobs || 0)),
            notIssued: data.notIssued || 0
        }, `${pending.fileName} / ${kindLabel}`);
        const planNote = data.plan ? ` · แผนรอจับคู่: Master ${data.plan.masters} · House ${data.plan.houses}` : "";
        const mergeNote = data.autoMerge?.merged ? ` · รวมงานซ้ำ Pickup+Consol ${data.autoMerge.merged} คู่` : "";
        toast(`Import ${kindLabel} สำเร็จ: งานใหม่ ${data.newJobs || 0} · อัปเดต ${data.changedJobs || 0} รายการ${planNote}${mergeNote}`);
    } else {
        const data = await api("/api/admin/import-flight", {
            csvText: pending.csvText
        });
        showImportSummary({
            totalRows: pending.rows.length - 1,
            uniqueRows: data.imported,
            newJobs: data.imported
        }, pending.fileName);
        toast(`Import สำเร็จ ${data.imported} งาน`);
    }
    state.pendingImport = null;
    await refresh();
    if (state.currentView === "cs-queue") renderCsQueue();
    if (state.currentView === "load-plan") renderLoadPlan();
    if (state.currentView === "attendance") renderAttendance();
}

function calendarStatus(job) {
    const status = String(job.status || "Pending");
    const done = [ "Billed", "ReadyForBilling", "InvoiceSent", "Delivered", "TerminalClosed" ];
    const outbound = [ "ReadyForTerminal", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation" ];
    const inbound = [ "Inbound", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored" ];
    const flightTime = job.flightTime ? new Date(job.flightTime).getTime() : 0;
    if (flightTime && flightTime < Date.now() && !done.includes(status)) return "overdue";
    if (done.includes(status)) return "completed";
    if (outbound.includes(status)) return "outbound";
    if (inbound.includes(status)) return "inbound";
    return "pending";
}

function renderCalendar() {
    const grid = $("#calendarGrid");
    if (!grid || !state.dashboard) return;
    const shown = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
    renderCalendarMeta();
    const year = shown.getFullYear();
    const month = shown.getMonth();
    $("#calendarMonthTitle").textContent = new Intl.DateTimeFormat(state.lang === "th" ? "th-TH" : "en-US", {
        month: "long",
        year: "numeric"
    }).format(shown);
    const firstWeekday = shown.getDay();
    const start = new Date(year, month, 1 - firstWeekday);
    const jobsByDate = new Map;
    for (const job of state.dashboard.jobs || []) {
        if (isDemoJob(job)) continue;
        const key = jobDateKey(job);
        if (!key) continue;
        if (!jobsByDate.has(key)) jobsByDate.set(key, []);
        jobsByDate.get(key).push(job);
    }
    grid.innerHTML = Array.from({
        length: 42
    }, (_, offset) => {
        const date = new Date(start);
        date.setDate(start.getDate() + offset);
        const key = dateInputValue(date);
        const jobs = jobsByDate.get(key) || [];
        const outside = date.getMonth() !== month;
        const today = key === dateInputValue();
        const visible = jobs.slice(0, 5);
        const hasMore = jobs.length > visible.length;
        return `<article class="calendar-day ${outside ? "outside" : ""} ${today ? "today" : ""} ${jobs.length ? "has-jobs" : ""}"\n                     data-calendar-date="${key}" data-job-count="${jobs.length}">\n      <header>\n        <time datetime="${key}">${date.getDate()}</time>\n        ${jobs.length ? `<span class="day-count-badge">${jobs.length} ${localizeText("งาน / jobs")}</span>` : ""}\n      </header>\n      <div class="calendar-jobs">\n        ${visible.map(job => `<button type="button" class="calendar-job ${calendarStatus(job)}"\n            data-calendar-house="${safeHtml(job.houseNumber)}"\n            title="${safeHtml(job.customerName || "-")}">\n          <strong>${safeHtml(job.houseNumber)}</strong>\n          <span>${safeHtml(job.customerName || "-")}</span>\n        </button>`).join("")}\n        ${hasMore ? `<button type="button" class="calendar-more-btn" data-calendar-date="${key}">\n          +${jobs.length - visible.length} ${localizeText("งานอีก / more")} — ดูทั้งหมด\n        </button>` : ""}\n      </div>\n    </article>`;
    }).join("");
    $$("[data-calendar-house]").forEach(button => button.addEventListener("click", e => {
        e.stopPropagation();
        state.selectedHouse = button.dataset.calendarHouse;
        state.orderFilter = "all";
        setView("orders");
        renderOrderCards();
        renderTimeline();
        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }));
    $$("[data-calendar-date]").forEach(el => {
        el.addEventListener("click", e => {
            const dateKey = el.dataset.calendarDate || el.closest("[data-calendar-date]")?.dataset.calendarDate;
            if (!dateKey) return;
            const jobs = jobsByDate.get(dateKey) || [];
            if (!jobs.length) return;
            openCalendarDayModal(dateKey, jobs);
        });
    });
}

function renderCalendarMeta() {
    const dateEl = $("#calendarTodayDate");
    const verEl = $("#calendarAppVersion");
    if (dateEl) {
        const now = new Date;
        dateEl.textContent = new Intl.DateTimeFormat(state.lang === "th" ? "th-TH" : "en-US", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(now);
    }
    if (verEl) verEl.textContent = APP_VERSION;
}

function openCalendarDayModal(dateKey, jobs) {
    const modal = $("#calendarDayModal");
    const title = $("#calendarDayTitle");
    const list = $("#calendarDayJobList");
    if (!modal || !list) return;
    const d = new Date(dateKey + "T00:00:00");
    const dateLabel = new Intl.DateTimeFormat(state.lang === "th" ? "th-TH" : "en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(d);
    title.textContent = `${dateLabel}  (${jobs.length} งาน)`;
    const modalEl = modal.querySelector(".calendar-day-modal");
    if (modalEl) modalEl.classList.toggle("compact", jobs.length > 12);
    const hasSearch = jobs.length > 12;
    function renderJobCards(filtered) {
        list.innerHTML = filtered.map(job => {
            const st = calendarStatus(job);
            const statusLabel = {
                overdue: "OVERDUE",
                completed: "DONE",
                outbound: "OUTBOUND",
                inbound: "INBOUND",
                pending: "PENDING"
            }[st] || st.toUpperCase();
            return `<button class="day-modal-job ${st}" type="button" data-house="${safeHtml(job.houseNumber)}">\n        <div class="dmj-row1">\n          <span class="day-modal-status ${st}">${statusLabel}</span>\n          <strong>${safeHtml(job.houseNumber)}</strong>\n          <b>ดูรายละเอียด →</b>\n        </div>\n        <div class="dmj-row2">\n          <span class="dmj-customer">${safeHtml(job.customerName || "-")}</span>\n          <small>${safeHtml(job.status || "-")}</small>\n        </div>\n      </button>`;
        }).join("") || `<p class="dmj-empty">ไม่พบงานที่ตรงกัน</p>`;
        list.querySelectorAll("[data-house]").forEach(btn => {
            btn.addEventListener("click", () => {
                closeCalendarDayModal();
                state.selectedHouse = btn.dataset.house;
                state.orderFilter = "all";
                setView("orders");
                renderOrderCards();
                renderTimeline();
            });
        });
    }
    let searchBar = modal.querySelector(".dmj-search");
    if (hasSearch && !searchBar) {
        searchBar = document.createElement("div");
        searchBar.className = "dmj-search";
        searchBar.innerHTML = `<input type="search" class="dmj-search-input" placeholder="ค้นหา House / บริษัท..." autocomplete="off">`;
        list.parentNode.insertBefore(searchBar, list);
        searchBar.querySelector("input").addEventListener("input", e => {
            const q = e.target.value.trim().toLowerCase();
            renderJobCards(q ? jobs.filter(j => (j.houseNumber || "").toLowerCase().includes(q) || (j.customerName || "").toLowerCase().includes(q)) : jobs);
        });
    } else if (!hasSearch && searchBar) {
        searchBar.remove();
    }
    renderJobCards(jobs);
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
}

function closeCalendarDayModal() {
    const modal = $("#calendarDayModal");
    if (!modal) return;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
}

function renderImportChanges() {
    const changes = state.dashboard.importChanges || [];
    const html = changes.length ? changes.map(change => `\n      <article class="change-item ${change.changes?.length ? "changed" : "not-issued"} clickable" data-quick-house="${change.houseNumber || ""}">\n        <strong>${function(msg) {
        const map = [ [ "งานใหม่", "งานใหม่ / New job" ], [ "เที่ยวบิน/เวลาปิดเปลี่ยน", "เที่ยวบิน/เวลาปิดเปลี่ยน / Flight changed" ], [ "ปลายทางเปลี่ยน", "ปลายทางเปลี่ยน / Dest changed" ], [ "จำนวนเปลี่ยน", "จำนวนเปลี่ยน / Qty changed" ], [ "ลูกค้าเปลี่ยน", "ลูกค้าเปลี่ยน / Customer changed" ], [ "ยังไม่ออกใบงาน", "ยังไม่ออกใบงาน / Not issued" ], [ "ยืนยันข้อมูล", "ยืนยันข้อมูล / Confirmed" ] ];
        let result = msg || "";
        map.forEach(([th, bi]) => {
            result = result.replace(th, localizeText(bi));
        });
        return result;
    }(change.message)}</strong>\n        <small>${change.customerName || "-"} · ${new Date(change.createdAt).toLocaleString("th-TH")}</small>\n        <div>\n          ${(change.changes || []).map(item => `<span>${item}</span>`).join("")}\n          ${change.notIssued ? `<span class="ci-tag">${localizeText("ยังไม่ออกใบ / Not issued")}</span>` : ""}\n        </div>\n      </article>\n    `).join("") : `<article class="change-item">${localizeText("ยังไม่มีรายการเปลี่ยนแปลง / No flight updates yet")}</article>`;
    $$("#importChangeList, #adminImportChangeList").forEach(el => el.innerHTML = html);
}

// AOT queue (Terminal -> AOT tab). The booking itself is made in AOT's own
// system; these buttons record it here. The form fills the vehicle from the job
// (type from the fleet list) and offers the other Houses on the same vehicle so
// one booking covers the whole truck.
function aotBlockReason(job) {
    if (!job) return "ไม่พบ House";
    if (job.aotApprovedAt) return "อนุมัติคิวแล้ว";
    if (!(job.eiApproved || job.eiApprovedAt)) return "รอ EI อนุมัติ";
    if (!job.wh3PreDispatchReady) return "เอกสาร WH3 ยังไม่ครบ";
    return "";
}

function aotSameVehicleJobs(job) {
    if (!job) return [];
    const key = value => String(value || "").replace(/\s+/g, "").toUpperCase();
    const group = Array.isArray(job.cargoTransferGroup) && job.cargoTransferGroup.length > 1 ? new Set(job.cargoTransferGroup.map(normalizeHouseBarcode)) : null;
    const plate = key(job.vehiclePlate);
    const day = String(job.pickupDate || "").slice(0, 10);
    const done = [ "Closed", "Delivered", "Cancelled", "Billed" ];
    return (state.dashboard?.jobs || []).filter(other => other.houseNumber !== job.houseNumber && !done.includes(other.status) && !other.aotApprovedAt && (
        group ? group.has(other.houseNumber) : Boolean(plate && day && key(other.vehiclePlate) === plate && String(other.pickupDate || "").slice(0, 10) === day)
    )).slice(0, 40);
}

function refreshAotSection(job) {
    const fill = (id, value) => {
        const input = $("#" + id);
        if (!input || !value || (input.value.trim() && !input.dataset.auto)) return;
        input.value = value;
        input.dataset.auto = "1";
    };
    if (job) {
        if (!state.fleetPlates && typeof loadWizardFleetPlates === "function") loadWizardFleetPlates();
        fill("aotVehiclePlate", job.aotVehiclePlate || job.vehiclePlate);
        fill("aotDriverName", job.aotDriverName || job.driverName);
        fill("aotVehicleModel", job.aotVehicleModel || job.vehicleModel);
        fill("aotVehicleType", job.aotVehicleType || job.vehicleType || vehicleTypeForPlate(job.aotVehiclePlate || job.vehiclePlate));
        fill("aotQueueNo", job.aotQueueNo);
        const terminal = $("#terminalDestination");
        const dest = job.terminalDestination || job.destination;
        if (terminal && [ "TG", "TGINT", "BFS" ].includes(dest) && !terminal.dataset.touched) terminal.value = dest;
    }
    const link = $("#aotQueueLink");
    if (link) {
        const url = String(window.SCD_AOT_QUEUE_URL || "");
        link.hidden = !/^https:\/\//.test(url);
        if (!link.hidden) link.href = url;
    }
    const status = $("#aotStatusInfo");
    if (status) {
        const reason = job ? aotBlockReason(job) : "";
        const queue = job?.aotQueueNo ? "คิว " + job.aotQueueNo : "";
        status.innerHTML = !job ? "" : job.aotApprovedAt ? `<strong>อนุมัติคิวแล้ว</strong><span>${safeHtml(queue)}</span>`
            : job.aotBookedAt ? `<strong>จองคิวแล้ว รออนุมัติ</strong><span>${safeHtml(queue || "ยังไม่ได้ใส่เลขคิว AOT")}</span>`
            : reason ? `<strong>ยังจองไม่ได้</strong><span>${safeHtml(reason)}</span>` : `<strong>พร้อมจองคิว</strong><span>จองในระบบ AOT แล้วกด “จองคิวรถ” เพื่อบันทึก</span>`;
    }
    const rulesBox = $("#aotAirlineRule");
    if (rulesBox) {
        const html = job ? airlineWarningsHtml(job, { compact: true }) : "";
        rulesBox.hidden = !html;
        rulesBox.innerHTML = html;
    }
    const list = $("#aotBatchList");
    if (!list) return;
    const others = aotSameVehicleJobs(job);
    list.hidden = !others.length;
    list.innerHTML = others.length ? `<strong>House อื่นบนรถคันเดียวกัน</strong>${others.map(other => {
        const reason = aotBlockReason(other);
        const booked = other.aotBookedAt ? " · จองแล้ว" : "";
        return `<label${reason ? ' class="is-blocked"' : ""}><input type="checkbox" value="${safeHtml(other.houseNumber)}"${reason ? " disabled" : " checked"}> ${safeHtml(other.houseNumber)} <small>${safeHtml(other.customerName || "")}${booked}${reason ? " · " + safeHtml(reason) : ""}</small></label>`;
    }).join("")}<small id="aotBatchSummary"></small>` : "";
    updateAotBatchSummary();
}

function updateAotBatchSummary() {
    const out = $("#aotBatchSummary");
    if (!out) return;
    const n = $$("#aotBatchList input:checked").length;
    out.textContent = n ? `จะบันทึกพร้อมกัน ${n + 1} House` : "";
}

async function submitAotBooking(approved) {
    const main = normalizeHouseBarcode($("#terminalHouse").value);
    if (!main) throw new Error("เลือกหรือสแกน House ก่อน");
    const houses = [ main, ...$$("#aotBatchList input:checked").map(box => box.value) ];
    const body = {
        terminalDestination: $("#terminalDestination").value,
        vehiclePlate: $("#aotVehiclePlate").value.trim(),
        driverName: $("#aotDriverName").value.trim(),
        vehicleModel: $("#aotVehicleModel").value.trim(),
        vehicleType: $("#aotVehicleType").value.trim(),
        aotQueueNo: $("#aotQueueNo")?.value.trim() || "",
        approved
    };
    const failed = [];
    for (const houseNumber of houses) {
        try { await api("/api/outbound/aot-booking", { ...body, houseNumber }); }
        catch (error) { failed.push(`${houseNumber}: ${error.message}`); }
    }
    refreshAotSection(findExactJob(main));
    const ok = houses.length - failed.length;
    const verb = approved ? "อนุมัติคิว" : "จองคิวรถ";
    if (failed.length && !ok) throw new Error(`${verb}ไม่สำเร็จ — ${failed.join(" · ")}`);
    toast(failed.length ? `${verb}แล้ว ${ok} House · ไม่สำเร็จ ${failed.length}: ${failed.join(" · ")}` : `${verb}แล้ว ${ok} House`);
}

function updateTerminalRequirements() {
    const input = $("#lithiumDoc");
    if (!input) return;
    const house = normalizeHouseBarcode($("#terminalHouse").value);
    const job = findExactJob(house);
    const label = $("#lithiumDocLabel");
    if (job?.requiresLithiumDocs) {
        input.required = true;
        label.textContent = "เอกสารลิเธียม / Permit (บังคับ / Required)";
    } else {
        input.required = false;
        label.textContent = "เอกสารเพิ่มเติม / Optional document";
    }
    const info = $("#terminalJobInfo");
    if (info) {
        info.innerHTML = job ? `<strong>${job.houseNumber} / ${job.status}</strong><span>Flight ${job.flightNo || "-"} · ${job.redFlag ? "เสี่ยงเกิน 4 ชั่วโมง" : "อยู่ในเวลา"}</span>` : `<strong>ไม่พบ House</strong><span>กรุณากรอกหรือยิงบาร์โค้ดให้ถูกต้อง</span>`;
    }
    refreshAotSection(job);
    const locationInfo = $("#outboundLocationInfo");
    if (locationInfo) {
        locationInfo.innerHTML = job ? `<strong>Location: ${job.locationId || "ยังไม่มีพิกัด"}</strong><span>${job.outboundFoundAt ? "สแกนเจอป้ายแล้ว" : "ไปที่ Location แล้วสแกนยืนยันก่อน Pick"}</span>` : `<strong>Location: -</strong><span>เลือก House ก่อน</span>`;
    }
}

function updateInboundInfo() {
    const job = findExactJob($("#scanHouse")?.value);
    renderInboundReceiptPanel(job);
    FlightUI.sync(job);
    const info = $("#inboundJobInfo");
    const locationInfo = $("#currentLocationInfo");
    if (info) {
        info.innerHTML = job ? `<strong>${job.houseNumber} / ${job.status}</strong><span>${job.customerName || "-"} · ${job.flightNo || "-"}</span>` : `<strong>ไม่พบ House</strong><span>กรุณาสแกนหรือกรอก House Number</span>`;
    }
    if (locationInfo) {
        locationInfo.innerHTML = job ? `<strong>Location ปัจจุบัน: ${job.locationId || "ยังไม่ได้จัดเก็บ"}</strong><span>${job.locationMovedAt ? `ย้ายล่าสุด ${job.locationMovedAt}` : "ล็อกหรือย้าย Location ได้จากเมนู"}</span>` : `<strong>Location ปัจจุบัน: -</strong><span>ยังไม่พบงาน</span>`;
    }
}

function showOpsSection(target) {
    const button = $(`[data-ops-target="${target}"]`);
    const panel = button?.closest(".panel");
    if (!panel) return;
    panel.querySelectorAll("[data-ops-target]").forEach(item => item.classList.toggle("active", item.dataset.opsTarget === target));
    panel.querySelectorAll("[data-ops-section]").forEach(section => section.classList.toggle("active", section.dataset.opsSection === target));
}

function showRolePanel(role) {
    $$(".ops-main-card").forEach(button => button.classList.toggle("active", button.dataset.roleTarget === role));
    $$("[data-role-panel]").forEach(panel => panel.classList.toggle("active", panel.dataset.rolePanel === role));
}

function renderCargoIssueState(job) {
    const banner = $("#cargoIssueBanner");
    const button = $("#issueCargoBtn");
    if (!banner || !button) return;
    if (!job) {
        banner.classList.remove("issued");
        banner.querySelector("strong").textContent = "ยังไม่มีงานให้เลือก";
        banner.querySelector("span").textContent = "เลือกงานด้านซ้ายก่อนออกใบ Cargo / Select an order first.";
        button.disabled = true;
        button.textContent = "ออกใบ Cargo";
        return;
    }
    const issued = Boolean(job.cargoIssuedAt);
    banner.classList.toggle("issued", issued);
    banner.querySelector("strong").textContent = issued ? "ออกใบ Cargo แล้ว" : "ยังไม่ออกใบ Cargo";
    banner.querySelector("span").textContent = issued ? `ออกเมื่อ ${new Date(job.cargoIssuedAt).toLocaleString("th-TH")} / Ready to print or reprint.` : "งานนี้มาจากไฟล์แล้ว ต้องออกใบก่อนส่งให้คนขับ / Issue Cargo form before dispatch.";
    if (!job.csConfirmed) {
        button.disabled = true;
        button.textContent = "รอ CS ยืนยัน Invoice";
        banner.querySelector("span").textContent = "งานนี้ยังไม่ได้รับการยืนยัน Invoice จากทีม CS — กรุณารอ CS Confirm ก่อนออกใบ";
        banner.classList.remove("issued");
        return;
    }
    button.disabled = false;
    button.textContent = issued ? "ดู/พิมพ์ใบ Cargo" : "ออกใบ Cargo";
}

// Partial unload (SRS 6): the WH3 lead lets the Houses with complete permits
// unload first; the rest stay on the truck until their documents arrive.
function truckRoundJobs(job) {
    const id = window.TransportRounds?.identity(job)?.id;
    if (!id) return [ job ];
    return (state.dashboard?.jobs || []).filter(item => String(item.driverId || "") === String(job.driverId || "") && window.TransportRounds.identity(item).id === id);
}
function renderPartialUnload(job) {
    const box = $("#orderPartialUnload");
    if (!box) return;
    const role = currentWebUser()?.role || "";
    const round = job ? truckRoundJobs(job) : [];
    const waiting = job && job.status === "AwaitingReleaseDocument" && !job.releaseDocumentReceivedAt;
    const held = round.filter(item => item.heldOnTruck);
    box.hidden = !(job && (held.length || (waiting && round.length > 1 && [ "WH3_TeamLeader", "Admin" ].includes(role))));
    if (box.hidden) return;
    const approval = job.partialUnloadApproval;
    box.innerHTML = `<div class="ship-doc-head"><h3>ลงของบางส่วน</h3>${held.length ? `<span class="ship-doc-pill doing">ค้างบนรถ ${held.length} House</span>` : ""}</div>
      ${approval ? `<small>อนุมัติโดย ${safeHtml(approval.byName || approval.by)} · ${safeHtml(formatBangkok(approval.at))} · ${safeHtml(approval.reason)}</small>` : `<small>ค่าเริ่มต้นคือรอใบตรวจปล่อยครบทุก House ถ้าไฟล์ทด่วน หัวหน้าคลังเลือก House ที่เอกสารยังไม่ครบให้ค้างไว้บนรถ แล้วลงเฉพาะ House ที่ครบก่อน</small>`}
      ${waiting && [ "WH3_TeamLeader", "Admin" ].includes(role) && round.length > 1 ? `<form class="partial-unload-form" data-house="${safeHtml(job.houseNumber)}">
        <fieldset><legend>House บนรถคันนี้ · ติ๊ก House ที่ต้องค้างไว้บนรถ</legend>
          ${round.map(item => `<label><input type="checkbox" name="held" value="${safeHtml(item.houseNumber)}" ${item.heldOnTruck ? "checked" : ""}> ${safeHtml(item.houseNumber)} <small>${safeHtml(item.customerName || "")}</small></label>`).join("")}
          <input name="reason" placeholder="เหตุผล เช่น ไฟล์ทด่วน ต้องลงก่อน" required minlength="5">
        </fieldset>
        <div class="ship-doc-actions"><button type="submit" class="primary-button">อนุมัติลงของบางส่วน</button></div>
      </form>` : ""}`;
}

document.addEventListener("submit", event => {
    const form = event.target.closest?.(".partial-unload-form");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        const heldHouseNumbers = [ ...form.querySelectorAll('input[name="held"]:checked') ].map(input => input.value);
        await api("/api/dock/partial-unload", { houseNumber: form.dataset.house, heldHouseNumbers, reason: form.querySelector('input[name="reason"]').value.trim() });
        toast(`อนุมัติแล้ว · ค้างบนรถ ${heldHouseNumbers.length} House`);
        await refresh();
    });
});

// QR for subcontractor / customer trucks (SRS 6): view-only status page plus
// "arrived at WH3" report, expiring link, revocable.
let truckLinksCache = null;
async function loadTruckLinks(force = false) {
    if (truckLinksCache && !force) return truckLinksCache;
    try { truckLinksCache = (await api("/api/truck-link", null, "GET")).links || []; } catch (error) { truckLinksCache = []; }
    return truckLinksCache;
}
function renderTruckLink(job) {
    const box = $("#orderTruckLink");
    if (!box) return;
    const allowed = [ "Admin", "Executive", "Team_Transport", "WH3_TeamLeader", "WH_Staff" ].includes(currentWebUser()?.role || "");
    box.hidden = !(job && allowed && ![ "Cancelled", "Billed", "InvoiceSent" ].includes(job.status));
    if (box.hidden) return;
    const draw = links => {
        const mine = (links || []).filter(link => link.houseNumbers.includes(job.houseNumber));
        box.innerHTML = `<div class="ship-doc-head"><h3>QR รถร่วม / รถลูกค้า</h3>${mine.length ? `<span class="ship-doc-pill doing">ใช้งานอยู่ ${mine.length}</span>` : ""}</div>
          <small>คนขับสแกนแล้วเห็นสถานะเฉพาะรถคันนี้ และกดแจ้งถึงคลังได้ ไม่ต้องมีบัญชี</small>
          ${mine.map(link => `<p class="ei-row-note">รถ ${safeHtml(link.vehiclePlate)} · ${safeHtml(link.houseNumbers.join(", "))} · หมดอายุ ${safeHtml(formatBangkok(link.expiresAt))}${link.arrivedReportedAt ? ` · แจ้งถึงคลัง ${safeHtml(formatBangkok(link.arrivedReportedAt))}` : ""} <button type="button" class="ghost-button" data-truck-revoke="${safeHtml(link.id)}">ยกเลิกลิงก์</button></p>`).join("")}
          <form class="truck-link-form lithium-form" data-house="${safeHtml(job.houseNumber)}">
            <label>ทะเบียนรถ<input name="plate" required value="${safeHtml(job.vehiclePlate || "")}"></label>
            <label>บริษัทรถหรือลูกค้า<input name="company" placeholder="เช่น ขนส่งรถร่วม หรือ ชื่อลูกค้า"></label>
            <label>ชื่อคนขับ<input name="driver" value="${safeHtml(job.driverName || "")}"></label>
            <label>House บนรถคันนี้ (คั่นด้วยจุลภาค)<input name="houses" value="${safeHtml(job.houseNumber)}"></label>
            <label>ใช้ได้กี่ชั่วโมง<select name="hours"><option value="24">24 ชั่วโมง</option><option value="48" selected>48 ชั่วโมง</option><option value="72">72 ชั่วโมง</option></select></label>
            <div class="ship-doc-actions"><button type="submit" class="primary-button">สร้าง QR</button></div>
            <p class="truck-link-result" role="status"></p>
          </form>`;
    };
    draw(truckLinksCache);
    loadTruckLinks().then(draw);
}
document.addEventListener("submit", event => {
    const form = event.target.closest?.(".truck-link-form");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        const houses = form.querySelector('input[name="houses"]').value.split(/[\s,]+/).filter(Boolean);
        const data = await api("/api/truck-link", { houseNumbers: houses, vehiclePlate: form.querySelector('input[name="plate"]').value.trim(), company: form.querySelector('input[name="company"]').value.trim(), driverName: form.querySelector('input[name="driver"]').value.trim(), hours: Number(form.querySelector('select[name="hours"]').value) });
        const qrUrl = `/truck-qr#t=${encodeURIComponent(data.token)}&plate=${encodeURIComponent(data.link.vehiclePlate)}`;
        truckLinksCache = null;
        await loadTruckLinks(true);
        renderTruckLink(findJob());
        const result = $("#orderTruckLink .truck-link-result");
        if (result) result.innerHTML = `<a href="${safeHtml(qrUrl)}" target="_blank" rel="noopener">เปิด QR เพื่อพิมพ์หรือให้คนขับสแกน</a> · ลิงก์นี้แสดงครั้งเดียว`;
        toast("สร้าง QR แล้ว");
    });
});
document.addEventListener("click", event => {
    const revoke = event.target.closest?.("[data-truck-revoke]");
    if (!revoke) return;
    runAction(revoke, async () => {
        await api("/api/truck-link/revoke", { id: revoke.dataset.truckRevoke });
        await loadTruckLinks(true);
        renderTruckLink(findJob());
        toast("ยกเลิกลิงก์แล้ว");
    });
});

// Cancel after customs clearance (SRS 6): photo of the customs return
// request, reason for billing and statistics, and a return job for Transport.
const CUSTOMS_CANCEL_CATEGORIES = { CustomerCancelled: "ลูกค้ายกเลิก", DocumentError: "เอกสารผิดพลาด", FlightCancelled: "ยกเลิกหรือเปลี่ยนไฟล์ท", CargoProblem: "สินค้ามีปัญหา", Other: "อื่นๆ" };
function renderCustomsReturn(job) {
    const box = $("#orderCustomsReturn");
    if (!box) return;
    const role = currentWebUser()?.role || "";
    const done = job?.customsCancellation;
    const cleared = job && (job.releaseDocumentReceivedAt || job.eiApprovedAt || job.eiApproved);
    const canCancel = [ "Admin", "Executive", "Team_Transport", "CS" ].includes(role) && cleared && job.status !== "Cancelled" && ![ "InvoiceDrafted", "InvoiceSent", "Billed" ].includes(job.status);
    box.hidden = !(done || canCancel || job?.returnOfHouse);
    if (box.hidden) return;
    if (job.returnOfHouse) {
        box.innerHTML = `<div class="ship-doc-head"><h3>งานตีกลับ</h3><span class="ship-doc-pill doing">รอจัดรถ</span></div><small>สร้างจากการยกเลิก House ${safeHtml(job.returnOfHouse)} หลังผ่านศุลกากร · ปลายทาง ${safeHtml(job.endPlace || "-")}${job.cancellationChargeable ? " · เรียกเก็บค่าบริการ" : ""}</small>`;
        return;
    }
    if (done) {
        box.innerHTML = `<div class="ship-doc-head"><h3>ยกเลิกหลังผ่านศุลกากร</h3><span class="ship-doc-pill">ยกเลิกแล้ว</span></div>
          <ul class="ship-doc-reasons"><li>สาเหตุ: ${safeHtml(done.categoryLabel)} · ${safeHtml(done.reason)}</li><li>งานตีกลับ: ${safeHtml(done.returnHouseNumber)} (${done.destination === "WH3" ? "เข้าคลัง WH3" : "กลับโรงงาน"})</li><li>${done.chargeable ? "เรียกเก็บค่าบริการ" : "ไม่เรียกเก็บค่าบริการ"}</li></ul>
          <small>${safeHtml(formatBangkok(done.at))} · ${safeHtml(done.byName || done.by)}</small>`;
        return;
    }
    box.innerHTML = `<div class="ship-doc-head"><h3>ยกเลิกหลังผ่านศุลกากร</h3></div>
      <small>งานนี้ผ่านพิธีการศุลกากรแล้ว ถ้ายกเลิก ต้องแนบรูปเอกสารคำร้องขอตรวจรับคืน ระบบจะสร้างงานจัดรถตีกลับให้</small>
      <form class="customs-cancel-form lithium-form" data-house="${safeHtml(job.houseNumber)}">
        <label>สาเหตุ<select name="category" required><option value="">เลือกสาเหตุ</option>${Object.entries(CUSTOMS_CANCEL_CATEGORIES).map(([code, label]) => `<option value="${code}">${label}</option>`).join("")}</select></label>
        <label>รายละเอียด<input name="reason" required minlength="5" placeholder="เช่น ลูกค้าแจ้งยกเลิก shipment ทางอีเมล"></label>
        <label>ตีกลับไปที่<select name="destination" required><option value="Factory">โรงงานหรือลูกค้า</option><option value="WH3">คลัง WH3</option></select></label>
        <label><span><input type="checkbox" name="chargeable" checked> เรียกเก็บค่าบริการ</span></label>
        <label>รูปเอกสารคำร้องขอตรวจรับคืนจากศุลกากร<input name="files" type="file" accept="image/*,application/pdf" capture="environment" multiple required></label>
        <div class="ship-doc-actions"><button type="submit" class="ghost-button danger">ยกเลิกและสร้างงานตีกลับ</button></div>
      </form>`;
}
document.addEventListener("submit", event => {
    const form = event.target.closest?.(".customs-cancel-form");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        if (!await showWhConfirm(`ยืนยันยกเลิก House ${form.dataset.house} และสร้างงานตีกลับ?`)) return;
        const returnRequestFiles = await filesToCompressedBase64(form.querySelector('input[name="files"]'));
        const data = await api("/api/jobs/customs-cancel", { houseNumber: form.dataset.house, category: form.querySelector('select[name="category"]').value, reason: form.querySelector('input[name="reason"]').value.trim(), destination: form.querySelector('select[name="destination"]').value, chargeable: form.querySelector('input[name="chargeable"]').checked, returnRequestFiles });
        toast(`ยกเลิกแล้ว · สร้างงานตีกลับ ${data.returnJob.houseNumber}`);
        await refresh();
    });
});

// Admin cancels one job before pickup (wrong order, duplicate, test job).
const ADMIN_CANCEL_BEFORE_PICKUP = [ "Pending", "PendingCSApproval", "CSApproved", "ConfirmedByPlan", "CSRejected", "Rejected", "Assigned", "PickupStarted", "EnRouteToPickup" ];
function renderAdminCancel(job) {
    const box = $("#orderAdminCancel");
    if (!box) return;
    const allowed = [ "Admin", "Executive" ].includes(currentWebUser()?.role || "");
    if (job?.status === "Cancelled" && job.cancelledFromStatus) {
        box.hidden = false;
        box.innerHTML = `<div class="ship-doc-head"><h3>ยกเลิกงานแล้ว</h3><span class="ship-doc-pill">ยกเลิกแล้ว</span></div>
          <small>เหตุผล: ${safeHtml(job.cancelReason || "-")} · ${safeHtml(job.cancelledBy || "-")} · ${safeHtml(formatBangkok(job.cancelledAt))}</small>`;
        return;
    }
    box.hidden = !(job && allowed && ADMIN_CANCEL_BEFORE_PICKUP.includes(job.status));
    if (box.hidden) return;
    box.innerHTML = `<div class="ship-doc-head"><h3>ยกเลิกงานนี้</h3></div>
      <small>ใช้ได้ก่อนคนขับรับสินค้าเท่านั้น เช่น เปิดงานผิด งานซ้ำ ลูกค้ายกเลิก หรืองานทดสอบ · ยกเลิกแล้วย้อนกลับไม่ได้</small>
      <form class="admin-cancel-form lithium-form" data-house="${safeHtml(job.houseNumber)}">
        <label>เหตุผล<input name="reason" required minlength="5" placeholder="เช่น ลูกค้าแจ้งยกเลิกทางอีเมล"></label>
        <div class="ship-doc-actions"><button type="submit" class="ghost-button danger">ยกเลิกงาน</button></div>
      </form>`;
}
document.addEventListener("submit", event => {
    const form = event.target.closest?.(".admin-cancel-form");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        const reason = form.querySelector('input[name="reason"]').value.trim();
        if (!await showWhConfirm(`ยืนยันยกเลิก House ${form.dataset.house}? ยกเลิกแล้วย้อนกลับไม่ได้`)) return;
        await api("/api/admin/cancel-job", { houseNumber: form.dataset.house, reason });
        toast(`ยกเลิก House ${form.dataset.house} แล้ว`);
        await refresh();
    });
});

// Master / Flight change (SRS 5.3): QC scans House (top) + Master (bottom).
function pairScanNeeded(job) {
    const clean = value => String(value || "").replace(/[\s-]/g, "").toUpperCase();
    const now = { master: clean(job.mawbNumber || job.masterNumber), flight: clean(job.flightNo) };
    const base = job.pairScanRef || job.qaApproval?.reference;
    if (base) return base.master !== now.master || base.flight !== now.flight;
    const since = Date.parse(job.pairScanAt || job.qaApproval?.approvedAt || 0) || 0;
    return [ ...(job.flightChangeHistory || []), ...(job.masterChangeHistory || []) ].some(change => (Date.parse(change.at || change.changedAt || 0) || 0) > since);
}
function renderPairScan(job) {
    const box = $("#orderPairScan");
    if (!box) return;
    const needed = Boolean(job) && pairScanNeeded(job);
    const lastFail = (job?.pairScanHistory || []).slice(-1)[0];
    box.hidden = !needed;
    if (!needed) return;
    const canScan = [ "QA_Inspector", "Check_House", "Admin" ].includes(currentWebUser()?.role || "");
    box.innerHTML = `<div class="ship-doc-head"><h3>ต้องสแกนคู่บาร์โค้ด</h3><span class="ship-doc-pill doing">ห้ามปล่อยสินค้า</span></div>
      <small>Master หรือ Flight เปลี่ยนหลังตรวจ QC · Master ล่าสุด ${safeHtml(job.mawbNumber || job.masterNumber || "-")} · Flight ${safeHtml(job.flightNo || "-")}</small>
      ${lastFail && !lastFail.ok ? `<p class="ei-row-note">สแกนครั้งล่าสุดไม่ตรง: บน ${safeHtml(lastFail.houseCode)} · ล่าง ${safeHtml(lastFail.masterCode)}</p>` : ""}
      <small>${canScan ? "เปิดแอปมือถือ แท็บ แท็ก/QC ค้นหา House นี้ แล้วสแกนบาร์โค้ดบน (House) และล่าง (Master)" : "ให้ QC หรือ Check House สแกนคู่บาร์โค้ดในแอปมือถือ แท็บ แท็ก/QC"}</small>`;
}

// Lithium release (SRS 4.3.2): document attached + Console Office scan.
function renderLithiumCard(job) {
    const box = $("#orderLithium");
    if (!box) return;
    // Lithium and DG share one card: document + Console Office scan before release.
    const lithium = job && (job.isLithium || job.requiresLithiumDocs || /lithium/i.test(String(job.productType || "")));
    const dg = job && !lithium && (job.cargoType === "dg" || /^DG$/i.test(String(job.dgType || "")) || job.isDangerousGoods || /dangerous/i.test(String(job.productType || "")));
    box.hidden = !(lithium || dg);
    if (box.hidden) return;
    const k = lithium ? { prefix: "lithium", label: "Lithium", doc: "เอกสาร Lithium (MSDS หรือ UN38.3)", re: /^(LithiumDocument|LithiumMSDS|MSDS)/i }
        : { prefix: "dg", label: "DG", doc: "เอกสาร DG (DGD หรือ MSDS)", re: /^(DGDocument|DGD|MSDS)/i };
    const role = currentWebUser()?.role || "";
    const canConfirm = [ "Console_Office", "Admin" ].includes(role);
    const hasDoc = (job[k.prefix + "DocumentFileIds"] || []).length > 0 || (state.dashboard?.attachments || []).some(file => file.houseNumber === job.houseNumber && k.re.test(file.fileType || ""));
    const confirmedAt = job[k.prefix + "ConsoleConfirmedAt"], confirmedBy = job[k.prefix + "ConsoleConfirmedByName"];
    box.innerHTML = `<div class="ship-doc-head"><h3>สินค้า ${k.label}</h3>${confirmedAt ? '<span class="ship-doc-pill done">Console ยืนยันแล้ว</span>' : '<span class="ship-doc-pill doing">รอ Console ยืนยัน</span>'}</div>
      <ul class="ship-doc-reasons"><li>${k.doc}: ${hasDoc ? "แนบแล้ว" : "ยังไม่แนบ"}</li><li>Console Office สแกนยืนยัน: ${confirmedAt ? `${safeHtml(formatBangkok(confirmedAt))}${confirmedBy ? " · " + safeHtml(confirmedBy) : ""}` : "ยังไม่ยืนยัน"}</li></ul>
      <small>ปล่อยสินค้า (Picking, Load bay, Transfer, Close) ได้เมื่อครบทั้งสองข้อ และผ่าน QC แล้ว</small>
      ${canConfirm && !confirmedAt ? `<form class="lithium-form" data-house="${safeHtml(job.houseNumber)}">
        <label>สแกนบาร์โค้ด House<input name="scanned" autocomplete="off" placeholder="ยิงบาร์โค้ดหรือพิมพ์เลข House" required></label>
        <label>แนบ${k.doc}${hasDoc ? " (แนบแล้ว เพิ่มได้)" : ""}<input name="files" type="file" accept="image/*,application/pdf" multiple ${hasDoc ? "" : "required"}></label>
        <div class="ship-doc-actions"><button type="submit" class="primary-button">ยืนยันสินค้า ${k.label}</button></div>
      </form>` : ""}`;
}

document.addEventListener("submit", event => {
    const form = event.target.closest?.(".lithium-form");
    if (!form) return;
    event.preventDefault();
    runAction(event.submitter, async () => {
        const documentFiles = await filesToCompressedBase64(form.querySelector('input[name="files"]'));
        await api("/api/lithium/confirm", { houseNumber: form.dataset.house, scannedCode: form.querySelector('input[name="scanned"]').value.trim(), documentFiles });
        toast("Console ยืนยันสินค้าแล้ว");
        await refresh();
    });
});

// Shipping / EI document status (In progress with reasons, or Completed).
const SHIP_DOC_REASONS = { NoInvoice: "ยังไม่ได้ Invoice จากลูกค้า", CustomerNotConfirmed: "ลูกค้ายังไม่ยืนยันเอกสารหรือใบขน", CustomsFeePending: "รอการชำระค่าธรรมเนียมศุลกากร", ShippingInTransit: "Shipping อยู่ระหว่างเดินทาง", Other: "อื่นๆ" };
function renderShippingDocs(job) {
    const box = $("#orderShippingDocs");
    if (!box) return;
    const role = currentWebUser()?.role || "";
    const canEdit = [ "Admin", "Executive", "EI_Customer", "CS" ].includes(role);
    box.hidden = !job;
    if (!job) return;
    const status = job.shippingDocStatus || {};
    const label = status.state === "Completed" ? `<span class="ship-doc-pill done">เสร็จแล้ว</span>` : status.state === "InProgress" ? `<span class="ship-doc-pill doing">กำลังทำ</span>` : `<span class="ship-doc-pill">ยังไม่เริ่ม</span>`;
    const reasons = (status.reasons || []).map(code => `<li>${safeHtml(SHIP_DOC_REASONS[code] || code)}${code === "Other" && status.note ? `: ${safeHtml(status.note)}` : ""}</li>`).join("");
    const when = status.updatedAt ? `<small>อัปเดต ${safeHtml(formatBangkok(status.updatedAt))}${status.updatedByName ? ` · ${safeHtml(status.updatedByName)}` : ""}</small>` : "";
    box.innerHTML = `<div class="ship-doc-head"><h3>เอกสาร Shipping · EI</h3>${label}</div>${reasons ? `<ul class="ship-doc-reasons">${reasons}</ul>` : ""}${when}
      ${canEdit ? `<form class="ship-doc-form" data-house="${safeHtml(job.houseNumber)}">
        <fieldset><legend>สาเหตุที่ยังไม่เสร็จ</legend>
          ${Object.entries(SHIP_DOC_REASONS).map(([code, text]) => `<label><input type="checkbox" name="reason" value="${code}" ${(status.reasons || []).includes(code) ? "checked" : ""}> ${safeHtml(text)}</label>`).join("")}
          <input name="note" placeholder="หมายเหตุ (บังคับเมื่อเลือก อื่นๆ)" value="${safeHtml(status.note || "")}">
        </fieldset>
        <div class="ship-doc-actions"><button type="submit" name="state" value="InProgress" class="ghost-button">บันทึก: กำลังทำ</button><button type="submit" name="state" value="Completed" class="primary-button">เอกสารเสร็จแล้ว</button></div>
      </form>` : ""}`;
}

async function submitShippingDocs(form, docState) {
    const reasons = [ ...form.querySelectorAll('input[name="reason"]:checked') ].map(input => input.value);
    const data = await api("/api/shipping/doc-status", { houseNumber: form.dataset.house, state: docState, reasons: docState === "Completed" ? [] : reasons, note: form.querySelector('input[name="note"]').value.trim() });
    (data.jobs || []).forEach(saved => {
        const list = state.dashboard?.jobs || [];
        const i = list.findIndex(job => job.houseNumber === saved.houseNumber);
        if (i >= 0) list[i] = saved;
    });
    toast(docState === "Completed" ? "บันทึก: เอกสาร Shipping เสร็จแล้ว" : "บันทึกสถานะเอกสาร Shipping แล้ว");
    await refresh();
}

document.addEventListener("submit", event => {
    const form = event.target.closest?.(".ship-doc-form");
    if (!form) return;
    event.preventDefault();
    const button = event.submitter;
    runAction(button, () => submitShippingDocs(form, button?.value || "InProgress"));
});

// NEW / changed badges (SRS 3.3): per browser, compared with the last time
// this user opened the House. The first run only records what exists.
const SEEN_JOBS_KEY = "scdSeenJobs";
function seenJobs() {
    try { return JSON.parse(localStorage.getItem(SEEN_JOBS_KEY) || "null"); } catch (error) { return null; }
}
function saveSeenJobs(map) {
    try { localStorage.setItem(SEEN_JOBS_KEY, JSON.stringify(map)); } catch (error) {}
}
function primeSeenJobs(jobs) {
    if (seenJobs()) return;
    saveSeenJobs(Object.fromEntries((jobs || []).map(job => [ job.houseNumber, job.updatedAt || job.createdAt || "" ])));
}
function markJobSeen(job) {
    if (!job) return;
    const map = seenJobs() || {};
    if (map[job.houseNumber] === (job.updatedAt || job.createdAt || "")) return;
    map[job.houseNumber] = job.updatedAt || job.createdAt || "";
    saveSeenJobs(map);
}
// Next-trip links on the tracking page: a waiting next trip names its truck; round 1 names the trip after it.
function nextTripTagHtml(job) {
    if (job.nextTripWait) return '<span class="job-flag job-next-trip" title="' + safeHtml(nextTripBannerText(job)) + '">เที่ยวต่อ · รอ ' + safeHtml(job.nextTripWait.vehiclePlate || "รถเที่ยวแรก") + '</span>';
    if (job.nextTrip) return '<span class="job-flag job-next-trip" title="' + safeHtml(nextTripBannerText(job)) + '">มีเที่ยวต่อ</span>';
    return "";
}
function nextTripBannerText(job) {
    const w = job.nextTripWait;
    if (w) {
        const plate = w.vehiclePlate ? " " + w.vehiclePlate : "";
        return "รอรถเที่ยวแรก ·" + plate + (w.bay ? " อยู่" + w.bay + " ยังขนลงไม่เสร็จ" : w.atWh3 ? " ถึง WH3 แล้ว ยังขนลงไม่เสร็จ" : " ยังไม่ถึง WH3");
    }
    const t = job.nextTrip;
    if (!t) return "";
    const by = t.unloadByAt ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t.unloadByAt)) : "";
    return "หลังขนลง ไปรับ " + (t.houses || []).join(", ") + (t.flightNo ? " · " + t.flightNo : "") + (by ? " · ควรขนลงเสร็จก่อน " + by : "");
}
function renderNextTripBanner(job) {
    // Full width under the header card's photos button, not squeezed into the title column.
    const head = document.getElementById("selectedOrderPhotos");
    if (!head) return;
    let box = document.getElementById("selectedNextTrip");
    const text = job ? nextTripBannerText(job) : "";
    if (!text) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("p"); box.id = "selectedNextTrip"; box.className = "next-trip-banner"; head.insertAdjacentElement("afterend", box); }
    box.textContent = text;
}

function jobChangeBadge(job) {
    const map = seenJobs();
    if (!map) return "";
    const seen = map[job.houseNumber];
    const stamp = job.updatedAt || job.createdAt || "";
    if (seen === undefined) return '<span class="job-flag job-new">NEW</span>';
    return stamp && stamp > seen ? '<span class="job-flag job-changed">อัปเดต</span>' : "";
}

// Airline rules (public/legacy/airline-rules.js) and the contacts that belong to
// a job: airline, terminal, and the shipper's pickup / customs / handler agents.
function airlineWarningsHtml(job, { compact = false } = {}) {
    const rules = window.AirlineRules;
    if (!rules || !job) return "";
    const list = rules.warnings(job);
    if (!list.length) return "";
    const shown = compact ? list.filter(w => w.level !== "info").concat(list.filter(w => w.level === "info").slice(0, 2)) : list;
    return `<ul class="airline-rules">${shown.map(w => `<li class="airline-rule ${w.level}">${safeHtml(w.text)}</li>`).join("")}</ul>`;
}

function renderAirlineRulesCard(job) {
    const box = $("#orderAirlineRules");
    if (!box) return;
    const rules = window.AirlineRules;
    const code = rules && job ? rules.codeFor(job) : "";
    const item = code ? rules.info(code) : null;
    const html = item ? airlineWarningsHtml(job) : "";
    box.hidden = !html;
    if (box.hidden) return;
    const danger = rules.warnings(job).some(w => w.level === "danger");
    box.innerHTML = `<div class="ship-doc-head"><h3>กฎสายการบิน ${safeHtml(item.code)}${item.name ? " · " + safeHtml(item.name) : ""}</h3><span class="ship-doc-pill ${danger ? "doing" : ""}">${safeHtml((item.terminals || []).join(" / ") || "-")}${item.prefix ? " · Prefix " + safeHtml(item.prefix) : ""}</span></div>${html}`;
}

const contactKeyText = value => String(value || "").toUpperCase()
    .replace(/\((?:THAILAND|THAI)\)|\b(?:THAILAND|CO|LTD|LIMITED|PUBLIC|PCL|INC|CORP|COMPANY|GROUP|THE)\b|[^A-Z0-9ก-๙]+/g, " ")
    .replace(/\s+/g, " ").trim();

function contactsForJob(job) {
    if (!job || !state.contactsLoaded) return [];
    const code = window.AirlineRules?.codeFor(job) || "";
    const terminal = window.AirlineRules?.jobTerminal(job) || "";
    const terminalSheet = terminal === "TGINT" ? "INTER" : terminal;
    const customer = contactKeyText(job.customerName);
    const head = customer.split(" ").find(word => word.length >= 3) || "";
    const sameShipper = text => {
        const shipper = contactKeyText(String(text || "").replace(/^Shipper:\s*/i, "").split("·")[0]);
        if (!customer || !shipper) return false;
        return shipper === customer || shipper.startsWith(customer) || customer.startsWith(shipper) || Boolean(head && shipper.split(" ")[0] === head);
    };
    const groups = [];
    const agents = state.contacts.filter(c => (c.category === "Agent" && sameShipper(c.note)) || (c.category === "Permit" && head && contactKeyText(c.organization).split(" ")[0] === head));
    if (agents.length) groups.push({ title: `Agent ของ ${job.customerName}`, rows: agents.slice(0, 8) });
    const airline = code ? state.contacts.filter(c => c.category === "Airline" && c.airlineCode === code) : [];
    if (airline.length) groups.push({ title: `สายการบิน ${code}`, rows: airline.slice(0, 6) });
    const term = terminalSheet ? state.contacts.filter(c => c.category === "Terminal" && c.organization === terminalSheet) : [];
    if (term.length) groups.push({ title: `Terminal ${terminalSheet}`, rows: term.slice(0, 6) });
    return groups;
}

async function ensureJobContacts() {
    if (state.contactsLoaded || state.contactsLoading || currentWebUser()?.role === "EI_Customer") return;
    state.contactsLoading = true;
    try {
        const data = await api("/api/contacts", null, "GET");
        state.contacts = data.contacts || [];
        state.contactsLoaded = true;
        renderJobContactsCard(findJob());
    } catch (_) {
        // Contacts are optional on the job screen.
    } finally {
        state.contactsLoading = false;
    }
}

function renderJobContactsCard(job) {
    const box = $("#orderContacts");
    if (!box) return;
    if (job && !state.contactsLoaded) ensureJobContacts();
    const groups = contactsForJob(job);
    box.hidden = !groups.length;
    if (box.hidden) return;
    const tel = phone => String(phone || "").split(/,\s*/).filter(Boolean).map(p => `<a href="tel:${safeHtml(p.replace(/(?:ต่อ|#|ext).*$/i, "").replace(/[^\d+]/g, ""))}">${safeHtml(p)}</a>`).join(", ");
    box.innerHTML = `<div class="ship-doc-head"><h3>ผู้ติดต่อของงานนี้</h3><span class="ship-doc-pill">จากสมุดติดต่อ</span></div>${groups.map(g => `
      <div class="job-contacts-group"><strong>${safeHtml(g.title)}</strong>${g.rows.map(c => `
        <div class="job-contact"><span>${safeHtml([c.organization, c.name].filter(Boolean).join(" · "))}${c.role ? ` <small>${safeHtml(String(c.role).replace(/^QA_Inspector$/, "QC_Inspector"))}</small>` : ""}</span><span>${tel(c.phone)}${c.email ? ` <a href="mailto:${safeHtml(c.email)}">${safeHtml(c.email)}</a>` : ""}</span></div>`).join("")}</div>`).join("")}`;
}

function renderAdminAirlineRule() {
    const box = $("#adminAirlineRule");
    if (!box) return;
    const job = {
        flightNo: $("#adminFlightNo")?.value || "",
        productType: $("#adminProductType")?.value || "",
        routeType: $("#adminRouteType")?.value || ""
    };
    const html = airlineWarningsHtml(job, { compact: true });
    box.hidden = !html;
    box.innerHTML = html;
}

function renderTimeline() {
    const job = findJob();
    renderOrderReceipts(job);
    renderShippingDocs(job);
    renderLithiumCard(job);
    renderPartialUnload(job);
    renderTruckLink(job);
    renderPairScan(job);
    renderCustomsReturn(job);
    renderAdminCancel(job);
    renderAirlineRulesCard(job);
    renderJobContactsCard(job);
    markJobSeen(job);
    if (!job) {
        $("#selectedOrderTitle").textContent = "No order selected";
        $("#selectedOrderReferences").innerHTML = "";
        $("#selectedOrderSubtitle").textContent = "Import CSV or create a job first";
        $("#routeOrigin").textContent = "-";
        $("#routeDest").textContent = "-";
        $("#routeWeight").textContent = "-";
        $("#hazardInfo").textContent = "-";
        $("#pickupCaseInfo").textContent = "-";
        $("#cargoIssuedInfo").textContent = "-";
        $("#destinationInfo").textContent = "-";
        $("#driverInfo").textContent = "-";
        $("#piecesInfo").textContent = "-";
        $("#pickupItemsInfo").textContent = "-";
        $("#packageInfo").textContent = "-";
        $("#checklistInfo").textContent = "-";
        $("#nextModuleInfo").textContent = "-";
        $("#timelineList").innerHTML = `<div class="empty-state">ยังไม่มีงานให้แสดง / No job available yet</div>`;
        renderCargoIssueState(null);
        renderSelectedOrderPhotos(null);
        renderNextTripBanner(null);
        return;
    }
    renderCargoIssueState(job);
    renderSelectedOrderPhotos(job);
    $("#selectedOrderTitle").textContent = jobReferenceLabel(job) || "-";
    $("#selectedOrderReferences").innerHTML = jobReferenceFieldsHtml(job);
    const confirmationHistory = (job.csConfirmationHistory || []).map(row => row.csInvoiceNo).filter(Boolean);
    $("#selectedOrderSubtitle").textContent = `${job.customerName || "-"} / ${jobPackingLabel(job)} / ID: ${job.id || "-"}${confirmationHistory.length ? " / ประวัติ CS: " + [...new Set(confirmationHistory)].join(" · ") : ""}`;
    renderNextTripBanner(job);
    $("#routeOrigin").textContent = job.pickupLocation || job.originAirport || "WH3";
    $("#routeDest").textContent = job.destination || job.routeType || job.destAirport || "-";
    $("#routeWeight").textContent = job.weightKg ? `${job.weightKg}kg` : job.weight ? `${job.weight}kg` : job.pieceCount || "-";
    $("#hazardInfo").textContent = job.requiresLithiumDocs ? "Yes / Lithium" : "No";
    $("#pickupCaseInfo").textContent = job.pickupCase || "-";
    $("#cargoIssuedInfo").textContent = job.cargoIssuedAt ? `Issued ${new Date(job.cargoIssuedAt).toLocaleString("th-TH")}` : "Not issued / ยังไม่ออกใบ";
    $("#destinationInfo").textContent = job.destination || job.routeType || job.destAirport || "-";
    $("#driverInfo").textContent = [ job.driverName, job.vehiclePlate ].filter(Boolean).join(" / ") || "-";
    $("#piecesInfo").textContent = job.pieceCount || "-";
    $("#pickupItemsInfo").textContent = Array.isArray(job.pickupItems) && job.pickupItems.length ? `${job.pickupItems.length} rows` : "-";
    $("#packageInfo").textContent = job.packageType || "-";
    $("#checklistInfo").textContent = Array.isArray(job.pickupChecklist) ? `${job.pickupChecklist.length}/10` : "-";
    const isDirectExport = false;
    $("#nextModuleInfo").textContent = "WH3 required before Terminal";
    const now = Date.now();
    const ftMs = job.flightTime ? new Date(job.flightTime).getTime() : 0;
    const diffH = ftMs ? (ftMs - now) / 36e5 : 99;
    const doneStatuses = [ "XRayPassed", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ];
    const isReXray = job.requiresRescan || job.status === "ReXRayRequired" || job.status === "XRayHold";
    const isUrgent = ftMs && diffH < 4 && diffH > 0 && !doneStatuses.includes(job.status);
    const isMissed = ftMs && diffH <= 0 && !doneStatuses.includes(job.status);
    const approvalBanner = `\n    <div class="order-approval-banner ${job.approvalStatus === "ConfirmedByPlan" || job.csConfirmed ? "ok" : "warn"}">\n      <strong>${safeHtml(job.approvalStatus || (job.csConfirmed ? "CSApproved" : "PendingCSApproval"))}</strong>\n      <span>${safeHtml(job.planSource || "-")} · Round ${safeHtml(job.planRound || "-")} · Evidence ${job.evidenceRequired ? "required" : "cleared"}</span>\n    </div>`;
    let alertBanner = approvalBanner;
    if (isReXray) {
        alertBanner += `<div style="background:#fef2f2;border:2px solid #ef4444;border-radius:12px;padding:12px 16px;margin-bottom:14px;display:flex;align-items:center;gap:10px">\n      <span style="font-size:22px"></span>\n      <div><div style="font-weight:800;color:#dc2626;font-size:14px">ต้องทำ Re-X-Ray !</div>\n      <div style="font-size:12px;color:#dc2626">สินค้าสแกนไม่ผ่าน — แจ้งหัวหน้างานทันที</div></div>\n    </div>`;
    } else if (isMissed) {
        alertBanner += `<div style="background:#fef2f2;border:1.5px solid #ef4444;border-radius:12px;padding:12px 16px;margin-bottom:14px;display:flex;align-items:center;gap:10px">\n      <span style="font-size:22px"></span>\n      <div><div style="font-weight:800;color:#dc2626;font-size:13px">เลยเวลาบินแล้ว</div>\n      <div style="font-size:12px;color:#b91c1c">ETD: ${formatBangkok(job.flightTime)} — ติดต่อหัวหน้างาน</div></div>\n    </div>`;
    } else if (isUrgent) {
        const h = Math.floor(diffH), m = Math.floor(diffH % 1 * 60);
        alertBanner += `<div style="background:#fffbeb;border:1.5px solid #f59e0b;border-radius:12px;padding:12px 16px;margin-bottom:14px;display:flex;align-items:center;gap:10px;animation:pulse 2s infinite">\n      <span style="font-size:22px">⏰</span>\n      <div><div style="font-weight:800;color:#d97706;font-size:13px">บินใน ${h} ชั่วโมง ${m} นาที!</div>\n      <div style="font-size:12px;color:#b45309">ETD: ${formatBangkok(job.flightTime)} — เร่งดำเนินการ</div></div>\n    </div>`;
    }
    const aotStatuses = {
        EIApproved: "รอจอง AOT",
        AOTQueueBooked: "รออนุมัติ AOT",
        AOTQueueApproved: "AOT อนุมัติแล้ว",
        GoodsLoaded: "โหลดสินค้าแล้ว",
        TerminalArrived: "ถึง Terminal"
    };
    const aotHtml = aotStatuses[job.status] ? `<div style="margin-bottom:10px;padding:8px 12px;background:#f0fdf4;border-radius:8px;border:1px solid #86efac;font-size:12px;font-weight:600;color:#15803d">\n    AOT: ${aotStatuses[job.status]}${job.aotBookedAt ? " · จองเมื่อ " + formatBangkok(job.aotBookedAt) : ""}\n  </div>` : "";
    const wh3Missing = job.wh3Documents?.missing || [];
    const wh3DocHtml = job.wh3Documents ? `<div style="margin-bottom:10px;padding:10px 12px;background:${job.wh3Documents.ready ? "#f0fdf4" : "#fffbeb"};border:1px solid ${job.wh3Documents.ready ? "#86efac" : "#facc15"};border-radius:10px;font-size:12px;color:#334155">\n    <strong>${job.wh3Documents.ready ? "เอกสาร WH3 พร้อม / Document Ready" : "เอกสาร WH3 ยังไม่ครบ"}</strong>\n    <div style="margin-top:4px">${job.wh3Documents.labels?.map(item => `${item.checked ? "✓" : "•"} ${safeHtml(item.label)}`).join(" · ") || "-"}</div>\n    ${wh3Missing.length ? `<div style="margin-top:4px;color:#b45309">ขาด: ${safeHtml(wh3Missing.join(", "))}</div>` : ""}\n  </div>` : "";
    const terminalProfileHtml = job.terminalProfile ? `<div style="margin-bottom:10px;padding:8px 12px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:12px;color:#1e3a8a">\n    <strong>${safeHtml(job.terminalProfile.label)}</strong> · SLA ${safeHtml(String(job.terminalProfile.slaMinutes || "-"))} นาที\n    <div>${safeHtml(job.terminalProfile.note || "")}</div>\n  </div>` : "";
    const trackBadge = job.trackType ? `<div style="margin-bottom:10px;padding:6px 12px;background:${job.trackType === "Pair" ? "#eff6ff" : "#f0fdf4"};border-radius:8px;font-size:12px;font-weight:700;color:${job.trackType === "Pair" ? "#1d4ed8" : "#15803d"}">\n    ${job.trackType === "Pair" ? "Track คู่ — ส่งออก Terminal ทันที" : "Track เดี่ยว — พักคลัง WH3"}\n  </div>` : "";
    const steps = [ {
        photoKey: "pickup",
        label: "รับสินค้า (Pickup)",
        desc: "รับจากลูกค้า · ถ่ายรูป · GPS · ลายเซ็น",
        done: PICKUP_DONE_STATUSES.includes(job.status),
        detail: job.pickupStartedAt ? `✓ ${formatBangkok(job.pickupStartedAt)}` : ""
    }, {
        photoKey: "inbound",
        label: "รับเข้าคลัง (Inbound)",
        desc: "Twin-scan · จัดตำแหน่ง · WD checklist",
        done: InboundReceipts.house(job).complete,
        detail: job.inboundDocStatus === "Missing" ? "รอ EI Confirm" : job.locationId ? `Location: ${job.locationId}` : ""
    }, {
        photoKey: "docs",
        label: "ตรวจเอกสาร",
        desc: "Permit · Cargo Transfer · ลิเธียม",
        done: Boolean(job.eiApproved || job.inboundDocStatus === "Found"),
        detail: job.eiApprovedAt ? `EI ✓ ${formatBangkok(job.eiApprovedAt)}` : job.requiresLithiumDocs ? "⚠ ต้องมีใบลิเธียม" : ""
    }, {
        photoKey: "aot",
        label: "AOT Booking",
        desc: "จอง AOT · รออนุมัติ · เข้าส่งได้",
        done: [ "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "Billed" ].includes(job.status),
        detail: job.aotApprovedAt ? `✓ ${formatBangkok(job.aotApprovedAt)}` : job.aotBookedAt ? "รออนุมัติ..." : ""
    }, {
        photoKey: "weight",
        label: `น้ำหนัก / Dimension${job.terminalWeight ? " (" + job.terminalWeight + "kg)" : ""}`,
        desc: "ชั่งน้ำหนัก · วัดขนาด · บันทึก",
        done: [ "WeightDimensionRecorded", "PackingConsolidation", "XRayPassed", "ReadyForBilling", "Billed" ].includes(job.status),
        detail: job.weighStartedAt ? `เริ่ม ${formatBangkok(job.weighStartedAt)}${job.weighEndedAt ? " → สิ้นสุด " + formatBangkok(job.weighEndedAt) : ""}` : ""
    }, {
        photoKey: "xray",
        label: `X-Ray ${job.xrayStatus === "Passed" ? "✓" : job.xrayStatus === "Hold" ? "Hold" : job.requiresRescan ? "Re-Scan!" : ""}`,
        desc: "ตรวจสอบความปลอดภัย ก่อนโหลดถาด",
        done: job.xrayStatus === "Passed",
        detail: job.xrayStatus === "Passed" ? "ผ่านการตรวจ" : isReXray ? "⚠ ต้อง Re-X-Ray — แจ้งหัวหน้างาน" : "รอตรวจ X-Ray",
        danger: isReXray
    }, {
        photoKey: "loading",
        label: "Loading Detail",
        desc: "แพ็คถาด · ถ่ายรูปแทร็ก · อัปโหลด",
        done: Boolean(job.loadingDetailUploaded),
        detail: job.trayNumber ? `Tray: ${job.trayNumber}` : ""
    }, {
        photoKey: "billing",
        label: "วางบิล (Billing)",
        desc: "สร้าง Invoice · ส่งอีเมล · ติดตาม Due Date",
        done: [ "Billed", "InvoiceSent" ].includes(job.status),
        detail: job.dueDate ? `Due: ${new Date(job.dueDate).toLocaleDateString("th-TH")}` : ""
    } ];
    const firstOpen = steps.findIndex(step => !step.done);
    const activeIndex = firstOpen === -1 ? steps.length - 1 : firstOpen;
    const terminalEvents = (job.terminalWorkflowEvents || []).slice(-5).map(event => `\n    <span class="operation-event-chip ${event.status === "ReXRayRequired" || event.status === "XRayHold" ? "risk" : ""}">\n      <b>${safeHtml(event.status || "-")}</b>\n      <em>${safeHtml(formatBangkok(event.at) || "-")}${event.reason ? " - " + safeHtml(event.reason) : ""}</em>\n    </span>`).join("");
    const horizontalTimeline = `\n    <section class="operation-timeline-card">\n      <div class="operation-timeline-head">\n        <div>\n          <h3>${localizeText("ไทม์ไลน์ปฏิบัติการ")}</h3>\n          <p>${localizeText("ติดตามสถานะงานตั้งแต่ Pickup ถึง Billing แบบเรียลไทม์")}</p>\n        </div>\n        <span class="operation-live-pill">LIVE UPDATE</span>\n      </div>\n      <div class="operation-timeline-horizontal" aria-label="Horizontal operation timeline">\n        ${steps.map((step, i) => `\n          <article class="operation-step ${step.done ? "done" : ""} ${i === activeIndex ? "active" : ""} ${step.danger ? "risk" : ""}" data-photo-step="${step.photoKey || ""}">\n            <span class="operation-step-node">${step.done ? "OK" : String(i + 1).padStart(2, "0")}</span>\n            <div class="operation-step-copy">\n              <strong>${step.label}</strong>\n              <p>${step.desc}</p>\n              ${step.detail ? `<small>${step.detail}</small>` : ""}\n            </div>\n          </article>\n        `).join("")}\n      </div>\n      ${terminalEvents ? `<div class="operation-events"><strong>${localizeText("เหตุการณ์ล่าสุด / Latest events")}</strong><div>${terminalEvents}</div></div>` : ""}\n    </section>`;
    $("#timelineList").innerHTML = alertBanner + trackBadge + wh3DocHtml + terminalProfileHtml + aotHtml + horizontalTimeline;
    $("#timelineList").dataset.photoHouse = job.houseNumber;
    fillTimelinePhotos(job);
}

function getGps() {
    return new Promise(resolve => {
        if (!navigator.geolocation) return resolve({});
        navigator.geolocation.getCurrentPosition(pos => {
            const gps = {
                gpsLat: pos.coords.latitude,
                gpsLong: pos.coords.longitude
            };
            state.lastGps = gps;
            resolve(gps);
        }, () => resolve({}), {
            enableHighAccuracy: true,
            timeout: 1e4,
            maximumAge: 0
        });
    });
}

// Draws the photo and adds a strip BELOW it with the Bangkok time it was attached, so nothing in the photo is covered.
function stampedPhotoCanvas(img, scale = 1, at = new Date) {
    const W = Math.max(1, Math.round(img.width * scale));
    const H = Math.max(1, Math.round(img.height * scale));
    const fs = Math.max(16, Math.round(W / 28));
    const strip = Math.round(fs * 2);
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
    const time = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(at);
    const me = typeof currentWebUser === "function" ? currentWebUser() : null;
    const user = me ? [ me.code, me.name ].filter(Boolean).join(" ") : "";
    ctx.fillText([ `แนบรูป ${time} (เวลาไทย)`, user ].filter(Boolean).join(" · "), Math.round(fs * .6), H + strip / 2);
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
    return new Promise((resolve, reject) => {
        const img = new Image;
        const reader = new FileReader;
        reader.onload = () => {
            img.onload = () => {
                const canvas = stampedPhotoCanvas(img, Math.min(1, maxWidth / img.width));
                resolve({
                    base64: canvas.toDataURL("image/jpeg", quality),
                    mimeType: "image/jpeg"
                });
            };
            img.onerror = reject;
            img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

async function filesToCompressedBase64(input) {
    const files = Array.from(input.files || []);
    const results = [];
    for (const file of files) {
        const tempInput = {
            files: [ file ]
        };
        results.push(await fileToCompressedBase64(tempInput));
    }
    return results;
}

function readTextFile(input) {
    const file = input.files?.[0];
    if (!file) return Promise.reject(new Error("กรุณาเลือกไฟล์ CSV / Please choose a CSV file"));
    return new Promise((resolve, reject) => {
        const reader = new FileReader;
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsText(file, "utf-8");
    });
}

async function runAction(button, task) {
    button.disabled = true;
    try {
        await task();
        await refresh();
    } catch (error) {
        toast(error.message);
    } finally {
        button.disabled = false;
    }
}

function datetimeLocalToIso(value) {
    return value ? new Date(value).toISOString() : "";
}

var _lpPendingCsvText = "";

var _lpPendingFileBase64 = "";

function showLpPreviewModal(preview, csvText, fileBase64) {
    _lpPendingCsvText = csvText || "";
    _lpPendingFileBase64 = fileBase64 || "";
    const modal = document.getElementById("lpPreviewModal");
    const body = document.getElementById("lpPreviewModalBody");
    if (!modal || !body) return;
    const {newRows: newRows = [], removedRows: removedRows = [], changedRows: changedRows = [], unchangedRows: unchangedRows = [], hasPrev: hasPrev, prevImportedAt: prevImportedAt, prevTotalRows: prevTotalRows} = preview;
    const total = newRows.length + changedRows.length + unchangedRows.length;
    const hasChanges = newRows.length > 0 || removedRows.length > 0 || changedRows.length > 0;
    const prevInfo = hasPrev ? `<span style="font-size:11px;color:var(--text-muted)">Import ก่อนหน้า: ${new Date(prevImportedAt).toLocaleString("th-TH")} · ${prevTotalRows} รายการ</span>` : `<span style="font-size:11px;color:var(--text-muted)">ยังไม่มี Load Plan ก่อนหน้า</span>`;
    const badgeRow = (color, bg, icon, label, count) => count > 0 ? `\n    <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:${bg};border-radius:8px;margin-bottom:8px">\n      <span style="font-size:18px">${icon}</span>\n      <div style="flex:1"><strong style="color:${color}">${label}</strong></div>\n      <span style="font-size:20px;font-weight:700;color:${color}">${count}</span>\n    </div>` : "";
    const rowTable = (rows, cols, title, color) => rows.length === 0 ? "" : `\n    <div style="margin-top:14px">\n      <div style="font-size:12px;font-weight:700;color:${color};margin-bottom:6px">${title}</div>\n      <div style="overflow-x:auto;border-radius:7px;border:1px solid #e2e8f0;max-height:160px;overflow-y:auto">\n        <table style="width:100%;border-collapse:collapse;font-size:11px">\n          <thead><tr style="background:#f8fafc">${cols.map(c => `<th style="padding:5px 8px;text-align:left;white-space:nowrap;border-bottom:1px solid #e2e8f0">${c}</th>`).join("")}</tr></thead>\n          <tbody>${rows.slice(0, 50).map(r => `<tr style="border-bottom:1px solid #f1f5f9">\n            <td style="padding:4px 8px;white-space:nowrap">${safeHtml(r.houseNumber)}</td>\n            <td style="padding:4px 8px;white-space:nowrap">${safeHtml(r.flightNumber || r.flightNo || "-")}</td>\n            <td style="padding:4px 8px">${safeHtml(r.destination || "-")}</td>\n            <td style="padding:4px 8px;text-align:right">${r.pieces || "-"}</td>\n            <td style="padding:4px 8px;text-align:right">${r.weight || "-"}</td>\n          </tr>`).join("")}\n          ${rows.length > 50 ? `<tr><td colspan="5" style="padding:6px 8px;color:var(--text-muted);font-style:italic">... และอีก ${rows.length - 50} รายการ</td></tr>` : ""}\n          </tbody>\n        </table>\n      </div>\n    </div>`;
    const cols = [ "House Number", "Flight", "Dest", "Pcs", "Weight" ];
    body.innerHTML = `\n    <div style="margin-bottom:12px;display:flex;align-items:center;justify-content:space-between">\n      <div>\n        <strong style="font-size:15px">ตรวจสอบ Load Plan</strong><br>\n        ${prevInfo}\n      </div>\n      <span style="font-size:13px;color:var(--text-muted)">${total} รายการรวม</span>\n    </div>\n    ${!hasChanges && hasPrev ? `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:12px;text-align:center;color:#15803d;font-weight:600;margin-bottom:12px">✓ ไม่มีการเปลี่ยนแปลงจาก Load Plan ก่อนหน้า</div>` : ""}\n    ${badgeRow("#15803d", "#f0fdf4", "🆕", "รายการใหม่", newRows.length)}\n    ${badgeRow("#b45309", "#fffbeb", "⚠", "มีการเปลี่ยนแปลง", changedRows.length)}\n    ${badgeRow("#dc2626", "#fef2f2", "", "ถูกลบออก (อยู่ใน prev แต่ไม่มีในไฟล์ใหม่)", removedRows.length)}\n    ${badgeRow("#64748b", "#f8fafc", "", "ซ้ำ / ไม่เปลี่ยน", unchangedRows.length)}\n    ${rowTable(newRows, cols, "🆕 รายการใหม่", "#15803d")}\n    ${rowTable(changedRows, cols, "⚠ รายการที่เปลี่ยนแปลง", "#b45309")}\n    ${rowTable(removedRows, cols, "รายการที่จะถูกนำออก", "#dc2626")}\n  `;
    modal.style.display = "flex";
}

async function doLpImport() {
    const modal = document.getElementById("lpPreviewModal");
    if (modal) modal.style.display = "none";
    try {
        toast("กำลัง Import...");
        const planRound = $("#lpRoundSelect")?.value || "";
        const res = await api("/api/loadplan/import", _lpPendingFileBase64 ? {
            fileBase64: _lpPendingFileBase64,
            importedBy: state.user?.id,
            planRound: planRound
        } : {
            csvText: _lpPendingCsvText,
            importedBy: state.user?.id,
            planRound: planRound
        });
        if (res.ok) {
            const msg = res.changed ? `Import สำเร็จ — เปลี่ยนแปลง: +${res.added} เพิ่ม, -${res.removed} ลบ` : `Import สำเร็จ — ${res.plan.totalRows} รายการ`;
            toast(msg);
            lpCurrentPlan = res.plan;
            obOpenState.flightKey = null;
            obOpenRenderFlightGroups();
            obOpenRenderHistory();
            await renderLoadPlan();
        }
    } catch (err) {
        toast("เกิดข้อผิดพลาด: " + err.message);
    }
    _lpPendingCsvText = "";
}

function bindEvents() {
    $("#alertBell")?.addEventListener("click", () => setView("alerts"));
    $("#fleetDemoRefresh")?.addEventListener("click", () => renderFleetDemo(true));
    $("#webLoginBtn")?.addEventListener("click", submitWebLogin);
    $("#webSaveCredentialBtn")?.addEventListener("click", saveWebCredential);
    $("#webLoginPassword")?.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            submitWebLogin();
        }
    });
    $("#webConfirmCredential")?.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            saveWebCredential();
        }
    });
    $$("[data-password-toggle]").forEach(button => button.addEventListener("click", () => {
        const field = document.getElementById(button.dataset.passwordToggle);
        if (!field) return;
        const reveal = field.type === "password";
        field.type = reveal ? "text" : "password";
        button.setAttribute("aria-pressed", String(reveal));
        button.setAttribute("aria-label", reveal ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน");
        button.innerHTML = `<i data-lucide="${reveal ? "eye-off" : "eye"}" aria-hidden="true"></i>`;
        if (window.lucide?.createIcons) window.lucide.createIcons();
        field.focus();
    }));
    $$("[data-view], [data-view-jump]").forEach(button => {
        button.addEventListener("click", () => {
            setView(button.dataset.view || button.dataset.viewJump);
            if (button.dataset.viewJump) renderAll();
        });
    });
    $("#orderSearch").addEventListener("input", renderOrderCards);
    $$("[data-order-filter]").forEach(button => {
        button.addEventListener("click", () => {
            state.orderFilter = button.dataset.orderFilter;
            localStorage.setItem("smartLogisticsOrderFilter", state.orderFilter);
            orderResetPaging();
            renderOrderCards();
            toast(`แสดงงาน: ${button.querySelector("span")?.textContent || state.orderFilter}`);
        });
    });
    $("#globalSearch").addEventListener("input", () => {
        renderRecentOrders();
        renderOrderCards();
    });
    $("#globalScanBtn")?.addEventListener("click", () => {
        if (typeof openLiveScan !== "function") return toast("ตัวสแกนยังไม่พร้อม");
        openLiveScan((house, detail) => {
            const pieceLabel = detail?.pieceCount ? ` · ${detail.pieceCount} ชิ้น` : "";
            const modeLabel = (detail?.mode === "dual"
                ? `บาร์คู่ Master ${detail.master} → งานส่งออก`
                : "บาร์เดี่ยว → เข้าโกดัง WH3") + pieceLabel;
            const searchEl = $("#globalSearch");
            if (searchEl) searchEl.value = house;
            renderRecentOrders();
            renderOrderCards();
            const norm = v => String(v || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
            const job = (state.dashboard?.jobs || []).find(j => norm(j.houseNumber) === norm(house));
            if (job) {
                openJobQuickView(job.houseNumber);
                toast(`พบงาน ${job.houseNumber} · ${modeLabel}`);
            } else {
                setView("orders");
                const orderEl = $("#orderSearch");
                if (orderEl) { orderEl.value = house; renderOrderCards(); }
                toast(`สแกนได้ ${house} (${modeLabel}) — ไม่พบในระบบ`);
            }
        });
    });
    $("#dimTabs")?.addEventListener("click", event => {
        const btn = event.target.closest("[data-dim]");
        if (!btn) return;
        state.dashDim = btn.dataset.dim;
        renderStatusDistribution();
    });
    $("#applyDashboardFilters").addEventListener("click", applyDashboardFilterInputs);
    $("#resetDashboardFilters").addEventListener("click", () => {
        state.filters.dateFrom = dateOffsetValue(-29);
        state.filters.dateTo = dateOffsetValue(0);
        state.filters.status = "All";
        persistDashboardFilters();
        renderAll();
        toast("กลับไปดูย้อนหลัง 10 วันแล้ว / Last 10 days applied");
    });
    $("#dashboardDateFrom").addEventListener("change", applyDashboardFilterInputs);
    $("#dashboardDateTo").addEventListener("change", applyDashboardFilterInputs);
    $("#dashboardStatusFilter").addEventListener("change", applyDashboardFilterInputs);
    $("#exportDashboardPdf").addEventListener("click", () => openExportConfirm("pdf"));
    $("#exportDashboardExcel").addEventListener("click", () => openExportConfirm("excel"));
    $("#exportDashboardImage").addEventListener("click", () => openExportConfirm("image"));
    $("#closeExportModal").addEventListener("click", closeExportConfirm);
    $("#cancelExportConfirm").addEventListener("click", closeExportConfirm);
    $("#confirmExportAction").addEventListener("click", confirmPendingExport);
    $("#exportConfirmModal").addEventListener("click", event => {
        if (event.target.id === "exportConfirmModal") closeExportConfirm();
    });
    $("#confirmImportSummary").addEventListener("click", closeImportSummary);
    $("#importSummaryModal").addEventListener("click", event => {
        if (event.target.id === "importSummaryModal") closeImportSummary();
    });
    $("#closeImportPreview").addEventListener("click", closeImportPreview);
    $("#cancelImportPreview").addEventListener("click", closeImportPreview);
    $("#importPreviewModal").addEventListener("click", event => {
        if (event.target.id === "importPreviewModal") closeImportPreview();
    });
    $("#confirmImportPreview").addEventListener("click", event => runAction(event.currentTarget, confirmPendingImport));
    $("#calendarPrevBtn").addEventListener("click", () => {
        state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() - 1, 1);
        renderCalendar();
    });
    $("#calendarTodayBtn").addEventListener("click", () => {
        state.calendarDate = new Date;
        renderCalendar();
    });
    $("#calendarNextBtn").addEventListener("click", () => {
        state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + 1, 1);
        renderCalendar();
    });
    function handleCsvFile(file) {
        if (!file) return;
        const box = $("#scdFilePreview");
        const btn = $("#importScdBtn");
        const zone = $("#csvDropZone");
        if (/\.xlsx$/i.test(file.name)) {
            if (box) {
                box.innerHTML = `<div class="file-preview-meta"><strong>${safeHtml(file.name)}</strong><span>ไฟล์ Excel — ระบบจะตรวจชนิด Consol Planning / Pickup Report อัตโนมัติ</span></div>`;
                box.hidden = false;
            }
            if (btn) btn.hidden = false;
            if (zone) {
                zone.classList.add("has-file");
                zone._pendingFile = file;
            }
            const reader = new FileReader;
            reader.onload = e => openXlsxImportPreview(file, e.target.result);
            reader.onerror = () => {
                if (box) {
                    box.innerHTML = `<span class="error">อ่านไฟล์ Excel ไม่สำเร็จ</span>`;
                    box.hidden = false;
                }
            };
            reader.readAsDataURL(file);
            return;
        }
        const reader = new FileReader;
        reader.onload = async e => {
            try {
                const csvText = e.target.result;
                const rows = parseCsvPreview(csvText);
                if (box) {
                    box.innerHTML = `<div class="file-preview-meta"><strong>${safeHtml(file.name)}</strong><span>${rows.length} รายการ</span></div>${rows.map(r => `<div class="file-preview-row">${r.map(c => `<span>${safeHtml(c)}</span>`).join("")}</div>`).join("")}`;
                    box.hidden = false;
                }
                if (btn) btn.hidden = false;
                if (zone) zone.classList.add("has-file");
                if (zone) zone._pendingFile = file;
                openImportPreview("scd", csvText, file.name);
            } catch (err) {
                if (box) {
                    box.innerHTML = `<span class="error">${safeHtml(err.message)}</span>`;
                    box.hidden = false;
                }
            }
        };
        reader.readAsText(file, "utf-8");
    }
    $("#scdCsvFile").addEventListener("change", event => {
        handleCsvFile(event.currentTarget.files[0]);
    });
    const dropZone = $("#csvDropZone");
    if (dropZone) {
        dropZone.addEventListener("dragover", e => {
            e.preventDefault();
            dropZone.classList.add("drag-over");
        });
        dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
        dropZone.addEventListener("drop", e => {
            e.preventDefault();
            dropZone.classList.remove("drag-over");
            const file = e.dataTransfer?.files[0];
            if (file) {
                const input = $("#scdCsvFile");
                if (input) {
                    const dt = new DataTransfer;
                    dt.items.add(file);
                    input.files = dt.files;
                }
                handleCsvFile(file);
            }
        });
    }
    $$("[data-export-dashboard='pdf']").forEach(button => button.addEventListener("click", () => openExportConfirm("pdf")));
    $$("[data-export-dashboard='excel']").forEach(button => button.addEventListener("click", () => openExportConfirm("excel")));
    $("#languageToggle").addEventListener("click", () => {
        state.lang = state.lang === "th" ? "en" : "th";
        localStorage.setItem("smartLogisticsLang", state.lang);
        renderAll();
        toast(state.lang === "en" ? "English mode" : "แสดงภาษาไทย");
    });
    $("#logoutBtn").addEventListener("click", () => {
        // End the session on the server too, so file links stop opening on this browser.
        const logoutToken = localStorage.getItem(WEB_SESSION_TOKEN_KEY);
        if (logoutToken) fetch(`${API_BASE}/api/auth/logout`, { method: "POST", keepalive: true, headers: { Authorization: `Bearer ${logoutToken}` } }).catch(() => {});
        localStorage.removeItem(WEB_AUTH_KEY);
        localStorage.removeItem(WEB_AUTH_USER_KEY);
        localStorage.removeItem(WEB_SESSION_TOKEN_KEY);
        $("#webLoginPassword").value = "";
        renderWebLogin();
        toast("ออกจากระบบแล้ว");
        setView("dashboard");
    });
    $("#mobileMenuBtn").addEventListener("click", () => setMobileMenu(!$(".sidebar").classList.contains("mobile-open")));
    $("#sidebarCollapseBtn")?.addEventListener("click", () => {
        setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
    });
    $("#sidebarBackdrop").addEventListener("click", () => setMobileMenu(false));
    $("#closeCalendarDayModal")?.addEventListener("click", closeCalendarDayModal);
    $("#calendarDayModal")?.addEventListener("click", e => {
        if (e.target.id === "calendarDayModal") closeCalendarDayModal();
    });
    $$(".nav-item, .side-link").forEach(button => button.addEventListener("click", () => {
        if (window.innerWidth <= 840) setMobileMenu(false);
    }));
    window.addEventListener("keydown", event => {
        if (event.key === "Escape") setMobileMenu(false);
    });
    window.addEventListener("resize", () => {
        if (window.innerWidth > 840) setMobileMenu(false);
        if (window.innerWidth <= 840) setSidebarCollapsed(false);
    });
    $("#openStaffFormBtn").addEventListener("click", () => {
        window.location.href = "/legacy/people-directory.html";
    });
    $("#assignScdCodesBtn").addEventListener("click", event => standardizeEmployeeCodes(event.currentTarget));
    $("#staffResetPinBtn")?.addEventListener("click", event => resetStaffPin(event.currentTarget));
    $("#staffHrOnlyToggle")?.addEventListener("change", event => setStaffHrOnly(event.currentTarget));
    $("#staffIssuePinsBtn")?.addEventListener("click", () => openIssuePins());
    $("#deviceChangeRefreshBtn")?.addEventListener("click", () => loadDeviceEvents());
    $("#pinResetRefreshBtn")?.addEventListener("click", () => loadPinResetRequests());
    $("#spoofRefreshBtn")?.addEventListener("click", () => loadSpoofList());
    $("#spoofList")?.addEventListener("click", event => {
        const button = event.target.closest("[data-spoof-result]");
        if (button) reviewSpoof(button);
    });
    $("#pinResetList")?.addEventListener("click", event => {
        const button = event.target.closest("[data-pin-reset-user]");
        if (!button) return;
        const item = (state.pinResetRequests || []).find(row => row.userId === button.dataset.pinResetUser);
        if (item) resetStaffPin(button, { id: item.userId, code: item.code, name: item.name });
    });
    $("#telegramSettingsForm")?.addEventListener("submit", saveTelegramSettings);
    $("#telegramTestBtn")?.addEventListener("click", event => testTelegramSettings(event.currentTarget));
    $("#telegramClearBtn")?.addEventListener("click", event => clearTelegramSettings(event.currentTarget));
    $("#telegramGroupList")?.addEventListener("change", event => { if (event.target.matches("[data-telegram-group]")) toggleTelegramGroup(event.target); });
    $("#closeStaffFormBtn").addEventListener("click", closeStaffEditor);
    $("#cancelStaffBtn").addEventListener("click", closeStaffEditor);
    $("#createLoginAccountBtn")?.addEventListener("click",()=>openStaffEditor());
    const showTestCodes=(accounts,note)=>{
        const box=$("#roleTestSuiteResult");
        box.hidden=false;
        box.innerHTML=`<p>${safeHtml(note)}</p><table><thead><tr><th>รหัส</th><th>บทบาท</th><th>รหัสผ่าน / PIN</th></tr></thead><tbody>${accounts.map(a=>`<tr><td>${safeHtml(a.code)}</td><td>${safeHtml(String(a.role).replace(/^QA_Inspector$/, "QC_Inspector"))}</td><td>${safeHtml(a.initialPin||"มีบัญชีแล้ว — ใช้รหัสเดิม")}</td></tr>`).join("")}</tbody></table>`;
        const download=document.createElement("button");
        download.type="button"; download.textContent="ดาวน์โหลดรหัส CSV";
        download.addEventListener("click",()=>{
            const csv="\uFEFFcode,role,initialPin\n"+accounts.map(a=>[a.code,a.role,a.initialPin||"EXISTING"].join(",")).join("\n");
            const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
            const link=document.createElement("a");link.href=url;link.download="SCD-SIT-accounts.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        });
        box.appendChild(download);
    };
    $("#reissueTestSuiteBtn")?.addEventListener("click",event=>runAction(event.currentTarget,async()=>{
        if(!window.confirm("ออกรหัสใหม่ให้บัญชีทดสอบ SIT ทุกบทบาท?\n\nรหัสเดิมและอุปกรณ์ที่ผูกไว้จะใช้ไม่ได้ทันที ผู้ทดสอบต้องเข้าด้วยรหัสใหม่และเปลี่ยนรหัสครั้งแรก"))return;
        const data=await api("/api/users/reissue-test-credentials",{confirm:"REISSUE_SIT"});
        showTestCodes(data.accounts,"รหัสใหม่ใช้เป็นทั้งรหัสผ่าน (เข้าระบบบนคอมและมือถือ) และ PIN ลงเวลา เข้าครั้งแรกต้องเปลี่ยนรหัส เก็บรหัสไว้ก่อนออกจากหน้านี้ ระบบจะไม่แสดงซ้ำ");
        toast("ออกรหัสใหม่ให้บัญชีทดสอบแล้ว");
    }));
    $("#createRoleTestSuiteBtn")?.addEventListener("click",event=>runAction(event.currentTarget,async()=>{
        const data=await api("/api/users/provision-test-suite",{});
        const box=$("#roleTestSuiteResult");
        box.hidden=false;
        box.innerHTML=`<p>บัญชีทดสอบต้องเปลี่ยน PIN ครั้งแรก เก็บรหัสเริ่มต้นไว้ก่อนออกจากหน้านี้</p><table><thead><tr><th>รหัส</th><th>บทบาท</th><th>PIN เริ่มต้น</th></tr></thead><tbody>${data.accounts.map(a=>`<tr><td>${safeHtml(a.code)}</td><td>${safeHtml(String(a.role).replace(/^QA_Inspector$/, "QC_Inspector"))}</td><td>${safeHtml(a.initialPin||"มีบัญชีแล้ว — ใช้รหัสเดิม")}</td></tr>`).join("")}</tbody></table>`;
        const download=document.createElement("button");
        download.type="button"; download.textContent="ดาวน์โหลดรหัสเริ่มต้น CSV";
        download.addEventListener("click",()=>{
            const csv="\uFEFFcode,role,initialPin\n"+data.accounts.map(a=>[a.code,a.role,a.initialPin||"EXISTING"].join(",")).join("\n");
            const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
            const link=document.createElement("a");link.href=url;link.download="SCD-SIT-accounts.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        });
        box.appendChild(download);
        toast("สร้างชุดบัญชีทดสอบแล้ว");
    }));
    $("#staffRole").addEventListener("change", setStaffVehicleVisibility);
    $("#staffEiCustomerSearch")?.addEventListener("input", () => renderStaffEiCustomers());
    $("#staffEiCustomerList")?.addEventListener("change", updateStaffEiCustomerHint);
    $("#staffTable").addEventListener("click", event => {
        const button = event.target.closest("[data-staff-id]");
        if (!button) return;
        const user = state.personnelDirectory.find(item => item.id === button.dataset.staffId);
        if (!user) return;
        renderStaffDetail(user);
        // One-column layouts put the detail card below the list: bring it into view.
        const detail = $("#view-staff .staff-detail");
        if (detail && detail.getBoundingClientRect().top > window.innerHeight - 80) detail.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#staffTabs")?.addEventListener("click", event => {
        const tab = event.target.closest("[data-staff-tab]");
        if (!tab) return;
        state.staffTab = tab.dataset.staffTab;
        applyStaffTab();
    });
    $("#staffListSearch")?.addEventListener("input", event => {
        state.staffSearch = event.target.value;
        state.staffPage = 0;
        renderStaff();
        initializeIcons();
    });
    $("#staffDeptFilter")?.addEventListener("change", event => {
        state.staffRoleFilter = event.target.value;
        state.staffPage = 0;
        renderStaff();
        initializeIcons();
    });
    [ [ "#staffPrevPage", -1 ], [ "#staffNextPage", 1 ] ].forEach(([id, step]) => $(id)?.addEventListener("click", () => {
        state.staffPage += step;
        renderStaff();
        initializeIcons();
        $("#staffListCount")?.scrollIntoView({ block: "nearest" });
    }));
    $("#deviceChangeList")?.addEventListener("click", event => {
        if (!event.target.closest("[data-device-more]")) return;
        state.deviceRowsShown = (state.deviceRowsShown || 20) + 20;
        renderDeviceEvents();
    });
    $("#openStaffFormBtn")?.addEventListener("click", () => {
        state.staffTab = "list";
        applyStaffTab();
    });
    $("#teamDepartmentGrid").addEventListener("click", event => {
        const card = event.target.closest("[data-team-role]");
        if (!card) return;
        state.staffRoleFilter = card.dataset.teamRole;
        state.staffPage = 0;
        state.staffTab = "list";
        renderStaff();
        initializeIcons();
    });
    $("#showAllTeamsBtn").addEventListener("click", () => {
        state.staffRoleFilter = "All";
        renderStaff();
        initializeIcons();
    });
    $("#staffEditor").addEventListener("submit", event => {
        event.preventDefault();
        const button = event.submitter;
        runAction(button, async () => {
            const data = await api("/api/users/upsert", {
                id: $("#staffEditor").dataset.editId,
                code: $("#staffCode").value.trim(),
                name: $("#staffName").value.trim(),
                englishName: $("#staffEnglishName").value.trim(),
                nickname: $("#staffNickname").value.trim(),
                nationality: $("#staffNationality").value.trim(),
                initialPin: $("#staffInitialPin").value,
                role: $("#staffRole").value,
                vehiclePlate: $("#staffVehiclePlate").value.trim(),
                ...($("#staffRole").value === "EI_Customer" ? { eiCustomerIds: $$("#staffEiCustomerList input:checked").map(box => box.value) } : {}),
                phone: $("#staffPhone").value.trim(),
                lineUserId: $("#staffLineId").value.trim(),
                status: $("#staffStatus").value
            });
            // The server returns only the saved account; put it in the list here.
            const users = state.users || [];
            state.users = users.some(user => user.id === data.user.id) ? users.map(user => user.id === data.user.id ? data.user : user) : [...users, data.user];
            state.selectedStaffId = data.user.id;
            closeStaffEditor();
            toast("บันทึกพนักงานแล้ว / Staff saved");
        });
    });
    $("#saveSettingsBtn").addEventListener("click", () => {
        const lang = $("#settingDefaultLanguage").value;
        const range = $("#settingDefaultRange").value;
        localStorage.setItem("smartLogisticsLang", lang);
        localStorage.setItem("smartLogisticsDefaultRange", range);
        localStorage.setItem("smartLogisticsSystemName", $("#settingSystemName").value || "S.C.D.TRANSPORT");
        state.lang = lang;
        applyLanguage();
        toast("บันทึกตั้งค่าแล้ว / Settings saved");
    });
    $("#resetSettingsBtn").addEventListener("click", () => {
        $("#settingSystemName").value = "S.C.D.TRANSPORT";
        $("#settingDefaultLanguage").value = "th";
        $("#settingDefaultRange").value = "10";
        localStorage.setItem("smartLogisticsLang", "th");
        localStorage.setItem("smartLogisticsDefaultRange", "10");
        state.lang = "th";
        applyLanguage();
        toast("คืนค่าเริ่มต้นแล้ว / Settings reset");
    });
    $("#addDriverPickupItem").addEventListener("click", () => addPickupItemRow());
    $("#addAdminPickupItem").addEventListener("click", () => openAdminRowModal());
    [ "closeAdminRowModal", "cancelAdminRowModal" ].forEach(id => $(`#${id}`)?.addEventListener("click", closeAdminRowModal));
    $("#saveAdminRowModal")?.addEventListener("click", saveAdminRowModal);
    [ "rowModalHouse", "rowModalDestination", "rowModalCarton", "rowModalPickupDate" ].forEach(id => {
        $(`#${id}`)?.addEventListener("input", renderAdminRowModalPreview);
    });
    $("#adminRowModal")?.addEventListener("click", event => {
        if (event.target.id === "adminRowModal") closeAdminRowModal();
    });
    $("#driverJobSelect").addEventListener("change", event => applyDriverJob(event.target.value));
    $("#previewCargoBtn").addEventListener("click", renderCargoPreview);
    $("#printCargoPreviewBtn").addEventListener("click", printCargoOnly);
    $("#cargoZoomInBtn")?.addEventListener("click", () => {
        if (!_lastCargoHtml) return;
        applyCargoZoom(Math.min(2, (state.cargoPreviewZoom ?? getCargoFitZoom()) + .1));
    });
    $("#cargoZoomOutBtn")?.addEventListener("click", () => {
        if (!_lastCargoHtml) return;
        applyCargoZoom(Math.max(.25, (state.cargoPreviewZoom ?? getCargoFitZoom()) - .1));
    });
    $("#cargoZoomFitBtn")?.addEventListener("click", () => {
        if (!_lastCargoHtml) return;
        state.cargoPreviewZoom = null;
        applyCargoZoom(getCargoFitZoom());
    });
    $("#groupZoomInBtn")?.addEventListener("click", () => {
        applyGroupZoom(Math.min(2, (state.groupPreviewZoom ?? getGroupPreviewFitZoom()) + .1));
    });
    $("#groupZoomOutBtn")?.addEventListener("click", () => {
        applyGroupZoom(Math.max(.25, (state.groupPreviewZoom ?? getGroupPreviewFitZoom()) - .1));
    });
    $("#groupZoomFitBtn")?.addEventListener("click", () => {
        state.groupPreviewZoom = null;
        applyGroupZoom(getGroupPreviewFitZoom());
    });
    $("#adminDriverSelect").addEventListener("change", applyAdminDriver);
    $("#adminWorkQueue")?.addEventListener("click", event => {
        const groupButton = event.target.closest("[data-admin-open-group]");
        if (!groupButton) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        openAutoGroupModal(groupButton.dataset.adminOpenGroup);
    }, true);
    $("#adminIssuedQueue")?.addEventListener("click", event => {
        const button = event.target.closest("[data-admin-issued-house]");
        if (!button) return;
        const job = findJob(button.dataset.adminIssuedHouse);
        if (!job) return;
        state.selectedHistoryHouse = job.houseNumber;
        renderCargoHistory();
        renderHistoryCargoPreview();
    }, true);
    $("#adminWorkQueue")?.addEventListener("click", event => {
        const groupButton = event.target.closest("[data-admin-open-group]");
        if (groupButton) {
            const group = state.adminQueueGroups[Number(groupButton.dataset.adminOpenGroup)];
            if (!group) return;
            fillAdminFormFromJobs(group.jobs);
            toast(`ดึงกลุ่มงาน ${group.jobs.length} งานเข้าฟอร์มแล้ว / Group loaded`);
            return;
        }
        const button = event.target.closest("[data-admin-open-house]");
        if (!button) return;
        const job = findJob(button.dataset.adminOpenHouse);
        if (!job) return;
        fillAdminFormFromJob(job);
        toast("ดึงงานเข้าฟอร์มแล้ว เลือกคนขับแล้วกด Create Job / Loaded to admin form");
    });
    $("#adminIssuedQueue")?.addEventListener("click", event => {
        const button = event.target.closest("[data-admin-issued-house]");
        if (!button) return;
        const job = findJob(button.dataset.adminIssuedHouse);
        if (!job) return;
        fillAdminFormFromJob(job);
        renderCargoPreview();
        toast("เปิดใบ Cargo จากประวัติแล้ว สามารถพิมพ์ซ้ำได้");
    });
    [ "closeAutoGroupModal", "cancelAutoGroupModal" ].forEach(id => $(`#${id}`)?.addEventListener("click", closeAutoGroupModal));
    $("#autoGroupModal")?.addEventListener("click", event => {
        if (event.target.id === "autoGroupModal") closeAutoGroupModal();
    });
    $("#editAutoGroupBtn")?.addEventListener("click", () => {
        groupWizardBackOrEdit();
        return;
        const group = state.adminQueueGroups[state.activeAutoGroupIndex];
        if (!group) return;
        prepareAdminFormForJobs(group.jobs, manualGroupDriver());
        closeAutoGroupModal();
        setView("admin");
        toast("ดึงกลุ่มงานเข้าแบบฟอร์มแล้ว สามารถแก้ไขก่อนออกใบได้");
    });
    $("#printAutoGroupBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        await groupWizardNextOrIssue();
        return;
        const group = state.adminQueueGroups[state.activeAutoGroupIndex];
        if (!group) return;
        prepareAdminFormForJobs(group.jobs, manualGroupDriver());
        const createdJobs = await issueAdminCargoFromCurrentForm();
        closeAutoGroupModal();
        printCargoOnly();
        toast(`ออกใบ Cargo แล้ว ${createdJobs.length || group.jobs.length} งาน และย้ายไปประวัติ`);
    }));
    $("#autoGroupDetails")?.addEventListener("click", event => {
        const add = event.target.closest?.("[data-group-add-house]");
        if (add) groupWizardAddHouse(add.dataset.groupAddHouse);
    });
    $("#autoGroupDetails")?.addEventListener("input", event => {
        if (!event.target.matches?.("[data-group-add-search]")) return;
        state.groupWizard.addSearch = event.target.value;
        // Only the list redraws, so typing keeps focus.
        const list = $("#groupWizardAddList");
        if (list) list.innerHTML = groupWizardAddListHtml();
    });
    $("#openManualGroupBtn")?.addEventListener("click", () => openGroupWizard({
        mode: "manual",
        jobs: adminUnopenedJobs()
    }));
    $("#autoGroupDetails")?.addEventListener("input", event => {
        // The driver note is read when the plan is issued; no redraw, so typing keeps focus.
        if (event.target.classList?.contains("wizard-driver-note-input")) {
            (state.groupWizard.driverNotes ||= {})[event.target.dataset.driverId] = event.target.value.slice(0, 300);
            return;
        }
        const metaKey = event.target.dataset?.wizardMeta;
        if (metaKey) {
            if (!state.groupWizard.meta) state.groupWizard.meta = {};
            state.groupWizard.meta[metaKey] = event.target.value;
            const selectedJobs = groupWizardSelectedJobs();
            const pages = chunkArray(selectedJobs, HOUSES_PER_PAGE);
            const currentPage = state.groupWizard.currentPage || 0;
            const pageJobs = pages[currentPage] || [];
            const pageDriver = getPageDriver(currentPage);
            if (pageJobs.length) {
                const meta = state.groupWizard.meta;
                const baseData = cargoDataFromJobs(pageJobs, pageDriver);
                const previewData = {
                    ...baseData,
                    contact: meta.contact ?? baseData.contact,
                    tel: meta.tel ?? baseData.tel,
                    pickupDate: meta.pickupDate ?? baseData.pickupDate,
                    pickupTime: meta.pickupTime ?? baseData.pickupTime
                };
                const canvas = document.querySelector(".wizard-paper-canvas");
                if (canvas) canvas.innerHTML = cargoSheetHtml(previewData);
            }
            return;
        }
    });
    $("#autoGroupDetails")?.addEventListener("change", event => {
        const driverSelect = event.target.closest("#wizardDriverSelect");
        if (driverSelect) {
            state.groupWizard.driverId = driverSelect.value;
            state.groupWizard.pageDrivers = {};
            updateGroupWizardPreview();
            renderGroupWizard();
            return;
        }
        const joinRoundSelect = event.target.closest(".wizard-join-round-select");
        if (joinRoundSelect) {
            const joins = state.groupWizard.joinRounds ||= {};
            if (joinRoundSelect.value) joins[joinRoundSelect.dataset.driverId] = joinRoundSelect.value; else delete joins[joinRoundSelect.dataset.driverId];
            renderGroupWizard();
            return;
        }
        const pageDriverSelect = event.target.closest("#wizardPageDriverSelect");
        if (pageDriverSelect) {
            const jobs = groupWizardSelectedJobs();
            const computed = computeWizardPagesAndDrivers(jobs);
            const pageCount = computed.length || 1;
            const currentPage = Math.min(state.groupWizard.currentPage || 0, Math.max(0, pageCount - 1));
            if (computed[currentPage]) {
                const oldDriverId = computed[currentPage].driverId;
                const laneDrivers = state.groupWizard.laneDrivers || [ state.groupWizard.driverId ];
                const laneIdx = laneDrivers.indexOf(oldDriverId);
                if (laneIdx >= 0) laneDrivers[laneIdx] = pageDriverSelect.value; else laneDrivers[0] = pageDriverSelect.value;
                state.groupWizard.laneDrivers = [ ...laneDrivers ];
            }
            if (!state.groupWizard.pageDrivers) state.groupWizard.pageDrivers = {};
            state.groupWizard.pageDrivers[currentPage] = pageDriverSelect.value;
            if (currentPage === 0) state.groupWizard.driverId = pageDriverSelect.value;
            renderGroupWizard();
            return;
        }
        const splitInput = event.target.closest("[data-split-input]");
        if (splitInput) {
            const house = splitInput.dataset.splitInput, lane = Number(splitInput.dataset.laneIndex);
            const shares = [ ...(state.groupWizard.jobSplits?.[house] || []) ];
            shares[lane] = Math.max(0, Math.floor(Number(splitInput.value) || 0));
            state.groupWizard.jobSplits = { ...(state.groupWizard.jobSplits || {}), [house]: shares };
            renderGroupWizard();
            return;
        }
        const laneVehicleSelect = event.target.closest(".wizard-lane-vehicle-select");
        if (laneVehicleSelect) {
            const li = Number(laneVehicleSelect.dataset.laneIndex);
            const vehicles = [ ...(state.groupWizard.laneVehicles || []) ];
            vehicles[li] = laneVehicleSelect.value;
            state.groupWizard.laneVehicles = vehicles;
            renderGroupWizard();
            return;
        }
        const laneDriverSelect = event.target.closest(".wizard-lane-driver-select");
        if (laneDriverSelect) {
            const li = Number(laneDriverSelect.dataset.laneIndex);
            const laneDrivers = state.groupWizard.laneDrivers || [ state.groupWizard.driverId ];
            laneDrivers[li] = laneDriverSelect.value;
            state.groupWizard.laneDrivers = [ ...laneDrivers ];
            if (li === 0) state.groupWizard.driverId = laneDriverSelect.value;
            renderGroupWizard();
            return;
        }
        const ovCheck = event.target.closest(".wizard-overview-check");
        if (ovCheck) {
            const val = ovCheck.value;
            if (ovCheck.checked) {
                if (!state.groupWizard.selectedHouses.includes(val)) state.groupWizard.selectedHouses.push(val);
            } else {
                state.groupWizard.selectedHouses = state.groupWizard.selectedHouses.filter(h => h !== val);
            }
            state.groupWizard.currentPage = 0;
            renderGroupWizard();
            return;
        }
        const checkbox = event.target.closest(".wizard-house-check");
        if (!checkbox) return;
        if (checkbox.checked) {
            if (!state.groupWizard.selectedHouses.includes(checkbox.value)) state.groupWizard.selectedHouses.push(checkbox.value);
        } else {
            state.groupWizard.selectedHouses = state.groupWizard.selectedHouses.filter(house => house !== checkbox.value);
        }
        state.groupWizard.currentPage = 0;
        updateGroupWizardPreview();
        renderGroupWizard();
    });
    $("#autoGroupDetails")?.addEventListener("change", event => {
        if (event.target && event.target.id === "wdcCustomCount") {
            wizardSetDriverCount(event.target.value);
        }
    });
    $("#autoGroupDetails")?.addEventListener("click", event => {
        const splitBtn = event.target.closest("[data-split-house]");
        if (splitBtn) { wizardStartSplit(splitBtn.dataset.splitHouse); return; }
        const splitCancel = event.target.closest("[data-split-cancel]");
        if (splitCancel) {
            const splits = { ...(state.groupWizard.jobSplits || {}) };
            delete splits[splitCancel.dataset.splitCancel];
            state.groupWizard.jobSplits = splits;
            renderGroupWizard();
            return;
        }
        if (event.target.closest("[data-wizard-auto-split]")) {
            wizardAutoSplitByPieces();
            return;
        }
        const stepBtn = event.target.closest("[data-wdc-step]");
        if (stepBtn) {
            const current = (state.groupWizard.laneDrivers || []).length || 1;
            wizardSetDriverCount(current + Number(stepBtn.dataset.wdcStep));
            return;
        }
        const driverCountBtn = event.target.closest(".wdc-seg");
        if (driverCountBtn) {
            wizardSetDriverCount(Number(driverCountBtn.dataset.driverCount));
            return;
        }
        const zoomButton = event.target.closest("[data-wizard-zoom]");
        if (zoomButton && state.groupWizard.open) {
            const current = Number(state.groupWizard.previewZoom || .82);
            const action = zoomButton.dataset.wizardZoom;
            let next = action === "in" ? current + .1 : action === "out" ? current - .1 : .82;
            if (action === "reset") {
                const pane = document.querySelector(".wizard-paper-preview-side");
                const sheet = pane?.querySelector(".cargo-sheet");
                if (pane && sheet && sheet.offsetWidth && sheet.offsetHeight) {
                    const zw = (pane.clientWidth - 28) / sheet.offsetWidth;
                    const zh = (pane.clientHeight - 28) / sheet.offsetHeight;
                    next = Math.min(zw, zh);
                }
            }
            state.groupWizard.previewZoom = Math.max(.3, Math.min(1.25, next));
            renderGroupWizard();
            return;
        }
        const pageBtn = event.target.closest("[data-wizard-page]");
        if (pageBtn && state.groupWizard.open) {
            const jobs = groupWizardSelectedJobs();
            const computed = computeWizardPagesAndDrivers(jobs);
            const pageCount = computed.length || 1;
            const currentPage = state.groupWizard.currentPage || 0;
            const dir = pageBtn.dataset.wizardPage;
            const next = dir === "next" ? currentPage + 1 : currentPage - 1;
            state.groupWizard.currentPage = Math.max(0, Math.min(pageCount - 1, next));
            renderGroupWizard();
            return;
        }
        if (event.target.closest("[data-wpf-clear]")) {
            state.groupWizard.pickFilter = "";
            state.groupWizard.pickCustomer = "";
            renderGroupWizard();
            return;
        }
        const woaBtn = event.target.closest("[data-woa-select]");
        if (woaBtn) {
            const action = woaBtn.dataset.woaSelect;
            const g = state.groupWizard;
            const shown = new Set(wizardPickVisibleJobs(g.jobs || [], g.pickFilter, g.pickCustomer).map(j => j.houseNumber));
            const kept = (g.selectedHouses || []).filter(h => !shown.has(h));
            // With a filter on, the buttons only touch the rows on screen; hidden picks stay.
            g.selectedHouses = action === "all" ? [ ...kept, ...shown ] : kept;
            state.groupWizard.currentPage = 0;
            renderGroupWizard();
            return;
        }
        const overviewRow = event.target.closest(".wizard-overview-row");
        if (overviewRow && event.target.type !== "checkbox") {
            const chk = overviewRow.querySelector(".wizard-overview-check");
            if (chk) {
                chk.checked = !chk.checked;
                const val = chk.value;
                if (chk.checked) {
                    if (!state.groupWizard.selectedHouses.includes(val)) state.groupWizard.selectedHouses.push(val);
                } else {
                    state.groupWizard.selectedHouses = state.groupWizard.selectedHouses.filter(h => h !== val);
                }
                state.groupWizard.currentPage = 0;
                renderGroupWizard();
            }
            return;
        }
    });
    $("#autoGroupDetails")?.addEventListener("input", event => {
        const pick = event.target.closest("#wizardPickFilter");
        if (!pick) return;
        const caret = pick.selectionStart;
        state.groupWizard.pickFilter = pick.value;
        renderGroupWizard();
        const again = $("#wizardPickFilter");
        if (again) { again.focus(); try { again.setSelectionRange(caret, caret); } catch (e) {} }
    });
    $("#autoGroupDetails")?.addEventListener("change", event => {
        const sel = event.target.closest("#wizardPickCustomer");
        if (!sel) return;
        state.groupWizard.pickCustomer = sel.value;
        renderGroupWizard();
    });
    $("#autoGroupDetails")?.addEventListener("input", event => {
        const input = event.target.closest("#wizardHouseSearch");
        if (!input) return;
        state.groupWizard.search = input.value;
        renderGroupWizard();
    });
    $("#manualGroupSearch")?.addEventListener("input", () => {
        renderManualGroupList();
        renderGroupPreview();
    });
    $("#manualGroupDriver")?.addEventListener("change", renderGroupPreview);
    $("#manualGroupList")?.addEventListener("change", event => {
        const checkbox = event.target.closest("input[type='checkbox']");
        if (!checkbox) return;
        if (checkbox.checked) {
            if (!state.selectedManualHouses.includes(checkbox.value)) state.selectedManualHouses.push(checkbox.value);
        } else {
            state.selectedManualHouses = state.selectedManualHouses.filter(house => house !== checkbox.value);
        }
        renderManualGroupList();
        renderGroupPreview();
    });
    $("#buildManualGroupBtn")?.addEventListener("click", () => {
        const jobs = selectedManualJobs();
        if (!jobs.length) {
            toast("เลือก House อย่างน้อย 1 งานก่อนสร้างกลุ่ม");
            return;
        }
        prepareAdminFormForJobs(jobs, manualGroupDriver());
        setGroupPreview(jobs, manualGroupDriver());
        toast(`สร้าง Preview กลุ่มงาน ${jobs.length} งานแล้ว`);
    });
    $("#issueManualGroupBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const jobs = selectedManualJobs();
        if (!jobs.length) throw new Error("เลือก House อย่างน้อย 1 งานก่อนออกใบ Cargo");
        const unconfirmedOut = jobs.filter(j => !j.csConfirmed);
        if (unconfirmedOut.length) throw new Error(`งาน ${unconfirmedOut.map(j => j.houseNumber).join(", ")} ยังรอ CS ยืนยัน Invoice`);
        prepareAdminFormForJobs(jobs, manualGroupDriver());
        const createdJobs = await issueAdminCargoFromCurrentForm();
        setView("cargo-history");
        printCargoOnly();
        toast(`ออกใบ Cargo แล้ว ${createdJobs.length || jobs.length} งาน และย้ายไปประวัติ`);
    }));
    $("#printGroupPreviewBtn")?.addEventListener("click", () => {
        const jobs = state._groupCtfJobs || [];
        if (!jobs.length) {
            toast("เลือกกลุ่มงานก่อนพิมพ์", "error");
            return;
        }
        const csWait = jobs.filter(j => !j.csConfirmed);
        if (csWait.length) {
            toast(`${csWait.length} งานยังไม่ผ่าน CS ยืนยัน: ${csWait.slice(0, 5).map(j => j.houseNumber).join(", ")}${csWait.length > 5 ? " ..." : ""}`, "error");
            return;
        }
        if (state.groupingTab === "inbound") {
            const preview = $("#groupCargoPreview");
            if (!preview?.innerHTML) return;
            const win = window.open("", "_blank", "width=820,height=900");
            win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeHtml(printFileTitle("Cargo", jobs.map(j => j.houseNumber)))}</title>\n        <link rel="stylesheet" href="/styles.css">\n        <style>@media print{.no-print{display:none!important}}</style></head>\n        <body>${preview.innerHTML}\n        <div class="no-print" style="text-align:center;margin-top:20px">\n          <button onclick="window.print()" style="padding:12px 32px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-size:16px;font-weight:700;cursor:pointer;margin-right:12px">พิมพ์</button>\n          <button onclick="window.close()" style="padding:12px 24px;background:#64748b;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer">ปิด</button>\n        </div></body></html>`);
            win.document.close();
            return;
        }
        const allJobs = state.dashboard?.jobs || [];
        const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>Cargo Transfer Form</title>\n<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;padding:12px}@media print{.no-print{display:none!important}}</style>\n</head><body>\n${buildCtfPreviewHtml({
            driver: $("#groupCtfDriver")?.value || "",
            plate: $("#groupCtfPlate")?.value || "",
            velType: $("#groupCtfVelType")?.value || "6 ล้อ",
            tmo: $("#groupCtfTmo")?.value || "INTER",
            relBy: $("#groupCtfReleaseBy")?.value || "",
            unloadBy: $("#groupCtfUnloadBy")?.value || "",
            rows: jobs.map(j => ({
                houseNumber: j.houseNumber,
                flightNumber: j.flightNo || j.flightNumber || "",
                customerName: j.customerName || "",
                destination: j.destAirport || j.destination || "",
                pieces: j.pieceCount || "",
                awbNumber: j.awbNumber || ""
            })),
            jobs: allJobs
        })}\n<div class="no-print" style="text-align:center;margin-top:20px">\n  <button onclick="window.print()" style="padding:12px 32px;background:#0f766e;color:#fff;border:none;border-radius:8px;font-size:16px;font-weight:700;cursor:pointer;margin-right:12px">พิมพ์</button>\n  <button onclick="window.close()" style="padding:12px 24px;background:#64748b;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer">ปิด</button>\n</div></body></html>`;
        openCtfPrint(html, printFileTitle("CTF", jobs.map(j => j.houseNumber)));
    });
    $("#alertList")?.addEventListener("click", event => {
        const card = event.target.closest("[data-alert-id]");
        if (!card) return;
        openAlertDetail(card.dataset.alertId);
    });
    $("#alertList")?.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const card = event.target.closest(".ak-card.clickable");
        if (!card || event.target !== card) return;
        event.preventDefault();
        card.click();
    });
    document.addEventListener("click", event => {
        document.querySelectorAll("details.rh-admin-tools[open]").forEach(menu => {
            if (!menu.contains(event.target)) menu.open = false;
        });
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        document.querySelectorAll("details.rh-admin-tools[open]").forEach(menu => {
            menu.open = false;
            menu.querySelector("summary")?.focus();
        });
    });
    organizeDashboard();
    $("#alertSearch")?.addEventListener("input", event => {
        state.alertSearch = event.target.value;
        renderAlerts();
    });
    // Open-job list search: House, Master, customer, Flight, place or units.
    $("#adminQueueSearch")?.addEventListener("input", event => {
        state.adminQueueSearch = event.target.value;
        renderAdminApprovedQueue();
    });
    // One menu, two ways: 1 House (admin) or several Houses (grouping). The search carries over.
    $$("[data-open-mode]").forEach(button => button.addEventListener("click", () => {
        const mode = button.dataset.openMode;
        if (mode === "grouping" && state.adminQueueSearch && !state.autoGroupSearch) {
            state.autoGroupSearch = state.adminQueueSearch;
            const box = $("#autoGroupSearch");
            if (box) box.value = state.autoGroupSearch;
        }
        if (mode === "admin" && state.autoGroupSearch && !state.adminQueueSearch) {
            state.adminQueueSearch = state.autoGroupSearch;
            const box = $("#adminQueueSearch");
            if (box) box.value = state.adminQueueSearch;
        }
        setView(mode);
        if (mode === "grouping" && typeof renderAdminWorkQueue === "function") renderAdminWorkQueue();
        if (mode === "admin") renderAdminApprovedQueue();
    }));
    // The grouping search box filters the auto-group list by customer, date, place, Flight or House.
    $("#autoGroupSearch")?.addEventListener("input", event => {
        state.autoGroupSearch = event.target.value;
        renderAdminWorkQueue();
    });
    $("#outboundGroupSearch")?.addEventListener("input", event => {
        state.outboundGroupSearch = event.target.value;
        renderOutboundGroups();
    });
    $("#alertFilterBar")?.addEventListener("click", event => {
        const tab = event.target.closest("[data-alert-filter]");
        if (!tab) return;
        state.alertFilter = tab.dataset.alertFilter;
        renderAlerts();
    });
    [ "closeAlertDetailModal", "cancelAlertDetailModal" ].forEach(id => $(`#${id}`)?.addEventListener("click", closeAlertDetail));
    $("#alertDetailModal")?.addEventListener("click", event => {
        if (event.target.id === "alertDetailModal") closeAlertDetail();
    });
    document.addEventListener("click", event => {
        const qh = event.target.closest("[data-quick-house]");
        if (qh?.dataset.quickHouse) openJobQuickView(qh.dataset.quickHouse);
    });
    [ "closeJobQuickModal", "jqvClose" ].forEach(id => $(`#${id}`)?.addEventListener("click", closeJobQuickView));
    $("#jobQuickModal")?.addEventListener("click", event => {
        if (event.target.id === "jobQuickModal") closeJobQuickView();
    });
    $("#jqvGoDetail")?.addEventListener("click", () => {
        const house = state.quickViewHouse;
        closeJobQuickView();
        if (house) {
            state.selectedHouse = house;
            setView("orders");
            refresh();
        }
    });
    $("#jqvGoGroup")?.addEventListener("click", () => {
        closeJobQuickView();
        setView("grouping");
        refresh();
    });
    $("#primaryAlertActionBtn")?.addEventListener("click", confirmAlertUpdate);
    $("#secondaryAlertActionBtn")?.addEventListener("click", () => {
        const item = alertItemById(state.selectedAlertId);
        if (!item?.job?.cargoIssuedAt) return;
        closeAlertDetail();
        state.selectedHistoryHouse = item.job.houseNumber;
        setView("cargo-history");
        renderCargoHistory();
    });
    $("#cargoHistorySearch")?.addEventListener("input", event => {
        state.cargoHistoryFilters.search = event.target.value;
        renderCargoHistory();
    });
    $("#cargoHistoryFrom")?.addEventListener("change", event => {
        state.cargoHistoryFilters.from = event.target.value;
        renderCargoHistory();
    });
    $("#cargoHistoryTo")?.addEventListener("change", event => {
        state.cargoHistoryFilters.to = event.target.value;
        renderCargoHistory();
    });
    $("#printHistoryCargoBtn")?.addEventListener("click", () => {
        const job = findExactJob(state.selectedHistoryHouse);
        if (!job) {
            toast("เลือกใบ Cargo จากประวัติก่อนพิมพ์ซ้ำ");
            return;
        }
        fillAdminFormFromJob(job);
        printCargoOnly();
    });
    $("#adminCreateResult").addEventListener("click", event => {
        if (event.target.closest("[data-admin-result-print]")) {
            printCargoOnly();
            return;
        }
        if (event.target.closest("[data-admin-result-track]")) {
            setView("orders");
            renderOrderCards();
            renderTimeline();
        }
    });
    $("#issueCargoBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        let job = findJob();
        if (!job) throw new Error("กรุณาเลือกงานก่อน / Please select an order first");
        const wasIssued = Boolean(job.cargoIssuedAt);
        if (!job.cargoIssuedAt) {
            const data = await api("/api/admin/issue-cargo", {
                houseNumber: job.houseNumber
            });
            state.dashboard = data.dashboard;
            job = findJob(job.houseNumber);
        }
        fillAdminFormFromJob(job);
        renderAdminWorkQueue();
        if (!wasIssued) {
            renderOrderDetail();
            toast("ออกใบ Cargo แล้ว — กดดูประวัติหรือพิมพ์ได้ที่หน้า Cargo History");
        } else {
            setView("cargo-history");
            state.selectedHistoryHouse = job.houseNumber;
            renderCargoHistory();
            toast("เปิดประวัติใบ Cargo แล้ว");
        }
    }));
    $("#adminVehiclePlate")?.addEventListener("change", () => { fillAdminVehicleType(); renderCargoPreview(); });
    for (const id of [ "adminFlightNo", "adminProductType", "adminRouteType" ]) {
        $("#" + id)?.addEventListener("input", renderAdminAirlineRule);
        $("#" + id)?.addEventListener("change", renderAdminAirlineRule);
    }
    [ "adminPickupDate", "adminCustomer", "adminPickupLocation", "adminDriverName", "adminVehiclePlate", "adminVehicleType", "adminFlightNo", "adminMawb", "adminFlightTime", "adminPieceCount", "adminPickupItems", "adminPackageType", "adminDestination" ].forEach(id => {
        $(`#${id}`).addEventListener("input", () => {
            if (id === "adminPickupDate") applyAdminPickupDateToRows();
            updateAdminBatchSummary();
            renderCargoPreview();
        });
    });
    $("#terminalHouse").addEventListener("input", updateTerminalRequirements);
    $("#billingHouse").addEventListener("input", renderBillingContext);
    [ "billingCustomerName", "billingCustomerEmail", "billingCustomerPhone", "billingCustomerTaxId", "billingCustomerCreditTerm", "billingCustomerAddress" ].forEach(id => {
        $(`#${id}`)?.addEventListener("input", () => renderBillingContext(true));
    });
    $("#saveBillingCustomerBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const job = billingSelectedJob();
        const data = await api("/api/customers/upsert", {
            houseNumber: job?.houseNumber || $("#billingHouse").value.trim(),
            id: job?.customerId || "",
            name: $("#billingCustomerName").value.trim(),
            billingEmail: $("#billingCustomerEmail").value.trim(),
            phone: $("#billingCustomerPhone").value.trim(),
            taxId: $("#billingCustomerTaxId").value.trim(),
            creditTerm: $("#billingCustomerCreditTerm").value,
            address: $("#billingCustomerAddress").value.trim()
        });
        state.dashboard = data.dashboard;
        state.customers = data.customers || state.customers;
        renderAll();
        toast("บันทึกลูกค้าแล้ว / Customer saved");
    }));
    $("#buildBillingGroupsBtn")?.addEventListener("click", () => {
        state.selectedBillingBatchId = "";
        renderBillingBatchBuilder();
    });
    [ "batchDateFrom", "batchDateTo", "batchPeriodFilter", "batchPlanFilter" ].forEach(id => {
        $(`#${id}`)?.addEventListener("change", () => {
            state.selectedBillingBatchId = "";
            renderBillingBatchBuilder();
        });
    });
    $("#billingBatchGroupList")?.addEventListener("click", event => {
        const card = event.target.closest("[data-batch-id]");
        if (!card) return;
        state.selectedBillingBatchId = card.dataset.batchId;
        renderBillingBatchBuilder();
    });
    $("#reviewBillingBatchBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const group = selectedBillingBatch();
        if (!group) throw new Error("กรุณาเลือกกลุ่มวางบิล");
        const data = await api("/api/billing/review-batch", {
            houseNumbers: group.jobs.map(job => job.houseNumber),
            groupName: `${group.month}-${group.period}-${group.plan}`
        });
        state.dashboard = data.dashboard;
        renderAll();
        toast(`ตรวจเอกสาร ${group.jobs.length} House แล้ว`);
    }));
    $("#generateBillingBatchBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const group = selectedBillingBatch();
        if (!group) throw new Error("กรุณาเลือกกลุ่มวางบิล");
        // Houses without a round code (e.g. customer delivers): the user confirms the trip count; never count Houses as trips.
        let tripCount;
        if (!group.tripCountKnown) {
            const typed = await scdPrompt({ required: true, title: "ยืนยันจำนวนรอบรถ", note: "ชุดนี้มี House ที่ไม่มีรหัสรอบรถ ห้ามนับจำนวน House เป็นจำนวนเที่ยว", label: "จำนวนรอบรถจริง", type: "number", okText: "ยืนยัน" });
            if (typed == null || String(typed).trim() === "") return;
            tripCount = Number(typed);
            if (!Number.isInteger(tripCount) || tripCount < 1) throw new Error("จำนวนรอบรถต้องเป็นจำนวนเต็มตั้งแต่ 1");
        }
        const data = await api("/api/billing/generate-batch", {
            ...billingSitOptions(),
            houseNumbers: group.jobs.map(job => job.houseNumber),
            billingMonth: group.month,
            billingPeriod: group.period,
            billingPlan: group.plan,
            amount: Number($("#billingBatchAmount")?.value || group.amount),
            ...(tripCount ? { tripCount } : {})
        });
        state.dashboard = data.dashboard;
        $("#invoiceId").value = data.bill.id;
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>${data.bill.houseNumbers.length} House · ${money(data.bill.amount)} บาท · <a href="${assetUrl(data.bill.pdfUrl)}" target="_blank" rel="noreferrer">เปิดเอกสารรวม</a>`;
        renderAll();
        toast("สร้าง Draft ใบวางบิลแบบกลุ่มแล้ว");
    }));
    $("#exportBillingBatchBtn")?.addEventListener("click", exportSelectedBillingBatch);
    $("#matchBillingBatchBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const group = selectedBillingBatch();
        if (!group) throw new Error("กรุณาเลือกกลุ่มวางบิล");
        const answer = await scdPrompt({ title: `Match เอกสารจริง ${group.jobs.length} House`, note: "เทียบเอกสารฉบับจริงกับรูปในระบบแล้ว ถ้าตรงทั้งหมดให้กดยืนยันโดยเว้นว่าง ถ้าไม่ตรงให้พิมพ์ว่าต่างกันตรงไหน", label: "หมายเหตุ (เว้นว่างถ้าตรงทั้งหมด)", okText: "บันทึก Match" });
        if (answer === null || answer === undefined) return;
        const note = String(answer).trim();
        const data = await api("/api/billing/match", { houseNumbers: group.jobs.map(job => job.houseNumber), matched: !note, note });
        state.dashboard = data.dashboard;
        renderAll();
        toast(note ? `บันทึกว่าเอกสารไม่ตรง ${group.jobs.length} House` : `Match เอกสารจริงแล้ว ${group.jobs.length} House`);
    }));
    $("#draftAllBillingBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const groups = buildBillingBatchGroups().filter(group => group.reviewed && group.tripCountKnown && group.jobs.every(job => job.status !== "InvoiceDrafted"));
        if (!groups.length) throw new Error("ยังไม่มีกลุ่มที่ตรวจเอกสารครบและผูกรอบรถครบ");
        if (!await showWhConfirm(`สร้าง Draft ใบวางบิล ${groups.length} กลุ่ม (${groups.reduce((n, g) => n + g.jobs.length, 0)} House) ตามรอบที่เลือก?`)) return;
        let made = 0;
        const failed = [];
        for (const group of groups) {
            try {
                const data = await api("/api/billing/generate-batch", { ...billingSitOptions(), houseNumbers: group.jobs.map(job => job.houseNumber), billingMonth: group.month, billingPeriod: group.period, billingPlan: group.plan, amount: group.amount });
                state.dashboard = data.dashboard;
                made++;
            } catch (error) { failed.push(`${group.customerName} ${billingPeriodLabel(group.period)}: ${error.message}`); }
        }
        renderAll();
        toast(failed.length ? `สร้าง Draft ${made} กลุ่ม · ไม่สำเร็จ ${failed.length} กลุ่ม` : `สร้าง Draft ครบ ${made} กลุ่มแล้ว`);
        if (failed.length) $("#billingResult").innerHTML = failed.map(item => `<div>${safeHtml(item)}</div>`).join("");
    }));
    $("#scanHouse").addEventListener("input", event => {
        const normalized = normalizeHouseBarcode(event.currentTarget.value);
        if (normalized !== event.currentTarget.value.trim() && normalized.length >= 8) event.currentTarget.value = normalized;
        updateInboundInfo();
    });
    $$("[data-ops-target]").forEach(button => {
        button.addEventListener("click", () => showOpsSection(button.dataset.opsTarget));
    });
    $$(".ops-main-card").forEach(button => {
        button.addEventListener("click", () => showRolePanel(button.dataset.roleTarget));
    });
    $("#terminalHouse").addEventListener("change", event => {
        event.currentTarget.value = normalizeHouseBarcode(event.currentTarget.value);
        updateTerminalRequirements();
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
    startWebOfflineSync();
    $("#checkInBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const gps = await getGps();
        state.pickupStartTime = (new Date).toISOString();
        await api("/api/pickup/checkin", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: "u_driver_01",
            startTime: state.pickupStartTime,
            startPlace: $("#driverStartPlace").value.trim(),
            ...gps
        });
        toast("เช็คอินสำเร็จ / Check-in complete");
    }));
    $("#loadCargoBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        validatePickupFlow();
        const gps = await getGps();
        await api("/api/pickup/load", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: "u_driver_01",
            pickupCase: $("#driverPickupCase").value,
            checklist: checkedPickupItems(),
            pickupItems: syncPickupItemsText(),
            packageType: $("#driverPackageType").value,
            endPlace: $("#driverEndPlace").value.trim(),
            ...gps
        });
        state.cargoLoaded = true;
        $("#loadCargoBtn").classList.add("loaded");
        $("#loadCargoBtn").textContent = "โหลดขึ้นรถแล้ว / Cargo loaded";
        toast("โหลดสินค้าขึ้นรถแล้ว / Cargo loaded");
    }));
    $("#completePickupBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        validatePickupFlow({
            requireLoaded: true
        });
        const gps = await getGps();
        const productImages = await filesToCompressedBase64($("#productImages"));
        const cargoImages = await filesToCompressedBase64($("#cargoImages"));
        await api("/api/pickup/complete", {
            houseNumber: primaryHouseNumber(),
            houseNumbers: pickupHouseNumbers(),
            userId: "u_driver_01",
            startTime: state.pickupStartTime,
            ...gps,
            productImages: productImages,
            cargoImages: cargoImages,
            pickupCase: $("#driverPickupCase").value,
            checklist: checkedPickupItems(),
            pieceCount: $("#driverPieceCount").value,
            pickupItems: syncPickupItemsText(),
            packageType: $("#driverPackageType").value,
            inspectorName: $("#driverInspectorName").value.trim(),
            receiverName: $("#driverReceiverName").value.trim(),
            endPlace: $("#driverEndPlace").value.trim()
        });
        toast("จบงาน Pickup แล้ว / Pickup completed");
    }));
    $("#twinScanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        if (window.MoveCartons.sendRelocationToMove(findExactJob($("#scanHouse").value), $("#scanLocation").value, () => showOpsSection("web-inbound-move"), toast)) return;
        await api("/api/inbound/twin-scan", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            locationId: $("#scanLocation").value.trim(),
            userId: "u_wh_01",
            trackType: $("#trackType").value,
            dimensionText: $("#dimensionText").value.trim()
        });
        toast("ล็อกตำแหน่งสำเร็จ / Location locked");
    }));
    $("#docCheckBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const documentFiles = await filesToCompressedBase64($("#inboundDocFiles"));
        await api("/api/inbound/document-check", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: "u_wh_01",
            documentStatus: $("#inboundDocStatus").value,
            note: $("#inboundDocNote").value.trim(),
            documentFiles: documentFiles
        });
        toast($("#inboundDocStatus").value === "Missing" ? "พักงานรอ EI Confirm / Pending EI" : "ตรวจเอกสารแล้ว / Document checked");
    }));
    $("#openInboundBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/inbound/open", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: "u_wh_01",
            eiConfirmed: $("#inboundEiConfirmed").checked
        });
        toast("เปิดงานรับเข้าแล้ว / Inbound opened");
    }));
    $("#flightChanged").addEventListener("change", () => FlightUI.sync(findExactJob($("#scanHouse").value)));
    $("#previewFlightBtn").addEventListener("click", event => FlightUI.runPreview(event.currentTarget, findExactJob($("#scanHouse").value), api, toast));
    $("#houseScanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const payload = FlightUI.payload(findExactJob($("#scanHouse").value));
        await api("/api/inbound/scan-house", payload);
        toast(payload.flightChanged ? "บันทึก Flight แล้ว ยอดรับ สถานะและ Location คงเดิม แจ้งเตือนและเก็บประวัติการเปลี่ยนแล้ว" : "ตรวจ House แล้ว สถานะงานที่ดำเนินการแล้วคงเดิม");
    }));
    const moveCartons = window.MoveCartons.create({
        input: $("#moveCartonCode"),
        list: $("#moveCartonList"),
        clear: $("#moveCartonClearBtn"),
        camera: $("#moveCartonCameraBtn"),
        job: () => findExactJob($("#scanHouse").value),
        toast
    });
    $("#scanHouse")?.addEventListener("change", () => moveCartons.reset());
    $("#moveLocationBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const newLocationId = ($("#moveLocationId").value || $("#scanLocation").value).trim();
        if (!newLocationId) throw new Error("กรุณากรอก Location ใหม่");
        const cartonScans = moveCartons.codes();
        if (!cartonScans.length) throw new Error("ยิงบาร์โค้ดกล่องที่ย้ายอย่างน้อย 1 กล่องก่อน");
        const msg = $("#whConfirmMsg");
        if (msg) msg.style.whiteSpace = "pre-line";
        if (!await showWhConfirm(moveCartons.confirmText(newLocationId))) return;
        await api("/api/inbound/move-location", {
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            newLocationId: newLocationId,
            userId: "u_wh_01",
            note: $("#dimensionText").value.trim(),
            cartonScans,
            confirmMoved: true
        });
        moveCartons.reset();
        toast("ย้าย Location สำเร็จ / Location moved");
    }));
    $("#closeInboundBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const evidenceFiles = await filesToCompressedBase64($("#inboundEvidenceFiles"));
        await api("/api/inbound/close", {
            requestId: crypto.randomUUID(),
            houseNumber: normalizeHouseBarcode($("#scanHouse").value),
            userId: "u_wh_01",
            evidenceFiles: evidenceFiles
        });
        toast("ปิดงานรับเข้าแล้ว / Inbound closed");
    }));
    $("#locateGoodsBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        // The label on the goods must be scanned: never fall back to the House typed above.
        const scannedHouse = normalizeHouseBarcode($("#outboundFoundScan").value);
        if (!scannedHouse) throw new Error("กรุณาสแกนป้าย House ที่ตัวสินค้า");
        await api("/api/outbound/confirm-location", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            scannedHouse: scannedHouse,
            userId: "u_wh_01"
        });
        toast("ยืนยันเจอสินค้าแล้ว / Goods found");
    }));
    $("#loadTransferHouseBtn").addEventListener("click", () => {
        const job = findExactJob($("#terminalHouse").value);
        const saved=job?.cargoTransferDocument;
        $("#transferHouseList").value = (saved?.rows?.map(row=>row.houseNumber) || job?.cargoTransferGroup || [job?.houseNumber || normalizeHouseBarcode($("#terminalHouse").value)]).join("\n");
        $("#transferDriver").value = saved?.driver || job?.aotDriverName || job?.driverName || "";
        $("#transferPlate").value = saved?.plate || job?.aotVehiclePlate || job?.vehiclePlate || "";
        $("#transferTo").value = saved?.to || job?.terminalDestination || "TG";
        $("#transferDate").value = saved?.date || job?.cargoTransferDate || "";
        $("#transferTime").value = saved?.time || job?.cargoTransferTime || "";
        $("#transferFrom").value = saved?.from || job?.cargoTransferFrom || "WH3";
        $("#transferReleaseBy").value = saved?.releaseBy || job?.cargoTransferReleaseBy || "";
        $("#transferVehicleType").value = saved?.vehicleType || job?.aotVehicleType || job?.vehicleType || "";
        renderTransferPreview();
    });
    $("#outboundPrepFlightFilter").addEventListener("change", renderOutboundPreparationQueue);
    $("#outboundPreparationQueue").addEventListener("change", event => {
        if (event.target.matches(".outbound-prep-check")) syncOutboundSelection();
    });
    $("#selectVisibleOutboundBtn").addEventListener("click", () => {
        $$(".outbound-prep-check").forEach(input => {
            input.checked = true;
        });
        syncOutboundSelection();
    });
    $("#clearOutboundSelectionBtn").addEventListener("click", () => {
        $("#transferHouseList").value = "";
        renderOutboundPreparationQueue();
        renderTransferPreview();
    });
    $$("[data-open-outbound]").forEach(button => button.addEventListener("click", () => {
        showOpsSection(button.dataset.openOutbound);
        $$("[data-outbound-phase]").forEach(item => item.classList.toggle("active", item === button));
    }));
    $("#loadTransferDetailsBtn").addEventListener("click", () => {
        const job=transferJobs()[0], details=job?.cargoTransferDetails || {}, box=$("#transferDetailsFields");
        box.dataset.updatedAt=details.updatedAt || "";
        box.dataset.houses=JSON.stringify(transferHouseNumbers());
        box.querySelectorAll("[data-ctf-detail]").forEach(input=>{
            const value=details[input.dataset.ctfDetail] || "";
            input.value=input.type==="datetime-local" && value ? new Date(new Date(value).getTime()+7*3600000).toISOString().slice(0,16) : value;
        });
        toast("โหลดข้อมูลท้ายใบแล้ว — เวลาตามประเทศไทย");
    });
    $("#saveTransferDetailsBtn").addEventListener("click", event=>runAction(event.currentTarget,async()=>{
        const box=$("#transferDetailsFields"),houses=transferHouseNumbers(),details={};
        if(box.dataset.houses!==JSON.stringify(houses))throw new Error("กรุณากดโหลดข้อมูลท้ายใบของชุด House นี้ก่อน");
        box.querySelectorAll("[data-ctf-detail]").forEach(input=>{
            details[input.dataset.ctfDetail]=input.type==="datetime-local" && input.value ? new Date(input.value+":00+07:00").toISOString() : input.value.trim();
        });
        const data=await api("/api/outbound/transfer-form",{action:"record",houses,details,expectedUpdatedAt:box.dataset.updatedAt || ""});
        state.dashboard=data.dashboard;
        box.dataset.updatedAt=data.jobs?.[0]?.cargoTransferDetails?.updatedAt || "";
        renderTransferPreview();toast("บันทึกข้อมูลท้ายใบแล้ว");
    }));
    $("#previewTransferBtn").addEventListener("click", renderTransferPreview);
    $("#printTransferBtn").addEventListener("click", printTransferOnly);
    $("#issueTransferBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const { houses, selectedJobs } = validateTransferSelection("issue");
        for (const [id, label] of [["transferDate", "วันที่ส่ง"], ["transferTime", "เวลา"], ["transferFrom", "ต้นทาง"], ["transferDriver", "คนขับ"], ["transferPlate", "ทะเบียนรถ"], ["transferVehicleType", "ประเภทรถ"], ["transferReleaseBy", "ผู้ปล่อยสินค้า"]]) {
            if (!$("#" + id).value.trim()) throw new Error(`กรุณาระบุ${label}ก่อนออก Cargo Transfer`);
        }
        if (!$("#transferPermitFiles").files.length) throw new Error("ต้องแนบเอกสาร Permit ก่อนออก Cargo Transfer");
        if (selectedJobs.some(transferNeedsLithiumDoc) && !$("#transferLithiumFiles").files.length) {
            throw new Error("ชุดงานนี้มีสินค้าลิเทียม กรุณาแนบเอกสาร Lithium ก่อนออกใบ");
        }
        const permitFiles = await filesToCompressedBase64($("#transferPermitFiles"));
        const lithiumFiles = await filesToCompressedBase64($("#transferLithiumFiles"));
        const data = await api("/api/outbound/transfer-form", {
            action: "issue",
            houses: houses,
            transferDate: $("#transferDate").value,
            transferTime: $("#transferTime").value,
            transferFrom: $("#transferFrom").value.trim(),
            transferTo: $("#transferTo").value,
            driverName: $("#transferDriver").value.trim(),
            vehiclePlate: $("#transferPlate").value.trim(),
            vehicleType: $("#transferVehicleType").value.trim(),
            releaseBy: $("#transferReleaseBy").value.trim(),
            eiBarcodeReference: $("#eiSystemScan").value.trim(),
            permitFiles: permitFiles,
            lithiumFiles: lithiumFiles,
            userId: currentWebUser()?.id || ""
        });
        if (data.dashboard) state.dashboard = data.dashboard;
        renderTransferPreview();
        $("#transferIssueResult").innerHTML = `<strong>ออกใบ Cargo Transfer สำเร็จ</strong><span>${houses.length} House · พร้อมสั่งพิมพ์</span>`;
        toast("ออกใบ Cargo Transfer สำเร็จ / Transfer form issued");
    }));
    $("#confirmTransferReturnBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const { houses } = validateTransferSelection("return");
        if (!$("#returnedTransferFile").files.length) throw new Error("กรุณาแนบ Cargo Transfer ตัวจริงคืนก่อนยืนยัน");
        const proof = await fileToCompressedBase64($("#returnedTransferFile"));
        const data = await api("/api/outbound/transfer-form", {
            action: "return",
            houses: houses,
            userId: currentWebUser()?.id || "",
            imageBase64: proof.base64,
            mimeType: proof.mimeType
        });
        state.dashboard = data.dashboard;
        $("#transferIssueResult").innerHTML = `<strong>รับเอกสารตัวจริงคืนแล้ว</strong><span>แนบหลักฐานเข้าระบบเรียบร้อย</span>`;
        toast("ยืนยันรับ Cargo Transfer ตัวจริงคืนแล้ว / Document returned");
    }));
    $("#pickingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const documentFiles = await filesToCompressedBase64($("#outboundDocs"));
        await api("/api/outbound/picking", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_wh_01",
            note: $("#cargoTransferNote").value.trim(),
            documentFiles: documentFiles
        });
        toast("เบิกสินค้าแล้ว / Goods picked");
    }));
    $("#eiApproveBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const proof = await fileToCompressedBase64($("#eiProofImage"));
        await api("/api/outbound/ei-approve", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_wh_01",
            imageBase64: proof.base64,
            mimeType: proof.mimeType
        });
        toast("EI approve แล้ว / EI approved");
    }));
    $("#aotBookingBtn").addEventListener("click", event => runAction(event.currentTarget, () => submitAotBooking(false)));
    $("#aotApproveBtn").addEventListener("click", event => runAction(event.currentTarget, () => submitAotBooking(true)));
    $("#aotBatchList")?.addEventListener("change", updateAotBatchSummary);
    $("#terminalDestination")?.addEventListener("change", event => { event.currentTarget.dataset.touched = "1"; });
    for (const id of [ "aotVehiclePlate", "aotDriverName", "aotVehicleType", "aotQueueNo" ]) $("#" + id)?.addEventListener("input", event => { delete event.currentTarget.dataset.auto; });
    $("#aotVehiclePlate")?.addEventListener("change", () => {
        const type = $("#aotVehicleType");
        if (type && (!type.value.trim() || type.dataset.auto)) { type.value = vehicleTypeForPlate($("#aotVehiclePlate").value); type.dataset.auto = "1"; }
    });
    for (const [selector, phase, message] of [["#wh3LoadStartBtn", "wh3-load-start", "บันทึกเริ่มโหลด WH3 แล้ว"], ["#terminalQueueReceivedBtn", "queue", "บันทึกรับคิว Terminal แล้ว"]]) {
        $(selector)?.addEventListener("click", event => runAction(event.currentTarget, async () => {
            await api("/api/outbound/load-bay", { houseNumber: normalizeHouseBarcode($("#terminalHouse").value), phase });
            toast(message);
        }));
    }
    $("#loadBayBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const houseNumber = normalizeHouseBarcode($("#terminalHouse").value);
        if (!houseNumber) throw new Error("กรุณาระบุ House ก่อนโหลดขึ้นรถ");
        if (!await showWhConfirm(`ยืนยันโหลดเสร็จและออก WH3 สำหรับ House ${houseNumber}?\n\nระบบจะบันทึกเวลาออก WH3 และหลักฐานรูปก่อนออกเดินทาง`)) return;
        const image = await fileToCompressedBase64($("#preLoadPhoto"));
        await api("/api/outbound/load-bay", {
            houseNumber: houseNumber,
            userId: "u_wh_01",
            imageBase64: image.base64,
            mimeType: image.mimeType,
            arrived: false
        });
        toast("โหลดเสร็จและออก WH3 แล้ว / Departed WH3");
    }));
    $("#terminalArrivalBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const houseNumber = normalizeHouseBarcode($("#terminalHouse").value);
        if (!houseNumber) throw new Error("กรุณาระบุ House ก่อนยืนยันถึง Terminal");
        if (!await showWhConfirm(`ยืนยันว่า House ${houseNumber} ถึง Terminal แล้ว?\n\nหลังยืนยัน งานจะเข้าสู่ขั้นชั่งน้ำหนัก / X-Ray / ปิดงานก่อนวางบิล`)) return;
        await api("/api/outbound/load-bay", {
            houseNumber: houseNumber,
            userId: "u_driver_01",
            arrived: true
        });
        toast("ส่งถึง Terminal แล้ว / Terminal arrived");
    }));
    $("#validateDocBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const job = findExactJob($("#terminalHouse").value.trim());
        if (job?.requiresLithiumDocs && !$("#lithiumDoc").files.length) {
            throw new Error("งานลิเธียมต้องแนบเอกสารก่อน / Lithium document is required");
        }
        const doc = await fileToCompressedBase64($("#lithiumDoc"));
        await api("/api/outbound/validate", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            lithiumDocBase64: doc.base64,
            mimeType: doc.mimeType
        });
        toast("ตรวจเอกสารสำเร็จ / Documents validated");
    }));
    $("#weighStartBtn")?.addEventListener("click", async () => {
        const houseNumber = normalizeHouseBarcode($("#terminalHouse").value);
        if (!houseNumber) {
            toast("กรอก House Number ก่อน");
            return;
        }
        const btn = $("#weighStartBtn");
        btn.disabled = true;
        const now = new Date;
        btn.textContent = "✓ เริ่ม " + now.toLocaleTimeString("th-TH");
        btn.style.background = "#dcfce7";
        const display = $("#weighStartDisplay");
        if (display) display.textContent = "เริ่มชั่ง " + now.toLocaleTimeString("th-TH");
        try {
            await api("/api/outbound/weigh-start", {
                houseNumber: houseNumber,
                userId: state.user?.id || "u_terminal_01"
            });
        } catch (e) {}
    });
    $("#weightDimensionBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/weight-dimension", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_terminal_01",
            weight: $("#terminalWeight").value.trim(),
            dimension: $("#terminalDimension").value.trim()
        });
        toast("บันทึกน้ำหนักและขนาดเรียบร้อยแล้ว");
    }));
    $("#xrayPassedBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_terminal_01",
            passed: true,
            requiresRescan: false
        });
        toast("บันทึก X-Ray ผ่าน / X-Ray passed");
    }));
    $("#rescanBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_terminal_01",
            passed: false,
            requiresRescan: true
        });
        toast("ส่ง Alert Re-X-Ray แล้ว / Alert sent");
    }));
    $("#xrayHoldBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/xray", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_terminal_01",
            passed: false,
            requiresRescan: false,
            hold: true
        });
        toast("Hold งานไว้ตรวจสอบ");
    }));
    $("#packingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        await api("/api/outbound/weight-dimension", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            userId: "u_terminal_01",
            weight: $("#terminalWeight").value.trim(),
            dimension: $("#terminalDimension").value.trim(),
            packing: true
        });
        toast("Packing/Consolidation แล้ว");
    }));
    $("#loadingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        if (!$("#trayNumber").value.trim()) throw new Error("กรุณากรอกเลข ULD หรือ Pallet ก่อนกด Close Complete");
        const image = await fileToCompressedBase64($("#loadingImage"));
        await api("/api/outbound/loading-detail", {
            houseNumber: normalizeHouseBarcode($("#terminalHouse").value),
            imageBase64: image.base64,
            mimeType: image.mimeType,
            trayNumber: $("#trayNumber").value.trim()
        });
        toast("อัปโหลด Loading Detail แล้ว / Loading detail uploaded");
    }));
    $("#generateBillBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const house = $("#billingHouse").value.trim();
        const job = findExactJob(normalizeHouseBarcode(house));
        let amount;
        if (job && !(Number(job.amount) > 0)) {
            const answer = await scdPrompt({ title: `ยังไม่มียอดค่าขนส่ง ${job.houseNumber}`, note: "ใบงานนี้ยอด 0 บาท กรอกยอดค่าขนส่งก่อนสร้าง Draft Invoice (งานไม่คิดเงินให้พิมพ์ 0)", label: "ยอดค่าขนส่ง (บาท)", type: "number", okText: "บันทึกยอดและสร้าง Invoice" });
            if (answer === null) return;
            if (!String(answer).trim()) throw new Error("กรุณากรอกยอดค่าขนส่ง (งานไม่คิดเงินให้พิมพ์ 0)");
            amount = Number(String(answer).replace(/,/g, ""));
            if (!Number.isFinite(amount) || amount < 0) throw new Error("ยอดค่าขนส่งต้องเป็นตัวเลขไม่ติดลบ");
        }
        const data = await api("/api/billing/generate", {
            ...billingSitOptions(),
            houseNumber: house,
            ...(amount !== undefined ? { amount } : {})
        });
        state.dashboard = data.dashboard;
        $("#invoiceId").value = data.bill.id;
        renderAll();
        $("#invoiceId").value = data.bill.id;
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>ยอด ${money(data.bill.amount)} บาท · <a href="${assetUrl(data.bill.pdfUrl)}" target="_blank" rel="noreferrer">เปิดเอกสาร / Open document</a>`;
        renderBillingContext();
        toast("สร้างใบแจ้งหนี้ Draft แล้ว / Invoice draft created");
    }));
    $("#previewInvoiceBtn").addEventListener("click", () => {
        const invoice = selectedInvoice();
        if (!invoice?.pdfUrl) return toast("ยังไม่มี Draft Invoice ให้เปิดดู");
        window.open(assetUrl(invoice.pdfUrl), "_blank", "noopener,noreferrer");
    });
    $("#printInvoiceBtn").addEventListener("click", () => {
        const invoice = selectedInvoice();
        if (!invoice?.pdfUrl) return toast("ยังไม่มี Draft Invoice ให้พิมพ์");
        const win = window.open(assetUrl(invoice.pdfUrl), "_blank", "noopener,noreferrer");
        if (win) win.addEventListener("load", () => win.print(), {
            once: true
        });
    });
    $("#matchBillingBtn")?.addEventListener("click", event => runAction(event.currentTarget, async () => {
        const house = $("#billingHouse").value.trim();
        if (!house) throw new Error("กรอก House ก่อนกด Match");
        const answer = await scdPrompt({ title: `Match เอกสารจริง ${house}`, note: "ถ้าเอกสารจริงตรงกับรูปในระบบ กดบันทึกโดยเว้นว่าง ถ้าไม่ตรง ให้พิมพ์ว่าต่างกันตรงไหน", label: "หมายเหตุ (เว้นว่างถ้าตรง)", okText: "บันทึก Match" });
        if (answer === null || answer === undefined) return;
        const note = String(answer).trim();
        const data = await api("/api/billing/match", { houseNumber: house, matched: !note, note });
        state.dashboard = data.dashboard;
        renderAll();
        toast(note ? `บันทึกว่าเอกสารไม่ตรง: ${house}` : `Match เอกสารจริงแล้ว: ${house}`);
    }));
    $("#reviewBillingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/review", {
            houseNumber: $("#billingHouse").value.trim(),
            status: "Reviewed",
            note: $("#billingReviewNote").value.trim()
        });
        state.dashboard = data.dashboard;
        renderAll();
        $("#billingResult").innerHTML = `<strong>${data.job.houseNumber}</strong><br>เอกสารพร้อมวางบิล / Documents reviewed`;
        toast("เอกสารพร้อมวางบิล / Reviewed");
    }));
    $("#holdBillingBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const data = await api("/api/billing/review", {
            houseNumber: $("#billingHouse").value.trim(),
            status: "Hold",
            note: $("#billingReviewNote").value.trim()
        });
        state.dashboard = data.dashboard;
        renderAll();
        $("#billingResult").innerHTML = `<strong>${data.job.houseNumber}</strong><br>พักรายการไว้ตรวจเอกสารเพิ่ม / Pending review`;
        toast("พักรายการแล้ว / Hold");
    }));
    $("#sendInvoiceBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const emailFiles = await filesToCompressedBase64($("#billingEmailFiles"));
        const data = await api("/api/billing/send-email", {
            invoiceId: $("#invoiceId").value.trim(),
            emailFiles: emailFiles
        });
        state.dashboard = data.dashboard;
        renderAll();
        $("#invoiceId").value = data.bill.id;
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>${data.bill.status} · ${data.bill.billingEmail} · แนบ ${data.bill.emailAttachments?.length || 0} ไฟล์`;
        toast("บันทึกสถานะส่งอีเมลแล้ว / Email status saved");
    }));
    $("#invoiceId").addEventListener("input", updateBillingCloseButton);
    $("#markBilledBtn").addEventListener("click", async event => {
        const button = event.currentTarget;
        if (button.disabled) return;
        button.disabled = true;
        try {
        const invoiceId = $("#invoiceId").value.trim();
        if (!invoiceId) throw new Error("กรุณาระบุเลขใบแจ้งหนี้ก่อนปิดวางบิล");
        const invoice = state.dashboard?.billing.find(bill => bill.id === invoiceId);
        if (!invoice) throw new Error("ไม่พบ Invoice กรุณารีเฟรชและตรวจเลขใบแจ้งหนี้");
        if (!await confirmBillingClose(invoice)) return;
        const data = await api("/api/billing/mark-billed", {
            invoiceId: invoiceId
        });
        state.dashboard = data.dashboard;
        renderAll();
        $("#invoiceId").value = data.bill.id;
        $("#billingResult").innerHTML = `<strong>${data.bill.id}</strong><br>Billed · Due ${data.bill.dueDate}`;
        toast("ปิดเป็น Billed แล้ว / Billed");
        await refresh();
        } catch (error) {
            toast(error.message);
        } finally {
            button.disabled = false;
            updateBillingCloseButton();
            button.focus();
        }
    });
    $$("#adminSteps [data-admin-step-go]").forEach(tab => tab.addEventListener("click", () => setAdminStep(Number(tab.dataset.adminStepGo))));
    $("#adminStepNext")?.addEventListener("click", () => { setAdminStep((state.adminStep || 1) + 1); $("#adminEditorPanel")?.scrollIntoView({ block: "start", behavior: "smooth" }); });
    $("#adminStepBack")?.addEventListener("click", () => { setAdminStep((state.adminStep || 1) - 1, { force: true }); $("#adminEditorPanel")?.scrollIntoView({ block: "start", behavior: "smooth" }); });
    $("#adminEditorPanel")?.addEventListener("input", () => updateAdminStepSummaries());
    $("#adminEditorPanel")?.addEventListener("change", () => updateAdminStepSummaries());
    setAdminStep(1, { force: true });
    if ($("#adminVehiclePlate")?.value && !$("#adminVehicleType")?.value) fillAdminVehicleType();
    $("#createJobBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const { rows, payload } = adminPayloadFromCurrentForm();
        const data = await api(rows.length > 1 ? "/api/admin/job-batch" : "/api/admin/job", payload);
        if (data.dashboard) state.dashboard = data.dashboard;
        const createdJobs = data.jobs || (data.job ? [ data.job ] : []);
        if (createdJobs[0]) {
            state.selectedHouse = createdJobs[0].houseNumber;
            fillAdminFormFromJob(createdJobs[0]);
        }
        renderAll();
        renderCargoPreview();
        const resultEl = $("#adminCreateResult");
        const waitCs = createdJobs.filter(j => !j.csConfirmed);
        if (resultEl && createdJobs[0]) {
            resultEl.innerHTML = waitCs.length ? `<strong>${createdJobs[0].houseNumber}</strong>\n        <span class="cs-wait-badge">รอ CS ยืนยัน ${waitCs.length} งาน</span>\n        <button type="button" data-admin-result-track>ดูสถานะ / Track</button>` : `<strong>${createdJobs[0].houseNumber}</strong>\n        <button type="button" data-admin-result-print>พิมพ์ใบ Cargo / Print</button>\n        <button type="button" data-admin-result-track>ดูสถานะ / Track</button>`;
        }
        toast(waitCs.length ? `รับงานเข้าแล้ว ${createdJobs.length} งาน — ส่งเข้าคิวงาน Transport เพื่อติดตาม CS อนุมัติก่อนเปิดใบงาน` : createdJobs.length > 1 ? `เปิดงานกลุ่ม ${rows.length} งานแล้ว พร้อมพิมพ์ / Batch ready to print` : "เปิดงานแล้ว พร้อมพิมพ์ / Job ready to print");
    }));
    $("#importFlightBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        openImportPreview("flight", $("#flightCsv").value, "Email / Flight Feed CSV");
    }));
    $("#importScdBtn").addEventListener("click", event => runAction(event.currentTarget, async () => {
        const fileInput = $("#scdCsvFile");
        const file = fileInput.files[0] || $("#csvDropZone")?._pendingFile;
        if (!file) return toast("กรุณาเลือกไฟล์ CSV หรือ Excel ก่อน");
        if (/\.xlsx$/i.test(file.name)) {
            const fileBase64 = await new Promise((res, rej) => {
                const r = new FileReader;
                r.onload = e => res(e.target.result);
                r.onerror = rej;
                r.readAsDataURL(file);
            });
            openXlsxImportPreview(file, fileBase64);
            return;
        }
        const csvText = await new Promise((res, rej) => {
            const r = new FileReader;
            r.onload = e => res(e.target.result);
            r.onerror = rej;
            r.readAsText(file, "utf-8");
        });
        openImportPreview("scd", csvText, file.name);
    }));
    document.querySelectorAll(".admin-mode-card").forEach(btn => {
        btn.addEventListener("click", () => setAdminFlow(btn.dataset.adminMode));
    });
    document.querySelectorAll(".wh-color-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".wh-color-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            whMapState.selectedColor = btn.dataset.color;
        });
    });
    $("#whZoneEditSave")?.addEventListener("click", async () => {
        const zoneId = $("#whZoneEditId")?.value;
        const name = $("#whZoneEditName")?.value.trim();
        const levels = Number($("#whZoneEditLevels")?.value) || 2;
        const color = whMapState._editZoneColor;
        const maxPallets = parseInt($("#whZoneEditMaxPallets")?.value) || 0;
        const maxBoxes = parseInt($("#whZoneEditMaxBoxes")?.value) || 0;
        if (!zoneId || !name) return;
        try {
            await api("/api/warehouse/zone/update", {
                zoneId: zoneId,
                name: name,
                color: color,
                maxPallets: maxPallets,
                maxBoxes: maxBoxes
            });
            const m = $("#whZoneEditModal");
            if (m) m.classList.remove("show");
            await renderWarehouseMap();
            whShowSaveStatus("บันทึกโซนแล้ว");
        } catch (e) {
            toast(e.message, "error");
        }
    });
    function closeWhModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove("show");
        el.setAttribute("aria-hidden", "true");
        el.style.display = "";
    }
    $("#whZoneEditClose")?.addEventListener("click", () => closeWhModal("whZoneEditModal"));
    $("#whZoneEditModal")?.addEventListener("click", e => {
        if (e.target === e.currentTarget) closeWhModal("whZoneEditModal");
    });
    document.querySelectorAll(".wh-color-edit-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".wh-color-edit-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            whMapState._editZoneColor = btn.dataset.color;
        });
    });
    $("#whZoneModalClose")?.addEventListener("click", closeWhZoneModal);
    $("#whZoneModalCancel")?.addEventListener("click", closeWhZoneModal);
    $("#whZoneCreateModal")?.addEventListener("click", e => {
        if (e.target === e.currentTarget) closeWhZoneModal();
    });
    $("#whCreateZoneBtn")?.addEventListener("click", async () => {
        const name = $("#whZoneName")?.value.trim();
        const prefix = $("#whZonePrefix")?.value.trim().toUpperCase();
        const rows = Number($("#whZoneRows")?.value) || 3;
        const cols = Number($("#whZoneCols")?.value) || 3;
        const levels = Number($("#whZoneLevels")?.value) || 1;
        const color = whMapState.selectedColor || "#dbeafe";
        if (!name || !prefix) {
            toast("กรุณากรอกชื่อโซนและ Prefix");
            return;
        }
        const result = $("#whCreateResult");
        if (result) result.textContent = "กำลังสร้าง...";
        try {
            await api("/api/warehouse/zone/create", {
                name: name,
                prefix: prefix,
                rows: rows,
                cols: cols,
                defaultLevels: levels,
                color: color
            });
            closeWhZoneModal();
            renderWarehouseMap();
            whShowSaveStatus(`สร้างโซน "${name}" สำเร็จ`);
        } catch (e) {
            if (result) result.textContent = e.message || "เกิดข้อผิดพลาด";
            toast(e.message || "สร้างโซนไม่ได้", "error");
        }
    });
    $("#whCreateOverlayBtn")?.addEventListener("click", async () => {
        const type = whMapState.selectedOverlayType || "aisle";
        const label = $("#whOverlayLabel")?.value.trim();
        const sublabel = $("#whOverlaySublabel")?.value.trim() || "";
        const color = $("#whOverlayColor")?.value || "#f1f5f9";
        const mapOrder = Number($("#whOverlayOrder")?.value) || (whMapState.overlays.length + whMapState.zones.length) * 2 + 1;
        if (!label) {
            toast("กรุณากรอกชื่อ Overlay");
            return;
        }
        try {
            await api("/api/warehouse/overlay/create", {
                type: type,
                label: label,
                sublabel: sublabel,
                color: color,
                mapOrder: mapOrder
            });
            toast(`เพิ่ม "${label}" แล้ว`);
            const el = $("#whOverlayLabel");
            if (el) el.value = "";
            renderWarehouseMap();
        } catch (e) {
            toast(e.message || "เพิ่มไม่ได้", "error");
        }
    });
    $("#whOvEditSaveBtn")?.addEventListener("click", async () => {
        const ovId = $("#whOvEditId")?.value;
        if (!ovId) return;
        const label = $("#whOvEditLabel")?.value.trim();
        const sublabel = $("#whOvEditSublabel")?.value.trim() || "";
        const color = $("#whOvEditColor")?.value || "#f1f5f9";
        const activeTypeBtn = document.querySelector(".wh-ov-edit-type-btn.active");
        const type = activeTypeBtn?.dataset.ovType || "aisle";
        if (!label) {
            toast("กรุณากรอกชื่อ");
            return;
        }
        try {
            const typeIcons = {
                door: "log-in",
                aisle: "footprints",
                office: "building-2",
                pillar: "square",
                wall: "minus",
                label: "tag",
                rowbreak: "corner-down-left"
            };
            await api("/api/warehouse/overlay/update", {
                overlayId: ovId,
                label: label,
                sublabel: sublabel,
                color: color,
                type: type,
                icon: typeIcons[type] || "square"
            });
            toast("บันทึกแล้ว");
            $("#whOvEditModal")?.classList.remove("show");
            renderWarehouseMap();
        } catch (e) {
            toast(e.message || "บันทึกไม่ได้", "error");
        }
    });
    $("#whOvEditModal")?.addEventListener("click", e => {
        if (e.target === e.currentTarget) {
            e.currentTarget.classList.remove("show");
        }
    });
    const _closeOvEdit = () => {
        const m = $("#whOvEditModal");
        if (m) {
            m.classList.remove("show");
            m.setAttribute("aria-hidden", "true");
        }
    };
    $("#closeWhOvEdit")?.addEventListener("click", _closeOvEdit);
    $("#closeWhOvEdit2")?.addEventListener("click", _closeOvEdit);
    document.querySelectorAll(".wh-ov-edit-type-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".wh-ov-edit-type-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
        });
    });
    document.querySelectorAll(".wh-ov-type-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".wh-ov-type-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            whMapState.selectedOverlayType = btn.dataset.ovType;
        });
    });
    document.querySelectorAll(".wh-tool-btn[data-tool]").forEach(btn => {
        btn.addEventListener("click", () => setWhTool(btn.dataset.tool));
    });
    $("#whPreviewBtn")?.addEventListener("click", () => {
        const area = document.querySelector(".wh-map-area");
        if (area) area.classList.toggle("wh-preview-mode");
    });
    $("#whSaveMapBtn")?.addEventListener("click", () => {
        collapseWhEditorToCard();
    });
    $("#whApplyLayout202609")?.addEventListener("click", applyWarehouseLayout202609);
    $("#whApplyRearLayout")?.addEventListener("click", applyRearWarehouseLayout);
    $("#whZoomOutBtn")?.addEventListener("click", () => applyWarehouseZoom(whViewportState.zoom - .1));
    $("#whZoomInBtn")?.addEventListener("click", () => applyWarehouseZoom(whViewportState.zoom + .1));
    $("#whZoomResetBtn")?.addEventListener("click", resetWarehouseViewport);
    $("#whNewMapBtn")?.addEventListener("click", () => collapseWhEditorToCard());
    $("#whZoneQuickClose")?.addEventListener("click", () => setWhTool("select"));
    $("#whRefreshLog")?.addEventListener("click", loadWhLog);
    document.querySelectorAll("[data-obopen-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
            const mode = btn.dataset.obopenMode;
            obOpenState.mode = mode;
            document.querySelectorAll("[data-obopen-mode]").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            const importPanel = document.getElementById("obOpenImportPanel");
            const createPanel = document.getElementById("obOpenCreatePanel");
            if (importPanel) importPanel.hidden = mode !== "import";
            if (createPanel) createPanel.hidden = mode !== "create";
            obOpenUpdatePreview();
        });
    });
    async function handleObLpFile(file) {
        if (!file) return;
        try {
            toast("กำลังตรวจสอบไฟล์...");
            if (/\.xlsx$/i.test(file.name)) {
                const fileBase64 = await new Promise((res, rej) => {
                    const r = new FileReader;
                    r.onload = ev => res(ev.target.result);
                    r.onerror = rej;
                    r.readAsDataURL(file);
                });
                const preview = await api("/api/loadplan/preview", {
                    fileBase64: fileBase64,
                    fileName: file.name,
                    planRound: $("#lpRoundSelect")?.value || ""
                });
                if (preview.ok) showLpPreviewModal(preview, "", fileBase64);
                return;
            }
            const csvText = await new Promise((res, rej) => {
                const r = new FileReader;
                r.onload = ev => res(ev.target.result);
                r.onerror = rej;
                r.readAsText(file, "utf-8");
            });
            const preview = await api("/api/loadplan/preview", {
                csvText: csvText,
                planRound: $("#lpRoundSelect")?.value || ""
            });
            if (preview.ok) showLpPreviewModal(preview, csvText);
        } catch (err) {
            toast("เกิดข้อผิดพลาด: " + err.message);
        }
    }
    document.getElementById("obOpenCsvFile")?.addEventListener("change", e => {
        handleObLpFile(e.target.files[0]);
        e.target.value = "";
    });
    const obDrop = document.getElementById("obOpenCsvDrop");
    if (obDrop) {
        obDrop.addEventListener("dragover", e => {
            e.preventDefault();
            obDrop.classList.add("drag-over");
        });
        obDrop.addEventListener("dragleave", () => obDrop.classList.remove("drag-over"));
        obDrop.addEventListener("drop", e => {
            e.preventDefault();
            obDrop.classList.remove("drag-over");
            handleObLpFile(e.dataTransfer.files[0]);
        });
    }
    $("#lpRefreshBtn")?.addEventListener("click", renderLoadPlan);
    $("#ctfPrintBtn")?.addEventListener("click", printCargoTransferForm);
    $("#ctfWeightSlipBtn")?.addEventListener("click", printWeightSlips);
    $("#lpCargoTransferBtn")?.addEventListener("click", () => {
        if (!(state.loadPlan?.rows || []).length) return toast("ยังไม่มีงานใน Load Plan รอบนี้ — Import CSV หรือเลือกรอบอื่นก่อน");
        openCargoTransferModal();
    });
    $("#lpFileInput")?.addEventListener("change", e => {
        handleObLpFile(e.target.files[0]);
        e.target.value = "";
    });
    $("#whLocDetailModal")?.addEventListener("click", e => {
        if (e.target.id === "whLocDetailModal") {
            e.currentTarget.classList.remove("show");
            e.currentTarget.setAttribute("aria-hidden", "true");
        }
    });
    $("#closeWhLocDetail")?.addEventListener("click", () => {
        $("#whLocDetailModal")?.classList.remove("show");
        $("#whLocDetailModal")?.setAttribute("aria-hidden", "true");
    });
    $("#whPickerModal")?.addEventListener("click", e => {
        if (e.target.id === "whPickerModal") {
            e.currentTarget.classList.remove("show");
            e.currentTarget.setAttribute("aria-hidden", "true");
        }
    });
    $("#closeWhPicker")?.addEventListener("click", () => {
        $("#whPickerModal")?.classList.remove("show");
        $("#whPickerModal")?.setAttribute("aria-hidden", "true");
    });
    document.addEventListener("click", async e => {
        const btn = e.target.closest("[data-inbound-store]");
        if (!btn) return;
        const house = btn.dataset.inboundStore;
        await loadWarehouseMap();
        openLocationPicker(house);
    });
}

function setAdminFlow(mode) {
    state.adminFlowMode = mode;
    const importPanel = $("#adminImportPanel");
    const createPanel = $("#adminEditorPanel");
    if (!importPanel || !createPanel) return;
    const isImport = mode === "import";
    importPanel.hidden = !isImport;
    createPanel.hidden = isImport;
    document.querySelectorAll(".admin-mode-card").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.adminMode === mode);
    });
    if (!isImport) lucide.createIcons();
}

function selectApprovedJobForCargo(houseNumber) {
    const job = (state.dashboard?.jobs || []).find(item => item.houseNumber === houseNumber);
    if (!job || !job.csConfirmed || job.cargoIssuedAt) return toast("ไม่พบงานที่รอเปิดใบ Cargo");
    state.selectedHouse = job.houseNumber;
    fillAdminFormFromJob(job);
    renderAdminApprovedQueue();
    document.getElementById("adminEditorPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast(`เลือก ${job.houseNumber} แล้ว — ตรวจข้อมูลและจัดรถก่อนกดเปิดใบงาน`);
}

function renderAdminApprovedQueue() {
    const legacyModeChooser = document.querySelector("#view-admin > .admin-mode-chooser");
    const legacyImportPanel = $("#adminImportPanel");
    if (legacyModeChooser) legacyModeChooser.style.setProperty("display", "none", "important");
    if (legacyImportPanel) legacyImportPanel.style.setProperty("display", "none", "important");
    const list = $("#adminApprovedQueue");
    if (!list) return;
    const allJobs = adminUnopenedJobs();
    const keyword = String(state.adminQueueSearch || "").trim().toLowerCase();
    const jobs = keyword ? allJobs.filter(job => groupSearchMatches([ job.houseNumber, job.mawbNumber || job.masterNumber, job.customerName, job.flightNo, job.pickupLocation, jobReferenceLabel(job), jobPackingLabel(job) ].join(" "), keyword)) : allJobs;
    const count = $("#adminQueueCount");
    if (count) count.textContent = keyword ? `${jobs.length}/${allJobs.length} งาน` : `${allJobs.length} งาน`;
    list.innerHTML = jobs.length ? jobs.map(job => `\n      <button class="queue-job ${state.selectedHouse === job.houseNumber ? "selected" : ""}" type="button" onclick="selectApprovedJobForCargo('${escapeAttr(job.houseNumber)}')">\n        <span class="queue-main"><strong>${safeHtml(jobReferenceLabel(job))}</strong><small>${safeHtml(job.customerName || "-")} · ${safeHtml(job.flightNo || "ยังไม่มี Flight")} · ${safeHtml(jobPackingLabel(job))}</small></span>\n        <span class="queue-tags"><b class="ok">CS อนุมัติแล้ว</b><b>เลือกเปิดใบ</b></span>\n      </button>`).join("") : (keyword && allJobs.length ? `<div class="empty-state compact">ไม่พบงานที่ตรงกับ "${safeHtml(keyword)}"</div>` : `<div class="empty-state compact">ไม่มีงานที่ CS อนุมัติรอเปิดใบ Cargo</div>`);
}

// Grouping search: plain text match, or the same text without dashes and spaces so a
// Master typed as 99912345678 still finds 999-12345678.
function groupSearchMatches(haystack, keyword) {
    const text = String(haystack || "").toLowerCase();
    if (text.includes(keyword)) return true;
    const compactKeyword = keyword.replace(/[\s-]/g, "");
    return compactKeyword.length >= 4 && text.replace(/[\s-]/g, "").includes(compactKeyword);
}

function renderAdminWorkQueue() {
    const list = $("#adminWorkQueue");
    if (!list) return;
    const groups = adminUnopenedGroups();
    const total = groups.reduce((sum, group) => sum + group.jobs.length, 0);
    const keyword = (state.autoGroupSearch || "").trim().toLowerCase();
    const visibleGroups = groups.map((group, index) => ({
        group: group,
        index: index
    })).filter(({group: group}) => {
        if (!keyword) return true;
        const haystack = [ group.customerName, group.pickupDate, group.pickupLocation, group.flightNo, ...group.jobs.map(job => `${job.houseNumber} ${job.mawbNumber || job.masterNumber || ""} ${job.customerName || ""} ${job.flightNo || ""} ${job.pickupLocation || ""}`) ].join(" ");
        return groupSearchMatches(haystack, keyword);
    });
    const visibleTotal = visibleGroups.reduce((sum, item) => sum + item.group.jobs.length, 0);
    state.adminQueueGroups = groups;
    const count = $("#adminUnopenedCount");
    if (count) count.textContent = keyword ? `${visibleTotal}/${total} งาน` : `${total} ${localizeText("งาน / jobs")}`;
    list.innerHTML = visibleGroups.length ? `\n    ${visibleGroups.slice(0, 24).map(({group: group, index: index}) => {
        const needsDriver = group.jobs.some(job => !job.driverId || !job.vehiclePlate);
        const notIssued = group.jobs.some(job => !job.cargoIssuedAt);
        const houses = group.jobs.map(job => job.houseNumber).slice(0, 3).join(", ");
        const moreHouses = group.jobs.length > 3 ? ` +${group.jobs.length - 3}` : "";
        const loc = group.pickupLocation || "-";
        const locShort = loc.length > 28 ? loc.slice(0, 28) + "…" : loc;
        const borderCls = notIssued || needsDriver ? "qj-border-warn" : "qj-border-ok";
        return `\n        <button class="queue-job qj-card ${borderCls} ${state.groupWizard.groupIndex === index ? "selected" : ""}" type="button" data-admin-open-group="${index}">\n          <div class="qj-top">\n            <strong class="qj-company">${safeHtml(group.customerName || "-")}</strong>\n            <div class="qj-right">\n              <span class="qj-pill ${notIssued || needsDriver ? "warn" : "ok"}">${group.jobs.length} งาน</span>\n              <span class="qj-date">${safeHtml(group.pickupDate || "-")} · ${safeHtml(group.flightNo || "-")}</span>\n            </div>\n          </div>\n          <div class="qj-bottom">\n            <span class="qj-houses">${safeHtml(houses)}${moreHouses}</span>\n            <div class="qj-tags">\n              <span class="qj-tag ${notIssued ? "warn" : "ok"}">${notIssued ? "⚠ ยังไม่ออกใบ" : "✓ ออกใบแล้ว"}</span>\n              <span class="qj-tag ${needsDriver ? "warn" : "ok"}">${needsDriver ? "⚠ รอเลือกคนขับ" : "✓ มีคนขับแล้ว"}</span>\n            </div>\n          </div>\n        </button>\n      `;
    }).join("")}` : `<div class="empty-state compact">${localizeText("ไม่มีงานรอเปิด / No unopened jobs")}</div>`;
}

function renderAlerts() {
    const target = $("#alertList");
    if (!target) return;
    const keyword = (state.alertSearch || "").trim().toLowerCase();
    const items = alertActionItems().filter(item => {
        if (!keyword) return true;
        return [ item.title, item.message, item.customerName, item.houseNumber, item.type, item.category, item.job?.flightNo, ...item.changes || [] ].join(" ").toLowerCase().includes(keyword);
    });
    const CHANGE_LABELS = {
        CUSTOMER_CHANGED: "ลูกค้าเปลี่ยน",
        FLIGHT_CHANGED: "เที่ยวบินเปลี่ยน",
        FLIGHT_TIME_CHANGED: "วันเวลาเที่ยวบินเปลี่ยน",
        DESTINATION_CHANGED: "ปลายทางเปลี่ยน",
        DATE_CHANGED: "วันที่เปลี่ยน",
        WEIGHT_CHANGED: "น้ำหนักเปลี่ยน",
        PIECE_CHANGED: "จำนวนชิ้นเปลี่ยน",
        STATUS_CHANGED: "สถานะเปลี่ยน"
    };
    const groups = [ {
        key: "flight-change",
        title: "ไฟล์บินเปลี่ยน",
        hint: "ข้อมูลเที่ยวบินมีการเปลี่ยนแปลง",
        color: "#ef4444",
        bg: "#fff5f5"
    }, {
        key: "not-issued",
        title: "งานใหม่",
        hint: "ต้องส่งจัดกลุ่มและออกใบ Cargo",
        color: "#f59e0b",
        bg: "#fffbeb"
    }, {
        key: "issued-review",
        title: "ออกใบแล้ว",
        hint: "มีใบเดิม — ตรวจเทียบก่อนยืนยัน",
        color: "#3b82f6",
        bg: "#eff6ff"
    }, {
        key: "system",
        title: "เหตุการณ์ระบบ",
        hint: "ประวัติการเปิดงาน นำเข้าไฟล์ กิจกรรมอื่น",
        color: "#6b7280",
        bg: "#f8fafc"
    } ];
    const isBlank = value => !value || String(value).trim() === "-";
    const relativeTime = value => {
        const time = value ? new Date(value).getTime() : NaN;
        if (!Number.isFinite(time)) return "";
        const minutes = Math.round((Date.now() - time) / 6e4);
        if (minutes < 1) return "เมื่อสักครู่";
        if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
        const hours = Math.round(minutes / 60);
        if (hours < 24) return `${hours} ชม.ที่แล้ว`;
        const days = Math.round(hours / 24);
        return days < 7 ? `${days} วันที่แล้ว` : "";
    };
    const filterKey = groups.some(g => g.key === state.alertFilter) ? state.alertFilter : "all";
    const countFor = key => items.filter(i => i.category === key).length;
    const filterBar = $("#alertFilterBar");
    if (filterBar) {
        const tabs = [ {
            key: "all",
            title: "ทั้งหมด",
            color: "#0f172a",
            count: items.length
        }, ...groups.map(g => ({
            ...g,
            count: countFor(g.key)
        })) ];
        filterBar.innerHTML = tabs.map(t => `<button type="button" class="ak-filter${t.key === filterKey ? " active" : ""}" role="tab" aria-selected="${t.key === filterKey}" data-alert-filter="${t.key}" style="--col-color:${t.color}">\n        <span class="ak-filter-dot"></span><span class="ak-filter-label">${t.title}</span><b class="ak-filter-count">${t.count}</b>\n      </button>`).join("");
    }
    target.dataset.filter = filterKey;
    const visibleGroups = filterKey === "all" ? groups : groups.filter(g => g.key === filterKey);
    const cols = visibleGroups.map(g => {
        const categoryItems = items.filter(i => i.category === g.key);
        const rows = categoryItems.slice(0, 30);
        const cardsHtml = rows.map(item => {
            const changeTags = (item.changes || []).map(c => `<span class="change-tag">${safeHtml(CHANGE_LABELS[c] || c)}</span>`).join("");
            const actionView = item.category === "not-issued" ? "grouping" : "orders";
            const actionLabel = item.category === "flight-change" ? "ตรวจไฟล์" : item.category === "not-issued" ? "จัดกลุ่ม" : item.category === "issued-review" ? "ตรวจใบ" : "รายละเอียด";
            const absoluteTime = item.createdAt ? new Date(item.createdAt).toLocaleString("th-TH", {
                dateStyle: "short",
                timeStyle: "short"
            }) : "-";
            const relTime = relativeTime(item.createdAt);
            const headLabel = isBlank(item.houseNumber) ? `<span class="ak-kind">${safeHtml(g.title)}</span>` : `<code class="ak-house">${safeHtml(item.houseNumber)}</code>`;
            return `<article class="ak-card clickable" style="--col-color:${g.color}" data-ak-house="${safeHtml(item.houseNumber || "")}" data-ak-view="${actionView}" role="button" tabindex="0">\n        <div class="ak-card-head">\n          ${headLabel}\n          <time class="ak-time" datetime="${safeHtml(item.createdAt || "")}" title="${safeHtml(absoluteTime)}">${safeHtml(relTime || absoluteTime)}</time>\n        </div>\n        ${isBlank(item.customerName) ? "" : `<p class="ak-customer">${safeHtml(item.customerName)}</p>`}\n        <p class="ak-msg">${safeHtml(item.message || "")}</p>\n        ${changeTags ? `<div class="ak-tags">${changeTags}</div>` : ""}\n        <div class="ak-footer">\n          <div class="ak-actions">\n            <button class="ak-btn-action" type="button"\n                    data-action-view="${actionView}"\n                    data-action-house="${safeHtml(item.houseNumber)}"\n                    style="background:${g.color}">${actionLabel} →</button>\n            <button class="ak-btn-dismiss" type="button"\n                    data-dismiss-id="${safeHtml(item.id)}"\n                    data-dismiss-type="${safeHtml(item.category === "system" ? "system" : "change")}">✓ รับทราบ</button>\n          </div>\n        </div>\n      </article>`;
        }).join("");
        const emptyHtml = rows.length === 0 ? `<div class="ak-empty"><span class="ak-empty-icon" aria-hidden="true">✓</span><p>${keyword ? "ไม่พบรายการที่ตรงกับคำค้น" : "ไม่มีรายการค้าง"}</p></div>` : "";
        const moreNote = categoryItems.length > 30 ? `<p class="ak-more">แสดง 30 จาก ${categoryItems.length} รายการ</p>` : "";
        // Phones with "all" selected show 5 cards per category (CSS); this opens the rest of the category.
        const phoneMore = filterKey === "all" && rows.length > 5 ? `<button type="button" class="ghost-button ak-phone-more" data-ak-open="${g.key}">ดูทั้งหมดในหมวดนี้ (${categoryItems.length})</button>` : "";
        return `<section class="ak-col" data-col="${g.key}" style="--col-color:${g.color};--col-bg:${g.bg}" aria-label="${g.title}">\n      <header class="ak-col-head">\n        <div class="ak-col-title">\n          <span class="ak-col-dot"></span>\n          <strong>${g.title}</strong>\n          <b class="ak-col-count">${categoryItems.length}</b>\n        </div>\n        <p class="ak-col-hint">${g.hint}</p>\n      </header>\n      <div class="ak-col-body">\n        ${cardsHtml}${emptyHtml}${moreNote}${phoneMore}\n      </div>\n    </section>`;
    });
    target.innerHTML = cols.join("");
    target.querySelectorAll("[data-ak-open]").forEach(button => button.addEventListener("click", () => {
        state.alertFilter = button.dataset.akOpen;
        renderAlerts();
        $("#alertFilterBar")?.scrollIntoView({ block: "start" });
    }));
    target.querySelectorAll(".ak-card.clickable").forEach(card => {
        card.addEventListener("click", event => {
            if (event.target.closest("button")) return;
            const house = card.dataset.akHouse;
            if (house && house !== "-" && findExactJob(house)) {
                openJobQuickView(house);
                return;
            }
            const view = card.dataset.akView || "orders";
            setView(view);
            if (house && house !== "-" && view === "orders") {
                const el = $("#orderSearch");
                if (el) {
                    el.value = house;
                    renderOrderCards();
                }
            }
        });
    });
    target.querySelectorAll(".ak-btn-action").forEach(btn => {
        btn.addEventListener("click", () => {
            const view = btn.dataset.actionView || "orders";
            const house = btn.dataset.actionHouse || "";
            setView(view);
            if (house && view === "orders") {
                const el = $("#orderSearch");
                if (el) {
                    el.value = house;
                    renderOrderCards();
                }
            }
        });
    });
    target.querySelectorAll(".ak-btn-dismiss").forEach(btn => {
        btn.addEventListener("click", async () => {
            const id = btn.dataset.dismissId;
            const type = btn.dataset.dismissType;
            const card = btn.closest(".ak-card");
            if (card) {
                card.style.transition = "opacity .2s, transform .18s";
                card.style.opacity = "0";
                card.style.transform = "scale(.96)";
                setTimeout(() => card.remove(), 210);
            }
            if (type === "system") {
                if (state.dashboard?.alerts) state.dashboard.alerts = state.dashboard.alerts.filter(a => a.id !== id);
            } else {
                if (state.dashboard?.importChanges) state.dashboard.importChanges = state.dashboard.importChanges.filter(c => c.id !== id);
            }
            setTimeout(() => renderAlerts(), 250);
            fetch(apiUrl("/api/alerts/dismiss"), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    id: id,
                    type: type
                })
            }).catch(() => {});
        });
    });
    if (currentWebUser()?.role === "Admin" && Date.now() - (state.pinResetFetchedAt || 0) > 120000) loadPinResetRequests();
    const total = items.length;
    const badge = $("#sidebarAlertBadge");
    if (badge) {
        badge.textContent = total;
        badge.hidden = total === 0;
    }
    const bell = $("#bellBadge");
    if (bell) {
        bell.textContent = total;
        bell.hidden = total === 0;
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    initSidebarCollapsed();
    bindEvents();
    if (isWebAuthenticated()) {
        await refresh();
        renderWebLogin();
        applyWebRoleVisibility();
        applyRequestedWebView();
        renderWebSessionUser();
    } else {
        renderWebLogin();
        try {
            const res = await fetch(apiUrl("/api/auth/users"), {
                cache: "no-store"
            });
            if (res.ok) {
                const data = await res.json();
                state.users = data.users || [];
            }
        } catch (_) {}
        renderWebLoginUsers();
    }
    applyLanguage();
    initializeIcons();
});

const attDash = {
    staff: [],
    allUsers: [],
    taskGroups: [],
    draggingUserId: null,
    notifSince: null,
    notifTimer: null,
    liveTimer: null,
    mapSearch: "",
    mapSelectedUserId: ""
};

var _csQueueData = [];
var _csQueuePage = 1;
const CS_QUEUE_PAGE_SIZE = 50;

async function renderCsQueue() {
    const wrap = $("#view-cs-queue");
    if (!wrap) return;
    wrap.innerHTML = `<div class="att-dash-wrap"><div style="padding:20px;color:var(--text-muted)">กำลังโหลด...</div></div>`;
    try {
        const res = await fetch(apiUrl("/api/jobs/pending-cs"));
        const data = await res.json();
        _csQueueData = data.jobs || [];
        _renderCsQueueHtml();
    } catch (e) {
        console.error("renderCsQueue error:", e);
        wrap.innerHTML = `<div class="att-dash-wrap">${loadErrorHtml("โหลดคิวงานไม่สำเร็จ", e, "renderCsQueue()")}</div>`;
    }
}

// Friendly load-failure block: plain-language message, a retry button, and the raw error tucked away.
function loadErrorHtml(title, error, retryCall) {
    const detail = String(error?.message || error || "").trim();
    return `<div class="load-error" role="alert">
      <strong>${safeHtml(title)}</strong>
      <p>ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง หากยังไม่ได้ให้แจ้งผู้ดูแลระบบ</p>
      ${retryCall ? `<button type="button" class="load-error-retry" onclick="${retryCall}">ลองใหม่</button>` : ""}
      ${detail ? `<details><summary>รายละเอียดสำหรับผู้ดูแล</summary><code>${safeHtml(detail)}</code></details>` : ""}
    </div>`;
}

var _csQueueFilters = {
    q: "",
    from: "",
    to: ""
};

var _csQueueTab = "pending";

var _csHistoryData = [];

function csQueueFilterChange() {
    _csQueueFilters.q = document.getElementById("csSearchInput")?.value || "";
    _csQueueFilters.from = document.getElementById("csDateFrom")?.value || "";
    _csQueueFilters.to = document.getElementById("csDateTo")?.value || "";
    _csQueuePage = 1;
    _renderCsQueueList();
}

function csQueueClearFilters() {
    _csQueueFilters = {
        q: "",
        from: "",
        to: ""
    };
    [ "csSearchInput", "csDateFrom", "csDateTo" ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });
    _csQueuePage = 1;
    _renderCsQueueList();
}

async function csSwitchTab(tab) {
    _csQueueTab = tab;
    _csQueuePage = 1;
    document.querySelectorAll(".cs-tab").forEach(b => b.classList.toggle("active", b.dataset.cstab === tab));
    const lbl = document.getElementById("csDateLabel");
    if (lbl) lbl.textContent = tab === "history" ? "วันที่ยืนยัน" : "วันที่รับ";
    if (tab === "history" && !_csHistoryData.length) {
        try {
            const res = await fetch(apiUrl("/api/jobs/cs-history"));
            const data = await res.json();
            _csHistoryData = data.jobs || [];
        } catch (e) {
            toast("โหลดประวัติไม่สำเร็จ");
        }
    }
    _renderCsQueueList();
}

function _csJobDate(j) {
    if (j.pickupDate) return j.pickupDate;
    if (j.createdAt) {
        try {
            return new Date(new Date(j.createdAt).getTime() + 7 * 36e5).toISOString().slice(0, 10);
        } catch (e) {}
    }
    return "";
}

function _csConfirmDate(j) {
    if (!j.csConfirmedAt) return "";
    try {
        return new Date(new Date(j.csConfirmedAt).getTime() + 7 * 36e5).toISOString().slice(0, 10);
    } catch (e) {
        return "";
    }
}

function _csApplyFilters(list, dateFn) {
    const q = (_csQueueFilters.q || "").trim().toLowerCase();
    return list.filter(j => {
        if (q) {
            const hit = jobReferenceMatches(j, q) || jobReferenceLabel(j).toLowerCase().includes(q) || String(j.customerName || "").toLowerCase().includes(q) || String(j.csInvoiceNo || "").toLowerCase().includes(q);
            if (!hit) return false;
        }
        if (_csQueueFilters.from || _csQueueFilters.to) {
            const d = dateFn(j);
            if (!d) return false;
            if (_csQueueFilters.from && d < _csQueueFilters.from) return false;
            if (_csQueueFilters.to && d > _csQueueFilters.to) return false;
        }
        return true;
    });
}

function csSelectDateGroup(btn) {
    const grp = btn.closest(".cs-date-group");
    if (!grp) return;
    const checks = grp.querySelectorAll(".cs-job-check");
    const allChecked = Array.from(checks).every(c => c.checked);
    checks.forEach(c => {
        c.checked = !allChecked;
    });
    btn.textContent = allChecked ? "เลือกทั้งกลุ่ม" : "ยกเลิก";
    onCsJobCheck();
}

function csQueueGoToPage(page) {
    _csQueuePage = Math.max(1, Number(page) || 1);
    _renderCsQueueList();
    document.getElementById("csQueueList")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function csQueuePaginationHtml(total, page, pageSize) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (totalPages <= 1) return "";
    const start = (page - 1) * pageSize + 1;
    const end = Math.min(total, page * pageSize);
    const windowStart = Math.max(1, Math.min(page - 2, totalPages - 4));
    const windowEnd = Math.min(totalPages, windowStart + 4);
    const pages = [];
    for (let p = windowStart; p <= windowEnd; p += 1) pages.push(`<button type="button" onclick="csQueueGoToPage(${p})" ${p === page ? "disabled" : ""} style="min-width:34px;height:34px;border:1px solid ${p === page ? "#0b4ea2" : "var(--border)"};border-radius:8px;background:${p === page ? "#0b4ea2" : "#fff"};color:${p === page ? "#fff" : "var(--text)"};font-weight:700;cursor:${p === page ? "default" : "pointer"}">${p}</button>`);
    return `<nav aria-label="หน้ารายการคิวงาน" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 2px 4px"><span style="font-size:12px;color:var(--text-muted)">แสดง ${start}–${end} จาก ${total} งาน</span><div style="display:flex;align-items:center;gap:6px"><button type="button" onclick="csQueueGoToPage(${page - 1})" ${page <= 1 ? "disabled" : ""} style="height:34px;padding:0 11px;border:1px solid var(--border);border-radius:8px;background:#fff;font-weight:600;cursor:pointer">ก่อนหน้า</button>${windowStart > 1 ? `<span style="color:var(--text-muted)">…</span>` : ""}${pages.join("")}${windowEnd < totalPages ? `<span style="color:var(--text-muted)">…</span>` : ""}<button type="button" onclick="csQueueGoToPage(${page + 1})" ${page >= totalPages ? "disabled" : ""} style="height:34px;padding:0 11px;border:1px solid var(--border);border-radius:8px;background:#fff;font-weight:600;cursor:pointer">ถัดไป</button></div></nav>`;
}

// NEW badge (new-badge.js): kept per signed-in user id, judged on the whole pending list, not the filtered page.
function newBadgeViewer() {
    let id = currentWebUser()?.id || "";
    if (!id) {
        try { const raw = localStorage.getItem(WEB_AUTH_USER_KEY) || ""; id = raw.startsWith("{") ? JSON.parse(raw).id || "" : raw; } catch (error) { id = ""; }
    }
    return String(id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
}
function csNewChecker() {
    if (!window.scdNewItems) return () => false;
    if (!csNewChecker.cache || csNewChecker.cache.data !== _csQueueData) csNewChecker.cache = { data: _csQueueData, fn: window.scdNewItems("cs:" + newBadgeViewer(), (_csQueueData || []).map(j => j.houseNumber)) };
    return csNewChecker.cache.fn;
}

function _renderCsQueueHtml() {
    const wrap = $("#view-cs-queue");
    if (!wrap) return;
    wrap.innerHTML = `\n    <div class="att-dash-wrap">\n      <div class="cs-queue-header">\n        <div>\n          <h2 style="margin:0;font-size:18px;font-weight:500">CS Queue <span style="font-size:13px;color:var(--text-muted);font-weight:400">ยืนยัน Invoice กับลูกค้า</span></h2>\n          <p style="margin:4px 0 0;font-size:12px;color:var(--text-muted)" id="csQueueSummary"></p>\n        </div>\n        <div style="display:flex;gap:8px;align-items:center">\n          <div class="cs-tabs">\n            <button type="button" class="cs-tab active" data-cstab="pending" onclick="csSwitchTab('pending')">รอยืนยัน</button>\n            <button type="button" class="cs-tab" data-cstab="history" onclick="csSwitchTab('history')">ประวัติการยืนยัน</button>\n          </div>\n          <button onclick="_csHistoryData=[];renderCsQueue()" style="padding:7px 14px;border:1px solid var(--border);border-radius:8px;background:var(--surface-1);font-size:12px;cursor:pointer">รีเฟรช</button>\n        </div>\n      </div>\n      <div class="cs-queue-toolbar">\n        <input id="csSearchInput" type="search" placeholder="ค้นหา Onhand / Master / House / บริษัท / Invoice..." oninput="csQueueFilterChange()">\n        <span id="csDateLabel" class="cs-tb-label">วันที่รับ</span>\n        <input id="csDateFrom" type="date" onchange="csQueueFilterChange()">\n        <span class="cs-tb-dash">–</span>\n        <input id="csDateTo" type="date" onchange="csQueueFilterChange()">\n        <button type="button" onclick="csQueueClearFilters()">ล้าง</button>\n        <button type="button" onclick="csBulkConfirmFiltered()" style="background:#dcfce7;color:#15803d;border:1px solid #86efac;font-weight:700">ยืนยันทั้งหมดที่กรอง</button>\n      </div>\n      <div id="csQueueList"></div>\n    </div>`;
    _renderCsQueueList();
    renderReceiptCorrectionReview(wrap);
}

// WH3 count corrections waiting for CS/Admin: shown above the CS queue.
function renderReceiptCorrectionReview(wrap) {
    if (!window.ReceiptCorrection || ![ "CS", "Admin", "Executive" ].includes(currentWebUser()?.role)) return;
    const host = wrap.querySelector(".att-dash-wrap") || wrap;
    const mount = document.createElement("div");
    mount.id = "receiptCorrectionReview";
    const header = host.querySelector(".cs-queue-header");
    if (header) header.after(mount); else host.prepend(mount);
    ReceiptCorrection.loadReview({ api, toast, runAction, mount });
}

function queueSearchHintHtml(query, queueName, activeRule) {
    const term = (query || "").trim();
    if (!term) return "";
    const normalized = term.toUpperCase();
    const job = (state.dashboard?.jobs || []).find(item => jobReferenceMatches(item, normalized));
    if (!job) return `<div class="empty-state" style="margin-top:40px"><p>ไม่พบงานตามเงื่อนไขใน${safeHtml(queueName)}</p><small>คิวนี้แสดงเฉพาะ${safeHtml(activeRule)} หากต้องการตามงานปิดแล้วให้ค้นใน Tracking หรือ Cargo History</small></div>`;
    const isBilled = job.status === "Billed";
    const reason = isBilled ? "งานนี้ปิดเป็นวางบิลแล้ว จึงไม่แสดงในคิวปฏิบัติงาน" : `สถานะปัจจุบันคือ ${statusLabelTh(job.status)} จึงไม่เข้าเงื่อนไขของคิวนี้`;
    return `<div class="empty-state" style="margin-top:40px;text-align:left;max-width:680px;margin-left:auto;margin-right:auto">
        <p style="margin-bottom:8px">พบ House <strong>${safeHtml(job.houseNumber)}</strong> ในระบบแล้ว แต่ไม่อยู่ใน${safeHtml(queueName)}</p>
        <small style="display:block;line-height:1.65">${safeHtml(reason)}<br>คิวนี้แสดงเฉพาะ${safeHtml(activeRule)} ให้ตรวจต่อที่ Tracking หรือ Cargo History</small>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
          <button type="button" data-house="${safeHtml(job.houseNumber)}" onclick="openQueueHintTracking(this)">เปิด Tracking</button>
          <button type="button" class="secondary" onclick="setView('cargo-history')">เปิด Cargo History</button>
        </div>
      </div>`;
}

function openQueueHintTracking(button) {
    const houseNumber = button?.dataset?.house || "";
    setView("orders");
    setTimeout(() => {
        const input = document.getElementById("globalSearch");
        if (input && houseNumber) {
            input.value = houseNumber;
            input.dispatchEvent(new Event("input"));
        }
    }, 80);
}

// Sum Houses by their own units ("168 CTN / 5 PLT"), not a bare piece count.
// extra adds loose counts by unit, e.g. a lane's share of a split House in CTN.
function csPackingSummary(jobs, extra) {
    const totals = {};
    for (const [unit, n] of Object.entries(extra || {})) if (Number(n) > 0) totals[unit] = Number(n);
    for (const job of jobs) {
        const counts = Object.entries(job.packageCounts || {}).filter(([,n])=>Number(n)>0);
        if (counts.length) for (const [unit,n] of counts) totals[unit] = (totals[unit] || 0) + Number(n);
        else {
            const unit = ({Carton:"CTN",Pallet:"PLT",Bundle:"BND"})[job.packageType] || job.packageType || "หน่วย";
            totals[unit] = (totals[unit] || 0) + Number(job.pieceCount || 0);
        }
    }
    return Object.entries(totals).sort(([a],[b])=>a.localeCompare(b)).map(([unit,n])=>`${n} ${unit}`).join(" / ") || "0 หน่วย";
}

function _renderCsQueueList() {
    const listEl = document.getElementById("csQueueList");
    if (!listEl) return;
    const wrap = $("#view-cs-queue");
    renderTransportImportFallback(wrap);
    const queueHeading = wrap?.querySelector(".cs-queue-header h2");
    if (queueHeading) queueHeading.innerHTML = `คิวงาน Transport <span style="font-size:13px;color:var(--text-muted);font-weight:400">ติดตาม CS เพื่ออนุมัติงานก่อนเปิดใบงาน</span>`;
    const pendingTab = wrap?.querySelector('[data-cstab="pending"]');
    const historyTab = wrap?.querySelector('[data-cstab="history"]');
    if (pendingTab) pendingTab.textContent = "รอ CS อนุมัติ";
    if (historyTab) historyTab.textContent = "ประวัติส่งต่อเปิดใบงาน";
    if (_csQueueTab === "history") return _renderCsHistoryTable(listEl);
    const jobs = _csApplyFilters(_csQueueData, _csJobDate);
    const totalPages = Math.max(1, Math.ceil(jobs.length / CS_QUEUE_PAGE_SIZE));
    _csQueuePage = Math.min(_csQueuePage, totalPages);
    const pageJobs = jobs.slice((_csQueuePage - 1) * CS_QUEUE_PAGE_SIZE, _csQueuePage * CS_QUEUE_PAGE_SIZE);
    const totalPieces = jobs.reduce((s, j) => s + Number(j.pieceCount || 0), 0);
    const summary = document.getElementById("csQueueSummary");
    const filtered = jobs.length !== _csQueueData.length;
    if (summary) summary.textContent = `รอ CS อนุมัติ ${jobs.length}${filtered ? " / " + _csQueueData.length : ""} งาน · ${csPackingSummary(jobs)} — Transport ติดตามการอนุมัติก่อนเปิดใบงาน`;
    const byCustomer = {};
    pageJobs.forEach(j => {
        const key = j.customerName || "ไม่ระบุลูกค้า";
        (byCustomer[key] ||= []).push(j);
    });
    const customers = Object.entries(byCustomer).sort((a, b) => a[0].localeCompare(b[0], "th"));
    listEl.innerHTML = !jobs.length ? queueSearchHintHtml(_csQueueFilters.q, "คิวรอ CS อนุมัติ", "งานที่ยังไม่ผ่าน CS และยังไม่ถูกเปิดใบงาน") || `<div class="empty-state" style="margin-top:40px"><p>${filtered ? "ไม่พบงานตามเงื่อนไข" : "✓ ไม่มีงานรอ CS อนุมัติ"}</p></div>` : customers.map(([customer, cJobs]) => {
        const byDate = {};
        cJobs.forEach(j => {
            (byDate[_csJobDate(j) || "ไม่ระบุวันที่"] ||= []).push(j);
        });
        const dates = Object.entries(byDate).sort((a, b) => b[0].localeCompare(a[0]));
        const safeCust = customer.replace(/[^a-zA-Z0-9ก-๙]/g, "_");
        const isNewCs = csNewChecker();
        return `\n      <div class="cs-customer-block">\n        <div class="cs-customer-header">\n          <span class="cs-customer-name">${safeHtml(customer)}</span>\n          <span class="cs-customer-count">${cJobs.length} HAWB · ${safeHtml(csPackingSummary(cJobs))} · ${dates.length} กลุ่มวัน</span>\n        </div>\n        ${dates.map(([date, dJobs], di) => {
            const gkey = `${safeCust}_${di}`;
            return `\n          <div class="cs-date-group" data-gkey="${gkey}">\n            <div class="cs-date-head">\n              <span>${safeHtml(date)} <em>· ${dJobs.length} HAWB · ${safeHtml(csPackingSummary(dJobs))} · 1 Invoice</em></span>\n              <button type="button" class="cs-group-select" onclick="csSelectDateGroup(this)">เลือกทั้งกลุ่ม</button>\n            </div>\n            <div class="cs-jobs-list">\n              ${dJobs.map(j => `\n                <label class="cs-job-row" data-house="${safeHtml(j.houseNumber)}">\n                  <input type="checkbox" class="cs-job-check" value="${safeHtml(j.houseNumber)}" onchange="onCsJobCheck()">\n                  <div class="cs-job-info">\n                    ${jobReferenceFieldsHtml(j, { compact: true })}\n                    <span>${safeHtml(j.destAirport || j.flightNo || "-")} · ${safeHtml(jobPackingLabel(j))}</span>\n                  </div>\n                  <div class="cs-job-meta">\n                    <span class="cs-status-badge pending">${safeHtml(j.manualExtra ? "Manual extra" : "Pending CS")}</span>${isNewCs(j.houseNumber) ? window.scdNewBadge : ""}\n                    <small>${safeHtml([ j.evidenceChannel || "", j.planRound || "" ].filter(Boolean).join(" / ") || "Need approval")}</small>\n                  </div>\n                </label>`).join("")}\n            </div>\n            <div class="cs-confirm-bar">\n              <div style="flex:1;display:flex;flex-direction:column;gap:6px">\n                <div style="font-size:11px;font-weight:600;color:#075985">โทรยืนยันแล้ว — Invoice ของกลุ่มวันนี้:</div>\n                <div style="display:flex;gap:8px;flex-wrap:wrap">\n                  <input type="text" class="cs-invoice-input" placeholder="เลข Invoice (เช่น INV-2026-0001)" id="csInvoice-${gkey}">\n                  <input type="text" class="cs-invoice-input" style="max-width:150px" placeholder="ชื่อผู้ติดต่อ" id="csContact-${gkey}">\n                  <input type="tel" class="cs-invoice-input" style="max-width:170px" placeholder="เบอร์โทรผู้ติดต่อ" id="csPhone-${gkey}">\n                  <select class="cs-invoice-input" style="max-width:130px" id="csEvidenceChannel-${gkey}">\n                    <option value="Line">Line</option>\n                    <option value="Email">Email</option>\n                    <option value="Phone">Phone</option>\n                  </select>\n                  <input type="text" class="cs-invoice-input" style="max-width:220px" placeholder="หลักฐาน/หมายเหตุ" id="csEvidenceNote-${gkey}">\n                  <input type="file" class="cs-evidence-file" accept="image/*,application/pdf" multiple id="csEvidenceFiles-${gkey}">\n                  <button class="cs-confirm-btn" onclick="submitCsConfirm('${gkey}')">✓ Confirm</button>\n                </div>\n              </div>\n            </div>\n          </div>`;
        }).join("")}\n      </div>`;
    }).join("") + csQueuePaginationHtml(jobs.length, _csQueuePage, CS_QUEUE_PAGE_SIZE);
    onCsJobCheck();
}

function renderTransportImportFallback(wrap) {
    if (!wrap || wrap.querySelector("#transportImportFallback")) return;
    const actions = wrap.querySelector(".cs-queue-header > div:last-child");
    if (!actions) return;
    const controls = document.createElement("div");
    controls.id = "transportImportFallback";
    controls.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap";
    controls.innerHTML = `<input id="transportCsvFile" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onchange="prepareTransportImportFile(this.files[0])"><button type="button" class="secondary" onclick="document.getElementById('transportCsvFile').click()">เลือกไฟล์ CSV/Excel</button><button type="button" onclick="openEmergencyJobForm()">+ เพิ่มงานด่วน</button>`;
    actions.appendChild(controls);
}

async function prepareTransportImportFile(file) {
    if (!file) return;
    if (/\.xlsx$/i.test(file.name)) {
        const fileBase64 = await new Promise((resolve, reject) => {
            const reader = new FileReader;
            reader.onload = event => resolve(event.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        openXlsxImportPreview(file, fileBase64);
        return;
    }
    const csvText = await new Promise((resolve, reject) => {
        const reader = new FileReader;
        reader.onload = event => resolve(event.target.result);
        reader.onerror = reject;
        reader.readAsText(file, "utf-8");
    });
    openImportPreview("scd", csvText, file.name);
}

let emergencyJobEditing = false;

function openEmergencyJobForm(job = null) {
    let modal = document.getElementById("emergencyJobModal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "emergencyJobModal";
        modal.className = "modal-backdrop";
        modal.innerHTML = `<section class="export-modal" role="dialog" aria-modal="true" style="max-width:680px"><div class="modal-head"><div><h2 id="emergencyJobTitle">เพิ่มงานด่วน</h2><p>งานจะเข้าคิว Transport และรอ CS อนุมัติก่อนเปิดใบ Cargo</p></div><button class="icon-button" type="button" onclick="closeEmergencyJobForm()">✕</button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:18px"><label>House / HAWB<input id="emergencyHouse" data-required autocomplete="off"></label><label>ลูกค้า<input id="emergencyCustomer" data-required autocomplete="off"></label><label>สถานที่รับสินค้า<input id="emergencyLocation" autocomplete="off"></label><label>จำนวนชิ้น<input id="emergencyPieces" type="number" min="1"></label><label>Flight<input id="emergencyFlight" autocomplete="off" placeholder="เช่น TG640"></label><label>เวลา Flight<input id="emergencyFlightTime" type="datetime-local"></label><label>รหัสเร่งด่วน<select id="emergencyUrgentCode"><option value="">งานด่วนทั่วไป</option><option value="C">C — ห้ามตกเครื่อง</option><option value="K">K — ห้ามตกเครื่อง</option></select></label><label>วันที่รับสินค้า<input id="emergencyPickupDate" type="date"></label><label style="grid-column:1/-1">หมายเหตุ / ผู้แจ้งงาน<textarea id="emergencyNote" rows="3"></textarea></label></div><div id="emergencyDuplicate" hidden style="margin:0 18px 16px;padding:12px;border:1px solid #f59e0b;border-radius:10px;background:#fff7df"></div><div class="modal-actions"><button type="button" class="ghost-button" onclick="closeEmergencyJobForm()">ยกเลิก</button><button type="button" class="primary-button" onclick="saveEmergencyJob()">บันทึกเข้าคิว Transport</button></div></section>`;
        document.body.appendChild(modal);
    }
    emergencyJobEditing = Boolean(job);
    document.getElementById("emergencyJobTitle").textContent = job ? `แก้ไขงานเดิม ${job.houseNumber}` : "เพิ่มงานด่วน";
    document.getElementById("emergencyHouse").value = job?.houseNumber || "";
    document.getElementById("emergencyHouse").readOnly = Boolean(job);
    document.getElementById("emergencyCustomer").value = job?.customerName || "";
    document.getElementById("emergencyLocation").value = job?.pickupLocation || "";
    document.getElementById("emergencyPieces").value = job?.pieceCount || "";
    document.getElementById("emergencyFlight").value = job?.flightNo || "";
    document.getElementById("emergencyFlightTime").value = toDateTimeInput(job?.flightTime);
    document.getElementById("emergencyUrgentCode").value = job?.urgentCode || "";
    document.getElementById("emergencyPickupDate").value = job?.pickupDate || new Date().toISOString().slice(0, 10);
    document.getElementById("emergencyNote").value = job?.evidenceNote || "";
    document.getElementById("emergencyDuplicate").hidden = true;
    modal.classList.add("show");
}

function closeEmergencyJobForm() {
    document.getElementById("emergencyJobModal")?.classList.remove("show");
}

function editExistingEmergencyJob() {
    const houseNumber = document.getElementById("emergencyDuplicate")?.dataset.house;
    const job = (state.dashboard?.jobs || []).find(item => item.houseNumber === houseNumber);
    if (job) openEmergencyJobForm(job);
}

function reviseEmergencyHouse() {
    emergencyJobEditing = false;
    const duplicate = document.getElementById("emergencyDuplicate");
    duplicate.hidden = true;
    const house = document.getElementById("emergencyHouse");
    house.readOnly = false;
    house.value = "";
    house.focus();
}

async function saveEmergencyJob() {
    const payload = {
        houseNumber: document.getElementById("emergencyHouse").value.trim(),
        customerName: document.getElementById("emergencyCustomer").value.trim(),
        pickupLocation: document.getElementById("emergencyLocation").value.trim(),
        pieceCount: document.getElementById("emergencyPieces").value,
        flightNo: document.getElementById("emergencyFlight").value.trim(),
        flightTime: document.getElementById("emergencyFlightTime").value ? new Date(document.getElementById("emergencyFlightTime").value).toISOString() : "",
        pickupDate: document.getElementById("emergencyPickupDate").value,
        urgentCode: document.getElementById("emergencyUrgentCode").value,
        note: document.getElementById("emergencyNote").value.trim(),
        confirmEdit: emergencyJobEditing
    };
    if (!payload.houseNumber || !payload.customerName) return toast("กรุณากรอก House และชื่อลูกค้า");
    const data = await api("/api/transport/emergency-job", payload);
    if (data.duplicate) {
        const duplicate = document.getElementById("emergencyDuplicate");
        duplicate.dataset.house = data.job.houseNumber;
        duplicate.innerHTML = `<strong>พบ House ${safeHtml(data.job.houseNumber)} ในระบบแล้ว</strong><br><span>${safeHtml(data.job.customerName || "-")} · ${safeHtml(statusLabelTh(data.job.status))} · Flight ${safeHtml(data.job.flightNo || "-")}</span><div style="display:flex;gap:8px;margin-top:10px"><button type="button" onclick="editExistingEmergencyJob()">แก้ไขข้อมูลงานเดิม</button><button type="button" class="secondary" onclick="reviseEmergencyHouse()">กลับไปแก้เลข House ใหม่</button></div>`;
        duplicate.hidden = false;
        return;
    }
    state.dashboard = data.dashboard;
    closeEmergencyJobForm();
    toast(data.editing ? "แก้ไขงานเดิมแล้ว — ส่งกลับเข้าคิวรอ CS อนุมัติ" : "เพิ่มงานด่วนแล้ว — รอ CS อนุมัติ");
    await renderCsQueue();
}

function _renderCsHistoryTable(listEl) {
    const rows = _csApplyFilters(_csHistoryData, _csConfirmDate);
    const summary = document.getElementById("csQueueSummary");
    if (summary) summary.textContent = `ประวัติการยืนยัน ${rows.length}${rows.length !== _csHistoryData.length ? " / " + _csHistoryData.length : ""} รายการ (ล่าสุด 500)`;
    listEl.innerHTML = !rows.length ? `<div class="empty-state" style="margin-top:40px"><p>ไม่พบประวัติการยืนยัน</p></div>` : `\n    <div class="cs-history-wrap">\n      <table class="cs-history-table">\n        <thead><tr>\n          <th>ยืนยันเมื่อ</th><th>Onhand / Master / House</th><th>บริษัท</th><th>Invoice สินค้า (ของลูกค้า)</th><th>ผู้ยืนยัน</th><th>ผู้ติดต่อ</th><th>สถานะงาน</th>\n        </tr></thead>\n        <tbody>\n          ${rows.map(j => `\n            <tr>\n              <td>${safeHtml(j.timeLabel || "-")}</td>\n              <td>${jobReferenceFieldsHtml(j)}</td>\n              <td>${safeHtml(j.customerName || "-")}</td>\n              <td>${safeHtml(j.csInvoiceNo || "-")}</td>\n              <td>${safeHtml(j.csConfirmedBy || "-")}</td>\n              <td>${safeHtml(j.csContactName || "-")}</td>\n              <td><span class="pill ${statusClass(j.status)}" title="${safeHtml(j.status || "")}">${statusLabelTh(j.status)}</span></td>\n            </tr>`).join("")}\n        </tbody>\n      </table>\n    </div>`;
}

function onCsJobCheck() {
    document.querySelectorAll(".cs-date-group").forEach(grp => {
        const checks = grp.querySelectorAll(".cs-job-check:checked");
        const bar = grp.querySelector(".cs-confirm-bar");
        if (bar) bar.style.display = checks.length ? "flex" : "none";
    });
}

async function csBulkConfirmFiltered() {
    if (_csQueueTab !== "pending") return toast("สลับไปแท็บรอยืนยันก่อน");
    const jobs = _csApplyFilters(_csQueueData, _csJobDate);
    if (!jobs.length) return toast("ไม่มีงานตามเงื่อนไขให้ยืนยัน");
    const packingSummary = csPackingSummary(jobs);
    const customerCount = new Set(jobs.map(job => job.customerName || "ไม่ระบุลูกค้า")).size;
    const sampleHouses = jobs.slice(0, 8).map(job => job.houseNumber).join(", ");
    const invoiceNo = await scdPrompt({ required: true,
        title: "ยืนยันแบบกลุ่ม " + jobs.length + " งาน",
        note: `ลูกค้า ${customerCount} ราย · ${packingSummary} · ตัวอย่าง House: ${sampleHouses}${jobs.length > 8 ? "..." : ""}`,
        label: "เลขอ้างอิง / Invoice",
        value: "BULK-" + new Date().toISOString().slice(0, 10)
    });
    if (!invoiceNo) return;
    if (!await showWhConfirm(`ยืนยัน CS แบบกลุ่มทั้งหมด ${jobs.length} งาน ด้วยอ้างอิง "${invoiceNo}"?\n\nลูกค้า ${customerCount} ราย · ${packingSummary}\nตัวอย่าง House: ${sampleHouses}${jobs.length > 8 ? "..." : ""}\n\nหลังยืนยัน งานจะหายจากคิวรอ CS และพร้อมเปิดใบ Cargo ทันที`)) return;
    if (jobs.length >= 50) {
        const typedCount = await scdPrompt({
            title: "ยืนยันจำนวนงานอีกครั้ง",
            note: "รายการเกิน 50 งาน เพื่อกันกดยืนยันผิด ให้พิมพ์จำนวนงานให้ตรง",
            label: `พิมพ์ ${jobs.length}`,
            okText: "ยืนยันต่อ"
        });
        if (typedCount !== String(jobs.length)) return toast("ยกเลิก — จำนวนที่พิมพ์ไม่ตรงกับรายการที่กรอง");
    }
    const user = currentWebUser();
    try {
        const data = await requestCsConfirmation({
            houseNumbers: jobs.map(j => j.houseNumber),
            invoiceNo: invoiceNo,
            confirmedBy: user?.name || "CS",
            evidenceChannel: "Bulk",
            evidenceNote: "ยืนยันแบบกลุ่มจากหน้า CS Queue"
        });
        toast(`ยืนยันแบบกลุ่มแล้ว ${data.confirmed} งาน`);
        _csHistoryData = [];
        renderCsQueue();
    } catch (e) {
        toast(e.message || "เกิดข้อผิดพลาด", "error");
    }
}

async function adminResetAllJobs() {
    const user = currentWebUser();
    if (user?.role !== "Admin") return toast("เฉพาะ Admin เท่านั้นที่ล้างงานได้", "error");
    const totalNow = (state.dashboard?.jobs || []).length;
    const svcNow = (svcData && svcData.records || []).length;
    if (!window.confirm(
        "ล้างข้อมูลงานทั้งหมดเพื่อเริ่มนับใหม่?\n\n" +
        "จะถูกลบถาวร: ใบงาน " + totalNow + " ใบ · ใบแจ้งหนี้ · แผนโหลด · ประวัติ import · " +
        "แจ้งเตือน · กลุ่มงาน · คิวช่องเทียบท่า\n" +
        "จะถูกคืนค่าให้ว่าง: ช่องเก็บของในคลัง · ช่องเทียบท่า · ลายนิ้วมือไฟล์จากอีเมล (เพื่อให้ส่งไฟล์เดิมเข้ามาใหม่ได้)\n\n" +
        "ยังอยู่ครบ: ผู้ใช้ · ลูกค้า · ผังคลัง · HR · ตารางเรทค่าบริการ")) return;
    let includeServiceRecords = false;
    if (svcNow) {
        includeServiceRecords = window.confirm(
            "ลบรายการงานบริการที่บันทึกไว้ " + svcNow + " รายการด้วยไหม?\n\n" +
            "ตกลง = ลบด้วย (เริ่มนับยอดวางบิลใหม่ทั้งหมด)\n" +
            "ยกเลิก = เก็บไว้ (ตารางเรทและยอดที่บันทึกไว้ยังอยู่)");
    }
    const word = await scdPrompt({ title: "ยืนยันการล้างข้อมูล", note: "การล้างข้อมูลย้อนกลับไม่ได้", label: "พิมพ์ RESET (ตัวใหญ่) เพื่อยืนยัน", okText: "ล้างข้อมูล" });
    if (word !== "RESET") return toast("ยกเลิก — ไม่ได้ล้างข้อมูล");
    try {
        const data = await api("/api/admin/reset-jobs", { confirm: "RESET_ALL_JOBS", userId: user.id, includeServiceRecords: includeServiceRecords });
        toast(`ล้างแล้ว ${data.removedJobs} งาน · คืนช่องคลัง ${(data.removed && data.removed.freedLocations) || 0} ช่อง — พร้อมรับไฟล์ชุดใหม่`);
        if (data.dashboard) state.dashboard = data.dashboard;
        renderAll();
    } catch (e) {
        toast(e.message || "ล้างข้อมูลไม่สำเร็จ", "error");
    }
}

async function adminPurgeOldJobsKeepToday() {
    const user = currentWebUser();
    if (user?.role !== "Admin") return toast("เฉพาะ Admin เท่านั้นที่ล้างงานเก่าได้", "error");
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
    const jobs = state.dashboard?.jobs || [];
    const isTodayJob = job => {
        const operationalValues = [ job.workDate, job.planDate, job.pickupDate, job.readyTime, job.closeTime, job.flightTime ].filter(Boolean);
        const values = operationalValues.length ? operationalValues : [ job.createdAt ];
        return values.some(value => {
            if (!value) return false;
            const text = String(value);
            if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text === today;
            const d = new Date(text);
            return !Number.isNaN(d.getTime()) && d.toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" }) === today;
        });
    };
    const keepCount = jobs.filter(isTodayJob).length;
    const purgeCount = Math.max(0, jobs.length - keepCount);
    if (!window.confirm(
        `ล้างงานเก่าและเหลือเฉพาะงานวันนี้ (${today})?\n\n` +
        `จะเก็บงานวันนี้ประมาณ ${keepCount} ใบ\n` +
        `จะลบงานเก่าประมาณ ${purgeCount} ใบ พร้อมคิว/แจ้งเตือน/เอกสารแนบที่ผูกกับงานเก่า\n` +
        `ไฟล์เก่าจาก n8n จะถูกกันไม่ให้นำงานก่อน ${today} กลับเข้ามาอีก\n\n` +
        "Admin ทำรายการนี้ได้ทันที แต่ควรใช้เมื่อพร้อมเริ่มรอบงานใหม่แล้ว")) return;
    const word = await scdPrompt({
        title: "ยืนยันล้างงานเก่า",
        note: `ระบบจะเก็บเฉพาะงานวันที่ ${today} และลบงานเก่าออกจากคิว`,
        label: "พิมพ์ TODAY เพื่อยืนยัน",
        okText: "ล้างงานเก่า"
    });
    if (word !== "TODAY") return toast("ยกเลิก — ไม่ได้ล้างงานเก่า");
    try {
        const data = await api("/api/admin/purge-old-jobs", {
            confirm: "KEEP_TODAY_ONLY",
            keepDate: today,
            userId: user.id
        });
        state.dashboard = data.dashboard;
        toast(`ล้างงานเก่าแล้ว ${data.removedJobs || 0} ใบ · เหลืองานวันนี้ ${data.keptJobs || 0} ใบ`);
        renderAll();
    } catch (error) {
        toast(error.message || "ล้างงานเก่าไม่สำเร็จ", "error");
    }
}

async function requestCsConfirmation(payload) {
    const startedAt = Date.now();
    try {
        const response = await fetch(apiUrl("/api/jobs/cs-confirm"), {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
        });
        const data = await parseApiResponse(response, "/api/jobs/cs-confirm");
        if (!data.ok || data.confirmed !== payload.houseNumbers.length) throw new Error(data.error || "ระบบยืนยันงานได้ไม่ครบ กรุณารีเฟรชตรวจสถานะก่อนยืนยันซ้ำ");
        return data;
    } catch (error) {
        // A connection can fail after the shared database committed. Check
        // this exact request's invoice, complete House set and timestamps;
        // never retry an approval POST automatically.
        try {
            const response = await fetch(apiUrl("/api/jobs/cs-history"));
            const history = await parseApiResponse(response, "/api/jobs/cs-history");
            const jobs = payload.houseNumbers.map(house => (history.jobs || []).find(job =>
                job.houseNumber === house && job.csInvoiceNo === payload.invoiceNo &&
                Date.parse(job.csConfirmedAt) >= startedAt - 5000));
            if (payload.invoiceNo && jobs.length && jobs.every(Boolean)) return {
                ok: true, recovered: true, confirmed: jobs.length,
                jobs: jobs.map(job => ({ ...job, csConfirmed: true, csRejected: false, csApprovalRequired: false, evidenceRequired: false }))
            };
        } catch (_) {}
        throw new Error((error.message || "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ") + " — กรุณารีเฟรชตรวจประวัติการยืนยันก่อนกดยืนยันซ้ำ");
    }
}

function mergeCsConfirmedJobs(jobs) {
    if (!state.dashboard) state.dashboard = {jobs:[]};
    const cache = new Map((state.dashboard.jobs || []).map(job => [job.houseNumber, job]));
    for (const job of jobs) cache.set(job.houseNumber, {...cache.get(job.houseNumber), ...job});
    state.dashboard.jobs = [...cache.values()];
}

const csConfirmInFlight = new Set();
async function submitCsConfirm(gkey) {
    const grp = document.querySelector(`.cs-date-group[data-gkey="${gkey}"]`);
    if (!grp) return;
    const invoiceEl = document.getElementById("csInvoice-" + gkey);
    const invoiceNo = invoiceEl?.value?.trim() || "";
    let specialReleaseReason = "";
    if (!invoiceNo) {
        // SRS 2: release the truck before the Invoice exists, with a reason.
        specialReleaseReason = (await scdPrompt({ required: true,
            title: "ยังไม่มีเลข Invoice",
            note: "ปล่อยรถกรณีพิเศษได้ งานจะติดป้าย 'รอ Invoice' และต้องใส่ Invoice ก่อนวางบิล ถ้าไม่ต้องการ กดยกเลิกแล้วกรอก Invoice",
            label: "เหตุผลที่ปล่อยรถก่อนมี Invoice",
            okText: "ปล่อยรถกรณีพิเศษ"
        }) || "").trim();
        if (!specialReleaseReason) {
            toast("กรุณากรอกเลข Invoice ก่อน Confirm");
            invoiceEl?.focus();
            return;
        }
        if (specialReleaseReason.length < 5) return toast("เหตุผลต้องยาวอย่างน้อย 5 ตัวอักษร");
    }
    const checked = Array.from(grp.querySelectorAll(".cs-job-check:checked")).map(el => el.value);
    if (!checked.length) {
        toast("เลือก HAWB ในกลุ่มนี้ก่อน");
        return;
    }
    const contactName = document.getElementById("csContact-" + gkey)?.value?.trim() || "";
    const contactPhone = document.getElementById("csPhone-" + gkey)?.value?.trim() || "";
    const evidenceChannel = document.getElementById("csEvidenceChannel-" + gkey)?.value || "";
    const evidenceNote = document.getElementById("csEvidenceNote-" + gkey)?.value?.trim() || "";
    if (csConfirmInFlight.has(gkey)) return;
    csConfirmInFlight.add(gkey);
    const confirmButton = grp.querySelector(".cs-confirm-btn");
    if (confirmButton) confirmButton.disabled = true;
    const user = currentWebUser();
    try {
        const evidenceFiles = await filesToCompressedBase64(document.getElementById("csEvidenceFiles-" + gkey));
        const data = await requestCsConfirmation({
                houseNumbers: checked,
                invoiceNo: invoiceNo,
                ...(specialReleaseReason ? { specialRelease: true, specialReleaseReason } : {}),
                confirmedBy: user?.name || "CS",
                contactName: contactName,
                contactPhone: contactPhone,
                evidenceChannel: evidenceChannel,
                evidenceNote: evidenceNote,
                evidenceFiles: evidenceFiles
        });
        if (data.ok) {
            toast(`✓ Confirm แล้ว ${data.confirmed} รายการ — Invoice: ${invoiceNo}${data.recovered ? " (ตรวจยืนยันจากประวัติหลังการเชื่อมต่อสะดุด)" : ""}`);
            // The CS endpoint returns the newly approved records, but the
            // dashboard cache is also the source for the Job Opening queue.
            // Merge those records before navigating so a confirmed House is
            // immediately available to open as Cargo without a browser reload.
            if (Array.isArray(data.jobs)) {
                mergeCsConfirmedJobs(data.jobs);
                renderAdminApprovedQueue();
                renderAdminWorkQueue();
            }
            _csHistoryData = [];
            try {
                await renderCsQueue();
            } catch (error) {
                toast("ยืนยันงานสำเร็จแล้ว แต่เปิดหน้าถัดไปไม่สำเร็จ: " + (error.message || "กรุณารีเฟรช") , "error");
            }
        } else {
            toast("เกิดข้อผิดพลาด: " + (data.error || "unknown"));
        }
    } catch (e) {
        toast(e.message || "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจประวัติก่อนยืนยันซ้ำ", "error");
    } finally {
        csConfirmInFlight.delete(gkey);
        if (confirmButton) confirmButton.disabled = false;
    }
}

function defaultReservationZone(job, zones) {
    const existing = zones.find(zone => zone.id === job.warehouseReservedZoneId);
    if (existing) return existing;
    const byPrefix = prefix => zones.find(zone => zone.prefix === prefix || zone.id === prefix);
    if (job.isLithium || job.requiresLithiumDocs || /^(L|LN)$/i.test(job.dgType || "") || /lithium/i.test(job.productType || "")) return byPrefix("LITHIUM");
    if (/western digital|\bwd\b/i.test(job.customerName || "")) return byPrefix("WD");
    if (/small package|กล่องเล็ก/i.test(job.productType || "")) return byPrefix("R001");
    return byPrefix("STORAGE") || byPrefix("R003") || zones[0];
}

function reservationPalletsFromJob(job) {
    const packageType = String(job.packageType || job.packingType || "").toLowerCase();
    return /pallet|plt|พาเลท/.test(packageType) ? Math.max(0, Number(job.pieceCount) || 0) : 0;
}

// Pallet room per zone for the reservation dropdown, from the zone capacity settings.
async function reservationZoneRoom() {
    const room = new Map();
    const capacity = await api("/api/warehouse/zones/capacity", null, "GET").catch(() => null);
    (capacity?.zones || []).forEach(z => room.set(z.id, { max: Number(z.maxPallets) || 0, left: Number(z.availablePallets) || 0, fillPct: Number(z.fillPct) || 0 }));
    return room;
}

function reservationZoneLabel(zone, room) {
    const r = room.get(zone.id);
    if (!r) return zone.name;
    if (!r.max) return `${zone.name} · ยังไม่ตั้งความจุ`;
    return [zone.name, `เหลือ ${r.left}/${r.max} PLT`, `ใช้ไป ${r.fillPct}%`].concat(r.fillPct >= 90 || r.left <= 0 ? ["⚠ เกือบเต็ม"] : []).join(" · ");
}

async function openWarehouseReservationModal(jobs) {
    const list = Array.isArray(jobs) ? jobs : [];
    if (!list.length) return;
    await loadWarehouseMap();
    const zones = whMapState.zones || [];
    if (!zones.length) return toast("ยังไม่มีโซนในแผนที่คลัง", "error");
    const room = await reservationZoneRoom();
    document.getElementById("warehouseReservationModal")?.remove();
    const modal = document.createElement("div");
    modal.id = "warehouseReservationModal";
    modal.className = "modal-overlay show";
    modal.innerHTML = `<div class="modal-box" style="max-width:760px"><div class="modal-header"><span>จองพื้นที่ล่วงหน้า</span><button class="modal-close" onclick="document.getElementById('warehouseReservationModal').remove()">✕</button></div><div class="modal-body" style="padding:18px 20px"><p style="margin:0 0 14px;color:var(--muted);font-size:13px">เลือกโซนให้ House ที่ยืนยันแล้ว และกรอกพาเลทเฉพาะเมื่อทราบจริง — จำนวนกล่องจะไม่ถูกแปลงเป็นพาเลท</p><div style="display:grid;gap:9px">${list.map((job, index) => { const preferred = defaultReservationZone(job, zones); return `<div style="display:grid;grid-template-columns:1.1fr 1.2fr 130px;gap:10px;align-items:center;padding:10px;border:1px solid var(--line);border-radius:10px"><div><strong>${safeHtml(job.houseNumber)}</strong><small style="display:block;color:var(--muted)">${safeHtml(job.customerName || "-")}</small></div><select class="form-input wh-reserve-zone" data-house="${safeHtml(job.houseNumber)}">${zones.map(zone => `<option value="${safeHtml(zone.id)}" ${zone.id === preferred?.id ? "selected" : ""}>${safeHtml(reservationZoneLabel(zone, room))}</option>`).join("")}</select><input class="form-input wh-reserve-pallet" data-house="${safeHtml(job.houseNumber)}" type="number" min="0" step="1" placeholder="พาเลท (ถ้าทราบ)"><small class="wh-reserve-warn" data-house="${safeHtml(job.houseNumber)}" style="grid-column:1/-1;color:#b91c1c;font-weight:600" hidden></small></div>`; }).join("")}</div></div><div class="modal-footer"><button class="btn" onclick="saveWarehouseReservations()">บันทึกการจอง</button><button class="btn btn-outline" onclick="document.getElementById('warehouseReservationModal').remove()">ข้ามก่อน</button></div></div>`;
    document.body.appendChild(modal);
    const warnFull = select => {
        const warn = modal.querySelector(`.wh-reserve-warn[data-house="${CSS.escape(select.dataset.house)}"]`);
        const r = room.get(select.value);
        if (!warn) return;
        const pallets = Number(modal.querySelector(`.wh-reserve-pallet[data-house="${CSS.escape(select.dataset.house)}"]`)?.value) || 0;
        warn.hidden = !(r && r.max && (r.fillPct >= 90 || pallets > r.left));
        if (!warn.hidden) warn.textContent = pallets > r.left ? `โซนนี้เหลือ ${r.left} PLT ไม่พอ ${pallets} PLT — เลือกโซนอื่นหรือแจ้งหัวหน้าคลัง` : `โซนนี้ใช้ไป ${r.fillPct}% (เกือบเต็ม) — ตรวจหน้างานก่อนจอง`;
    };
    modal.querySelectorAll(".wh-reserve-zone").forEach(select => {
        select.addEventListener("change", () => warnFull(select));
        modal.querySelector(`.wh-reserve-pallet[data-house="${CSS.escape(select.dataset.house)}"]`)?.addEventListener("input", () => warnFull(select));
    });
    list.forEach(job => {
        const input = modal.querySelector(`.wh-reserve-pallet[data-house="${CSS.escape(job.houseNumber)}"]`);
        if (!input) return;
        const pallets = job.warehouseReservationStatus === "Reserved" ? Number(job.warehouseReservedPallets) || 0 : reservationPalletsFromJob(job);
        if (pallets || job.warehouseReservationStatus === "Reserved") {
            input.value = pallets;
            input.title = "เติมจากจำนวน Pallet ในคิวงาน — แก้ไขได้";
        } else {
            input.placeholder = "Carton — รอยืนยัน WH";
            input.title = "งาน Carton จองเฉพาะโซน ไม่คำนวณเป็นพาเลท";
        }
    });
    modal.querySelectorAll(".wh-reserve-zone").forEach(warnFull);
    Object.assign(modal.querySelector(".modal-box")?.style || {}, {
        background: "#ffffff",
        opacity: "1",
        width: "min(820px, calc(100vw - 32px))",
        maxWidth: "820px",
        border: "1px solid #dbe7f5",
        borderRadius: "20px",
        overflow: "hidden",
        boxShadow: "0 24px 70px rgba(15, 23, 42, .28)"
    });
    Object.assign(modal.style, { background: "rgba(15, 35, 63, .58)", backdropFilter: "blur(4px)", padding: "16px" });
    const header = modal.querySelector(".modal-header");
    const body = modal.querySelector(".modal-body");
    const footer = modal.querySelector(".modal-footer");
    Object.assign(header?.style || {}, { padding: "18px 22px", color: "#10233f", borderBottom: "1px solid #e8eef6", background: "linear-gradient(135deg,#f8fbff,#eef5ff)", fontSize: "17px", fontWeight: "700" });
    Object.assign(body?.style || {}, { padding: "18px 22px", background: "#ffffff" });
    Object.assign(footer?.style || {}, { padding: "14px 22px 20px", margin: "0", borderTop: "1px solid #e8eef6", background: "#fbfdff" });
    modal.querySelectorAll(".wh-reserve-zone").forEach(select => Object.assign(select.parentElement.style, { gridTemplateColumns: "minmax(180px,1fr) minmax(230px,1.2fr) minmax(150px,.55fr)", padding: "13px 14px", borderColor: "#dbe7f5", background: "#f9fbfe", boxShadow: "0 1px 2px rgba(15,35,63,.04)" }));
    modal.querySelectorAll(".form-input").forEach(input => Object.assign(input.style, { minHeight: "44px", borderColor: "#cbd8e8", borderRadius: "10px", background: "#ffffff" }));
    modal.querySelector(".modal-footer .btn")?.style.setProperty("background", "#0b4ea2");
}

async function saveWarehouseReservations() {
    const zones = Array.from(document.querySelectorAll(".wh-reserve-zone"));
    const reservations = zones.map(select => ({
        houseNumber: select.dataset.house,
        zoneId: select.value,
        reservedPallets: Number(document.querySelector(`.wh-reserve-pallet[data-house="${CSS.escape(select.dataset.house)}"]`)?.value) || 0
    }));
    try {
        const data = await api("/api/warehouse/reservations", { reservations, userId: state.currentUserId || currentWebUser()?.name || "Transport" });
        document.getElementById("warehouseReservationModal")?.remove();
        toast(`จองโซนแล้ว ${data.saved} House`);
        if (document.querySelector("#view-wh-status")?.classList.contains("active")) renderWarehouseStatus();
        if (state.currentView === "wh-reservations") await WarehouseReservationsPage.render();
    } catch (error) {
        toast(error.message || "บันทึกการจองไม่สำเร็จ", "error");
    }
}


/* ══════════ บอร์ดแจ้งเตือนไฟลท์ด่วน (จอในคลัง) ══════════ */
var _fbTimer = null;
var _fbRefreshPending = false;
var _fbLastSync = "";
var _fbSyncError = "";

function fbTier(minutes, job = {}) {
    return FlightRiskCore.tier(minutes, FlightRiskCore.noMiss(job));
}

function fbLeftLabel(minutes) {
    if (minutes === null || isNaN(minutes)) return "\u2014";
    var abs = Math.abs(minutes);
    var text;
    if (abs >= 1440) {
        var d = Math.floor(abs / 1440), hh = Math.round(abs % 1440 / 60);
        text = d + " วัน" + (hh ? " " + hh + " ชม." : "");
    } else if (abs >= 60) {
        text = Math.floor(abs / 60) + " ชม. " + String(Math.round(abs % 60)).padStart(2, "0") + " น.";
    } else {
        text = Math.round(abs) + " นาที";
    }
    return minutes < 0 ? "เลย " + text : text;
}

function fbDueAt(job) {
    var list = [ job.effectiveAirportDueAt, job.airportDueAt, job.flightTime, job.closeTime ];
    for (var i = 0; i < list.length; i++) {
        var v = list[i];
        if (!v) continue;
        var t = new Date(v).getTime();
        // กันค่าที่อ่านจาก Excel เพี้ยน (เช่น เลขทศนิยมกลายเป็นปี 1970)
        if (!isNaN(t) && new Date(t).getFullYear() >= 2020) return v;
    }
    return "";
}

// A next trip that has not moved yet says which truck it waits for, instead of a bare "pending".
function fbStatusText(job) {
    var w = job.nextTripWait;
    if (!w) return statusLabelTh(job.status);
    var plate = w.vehiclePlate ? " " + w.vehiclePlate : "";
    return "รอรถเที่ยวแรก ·" + plate + (w.bay ? " อยู่" + w.bay + " ยังขนลงไม่เสร็จ" : w.atWh3 ? " ถึง WH3 แล้ว ยังขนลงไม่เสร็จ" : " ยังไม่ถึง WH3");
}

function flightBoardRows() {
    var jobs = (state.dashboard?.jobs || []).filter(function (job) {
        return !isDemoJob(job) && !["Billed", "InvoiceSent", "Completed", "ReadyForBilling"].includes(job.status);
    });
    var now = Date.now();
    return jobs.map(function (job) {
        var due = fbDueAt(job);
        var ms = due ? new Date(due).getTime() : NaN;
        var minutes = isNaN(ms) ? null : (ms - now) / 6e4;
        return { job: job, minutes: minutes, tier: fbTier(minutes, job) };
    }).filter(function (row) {
        return row.minutes !== null && row.minutes >= 0 && row.minutes < 24 * 60;
    }).sort(function (a, b) { return a.minutes - b.minutes; }).slice(0, 60);
}

function renderFlightBoard() {
    var box = $("#view-flight-board");
    if (!box) return;
    var rows = flightBoardRows();
    var counts = { critical: 0, warning: 0, normal: 0, over: 0 };
    rows.forEach(function (r) { counts[r.tier.key] = (counts[r.tier.key] || 0) + 1; });
    var now = new Date();
    var clock = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
    var dateTxt = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
    var urgent = rows.filter(function (r) { return r.tier.key === "critical"; })[0];

    var rowHtml = function (r) {
        var j = r.job;
        var due = fbDueAt(j);
        var dueTxt = due ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(due)) : "—";
        var mawb = j.mawbNumber || j.masterAwb || j.scannedMasterAwb || "";
        return '<div class="fb-row fb-' + r.tier.key + '" onclick="openJobQuickView(\'' + safeHtml(j.houseNumber) + '\')">'
            + '<span class="fb-c fb-key"><b>' + safeHtml(mawb || "\u2014") + '</b><em>MASTER</em></span>'
            + '<span class="fb-c fb-key"><b>' + safeHtml(j.houseNumber) + '</b><em>' + safeHtml(j.customerName || "") + '</em></span>'
            + '<span class="fb-c fb-sm">' + safeHtml(j.destAirport || j.destination || "\u2014") + '</span>'
            + '<span class="fb-c fb-sm">' + safeHtml(j.flightNo || "\u2014") + '</span>'
            + '<span class="fb-c fb-sm">' + dueTxt + '</span>'
            + '<span class="fb-c fb-sm">' + safeHtml(j.pieceCount || "\u2014") + '</span>'
            + '<span class="fb-c fb-st' + (j.nextTripWait ? ' fb-st-wait' : '') + '"><i class="fb-dot" style="background:' + r.tier.color + '"></i>' + safeHtml(fbStatusText(j)) + '</span>'
            + '<span class="fb-c fb-left">' + fbLeftLabel(r.minutes) + '</span>'
            + '<span class="fb-c fb-sm">' + safeHtml(j.dockBayName || "\u2014") + '</span></div>';
    };

    var body = rows.map(rowHtml).join("");
    var scrolling = rows.length > 8;
    var dur = Math.max(24, rows.length * 3.4);

    box.innerHTML = '<div class="fb-wrap" id="fbWrap">'
        + '<div class="fb-head"><div class="fb-mark">SCD</div><div class="fb-title"><b>สถานะงานส่งออก · WH3</b>'
        + '<span>แสดงเฉพาะงานปัจจุบันที่ยังไม่เลยเวลาปิดรับ · อัปเดตอัตโนมัติทุก 30 วินาที</span></div>'
        + '<div class="fb-clock"><b>' + clock + '</b><span>' + dateTxt + '</span></div>'
        + '<button type="button" class="fb-full" onclick="fbToggleFull()">เต็มจอ</button></div>'
        + '<p class="fb-sync" role="status">' + safeHtml(_fbSyncError || (_fbLastSync ? 'ดึงข้อมูลล่าสุดจากเซิร์ฟเวอร์ ' + formatBangkok(_fbLastSync) : 'ข้อมูลจากการเปิดหน้า รอตรวจรอบใหม่')) + ' <button type="button" onclick="refreshFlightBoard()">รีเฟรชข้อมูล</button></p>'
        + '<div class="fb-legend"><span><i style="background:#FF6B6B"></i>ด่วนมาก · ไม่เกิน 2 ชม. หรือ C/K ไม่เกิน 4 ชม.</span>'
        + '<span><i style="background:#FFB44D"></i>เฝ้าระวัง · มากกว่า 2 ถึง 4 ชม.</span>'
        + '<span><i style="background:#5BD98A"></i>ปกติ · มากกว่า 4 ชม.</span>'
        + '<span class="fb-count">' + rows.length + ' รายการ</span></div>'
        + '<div class="fb-th"><span>MASTER AWB</span><span>HOUSE</span><span>ปลายทาง</span><span>ไฟลท์</span>'
        + '<span>ปิดรับ</span><span>ชิ้น</span><span>สถานะงาน</span><span>เหลือเวลา</span><span>ท่าเทียบ</span></div>'
        + '<div class="fb-body' + (scrolling ? " scrolling" : "") + '">'
        + (rows.length
            ? '<div class="fb-track" style="animation-duration:' + dur + 's">' + body + (scrolling ? body : "") + '</div>'
            : '<div class="fb-empty">ไม่มีงานส่งออกปัจจุบันที่ต้องเฝ้าระวังใน 24 ชั่วโมงข้างหน้า</div>')
        + '</div>'
        + '<div class="fb-foot"><div><b>' + rows.length + '</b><span>งานเฝ้าระวัง</span></div>'
        + '<div><b style="color:#FF6B6B">' + counts.critical + '</b><span>ด่วนมาก</span></div>'
        + '<div><b style="color:#FFB44D">' + counts.warning + '</b><span>เฝ้าระวัง</span></div>'
        + '<div><b>' + (state.dockSummary ? state.dockSummary.available : "—") + '</b><span>ท่าเทียบว่าง</span></div>'
        + '<div class="fb-ticker">' + (urgent ? "ด่วน: " + safeHtml(urgent.job.houseNumber) + " · ไฟลท์ " + safeHtml(urgent.job.flightNo || "-") + " เหลือ " + fbLeftLabel(urgent.minutes) + " — เร่งดำเนินการทันที" : "ไม่มีประกาศด่วนในขณะนี้") + '</div></div></div>';

    var wrap = document.getElementById("fbWrap");
    if (wrap) { wrap.classList.add("fb-flip"); setTimeout(function () { wrap.classList.remove("fb-flip"); }, 420); }

    if (_fbTimer) clearInterval(_fbTimer);
    _fbTimer = setInterval(function () {
        if (state.currentView !== "flight-board") { clearInterval(_fbTimer); _fbTimer = null; return; }
        refreshFlightBoard();
    }, 30000);
}

async function refreshFlightBoard() {
    if (_fbRefreshPending) return;
    _fbRefreshPending = true;
    try {
        const data = await api('/api/bootstrap', null, 'GET');
        if (!Array.isArray(data?.dashboard?.jobs)) throw new Error('ข้อมูลไม่ครบ');
        if (state.currentView !== 'flight-board') return;
        state.dashboard = data.dashboard;
        _fbLastSync = new Date().toISOString();
        _fbSyncError = '';
    } catch (_error) {
        _fbSyncError = 'ดึงข้อมูลใหม่ไม่สำเร็จ กำลังแสดงข้อมูลเดิม กรุณารีเฟรช';
    } finally {
        _fbRefreshPending = false;
        if (state.currentView === 'flight-board') renderFlightBoard();
    }
}

function fbToggleFull() {
    var el = document.getElementById("fbWrap");
    if (!el) return;
    // Some browsers (in-app, iPhone) refuse full screen: tell the user instead of failing silently.
    var refused = function () { toast("เบราว์เซอร์นี้เปิดเต็มจอไม่ได้ ลองกด F11 หรือเปิดใน Chrome"); };
    if (document.fullscreenElement) Promise.resolve(document.exitFullscreen()).catch(function () {});
    else if (el.requestFullscreen) Promise.resolve(el.requestFullscreen()).catch(refused);
    else refused();
}

/* ══════════ ช่องเทียบท่า (Dock Booking) ══════════ */
var _dockData = null;
var _dockRefreshTimer = null;

async function renderDockBoard() {
    var box = $("#view-dock");
    if (!box) return;
    if (!_dockData) box.innerHTML = '<div class="empty-state" style="margin-top:40px"><p>กำลังโหลดข้อมูลช่องเทียบท่า...</p></div>';
    try {
        _dockData = await api("/api/dock/board", null, "GET");
        state.dockSummary = _dockData.summary;
    } catch (e) {
        box.innerHTML = '<div class="empty-state" style="margin-top:40px"><p>โหลดข้อมูลไม่สำเร็จ</p></div>';
        return;
    }
    _renderDockHtml();
    if(!_dockRefreshTimer)_dockRefreshTimer=setInterval(function(){if(!document.hidden&&new URLSearchParams(location.search).get('view')==='dock')renderDockBoard();},15000);
}

function dockBayClass(bay) {
    if (bay.status === "Closed") return "closed";
    if (bay.houseNumber) return "busy";
    if (bay.status === "Reserved") return "soon";
    return "free";
}

function _renderDockHtml() {
    var box = $("#view-dock");
    var d = _dockData || { bays: [], queue: [], summary: {} };
    var s = d.summary || {};
    box.innerHTML = '<div class="att-dash-wrap">' +
      '<div class="dock-kpis">' +
        '<div class="dock-kpi grn"><span>ท่าว่างตอนนี้</span><b>' + (s.available || 0) + '</b><em>จากทั้งหมด ' + (s.total || 0) + ' ท่า</em></div>' +
        '<div class="dock-kpi pri"><span>รถกำลังเทียบ</span><b>' + (s.busy || 0) + '</b><em>กำลังขน/ลงสินค้า</em></div>' +
        '<div class="dock-kpi amb"><span>รถรอคิว</span><b>' + (s.waiting || 0) + '</b><em>รอจัดช่อง</em></div>' +
        '<div class="dock-kpi pur"><span>เวลารอเฉลี่ย</span><b>' + (s.avgWaitMinutes || 0) + ' น.</b><em>เป้าหมาย 20 นาที</em></div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:14px"><div class="card-head"><h3>เรียกรถเข้าท่าอัตโนมัติ: ' + (d.autoDispatch?.enabled===false?'หยุดอยู่':'เปิดอยู่') + '</h3>' +
      (['Admin','WH3_TeamLeader'].includes(currentWebUser()?.role)?'<button type="button" class="dock-btn" onclick="dockToggleAuto()">'+(d.autoDispatch?.enabled===false?'เปิดเรียกอัตโนมัติ':'หยุดเรียกอัตโนมัติ')+'</button>':'') +
      '</div><p>เรียกรถที่ถึง WH3 และมีใบตรวจปล่อยครบ เข้าท่าว่าง D6–D8 ตามคิวเร่งด่วน คนขับยังต้องยืนยันเข้าท่าจริง และเจ้าหน้าที่คืนท่าหลังรถออกแล้ว</p></div>' +
      '<div class="card" style="margin-bottom:14px"><div class="card-head"><h3>สถานะช่องเทียบท่า</h3>' +
        '<a class="dock-btn ghost" href="/dock-display" target="_blank" rel="noopener">จอประกาศคิวหน้าคลัง</a>' +
        '<a class="dock-btn ghost" href="/dock-display?scope=sit" target="_blank" rel="noopener">จอคิว SIT</a>' +
        '<button type="button" class="dock-btn ghost" onclick="dockConfigOpen()">ตั้งค่าช่องเทียบท่า</button>' + '<button type="button" class="dock-btn ghost" onclick="_dockData=null;renderDockBoard()">รีเฟรช</button></div>' +
        '<div class="dock-grid">' + d.bays.map(function (bay) {
            var cls = dockBayClass(bay);
            var label = cls === "busy" ? "กำลังใช้งาน" : cls === "closed" ? "ปิดใช้งาน" : cls === "soon" ? "จองแล้ว" : "ว่าง";
            return '<div class="dock-bay ' + cls + '"><div class="dock-bay-h"><b>' + safeHtml(bay.name) + '</b><span>' + label + '</span></div>' +
              (bay.houseNumber
                ? '<div class="dock-bay-b"><b>' + safeHtml(bay.houseNumber) + '</b><span>' + safeHtml(bay.customerName || "-") + ' · ' + safeHtml(jobPackingLabel(bay)) + ' · ' + safeHtml(bay.houseCount || 1) + ' House</span>' +
                  '<em>' + safeHtml(bay.vehiclePlate || "-") + (bay.driverName ? " · " + safeHtml(bay.driverName) : "") + '</em>' +
                  (bay.locationId ? '<em>ช่องเก็บปลายทาง ' + safeHtml(bay.locationId) + '</em>' : "") + '</div>' +
                  '<button type="button" class="dock-btn" onclick="dockRelease(\'' + bay.id + '\')">ปล่อยท่า</button>'
                : '<div class="dock-bay-b empty"><b>' + (cls === "closed" ? "ปิดซ่อมบำรุง" : "ว่าง พร้อมรับรถ") + '</b><span>โซน ' + safeHtml(bay.zone || "-") + '</span></div>') +
              '</div>';
        }).join("") + '</div></div>' +
      '<div class="dock-cols">' +
        '<div class="card"><div class="card-head"><h3>คิวรถรอจัดช่อง</h3>' +
          '<button type="button" class="dock-btn" onclick="dockAddQueue()">+ เพิ่มรถเข้าคิว</button></div>' +
          (d.queue.length ? d.queue.map(function (q) {
            return '<div class="dock-q"><div class="dock-q-n">' + (q.queueNumber || q.position) + '</div>' +
              '<div class="dock-q-t"><b>' + safeHtml(q.houseNumber) + ' · ' + safeHtml(q.customerName || "-") + '</b>' +
              '<span>' + safeHtml(q.vehiclePlate || "ไม่ระบุทะเบียน") + (q.driverName ? " · " + safeHtml(q.driverName) : "") +
              (q.suggestedBayId ? " · แนะนำ " + safeHtml(q.suggestedBayId) : "") + '</span>' +
              dockNextTripHtml(q.nextTrip) +
              ((q.notReadyReasons || []).length ? '<small class="dock-q-why">เรียกเข้าท่าไม่ได้: ' + q.notReadyReasons.map(safeHtml).join(" · ") + '</small>' : "") + '</div>' +
              ((q.notReadyReasons || []).includes("ยังไม่มีทะเบียนรถ") && ['Admin','WH3_TeamLeader','Team_Transport'].includes(currentWebUser()?.role) ? '<button type="button" class="dock-btn ghost" data-house="' + safeHtml(q.houseNumber) + '" onclick="dockSetPlate(this.dataset.house)">ใส่ทะเบียน</button>' : "") +
              '<button type="button" class="dock-btn" onclick="dockAssign(\'' + safeHtml(q.houseNumber) + '\')">จัดช่อง</button>' +
              (['Admin','WH3_TeamLeader'].includes(currentWebUser()?.role)?'<button type="button" class="dock-btn ghost" data-house="'+safeHtml(q.houseNumber)+'" onclick="dockPauseAuto(this.dataset.house,'+!q.autoDispatchPaused+')">'+(q.autoDispatchPaused?'คืนเข้าคิวอัตโนมัติ':'พักคิว')+'</button>':'') +
              (q.emergency ? '<span class="dock-emergency-tag" title="' + safeHtml(q.emergencyReason || "") + '">ฉุกเฉิน</span>' : (['Admin','Team_Transport','WH3_TeamLeader'].includes(currentWebUser()?.role) ? '<button type="button" class="dock-btn danger" data-house="' + safeHtml(q.houseNumber) + '" onclick="dockEmergency(this.dataset.house)">แทรกคิวฉุกเฉิน</button>' : '')) +
              '<button type="button" class="dock-btn ghost" onclick="dockRemoveQueue(\'' + safeHtml(q.houseNumber) + '\')">ลบ</button></div>';
          }).join("") : '<div class="empty-state compact"><p>ไม่มีรถรอคิว</p></div>') +
          '<div class="dock-note">คิวพร้อมและมีท่าว่างจะเรียกอัตโนมัติ ท่าที่ยังไม่คืนจะไม่เรียกซ้อน พักคิวรถได้พร้อมระบุเหตุผล</div></div>' +
        '<div class="card"><div class="card-head"><h3>บันทึกล่าสุด</h3></div>' +
          ((_dockData.log || []).length ? "" : '<div class="empty-state compact"><p>ดูประวัติทั้งหมดได้ที่หน้า Timeline ของแต่ละงาน</p></div>') +
          '<div class="dock-note">ทุกการจัดช่อง/ปล่อยท่า ถูกบันทึกใน Timeline ของ House นั้นอัตโนมัติ</div></div>' +
      '</div></div>';
}


/* ══════════ ตั้งค่าช่องเทียบท่า ══════════ */
function dockCanConfig() {
    var role = currentWebUser()?.role;
    return [ "Admin", "Executive", "WH3_TeamLeader" ].includes(role);
}

function dockConfigOpen() {
    if (!dockCanConfig()) return toast("เฉพาะ Admin / ผู้บริหาร / หัวหน้าคลัง เท่านั้นที่แก้ไขได้");
    var wrap = document.getElementById("dockConfigModal");
    if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "dockConfigModal";
        wrap.className = "dock-modal";
        document.body.appendChild(wrap);
    }
    _renderDockConfig();
    wrap.classList.add("show");
}

function dockConfigClose() {
    document.getElementById("dockConfigModal")?.classList.remove("show");
}

function _renderDockConfig() {
    var wrap = document.getElementById("dockConfigModal");
    if (!wrap) return;
    var bays = (_dockData && _dockData.bays) || [];
    wrap.innerHTML = '<div class="dock-modal-box"><div class="dock-modal-h"><div><b>ตั้งค่าช่องเทียบท่า</b>' +
      '<span>เพิ่ม ลบ เปลี่ยนชื่อ หรือปิดใช้ชั่วคราวได้ · ช่องที่มีรถเทียบอยู่จะแก้ไม่ได้</span></div>' +
      '<button type="button" class="dock-x" onclick="dockConfigClose()">✕</button></div>' +
      '<div class="dock-cfg-add"><button type="button" class="dock-btn" onclick="dockReconcileVehicleRounds()">รวมรถที่ถูกจัดซ้ำหลายท่า</button><span>รวมเฉพาะรอบรถเดียวกันที่ยังไม่เริ่มลงสินค้า · รายการที่เริ่มงานแล้วจะไม่ถูกย้าย</span></div>' +
      '<div class="dock-cfg-add"><button type="button" class="dock-btn" onclick="dockSendConfig({action:\'ensure-inbound\'},\'เพิ่มท่าขาเข้า 6–8 แล้ว โดยคงท่าเดิม\')">เพิ่มท่ารับเข้า 6–8</button><span>เพิ่มเฉพาะท่าที่ยังไม่มี ไม่ล้างค่าท่าเดิม</span></div>' +
      '<div class="dock-cfg-add"><input id="dockNewName" placeholder="ชื่อช่อง เช่น ท่า 9 / Dock A1">' +
      '<input id="dockNewZone" placeholder="โซน (A/B/C)" maxlength="4">' +
      '<button type="button" class="dock-btn" onclick="dockBayAdd()">+ เพิ่มช่อง</button></div>' +
      '<div class="dock-cfg-list">' + (bays.length ? bays.map(function (bay) {
        var busy = !!bay.houseNumber;
        return '<div class="dock-cfg-row' + (busy ? " busy" : "") + '">' +
          '<input value="' + safeHtml(bay.name) + '" ' + (busy ? "disabled" : "") + ' onchange="dockBayUpdate(\'' + bay.id + '\',{name:this.value})">' +
          '<input value="' + safeHtml(bay.zone || "") + '" maxlength="4" ' + (busy ? "disabled" : "") + ' onchange="dockBayUpdate(\'' + bay.id + '\',{zone:this.value})">' +
          '<select ' + (busy ? "disabled" : "") + ' onchange="dockBayUpdate(\'' + bay.id + '\',{status:this.value})">' +
            '<option value="Available"' + (bay.status === "Available" ? " selected" : "") + '>เปิดใช้งาน</option>' +
            '<option value="Reserved"' + (bay.status === "Reserved" ? " selected" : "") + '>กันไว้</option>' +
            '<option value="Closed"' + (bay.status === "Closed" ? " selected" : "") + '>ปิดใช้งาน</option></select>' +
          (busy ? '<span class="dock-cfg-busy">มีรถเทียบอยู่ (' + safeHtml(bay.houseNumber) + ')</span>'
                : '<button type="button" class="dock-btn ghost" onclick="dockBayDelete(\'' + bay.id + '\')">ลบ</button>') +
          '</div>';
      }).join("") : '<div class="empty-state compact"><p>ยังไม่มีช่องเทียบท่า</p></div>') + '</div>' +
      '<div class="dock-cfg-foot"><div><b>สร้างชุดใหม่ทั้งหมด</b><span>ลบของเดิมแล้วสร้างเรียงใหม่ (ต้องไม่มีรถเทียบอยู่)</span></div>' +
      '<input id="dockResetCount" type="number" min="1" max="40" value="' + (bays.length || 8) + '">' +
      '<input id="dockResetZones" value="A,B,C" placeholder="โซน คั่นด้วย ,">' +
      '<button type="button" class="dock-btn ghost" onclick="dockBaysReset()">สร้างใหม่</button></div></div>';
}

// Emergency bypass (SRS 4.2.3): jump the dock queue with a recorded reason.
const DOCK_EMERGENCY_REASONS = [ "ไฟล์ทด่วน ใกล้ Cut-off", "สินค้าอันตราย ต้องลงก่อน", "ลูกค้าเร่งด่วนพิเศษ", "รถต้องออกไปงานถัดไป" ];
async function dockEmergency(houseNumber) {
    const reason = await scdPrompt({ required: true,
        title: "แทรกคิวฉุกเฉิน " + houseNumber,
        note: "ตัวอย่างเหตุผล: " + DOCK_EMERGENCY_REASONS.join(" · ") + " — ทุกครั้งถูกบันทึกเพื่อวิเคราะห์",
        label: "เหตุผลฉุกเฉิน",
        value: DOCK_EMERGENCY_REASONS[0],
        okText: "แทรกคิว"
    });
    if (!reason) return;
    try {
        await api("/api/meeting/readiness", { action: "emergency-slot", houseNumber: houseNumber, reason: reason.trim() });
        toast("แทรกคิวฉุกเฉินแล้ว · " + houseNumber);
        await renderDockBoard();
    } catch (error) {
        toast(error.message || "แทรกคิวไม่สำเร็จ");
    }
}

async function dockSendConfig(payload, okMsg) {
    try {
        _dockData = await api("/api/dock/bays", payload);
        state.dockSummary = _dockData.summary;
        _renderDockHtml();
        _renderDockConfig();
        if (okMsg) toast(okMsg);
    } catch (e) { toast(e.message || "บันทึกไม่สำเร็จ"); }
}

async function dockReconcileVehicleRounds() {
    if (!window.confirm("ยืนยันรวมรถรอบเดียวกันที่ถูกจัดซ้ำหลายท่า? ระบบจะไม่ย้ายรายการที่เริ่มลงสินค้าแล้ว")) return;
    try {
        var result = await api("/api/dock/bays", { action: "reconcile-vehicle-rounds", confirm: true });
        _dockData = result;
        state.dockSummary = result.summary;
        _renderDockHtml();
        _renderDockConfig();
        toast("รวมรถซ้ำสำเร็จ " + (result.merged || 0) + " รอบ" + (result.blocked ? " · ข้าม " + result.blocked + " รอบที่เริ่มลงสินค้าแล้ว" : ""));
    } catch (e) { toast(e.message || "รวมรถซ้ำไม่สำเร็จ"); }
}

function dockBayAdd() {
    var name = (document.getElementById("dockNewName")?.value || "").trim();
    var zone = (document.getElementById("dockNewZone")?.value || "A").trim();
    dockSendConfig({ action: "add", name: name, zone: zone }, "เพิ่มช่องเทียบท่าแล้ว");
}

function dockBayUpdate(bayId, patch) {
    dockSendConfig(Object.assign({ action: "update", bayId: bayId }, patch), "บันทึกแล้ว");
}

function dockBayDelete(bayId) {
    if (!window.confirm("ลบช่องเทียบท่านี้?")) return;
    dockSendConfig({ action: "delete", bayId: bayId }, "ลบช่องแล้ว");
}

function dockBaysReset() {
    var count = Number(document.getElementById("dockResetCount")?.value || 8);
    var zones = (document.getElementById("dockResetZones")?.value || "A,B,C").trim();
    if (!window.confirm("สร้างช่องเทียบท่าใหม่ " + count + " ช่อง แทนของเดิมทั้งหมด?")) return;
    dockSendConfig({ action: "reset", count: count, zones: zones }, "สร้างช่องใหม่แล้ว");
}

// A truck that must go on to a next trip: shown so the WH3 lead knows why it is moved up.
function dockNextTripHtml(trip) {
    if (!trip || !Array.isArray(trip.houses) || !trip.houses.length) return "";
    const clock = value => { const at = value ? new Date(value) : null; return at && !isNaN(at) ? at.toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }) : ""; };
    const houses = trip.houses.slice(0, 3).join(", ") + (trip.houses.length > 3 ? " …" : "");
    const by = clock(trip.unloadByAt);
    return '<small class="dock-q-next"><span class="dock-next-tag">มีเที่ยวต่อ</span> ' + safeHtml(houses) +
        (trip.flightNo ? ' · ' + safeHtml(trip.flightNo) : '') + (by ? ' · ควรขนลงเสร็จก่อน ' + safeHtml(by) : '') + '</small>';
}

async function dockAddQueue() {
    var house = await scdPrompt({ required: true, title: "เพิ่มรถเข้าคิว", label: "เลข House ที่รถบรรทุกมา", placeholder: "เช่น 4840795308" });
    if (!house) return;
    var plate = (await scdPrompt({ title: "เพิ่มรถเข้าคิว", label: "ทะเบียนรถ (ไม่บังคับ)", placeholder: "เช่น 70-3472" })) || "";
    try {
        _dockData = await api("/api/dock/queue", { houseNumber: house.trim(), vehiclePlate: plate.trim(), arrived: true });
        state.dockSummary = _dockData.summary;
        _renderDockHtml();
        toast("เพิ่มรถเข้าคิวแล้ว");
    } catch (e) { toast(e.message || "เพิ่มคิวไม่สำเร็จ"); }
}

// A queued round without a plate cannot be called to a bay: type the plate here.
async function dockSetPlate(house) {
    var plate = await scdPrompt({ required: true, title: "ใส่ทะเบียนรถ · " + house, note: "ระบบต้องมีทะเบียนรถจึงเรียกเข้าท่าได้ ใส่แล้วถ้าเงื่อนไขอื่นครบ ระบบจะเรียกเข้าท่าว่างทันที", label: "ทะเบียนรถ", placeholder: "เช่น 70-3472" });
    if (plate === null) return;
    try {
        _dockData = await api("/api/dock/set-plate", { houseNumber: house, vehiclePlate: String(plate).trim() });
        state.dockSummary = _dockData.summary;
        _renderDockHtml();
        toast("ใส่ทะเบียน " + _dockData.vehiclePlate + " แล้ว");
    } catch (e) { toast(e.message || "ใส่ทะเบียนไม่สำเร็จ"); }
}

async function dockAssign(house) {
    var bay = await scdPrompt({ title: "จัดช่องเทียบท่า", note: "เว้นว่างไว้ให้ระบบเลือกช่องที่เหมาะสมให้", label: "ช่องเทียบท่า", placeholder: "เช่น D3" });
    try {
        _dockData = await api("/api/dock/assign", { houseNumber: house, bayId: (bay || "").trim() });
        state.dockSummary = _dockData.summary;
        _renderDockHtml();
        toast("จัดช่อง " + (_dockData.bay ? _dockData.bay.name : "") + " ให้ " + house + " แล้ว");
    } catch (e) { toast(e.message || "จัดช่องไม่สำเร็จ"); }
}

async function dockAutoControl(payload){
    const reason=await scdPrompt({ required: true,title:'ควบคุมการเรียกรถอัตโนมัติ',label:'เหตุผล',placeholder:'ระบุเหตุผลการปรับคิว'});
    if(!reason?.trim())return;
    try{_dockData=await api('/api/dock/bays',{...payload,reason:reason.trim()});state.dockSummary=_dockData.summary;_renderDockHtml();toast('บันทึกการเรียกคิวแล้ว');}catch(e){toast(e.message||'บันทึกไม่สำเร็จ');}
}
async function dockToggleAuto(){return dockAutoControl({action:'auto-dispatch',enabled:_dockData?.autoDispatch?.enabled===false});}
async function dockPauseAuto(houseNumber,paused){return dockAutoControl({action:'pause-auto-queue',houseNumber,paused});}

async function dockRelease(bayId) {
    if (!await showWhConfirm("ยืนยันว่าลงสินค้าเสร็จและรถออกจากช่องจริงแล้ว จึงคืน Dock นี้?")) return;
    try {
        _dockData = await api("/api/dock/release", { bayId: bayId, confirmVehicleDeparted: true });
        state.dockSummary = _dockData.summary;
        _renderDockHtml();
        toast("ปล่อยท่าเรียบร้อย");
    } catch (e) { toast(e.message || "ปล่อยท่าไม่สำเร็จ"); }
}

async function dockRemoveQueue(house) {
    try {
        _dockData = await api("/api/dock/release", { houseNumber: house });
        state.dockSummary = _dockData.summary;
    } catch (e) { /* ไม่มีท่าให้ปล่อย */ }
    _dockData = await api("/api/dock/board", null, "GET");
    _renderDockHtml();
}


/* ══════════ ประวัติอุปกรณ์ลงเวลา: เปลี่ยนเครื่องได้เองไม่ต้องอนุมัติ ระบบเก็บ log
   และแสดงเครื่องที่ใช้ร่วมกันหลายคน (แจ้งเตือนหัวหน้าและ Admin ด้วย) ══════════ */
// Same roles the server accepts in attendance-device-auth.cjs (DEVICE_LOG_ROLES).
const DEVICE_LOG_ROLES = new Set(["Admin", "Executive", "HR_Manager", "WH3_TeamLeader", "Team_Transport"]);
const DEVICE_EVENT_LABEL = { AttendanceDeviceRegistered: "ผูกเครื่องครั้งแรก", AttendanceDeviceChanged: "เปลี่ยนเครื่อง", AttendanceSharedDeviceUsed: "เข้าซ้ำเครื่อง", AttendanceDeviceBindingReset: "Admin ปลดเครื่อง" };

// Forgot-PIN requests from the attendance sign-in page (Admin only).
async function loadPinResetRequests() {
    state.pinResetLoaded = true;
    state.pinResetFetchedAt = Date.now();
    const summary = $("#pinResetSummary");
    if (!summary) return;
    try {
        state.pinResetRequests = (await api("/api/admin/pin-reset-requests", null, "GET")).items || [];
        renderPinResetRequests();
    } catch (error) {
        state.pinResetLoaded = false;
        summary.textContent = error.message || "โหลดคำขอไม่สำเร็จ";
        $("#pinResetList").innerHTML = "";
    }
}

function renderPinResetRequests() {
    const summary = $("#pinResetSummary"), list = $("#pinResetList");
    if (!summary || !list) return;
    const items = state.pinResetRequests || [];
    const badge = $("#staffPinBadge");
    if (badge) { badge.textContent = items.length; badge.hidden = items.length === 0; }
    setStaffTabCount("#staffTabCountAccess", items.length);
    summary.textContent = items.length ? `รอรีเซ็ต ${items.length} คน — กดรีเซ็ต PIN แล้วแจ้งรหัสชั่วคราวให้เจ้าตัว` : "ไม่มีคำขอค้าง";
    list.innerHTML = items.length ? `<table><thead><tr><th>พนักงาน</th><th>แผนก</th><th>ขอเมื่อ</th><th></th></tr></thead><tbody>${items.map(item => `<tr>
      <td><strong>${safeHtml(item.code)}</strong> ${safeHtml(item.name)}</td>
      <td>${safeHtml(item.department || "-")}</td>
      <td>${safeHtml(formatBangkok(item.requestedAt))}${item.repeatCount ? `<small> · กดซ้ำ ${item.repeatCount} ครั้ง</small>` : ""}</td>
      <td>${item.inactive ? "<small>บัญชีปิดใช้งาน</small>" : `<button type="button" class="ghost-button" data-pin-reset-user="${safeHtml(item.userId)}">รีเซ็ต PIN</button>`}</td>
    </tr>`).join("")}</tbody></table>` : "";
}

// Check-ins whose position looks like a fake-location app. Flags never block;
// the reviewer looks at the selfie background and marks normal or fake.
async function loadSpoofList() {
    state.spoofLoaded = true;
    const summary = $("#spoofSummary"), list = $("#spoofList");
    if (!summary || !list) return;
    try {
        state.spoofItems = (await api("/api/attendance/suspicious?days=60", null, "GET")).items || [];
        renderSpoofList();
    } catch (error) {
        state.spoofLoaded = false;
        summary.textContent = error.message || "โหลดไม่สำเร็จ";
        list.innerHTML = "";
    }
}

function renderSpoofList() {
    const summary = $("#spoofSummary"), list = $("#spoofList");
    if (!summary || !list) return;
    const items = state.spoofItems || [];
    const open = items.filter(item => !item.review);
    setStaffTabCount("#staffTabCountSpoof", open.length);
    summary.textContent = items.length ? `60 วันล่าสุด: รอตรวจ ${open.length} รายการ · ตรวจแล้ว ${items.length - open.length} — ดูพื้นหลังเซลฟี่ว่าใช่ที่ทำงานหรือไม่` : "60 วันล่าสุดไม่พบการลงเวลาที่น่าสงสัย";
    const reviewText = item => item.review ? `<b class="spoof-${item.review.result}">${item.review.result === "fake" ? "ปลอมตำแหน่ง" : "ปกติ"}</b>${item.review.note ? `<small> · ${safeHtml(item.review.note)}</small>` : ""}` : `<div class="spoof-actions"><button type="button" class="ghost-button" data-spoof-result="normal" data-spoof-id="${safeHtml(item.id)}">ปกติ</button><button type="button" class="ghost-button spoof-fake-btn" data-spoof-result="fake" data-spoof-id="${safeHtml(item.id)}">ปลอมตำแหน่ง</button></div>`;
    list.innerHTML = items.length ? `<table><thead><tr><th>พนักงาน</th><th>ลงเวลาเข้า</th><th>สิ่งที่พบ</th><th>เซลฟี่</th><th>ผลตรวจ</th></tr></thead><tbody>${items.map(item => `<tr class="${item.high ? "spoof-high" : ""}">
      <td><strong>${safeHtml(item.code)}</strong> ${safeHtml(item.name)}</td>
      <td>${safeHtml(formatBangkok(item.checkInTime))}<small> · ${safeHtml(item.locationName || "-")} ห่าง ${item.distanceMeters ?? "-"} ม.</small></td>
      <td>${item.labels.map(label => `<span class="spoof-flag">${safeHtml(label)}</span>`).join(" ")}</td>
      <td>${item.checkInPhoto ? `<a href="${safeHtml(item.checkInPhoto)}" target="_blank" rel="noreferrer">ดูรูป</a>` : "-"}</td>
      <td>${reviewText(item)}</td>
    </tr>`).join("")}</tbody></table>` : "";
}

async function reviewSpoof(button) {
    const result = button.dataset.spoofResult;
    let note = "";
    if (result === "fake") {
        note = await scdPrompt({ required: true, title: "ยืนยันว่าปลอมตำแหน่ง", note: "บันทึกนี้ใช้เป็นหลักฐานทางวินัย ให้ระบุสิ่งที่เห็น", label: "หลักฐาน", placeholder: "เช่น พื้นหลังเซลฟี่เป็นบ้าน ไม่ใช่คลัง", okText: "บันทึก" });
        if (note === null) return;
    }
    await runAction(button, async () => {
        await api("/api/attendance/suspicious/review", { recordId: button.dataset.spoofId, result, note });
        toast(result === "fake" ? "บันทึกว่าปลอมตำแหน่งแล้ว" : "บันทึกว่าปกติแล้ว");
        await loadSpoofList();
    });
}

async function loadDeviceEvents() {
    state.deviceEventsLoaded = true;
    const summary = $("#deviceChangeSummary");
    if (!summary) return;
    try {
        state.deviceEvents = await api("/api/attendance/device-events", null, "GET");
        renderDeviceEvents();
    } catch (error) {
        state.deviceEventsLoaded = false;
        summary.textContent = error.message || "โหลดประวัติไม่สำเร็จ";
        const list = $("#deviceChangeList");
        if (list) list.innerHTML = "";
    }
}

function renderDeviceEvents() {
    const summary = $("#deviceChangeSummary");
    const list = $("#deviceChangeList");
    if (!summary || !list) return;
    const { events = [], sharedDevices = [] } = state.deviceEvents || {};
    const who = item => safeHtml(`${item.userCode ? `${item.userCode} ` : ""}${item.userName || ""}`.trim());
    const changes = events.filter(item => item.action === "AttendanceDeviceChanged").length;
    setStaffTabCount("#staffTabCountDevice", sharedDevices.length);
    summary.textContent = `เครื่องที่ใช้ร่วมกันตอนนี้ ${sharedDevices.length} เครื่อง · เปลี่ยนเครื่องใน 30 วัน ${changes} ครั้ง`;
    const shared = sharedDevices.length ? `<h4>เครื่องที่ใช้ลงเวลาร่วมกันหลายคน</h4>
      <table><thead><tr><th>เครื่อง</th><th>พนักงาน</th><th>ใช้ล่าสุด</th></tr></thead><tbody>${sharedDevices.map(device => `<tr class="device-shared"><td>${safeHtml(device.deviceLabel)}</td><td>${device.people.map(who).join("<br>")}</td><td>${safeHtml(formatBangkok(device.lastUsedAt))}</td></tr>`).join("")}</tbody></table>` : "";
    const shown = Math.min(events.length, state.deviceRowsShown || 20);
    const rows = events.slice(0, shown).map(item => {
        const detail = item.action === "AttendanceDeviceChanged" ? `${safeHtml(item.previousDeviceLabel || "เครื่องเดิม")} → ${safeHtml(item.deviceLabel)}`
            : item.action === "AttendanceSharedDeviceUsed" ? `${safeHtml(item.deviceLabel)} · ใช้ร่วมกับ ${item.others.map(who).join(", ")}`
            : safeHtml(item.deviceLabel || item.reason || "");
        return `<tr${item.action === "AttendanceSharedDeviceUsed" ? ' class="device-shared"' : ""}><td>${safeHtml(formatBangkok(item.at))}</td><td>${who(item)}</td><td>${safeHtml(item.department || "")}</td><td>${DEVICE_EVENT_LABEL[item.action] || safeHtml(item.action)}</td><td>${detail}</td></tr>`;
    }).join("");
    list.innerHTML = `${shared}<h4>ประวัติ 30 วันล่าสุด</h4>${rows ? `<table><thead><tr><th>เวลา</th><th>พนักงาน</th><th>แผนก</th><th>เหตุการณ์</th><th>รายละเอียด</th></tr></thead><tbody>${rows}</tbody></table>${events.length > shown ? `<div class="staff-more"><span>แสดง ${shown} จาก ${events.length} รายการ</span><button type="button" class="ghost-button" data-device-more>แสดงเพิ่มอีก ${Math.min(20, events.length - shown)} รายการ</button></div>` : ""}` : "<p>ยังไม่มีประวัติ</p>"}`;
}

/* ══════════ เปิดให้พนักงานเข้าใช้: โหมดเห็นเฉพาะ HR + ออก PIN ชั่วคราว (Admin) ══════════ */
const STAFF_PIN_STATE_LABEL = { none: "ยังไม่มี PIN", issued: "ออกแล้ว รอเปลี่ยน", ready: "ตั้ง PIN เองแล้ว" };

async function loadStaffAccess() {
    state.staffAccessLoaded = true;
    const summary = $("#staffAccessSummary");
    try {
        const data = await api("/api/admin/staff-access", null, "GET");
        state.staffAccess = data;
        const toggle = $("#staffHrOnlyToggle");
        if (toggle) toggle.checked = data.mode?.hrOnly === true;
        if (summary) summary.textContent = `พนักงาน ${data.people.length} คน · ยังไม่มี PIN ${data.counts.none} · ออกแล้วรอเปลี่ยน ${data.counts.issued} · ตั้ง PIN เองแล้ว ${data.counts.ready}`;
    } catch (error) {
        state.staffAccessLoaded = false;
        if (summary) summary.textContent = error.message || "โหลดสถานะไม่สำเร็จ";
    }
}

async function setStaffHrOnly(toggle) {
    const hrOnly = toggle.checked;
    const message = hrOnly
        ? "เปิดโหมดเห็นเฉพาะ HR?\n\nพนักงานทุกบทบาท (ยกเว้น Admin, ผู้บริหาร, ผู้ดูแลทะเบียน) จะเห็นแค่ข้อมูล HR และการลงเวลาของตัวเอง เมนูงานอื่นจะใช้ไม่ได้จนกว่าจะปิดโหมดนี้"
        : "ปิดโหมดเห็นเฉพาะ HR?\n\nพนักงานจะกลับไปเห็นเมนูงานตามบทบาทของตัวเอง (บทบาท Employee ยังเห็นเฉพาะ HR เหมือนเดิม)";
    if (!window.confirm(message)) { toggle.checked = !hrOnly; return; }
    toggle.disabled = true;
    try {
        const data = await api("/api/admin/staff-access/mode", { hrOnly });
        toggle.checked = data.mode.hrOnly === true;
        toast(toggle.checked ? "เปิดโหมดเห็นเฉพาะ HR แล้ว" : "ปิดโหมดเห็นเฉพาะ HR แล้ว");
    } catch (error) {
        toggle.checked = !hrOnly;
        toast(error.message || "บันทึกไม่สำเร็จ");
    } finally { toggle.disabled = false; }
}

async function openIssuePins() {
    const box = $("#staffIssuePinsBox");
    if (!box) return;
    await loadStaffAccess();
    const people = state.staffAccess?.people || [];
    box.hidden = false;
    box.innerHTML = `<p>เลือกคนที่จะออก PIN ชั่วคราว ระบบสุ่ม PIN ให้คนละชุด และทุกคนต้องตั้ง PIN ของตัวเองตอนเข้าครั้งแรก ถ้าเลือกคนที่ตั้ง PIN เองแล้ว PIN เดิมของเขาจะใช้ไม่ได้ทันที</p>
      <div class="button-pair"><button type="button" data-pin-pick="none">เลือกคนที่ยังไม่มี PIN</button><button type="button" data-pin-pick="clear" class="secondary">ไม่เลือกเลย</button></div>
      <div class="staff-pin-list"><table><thead><tr><th></th><th>รหัส</th><th>ชื่อ</th><th>สถานะ</th></tr></thead><tbody>${people.map(p => `<tr><td><input type="checkbox" data-pin-user="${safeHtml(p.id)}" ${p.state === "none" ? "checked" : ""} aria-label="เลือก ${safeHtml(p.code)}"></td><td>${safeHtml(p.code)}</td><td>${safeHtml(p.name)}${p.nickname ? ` (${safeHtml(p.nickname)})` : ""}</td><td>${STAFF_PIN_STATE_LABEL[p.state] || p.state}</td></tr>`).join("")}</tbody></table></div>
      <label class="staff-pin-shared">PIN ครั้งแรกเหมือนกันทุกคน (ตัวเลข 6 หลัก · เว้นว่าง = สุ่มคนละชุด)<input id="staffSharedPin" type="text" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="เว้นว่างเพื่อสุ่ม"></label>
      <div class="button-pair"><button type="button" id="staffIssuePinsConfirm" class="primary-button">ออก PIN ให้ที่เลือก</button></div>`;
    const picked = () => $$("#staffIssuePinsBox [data-pin-user]:checked").map(input => input.dataset.pinUser);
    const confirmButton = $("#staffIssuePinsConfirm");
    const syncCount = () => { confirmButton.textContent = `ออก PIN ให้ที่เลือก (${picked().length} คน)`; };
    syncCount();
    box.addEventListener("change", syncCount);
    $$("#staffIssuePinsBox [data-pin-pick]").forEach(button => button.addEventListener("click", () => {
        $$("#staffIssuePinsBox [data-pin-user]").forEach(input => {
            const person = people.find(p => p.id === input.dataset.pinUser);
            input.checked = button.dataset.pinPick === "none" && person?.state === "none";
        });
        syncCount();
    }));
    confirmButton.addEventListener("click", () => runAction(confirmButton, async () => {
        const userIds = picked();
        if (!userIds.length) { toast("ยังไม่ได้เลือกพนักงาน"); return; }
        const sharedPin = ($("#staffSharedPin")?.value || "").trim();
        if (sharedPin && !/^\d{6}$/.test(sharedPin)) { toast("PIN ต้องเป็นตัวเลข 6 หลัก หรือเว้นว่างเพื่อสุ่ม"); return; }
        const replacing = userIds.filter(id => people.find(p => p.id === id)?.state === "ready").length;
        if (sharedPin && !window.confirm(`ทุกคนที่เลือก (${userIds.length} คน) จะได้ PIN ครั้งแรกเหมือนกัน\n\nใครรู้ PIN นี้และรู้รหัสพนักงานของคนอื่น จะเข้าบัญชีคนที่ยังไม่ได้เปลี่ยน PIN ได้ ควรให้ทุกคนเข้าและตั้ง PIN ของตัวเองโดยเร็ว\n\nยืนยันใช้ PIN เดียวกัน?`)) return;
        if (!window.confirm(`ออก PIN ชั่วคราวให้ ${userIds.length} คน?${replacing ? `\n\nมี ${replacing} คนที่ตั้ง PIN เองแล้ว PIN เดิมของเขาจะใช้ไม่ได้ทันที` : ""}\n\nPIN จะแสดงครั้งเดียว ต้องพิมพ์หรือดาวน์โหลดเก็บไว้ก่อนออกจากหน้านี้`)) return;
        const data = await api("/api/admin/users/issue-pins", sharedPin ? { userIds, sharedPin } : { userIds });
        showIssuedPins(data.issued);
        state.staffAccessLoaded = false;
        loadStaffAccess();
        toast(`ออก PIN ชั่วคราวแล้ว ${data.issued.length} คน`);
    }));
}

function showIssuedPins(issued) {
    const box = $("#staffIssuePinsBox");
    box.innerHTML = `<p><strong>PIN แสดงครั้งเดียว</strong> พิมพ์หรือดาวน์โหลดเก็บไว้ก่อนออกจากหน้านี้ เข้าระบบด้วยรหัสพนักงาน + PIN นี้ แล้วระบบจะให้ตั้ง PIN ของตัวเอง</p>
      <table><thead><tr><th>รหัส</th><th>ชื่อ</th><th>PIN ชั่วคราว</th></tr></thead><tbody>${issued.map(p => `<tr><td>${safeHtml(p.code)}</td><td>${safeHtml(p.name)}${p.nickname ? ` (${safeHtml(p.nickname)})` : ""}</td><td><strong>${safeHtml(p.pin)}</strong></td></tr>`).join("")}</tbody></table>
      <div class="button-pair"><button type="button" id="staffPinsPrint" class="primary-button">พิมพ์ใบแจ้ง PIN</button><button type="button" id="staffPinsCsv">ดาวน์โหลด CSV</button><button type="button" id="staffPinsClose" class="secondary">ปิด (ลบ PIN ออกจากหน้าจอ)</button></div>`;
    $("#staffPinsPrint").addEventListener("click", () => {
        const site = window.location.origin + "/legacy/index.html";
        const slips = issued.map(p => `<div class="slip"><h2>SCD Transport · เข้าใช้ระบบครั้งแรก</h2><p>ชื่อ <b>${safeHtml(p.name)}${p.nickname ? ` (${safeHtml(p.nickname)})` : ""}</b></p><p>รหัสพนักงาน <b class="big">${safeHtml(p.code)}</b></p><p>PIN ชั่วคราว <b class="big">${safeHtml(p.pin)}</b></p><p class="note">เข้าที่ ${safeHtml(site)} แล้วตั้ง PIN ใหม่ 6 หลักของตัวเอง ห้ามบอก PIN กับผู้อื่น</p></div>`).join("");
        const win = window.open("", "_blank");
        if (!win) { toast("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาตป็อปอัพ"); return; }
        win.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบแจ้ง PIN</title><style>body{font-family:sans-serif;margin:0}.slip{border:1px dashed #555;padding:12px 16px;margin:8px;break-inside:avoid}.slip h2{font-size:15px;margin:0 0 6px}.slip p{margin:4px 0;font-size:14px}.big{font-size:20px;letter-spacing:2px}.note{font-size:12px;color:#444}@media print{.slip{margin:4px}}</style></head><body>${slips}</body></html>`);
        win.document.close();
        win.focus();
        win.print();
    });
    $("#staffPinsCsv").addEventListener("click", () => {
        const quote = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
        const csv = "﻿code,name,nickname,temporaryPin\n" + issued.map(p => [p.code, p.name, p.nickname, p.pin].map(quote).join(",")).join("\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = "SCD-temporary-pins.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $("#staffPinsClose").addEventListener("click", () => { box.innerHTML = ""; box.hidden = true; });
}

/* ══════════ ตรวจรูปหน้าตอนเช็คอิน/เช็คเอาท์ (Admin · ผู้บริหาร · หัวหน้าของพนักงาน) ══════════ */
const FACE_REVIEW_LABEL = { match: "ตรงกัน", mismatch: "ไม่ตรง" };

function canReviewFaces(user) {
    if (!user) return false;
    if (["Admin", "Executive"].includes(user.role)) return true;
    return Object.values(state.hrEmployeeProfiles || {}).some(profile => profile && profile.supervisorId === user.id);
}

function syncFaceReviewButton() {
    const user = typeof currentWebUser === "function" ? currentWebUser() : null;
    $$("[data-hr-face]").forEach(button => button.hidden = !canReviewFaces(user));
}

function faceReviewShot(label, url, time, place) {
    const caption = `<figcaption><b>${safeHtml(label)}</b>${time ? ` ${safeHtml(time)}` : ""}${place ? `<small>${safeHtml(place)}</small>` : ""}</figcaption>`;
    if (!url) return `<figure class="face-shot is-empty"><div>ไม่มีรูป</div>${caption}</figure>`;
    return `<figure class="face-shot"><a href="${safeHtml(url)}" target="_blank" rel="noopener"><img src="${safeHtml(url)}" alt="${safeHtml(label)}" loading="lazy"></a>${caption}</figure>`;
}

function faceReviewTime(iso) {
    if (!iso) return "";
    return new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

function renderFaceReviewRows(box) {
    const all = box._records || [];
    const filter = box.querySelector("#faceReviewFilter").value;
    const rows = all.filter(r => filter === "all" || (filter === "todo" ? !r.faceReview : r.faceReview?.result === "mismatch"));
    box.querySelector("#faceReviewCount").textContent = `${all.length} คน · รอตรวจ ${all.filter(r => !r.faceReview).length}`;
    const list = box.querySelector("#faceReviewList");
    if (!rows.length) { list.innerHTML = `<p class="face-review-empty">${all.length ? "ไม่มีรายการในตัวกรองนี้" : "ยังไม่มีรูปลงเวลาของลูกทีมในวันนี้"}</p>`; return; }
    list.innerHTML = rows.map(r => `<article class="face-row ${r.faceReview ? "is-" + r.faceReview.result : ""}" data-face-id="${safeHtml(r.id)}">
        <div class="face-who"><b>${safeHtml(r.code)}</b> ${safeHtml(r.name)}${r.nickname ? ` (${safeHtml(r.nickname)})` : ""}
          ${r.faceReview ? `<span class="face-badge">${FACE_REVIEW_LABEL[r.faceReview.result]} · ${safeHtml(r.faceReview.byName || "")}</span>` : `<span class="face-badge is-todo">รอตรวจ</span>`}</div>
        <div class="face-shots">${faceReviewShot("รูปทะเบียน", r.registerPhoto, "", "")}${faceReviewShot("เช็คอิน", r.checkInPhoto, faceReviewTime(r.checkInTime), r.checkInLocationName)}${faceReviewShot("เช็คเอาท์", r.checkOutPhoto, faceReviewTime(r.checkOutTime), r.checkOutLocationName)}</div>
        <div class="face-actions"><button type="button" class="primary-button" data-face-result="match">ตรงกัน</button><button type="button" class="face-mismatch" data-face-result="mismatch">ไม่ตรง</button></div>
      </article>`).join("");
}

async function loadFaceReview(box) {
    const date = box.querySelector("#faceReviewDate").value;
    const list = box.querySelector("#faceReviewList");
    list.innerHTML = `<p class="face-review-empty">กำลังโหลด…</p>`;
    try {
        const data = await api(`/api/hr/attendance-photos?date=${encodeURIComponent(date)}`, null, "GET");
        box._records = data.records || [];
        renderFaceReviewRows(box);
    } catch (error) {
        list.innerHTML = `<p class="face-review-empty">${safeHtml(error.message || "โหลดไม่สำเร็จ")}</p>`;
    }
}

function openFaceReview() {
    const old = document.querySelector(".face-review");
    if (old) old.parentNode.removeChild(old);
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const back = document.createElement("div");
    back.className = "face-review";
    back.innerHTML = `<section class="face-review-box" role="dialog" aria-label="ตรวจรูปหน้าตอนลงเวลา">
        <header><div><h2>ตรวจรูปหน้าตอนลงเวลา</h2><p>เทียบรูปเช็คอิน · เช็คเอาท์ กับรูปในทะเบียน แล้วกดผล</p></div><button type="button" class="ghost-button" data-face-close>ปิด</button></header>
        <div class="face-review-tools"><label>วันที่<input type="date" id="faceReviewDate" value="${today}" max="${today}"></label>
          <label>แสดง<select id="faceReviewFilter"><option value="todo">รอตรวจ</option><option value="all">ทั้งหมด</option><option value="mismatch">ไม่ตรง</option></select></label>
          <span id="faceReviewCount"></span></div>
        <div id="faceReviewList"></div></section>`;
    document.body.appendChild(back);
    const onKey = event => { if (event.key === "Escape") close(); };
    const close = () => { document.removeEventListener("keydown", onKey); if (back.parentNode) back.parentNode.removeChild(back); };
    document.addEventListener("keydown", onKey);
    back.addEventListener("click", async event => {
        if (event.target === back || event.target.closest("[data-face-close]")) return close();
        const button = event.target.closest("[data-face-result]");
        if (!button) return;
        const record = (back._records || []).find(r => r.id === button.closest("[data-face-id]").dataset.faceId);
        if (!record) return;
        const result = button.dataset.faceResult;
        let note = "";
        if (result === "mismatch") {
            note = await scdPrompt({ title: "รูปไม่ตรงกับพนักงาน", label: "หมายเหตุ (ไม่บังคับ)", placeholder: "เช่น เป็นคนอื่น · ไม่เห็นหน้า", okText: "บันทึกว่าไม่ตรง" });
            if (note === null) return;
        }
        await runAction(button, async () => {
            const data = await api("/api/hr/attendance-photos/review", { attendanceId: record.id, result, note });
            record.faceReview = data.faceReview;
            renderFaceReviewRows(back);
            toast(`บันทึกแล้ว: ${record.code} ${FACE_REVIEW_LABEL[result]}`);
        });
    });
    back.querySelector("#faceReviewDate").addEventListener("change", () => loadFaceReview(back));
    back.querySelector("#faceReviewFilter").addEventListener("change", () => renderFaceReviewRows(back));
    loadFaceReview(back);
}

/* ══════════ เรื่องที่พนักงานแจ้งว่าข้อมูลไม่ถูกต้อง (Admin · ผู้บริหาร) ══════════ */
const PROFILE_REPORT_TOPIC = { profile: "ข้อมูลส่วนตัว", salary: "เงินเดือน" };

async function openProfileReports() {
    const old = document.querySelector(".face-review");
    if (old) old.parentNode.removeChild(old);
    const back = document.createElement("div");
    back.className = "face-review";
    back.innerHTML = `<section class="face-review-box" role="dialog" aria-label="เรื่องที่พนักงานแจ้ง">
        <header><div><h2>เรื่องที่พนักงานแจ้ง</h2><p>พนักงานแจ้งว่าข้อมูลส่วนตัวหรือเงินเดือนไม่ถูกต้อง แก้ข้อมูลที่ทะเบียนหรือโปรไฟล์ HR แล้วกดปิดเรื่อง</p></div><button type="button" class="ghost-button" data-pr-close>ปิด</button></header>
        <div class="face-review-tools"><label>แสดง<select id="profileReportFilter"><option value="open">รอดำเนินการ</option><option value="all">ทั้งหมด</option></select></label><span id="profileReportCount"></span></div>
        <div id="profileReportList"></div></section>`;
    document.body.appendChild(back);
    const onKey = event => { if (event.key === "Escape") close(); };
    const close = () => { document.removeEventListener("keydown", onKey); if (back.parentNode) back.parentNode.removeChild(back); };
    document.addEventListener("keydown", onKey);
    const load = async () => {
        const list = back.querySelector("#profileReportList");
        list.innerHTML = `<p class="face-review-empty">กำลังโหลด…</p>`;
        try {
            const data = await api(`/api/hr/profile-reports?status=${back.querySelector("#profileReportFilter").value}`, null, "GET");
            const reports = data.reports || [];
            back.querySelector("#profileReportCount").textContent = `${reports.length} เรื่อง`;
            list.innerHTML = reports.length ? reports.map(r => `<article class="face-row ${r.status === "open" ? "" : "is-match"}" data-pr-id="${safeHtml(r.id)}">
                <div class="face-who"><b>${safeHtml(r.employeeCode)}</b> ${safeHtml(r.employeeName)} <span class="face-badge ${r.status === "open" ? "is-todo" : ""}">${PROFILE_REPORT_TOPIC[r.topic] || r.topic} · ${r.status === "open" ? "รอดำเนินการ" : "ปิดแล้ว"}</span></div>
                <p class="profile-report-msg">${safeHtml(r.message)}</p>
                <small class="profile-report-meta">แจ้งเมื่อ ${safeHtml(formatBangkok(r.createdAt))}${r.resolvedAt ? ` · ปิดโดย ${safeHtml(r.resolvedByName || "")} ${safeHtml(formatBangkok(r.resolvedAt))}${r.resolutionNote ? ` · ${safeHtml(r.resolutionNote)}` : ""}` : ""}</small>
                ${r.status === "open" ? `<div class="face-actions"><button type="button" class="primary-button" data-pr-resolve>แก้แล้ว · ปิดเรื่อง</button></div>` : ""}
              </article>`).join("") : `<p class="face-review-empty">ไม่มีเรื่องที่รอดำเนินการ</p>`;
        } catch (error) {
            list.innerHTML = `<p class="face-review-empty">${safeHtml(error.message || "โหลดไม่สำเร็จ")}</p>`;
        }
    };
    back.addEventListener("click", async event => {
        if (event.target === back || event.target.closest("[data-pr-close]")) return close();
        const button = event.target.closest("[data-pr-resolve]");
        if (!button) return;
        const id = button.closest("[data-pr-id]").dataset.prId;
        const note = await scdPrompt({ title: "ปิดเรื่อง", label: "ข้อความถึงพนักงาน (ไม่บังคับ)", placeholder: "เช่น แก้เบอร์โทรให้แล้ว", okText: "ปิดเรื่อง" });
        if (note === null) return;
        await runAction(button, async () => {
            await api("/api/hr/profile-reports/resolve", { id, note });
            toast("ปิดเรื่องแล้ว แจ้งพนักงานแล้ว");
            await load();
        });
    });
    back.querySelector("#profileReportFilter").addEventListener("change", load);
    load();
}

/* ══════════ ป็อปอัพกรอกข้อมูลในระบบ (แทน prompt ของเบราว์เซอร์) ══════════ */
function scdPrompt(options) {
    var opt = typeof options === "string" ? { label: options } : (options || {});
    return new Promise(function (resolve) {
        var back = document.createElement("div");
        back.className = "scd-ask";
        back.innerHTML = '<div class="scd-ask-box">' +
            '<div class="scd-ask-h"><b>' + safeHtml(opt.title || "กรอกข้อมูล") + '</b>' +
            (opt.note ? '<span>' + safeHtml(opt.note) + '</span>' : "") + '</div>' +
            '<label class="scd-ask-l">' + safeHtml(opt.label || "") + '</label>' +
            '<input class="scd-ask-i" type="' + (opt.type || "text") + '" value="' + safeHtml(opt.value || "") + '"' +
            (opt.placeholder ? ' placeholder="' + safeHtml(opt.placeholder) + '"' : "") + (opt.required ? ' data-required' : "") + '>' +
            '<div class="scd-ask-a"><button type="button" class="scd-ask-cancel">ยกเลิก</button>' +
            '<button type="button" class="scd-ask-ok primary">' + safeHtml(opt.okText || "ตกลง") + '</button></div></div>';
        document.body.appendChild(back);
        var input = back.querySelector(".scd-ask-i");
        var done = function (value) { back.remove(); resolve(value); };
        back.querySelector(".scd-ask-cancel").onclick = function () { done(null); };
        // คำถามที่ต้องตอบ: ช่องว่างยังกดตกลงไม่ได้ (ขอบแดงบอกอยู่แล้ว)
        var submit = function () { if (opt.required && !String(input.value || "").trim()) { input.focus(); return; } done(input.value); };
        back.querySelector(".scd-ask-ok").onclick = submit;
        back.onclick = function (e) { if (e.target === back) done(null); };
        input.onkeydown = function (e) {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") done(null);
        };
        setTimeout(function () { input.focus(); input.select(); }, 30);
    });
}

async function renderAttendance() {
    const container = $("#view-attendance");
    if (!container) return;
    container.innerHTML = `\n  <div class="att-dash-wrap">\n    \x3c!-- ── Header ── --\x3e\n    <div class="att-dash-header">\n      <div>\n        <h2 class="att-dash-title">การเข้างานวันนี้</h2>\n        <div id="attDashDate" class="att-dash-subtitle">กำลังโหลด...</div>\n      </div>\n      <div class="att-dash-actions">\n        <button id="attNotifBtn" onclick="requestAttNotifPermission()" class="att-action-btn notif-btn">\n          เปิดการแจ้งเตือน\n        </button>\n        <button onclick="renderAttendance()" class="att-action-btn">รีเฟรช</button>\n      </div>\n    </div>\n\n    \x3c!-- ── Stats ── --\x3e\n    <div class="att-stats-row" id="attStatsRow">\n      <div class="att-stat-card green"><div class="att-stat-num" id="statOnDuty">—</div><div class="att-stat-lbl">เข้างานอยู่</div></div>\n      <div class="att-stat-card grey"><div class="att-stat-num" id="statCheckedOut">—</div><div class="att-stat-lbl">ออกแล้ว</div></div>\n      <div class="att-stat-card red"><div class="att-stat-num" id="statAbsent">—</div><div class="att-stat-lbl">ยังไม่มา</div></div>\n      <div class="att-stat-card blue"><div class="att-stat-num" id="statTasks">—</div><div class="att-stat-lbl">กลุ่มงาน</div></div>\n      <div class="att-stat-card navy"><div class="att-stat-num" id="statGpsPoints">—</div><div class="att-stat-lbl">จุด GPS เริ่ม-สิ้นสุด</div></div>\n    </div>\n\n    \x3c!-- ── Main Board ── --\x3e\n    <div class="att-ops-grid">\n      <section class="att-map-panel">\n        <div class="att-panel-head compact">\n          <span>Operations Map · จุดเช็คอินพนักงาน</span>\n          <span id="attMapSummary" class="att-map-summary">0 จุด</span>\n        </div>\n        <div id="attOpsMap" class="att-ops-map">\n          <div class="att-map-empty">กำลังโหลดตำแหน่ง...</div>\n        </div>\n        <div class="att-map-legend-row">\n          <span><i class="att-legend-dot start"></i> เริ่มงาน / Check-in</span>\n          <span><i class="att-legend-dot end"></i> สิ้นสุด / Check-out</span>\n          <span><i class="att-legend-dot untagged"></i> ยังไม่ผูกกลุ่มงาน</span>\n        </div>\n      </section>\n\n      <section class="att-timeline-panel">\n        <div class="att-panel-head compact">\n          <span>Start-End Timeline</span>\n          <span id="attTimelineSummary" class="att-map-summary">วันนี้</span>\n        </div>\n        <div id="attStartEndTimeline" class="att-startend-list">\n          <div class="att-loading">กำลังโหลด...</div>\n        </div>\n      </section>\n    </div>\n\n    <div class="att-board">\n\n      \x3c!-- LEFT: Staff Pool --\x3e\n      <div class="att-staff-panel">\n        <div class="att-panel-head">\n          <span>พนักงาน</span>\n          <span id="attStaffCount" class="att-count-badge">0</span>\n        </div>\n        <div class="att-staff-filter">\n          <button class="att-filter-btn active" data-filter="all" onclick="filterAttStaff(this,'all')">ทั้งหมด</button>\n          <button class="att-filter-btn" data-filter="checkin" onclick="filterAttStaff(this,'checkin')">เข้างาน</button>\n          <button class="att-filter-btn" data-filter="unassigned" onclick="filterAttStaff(this,'unassigned')">ยังไม่มีงาน</button>\n        </div>\n        <div id="attStaffList" class="att-staff-list">\n          <div class="att-loading">กำลังโหลด...</div>\n        </div>\n      </div>\n\n      \x3c!-- RIGHT: Task Groups Board --\x3e\n      <div class="att-tasks-panel">\n        <div class="att-panel-head">\n          <span>กลุ่มงาน</span>\n          <button onclick="openCreateTaskModal()" class="att-add-task-btn">+ สร้างกลุ่มงาน</button>\n        </div>\n        <div id="attTaskBoard" class="att-task-board">\n          <div class="att-loading">กำลังโหลด...</div>\n        </div>\n      </div>\n\n    </div>\n  </div>\n\n  \x3c!-- Create Task Modal --\x3e\n  <div id="createTaskModal" class="att-modal-backdrop" style="display:none">\n    <div class="att-modal-box">\n      <h3 class="att-modal-title">+ สร้างกลุ่มงาน</h3>\n      <label class="att-modal-label">ชื่องาน *</label>\n      <input id="newTaskName" data-required placeholder="เช่น โหลดสินค้า EK9815" class="att-modal-input">\n      <div class="att-modal-row2">\n        <div>\n          <label class="att-modal-label">โซน</label>\n          <select id="newTaskZone" class="att-modal-select">\n            <option value="">— เลือกโซน —</option>\n          </select>\n        </div>\n        <div>\n          <label class="att-modal-label">ประเภทงาน</label>\n          <select id="newTaskType" class="att-modal-select">\n            <option value="Inbound">Inbound</option>\n            <option value="Loading">Loading</option>\n            <option value="Pickup">Pickup</option>\n            <option value="XRay">X-Ray</option>\n            <option value="Transport">Transport</option>\n            <option value="Other">อื่นๆ</option>\n          </select>\n        </div>\n      </div>\n      <label class="att-modal-label">สีกลุ่ม</label>\n      <div class="att-color-picker">\n        <button class="att-color-swatch active" data-color="#2563eb" style="background:#2563eb" onclick="selectTaskColor(this,'#2563eb')"></button>\n        <button class="att-color-swatch" data-color="#16a34a" style="background:#16a34a" onclick="selectTaskColor(this,'#16a34a')"></button>\n        <button class="att-color-swatch" data-color="#dc2626" style="background:#dc2626" onclick="selectTaskColor(this,'#dc2626')"></button>\n        <button class="att-color-swatch" data-color="#d97706" style="background:#d97706" onclick="selectTaskColor(this,'#d97706')"></button>\n        <button class="att-color-swatch" data-color="#7c3aed" style="background:#7c3aed" onclick="selectTaskColor(this,'#7c3aed')"></button>\n        <button class="att-color-swatch" data-color="#0891b2" style="background:#0891b2" onclick="selectTaskColor(this,'#0891b2')"></button>\n      </div>\n      <input type="hidden" id="newTaskColor" value="#2563eb">\n      <div class="att-modal-btns">\n        <button onclick="submitCreateTask()" class="att-modal-confirm">✓ สร้างกลุ่มงาน</button>\n        <button onclick="closeCreateTaskModal()" class="att-modal-cancel">ยกเลิก</button>\n      </div>\n      <div id="createTaskResult" class="att-modal-result"></div>\n    </div>\n  </div>`;
    const gpsLabel = $("#statGpsPoints")?.nextElementSibling;
    if (gpsLabel) gpsLabel.textContent = "แชร์ตำแหน่งอยู่ / คนเข้างาน";
    const mapTitle = $("#attOpsMap")?.previousElementSibling?.querySelector("span:first-child");
    if (mapTitle) mapTitle.textContent = "Operations Map · ตำแหน่งล่าสุดพนักงาน";
    const mapLegend = container.querySelector(".att-map-legend-row");
    if (mapLegend && !mapLegend.querySelector(".att-legend-dot.live")) mapLegend.insertAdjacentHTML("afterbegin", '<span><i class="att-legend-dot live"></i> ตำแหน่งล่าสุด</span>');
    const map = $("#attOpsMap");
    if (map && !$("#attMapPeopleSearch")) map.insertAdjacentHTML("beforebegin", `
      <div class="att-map-search-wrap">
        <div class="att-map-search-box">
          <span aria-hidden="true">⌕</span>
          <input id="attMapPeopleSearch" type="search" autocomplete="off" placeholder="ค้นหาชื่อ ชื่อเล่น หรือรหัสพนักงาน" aria-label="ค้นหาพนักงานบนแผนที่">
          <button type="button" id="attMapSearchClear" aria-label="ล้างการค้นหา" hidden>×</button>
        </div>
        <div id="attMapSearchResults" class="att-map-search-results" hidden></div>
      </div>
      <div id="attMapPersonCard" class="att-map-person-card" hidden></div>`);
    $("#attMapPeopleSearch")?.addEventListener("input", event => filterAttMapPeople(event.target.value));
    $("#attMapSearchClear")?.addEventListener("click", clearAttMapPeopleSearch);
    await loadAttDashData();
    startNotifPoller();
    if (attDash.liveTimer) clearInterval(attDash.liveTimer);
    attDash.liveTimer = setInterval(() => {
        if (state.currentView === "attendance") loadAttDashData();
        else {
            clearInterval(attDash.liveTimer);
            attDash.liveTimer = null;
        }
    }, 6e4);
}

async function loadAttDashData() {
    try {
        const user = currentWebUser();
        const [attRes, tgRes, dashRes] = await Promise.all([ api("/api/attendance/today", null, "GET"), api("/api/taskgroups/today", null, "GET"), api("/api/bootstrap", null, "GET") ]);
        attDash.staff = attRes.records || [];
        attDash.workArea = attRes.workArea || null;
        attDash.taskGroups = tgRes.groups || [];
        // Staff expected to check in: open accounts, not Admin/Executive, customers, terminals or SIT test accounts.
        attDash.allUsers = (dashRes.users || []).filter(u => ![ "Inactive", "Resigned" ].includes(u.status) && ![ "Admin", "Executive", "EI_Customer", "Terminal" ].includes(u.role) && !/^SIT/i.test(String(u.code || "")));
        const date = attRes.date || "";
        const dateEl = $("#attDashDate");
        if (dateEl) dateEl.textContent = "วันที่ " + date + " · อัปเดตล่าสุด " + new Intl.DateTimeFormat("th-TH", {
            timeZone: "Asia/Bangkok",
            hour: "2-digit",
            minute: "2-digit"
        }).format(new Date);
        updateAttStats();
        renderAttOperations();
        renderAttStaffList("all");
        renderAttTaskBoard();
        try {
            const zRes = await api("/api/warehouse/zones", null, "GET");
            const sel = $("#newTaskZone");
            if (sel && zRes.zones?.length) {
                sel.innerHTML = '<option value="">— เลือกโซน —</option>' + zRes.zones.map(z => `<option value="${escHtml(z.name)}">${escHtml(z.name)}</option>`).join("");
            }
        } catch (e) {}
        updateNotifBtn();
    } catch (err) {
        const board = $("#attTaskBoard");
        if (board) board.innerHTML = loadErrorHtml("โหลดข้อมูลการเข้างานไม่สำเร็จ", err, "loadAttDashData()");
    }
}

function updateAttStats() {
    const onDuty = attDash.staff.filter(r => !r.checkOutTime).length;
    const out = attDash.staff.filter(r => r.checkOutTime).length;
    const present = new Set(attDash.staff.map(r => r.userId));
    const absent = attDash.allUsers.filter(u => !present.has(u.id)).length;
    const taskCount = attDash.taskGroups.filter(g => g.status !== "done").length;
    // People on duty who are sharing a live position, out of everyone on duty
    // (the map's start/end/live points are counted on the map, not here).
    const sharing = attDash.staff.filter(r => !r.checkOutTime && hasAttPoint(r, "live")).length;
    const gpsPoints = `${sharing}/${onDuty}`;
    setText("statOnDuty", onDuty);
    setText("statCheckedOut", out);
    setText("statAbsent", absent);
    setText("statTasks", taskCount);
    setText("statGpsPoints", gpsPoints);
}

function setText(id, val) {
    const el = $("#" + id);
    if (el) el.textContent = val;
}

function escHtml(value) {
    return safeHtml(value);
}

function attNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function hasAttPoint(record, type) {
    const source = type === "live" ? record.liveLocation || {} : record;
    const lat = attNumber(type === "live" ? source.latitude : type === "out" ? record.checkOutLat : record.checkInLat);
    const lon = attNumber(type === "live" ? source.longitude : type === "out" ? record.checkOutLon : record.checkInLon);
    // 0,0 means no position was sent (for example, not checked out yet).
    if (type === "out" && !record.checkOutTime) return false;
    return lat !== null && lon !== null && !(lat === 0 && lon === 0);
}

function attPoint(record, type) {
    const live = record.liveLocation || {};
    return {
        type: type,
        lat: attNumber(type === "live" ? live.latitude : type === "out" ? record.checkOutLat : record.checkInLat),
        lon: attNumber(type === "live" ? live.longitude : type === "out" ? record.checkOutLon : record.checkInLon),
        time: type === "live" ? live.at : type === "out" ? record.checkOutTime : record.checkInTime,
        label: type === "live" ? "ตำแหน่งล่าสุด" : type === "out" ? "สิ้นสุดงาน" : "เริ่มงาน",
        accuracyMeters: type === "live" ? attNumber(live.accuracyMeters) : null,
        record: record
    };
}

function attTimeShort(iso) {
    if (!iso) return "-";
    try {
        return new Intl.DateTimeFormat("th-TH", {
            timeZone: "Asia/Bangkok",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).format(new Date(iso));
    } catch (e) {
        return "-";
    }
}

function attDurationLabel(record) {
    if (!record.checkInTime) return "ยังไม่เริ่ม";
    const end = record.checkOutTime ? new Date(record.checkOutTime) : new Date;
    const start = new Date(record.checkInTime);
    const mins = Math.max(0, Math.round((end - start) / 6e4));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h ? `${h} ชม. ${m} นาที` : `${m} นาที`;
}

function attLocationAgeLabel(iso) {
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(iso || "")) / 6e4));
    if (!Number.isFinite(minutes)) return "ไม่ทราบเวลา";
    if (minutes < 1) return "เมื่อสักครู่";
    if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
    return `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาทีที่แล้ว`;
}

function attAssignedGroupForRecord(record) {
    return attDash.taskGroups.find(g => g.status !== "done" && (g.assignedUsers || []).some(u => u.userId === record.userId));
}

function attMapRecordMatches(record, query) {
    const needle = String(query || "").trim().toLocaleLowerCase("th-TH");
    if (!needle) return true;
    return [record.userName, record.userNickname, record.userCode, record.userPosition, record.role]
        .some(value => String(value || "").toLocaleLowerCase("th-TH").includes(needle));
}

function attMapPersonPhoto(record, className = "") {
    const initials = (record.userName || "?").split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
    if (!record.photoUrl) return `<span class="${className}">${escHtml(initials)}</span>`;
    return `<span class="${className}"><img src="${escHtml(record.photoUrl)}" alt="รูป ${escHtml(record.userName || "พนักงาน")}" loading="lazy" onerror="this.remove();this.parentElement.textContent='${escHtml(initials)}'"></span>`;
}

function renderAttMapSearchResults(records) {
    const results = $("#attMapSearchResults");
    const clear = $("#attMapSearchClear");
    const query = String(attDash.mapSearch || "").trim();
    if (clear) clear.hidden = !query;
    if (!results) return;
    if (!query) {
        results.hidden = true;
        results.innerHTML = "";
        return;
    }
    const matches = records.filter(record => attMapRecordMatches(record, query)).slice(0, 8);
    results.hidden = false;
    results.innerHTML = matches.length ? matches.map(record => `
      <button type="button" class="att-map-search-result" data-att-user-id="${escHtml(record.userId)}">
        ${attMapPersonPhoto(record, "att-map-search-avatar")}
        <span><strong>${escHtml(record.userName || "-")}</strong><small>${escHtml(record.userNickname ? `ชื่อเล่น ${record.userNickname} · ` : "")}${escHtml(record.userCode || record.userId || "")}</small></span>
        <em>${record.checkOutTime ? "ออกแล้ว" : "เข้างานอยู่"}</em>
      </button>`).join("") : '<div class="att-map-search-empty">ไม่พบพนักงานที่ค้นหาในรายการเข้างานวันนี้</div>';
    results.querySelectorAll("[data-att-user-id]").forEach(button => button.addEventListener("click", () => selectAttMapPerson(button.dataset.attUserId)));
}

function filterAttMapPeople(value) {
    attDash.mapSearch = String(value || "");
    attDash.mapSelectedUserId = "";
    const card = $("#attMapPersonCard");
    if (card) card.hidden = true;
    renderAttOperations();
}

function clearAttMapPeopleSearch() {
    attDash.mapSearch = "";
    attDash.mapSelectedUserId = "";
    const input = $("#attMapPeopleSearch");
    if (input) input.value = "";
    const card = $("#attMapPersonCard");
    if (card) card.hidden = true;
    renderAttOperations();
}

function selectAttMapPerson(userId) {
    const record = (attDash.staff || []).find(item => item.userId === userId);
    if (!record) return;
    attDash.mapSelectedUserId = userId;
    attDash.mapSearch = record.userName || record.userCode || "";
    const input = $("#attMapPeopleSearch");
    if (input) input.value = attDash.mapSearch;
    renderAttOperations();
    const pointType = !record.checkOutTime && hasAttPoint(record, "live") ? "live" : hasAttPoint(record, "out") ? "out" : "in";
    showAttMapPerson(userId, pointType);
}

function showAttMapPerson(userId, pointType = "live") {
    const record = (attDash.staff || []).find(item => item.userId === userId);
    const card = $("#attMapPersonCard");
    if (!record || !card) return;
    const type = hasAttPoint(record, pointType) ? pointType : hasAttPoint(record, "live") ? "live" : hasAttPoint(record, "out") ? "out" : "in";
    if (!hasAttPoint(record, type)) return;
    const point = attPoint(record, type);
    const accuracy = point.accuracyMeters === null ? "" : ` · ความแม่นยำ ±${Math.round(point.accuracyMeters)} ม.`;
    card.hidden = false;
    card.innerHTML = `
      ${attMapPersonPhoto(record, "att-map-person-photo")}
      <div class="att-map-person-copy">
        <strong>${escHtml(record.userName || "-")}</strong>
        <span>${escHtml(record.userNickname ? `ชื่อเล่น ${record.userNickname} · ` : "")}${escHtml(record.userCode || record.userId || "")} · ${escHtml(record.userPosition || record.role || "")}</span>
        <small>${escHtml(point.label)} ${attTimeShort(point.time)} · ${attLocationAgeLabel(point.time)}${escHtml(accuracy)}${type === "live" && attOutsideWorkArea(record) ? ` · <b class="att-outside-text">นอกพื้นที่ ~${attAreaDistance(record)}</b>` : ""}</small>
      </div>
      <a href="${mapLinkUrl(point.lat, point.lon)}" target="_blank" rel="noopener">เปิดแผนที่</a>
      <button type="button" aria-label="ปิดรายละเอียด" onclick="this.parentElement.hidden=true">×</button>`;
}

// Work-area geofence (server decides; drivers and checked-out shifts are never flagged).
function attOutsideWorkArea(record) {
    return Boolean(record && !record.checkOutTime && record.workArea?.outside);
}

function attAreaDistance(record) {
    const m = Number(record?.workArea?.distanceMeters) || 0;
    return m >= 1000 ? `${(m / 1000).toFixed(1)} กม.` : `${m} ม.`;
}

function renderAttOperations() {
    const map = $("#attOpsMap");
    const list = $("#attStartEndTimeline");
    if (!map || !list) return;
    const allRecords = (attDash.staff || []).slice().sort((a, b) => String(a.checkInTime || "").localeCompare(String(b.checkInTime || "")));
    renderAttMapSearchResults(allRecords);
    const records = allRecords.filter(record => attMapRecordMatches(record, attDash.mapSearch));
    const points = records.flatMap(record => {
        const arr = [];
        if (hasAttPoint(record, "in")) arr.push(attPoint(record, "in"));
        if (hasAttPoint(record, "out")) arr.push(attPoint(record, "out"));
        if (!record.checkOutTime && hasAttPoint(record, "live")) arr.push(attPoint(record, "live"));
        return arr;
    });
    const mapSummary = $("#attMapSummary");
    const timelineSummary = $("#attTimelineSummary");
    const untaggedCount = records.filter(r => !attAssignedGroupForRecord(r)).length;
    const liveCount = records.filter(r => !r.checkOutTime && hasAttPoint(r, "live")).length;
    const outsideCount = records.filter(attOutsideWorkArea).length;
    const areas = attDash.workArea?.polygon ? [ { polygon: attDash.workArea.polygon, color: "#2563eb" } ] : [];
    if (mapSummary) mapSummary.textContent = `${liveCount} กำลังแชร์ · ${records.length} คน${outsideCount ? ` · ${outsideCount} นอกพื้นที่` : ""}`;
    if (timelineSummary) timelineSummary.textContent = `${untaggedCount} ยังไม่ผูกงาน`;
    if (!points.length) {
        const emptyHtml = attDash.mapSearch ? `\n      <div class="att-map-empty">\n        <strong>ไม่พบพนักงานที่ค้นหาบนแผนที่</strong>\n        <span>ลองค้นหาด้วยชื่อ ชื่อเล่น หรือรหัสพนักงาน</span>\n      </div>` : `\n      <div class="att-map-empty">\n        <strong>ยังไม่มีพิกัดเช็คอินวันนี้</strong>\n        <span>เมื่อพนักงานเช็คอิน/เช็คเอาต์จาก Mobile ระบบจะแสดงจุดเริ่มต้นและสิ้นสุดที่นี่</span>\n      </div>`;
        if (!window.OsmMap?.show(map, { areas, overlayHtml: emptyHtml, overlayCenter: true })) map.innerHTML = emptyHtml;
    } else {
        const minLat = Math.min(...points.map(p => p.lat));
        const maxLat = Math.max(...points.map(p => p.lat));
        const minLon = Math.min(...points.map(p => p.lon));
        const maxLon = Math.max(...points.map(p => p.lon));
        const latSpan = Math.max(5e-4, maxLat - minLat);
        const lonSpan = Math.max(5e-4, maxLon - minLon);
        const project = p => ({
            x: 10 + (p.lon - minLon) / lonSpan * 80,
            y: 88 - (p.lat - minLat) / latSpan * 76
        });
        const osm = window.OsmMap?.available() ? window.OsmMap : null;
        const routes = records.filter(r => hasAttPoint(r, "in") && (hasAttPoint(r, "out") || hasAttPoint(r, "live"))).map(r => {
            const a = project(attPoint(r, "in"));
            const b = project(attPoint(r, hasAttPoint(r, "out") ? "out" : "live"));
            return `<line x1="${a.x.toFixed(2)}%" y1="${a.y.toFixed(2)}%" x2="${b.x.toFixed(2)}%" y2="${b.y.toFixed(2)}%" />`;
        }).join("");
        const markerList = points.map(p => {
            const pos = osm ? { x: 0, y: 0 } : project(p);
            const group = attAssignedGroupForRecord(p.record);
            const stale = p.type === "live" && Date.now() - Date.parse(p.time || "") > 10 * 60 * 1000;
            const selected = p.record.userId === attDash.mapSelectedUserId;
            const outside = p.type === "live" && attOutsideWorkArea(p.record);
            const cls = `${p.type === "out" ? "end" : p.type === "live" ? "live" : "start"} ${stale ? "stale" : ""} ${selected ? "selected" : ""} ${group ? "" : "untagged"} ${outside ? "outside-area" : ""}`;
            const initials = (p.record.userName || "?").split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
            const accuracy = p.accuracyMeters === null ? "" : ` · ±${Math.round(p.accuracyMeters)} ม.`;
            const face = p.record.photoUrl ? `<img src="${escHtml(p.record.photoUrl)}" alt="" loading="lazy" onerror="this.remove();this.parentElement.textContent='${escHtml(p.type === "out" ? "OUT" : initials)}'">` : escHtml(p.type === "out" ? "OUT" : initials);
            return `<button class="att-map-marker ${cls}" data-att-user-id="${escHtml(p.record.userId)}" data-att-point-type="${p.type}" style="left:${pos.x.toFixed(2)}%;top:${pos.y.toFixed(2)}%" title="${escHtml(p.record.userName || "")} · ${p.label} ${attTimeShort(p.time)}${accuracy}${outside ? ` · นอกพื้นที่ ~${attAreaDistance(p.record)}` : ""} — คลิกดูรายละเอียด">\n        <span>${face}</span>\n      </button>`;
        });
        const markers = markerList.join("");
        const badge = `<div class="att-map-location-badge">\n        <strong>SCD Operations</strong>\n        <span>Live attendance points · start/end</span>${areas.length ? `\n        <span class="att-map-area-legend">┅ พื้นที่ทำงาน ${escHtml(attDash.workArea.name || "")} (ไม่รวมคนขับ)</span>` : ""}\n      </div>`;
        if (osm) {
            const lines = records.filter(r => hasAttPoint(r, "in") && (hasAttPoint(r, "out") || hasAttPoint(r, "live"))).map(r => {
                const a = attPoint(r, "in");
                const b = attPoint(r, hasAttPoint(r, "out") ? "out" : "live");
                return { points: [ [ a.lat, a.lon ], [ b.lat, b.lon ] ], color: hasAttPoint(r, "out") ? "#1d4ed8" : "#10b981", dash: hasAttPoint(r, "out") ? null : "6 6" };
            });
            osm.show(map, { points: points.map((p, i) => ({ lat: p.lat, lon: p.lon, key: `${p.record.userId}:${p.type}`, html: markerList[i], z: p.type === "live" ? attOutsideWorkArea(p.record) ? 900 : 500 : p.record.userId === attDash.mapSelectedUserId ? 800 : 0 })), lines, areas, overlayHtml: badge });
        } else map.innerHTML = `\n      <div class="att-map-grid-bg"></div>\n      <svg class="att-map-routes" aria-hidden="true">${routes}</svg>\n      ${markers}\n      ${badge}`;
        map.querySelectorAll(".att-map-marker[data-att-user-id]").forEach(marker => marker.addEventListener("click", () => showAttMapPerson(marker.dataset.attUserId, marker.dataset.attPointType)));
    }
    list.innerHTML = records.length ? records.map(record => {
        const group = attAssignedGroupForRecord(record);
        const hasIn = hasAttPoint(record, "in");
        const hasOut = hasAttPoint(record, "out");
        return `\n      <article class="att-startend-item ${group ? "" : "untagged"}">\n        <div class="att-se-dotline">\n          <span class="att-se-dot start"></span>\n          <span class="att-se-line ${hasOut ? "complete" : ""}"></span>\n          <span class="att-se-dot ${hasOut ? "end" : "pending"}"></span>\n        </div>\n        <div class="att-se-main">\n          <div class="att-se-head">\n            <strong>${escHtml(record.userName || "-")}</strong>\n            <span class="att-se-badge ${group ? "tagged" : "untagged"}">${group ? escHtml(group.name) : "ยังไม่ผูกกลุ่มงาน"}</span>\n          </div>\n          <div class="att-se-meta">\n            <span>เริ่ม ${attTimeShort(record.checkInTime)}${hasIn ? ` · <a class="att-gps-link" href="${mapLinkUrl(Number(record.checkInLat), Number(record.checkInLon))}" target="_blank" rel="noopener">${Number(record.checkInLat).toFixed(4)}, ${Number(record.checkInLon).toFixed(4)}</a>` : " · ไม่มี GPS"}</span>\n            <span>สิ้นสุด ${record.checkOutTime ? attTimeShort(record.checkOutTime) : "ยังทำงานอยู่"}${hasOut ? ` · <a class="att-gps-link" href="${mapLinkUrl(Number(record.checkOutLat), Number(record.checkOutLon))}" target="_blank" rel="noopener">${Number(record.checkOutLat).toFixed(4)}, ${Number(record.checkOutLon).toFixed(4)}</a>` : ""}</span>\n          </div>\n          <div class="att-se-foot">\n            <span>${record.shiftName ? `กะ ${escHtml(record.shiftName)} ${escHtml(record.shiftStart)}–${escHtml(record.shiftEnd)}${record.shiftLateMinutes > 0 ? ` · สาย ${escHtml(record.shiftLateMinutes)} นาที` : ""} · ` : ""}${escHtml(record.zone || "ไม่ระบุโซน")} · ${escHtml(record.jobType || "ไม่ระบุประเภทงาน")}</span>\n            <b>${attDurationLabel(record)}</b>\n          </div>\n        </div>\n      </article>`;
    }).join("") : `\n    <div class="att-empty-board compact">\n      <div style="font-weight:700">ยังไม่มีประวัติเข้างานวันนี้</div>\n      <div style="font-size:12px;color:var(--muted)">เมื่อพนักงานเช็คอินจาก Mobile จะเห็นเวลาเริ่ม-สิ้นสุดทันที แม้ยังไม่ได้ลากเข้ากลุ่มงาน</div>\n    </div>`;
    list.querySelectorAll(".att-startend-item").forEach((item, index) => {
        const live = records[index] && !records[index].checkOutTime && hasAttPoint(records[index], "live") ? attPoint(records[index], "live") : null;
        if (!live) return;
        const stale = Date.now() - Date.parse(live.time || "") > 10 * 60 * 1000;
        if (attOutsideWorkArea(records[index])) item.querySelector(".att-se-head")?.insertAdjacentHTML("beforeend", `<span class="att-se-badge outside-area">นอกพื้นที่ ~${attAreaDistance(records[index])}</span>`);
        item.querySelector(".att-se-meta")?.insertAdjacentHTML("beforeend", `<span class="att-live-meta ${stale ? "stale" : ""}">● ตำแหน่งล่าสุด ${attLocationAgeLabel(live.time)}${live.accuracyMeters === null ? "" : ` · ±${Math.round(live.accuracyMeters)} ม.`} · <a class="att-gps-link" href="${mapLinkUrl(live.lat, live.lon)}" target="_blank" rel="noopener">เปิดแผนที่</a></span>`);
    });
}

const ROLE_ICON = {
    WH_Staff: "",
    Driver: "",
    WH3_TeamLeader: "",
    Team_Transport: ""
};

const TASK_COLOR = {
    Inbound: "#2563eb",
    Loading: "#7c3aed",
    Pickup: "#16a34a",
    XRay: "#dc2626",
    Transport: "#d97706",
    Other: "#6b7280"
};

function getAssignedGroupForUser(userId) {
    return attDash.taskGroups.find(g => g.status !== "done" && g.assignedUsers.some(u => u.userId === userId));
}

function renderAttStaffList(filter) {
    const list = $("#attStaffList");
    if (!list) return;
    let users = attDash.allUsers;
    const checkedInIds = new Set(attDash.staff.filter(r => !r.checkOutTime).map(r => r.userId));
    if (filter === "checkin") users = users.filter(u => checkedInIds.has(u.id));
    if (filter === "unassigned") users = users.filter(u => checkedInIds.has(u.id) && !getAssignedGroupForUser(u.id));
    const countEl = $("#attStaffCount");
    if (countEl) countEl.textContent = users.length;
    if (!users.length) {
        list.innerHTML = `<div style="text-align:center;padding:32px;color:var(--muted);font-size:13px">ไม่มีพนักงาน</div>`;
        return;
    }
    list.innerHTML = users.map(u => {
        const attRec = attDash.staff.find(r => r.userId === u.id && !r.checkOutTime);
        const isIn = !!attRec;
        const assignedGroup = getAssignedGroupForUser(u.id);
        const initials = (u.name || "?").split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase();
        const photoHtml = attRec?.checkInPhoto ? `<img src="${escHtml(attRec.checkInPhoto)}" class="att-staff-avatar">` : `<div class="att-staff-avatar att-staff-initials">${initials}</div>`;
        return `<div class="att-staff-card ${isIn ? "is-in" : "is-out"}"\n      draggable="${isIn ? "true" : "false"}"\n      data-user-id="${u.id}"\n      data-user-name="${escHtml(u.name)}"\n      ondragstart="onStaffDragStart(event,'${u.id}')"\n      ondragend="onStaffDragEnd(event)">\n      <div class="att-staff-card-left">\n        <div class="att-avatar-wrap">\n          ${photoHtml}\n          <span class="att-status-dot ${isIn ? "dot-in" : "dot-out"}"></span>\n        </div>\n        <div class="att-staff-info">\n          <div class="att-staff-name">${escHtml(u.name)}</div>\n          <div class="att-staff-role">${ROLE_ICON[u.role] || ""} ${String(u.role || "").replace(/^QA_Inspector$/, "QC_Inspector")}</div>\n          ${attRec?.zone ? `<div class="att-staff-zone">${escHtml(attRec.zone)}</div>` : ""}\n        </div>\n      </div>\n      <div class="att-staff-card-right">\n        ${isIn ? assignedGroup ? `<span class="att-task-chip" style="background:${assignedGroup.color}22;color:${assignedGroup.color};border:1px solid ${assignedGroup.color}44">${escHtml(assignedGroup.name.slice(0, 15))}</span>` : `<span class="att-free-chip">ว่าง</span>` : `<span class="att-out-chip">ออกแล้ว/ไม่มา</span>`}\n      </div>\n    </div>`;
    }).join("");
}

function renderAttTaskBoard() {
    const board = $("#attTaskBoard");
    if (!board) return;
    const active = attDash.taskGroups.filter(g => g.status !== "done");
    const done = attDash.taskGroups.filter(g => g.status === "done");
    if (!attDash.taskGroups.length) {
        board.innerHTML = `<div class="att-empty-board">\n      <div style="font-size:40px"></div>\n      <div style="font-weight:700;font-size:15px;margin:8px 0 4px">ยังไม่มีกลุ่มงาน</div>\n      <div style="font-size:12px;color:var(--muted)">กด "+ สร้างกลุ่มงาน" เพื่อเริ่ม<br>แล้วลากพนักงานมาใส่กลุ่ม</div>\n    </div>`;
        return;
    }
    board.innerHTML = [ ...active.map(g => renderTaskGroupCard(g, false)), ...done.map(g => renderTaskGroupCard(g, true)) ].join("");
}

function renderTaskGroupCard(g, isDone) {
    const staffHtml = g.assignedUsers.length ? g.assignedUsers.map(u => `\n        <div class="att-tg-staff">\n          <span class="att-tg-staff-init" style="background:${g.color}33;color:${g.color}">${(u.userName || "?")[0].toUpperCase()}</span>\n          <span class="att-tg-staff-name">${escHtml(u.userName)}</span>\n          ${!isDone ? `<button class="att-tg-remove" onclick="unassignFromTask('${g.id}','${u.userId}')" title="ถอดออก">×</button>` : ""}\n        </div>`).join("") : `<div class="att-tg-empty">ลากพนักงานมาวางที่นี่</div>`;
    const statusLabel = {
        pending: "รอเริ่ม",
        inprogress: "กำลังทำ",
        done: "✓ เสร็จแล้ว"
    }[g.status] || g.status;
    return `<div class="att-task-card ${isDone ? "att-task-done" : ""}"\n    id="tg-${g.id}"\n    data-group-id="${g.id}"\n    ondragover="onTaskDragOver(event)"\n    ondragleave="onTaskDragLeave(event)"\n    ondrop="onTaskDrop(event,'${g.id}')">\n    <div class="att-task-card-header" style="border-left:4px solid ${g.color}">\n      <div>\n        <div class="att-task-name">${escHtml(g.name)}</div>\n        <div class="att-task-meta">\n          ${g.zone ? `<span>${escHtml(g.zone)}</span>` : ""}\n          <span style="color:${TASK_COLOR[g.type] || "#6b7280"}">${escHtml(g.type)}</span>\n          <span class="att-task-status-badge" style="background:${isDone ? "#dcfce7" : g.status === "inprogress" ? "#fef9c3" : "#f3f4f6"};color:${isDone ? "#16a34a" : g.status === "inprogress" ? "#92400e" : "#6b7280"}">${statusLabel}</span>\n        </div>\n      </div>\n      ${!isDone ? `<div class="att-task-btns">\n        <button onclick="completeTask('${g.id}')" class="att-complete-btn" title="งานเสร็จแล้ว">✓ เสร็จ</button>\n        <button onclick="deleteTask('${g.id}')" class="att-delete-btn" title="ลบกลุ่ม"></button>\n      </div>` : `<div style="font-size:11px;color:var(--muted)">${g.completedAt ? formatBangkok(g.completedAt).slice(-5) : ""}</div>`}\n    </div>\n    <div class="att-tg-staff-list">${staffHtml}</div>\n    ${!isDone && g.assignedUsers.length ? `<div class="att-drop-hint">ลากพนักงานมาเพิ่มได้</div>` : ""}\n  </div>`;
}

function onStaffDragStart(e, userId) {
    attDash.draggingUserId = userId;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", userId);
    e.currentTarget.classList.add("att-dragging");
}

function onStaffDragEnd(e) {
    e.currentTarget.classList.remove("att-dragging");
    attDash.draggingUserId = null;
    $$(".att-task-card.drag-over").forEach(el => el.classList.remove("drag-over"));
}

function onTaskDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    e.currentTarget.classList.add("drag-over");
}

function onTaskDragLeave(e) {
    e.currentTarget.classList.remove("drag-over");
}

async function onTaskDrop(e, groupId) {
    e.preventDefault();
    e.currentTarget.classList.remove("drag-over");
    const userId = e.dataTransfer.getData("text/plain") || attDash.draggingUserId;
    if (!userId || !groupId) return;
    try {
        await api("/api/taskgroups/assign", {
            groupId: groupId,
            userId: userId
        });
        await loadAttDashData();
        toast("มอบหมายงานแล้ว ✓");
    } catch (err) {
        toast("เกิดข้อผิดพลาด: " + (err.message || ""));
    }
}

async function unassignFromTask(groupId, userId) {
    try {
        await api("/api/taskgroups/unassign", {
            groupId: groupId,
            userId: userId
        });
        await loadAttDashData();
    } catch (err) {
        toast("Error: " + err.message);
    }
}

async function completeTask(groupId) {
    const user = currentWebUser();
    if (!confirm("ยืนยันว่างานเสร็จสิ้นแล้ว?")) return;
    try {
        await api("/api/taskgroups/complete", {
            groupId: groupId,
            completedBy: user?.name || "Admin"
        });
        await loadAttDashData();
        showAttWebNotif("✓ งานเสร็จแล้ว!", attDash.taskGroups.find(g => g.id === groupId)?.name || "");
        toast("บันทึกเรียบร้อย ✓");
    } catch (err) {
        toast("Error: " + err.message);
    }
}

async function deleteTask(groupId) {
    if (!confirm("ลบกลุ่มงานนี้?")) return;
    try {
        await api("/api/taskgroups/delete", {
            groupId: groupId
        });
        await loadAttDashData();
    } catch (err) {
        toast("Error: " + err.message);
    }
}

function openCreateTaskModal() {
    const m = $("#createTaskModal");
    if (m) m.style.display = "flex";
    const r = $("#createTaskResult");
    if (r) r.textContent = "";
    const n = $("#newTaskName");
    if (n) n.value = "";
}

function closeCreateTaskModal() {
    const m = $("#createTaskModal");
    if (m) m.style.display = "none";
}

function selectTaskColor(btn, color) {
    $$(".att-color-swatch").forEach(s => s.classList.remove("active"));
    btn.classList.add("active");
    const inp = $("#newTaskColor");
    if (inp) inp.value = color;
}

async function submitCreateTask() {
    const name = $("#newTaskName")?.value?.trim();
    if (!name) {
        const r = $("#createTaskResult");
        if (r) {
            r.textContent = "กรุณากรอกชื่องาน";
            r.style.color = "red";
        }
        return;
    }
    const zone = $("#newTaskZone")?.value || "";
    const type = $("#newTaskType")?.value || "Other";
    const color = $("#newTaskColor")?.value || "#2563eb";
    const user = currentWebUser();
    try {
        await api("/api/taskgroups/create", {
            name: name,
            zone: zone,
            type: type,
            color: color,
            createdBy: user?.name || "Admin"
        });
        closeCreateTaskModal();
        await loadAttDashData();
        toast("สร้างกลุ่มงานแล้ว ✓");
    } catch (err) {
        const r = $("#createTaskResult");
        if (r) {
            r.textContent = "Error: " + err.message;
            r.style.color = "red";
        }
    }
}

function filterAttStaff(btn, filter) {
    $$(".att-filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderAttStaffList(filter);
}

function updateNotifBtn() {
    const btn = $("#attNotifBtn");
    if (!btn) return;
    if (!("Notification" in window)) {
        btn.textContent = "ไม่รองรับ";
        btn.disabled = true;
        return;
    }
    if (Notification.permission === "granted") {
        btn.textContent = "รับการแจ้งเตือนแล้ว";
        btn.style.background = "#dcfce7";
        btn.style.color = "#16a34a";
    } else if (Notification.permission === "denied") {
        btn.textContent = "ถูกบล็อก";
        btn.disabled = true;
    }
}

async function requestAttNotifPermission() {
    if (!("Notification" in window)) return toast("เบราว์เซอร์ไม่รองรับ");
    const result = await Notification.requestPermission();
    updateNotifBtn();
    if (result === "granted") {
        toast("✓ เปิดการแจ้งเตือนแล้ว — แจ้งเตือนนอกแอพได้ทันที");
        attDash.notifSince = (new Date).toISOString();
    } else {
        toast("⚠ ไม่ได้รับอนุญาต — ตรวจสอบการตั้งค่า Chrome");
    }
}

function startNotifPoller() {
    if (attDash.notifTimer) clearInterval(attDash.notifTimer);
    if (!attDash.notifSince) attDash.notifSince = (new Date).toISOString();
    attDash.notifTimer = setInterval(pollAttNotifs, 3e4);
}

async function pollAttNotifs() {
    if (Notification.permission !== "granted") return;
    const user = currentWebUser();
    if (!user) return;
    try {
        const res = await api("/api/notifications/poll?role=" + encodeURIComponent(user.role) + "&since=" + encodeURIComponent(attDash.notifSince || ""), null, "GET");
        const notifs = res.notifications || [];
        if (!notifs.length) return;
        attDash.notifSince = (new Date).toISOString();
        await api("/api/notifications/mark-read", {
            ids: notifs.map(n => n.id)
        });
        notifs.forEach(n => showAttWebNotif(n.title, n.body));
    } catch (e) {}
}

function showAttWebNotif(title, body) {
    if (Notification.permission !== "granted") return;
    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then(reg => {
            reg.showNotification(title, {
                body: body,
                icon: "/icon-192.png",
                badge: "/icon-192.png",
                tag: "scd-attendance-" + Date.now(),
                requireInteraction: false,
                data: {
                    url: window.location.href
                }
            });
        });
    } else {
        new Notification(title, {
            body: body
        });
    }
}


/* ════════════════ งานบริการรายวัน / เตรียมวางบิล ════════════════ */
var svcFilter = { from: "", to: "", type: "", customer: "" };
var svcData = { records: [], summary: null, rates: null };
var svcFormType = "inspect";

function svcMonthRange() {
    var now = new Date();
    var first = new Date(now.getFullYear(), now.getMonth(), 1);
    var last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    var fmt = function (d) { return d.toISOString().slice(0, 10); };
    return { from: fmt(first), to: fmt(last) };
}

async function renderServiceBilling() {
    var box = $("#view-service");
    if (!box) return;
    if (!svcFilter.from) { var r = svcMonthRange(); svcFilter.from = r.from; svcFilter.to = r.to; }
    box.innerHTML = '<div class="card"><div class="loading-state"><span class="loading-dot"></span>กำลังโหลดข้อมูลงานบริการ...</div></div>';
    try {
        var res = await fetch(API_BASE + "/api/service/list", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(svcFilter)
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "โหลดข้อมูลไม่สำเร็จ");
        svcData = data;
        box.innerHTML = svcHtml(data);
        if (window.lucide) { try { lucide.createIcons(); } catch (e) {} }
    } catch (err) {
        box.innerHTML = '<div class="card"><div class="empty-state">โหลดข้อมูลไม่สำเร็จ: ' + safeHtml(err.message) + '</div></div>';
    }
}

function svcMoney(v) { return Number(v || 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function svcHtml(data) {
    var s = data.summary || { byCustomer: [], byDay: [], byType: {}, total: 0, count: 0 };
    var rates = data.rates || {};
    var typeTabs = [ [ "inspect", "เปิดตรวจ" ], [ "wrapping", "Wrapping" ], [ "stock", "พาเลทค้างคลัง" ], [ "load", "งานโหลด" ] ];

    var kpis = '<div class="svc-kpis">' +
        '<div class="svc-kpi"><b>' + svcMoney(s.byType.inspect) + '</b><em>เปิดตรวจ</em></div>' +
        '<div class="svc-kpi"><b>' + svcMoney(s.byType.wrapping) + '</b><em>Wrapping</em></div>' +
        '<div class="svc-kpi"><b>' + svcMoney(s.byType.stock) + '</b><em>พาเลทค้างคลัง</em></div>' +
        '<div class="svc-kpi"><b>' + svcMoney(s.byType.load) + '</b><em>งานโหลด</em></div>' +
        '<div class="svc-kpi total"><b>' + svcMoney(s.total) + '</b><em>รวมทั้งช่วง (' + s.count + ' รายการ)</em></div></div>';

    var filters = '<div class="card svc-filter"><div class="section-head"><h2>ช่วงข้อมูล</h2></div>' +
        '<div class="svc-filter-row">' +
        '<label>ตั้งแต่<input type="date" id="svcFrom" value="' + safeHtml(svcFilter.from) + '"></label>' +
        '<label>ถึง<input type="date" id="svcTo" value="' + safeHtml(svcFilter.to) + '"></label>' +
        '<label>ประเภทงาน<select id="svcType"><option value="">ทั้งหมด</option>' +
        typeTabs.map(function (t) { return '<option value="' + t[0] + '"' + (svcFilter.type === t[0] ? " selected" : "") + '>' + t[1] + '</option>'; }).join("") +
        '</select></label>' +
        '<label>ลูกค้า<input type="text" id="svcCustomer" placeholder="พิมพ์บางส่วนได้" value="' + safeHtml(svcFilter.customer) + '"></label>' +
        '<button type="button" class="primary" onclick="svcApplyFilter()">ดูข้อมูล</button>' +
        '<button type="button" onclick="svcExportExcel()">ส่งออก Excel</button>' +
        '<button type="button" onclick="svcOpenRates()">ตารางเรท</button>' +
        '<button type="button" onclick="svcSendToBilling()">ส่งเข้าใบแจ้งหนี้</button>' +
        '</div></div>';

    var form = '<div class="card svc-form"><div class="section-head"><h2>บันทึกงานวันนี้</h2>' +
        '<span class="svc-hint">เลือกประเภทงาน กรอกจำนวน ระบบคูณเรทให้อัตโนมัติ</span></div>' +
        '<div class="svc-tabs">' + typeTabs.map(function (t) {
            return '<button type="button" class="svc-tab' + (svcFormType === t[0] ? " active" : "") + '" onclick="svcSetType(\'' + t[0] + '\')">' + t[1] + '</button>';
        }).join("") + '</div>' + svcFormFields(rates) + '</div>';

    var rows = (data.records || []).slice(0, 200);
    var table = '<div class="card"><div class="section-head"><h2>รายการที่บันทึกไว้</h2>' +
        '<span class="svc-hint">แสดง ' + rows.length + ' จาก ' + (data.records || []).length + ' รายการ</span></div>' +
        '<div class="svc-table"><div class="svc-tr svc-th"><span>วันที่</span><span>ประเภท</span><span>House / MAWB</span>' +
        '<span>ลูกค้า</span><span>รายละเอียด</span><span>ยอดเงิน</span><span></span></div>' +
        (rows.length ? rows.map(svcRowHtml).join("") : '<div class="empty-state">ยังไม่มีรายการในช่วงนี้</div>') +
        '</div></div>';

    var byCust = '<div class="card"><div class="section-head"><h2>สรุปรายลูกค้า</h2></div>' +
        '<div class="svc-table"><div class="svc-tr svc-th svc-sum"><span>ลูกค้า</span><span>เปิดตรวจ</span><span>Wrapping</span>' +
        '<span>พาเลท</span><span>โหลด</span><span>รวม</span></div>' +
        (s.byCustomer.length ? s.byCustomer.map(function (c) {
            return '<div class="svc-tr svc-sum"><span><b>' + safeHtml(c.customerName) + '</b></span><span>' + svcMoney(c.inspect) + '</span>' +
                '<span>' + svcMoney(c.wrapping) + '</span><span>' + svcMoney(c.stock) + '</span><span>' + svcMoney(c.load) + '</span>' +
                '<span class="svc-strong">' + svcMoney(c.total) + '</span></div>';
        }).join("") : '<div class="empty-state">ยังไม่มีข้อมูล</div>') + '</div></div>';

    return kpis + filters + form + byCust + table;
}

function svcRowHtml(r) {
    var detail = "";
    if (r.type === "inspect") detail = "OPEN " + (r.openQty || 0) + " · STRAP " + (r.strapQty || 0) + " · WRAP " + (r.wrapQty || 0) + " · CABLE " + (r.cableQty || 0);
    if (r.type === "wrapping") detail = (r.qty || 0) + " " + (r.unit || "หน่วย");
    if (r.type === "stock") detail = (r.qty || 0) + " พาเลท · " + (r.palletSize || "");
    if (r.type === "load") detail = (r.weightKg || 0) + " กก. · " + (r.station || "");
    return '<div class="svc-tr"><span>' + safeHtml(r.date) + '</span><span><i class="svc-dot ' + r.type + '"></i>' + safeHtml(r.typeLabel) + '</span>' +
        '<span>' + safeHtml(r.houseNumber || "-") + '<em>' + safeHtml(r.mawbNumber || "") + '</em></span>' +
        '<span>' + safeHtml(r.customerName || "-") + '</span><span>' + safeHtml(detail) + '</span>' +
        '<span class="svc-strong">' + svcMoney(r.amount) + '</span>' +
        '<span><button type="button" class="svc-del" onclick="svcRemove(\'' + safeHtml(r.id) + '\')">ลบ</button></span></div>';
}

function svcFormFields(rates) {
    var today = new Date().toISOString().slice(0, 10);
    var common = '<label>วันที่<input type="date" id="svcFDate" data-required value="' + today + '"></label>' +
        '<label>House (ใบงาน)<input type="text" id="svcFHouse" list="svcJobList" placeholder="พิมพ์หรือเลือกจากใบงาน" onchange="svcFillFromJob()"></label>' +
        '<label>ลูกค้า<input type="text" id="svcFCustomer" placeholder="เติมอัตโนมัติจากใบงาน"></label>';
    var jobs = svcJobPool().slice(0, 400);
    var datalist = '<datalist id="svcJobList">' + jobs.map(function (j) {
        return '<option value="' + safeHtml(j.houseNumber) + '">' + safeHtml(j.customerName || "") + '</option>';
    }).join("") + '</datalist>';

    var fields = "";
    if (svcFormType === "inspect") {
        fields = '<label>OPEN (ชิ้น)<input type="number" min="0" id="svcFOpen" value="0"></label>' +
            '<label>STRAP (ชิ้น)<input type="number" min="0" id="svcFStrap" value="0"></label>' +
            '<label>WRAP (ชิ้น)<input type="number" min="0" id="svcFWrap" value="0"></label>' +
            '<label>STEEL CABLE (ชิ้น)<input type="number" min="0" id="svcFCable" value="0"></label>' +
            '<span class="svc-rate">เรท: OPEN ' + rates.open + ' · STRAP ' + rates.strap + ' · WRAP ' + rates.wrap + ' · CABLE ' + rates.cable + '</span>';
    } else if (svcFormType === "wrapping") {
        fields = '<label>จำนวน<input type="number" min="0" id="svcFQty" value="1"></label>' +
            '<label>หน่วย<select id="svcFUnit"><option>PLT</option><option>W/CS</option><option>CTN</option></select></label>' +
            '<span class="svc-rate">เรท: ' + rates.wrappingUnit + " บาท/หน่วย" + '</span>';
    } else if (svcFormType === "stock") {
        fields = '<label>จำนวนพาเลท<input type="number" min="0" id="svcFQty" value="1"></label>' +
            '<label>ขนาดพาเลท<select id="svcFPallet" data-required><option value="120*100">120*100</option><option value="120*80">120*80</option></select></label>' +
            '<span class="svc-rate">เรท: 120*100 = ' + rates.pallet120x100 + ' · 120*80 = ' + rates.pallet120x80 + ' บาท/ใบ</span>';
    } else {
        fields = '<label>สถานี<select id="svcFStation" data-required><option>BFS</option><option>TG</option><option>INTER</option></select></label>' +
            '<label>น้ำหนัก (กก.)<input type="number" min="0" step="0.01" id="svcFWeight" value="0"></label>' +
            '<span class="svc-rate">เรท: BFS ' + rates.loadBFS + ' · TG ' + rates.loadTG + ' · INTER ' + rates.loadINTER + ' บาท/กก.</span>';
    }
    return '<div class="svc-form-grid">' + common + fields +
        '<button type="button" class="primary svc-save" onclick="svcSaveRecord()">บันทึกรายการ</button></div>' + datalist;
}

function svcConfirm(message) { return window.confirm(message); }

function svcSetType(type) { svcFormType = type; renderServiceBilling(); }

function svcJobPool() {
    // ใบงานอยู่ใน state.dashboard.jobs ไม่ใช่ state.jobs
    return (state.dashboard && state.dashboard.jobs) || state.jobs || [];
}

function svcFillFromJob() {
    var house = ($("#svcFHouse") || {}).value || "";
    var job = svcJobPool().find(function (j) { return j.houseNumber === house; });
    if (job && $("#svcFCustomer")) $("#svcFCustomer").value = job.customerName || "";
}

function svcApplyFilter() {
    svcFilter.from = ($("#svcFrom") || {}).value || "";
    svcFilter.to = ($("#svcTo") || {}).value || "";
    svcFilter.type = ($("#svcType") || {}).value || "";
    svcFilter.customer = ($("#svcCustomer") || {}).value || "";
    renderServiceBilling();
}

function svcFieldError(id, message) {
    var el = $("#" + id);
    if (!el) return;
    var holder = el.closest("label") || el.parentElement;
    if (!holder) return;
    var old = holder.querySelector(".field-error");
    if (old) old.remove();
    if (!message) { el.classList.remove("has-error"); return; }
    el.classList.add("has-error");
    var span = document.createElement("span");
    span.className = "field-error";
    span.textContent = message;
    holder.appendChild(span);
    el.focus();
}

function svcClearFieldErrors() {
    document.querySelectorAll("#view-service .field-error").forEach(function (e) { e.remove(); });
    document.querySelectorAll("#view-service .has-error").forEach(function (e) { e.classList.remove("has-error"); });
}

async function svcSaveRecord() {
    var val = function (id) { var el = $("#" + id); return el ? el.value : ""; };
    svcClearFieldErrors();
    // ตรวจก่อนส่ง แล้วชี้ไปที่ช่องที่ผิดโดยตรง
    if (!val("svcFDate")) return svcFieldError("svcFDate", "กรุณาเลือกวันที่");
    if (svcFormType === "load" && !val("svcFStation")) return svcFieldError("svcFStation", "กรุณาเลือกสถานี");
    if (svcFormType === "stock" && !val("svcFPallet")) return svcFieldError("svcFPallet", "กรุณาเลือกขนาดพาเลท");
    if (svcFormType === "inspect") {
        var sum = [ "svcFOpen", "svcFStrap", "svcFWrap", "svcFCable" ].reduce(function (s, id) { return s + (Number(val(id)) || 0); }, 0);
        if (!sum) return svcFieldError("svcFOpen", "กรอกจำนวนอย่างน้อย 1 ช่อง");
    }
    if (svcFormType === "wrapping" && !(Number(val("svcFQty")) > 0)) return svcFieldError("svcFQty", "กรอกจำนวนให้มากกว่า 0");
    if (svcFormType === "stock" && !(Number(val("svcFQty")) > 0)) return svcFieldError("svcFQty", "กรอกจำนวนพาเลทให้มากกว่า 0");
    if (svcFormType === "load" && !(Number(val("svcFWeight")) > 0)) return svcFieldError("svcFWeight", "กรอกน้ำหนักให้มากกว่า 0");
    var body = {
        type: svcFormType,
        date: val("svcFDate"),
        houseNumber: val("svcFHouse"),
        customerName: val("svcFCustomer"),
        openQty: val("svcFOpen"), strapQty: val("svcFStrap"), wrapQty: val("svcFWrap"), cableQty: val("svcFCable"),
        qty: val("svcFQty"), unit: val("svcFUnit"), palletSize: val("svcFPallet"),
        station: val("svcFStation"), weightKg: val("svcFWeight"),
        actor: (currentWebUser() || {}).name || "", role: (currentWebUser() || {}).role || ""
    };
    try {
        var res = await fetch(API_BASE + "/api/service/record", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
        toast("บันทึกแล้ว " + svcMoney(data.record.amount) + " บาท");
        renderServiceBilling();
    } catch (err) { toast(err.message || "บันทึกไม่สำเร็จ"); }
}

async function svcRemove(id) {
    if (!svcConfirm("ลบรายการนี้? ยอดในสรุปวางบิลจะถูกหักออกทันที")) return;
    try {
        var res = await fetch(API_BASE + "/api/service/remove", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: id, actor: (currentWebUser() || {}).name || "" })
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "ลบไม่สำเร็จ");
        toast("ลบแล้ว");
        renderServiceBilling();
    } catch (err) { toast(err.message || "ลบไม่สำเร็จ"); }
}

async function svcSendToBilling() {
    if (!svcConfirm("ส่งเข้าใบแจ้งหนี้? ระบบจะรวมยอดตามลูกค้าและสร้างใบแจ้งหนี้ฉบับร่าง")) return;
    try {
        var body = Object.assign({}, svcFilter, {
            actor: (currentWebUser() || {}).name || "",
            role: (currentWebUser() || {}).role || ""
        });
        var res = await fetch(API_BASE + "/api/service/to-billing", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "ส่งไม่สำเร็จ");
        toast("สร้างใบแจ้งหนี้ " + data.bills.length + " ใบ รวม " + svcMoney(data.summary.total) + " บาท");
        renderServiceBilling();
    } catch (err) { toast(err.message || "ส่งไม่สำเร็จ"); }
}

function svcExportExcel() {
    var rows = svcData.records || [];
    if (!rows.length) return toast("ไม่มีข้อมูลให้ส่งออก");
    var s = svcData.summary;
    var head = [ "วันที่", "ประเภทงาน", "House", "MAWB", "ลูกค้า", "ปลายทาง", "รายละเอียด", "ยอดเงิน (บาท)" ];
    var detailOf = function (r) {
        if (r.type === "inspect") return "OPEN " + r.openQty + " / STRAP " + r.strapQty + " / WRAP " + r.wrapQty + " / CABLE " + r.cableQty;
        if (r.type === "wrapping") return r.qty + " " + (r.unit || "");
        if (r.type === "stock") return r.qty + " พาเลท " + (r.palletSize || "");
        return r.weightKg + " กก. " + (r.station || "");
    };
    var title = "สรุปเตรียมวางบิล " + (svcFilter.from || "") + " ถึง " + (svcFilter.to || "");
    var tbl = '<table border="1"><tr><td colspan="8">' + title + '</td></tr><tr>' +
        head.map(function (h) { return "<th>" + safeHtml(h) + "</th>"; }).join("") + "</tr>" +
        rows.map(function (r) {
            return "<tr><td>" + r.date + "</td><td>" + r.typeLabel + "</td><td>" + (r.houseNumber || "") + "</td><td>" +
                (r.mawbNumber || "") + "</td><td>" + (r.customerName || "") + "</td><td>" + (r.destination || "") +
                "</td><td>" + detailOf(r) + "</td><td>" + r.amount + "</td></tr>";
        }).join("") +
        '<tr><td colspan="7"><b>รวมทั้งช่วง</b></td><td><b>' + s.total + "</b></td></tr>" +
        '<tr><td colspan="8"></td></tr><tr><td colspan="8"><b>สรุปรายลูกค้า</b></td></tr>' +
        "<tr><th>ลูกค้า</th><th>เปิดตรวจ</th><th>Wrapping</th><th>พาเลทค้างคลัง</th><th>งานโหลด</th><th colspan=\"3\">รวม</th></tr>" +
        s.byCustomer.map(function (c) {
            return "<tr><td>" + c.customerName + "</td><td>" + c.inspect + "</td><td>" + c.wrapping + "</td><td>" +
                c.stock + "</td><td>" + c.load + '</td><td colspan="3">' + c.total + "</td></tr>";
        }).join("") + "</table>";
    var blob = new Blob([ "﻿<html><head><meta charset='utf-8'></head><body>" + tbl + "</body></html>" ],
        { type: "application/vnd.ms-excel;charset=utf-8" });
    hrDownload(blob, "เตรียมวางบิล-" + (svcFilter.from || "") + ".xls");
}

async function svcOpenRates() {
    var rates = svcData.rates || {};
    var fields = [
        [ "open", "เปิดตรวจ OPEN (บาท/ชิ้น)" ], [ "strap", "STRAP (บาท/ชิ้น)" ],
        [ "wrap", "WRAP (บาท/ชิ้น)" ], [ "cable", "STEEL CABLE (บาท/ชิ้น)" ],
        [ "wrappingUnit", "Wrapping (บาท/หน่วย)" ],
        [ "pallet120x100", "พาเลท 120*100 (บาท/ใบ)" ], [ "pallet120x80", "พาเลท 120*80 (บาท/ใบ)" ],
        [ "loadBFS", "โหลด BFS (บาท/กก.)" ], [ "loadTG", "โหลด TG (บาท/กก.)" ], [ "loadINTER", "โหลด INTER (บาท/กก.)" ]
    ];
    var box = $("#view-service");
    box.insertAdjacentHTML("afterbegin", '<div class="card svc-rate-editor" id="svcRateEditor">' +
        '<div class="section-head"><h2>ตารางเรทค่าบริการ</h2><span class="svc-hint">แก้แล้วกดบันทึก ระบบจะใช้เรทใหม่กับรายการที่บันทึกหลังจากนี้</span></div>' +
        '<div class="svc-form-grid">' + fields.map(function (f) {
            return '<label>' + f[1] + '<input type="number" step="0.01" min="0" id="svcRate_' + f[0] + '" value="' + (rates[f[0]] || 0) + '"></label>';
        }).join("") +
        '<button type="button" class="primary" onclick="svcSaveRates()">บันทึกเรท</button>' +
        '<button type="button" onclick="document.getElementById(\'svcRateEditor\').remove()">ปิด</button></div></div>');
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function svcSaveRates() {
    var keys = [ "open", "strap", "wrap", "cable", "wrappingUnit", "pallet120x100", "pallet120x80", "loadBFS", "loadTG", "loadINTER" ];
    var rates = {};
    keys.forEach(function (k) { var el = $("#svcRate_" + k); if (el) rates[k] = el.value; });
    try {
        var res = await fetch(API_BASE + "/api/service/rates", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "save", rates: rates,
                actor: (currentWebUser() || {}).name || "",
                role: (currentWebUser() || {}).role || "" })
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "บันทึกเรทไม่สำเร็จ");
        toast("บันทึกเรทใหม่แล้ว");
        renderServiceBilling();
    } catch (err) { toast(err.message || "บันทึกเรทไม่สำเร็จ"); }
}


/* ══════════ ปิดงานค้างเป็นชุด (Admin / ผู้บริหาร) ══════════ */
async function closeStaleJobs() {
    var user = currentWebUser();
    if (!user) return toast("กรุณาเข้าสู่ระบบใหม่");
    var jobs = (state.dashboard && state.dashboard.jobs || []).filter(orderIsStale);
    if (!jobs.length) return toast("ไม่มีงานค้างให้ปิด");
    var answer = await scdPrompt({
        title: "ปิดงานค้างทั้งหมด",
        note: "งานที่ค้างเกินจำนวนวันที่กำหนดและยังไม่เริ่มทำ จะถูกเปลี่ยนเป็นสถานะ ยกเลิก พร้อมล้างแจ้งเตือนของงานนั้น",
        label: "ปิดงานที่ค้างเกินกี่วัน",
        value: String(orderStaleDays),
        type: "number",
        okText: "ปิดงานค้าง"
    });
    if (answer === null) return;
    var days = Math.max(1, Number(answer) || orderStaleDays);
    var supervisorConfirmed = user.role === "Admin";
    if (!supervisorConfirmed) {
        var leadWord = await scdPrompt({
            title: "ยืนยันจากหัวหน้า",
            note: "การยกเลิกงานค้างต้องได้รับการยืนยันจากหัวหน้า ยกเว้นผู้ดูแลระบบ",
            label: "พิมพ์ APPROVED เมื่อหัวหน้ายืนยันแล้ว",
            okText: "ดำเนินการต่อ"
        });
        if (leadWord !== "APPROVED") return toast("ยกเลิก — ยังไม่ได้ยืนยันจากหัวหน้า");
        supervisorConfirmed = true;
    }
    try {
        var res = await fetch(apiUrl("/api/admin/close-stale-jobs"), {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user.id, days: days, supervisorConfirmed: supervisorConfirmed })
        });
        var data = await res.json();
        if (!res.ok) throw new Error(data.error || "ปิดงานค้างไม่สำเร็จ");
        toast("ปิดงานค้างแล้ว " + data.closed + " ใบ");
        await refresh();
        renderAll();
    } catch (err) { toast(err.message || "ปิดงานค้างไม่สำเร็จ"); }
}


/* ══════════ แถบเตือนเมื่อข้อมูลยังไม่ถูกซิงก์ขึ้นฐานข้อมูลกลาง ══════════ */
// A one-off timeout is retried by the server within 60 s and needs no one's attention:
// warn only once sync has been failing for 3 minutes. An older server without
// failingForMs keeps the old behaviour (warn at once).
const DB_SYNC_WARN_AFTER_MS = 3 * 60 * 1000;
function dbSyncShouldWarn(sync) {
    if (!sync || sync.ok !== false) return false;
    return typeof sync.failingForMs !== "number" || sync.failingForMs >= DB_SYNC_WARN_AFTER_MS;
}

async function dbSyncBanner() {
    try {
        const res = await fetch(apiUrl("/api/admin/db-health"), { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const sync = data.sync || {};
        let bar = document.getElementById("dbSyncBar");
        if (!dbSyncShouldWarn(sync)) { if (bar) bar.remove(); return; }
        if (!bar) {
            bar = document.createElement("div");
            bar.id = "dbSyncBar";
            bar.className = "db-sync-bar";
            document.body.appendChild(bar);
        }
        const role = (currentWebUser() || {}).role || "";
        const canRetry = [ "Admin", "Executive" ].includes(role);
        bar.innerHTML = '<b>ข้อมูลยังไม่ได้ซิงก์ขึ้นฐานข้อมูลกลาง</b>' +
            '<span>' + safeHtml(sync.hint || "ระบบยังใช้งานได้ตามปกติ ข้อมูลถูกเก็บไว้แล้วและจะซิงก์ให้อัตโนมัติเมื่อเชื่อมต่อได้") + '</span>' +
            (canRetry ? '<button type="button" onclick="dbRetrySync()">ลองซิงก์ใหม่</button>' : "") +
            '<button type="button" class="ghost" onclick="document.getElementById(\'dbSyncBar\').remove()">ปิด</button>';
    } catch (e) {}
}

async function dbRetrySync() {
    const user = currentWebUser();
    if (!user) return;
    try {
        const res = await fetch(apiUrl("/api/admin/db-retry-sync"), {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user.id })
        });
        const data = await res.json();
        if (data.sync && data.sync.ok) {
            toast("ซิงก์ข้อมูลขึ้นฐานข้อมูลกลางสำเร็จแล้ว");
            document.getElementById("dbSyncBar")?.remove();
        } else {
            toast(data.sync?.hint || data.error || "ยังซิงก์ไม่สำเร็จ");
        }
    } catch (e) { toast("ยังซิงก์ไม่สำเร็จ"); }
}

setInterval(dbSyncBanner, 60000);
setTimeout(dbSyncBanner, 4000);


/* ══════════ ปุ่มเข้าด่วน: เปิดเฉพาะโหมดทดสอบ (?demo=1) ══════════ */
function initQuickStartVisibility() {
    var wrap = document.getElementById("quickStartWrap");
    if (!wrap) return;
    var params = new URLSearchParams(location.search);
    var demo = params.get("demo") === "1" || localStorage.getItem("scdDemoLogin") === "1";
    if (params.get("demo") === "1") localStorage.setItem("scdDemoLogin", "1");
    if (params.get("demo") === "0") { localStorage.removeItem("scdDemoLogin"); demo = false; }
    wrap.hidden = !demo;
}
function initDemoMenuVisibility() {
    var nav = document.getElementById("navFleetDemo");
    if (!nav) return;
    nav.hidden = localStorage.getItem("scdDemoLogin") !== "1" &&
        new URLSearchParams(location.search).get("demo") !== "1";
}
document.addEventListener("DOMContentLoaded", function () {
    initQuickStartVisibility();
    initDemoMenuVisibility();
});

/* ══════════ โซนคลัง: ลบโซน / ลบ overlay / ตั้งค่าความจุ ══════════ */
async function deleteWhZone(zoneId) {
    var zone = (whMapState.zones || []).find(function (z) { return z.id === zoneId; });
    if (!zone) return toast("ไม่พบโซนนี้");
    var answer = await scdPrompt({
        title: "ลบโซน " + (zone.name || zoneId),
        note: "ช่องเก็บของทั้งหมดในโซนนี้จะถูกลบไปด้วย และลบแล้วย้อนกลับไม่ได้",
        label: 'พิมพ์คำว่า ลบ เพื่อยืนยัน',
        okText: "ลบโซน"
    });
    if (answer === null) return;
    if (String(answer).trim() !== "ลบ") return toast("ยกเลิก — ไม่ได้ลบโซน");
    try {
        await api("/api/warehouse/zone/delete", { zoneId: zoneId });
        toast("ลบโซน " + (zone.name || "") + " แล้ว");
        await renderWarehouseMap();
    } catch (err) {
        // เซิร์ฟเวอร์จะปฏิเสธถ้ายังมีสินค้าอยู่ในโซน — แสดงเหตุผลให้ผู้ใช้เห็น
        toast(err.message || "ลบโซนไม่สำเร็จ", "error");
    }
}

async function deleteWhOverlay(overlayId) {
    var ov = (whMapState.overlays || []).find(function (o) { return o.id === overlayId; });
    if (!ov) return toast("ไม่พบรายการนี้");
    var answer = await scdPrompt({
        title: "ลบ " + (ov.label || "องค์ประกอบ"),
        note: "ลบออกจากผังคลัง (ไม่กระทบสินค้าที่เก็บอยู่)",
        label: 'พิมพ์คำว่า ลบ เพื่อยืนยัน',
        okText: "ลบ"
    });
    if (answer === null) return;
    if (String(answer).trim() !== "ลบ") return toast("ยกเลิก — ไม่ได้ลบ");
    try {
        await api("/api/warehouse/overlay/delete", { overlayId: overlayId, by: (currentWebUser() || {}).name || "admin" });
        toast("ลบแล้ว");
        await renderWarehouseMap();
    } catch (err) { toast(err.message || "ลบไม่สำเร็จ", "error"); }
}

async function openZoneCapTable() {
    var box = document.getElementById("view-wh-status") || document.querySelector(".page.active");
    if (!box) return;
    var old = document.getElementById("zoneCapModal");
    if (old) old.remove();
    var rows = "";
    try {
        var data = await fetch(apiUrl("/api/warehouse/zones/capacity"), { cache: "no-store" }).then(function (r) { return r.json(); });
        var zones = data.zones || data || [];
        rows = (Array.isArray(zones) ? zones : []).map(function (z) {
            return '<div class="zct-row"><b>' + safeHtml(z.name || z.zoneName || z.id) + '</b>' +
                '<label>พาเลทสูงสุด<input type="number" min="0" class="zct-input" data-zone="' + safeHtml(z.id || z.zoneId) + '" data-field="maxPallets" value="' + (z.maxPallets || 0) + '"></label>' +
                '<label>กล่องสูงสุด<input type="number" min="0" class="zct-input" data-zone="' + safeHtml(z.id || z.zoneId) + '" data-field="maxBoxes" value="' + (z.maxBoxes || 0) + '"></label>' +
                '<span class="zct-used">ใช้อยู่ ' + (z.usedPallets || 0) + ' พาเลท · ' + (z.usedBoxes || 0) + ' กล่อง</span></div>';
        }).join("");
    } catch (err) {
        rows = '<div class="empty-state">โหลดข้อมูลความจุไม่สำเร็จ ลองกดรีเฟรชแล้วเปิดใหม่อีกครั้ง</div>';
    }
    var modal = document.createElement("div");
    modal.id = "zoneCapModal";
    modal.className = "scd-ask";
    modal.innerHTML = '<div class="scd-ask-box zct-box" role="dialog" aria-modal="true" aria-label="ตั้งค่าความจุโซน">' +
        '<div class="scd-ask-h"><b>ตั้งค่าความจุโซน</b><span>กำหนดเพดานพาเลทและกล่องของแต่ละโซน เพื่อให้ระบบเตือนเมื่อใกล้เต็ม</span></div>' +
        '<div class="zct-list">' + (rows || '<div class="empty-state">ยังไม่มีโซนในผังคลัง — สร้างโซนในหน้าแผนที่คลังก่อน</div>') + '</div>' +
        '<div class="scd-ask-a"><button type="button" class="scd-ask-cancel">ปิด</button>' +
        '<button type="button" class="scd-ask-ok primary" id="zctSave">บันทึกความจุ</button></div></div>';
    document.body.appendChild(modal);
    modal.querySelector(".scd-ask-cancel").onclick = function () { modal.remove(); };
    modal.onclick = function (e) { if (e.target === modal) modal.remove(); };
    document.addEventListener("keydown", function esc(e) {
        if (e.key === "Escape") { modal.remove(); document.removeEventListener("keydown", esc); }
    });
    modal.querySelector("#zctSave").onclick = async function () {
        var byZone = {};
        modal.querySelectorAll(".zct-input").forEach(function (el) {
            var id = el.dataset.zone;
            byZone[id] = byZone[id] || { zoneId: id };
            byZone[id][el.dataset.field] = Number(el.value) || 0;
        });
        try {
            for (var id in byZone) {
                await api("/api/warehouse/zone/update", {
                    zoneId: id,
                    maxPallets: byZone[id].maxPallets,
                    maxBoxes: byZone[id].maxBoxes
                });
            }
            toast("บันทึกความจุโซนแล้ว");
            modal.remove();
            if (typeof renderWarehouseStatus === "function") renderWarehouseStatus();
        } catch (err) { toast(err.message || "บันทึกไม่สำเร็จ", "error"); }
    };
}


/* ══════════ การเข้าถึง: ทำให้คีย์บอร์ดใช้งานได้ทั้งระบบ ══════════ */
var A11Y_ICON_LABELS = {
    "refresh-cw": "รีเฟรช", "search": "ค้นหา", "x": "ปิด", "plus": "เพิ่ม",
    "trash-2": "ลบ", "pencil": "แก้ไข", "download": "ดาวน์โหลด", "upload": "อัปโหลด",
    "printer": "พิมพ์", "bell": "การแจ้งเตือน", "menu": "เมนู", "chevron-left": "ก่อนหน้า",
    "chevron-right": "ถัดไป", "chevron-down": "ขยาย", "filter": "ตัวกรอง", "settings": "ตั้งค่า",
    "eye": "ดูรายละเอียด", "map": "แผนที่", "calendar": "ปฏิทิน", "user": "ผู้ใช้"
};

function enhanceAccessibility(root) {
    var scope = root || document;
    // แถว/การ์ดที่คลิกได้แต่ไม่ใช่ปุ่ม — ให้กด Tab ถึงและกด Enter/Space ได้
    scope.querySelectorAll("[onclick]").forEach(function (el) {
        var tag = el.tagName;
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
        if (el.hasAttribute("data-a11y-ready")) return;
        el.setAttribute("data-a11y-ready", "1");
        if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
        if (!el.hasAttribute("role")) el.setAttribute("role", "button");
        el.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
                e.preventDefault();
                el.click();
            }
        });
    });
    // ปุ่มที่มีแต่ไอคอน — ตั้งชื่อให้โปรแกรมอ่านหน้าจอ
    scope.querySelectorAll("button").forEach(function (b) {
        if (b.hasAttribute("aria-label") || (b.textContent || "").trim()) return;
        var icon = b.querySelector("[data-lucide]");
        var name = icon ? icon.getAttribute("data-lucide") : "";
        var label = A11Y_ICON_LABELS[name] || b.getAttribute("title") || "ปุ่มคำสั่ง";
        b.setAttribute("aria-label", label);
    });
}

// เรียกซ้ำหลังหน้าใหม่ถูกวาด (ระบบวาด DOM ใหม่ตลอดเวลา)
(function watchForNewContent() {
    var pending = null;
    var observer = new MutationObserver(function () {
        if (pending) return;
        pending = setTimeout(function () {
            pending = null;
            try { enhanceAccessibility(document.querySelector(".page.active") || document); } catch (e) {}
        }, 400);
    });
    document.addEventListener("DOMContentLoaded", function () {
        enhanceAccessibility(document);
        var host = document.querySelector(".workspace") || document.body;
        observer.observe(host, { childList: true, subtree: true });
    });
})();


// ---------------------------------------------------------------------------
// Shared popup behaviour for every .modal-backdrop (opened by adding .show or
// setting style.display). Purely additive: existing open/close functions are
// unchanged; Escape just clicks the popup's own close button so its cleanup runs.
// - role="dialog" + aria-modal + aria-labelledby when missing
// - focus moves into the popup on open and returns to the opener on close
// - Tab / Shift+Tab stay inside the open popup
// - page behind does not scroll while a popup is open
// ---------------------------------------------------------------------------
(function enhanceModals() {
    const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const CLOSE = '[data-popup-close],[id^="close"],[id$="Close"],.modal-close,[aria-label="Close"],[aria-label="ปิด"]';
    const POPUPS = ".modal-backdrop, [data-popup]";
    const lastFocus = new WeakMap();
    const isOpen = modal => modal.classList.contains("show") || (modal.style.display !== "" && modal.style.display !== "none");
    const dialogOf = modal => (modal.matches('[role="dialog"]') ? modal : null) || modal.querySelector('[role="dialog"]') || modal.firstElementChild || modal;
    const focusables = root => [ ...root.querySelectorAll(FOCUSABLE) ].filter(el => el.offsetParent !== null);
    const openModals = () => [ ...document.querySelectorAll(POPUPS) ].filter(isOpen);

    function prepare(modal) {
        const dialog = dialogOf(modal);
        // A popup may itself be the dialog (role on the root); otherwise skip roots without an inner box
        if (!dialog || (dialog === modal && !modal.matches('[role="dialog"]'))) return;
        if (!dialog.hasAttribute("role")) dialog.setAttribute("role", "dialog");
        if (!dialog.hasAttribute("aria-modal")) dialog.setAttribute("aria-modal", "true");
        if (!dialog.hasAttribute("aria-labelledby") && !dialog.hasAttribute("aria-label")) {
            const heading = dialog.querySelector("h1, h2, h3");
            if (heading) {
                if (!heading.id) heading.id = `${modal.id || "modal"}Heading`;
                dialog.setAttribute("aria-labelledby", heading.id);
            }
        }
        if (!dialog.hasAttribute("tabindex")) dialog.setAttribute("tabindex", "-1");
    }

    function sync(modal) {
        const open = isOpen(modal);
        if (open && !modal.dataset.popupOpen) {
            modal.dataset.popupOpen = "1";
            lastFocus.set(modal, document.activeElement);
            const focusIn = () => {
                const dialog = dialogOf(modal);
                if (isOpen(modal) && !dialog.contains(document.activeElement)) dialog.focus?.({ preventScroll: true });
            };
            // Second try covers popups that fade in (focus is refused while still invisible)
            requestAnimationFrame(focusIn);
            setTimeout(focusIn, 150);
        } else if (!open && modal.dataset.popupOpen) {
            delete modal.dataset.popupOpen;
            const opener = lastFocus.get(modal);
            if (opener && document.contains(opener) && opener.offsetParent !== null) opener.focus?.({ preventScroll: true });
        }
        document.documentElement.classList.toggle("has-open-popup", openModals().length > 0);
    }

    function init() {
        const modals = document.querySelectorAll(POPUPS);
        const observer = new MutationObserver(records => records.forEach(record => sync(record.target)));
        modals.forEach(modal => {
            prepare(modal);
            observer.observe(modal, { attributes: true, attributeFilter: [ "class", "style" ] });
        });
        document.addEventListener("keydown", event => {
            const open = openModals();
            if (!open.length) return;
            const modal = open[open.length - 1];
            if (event.key === "Escape") {
                const close = [ ...modal.querySelectorAll(CLOSE) ].find(el => el.offsetParent !== null);
                if (close) {
                    event.preventDefault();
                    close.click();
                }
                return;
            }
            if (event.key !== "Tab") return;
            const dialog = dialogOf(modal);
            const items = focusables(dialog);
            if (!items.length) return;
            const first = items[0], last = items[items.length - 1];
            if (!dialog.contains(document.activeElement)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
