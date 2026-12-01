/* eslint-disable @typescript-eslint/no-require-imports -- server-only CommonJS domain service */
// Sends targeted alerts to Telegram so staff see them on their phones.
// Off until TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set on the server.
// TELEGRAM_WH_CHAT_ID (optional) sends alerts meant for warehouse roles to a separate WH group.
// Test (SIT) alerts are never sent.
"use strict";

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

async function send(alert, env = process.env, fetchImpl = fetch) {
    const token = env.TELEGRAM_BOT_TOKEN;
    const ids = chatIds(alert, env);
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

module.exports = { chatIds, text, send };
