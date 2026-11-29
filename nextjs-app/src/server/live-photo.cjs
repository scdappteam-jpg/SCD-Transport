// Driver evidence photos must be taken with the in-app live camera
// (public/legacy/live-photo.js) at the time of the step, never picked from
// the phone gallery. The client marks each live capture with
// captureSource "live-camera" and capturedAt; the request carries actionAt
// (when the driver pressed the button) so an offline-queued request is
// judged by when it was made, not when it reached the server.
const MINUTE = 60e3;
const CLOCK_SKEW_MS = 2 * MINUTE;
const MAX_QUEUE_MS = 24 * 60 * MINUTE;

const fail = (message, statusCode = 422) => { throw Object.assign(new Error(message), { statusCode, code: 'LIVE_PHOTO_REQUIRED' }); };

function enabled(db) {
    return db?.operationalReadiness?.livePhotos?.enabled !== false;
}

function actionTime(payload, now) {
    const at = Date.parse(payload?.actionAt || '');
    if (!Number.isFinite(at) || at > now + CLOCK_SKEW_MS || at < now - MAX_QUEUE_MS) return now;
    return at;
}

// files: one upload object or an array of them ({ base64, mimeType, captureSource, capturedAt }).
function check(files, label, { payload = {}, now = Date.now(), maxAgeMinutes = 10 } = {}) {
    const list = (Array.isArray(files) ? files : [ files ]).filter(Boolean);
    if (!list.length) fail(`ต้องถ่าย${label}ด้วยกล้องในแอป`);
    const at = actionTime(payload, now);
    for (const file of list) {
        if (file.captureSource !== 'live-camera') fail(`${label}ต้องถ่ายจากกล้องในแอปเท่านั้น ห้ามแนบรูปจากคลังภาพ`);
        const taken = Date.parse(file.capturedAt || '');
        if (!Number.isFinite(taken)) fail(`${label}ไม่มีเวลาถ่าย กรุณาถ่ายใหม่ในแอป`);
        if (taken > at + CLOCK_SKEW_MS) fail(`เวลาใน${label}ไม่ถูกต้อง กรุณาถ่ายใหม่`);
        if (at - taken > maxAgeMinutes * MINUTE) fail(`${label}ถ่ายไว้นานเกิน ${maxAgeMinutes} นาที กรุณาถ่ายใหม่ ณ จุดนั้น`);
    }
    return list;
}

module.exports = { enabled, check, actionTime };
