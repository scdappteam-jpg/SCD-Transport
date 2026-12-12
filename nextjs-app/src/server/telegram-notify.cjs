/* eslint-disable @typescript-eslint/no-require-imports -- server-only CommonJS domain service */
// Sends targeted alerts to Telegram so staff see them on their phones.
// Settings come from the Admin settings page (stored server-side in the shared
// state) and fall back to TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID on the server.
// TELEGRAM_WH_CHAT_ID (optional) sends alerts meant for warehouse roles to a separate WH group.
// Test (SIT) alerts are never sent. The bot token is never returned to a browser.
"use strict";

const crypto = require("node:crypto");

const WH_ROLES = ["WH_Staff", "WH3_TeamLeader"];

function chatIds(alert, env = process.env) {
    const split = value => String(value || "").split(",").map(v => v.trim()).filter(Boolean);
    const forWh = Array.isArray(alert.audience) && alert.audience.some(role => WH_ROLES.includes(role));
    const wh = split(env.TELEGRAM_WH_CHAT_ID);
    return forWh && wh.length ? wh : split(env.TELEGRAM_CHAT_ID);
}

function text(alert) {
    const icon = alert.severity === "danger" ? "🔴" : alert.severity === "warning" ? "🟠" : "🔵";
    const head = `${icon} ${alert.title || "แจ้งเตือน"}`;
    return `${head}\n${alert.telegramText || alert.message}`.slice(0, 4000);
}

// Alert groups an Admin can switch on or off for Telegram. Alerts of another
// kind (and test messages, which have no kind) are always sent.
const CATEGORIES = [
    { key: "transport", label: "รถและการขนส่ง", kinds: ["EI-Step1", "EI-Airport", "EI-Step2", "TruckLink-Arrived", "EI-Terminal"] },
    { key: "documents", label: "เอกสารและ Shipping / EI", kinds: ["EI-DocsComplete", "Permit-Rejected", "Customs-Return"] },
    { key: "warehouse", label: "คลังสินค้า", kinds: ["WH-PickList", "WH-Hold", "XRay-Rescan", "PairScan-Mismatch", "WH-CountCorrection", "WH-NewInvoice"] },
    { key: "import", label: "ไฟล์แผนงานจากอีเมล", prefix: "Import-" },
    { key: "consol", label: "แผน Consol", prefix: "ConsolPlan-" },
    { key: "people", label: "บุคลากรและรหัส PIN", kinds: ["PinReset-Request", "Pin-Failures", "Attendance-Suspicious"] }
];

function categoryOf(kind) {
    const value = String(kind || "");
    if (!value) return "";
    const found = CATEGORIES.find(c => (c.kinds || []).includes(value) || (c.prefix && value.startsWith(c.prefix)));
    return found ? found.key : "";
}

async function send(alert, env = process.env, fetchImpl = fetch) {
    const token = env.TELEGRAM_BOT_TOKEN;
    const ids = chatIds(alert, env);
    if (env.TELEGRAM_PAUSED === "1") { alert.telegramStatus = "Paused"; return alert.telegramStatus; }
    const category = categoryOf(alert.kind);
    if (category && String(env.TELEGRAM_MUTED_CATEGORIES || "").split(",").includes(category)) { alert.telegramStatus = "MutedCategory"; return alert.telegramStatus; }
    if (!token || !ids.length) { alert.telegramStatus = "NotConfigured"; return alert.telegramStatus; }
    if (alert.simulation) { alert.telegramStatus = "SuppressedSimulation"; return alert.telegramStatus; }
    const results = [];
    for (const chatId of ids) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
                body: JSON.stringify({ chat_id: chatId, text: text(alert), disable_web_page_preview: true })
            });
            results.push(res.ok ? "Sent" : `Failed ${res.status}`);
        } catch (error) {
            results.push(error.name === "AbortError" ? "Timeout" : "Failed");
        } finally { clearTimeout(timer); }
    }
    alert.telegramStatus = results.every(r => r === "Sent") ? "Sent" : results.join(", ");
    return alert.telegramStatus;
}

// ---------- Admin settings ----------
const TOKEN_FORMAT = /^\d{5,15}:[A-Za-z0-9_-]{30,64}$/;
const CHAT_FORMAT = /^-?\d{5,20}$/;

function fail(message, statusCode = 422, code = "TELEGRAM_SETTINGS") {
    const error = new Error(message);
    error.statusCode = statusCode; error.code = code;
    throw error;
}

function saved(db) {
    const value = db?.integrations?.telegram;
    return value && value.botToken ? value : null;
}

