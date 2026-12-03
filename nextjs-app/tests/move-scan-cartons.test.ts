import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const qa = require("../src/server/warehouse-quality.cjs");
const job = { id: "J1", houseNumber: "4840815431", pieceCount: "4" };
const db = { jobs: [job, { id: "J2", houseNumber: "4840815183", pieceCount: "2" }] };
const move = (p: Record<string, unknown>) => qa.moveScan(db, job, p);

test("a move needs at least one carton of the House and a confirmation", () => {
    assert.throws(() => move({ confirmMoved: true }), /อย่างน้อย 1 กล่อง/);
    assert.throws(() => move({ cartonScans: ["4840815431+0002"] }), /ยืนยัน/);
    assert.throws(() => move({ cartonScans: ["4840815431+0002"], confirmMoved: "yes" }), /ยืนยัน/);
    const one = move({ cartonScans: ["48408154310002"], confirmMoved: true });
    assert.equal(one.mode, "Confirmed");
    assert.deepEqual(one.scannedCartons, [2]);
    assert.equal(one.totalCartons, 4);
});

test("scanning every carton is recorded as AllScanned; a House label without a number counts as a scan", () => {
    const all = move({ cartonScans: ["4840815431+0001", "48408154310002", "4840815431+0003", "4840815431+0004", "4840815431+0004"], confirmMoved: true });
    assert.equal(all.mode, "AllScanned");
    assert.deepEqual(all.scannedCartons, [1, 2, 3, 4]);
    const plain = move({ cartonScans: ["4840815431"], confirmMoved: true });
    assert.equal(plain.mode, "Confirmed");
    assert.equal(plain.houseLabels, 1);
});

test("a carton of another House, or a carton number beyond the House, is refused", () => {
    assert.throws(() => move({ cartonScans: ["4840815431+0001", "4840815183+0001"], confirmMoved: true }), /ไม่ใช่กล่องของ House/);
    assert.throws(() => move({ cartonScans: ["4840815431+0005"], confirmMoved: true }), /ไม่ใช่กล่องของ House/);
    assert.throws(() => move({ cartonScans: ["21711519410"], confirmMoved: true }), /ไม่ใช่กล่องของ House/);
});

test("split legs accept carton numbers up to the total of all legs", () => {
    const leg = { id: "L2", houseNumber: "4840815777", pieceCount: "3", splitTotalPieceCount: "6" };
    const r = qa.moveScan({ jobs: [leg] }, leg, { cartonScans: ["4840815777+0005"], confirmMoved: true });
    assert.deepEqual(r.scannedCartons, [5]);
});

test("the move gate runs the carton check only for move-location", () => {
    const src = readFileSync(new URL("../src/server/warehouse-quality.cjs", import.meta.url), "utf8");
    assert.match(src, /path==='\/api\/inbound\/move-location'\) p\.moveScan = moveScan\(db,job,p\)/);
    const api = readFileSync(new URL("../src/server/legacy-api.cjs", import.meta.url), "utf8");
    assert.match(api, /job\.lastMoveScan = \{ \.\.\.payload\.moveScan/);
});

test("mobile and web read carton labels the same way and send the scans with a confirmation", () => {
    const src = readFileSync(new URL("../public/legacy/move-cartons.js", import.meta.url), "utf8");
    const ctx = vm.createContext({ window: {} as Record<string, unknown> });
    vm.runInContext(src, ctx);
    const cartonOf = (ctx.window as { MoveCartons: { cartonOf: (c: string, j: unknown) => number | null } }).MoveCartons.cartonOf;
    assert.equal(cartonOf("4840815431+0003", job), 3);
    assert.equal(cartonOf("48408154310003", job), 3);
    assert.equal(cartonOf("4840815431", job), 0);
    assert.equal(cartonOf("4840815431+0009", job), null);
    assert.equal(cartonOf("4840815183+0001", job), null);
    for (const file of ["../public/legacy/mobile.js", "../public/legacy/app.js"]) {
        const js = readFileSync(new URL(file, import.meta.url), "utf8");
        assert.match(js, /cartonScans,\n\s+confirmMoved: true/, file);
    }
    for (const file of ["../public/legacy/mobile.html", "../public/legacy/index.html"]) {
        const html = readFileSync(new URL(file, import.meta.url), "utf8");
        assert.ok(html.indexOf("move-cartons.js") < html.indexOf(file.includes("mobile") ? "mobile.js?" : "app.js?"), file);
    }
});
