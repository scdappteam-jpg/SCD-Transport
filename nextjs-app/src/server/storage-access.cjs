/* eslint-disable @typescript-eslint/no-require-imports */
// Who may open a file under /storage.  An <img> tag cannot send the Bearer
// header, so the same session token also travels as an HttpOnly cookie that
// is only sent to /storage.  The API sets it on every signed-in response.
const hrSecurity = require('./hr-security.cjs');
const eiScope = require('./ei-scope.cjs');

const COOKIE = 'scd_files';
const MAX_AGE = 30 * 24 * 60 * 60;

function cookieToken(req) {
    const header = String(req?.headers?.cookie || '');
    for (const part of header.split(';')) {
        const index = part.indexOf('=');
        if (index > 0 && part.slice(0, index).trim() === COOKIE) {
            const value = part.slice(index + 1).trim();
            return /^[A-Za-z0-9_-]{16,200}$/.test(value) ? value : '';
        }
    }
    return '';
}

function bearerToken(req) {
    return String(req?.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
}

function secureRequest(req) {
    const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
    if (proto) return proto === 'https';
    return /^https:/i.test(String(req?.url || ''));
}

function cookieHeader(req, token) {
    const flags = ['Path=/storage', 'HttpOnly', 'SameSite=Lax', secureRequest(req) ? 'Secure' : ''].filter(Boolean).join('; ');
    return token ? `${COOKIE}=${token}; Max-Age=${MAX_AGE}; ${flags}` : `${COOKIE}=; Max-Age=0; ${flags}`;
}

// Returns a Set-Cookie value when the browser's file cookie does not match its
// current Bearer session, or null when nothing needs to change.
function syncCookie(req, signedIn) {
    const bearer = bearerToken(req);
    const current = cookieToken(req);
    if (signedIn && bearer && /^[A-Za-z0-9_-]{16,200}$/.test(bearer)) return current === bearer ? null : cookieHeader(req, bearer);
    return null;
}

const FULL_ACCESS = new Set(['Admin', 'Executive']);

function attendanceOwner(db, url) {
    const record = (db.attendance || []).find(r => r.checkInPhoto === url || r.checkOutPhoto === url);
    return record ? record.userId : null;
}

function jobForFile(db, url) {
    const attachment = (db.attachments || []).find(file => file.url === url);
    const house = attachment?.houseNumber || decodeURIComponent(url.split('/')[2] || '');
    return (db.jobs || []).find(job => job.houseNumber === house) || null;
}

// pathname is the decoded-safe request path, e.g. /storage/4840816075/FILE-1.jpg
function canRead(db, user, pathname) {
    if (!user) return false;
    if (FULL_ACCESS.has(user.role)) return true;
    const isCustomer = user.role === 'EI_Customer';
    if (pathname.startsWith('/storage/profile/')) return !isCustomer;
    if (pathname.startsWith('/storage/attendance/')) {
        const owner = attendanceOwner(db, pathname);
        return owner === user.id || (!!owner && hrSecurity.canLead(db, user, owner));
    }
    if (!isCustomer) return !['Employee', 'People_Viewer'].includes(user.role);
    const job = jobForFile(db, pathname);
    return !!job && eiScope.allowed(eiScope.scopeFor(user), job);
}

module.exports = { COOKIE, cookieToken, bearerToken, cookieHeader, syncCookie, canRead };
