// One check-in per calendar day, except after a record that was clearly a
// mis-tap: check-in and check-out less than 30 minutes apart (one case was
// in 03:21:31, out 03:21:45, which then blocked that evening's shift).
// A new check-in moves such a record out of db.attendance into
// db.attendanceVoided, so reports keep one record per day and HR can still
// see what was voided.
const SHORT_MS = 30 * 60 * 1000;

function isShort(record) {
    if (!record || record.isSimulation || !record.checkInTime || !record.checkOutTime) return false;
    const span = Date.parse(record.checkOutTime) - Date.parse(record.checkInTime);
    return Number.isFinite(span) && span >= 0 && span < SHORT_MS;
}

function voidForRecheckin(db, record, { by = '', at = new Date().toISOString() } = {}) {
    if (!isShort(record)) return null;
    const index = (db.attendance || []).indexOf(record);
    if (index < 0) return null;
    db.attendance.splice(index, 1);
    if (!Array.isArray(db.attendanceVoided)) db.attendanceVoided = [];
    const voided = { ...record, voidedAt: at, voidedBy: by, voidReason: 'short-record-recheckin' };
    db.attendanceVoided.push(voided);
    return voided;
}

module.exports = { SHORT_MS, isShort, voidForRecheckin };
