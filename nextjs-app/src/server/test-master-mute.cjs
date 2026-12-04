/* eslint-disable @typescript-eslint/no-require-imports -- server-only CommonJS module */
'use strict';
// External alerts (LINE, Telegram, e-mail) stay quiet for a test Master: a real Master number tested with SIT users.
// Admin mutes a Master before the test starts (no SIT driver needed yet); a Master registered on the reset tool is muted too.
// The alert is still kept on the dashboard, marked simulation, so the test can be checked inside the system.
const rehearsal = require('./master-rehearsal.cjs');

const fail = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };
const keyOf = job => rehearsal.masterKey(job.mawbNumber || job.masterNumber);

function requireAdmin(actor) { if (actor?.role !== 'Admin') fail('Admin required', 403); }
const active = db => (db.testMasterMutes || []).filter(m => m.status === 'Active');

function mute(db, actor, master, at) {
  requireAdmin(actor);
  const m = rehearsal.normalizeMaster(master);
  const jobs = (db.jobs || []).filter(j => keyOf(j) === rehearsal.masterKey(m));
  if (!jobs.length) fail('ไม่พบงานของ Master ' + m);
  if (active(db).some(x => x.master === m)) fail('Master ' + m + ' ปิดแจ้งเตือนภายนอกอยู่แล้ว');
  db.testMasterMutes ||= [];
  const entry = { master: m, houseNumbers: jobs.map(j => j.houseNumber).filter(Boolean), status: 'Active', mutedAt: at, mutedBy: actor.id };
  db.testMasterMutes.push(entry);
  return entry;
}

function unmute(db, actor, master, at) {
  requireAdmin(actor);
  const m = rehearsal.normalizeMaster(master);
  const entry = active(db).find(x => x.master === m);
  if (!entry) fail('Master ' + m + ' ไม่ได้ปิดแจ้งเตือนอยู่');
  Object.assign(entry, { status: 'Ended', endedAt: at, endedBy: actor.id });
  return entry;
}

function list(db) {
  const registered = new Set((db.masterRehearsalMasters || []).filter(r => r.status === 'Active').map(r => r.master));
  return active(db).map(x => ({ master: x.master, houseNumbers: x.houseNumbers, mutedAt: x.mutedAt, registered: registered.has(x.master) }));
}

// Words that identify a muted Master in an alert: the Master number (with or without the dash),
// and each of its Houses by House, HAWB and ONHAND number.
function tokens(db) {
  const keys = new Set([...active(db).map(x => x.master), ...(db.masterRehearsalMasters || []).filter(r => r.status === 'Active').map(r => r.master)].map(rehearsal.masterKey));
  if (!keys.size) return [];
  const out = new Set();
  for (const k of keys) { const d = k.replace(/^SIT/, ''); out.add(d); out.add(d.slice(0, 3) + '-' + d.slice(3)); }
  for (const j of db.jobs || []) if (keys.has(keyOf(j))) for (const v of [j.houseNumber, j.hawbNumber, j.onhandNumber]) if (String(v || '').trim().length >= 6) out.add(String(v).trim().toUpperCase());
  return [...out];
}

function isMuted(db, message, houseNumber) {
  const list = tokens(db);
  if (!list.length) return false;
  const text = String(message || '').toUpperCase(), house = String(houseNumber || '').trim().toUpperCase();
  return list.some(t => house === t || text.includes(t));
}

module.exports = { mute, unmute, list, tokens, isMuted };
