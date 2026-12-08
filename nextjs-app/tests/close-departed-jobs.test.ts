import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const risk = require('../src/server/flight-risk.cjs');
const closeDeparted = require('../src/server/close-departed.cjs');
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const admin = { id: 'u_admin', role: 'Admin', name: 'Admin' };
const NOW = '2026-12-08T03:00:00.000Z';
const nowMs = Date.parse(NOW);
const hours = (h: number) => new Date(nowMs + h * 3600000).toISOString();

test('flight risk: Breached until the flight leaves, then FlightDeparted (no alert)', () => {
    const job = { houseNumber: 'H1', status: 'Pending', flightNo: 'TG100', flightTime: hours(2) };
    assert.equal(risk.derive(job, nowMs).flightRiskStatus, 'Breached'); // 14h WH3 deadline passed, flight still ahead
    const left = { ...job, flightTime: hours(-1) };
    assert.equal(risk.derive(left, nowMs).flightRiskStatus, 'FlightDeparted');
    assert.equal(risk.ALERT_STATUSES.has('FlightDeparted'), false);
    const db = { jobs: [left], alerts: [] as unknown[] };
    risk.refresh(db, { now: nowMs });
    assert.equal(db.alerts.length, 0);
    // cutoff-only job: the cutoff counts as departure
    assert.equal(risk.derive({ houseNumber: 'H2', status: 'Pending', cargoCutoffAt: hours(-3) }, nowMs).flightRiskStatus, 'FlightDeparted');
    // terminal workflow keeps its own status
    assert.equal(risk.derive({ ...left, status: 'XRayPassed' }, nowMs).flightRiskStatus, 'TerminalReached');
});

type Job = Record<string, unknown> & { houseNumber: string; status: string };
const db = (): { jobs: Job[]; alerts: { houseNumber: string }[] } => ({
    jobs: [
        { houseNumber: 'OLD-1', status: 'Pending', flightTime: hours(-30) },
        { houseNumber: 'OLD-2', status: 'CSApproved', cargoCutoffAt: hours(-5) },
        { houseNumber: 'OLD-DRIVER', status: 'Pending', flightTime: hours(-30), driverId: 'd1' },
        { houseNumber: 'OLD-DOCK', status: 'WaitingForDock', flightTime: hours(-30) },
        { houseNumber: 'FUTURE', status: 'Pending', flightTime: hours(5) },
        { houseNumber: 'NO-TIME', status: 'Pending' }
    ],
    alerts: [{ houseNumber: 'OLD-1' }, { houseNumber: 'FUTURE' }]
});

test('close-departed: dry run lists only never-started jobs whose flight left, changes nothing', () => {
    const d = db();
    const r = closeDeparted.close(d, admin, { dryRun: true }, NOW);
    assert.equal(r.count, 2);
    assert.deepEqual(r.houseNumbers.sort(), ['OLD-1', 'OLD-2']);
    assert.equal(d.jobs[0].status, 'Pending');
});

test('close-departed: closes as Completed with a reason, keeps everything else', () => {
    const d = db();
    const r = closeDeparted.close(d, admin, { confirmCount: 2 }, NOW);
    assert.equal(r.count, 2);
    const by: Record<string, Job> = Object.fromEntries(d.jobs.map(j => [j.houseNumber, j]));
    assert.equal(by['OLD-1'].status, 'Completed');
    assert.equal(by['OLD-1'].closedFromStatus, 'Pending');
    assert.equal(by['OLD-1'].completedReason, 'เลยเวลาบินแล้ว ส่งออกนอกระบบ');
    assert.equal(by['OLD-2'].status, 'Completed');
    for (const h of ['OLD-DRIVER', 'OLD-DOCK', 'FUTURE', 'NO-TIME']) assert.notEqual(by[h].status, 'Completed', h);
    assert.deepEqual(d.alerts.map(a => a.houseNumber), ['FUTURE']);
});

test('close-departed: Admin only, and refuses a stale count', () => {
    assert.throws(() => closeDeparted.close(db(), { id: 'x', role: 'Executive' }, { dryRun: true }, NOW), /เฉพาะ Admin/);
    assert.throws(() => closeDeparted.close(db(), admin, { confirmCount: 5 }, NOW), /จำนวนงานเปลี่ยนไปแล้ว/);
    assert.throws(() => closeDeparted.close(db(), admin, {}, NOW), /จำนวนงานเปลี่ยนไปแล้ว/);
});

test('route is wired', () => {
    const api = read('../src/server/legacy-api.cjs');
    assert.match(api, /pathname === "\/api\/admin\/close-departed-jobs"/);
    assert.match(api, /closeDeparted\.close\(db, actor, payload, nowIso\(\)\)/);
});

test('flight risk ignores a cutoff left over from an earlier flight', () => {
    const job = { houseNumber: 'H3', status: 'Pending', flightNo: 'SK974', flightTime: hours(100), cargoCutoffAt: hours(-200) };
    const r = risk.derive(job, nowMs);
    assert.equal(r.flightRiskStatus, 'OnTrack');
    assert.equal(r.effectiveAirportDueAt, new Date(Date.parse(hours(100)) - 14 * 3600000).toISOString());
    // a real cutoff within 48h of the flight still counts (and is earlier than ETD-14h here)
    const real = risk.derive({ ...job, cargoCutoffAt: hours(80) }, nowMs);
    assert.equal(real.effectiveAirportDueAt, new Date(Date.parse(hours(80)) - 3600000).toISOString());
    // cutoff after the ETD is ignored too
    assert.equal(risk.derive({ ...job, cargoCutoffAt: hours(101) }, nowMs).effectiveAirportDueAt, r.effectiveAirportDueAt);
});
