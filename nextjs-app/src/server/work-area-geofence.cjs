// Work-area geofence (Suvarnabhumi Airport). ON by default; an Admin can turn it off.
// Staff who are not drivers must work inside the area. While a shift is open
// (check-in to check-out) their own attendance GPS points are compared with the
// area, and HR is told in-app when someone stays outside, checks out outside,
// or seems to have forgotten to check out. PDPA: only points already taken for
// the open shift are used; nothing is checked before check-in or after
// check-out, and drivers and test (simulation) records are never checked.
"use strict";

const attendanceShift = require("./attendance-shift.cjs"); // eslint-disable-line @typescript-eslint/no-require-imports -- CommonJS server module
const attendanceOvertime = require("./attendance-overtime.cjs"); // eslint-disable-line @typescript-eslint/no-require-imports -- CommonJS server module
const checkinAnywhere = require("./checkin-anywhere.cjs"); // eslint-disable-line @typescript-eslint/no-require-imports -- CommonJS server module

const EXEMPT_ROLES = new Set(["Driver"]);
const NON_STAFF_ROLES = new Set(["EI_Customer", "Customer"]);
// Suvarnabhumi Airport (VTBS) aerodrome boundary, OpenStreetMap relation 6641648, simplified.
const DEFAULT_POLYGON = [
    [13.65432, 100.7221], [13.65218, 100.72873], [13.64993, 100.74259], [13.64804, 100.74678], [13.64728, 100.75452],
    [13.6524, 100.75523], [13.65947, 100.75978], [13.6773, 100.76352], [13.7072, 100.78249], [13.71004, 100.78078],
    [13.716, 100.78193], [13.71499, 100.76664], [13.71621, 100.76428], [13.71625, 100.7464], [13.71532, 100.74438],
    [13.70453, 100.73806], [13.68208, 100.73081], [13.67419, 100.72633], [13.66417, 100.72521]
];
const DEFAULTS = { enabled: true, name: "สนามบินสุวรรณภูมิ", marginMeters: 150, outsideMinutes: 15, afterShiftMinutes: 60 };
const MAX_ACCURACY_ALLOWANCE = 300;

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }

function cleanPolygon(input) {
    if (!Array.isArray(input)) return null;
    const points = input.map(pt => Array.isArray(pt) ? [Number(pt[0]), Number(pt[1])] : [Number(pt?.lat ?? pt?.latitude), Number(pt?.lon ?? pt?.lng ?? pt?.longitude)]);
    if (points.length < 3 || points.length > 200) return null;
    if (points.some(([lat, lon]) => !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180)) return null;
    return points.map(([lat, lon]) => [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6]);
}

function settings(db) {
    const raw = db?.hr?.settings?.attendance?.workArea || {};
    const num = (value, min, max, fallback) => { const n = Number(value); return Number.isFinite(n) && n >= min && n <= max ? n : fallback; };
    return {
        enabled: raw.enabled !== false,
        name: String(raw.name || DEFAULTS.name).slice(0, 120),
        polygon: cleanPolygon(raw.polygon) || DEFAULT_POLYGON.map(pt => pt.slice()),
        marginMeters: num(raw.marginMeters, 0, 2000, DEFAULTS.marginMeters),
        outsideMinutes: num(raw.outsideMinutes, 5, 240, DEFAULTS.outsideMinutes),
        afterShiftMinutes: num(raw.afterShiftMinutes, 15, 600, DEFAULTS.afterShiftMinutes)
    };
}

// Admin save: validate every field that is sent and keep the rest.
function readSettings(db, p) {
    const current = settings(db);
    const enabled = p.enabled === undefined ? current.enabled : p.enabled;
    if (typeof enabled !== "boolean") fail("ค่าการเปิดใช้พื้นที่ทำงานไม่ถูกต้อง");
    const polygon = p.polygon === undefined ? current.polygon : p.polygon === "default" || p.polygon === null ? DEFAULT_POLYGON.map(pt => pt.slice()) : cleanPolygon(p.polygon);
    if (!polygon) fail("ขอบเขตพื้นที่ต้องมีอย่างน้อย 3 จุด (ละติจูด, ลองจิจูด) และไม่เกิน 200 จุด");
    const pick = (key, min, max, label) => {
        if (p[key] === undefined || p[key] === "") return current[key];
        const n = Number(p[key]);
        if (!Number.isFinite(n) || n < min || n > max) fail(`${label}ต้องอยู่ระหว่าง ${min}–${max}`);
        return Math.round(n);
    };
    return {
        enabled,
        name: String(p.name === undefined ? current.name : p.name).trim().slice(0, 120) || DEFAULTS.name,
        polygon,
        marginMeters: pick("marginMeters", 0, 2000, "ระยะเผื่อ GPS (เมตร) "),
        outsideMinutes: pick("outsideMinutes", 5, 240, "เวลาอยู่นอกพื้นที่ก่อนแจ้ง (นาที) "),
        afterShiftMinutes: pick("afterShiftMinutes", 15, 600, "เวลาหลังเลิกกะก่อนแจ้งลืมเช็คเอาต์ (นาที) ")
    };
}

