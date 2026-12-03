import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const qa = require("../src/server/warehouse-quality.cjs");
const job = { houseNumber: "4840815431", pieceCount: "6" };
const expected = new Set(["4840815431"]);

test("a carton label House+carton (scanner drops the +) counts as the House", () => {
    assert.equal(qa.labelCode("48408154310004", expected, job), "4840815431");
    assert.equal(qa.labelCode("4840815431+0004", expected, job), "4840815431");
    assert.equal(qa.labelCode("4840815431", expected, job), "4840815431");
});

test("a tail that is not a carton number of this House is not accepted", () => {
    assert.equal(qa.labelCode("48408154310007", expected, job), "48408154310007"); // only 6 cartons
    assert.equal(qa.labelCode("48408154310000", expected, job), "48408154310000");
    assert.equal(qa.labelCode("484081543112345", expected, job), "484081543112345");
    assert.equal(qa.labelCode("4840815999", expected, job), "4840815999");
});

test("tag with one carton and QA with another carton of the same House both pass", () => {
    const db = { jobs: [{ ...job, status: "HouseIdentified" }] };
    const target = db.jobs[0];
    const at = new Date().toISOString();
    const tag = qa.tagPlan(db, target, { id: "T1", role: "Tagging_Staff" }, { tagMode: "Single", expectedRevision: 0 }, [{ barcodes: ["48408154310001"], imageHash: "a" }], at);
    assert.equal(tag.tags[0].barcode, "4840815431");
    qa.applyTag(target, tag);
    const ok = qa.approvalPlan(db, target, { id: "Q1", role: "QA_Inspector" }, { expectedRevision: 1 }, [{ barcodes: ["48408154310004"], imageHash: "b" }], at);
    assert.equal(ok.tags[0].barcode, "4840815431");
});

test("mobile and web House fields read House+carton as the House", () => {
    for (const file of ["../public/legacy/mobile.js", "../public/legacy/app.js"]) {
        const src = readFileSync(new URL(file, import.meta.url), "utf8");
        const start = src.indexOf("function normalizeHouseBarcode(");
        const fn = src.slice(start, src.indexOf("\n}\n", start) + 3);
        const ctx = vm.createContext({ state: { dashboard: { jobs: [] } } });
        vm.runInContext(fn, ctx);
        const norm = (v: string) => vm.runInContext(`normalizeHouseBarcode(${JSON.stringify(v)})`, ctx);
        assert.equal(norm("4840815431+0004"), "4840815431", file);
        assert.equal(norm("4840815431"), "4840815431", file);
        assert.equal(norm("SITUI-20261010-FULL02"), "SITUI-20261010-FULL02", file);
    }
});

test("a tag photo with the invoice, MAWB and shipper labels still reads the House", () => {
    const db = { jobs: [{ ...job, id: "J1", mawbNumber: "217-11519410", status: "HouseIdentified" }, { id: "J2", houseNumber: "4840815183", pieceCount: "4" }] };
    const at = new Date().toISOString();
    const actor = { id: "T1", role: "WH_Staff" };
    const plan = qa.tagPlan(db, db.jobs[0], actor, { expectedRevision: 0 }, [{ barcodes: ["21711519410", "48408154310002", "INV558812", "4974019"], imageHash: "a" }], at);
    assert.equal(plan.tags[0].barcode, "4840815431");
    // Another House's carton, or any other House-like number, in the same photo is rejected.
    assert.throws(() => qa.tagPlan(db, db.jobs[0], actor, { expectedRevision: 0 }, [{ barcodes: ["48408154310002", "48408151830001"], imageHash: "b" }], at), /หลายเลข/);
    assert.throws(() => qa.tagPlan(db, db.jobs[0], actor, { expectedRevision: 0 }, [{ barcodes: ["48408154310002", "4849999999"], imageHash: "d" }], at), /หลายเลข/);
    // A photo with no label of this House is rejected.
    assert.throws(() => qa.tagPlan(db, db.jobs[0], actor, { expectedRevision: 0 }, [{ barcodes: ["21711519410", "INV558812"], imageHash: "c" }], at), /ไม่ตรงกับ House/);
});

test("camera scans in inbound and move read a carton label without the +", () => {
    for (const file of ["../public/legacy/mobile.js", "../public/legacy/app.js"]) {
        const src = readFileSync(new URL(file, import.meta.url), "utf8");
        const start = src.indexOf("function normalizeHouseBarcode(");
        const fn = src.slice(start, src.indexOf("\n}\n", start) + 3);
        const jobs = [{ houseNumber: "4840815431", pieceCount: 6 }, { houseNumber: "21711519410", pieceCount: 2 }];
        const ctx = vm.createContext({ state: { dashboard: { jobs } } });
        vm.runInContext(fn, ctx);
        const norm = (v: string) => vm.runInContext(`normalizeHouseBarcode(${JSON.stringify(v)})`, ctx);
        assert.equal(norm("48408154310004"), "4840815431", file);
        assert.equal(norm("48408154310006"), "4840815431", file);
        assert.equal(norm("48408154310007"), "48408154310007", file); // only 6 cartons
        assert.equal(norm("21711519410"), "21711519410", file); // a whole known House stays as is
        assert.equal(norm("48408159990004"), "48408159990004", file); // House not loaded
    }
});
