/* eslint-disable @typescript-eslint/no-require-imports -- server-only CommonJS domain service */
// Targeted operational alerts (SRS 4.1.3, 4.3.1, 4.4.2).
// Alerts still go through the shared createAlert (dashboard + LINE). This adds
// who must act (`audience` roles), the House, a kind for filtering, and an
// optional e-mail via ALERT_EMAIL_WEBHOOK_URL.
"use strict";

const telegram = require("./telegram-notify.cjs");

const AVG_KMH = 35;          // city/expressway mix, used only for an estimate
const ROAD_FACTOR = 1.3;     // straight line → road distance

function parseGps(text) {
    const [lat, lon] = String(text || "").split(",").map(Number);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0) ? { lat, lon } : null;
}

function distanceKm(a, b) {
    const r = value => value * Math.PI / 180;
    const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

// WH3 point: the active check-in location named WH3 (or the first active one).
function wh3Point(db) {
    const points = (db.hr?.checkInLocations || []).filter(l => l.active !== false && l.testOnly !== true && !(Array.isArray(l.onlyEmployeeIds) && l.onlyEmployeeIds.length) && Number.isFinite(Number(l.latitude)) && Number.isFinite(Number(l.longitude)));
    const wh3 = points.find(l => /wh\s*3/i.test(`${l.id} ${l.name || ""}`)) || points[0];
    return wh3 ? { lat: Number(wh3.latitude), lon: Number(wh3.longitude), name: wh3.name || wh3.id } : null;
}

function etaToWh3(db, gpsText, nowIso) {
    const from = parseGps(gpsText), to = wh3Point(db);
    if (!from || !to) return null;
    const km = distanceKm(from, to) * ROAD_FACTOR;
    const minutes = Math.max(5, Math.round(km / AVG_KMH * 60));
    return { distanceKm: Math.round(km * 10) / 10, minutes, etaAt: new Date(Date.parse(nowIso) + minutes * 60000).toISOString(), to: to.name };
}

const bangkokTime = iso => new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

async function emailAlert(alert) {
    const url = process.env.ALERT_EMAIL_WEBHOOK_URL;
    if (!url || alert.simulation) { alert.emailStatus = url ? "SuppressedSimulation" : "NotConfigured"; return; }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
            body: JSON.stringify({ subject: `[SCD] ${alert.title || alert.message}`.slice(0, 160), message: alert.message, roles: alert.audience, houseNumber: alert.houseNumber || "" }) });
        alert.emailStatus = res.ok ? "Sent" : `Failed ${res.status}`;
    } catch (error) {
        alert.emailStatus = error.name === "AbortError" ? "Timeout" : "Failed";
    } finally { clearTimeout(timer); }
}

async function notify(db, createAlert, { message, severity = "warning", roles, houseNumber = "", kind, title = "", extra = {} }) {
    const alert = await createAlert(db, message, severity, { houseNumber });
    Object.assign(alert, { audience: roles, kind, title, ...(houseNumber ? { houseNumber } : {}), ...extra });
    await emailAlert(alert);
    await telegram.send(alert, telegram.effectiveEnv(db));
    return alert;
}

const houseList = jobs => [...new Set(jobs.map(j => j.houseNumber))].join(", ");
const plates = jobs => [...new Set(jobs.map(j => j.vehiclePlate).filter(Boolean))].join(", ") || "-";

// Planned packing such as "3 CTN + 1 PLT"; falls back to the piece count.
function packing(job) {
    try {
        const plan = require("./inbound-receipts.cjs").planned(job);
        if (plan.known) return Object.entries(plan.counts).map(([unit, qty]) => `${qty} ${unit}`).join(" + ");
    } catch { /* fall back below */ }
    return job.pieceCount ? `${job.pieceCount} ชิ้น` : "";
}

// What the warehouse must find for one Cargo Transfer: each House with its storage slot and count.
function pickList(jobs) {
    return jobs.map(job => ({
        houseNumber: job.houseNumber,
        location: job.locationId || job.slotNo || "",
        pieces: packing(job),
        flightNo: job.flightNo || "",
        customerName: job.customerName || ""
    }));
}

