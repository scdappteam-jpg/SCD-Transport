// How long a sign-in lasts and how many are kept.
//
// Staff sign in on their own phone at the start of work and expect to stay
// signed in. Sessions used to be cut at 12 hours and, worse, only the 200
// newest sessions of the whole company were kept, so once about 150 staff
// had signed in on phone and web the oldest were silently dropped and those
// people were thrown back to the sign-in screen mid-shift.
const HOUR = 60 * 60 * 1000;
const SHORT_TTL = 12 * HOUR;          // Admin and Executive on a shared office browser
const LONG_TTL = 30 * 24 * HOUR;      // everyone else, and any PIN + bound-phone sign-in
const SHORT_ROLES = new Set(['Admin', 'Executive']);
const PER_USER = 6;                   // phone + web + a few re-logins per person
const TOTAL = 3000;

function sessionTtlMs(user, deviceBound = false) {
    return deviceBound || !SHORT_ROLES.has(user?.role) ? LONG_TTL : SHORT_TTL;
}

// The sessions to keep before adding a new one for userId. Only this person's
// own oldest plain sessions make room; nobody else is signed out.
function sessionsBeforeNewLogin(sessions, userId, now = Date.now()) {
    const live = (Array.isArray(sessions) ? sessions : []).filter(item => Date.parse(item?.expiresAt) > now);
    const mine = live.filter(item => item.userId === userId && !item.kind)
        .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const drop = new Set(mine.slice(0, Math.max(0, mine.length - (PER_USER - 1))).map(item => item.id));
    const kept = live.filter(item => !drop.has(item.id));
    return kept.length > TOTAL - 1 ? kept.slice(-(TOTAL - 1)) : kept;
}

module.exports = { sessionTtlMs, sessionsBeforeNewLogin, SHORT_TTL, LONG_TTL, PER_USER };
