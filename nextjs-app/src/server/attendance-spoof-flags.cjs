'use strict';
// Signs that a check-in position may come from a fake-location app. A web page
// cannot ask the phone whether such an app runs, so these are only signs to
// check, never proof, and they never block a check-in:
//  - typed_coords: latitude or longitude with 4 decimals or fewer. A real fix
//    has 6+ decimals; fake-location apps take what the person types. Strongest
//    sign: the Admin Telegram group is told at once.
//  - repeat_fix / shared_fix: exactly the same position on another day or from
//    another person. A fake app replays one point, but indoors a phone can also
//    get the same Wi-Fi based position again, so this alone is weak.
//  - static_trail: every location ping of the day on one point.
//  - exact_center: within 1 m of the configured centre (pinned on a map).
// The reviewer looks at the selfie background and marks "normal" or "fake".
const hrSecurity = require('./hr-security.cjs');

const ROLES = new Set(['Admin', 'Executive', 'HR_Manager', 'WH3_TeamLeader', 'Team_Transport']);
const LABELS = {
    repeat_fix: 'พิกัดซ้ำเป๊ะกับวันอื่น',
    shared_fix: 'พิกัดซ้ำเป๊ะกับคนอื่น',
    static_trail: 'ตำแหน่งไม่ขยับเลยทั้งวัน',
    typed_coords: 'พิกัดสั้นผิดปกติ (พิมพ์เอง)',
    exact_center: 'ตรงจุดกลางพอดี (ปักหมุด)'
};
const HIGH = new Set(['typed_coords']);
const RESULTS = new Set(['normal', 'fake']);

function fail(message, statusCode = 422) { throw Object.assign(new Error(message), { statusCode }); }
const key = (lat, lon) => (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) ? `${Number(lat)},${Number(lon)}` : '');
const decimals = value => { const s = String(value); return s.includes('.') ? s.split('.')[1].replace(/e.*$/i, '').length : 0; };
const real = record => record && !record.isSimulation && record.role !== 'Driver' && !record.geofenceExempt;

// Index of exact fixes: "lat,lon" -> [{userId, date, id}] (check-ins and check-outs).
function index(records) {
    const map = new Map();
    const add = (k, record) => { if (!k) return; if (!map.has(k)) map.set(k, []); map.get(k).push({ userId: record.userId, date: record.date, id: record.id }); };
    for (const record of records) {
        if (record.isSimulation) continue;
        add(key(record.checkInLat, record.checkInLon), record);
        add(key(record.checkOutLat, record.checkOutLon), record);
    }
    return map;
}

function flagsFor(record, fixes) {
    if (!real(record)) return [];
    const flags = [];
    const k = key(record.checkInLat, record.checkInLon);
    if (!k) return flags;
    const others = (fixes.get(k) || []).filter(row => row.id !== record.id);
    if (others.some(row => row.userId === record.userId && row.date !== record.date)) flags.push('repeat_fix');
    if (others.some(row => row.userId !== record.userId)) flags.push('shared_fix');
    const trail = (record.locationTrail || []).filter(point => key(point.latitude, point.longitude));
    if (trail.length >= 3 && trail.every(point => key(point.latitude, point.longitude) === key(trail[0].latitude, trail[0].longitude))) flags.push('static_trail');
    if (Math.min(decimals(record.checkInLat), decimals(record.checkInLon)) <= 4) flags.push('typed_coords');
    if (record.checkInDistanceMeters !== null && record.checkInDistanceMeters !== undefined && Number(record.checkInDistanceMeters) < 1) flags.push('exact_center');
    return flags;
}

// Flags for a new check-in against the stored history (record not yet saved).
function forNewCheckIn(db, record) {
    return flagsFor(record, index([...(db.attendance || []), record]));
}

function list(db, actor, { days = 60 } = {}) {
    if (!actor || !ROLES.has(actor.role)) fail('ไม่มีสิทธิ์ดูการลงเวลาที่น่าสงสัย', 403);
    const span = Math.min(Math.max(Number(days) || 60, 1), 180);
    const cutoff = new Date(Date.now() - span * 864e5).toISOString().slice(0, 10);
    const all = (db.attendance || []).filter(record => (record.date || '') >= cutoff);
    const fixes = index(all);
    const users = new Map((db.users || []).map(user => [user.id, user]));
    return hrSecurity.scoped(db, actor, all, 'userId').map(record => {
        const flags = flagsFor(record, fixes);
        if (!flags.length) return null;
        const user = users.get(record.userId) || {};
        return {
            id: record.id, userId: record.userId, code: user.code || '', name: user.name || record.userName || '', role: record.role || user.role || '',
            date: record.date, checkInTime: record.checkInTime, checkOutTime: record.checkOutTime || null,
            locationName: record.checkInLocationName || '', distanceMeters: record.checkInDistanceMeters,
            accuracyMeters: record.checkInAccuracyMeters, trailPoints: (record.locationTrail || []).length,
            checkInPhoto: record.checkInPhoto || '', flags, labels: flags.map(flag => LABELS[flag]), high: flags.some(flag => HIGH.has(flag)),
            review: record.spoofReview || null
        };
    }).filter(Boolean).sort((a, b) => Number(Boolean(a.review)) - Number(Boolean(b.review)) || Number(b.high) - Number(a.high) || String(b.checkInTime).localeCompare(String(a.checkInTime)));
}

function review(db, actor, payload, at) {
    if (!actor || !ROLES.has(actor.role)) fail('ไม่มีสิทธิ์ตรวจการลงเวลา', 403);
    const record = (db.attendance || []).find(row => row.id === payload.recordId);
    if (!record || !hrSecurity.canView(db, actor, record.userId)) fail('ไม่พบรายการลงเวลานี้', 404);
    if (!RESULTS.has(payload.result)) fail('เลือก ปกติ หรือ ปลอมตำแหน่ง');
    const note = String(payload.note || '').trim().slice(0, 500);
    if (payload.result === 'fake' && note.length < 3) fail('ระบุหลักฐานที่ทำให้เชื่อว่าปลอมตำแหน่ง เช่น พื้นหลังเซลฟี่เป็นบ้าน');
    record.spoofReview = { result: payload.result, note, by: actor.id, at };
    return record.spoofReview;
}

function telegramText(user, record, flags) {
    const who = `${user.code || ''} ${user.name || ''}`.trim() || user.id;
    return `${who} ลงเวลาเข้างานด้วยพิกัดที่น่าสงสัย: ${flags.map(flag => LABELS[flag]).join(', ')}\nตรวจพื้นหลังเซลฟี่ที่ หน้าบุคลากร › ลงเวลาน่าสงสัย`;
}

module.exports = { ROLES, LABELS, HIGH, flagsFor, index, forNewCheckIn, list, review, telegramText };