// Flat projection around the point: accurate enough for an airport-sized area.
function project(lat0, lat, lon) {
    const k = Math.PI / 180 * 6371000;
    return [lon * k * Math.cos(lat0 * Math.PI / 180), lat * k];
}

function inside(lat, lon, polygon) {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [yi, xi] = polygon[i], [yj, xj] = polygon[j];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) result = !result;
    }
    return result;
}

// 0 inside the polygon, otherwise metres to its nearest edge.
function distanceOutside(lat, lon, polygon) {
    if (inside(lat, lon, polygon)) return 0;
    const [px, py] = project(lat, lat, lon);
    let best = Infinity;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [ax, ay] = project(lat, polygon[j][0], polygon[j][1]);
        const [bx, by] = project(lat, polygon[i][0], polygon[i][1]);
        const dx = bx - ax, dy = by - ay;
        const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
        best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return best;
}

// Does the geofence apply to this person and this shift record at all?
function applies(db, user, record) {
    if (!settings(db).enabled || !user || !record) return false;
    if (EXEMPT_ROLES.has(user.role) || NON_STAFF_ROLES.has(user.role)) return false;
    if (checkinAnywhere.reason(db, user)) return false; // may work anywhere: truck drivers and test accounts
    return record.isSimulation !== true && !record.testHouse;
}

