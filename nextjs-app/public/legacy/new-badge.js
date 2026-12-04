'use strict';
// "NEW" on approval queues (CS queue, HR requests on web and phone).
// Per browser and user: an item is NEW if it was not in the list the last time this user opened it.
// It stays NEW while the page is open (refreshes included) and drops off on the next visit.
// The first visit on a browser only records the list, so old items are not all marked NEW.
(function () {
  var PREFIX = 'scdSeenQueue:';
  var fresh = {};
  function read(key) { try { return JSON.parse(localStorage.getItem(PREFIX + key) || 'null'); } catch (e) { return null; } }
  function write(key, ids) { try { localStorage.setItem(PREFIX + key, JSON.stringify(ids.slice(-3000))); } catch (e) { /* storage full or blocked: no badge */ } }
  // list: queue name plus user id; ids: the items shown now. Returns id => true when NEW.
  function newItems(list, ids) {
    var seen = read(list), now = fresh[list] || (fresh[list] = {}), known = {}, out = {};
    (seen || []).forEach(function (id) { known[id] = true; });
    ids.forEach(function (id) {
      if (seen && (!known[id] || now[id])) { now[id] = true; out[id] = true; }
    });
    write(list, ids.map(String));
    return function (id) { return out[id] === true; };
  }
  var BADGE = '<span class="job-flag job-new" style="display:inline-block;font-size:10px;font-weight:800;padding:2px 6px;border-radius:4px;background:#0b4ea2;color:#fff;margin-left:6px;vertical-align:middle">NEW</span>';
  window.scdNewItems = newItems;
  window.scdNewBadge = BADGE;
})();
