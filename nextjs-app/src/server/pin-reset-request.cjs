'use strict';
// "Forgot PIN" from the attendance sign-in page: the person asks Admin to reset
// their PIN. The page has no session, so the answer is the same whether or not
// the code exists, and one person can have only one open request at a time.
const crypto = require('node:crypto');

const ANSWER = 'ส่งคำขอรีเซ็ตรหัสถึงแอดมินแล้ว กรุณารอแอดมินแจ้งรหัสชั่วคราว';
const RECENT_MS = 10 * 60 * 1000;

// Each "ลืมรหัส" press gets a random token the phone keeps, so the page can
// later show whether Admin has reset the PIN.  Only a hash is stored.  A code
// that does not exist gets a token too (never stored), so the answer still
// never says whether the code exists.
const newToken = () => crypto.randomBytes(24).toString('base64url');
const tokenHash = token => crypto.createHash('sha256').update(String(token || '')).digest('hex');

function request(db, { user, at }) {
    const token = newToken();
    if (!user) return { ok: true, message: ANSWER, created: false, token };
    db.pinResetRequests ||= [];
    const open = db.pinResetRequests.find(item => item.userId === user.id && item.status === 'Pending');
    if (open) {
        open.tokenHashes = [...(open.tokenHashes || []), tokenHash(token)].slice(-10);
        const fresh = Date.parse(at) - Date.parse(open.requestedAt) < RECENT_MS;
        if (fresh) return { ok: true, message: ANSWER, created: false, token, request: open, changed: true };
        open.requestedAt = at;
        open.repeatCount = (open.repeatCount || 0) + 1;
        return { ok: true, message: ANSWER, created: false, request: open, renotify: true, token };
    }
    const item = {
        id: `PINREQ-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        code: user.code || '',
        status: 'Pending',
        requestedAt: at,
        tokenHashes: [tokenHash(token)]
    };
    db.pinResetRequests.push(item);
    return { ok: true, message: ANSWER, created: true, request: item, token };
}

// Status for the phone that asked: Pending until an Admin resets the PIN, then
// Done.  An unknown token reads as Pending, like a code that does not exist.
function status(db, token) {
    const value = String(token || '');
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(value)) return { status: 'Pending' };
    const hash = tokenHash(value);
    const item = (db.pinResetRequests || []).find(row => (row.tokenHashes || []).includes(hash));
    if (!item || item.status !== 'Done') return { status: 'Pending' };
    return { status: 'Done', doneAt: item.doneAt || '' };
}

// Called after an Admin resets the PIN: open requests for that person are done.
function closeFor(db, userId, actorId, at) {
    for (const item of db.pinResetRequests || []) {
        if (item.userId === userId && item.status === 'Pending') Object.assign(item, { status: 'Done', doneAt: at, doneBy: actorId });
    }
}

// Admin list of open requests, newest first, with the person's current name.
function listOpen(db, actor) {
    if (!actor || actor.role !== 'Admin') throw Object.assign(new Error('เฉพาะ Admin เท่านั้น'), { statusCode: 403, code: 'FORBIDDEN' });
    const users = new Map((db.users || []).map(user => [user.id, user]));
    return (db.pinResetRequests || [])
        .filter(item => item.status === 'Pending')
        .map(item => {
            const user = users.get(item.userId) || {};
            return { id: item.id, userId: item.userId, code: user.code || item.code || '', name: user.name || '', department: user.department || '', requestedAt: item.requestedAt, repeatCount: item.repeatCount || 0, inactive: user.status === 'Inactive' };
        })
        .sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
}

// Telegram text: who asked and what the Admin should do. Never a PIN.
function telegramText(user, result) {
    const who = `${user.code || ''} ${user.name || ''}`.trim() || user.id;
    const again = result && result.renotify ? ` (กดซ้ำ ${result.request.repeatCount} ครั้ง)` : '';
    return `${who} กดลืมรหัส${again}\nรีเซ็ตได้ที่ หน้าบุคลากร › คำขอลืมรหัส PIN แล้วแจ้งรหัสชั่วคราวให้เจ้าตัวโดยตรง`;
}

module.exports = { request, status, closeFor, listOpen, telegramText, ANSWER };