// Outside means beyond the polygon by more than the margin plus the point's own GPS error.
function check(db, point) {
    const cfg = settings(db);
    const lat = Number(point?.latitude), lon = Number(point?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const meters = distanceOutside(lat, lon, cfg.polygon);
    const accuracy = Number(point.accuracyMeters);
    const allowance = cfg.marginMeters + (Number.isFinite(accuracy) && accuracy > 0 ? Math.min(accuracy, MAX_ACCURACY_ALLOWANCE) : 0);
    return { outside: meters > allowance, distanceMeters: Math.round(meters) };
}

function label(user) { return String(user?.code || user?.employeeId || user?.id || "").trim(); }

function bangkokTime(iso) {
    return new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
}

function distanceText(m) { return m >= 1000 ? `${(m / 1000).toFixed(1)} กม.` : `${m} ม.`; }

function state(record) {
    record.workArea ||= { outsideSince: null, outsidePoints: 0, alerts: {} };
    record.workArea.alerts ||= {};
    return record.workArea;
}

function alert(record, kind, title, body, at) {
    const s = state(record);
    if (s.alerts[kind]) return null;
    s.alerts[kind] = at;
    return { kind, key: `WORKAREA-${record.id}-${kind}`, title, body };
}

// Called with each accepted live point of an open shift. Returns an alert or null.
function onPing(db, user, record, point, at) {
    if (!applies(db, user, record) || record.checkOutTime) return null;
    const result = check(db, point);
    if (!result) return null;
    const s = state(record);
    s.lastCheckedAt = at;
    s.lastOutside = result.outside;
    s.lastDistanceMeters = result.distanceMeters;
    if (!result.outside) { s.outsideSince = null; s.outsidePoints = 0; return null; }
    s.outsideSince ||= at;
    s.outsidePoints = (s.outsidePoints || 0) + 1;
    const minutes = (Date.parse(at) - Date.parse(s.outsideSince)) / 60000;
    if (s.outsidePoints < 2 || minutes < settings(db).outsideMinutes) return null;
    return alert(record, "outside", "พนักงานอยู่นอกพื้นที่ทำงาน",
        `${label(user)} อยู่นอก${settings(db).name} ประมาณ ${distanceText(result.distanceMeters)} นาน ${Math.round(minutes)} นาที (ตั้งแต่ ${bangkokTime(s.outsideSince)}) ระหว่างเวลางาน`, at);
}

// Called once when the shift is checked out with a GPS point.
function onCheckout(db, user, record, point, at) {
    if (!applies(db, user, record)) return null;
    const result = check(db, point);
    if (!result?.outside) return null;
    return alert(record, "checkout", "เช็คเอาต์นอกพื้นที่ทำงาน",
        `${label(user)} เช็คเอาต์เวลา ${bangkokTime(at)} ห่าง${settings(db).name} ประมาณ ${distanceText(result.distanceMeters)}`, at);
}

// When the shift should be over: the planned end (check-in + 9 h if no shift
// was picked), pushed later by an OT request (pending or approved) that covers it.
function expectedEndMs(db, record) { return attendanceOvertime.coveredEndMs(db, record, { fallback: true }); }

// Minute timer: open shifts well past their expected end whose last point is
// outside the area, or that have sent no point since the end.
function tick(db, nowMs, users = db.users || []) {
    if (!settings(db).enabled) return [];
    const cfg = settings(db);
    const out = [];
    for (const record of db.attendance || []) {
        if (!attendanceShift.isOpenWithinWindow(record, nowMs)) continue;
        if (record.workArea?.alerts?.forgotCheckout) continue;
        const user = users.find(item => item.id === record.userId);
        if (!applies(db, user, record)) continue;
        const end = expectedEndMs(db, record);
        if (!Number.isFinite(end) || nowMs < end + cfg.afterShiftMinutes * 60000) continue;
        const last = record.latestLocation || (record.locationTrail || []).at(-1) || null;
        const lastMs = Date.parse(last?.at || "");
        const result = last ? check(db, last) : null;
        const silent = !Number.isFinite(lastMs) || lastMs < end;
        if (!result?.outside && !silent) continue;
        const at = new Date(nowMs).toISOString();
        const where = result?.outside ? `ตำแหน่งล่าสุดอยู่นอก${cfg.name} ${distanceText(result.distanceMeters)}` : "ไม่มีตำแหน่งใหม่หลังเลิกกะ";
        const made = alert(record, "forgotCheckout", "อาจลืมเช็คเอาต์",
            `${label(user)} เลยเวลาเลิกงาน (${bangkokTime(new Date(end).toISOString())}) มาแล้ว ${Math.round((nowMs - end) / 60000)} นาที แต่ยังไม่เช็คเอาต์ · ${where}`, at);
        if (made) out.push({ ...made, user, record });
    }
    return out;
}

// Who is told: every Admin/Executive, the person's step-1 leads, and the person.
function recipients(db, user, approvalRecipients) {
    const ids = new Set((db.users || []).filter(item => ["Admin", "Executive"].includes(item.role) && item.status !== "Inactive").map(item => item.id));
    for (const id of approvalRecipients || []) ids.add(id);
    ids.delete(user.id);
    return [...ids];
}

function employeeMessage(kind, cfg) {
    if (kind === "forgotCheckout") return { title: "ลืมเช็คเอาต์หรือไม่?", body: "เลยเวลาเลิกงานแล้วแต่ยังไม่เช็คเอาต์ ถ้าเลิกงานแล้วให้เช็คเอาต์ หรือยื่นขอแก้เวลา ถ้ายังทำงานอยู่ให้ขอโอที" };
    if (kind === "checkout") return { title: "เช็คเอาต์นอกพื้นที่ทำงาน", body: `เช็คเอาต์นอก${cfg.name} ถ้าเลิกงานก่อนออกจากพื้นที่ ให้ยื่นขอแก้เวลา` };
    return { title: "คุณอยู่นอกพื้นที่ทำงาน", body: `ระบบพบว่าคุณอยู่นอก${cfg.name}ระหว่างเวลางาน ถ้าเลิกงานแล้ว อย่าลืมเช็คเอาต์` };
}

// Map view: the area outline and whether a live point is outside.
function mapStatus(db, user, record) {
    if (!applies(db, user, record) || record.checkOutTime) return null;
    const last = record.latestLocation || (record.locationTrail || []).at(-1) || null;
    const result = last ? check(db, last) : null;
    return result ? { outside: result.outside, distanceMeters: result.distanceMeters } : null;
}

function publicSettings(db) {
    const cfg = settings(db);
    return cfg.enabled ? { name: cfg.name, polygon: cfg.polygon, marginMeters: cfg.marginMeters } : null;
}

module.exports = { DEFAULT_POLYGON, EXEMPT_ROLES, settings, readSettings, inside, distanceOutside, applies, check, onPing, onCheckout, expectedEndMs, tick, recipients, employeeMessage, mapStatus, publicSettings };
