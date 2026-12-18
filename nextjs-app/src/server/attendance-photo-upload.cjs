// Check-in/out selfie: the server keeps the photo on its own disk first, then
// copies it to cloud storage.  API saves run one at a time, and the check-in
// used to hold that line while the cloud copy ran (up to 30 s).  At 09:00
// dozens of phones queued behind each other for 1-3 minutes ("กำลังบันทึก…
// รอมาแล้ว 36 วินาที").  The check-in no longer waits for the cloud copy: it
// finishes in the background and reports back through onLate.
const WAIT_MS = 0;

async function save({ bytes, filename, writeLocal, put, waitMs = WAIT_MS, onLate = () => {}, warn = () => {} }) {
    if (!bytes) return { url: null, durable: false, uploadWaitMs: 0 };
    writeLocal(filename, bytes);
    const url = '/storage/attendance/' + filename;
    if (!put) return { url, durable: false, uploadWaitMs: 0 };
    const started = Date.now();
    const upload = Promise.resolve()
        .then(() => put(bytes))
        .then(response => { if (!response?.ok) warn('Attendance selfie upload failed: ' + (response?.status ?? 'no response')); return Boolean(response?.ok); },
            error => { warn('Attendance selfie upload failed: ' + (error?.message || error)); return false; });
    const LATE = Symbol('late');
    let timer;
    const first = await Promise.race([upload, new Promise(resolve => { timer = setTimeout(() => resolve(LATE), waitMs); })]);
    clearTimeout(timer);
    const uploadWaitMs = Date.now() - started;
    if (first !== LATE) return { url, durable: first, uploadWaitMs };
    upload.then(ok => { try { onLate(ok); } catch (error) { warn('Attendance selfie late update failed: ' + error.message); } });
    return { url, durable: false, uploadPending: true, uploadWaitMs };
}

// Mark the stored record once a late cloud copy finishes.
function markLate(db, recordId, metaKey, ok) {
    const record = (db.attendance || []).find(r => r.id === recordId);
    const meta = record?.[metaKey];
    if (!meta || !meta.uploadPending) return false;
    meta.durable = Boolean(ok);
    delete meta.uploadPending;
    return true;
}

// Fields kept on the photo meta: whether the cloud copy is done, and how long
// the save took on the server (so a slow check-in can be traced later).
function metaFields(saved, req) {
    return {
        durable: Boolean(saved.durable),
        ...(saved.uploadPending ? { uploadPending: true } : {}),
        uploadWaitMs: saved.uploadWaitMs || 0,
        ...(req?.scdStartedAt ? { serverMs: Date.now() - req.scdStartedAt } : {})
    };
}

module.exports = { WAIT_MS, save, markLate, metaFields };
