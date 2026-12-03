/* Carton scans for "move location" (mobile and web).
 * The mover scans at least one carton of the House (more is optional), then
 * confirms that every carton went to the new location before the move is sent.
 * Carton labels read House + "+" + carton number (4840815431+0004); a reader
 * that drops the "+" gives 48408154310004, which is read the same way. */
(function () {
  "use strict";

  /* Carton number on a label of this House: a number, 0 for a House label without
   * one, or null when the code belongs to something else. */
  function cartonOf(code, job) {
    var value = String(code || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    var refs = [job && job.houseNumber, job && job.hawbNumber, job && job.onhandNumber]
      .map(function (r) { return String(r || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase(); })
      .filter(Boolean);
    var max = Number(job && (job.splitTotalPieceCount || job.pieceCount)) || 0;
    for (var i = 0; i < refs.length; i++) {
      if (value === refs[i]) return 0;
      var tail = value.indexOf(refs[i]) === 0 ? value.slice(refs[i].length) : "";
      if (/^\d{3,4}$/.test(tail) && Number(tail) >= 1 && (!max || Number(tail) <= max)) return Number(tail);
    }
    return null;
  }

  function create(opts) {
    var codes = [];
    var input = opts.input, list = opts.list;

    function job() { return opts.job(); }
    function cartons() {
      var j = job(), seen = {};
      codes.forEach(function (c) { var n = cartonOf(c, j); if (n) seen[n] = true; });
      return Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
    }
    function render() {
      if (!list) return;
      var j = job();
      if (!j) { list.innerHTML = '<p class="step-note">สแกน House ด้านบนก่อน แล้วยิงบาร์โค้ดกล่องที่ย้าย</p>'; return; }
      var total = Number(j.pieceCount) || 0, got = cartons();
      var head = codes.length
        ? "<b>ยิงแล้ว " + (got.length || codes.length) + (total ? "/" + total : "") + " กล่อง</b>"
        : "<b>ยังไม่ได้ยิงกล่อง</b> (ต้องยิงอย่างน้อย 1 กล่อง)";
      list.innerHTML = '<p class="m-piece-total">' + head + "</p>" +
        (got.length ? "<small>กล่องที่ยิง: " + got.map(function (n) { return "+" + String(n).padStart(4, "0"); }).join(", ") + "</small>" : "");
    }
    function add(code) {
      var raw = String(code || "").trim();
      if (!raw) return;
      var j = job();
      if (!j) throw new Error("สแกน House ด้านบนก่อน");
      if (cartonOf(raw, j) === null) throw new Error("บาร์โค้ด " + raw + " ไม่ใช่กล่องของ House " + j.houseNumber);
      var key = raw.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
      var dup = codes.some(function (c) { return c.replace(/[^0-9A-Za-z]/g, "").toUpperCase() === key; });
      if (!dup) codes.push(raw);
      render();
    }
    function reset() { codes = []; if (input) input.value = ""; render(); }

    if (input) input.addEventListener("keydown", function (event) {
      if (event.key !== "Enter") return;
      event.preventDefault();
      try { add(input.value); input.value = ""; } catch (err) { input.select(); opts.toast(err.message); }
    });
    if (opts.clear) opts.clear.addEventListener("click", reset);
    if (opts.camera) opts.camera.addEventListener("click", function () {
      if (typeof window.openLiveScan !== "function") return opts.toast("ตัวสแกนยังไม่พร้อม");
      window.openLiveScan(function (house, detail) {
        var pieces = (detail && detail.pieces) || [];
        try {
          if (pieces.length) pieces.forEach(function (p) { add(house + "+" + p); });
          else add(house);
        } catch (err) { opts.toast(err.message); }
      });
    });
    render();

    return {
      codes: function () { return codes.slice(); },
      render: render,
      reset: reset,
      /* Message for the final confirmation. */
      confirmText: function (location) {
        var j = job(), total = Number(j && j.pieceCount) || 0, got = cartons().length || codes.length;
        var all = total && got >= total;
        return "ย้าย House " + (j ? j.houseNumber : "-") + " ไป " + location + "\n" +
          "ยิงแล้ว " + got + (total ? "/" + total : "") + " กล่อง" +
          (all ? " (ครบทุกกล่อง)" : "\nกด ยืนยัน = ยืนยันว่าย้ายของ House นี้ไปครบทุกกล่องแล้ว");
      }
    };
  }

  /* Lock Location on a House that is already stored elsewhere is a move: open the
   * Move step with the new location filled in instead of locking. */
  function sendRelocationToMove(job, location, openMove, toast) {
    var target = String(location || "").trim();
    var current = String((job && job.locationId) || "").trim();
    if (!job || !target || !current || job.locationReleasedAt || current.toUpperCase() === target.toUpperCase()) return false;
    var field = document.getElementById("moveLocationId");
    if (field) field.value = target;
    openMove();
    var section = field && field.closest("section, .ops-section");
    if (section) section.scrollIntoView({ block: "start", behavior: "smooth" });
    toast("House " + job.houseNumber + " อยู่ที่ " + current + " แล้ว: ยิงกล่องแล้วกด ย้าย Location");
    return true;
  }

  window.MoveCartons = { create: create, cartonOf: cartonOf, sendRelocationToMove: sendRelocationToMove };
})();
