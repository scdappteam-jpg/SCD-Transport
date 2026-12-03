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
