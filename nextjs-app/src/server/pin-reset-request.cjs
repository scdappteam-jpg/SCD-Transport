'use strict';
// "Forgot PIN" from the attendance sign-in page: the person asks Admin to reset
// their PIN. The page has no session, so the answer is the same whether or not
// the code exists, and one person can have only one open request at a time.
const crypto = require('node:crypto');

const ANSWER = 'ส่งคำขอรีเซ็ตรหัสถึงแอดมินแล้ว กรุณารอแอดมินแจ้งรหัสชั่วคราว';
const RECENT_MS = 10 * 60 * 1000;

function request(db, { user, at }) {
    if (!user) return { ok: true, message: ANSWER, created: false };
    db.pinResetRequests ||= [];
    const open = db.pinResetRequests.find(item => item.userId === user.id && item.status === 'Pending');
    if (open) {
        const fresh = Date.parse(at) - Date.parse(open.requestedAt) < RECENT_MS;
        if (fresh) return { ok: true, message: ANSWER, created: false };
        open.requestedAt = at;
        open.repeatCount = (open.repeatCount || 0) + 1;
        return { ok: true, message: ANSWER, created: false, request: open, renotify: true };
    }
    const item = {
        id: `PINREQ-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        code: user.code || '',
        status: 'Pending',
        requestedAt: at
    };
    db.pinResetRequests.push(item);
    return { ok: true, message: ANSWER, created: true, request: item };
}

// Called after an Admin resets the PIN: open requests for that person are done.
function closeFor(db, userId, actorId, at) {
    for (const item of db.pinResetRequests || []) {
        if (item.userId === userId && item.status === 'Pending') Object.assign(item, { status: 'Done', doneAt: at, doneBy: actorId });
    }
}

module.exports = { request, closeFor, ANSWER };