// Environment for send(): saved Admin settings win over the server env.
function mutedCategories(db) {
    const keys = new Set(CATEGORIES.map(c => c.key));
    return (Array.isArray(db?.integrations?.telegramAlerts?.muted) ? db.integrations.telegramAlerts.muted : []).filter(key => keys.has(key));
}

function effectiveEnv(db, env = process.env) {
    const value = saved(db);
    const muted = mutedCategories(db);
    const base = muted.length ? { ...env, TELEGRAM_MUTED_CATEGORIES: muted.join(",") } : env;
    if (!value) return base;
    return { ...base, TELEGRAM_BOT_TOKEN: value.botToken, TELEGRAM_CHAT_ID: value.chatId, TELEGRAM_WH_CHAT_ID: value.whChatId || "", TELEGRAM_PAUSED: value.enabled === false ? "1" : "" };
}

function categoryStatus(db) {
    const muted = new Set(mutedCategories(db));
    return CATEGORIES.map(c => ({ key: c.key, label: c.label, enabled: !muted.has(c.key) }));
}

function requireAdmin(actor) {
    if (!actor) fail("กรุณาเข้าสู่ระบบใหม่", 401, "UNAUTHENTICATED");
    if (actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่ตั้งค่า Telegram ได้", 403, "FORBIDDEN");
}

// What the settings page may see. Never includes the token.
function status(db, env = process.env) {
    const value = saved(db);
    if (value) return {
        source: "admin", configured: true, enabled: value.enabled !== false,
        botUsername: value.botUsername || "", chatId: value.chatId, chatTitle: value.chatTitle || "",
        whChatId: value.whChatId || "", whChatTitle: value.whChatTitle || "",
        updatedAt: value.updatedAt || "", updatedBy: value.updatedBy || "", lastTest: value.lastTest || null,
        categories: categoryStatus(db)
    };
    const fromEnv = Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
    return { source: fromEnv ? "server" : "none", configured: fromEnv, enabled: fromEnv, botUsername: "", chatId: fromEnv ? String(env.TELEGRAM_CHAT_ID) : "", chatTitle: "", whChatId: fromEnv ? String(env.TELEGRAM_WH_CHAT_ID || "") : "", whChatTitle: "", updatedAt: "", updatedBy: "", lastTest: null, categories: categoryStatus(db) };
}

async function telegramCall(token, method, params, fetchImpl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
        const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
            method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal, body: JSON.stringify(params || {})
        });
        let data = {};
        try { data = await res.json(); } catch { data = {}; }
        return { ok: res.ok && data.ok === true, status: res.status, result: data.result, description: String(data.description || ""), parameters: data.parameters || {} };
    } catch {
        fail("ติดต่อ Telegram ไม่ได้ ลองใหม่อีกครั้ง", 502, "TELEGRAM_UNREACHABLE");
    } finally { clearTimeout(timer); }
}

async function checkChat(token, chatId, label, fetchImpl) {
    const chat = await telegramCall(token, "getChat", { chat_id: chatId }, fetchImpl);
    if (chat.ok) return chat.result?.title || chat.result?.username || "";
    if (chat.parameters.migrate_to_chat_id) fail(`${label}ถูกอัปเกรดเป็น supergroup แล้ว ให้ใช้เลข ${chat.parameters.migrate_to_chat_id} แทน`, 422, "TELEGRAM_CHAT_MIGRATED");
    fail(`บอทเข้าถึง${label} ${chatId} ไม่ได้ ตรวจว่าเลขกลุ่มถูก และเพิ่มบอทเข้ากลุ่มแล้ว`, 422, "TELEGRAM_CHAT_INVALID");
}

function splitIds(value) {
    return String(value || "").split(",").map(v => v.trim()).filter(Boolean);
}

function audit(db, actor, action, detail, at) {
    db.hr ||= {}; db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, action, actorId: actor.id, detail, at });
}

