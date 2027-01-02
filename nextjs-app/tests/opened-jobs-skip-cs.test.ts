import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const server = fs.readFileSync(path.join(root, "src/server/legacy-api.cjs"), "utf8");
const cs = require("../src/server/cs-dispatch.cjs");
const { problemsMessage } = require("../src/server/billing-match.cjs");
type Job = Record<string, unknown>;
const at = "2026-12-30T00:00:00.000Z";

async function call(route: string, payload: Job, jobs: Job[]) {
  const db = { jobs, users: [{ id: "D", name: "Driver", role: "Driver", vehiclePlate: "P-1" }] };
  const a = server.indexOf(`    if (req.method === "POST" && pathname === "${route}")`), b = server.indexOf("\n    if (req.method ===", a + 12);
  const find = (_db: unknown, h: string) => jobs.find(j => j.houseNumber === h);
  const context = vm.createContext({
    req: { method: "POST" }, res: {}, pathname: route, db, parseBody: async () => payload, requireSessionRole: () => ({ id: "T", name: "Transport" }),
    adminCancel: require("../src/server/admin-cancel.cjs"), findJob: find, csDispatch: cs, startAtWh3: require("../src/server/start-at-wh3.cjs"), nowIso: () => at, createAlert: async () => {}, writeDb: () => {},
    normalizeJob: (j: Job) => j, mutationDashboard: () => ({}), normalizePickupItems: (r: unknown) => Array.isArray(r) ? r : [],
    upsertJob: (_db: unknown, p: Job) => { let j = find(db, String(p.houseNumber)); if (!j) { j = { houseNumber: p.houseNumber }; jobs.push(j); } return Object.assign(j, p, { pickupItems: [] }); },
    sendJson: (_r: unknown, status: number, body: Job) => ({ status, body })
  });
  return vm.runInContext(`(async()=>{${server.slice(a, b)}})()`, context) as Promise<{ status: number; body: Job & { job: Job; jobs: Job[] } }>;
}

test("a job opened by hand passes at once and is issued when it has a driver", async () => {
  const { body } = await call("/api/admin/job", { houseNumber: "H1", driverId: "D" }, []);
  assert.equal(body.pendingCs, undefined);
  assert.equal(body.job.csConfirmed, true);
  assert.equal(body.job.csConfirmedBy, "Transport");
  assert.equal(body.job.cargoIssuedAt, at);
});

test("without a driver it passes but waits for one, never issued to nobody", async () => {
  const one = await call("/api/admin/job", { houseNumber: "H1" }, []);
  assert.equal(one.body.job.csConfirmed, true);
  assert.equal(one.body.job.cargoIssuedAt, undefined);
  const many = await call("/api/admin/job-batch", { pickupItems: [{ houseNumber: "H2" }, { houseNumber: "H3" }] }, []);
  assert.equal(many.body.pendingCs, false);
  assert.ok(many.body.jobs.every(j => j.csConfirmed === true && !j.cargoIssuedAt));
  const urgent = await call("/api/transport/emergency-job", { houseNumber: "H4" }, []);
  assert.equal(urgent.body.job.csConfirmed, true);
});

test("a rejected job still waits for a person to confirm it", async () => {
  for (const route of ["/api/admin/job", "/api/transport/emergency-job"]) {
    const { body } = await call(route, { houseNumber: "H1", driverId: "D", confirmEdit: true }, [{ houseNumber: "H1", csRejected: true, csConfirmed: false }]);
    assert.equal(body.job.csConfirmed, false);
    assert.equal(body.job.cargoIssuedAt, undefined);
  }
});

test("billing no longer asks a confirmed hand-opened job for CS evidence", () => {
  const a = server.indexOf("function billingDocumentStatus("), b = server.indexOf("\n}\n", a) + 2;
  const status = vm.runInNewContext(`(${server.slice(a, b)})`);
  const blockers = (job: Job) => [...status({ attachments: [] }, { manualExtra: true, ...job }).blockers];
  assert.ok(!blockers({ csConfirmed: true }).includes("missing_cs_evidence"));
  assert.ok(blockers({ csConfirmed: false }).includes("missing_cs_evidence"));
  assert.ok(blockers({ csConfirmed: true, csRejected: true }).includes("missing_cs_evidence"));
});

test("a refused billing review is written in Thai, not codes", () => {
  assert.match(server, /error: billingMatch\.problemsMessage\(\[ \{ houseNumber: job\.houseNumber, documents: docs \} \]\)/);
  assert.equal(problemsMessage([{ houseNumber: "H1", documents: { blockers: ["missing_weight_record"] } }]), "เอกสารวางบิลยังไม่ครบ: H1 ยังไม่มีบันทึกน้ำหนัก");
});