// A Cargo Transfer was issued → WH staff must find these Houses and bring them to the dock.
async function cargoTransferIssued(db, createAlert, jobs, payload = {}) {
    if (!jobs.length) return null;
    const items = pickList(jobs);
    const plate = payload.vehiclePlate || jobs[0].aotVehiclePlate || jobs[0].vehiclePlate || "-";
    const vehicle = [plate, payload.vehicleType].filter(Boolean).join(" ");
    const to = payload.transferTo || jobs[0].terminalDestination || "Terminal";
    const when = [payload.transferDate, payload.transferTime].filter(Boolean).join(" ");
    const line = (item, i) => `${i + 1}) ${item.houseNumber}${item.customerName ? ` · ${item.customerName}` : ""} · ช่อง ${item.location || "ยังไม่ระบุ"}${item.pieces ? ` · ${item.pieces}` : ""}${item.flightNo ? ` · ${item.flightNo}` : ""}`;
    const head = `ใบ Cargo Transfer ออกแล้ว · รถ ${vehicle} ไป ${to}${when ? ` · ${when}` : ""} · WH หาสินค้า ${items.length} House`;
    return notify(db, createAlert, {
        kind: "WH-PickList", title: `WH หาสินค้า ${items.length} House`, severity: "warning",
        roles: ["WH_Staff", "WH3_TeamLeader", "Admin"], houseNumber: items[0].houseNumber,
        message: `${head}: ${items.map(i => `${i.houseNumber}${i.customerName ? ` ${i.customerName}` : ""} (${i.location || "ยังไม่ระบุช่อง"})`).join(", ")}`,
        extra: { pickList: items, telegramText: `${head}\n${items.map(line).join("\n")}` }
    });
}

// Step 1: truck left the customer (pickup complete) → Shipping/EI start documents.
async function leftFactory(db, createAlert, jobs, payload, nowIso) {
    const eta = etaToWh3(db, `${payload.gpsLat},${payload.gpsLong}`, nowIso);
    for (const job of jobs) job.etaWh3At = eta?.etaAt || job.etaWh3At;
    const etaText = eta ? `ETA ถึง ${eta.to} ประมาณ ${bangkokTime(eta.etaAt)} น. (~${eta.distanceKm} กม.)` : "ยังคำนวณ ETA ไม่ได้ (ไม่มีพิกัดคลัง)";
    return notify(db, createAlert, { kind: "EI-Step1", title: "รถออกจากโรงงาน", severity: "info", roles: ["EI_Customer", "CS", "Admin"], houseNumber: jobs[0]?.houseNumber,
        message: `สเต็ป 1: รถ ${plates(jobs)} ออกจากโรงงานแล้ว · House ${houseList(jobs)} · ${etaText} · Shipping เริ่มเตรียมเอกสาร` });
}

// Truck entered the airport area (before WH3) → Shipping/EI get ready to file.
async function arrivedAirportArea(db, createAlert, jobs) {
    return notify(db, createAlert, { kind: "EI-Airport", title: "รถถึงสนามบิน", severity: "info", roles: ["EI_Customer", "CS", "Admin"], houseNumber: jobs[0]?.houseNumber,
        message: `รถ ${plates(jobs)} ถึงสนามบินแล้ว กำลังเข้า WH3 · House ${houseList(jobs)} · Shipping เตรียมยื่นตรวจปล่อย` });
}

// Step 2: truck arrived at WH3 → Shipping/EI file the release document.
async function arrivedAirport(db, createAlert, jobs) {
    return notify(db, createAlert, { kind: "EI-Step2", title: "รถถึง WH3", severity: "warning", roles: ["EI_Customer", "CS", "Admin"], houseNumber: jobs[0]?.houseNumber,
        message: `สเต็ป 2: รถ ${plates(jobs)} ถึง WH3 แล้ว · House ${houseList(jobs)} · Shipping นำเอกสารไปยื่นตรวจปล่อย` });
}