// Checks the token and every group with Telegram before saving.
// An empty botToken keeps the saved one, so the page never needs to show it.
async function save(db, { actor, botToken, chatId, whChatId, enabled, at }, fetchImpl = fetch) {
    requireAdmin(actor);
    const previous = saved(db);
    const token = String(botToken || "").trim() || previous?.botToken || "";
    if (!token) fail("ใส่ Bot token ที่ได้จาก @BotFather", 422, "TELEGRAM_TOKEN_REQUIRED");
    if (!TOKEN_FORMAT.test(token)) fail("รูปแบบ Bot token ไม่ถูกต้อง (ตัวอย่าง 123456789:ABC...)", 422, "TELEGRAM_TOKEN_FORMAT");
    const main = splitIds(chatId), wh = splitIds(whChatId);
    if (!main.length) fail("ใส่เลขกลุ่ม (Chat ID)", 422, "TELEGRAM_CHAT_REQUIRED");
    for (const id of [...main, ...wh]) if (!CHAT_FORMAT.test(id)) fail(`เลขกลุ่ม ${id} ไม่ถูกต้อง ต้องเป็นตัวเลข เช่น -1001234567890`, 422, "TELEGRAM_CHAT_FORMAT");
    const me = await telegramCall(token, "getMe", {}, fetchImpl);
    if (!me.ok) fail("Bot token ใช้ไม่ได้ ตรวจว่าคัดลอกจาก @BotFather ครบ", 422, "TELEGRAM_TOKEN_INVALID");
    const mainTitles = [], whTitles = [];
    for (const id of main) mainTitles.push(await checkChat(token, id, "กลุ่มหลัก", fetchImpl));
    for (const id of wh) whTitles.push(await checkChat(token, id, "กลุ่มคลังสินค้า", fetchImpl));
    db.integrations ||= {};
    db.integrations.telegram = {
        botToken: token, botUsername: me.result?.username || "",
        chatId: main.join(","), chatTitle: mainTitles.join(", "),
        whChatId: wh.join(","), whChatTitle: whTitles.join(", "),
        enabled: enabled !== false, updatedAt: at, updatedBy: actor.id, lastTest: previous?.lastTest || null
    };
    audit(db, actor, "TelegramSettingsSaved", { chatId: main.join(","), whChatId: wh.join(","), enabled: enabled !== false, tokenChanged: token !== previous?.botToken }, at);
    return status(db);
}

function clear(db, { actor, at }, env = process.env) {
    requireAdmin(actor);
    if (!saved(db)) return status(db, env);
    delete db.integrations.telegram;
    audit(db, actor, "TelegramSettingsCleared", {}, at);
    return status(db, env);
}

// Turns alert groups on or off. Kept apart from the token, so it also works
// when the token comes from the server env.
function saveCategories(db, { actor, enabled, at }, env = process.env) {
    requireAdmin(actor);
    if (!enabled || typeof enabled !== "object" || Array.isArray(enabled)) fail("ระบุกลุ่มแจ้งเตือนที่จะเปิดหรือปิด", 422, "TELEGRAM_CATEGORIES_REQUIRED");
    const keys = CATEGORIES.map(c => c.key);
    for (const [key, value] of Object.entries(enabled)) {
        if (!keys.includes(key)) fail(`ไม่รู้จักกลุ่มแจ้งเตือน ${key}`, 422, "TELEGRAM_CATEGORY_UNKNOWN");
        if (typeof value !== "boolean") fail("ค่าเปิด/ปิดต้องเป็น true หรือ false", 422, "TELEGRAM_CATEGORY_VALUE");
    }
    const before = mutedCategories(db);
    const muted = keys.filter(key => key in enabled ? enabled[key] === false : before.includes(key));
    db.integrations ||= {};
    db.integrations.telegramAlerts = { muted, updatedAt: at, updatedBy: actor.id };
    if (muted.join(",") !== before.join(",")) audit(db, actor, "TelegramAlertGroupsChanged", { from: before, to: muted }, at);
    return status(db, env);
}

// Sends one test message to each configured group.
async function sendTest(db, { actor, at }, env = process.env, fetchImpl = fetch) {
    requireAdmin(actor);
    const current = effectiveEnv(db, env);
    if (!current.TELEGRAM_BOT_TOKEN || !splitIds(current.TELEGRAM_CHAT_ID).length) fail("ยังไม่ได้ตั้งค่า Telegram", 422, "TELEGRAM_NOT_CONFIGURED");
    if (current.TELEGRAM_PAUSED === "1") fail("ตอนนี้ปิดการส่ง Telegram อยู่ เปิดก่อนแล้วค่อยทดสอบ", 422, "TELEGRAM_PAUSED");
    const message = `ข้อความทดสอบจากระบบ SCD โดย ${actor.name || actor.id} · ถ้าเห็นข้อความนี้ แปลว่าแจ้งเตือนเข้ากลุ่มได้แล้ว`;
    const results = { main: await send({ title: "ทดสอบการแจ้งเตือน", message, severity: "info" }, current, fetchImpl) };
    if (splitIds(current.TELEGRAM_WH_CHAT_ID).length) results.warehouse = await send({ title: "ทดสอบการแจ้งเตือน (คลังสินค้า)", message, severity: "info", audience: ["WH_Staff"] }, current, fetchImpl);
    const ok = Object.values(results).every(r => r === "Sent");
    const value = saved(db);
    if (value) value.lastTest = { at, by: actor.id, ok, results };
    return { ok, results, settings: status(db, env) };
}

module.exports = { CATEGORIES, categoryOf, chatIds, text, send, effectiveEnv, status, save, saveCategories, clear, sendTest };
