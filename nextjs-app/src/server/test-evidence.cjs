/* eslint-disable @typescript-eslint/no-require-imports -- server domain helper */
// Which Houses may use simulated (test) evidence instead of live photos and GPS:
// - a SIT House number (SIT-…, SITUI-…), or
// - a House of a Master an Admin registered as a test Master (master rehearsal),
//   while that registration is active and the House's driver is a SIT test account.
// Real jobs keep every live-photo and GPS check.
const SIT_HOUSE = /^SIT(?:UI)?[-A-Z0-9]/i;
function isTestUser(db, id) {
    if (!id) return false;
    if (/^sit[_-]/i.test(id)) return true;
    const user = (db.users || []).find(u => u.id === id);
    return !!user && (user.isTestAccount === true || /^SIT\d{3}$/i.test(String(user.code || '')) || /^SIT\b/.test(String(user.name || '')));
}
function registeredTestHouse(db, house) {
    return (db.masterRehearsalMasters || []).some(r => r.status === 'Active' && Array.isArray(r.houseNumbers) && r.houseNumbers.includes(house));
}
function allowed(db, house) {
    const h = String(house || '');
    if (SIT_HOUSE.test(h)) return true;
    if (!registeredTestHouse(db, h)) return false;
    const job = (db.jobs || []).find(j => j.houseNumber === h);
    return !!job && isTestUser(db, job.driverId);
}
module.exports = { allowed, SIT_HOUSE };