// The same step when WH3 recorded the arrival itself (no pickup driver, start-at-wh3.cjs).
async function goodsAtWh3(db, createAlert, jobs) {
    return notify(db, createAlert, { kind: "EI-Step2", title: "ของถึง WH3", severity: "warning", roles: ["EI_Customer", "CS", "Admin"], houseNumber: jobs[0]?.houseNumber,
        message: `ของถึง WH3 แล้ว · House ${houseList(jobs)} · Shipping นำเอกสารไปยื่นตรวจปล่อย` });
}

// Outbound: goods delivered to the terminal.
async function arrivedTerminal(db, createAlert, job, terminal) {
    return notify(db, createAlert, { kind: "EI-Terminal", title: "ส่งถึง Terminal", severity: "info", roles: ["EI_Customer", "CS", "Admin"], houseNumber: job.houseNumber,
        message: `ส่งสินค้าถึง Terminal ${terminal || job.terminalDestination || ""} แล้ว · House ${job.houseNumber} · Flight ${job.flightNo || "-"}` });
}

// Shipping documents became complete automatically at WH3.
async function docsCompleted(db, createAlert, jobs) {
    if (!jobs.length) return null;
    return notify(db, createAlert, { kind: "EI-DocsComplete", title: "เอกสาร Shipping ครบ", severity: "info", roles: ["EI_Customer", "CS", "Admin"], houseNumber: jobs[0]?.houseNumber,
        message: `เอกสารครบแล้ว (ระบบเปลี่ยนสถานะ Shipping เป็น "เสร็จแล้ว" อัตโนมัติ) · House ${houseList(jobs)}` });
}

async function holdOpened(db, createAlert, job, hold) {
    return notify(db, createAlert, { kind: "WH-Hold", title: "สินค้าถูกพัก", severity: "danger", roles: ["WH3_TeamLeader", "Admin"], houseNumber: job.houseNumber,
        message: `สินค้าถูกพัก (${hold?.kind || "Hold"}) House ${job.houseNumber}${hold?.reason ? ` · ${hold.reason}` : ""} · หัวหน้าคลังตรวจและปลดพัก` });
}

async function reXray(db, createAlert, job) {
    return notify(db, createAlert, { kind: "XRay-Rescan", title: "ต้อง Re-X-Ray", severity: "danger", roles: ["WH3_TeamLeader", "Admin"], houseNumber: job.houseNumber,
        message: `ต้อง Re-X-Ray: ${job.houseNumber} / Flight ${job.flightNo || "-"} · หัวหน้าคลังจัดคนสนับสนุนหน้างาน` });
}

// Live ETA (SRS 3.4): each accepted 5-minute GPS ping of a driver who is on
// the way back to WH3 refreshes the ETA on that driver's Houses.
function updateDriverEta(db, driverId, gpsText, nowIso) {
    const eta = etaToWh3(db, gpsText, nowIso);
    if (!eta) return 0;
    const items = require("./split-legs.cjs").workItems(db.jobs || []).filter(item => item.driverId === driverId && item.driverRouteStatus === "ReturningWH3" && !item.arrivedWh3At);
    for (const item of items) {
        item.etaWh3At = eta.etaAt;
        item.etaUpdatedAt = nowIso;
        item.etaDistanceKm = eta.distanceKm;
    }
    return items.length;
}

// Alerts a viewer should see as a pop-up: addressed to their role.
function forViewer(alerts, role) {
    return (alerts || []).filter(alert => !Array.isArray(alert.audience) || alert.audience.includes(role) || role === "Executive");
}

module.exports = { pickList, cargoTransferIssued, parseGps, distanceKm, wh3Point, etaToWh3, updateDriverEta, notify, leftFactory, arrivedAirportArea, arrivedAirport, goodsAtWh3, arrivedTerminal, docsCompleted, holdOpened, reXray, forViewer };
