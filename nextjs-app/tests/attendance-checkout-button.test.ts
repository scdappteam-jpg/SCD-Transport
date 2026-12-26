import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const shift = require('../src/server/attendance-shift.cjs');
type Loose = ReturnType<typeof JSON.parse>;
const mobile = readFileSync(new URL('../public/legacy/mobile.js', import.meta.url), 'utf8');
const between = (from: string, to: string) => mobile.slice(mobile.indexOf(from), mobile.indexOf(to));

// The real status code from mobile.js on a very small fake screen.
function phone(reply: () => unknown) {
    const nodes: Record<string, Loose> = {};
    const node = (): Loose => ({ hidden: true, style: {}, className: '', textContent: '', active: true,
        classList: { contains: () => true, toggle() {}, add() {} }, setAttribute() {}, addEventListener() {},
        querySelector: () => node(), insertAdjacentElement(_: string, el: Loose) { nodes[el.id] = el; } });
    for (const id of ['attStatusBadge', 'attCheckinBtn', 'attCheckoutBtn', 'tab-attendance']) nodes[id] = node();
    nodes.attCheckinBtn.hidden = false;
    nodes.attCheckoutBtn.parentElement = node();
    const timers: Array<() => void> = [];
    const ctx: Loose = vm.createContext({
        attState: { busy: false }, $: (sel: string) => nodes[sel.slice(1)] || null, currentUser: () => ({ id: 'u1' }),
        document: { visibilityState: 'visible', createElement: node }, calls: 0,
        api: async () => { ctx.calls += 1; return reply(); },
        setTimeout: (fn: () => void) => timers.push(fn), clearTimeout() {},
        renderAttLastLine() {}, renderAttShortNote() {}, renderSimulatedCheckinControl() {}, renderAttShiftPicker() {},
        setAttDayDone: (r: unknown) => { ctx.attState.todayDone = r; }, renderAttendanceDayDone: (r: unknown) => { ctx.dayDone = r; },
        startAttendanceLocationTracking() {}, stopAttendanceLocationTracking() {}, stopAttCamera() {}, formatBangkokMobile: String
    });
    vm.runInContext(between('function refreshAttendanceOnReturn()', '// Full-size view of a small photo') + between('function renderAttendanceStatus(record)', '// Attendance location: satellite GPS first'), ctx);
    return { ctx, nodes, timers };
}

const inAt = '2026-01-05T12:00:00.000Z'; // 19:00 Bangkok
const outMs = Date.parse('2026-01-06T01:00:00.000Z'); // 08:00 next day, 13 hours
const record = { id: 'A1', userId: 'u1', date: '2026-01-05', checkInTime: inAt };

test('19:00 to 08:00 shows the check-out button, even when the first load fails', async () => {
    let down = true;
    const p = phone(() => { if (down) throw new Error('slow network'); return { records: shift.todayRecords([record], outMs) }; });
    await p.ctx.loadAttendanceStatus();
    assert.equal(p.nodes.attCheckoutBtn.hidden, false, 'check-out is offered while the status is unknown');
    assert.equal(p.nodes.attStatusUnknown.hidden, false);
    down = false;
    await p.timers[0]();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(p.nodes.attStatusUnknown.hidden, true);
    assert.equal(p.nodes.attCheckoutBtn.hidden, false);
    assert.equal(p.nodes.attCheckinBtn.hidden, true);
    assert.equal(p.ctx.dayDone, null);
});

test('coming back to an open app asks again, but not in the middle of a check-in or check-out', async () => {
    let records: unknown[] = [];
    const p = phone(() => ({ records }));
    await p.ctx.loadAttendanceStatus();
    assert.equal(p.nodes.attCheckoutBtn.hidden, true);
    records = shift.todayRecords([record], outMs);
    p.ctx.attState.busy = true;
    p.ctx.refreshAttendanceOnReturn();
    assert.equal(p.ctx.calls, 1);
    p.ctx.attState.busy = false;
    p.ctx.refreshAttendanceOnReturn();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(p.nodes.attCheckoutBtn.hidden, false);
});

test('a later failed load keeps the screen that was already right', async () => {
    let down = false;
    const p = phone(() => { if (down) throw new Error('offline'); return { records: [] }; });
    await p.ctx.loadAttendanceStatus();
    down = true;
    await p.ctx.loadAttendanceStatus();
    assert.equal(p.nodes.attCheckoutBtn.hidden, true);
});

test('clocking in or out without internet is refused instead of queued', () => {
    const api = between('async function api(path', '// Offline saves: own queue');
    assert.ok(api.indexOf('path === "/api/attendance/checkin" || path === "/api/attendance/checkout"') > 0);
    assert.ok(api.indexOf('path === "/api/attendance/checkin"') < api.indexOf('mobileOfflineQueue.enqueue'));
});
