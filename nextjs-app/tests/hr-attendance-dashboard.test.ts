import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose rows from CommonJS modules and vm contexts
type Row = any;
type Cell = { all: Row[]; came: Row[]; absent: Row[]; sick: Row[]; leave: Row[] };
const require = createRequire(import.meta.url);
const { dayView } = require('../src/server/attendance-dashboard.cjs');
const hrSecurity = require('../src/server/hr-security.cjs');

function fixture() {
    const users = [
        { id: 'u_admin', role: 'Admin', status: 'Active', code: 'ADMIN' },
        { id: 'u_lead', role: 'WH3_TeamLeader', status: 'Active', code: 'T100', name: 'หัวหน้าทดสอบ' },
        { id: 'u_a', role: 'WH_Staff', status: 'Active', code: 'T001', name: 'ทดสอบ เอ' },
        { id: 'u_b', role: 'WH_Staff', status: 'Active', code: 'T002', name: 'ทดสอบ บี' },
        { id: 'u_c', role: 'Driver', status: 'Active', code: 'T003', name: 'ทดสอบ ซี' },
        { id: 'u_old', role: 'WH_Staff', status: 'Inactive', code: 'T004', name: 'ทดสอบ ออกแล้ว' },
        { id: 'u_sit', role: 'Team_Transport', status: 'Active', code: 'SIT_TEST_01', name: 'บัญชีทดสอบ' },
    ];
    return {
        users,
        hr: {
            employeeProfiles: { u_a: { department: 'คลังสินค้า WH3', supervisorId: 'u_lead' }, u_b: { department: 'คลังสินค้า WH3' } },
            leaveRequests: [
                { employeeId: 'u_b', type: 'sick', status: 'pendingLead', startDate: '2026-12-17', endDate: '2026-12-17' },
                { employeeId: 'u_c', type: 'personal', status: 'rejected', startDate: '2026-12-17', endDate: '2026-12-17' },
            ],
        },
        attendance: [
            { id: 'A1', userId: 'T001', date: '2026-12-17', checkInTime: '2026-12-17T02:20:00.000Z', shiftName: 'WH เช้า', shiftLateMinutes: 20 },
            { id: 'A2', userId: 'u_c', date: '2026-12-17', checkInTime: '2026-12-17T01:00:00.000Z', checkOutTime: '2026-12-17T10:00:00.000Z', attendanceStatus: 'driver_mobile' },
            { id: 'A3', userId: 'SIT_TEST_01', date: '2026-12-17', checkInTime: '2026-12-17T01:00:00.000Z' },
            { id: 'A4', userId: 'u_b', date: '2026-12-17', checkInTime: '2026-12-17T01:00:00.000Z', isSimulation: true },
            { id: 'A5', userId: 'T002', date: '2026-12-16', checkInTime: '2026-12-16T01:00:00.000Z' },
        ],
    };
}

const admin = { id: 'u_admin', role: 'Admin' };

test('one day: roster without test or closed accounts, check-ins matched by code or id', () => {
    const view = dayView(fixture(), admin, '2026-12-17', { canView: hrSecurity.canView, nowIso: '2026-12-17T04:30:00.000Z' });
    assert.deepEqual(view.roster.map((p: Row) => p.code).sort(), ['T001', 'T002', 'T003', 'T100']);
    assert.deepEqual(view.rows.map((r: Row) => r.recordId), ['A2', 'A1']);
    const a1 = view.rows.find((r: Row) => r.recordId === 'A1');
    assert.equal(a1.code, 'T001');
    assert.equal(a1.department, 'คลังสินค้า WH3');
    assert.equal(a1.lateMinutes, 20);
    assert.equal(view.rows.find((r: Row) => r.recordId === 'A2').driver, true);
    assert.equal(view.roster.find((p: Row) => p.code === 'T003').department, 'ไม่ระบุแผนก');
    assert.equal(view.generatedAt, '2026-12-17T04:30:00.000Z');
});

test('leave counts only when active (approved or pending) on that day', () => {
    const view = dayView(fixture(), admin, '2026-12-17', { canView: hrSecurity.canView });
    assert.deepEqual(view.roster.find((p: Row) => p.code === 'T002').leave, { type: 'sick', status: 'pendingLead', part: 'full' });
    assert.equal(view.roster.find((p: Row) => p.code === 'T003').leave, null);
});

test('a team lead sees only their own team and themselves', () => {
    const view = dayView(fixture(), { id: 'u_lead', role: 'WH3_TeamLeader' }, '2026-12-17', { canView: hrSecurity.canView });
    assert.deepEqual(view.roster.map((p: Row) => p.code).sort(), ['T001', 'T100']);
    assert.deepEqual(view.rows.map((r: Row) => r.code), ['T001']);
});

test('bad date or no sign-in is refused', () => {
    assert.throws(() => dayView(fixture(), admin, '17/12/2026', { canView: hrSecurity.canView }), /YYYY-MM-DD/);
    assert.throws(() => dayView(fixture(), null, '2026-12-17', { canView: hrSecurity.canView }), (e: Row) => e.statusCode === 401);
});

test('endpoint is wired and open to limited accounts (data is scoped)', () => {
    const api = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
    const access = readFileSync(new URL('../src/server/staff-access.cjs', import.meta.url), 'utf8');
    assert.match(api, /pathname === '\/api\/hr\/attendance-dashboard'[\s\S]{0,300}attendanceDashboard\.dayView\(db, sessionUser\(db, req\), date, \{ canView: hrSecurity\.canView/);
    assert.match(access, /'\/api\/hr\/attendance-dashboard'/);
});

test('browser summary: late excludes drivers, people on leave are not "not in", open = no check-out', () => {
    const code = readFileSync(new URL('../public/legacy/hr-attendance-dash.js', import.meta.url), 'utf8');
    const ctx: Record<string, Row> = { document: { getElementById: () => null, querySelector: () => null }, Date, Intl, Math, Promise, setTimeout, URL, Blob };
    ctx.window = ctx;
    vm.runInNewContext(code, ctx);
    const view = dayView(fixture(), admin, '2026-12-17', { canView: hrSecurity.canView });
    view.rows.push({ ...view.rows[1], recordId: 'A1b', checkInTime: '2026-12-17T08:00:00.000Z' });
    const s = JSON.parse(JSON.stringify(ctx.window.HrAttDash.summarize(view), (k, v) => v instanceof Set ? [...v] : v));
    const live = ctx.window.HrAttDash.summarize(view);
    assert.deepEqual(s.checkedIn.map((r: Row) => r.code).sort(), ['T001', 'T003']);
    assert.deepEqual(s.onLeave.map((p: Row) => p.code), ['T002']);
    assert.deepEqual(s.notIn.map((p: Row) => p.code), ['T100']);
    assert.deepEqual(s.late.map((r: Row) => r.code), ['T001']);
    assert.deepEqual(s.open.map((r: Row) => r.code), ['T001']);
    const depts = JSON.parse(JSON.stringify(ctx.window.HrAttDash.departments(live)));
    assert.equal(depts.find((d: Row) => d.name === 'คลังสินค้า WH3').roster, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.window.HrAttDash.shifts(live).map(([name, people]: Row) => [name, people.length]))), [['คนขับ (ไม่มีกะ)', 1], ['WH เช้า', 1]]);
});

test('HR page has the tab, the pane, the stylesheet and the script', () => {
    const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../public/legacy/app.js', import.meta.url), 'utf8');
    assert.match(html, /data-hr-tab="dashboard"[^>]*>ภาพรวมเข้างาน</);
    assert.match(html, /hr-attendance-dash\.css\?v=/);
    assert.match(html, /<script src="hr-attendance-dash\.js\?v=/);
    assert.match(app, /if \(el\.id === "hrAttDash"\) return "dashboard";/);
    assert.match(app, /window\.renderHrAttDash\?\.\(\);/);
});

test('usual shift: people who did not come are placed by the shift they used most in the 14 days before', () => {
    const db: Row = fixture();
    db.attendance.push(
        { id: 'H1', userId: 'u_b', date: '2026-12-10', checkInTime: '2026-12-10T11:00:00.000Z', shiftStart: '18:00' },
        { id: 'H2', userId: 'u_b', date: '2026-12-11', checkInTime: '2026-12-11T11:00:00.000Z', shiftStart: '18:00' },
        { id: 'H3', userId: 'u_b', date: '2026-12-12', checkInTime: '2026-12-12T02:00:00.000Z', shiftStart: '09:00' },
        { id: 'H4', userId: 'u_lead', date: '2026-11-20', checkInTime: '2026-11-20T02:00:00.000Z', shiftStart: '09:00' },
    );
    const view = dayView(db, admin, '2026-12-17', { canView: hrSecurity.canView });
    const by = (code: string) => view.roster.find((p: Row) => p.code === code).usualPeriod;
    assert.equal(by('T002'), 'night');
    assert.equal(by('T100'), '', 'older than 14 days does not count');
    assert.equal(by('T003'), 'driver');
});

test('end-of-day summary: shift × WH / Terminal / others with came, absent, sick and other leave', () => {
    const code = readFileSync(new URL('../public/legacy/hr-attendance-dash.js', import.meta.url), 'utf8');
    const ctx: Record<string, Row> = { document: { getElementById: () => null, querySelector: () => null }, Date, Intl, Math, Promise, setTimeout, URL, Blob };
    ctx.window = ctx;
    vm.runInNewContext(code, ctx);
    const H = ctx.window.HrAttDash;
    assert.deepEqual([H.groupOf('คลังสินค้า WH3'), H.groupOf('Terminal'), H.groupOf('ขนส่ง')], ['WH', 'Terminal', 'อื่น ๆ']);
    const view = {
        date: '2026-12-16', generatedAt: '2026-12-16T16:00:00.000Z',
        roster: [
            { id: 'a', code: 'T1', department: 'คลังสินค้า WH3', role: 'WH_Staff', usualPeriod: 'morning', leave: null },
            { id: 'b', code: 'T2', department: 'คลังสินค้า WH3', role: 'WH_Staff', usualPeriod: 'morning', leave: { type: 'sick', status: 'approved' } },
            { id: 'c', code: 'T3', department: 'คลังสินค้า WH3', role: 'WH_Staff', usualPeriod: 'morning', leave: null },
            { id: 'd', code: 'T4', department: 'Terminal', role: 'Terminal', usualPeriod: 'night', leave: { type: 'personal', status: 'pendingLead' } },
            { id: 'e', code: 'T5', department: 'Terminal', role: 'Terminal', usualPeriod: 'morning', leave: null },
            { id: 'f', code: 'T6', department: 'ขนส่ง', role: 'Driver', usualPeriod: 'driver', leave: null },
        ],
        rows: [
            { id: 'a', code: 'T1', department: 'คลังสินค้า WH3', period: 'morning', checkInTime: '2026-12-16T02:00:00.000Z', lateMinutes: 0 },
            { id: 'e', code: 'T5', department: 'Terminal', period: 'night', checkInTime: '2026-12-16T11:00:00.000Z', lateMinutes: 0 },
            { id: 'f', code: 'T6', department: 'ขนส่ง', period: 'driver', driver: true, checkInTime: '2026-12-16T01:00:00.000Z', lateMinutes: 0 },
        ],
    };
    const d = H.daily(H.summarize(view));
    const n = (c: Cell) => [c.all.length, c.came.length, c.absent.length, c.sick.length, c.leave.length];
    assert.deepEqual(n(d.cell('morning', 'WH')), [3, 1, 1, 1, 0]);
    assert.deepEqual(n(d.cell('night', 'Terminal')), [2, 1, 0, 0, 1], 'a check-in moves the person to the shift they actually worked');
    assert.deepEqual(n(d.cell('driver')), [1, 1, 0, 0, 0]);
    assert.deepEqual(n(d.cell()), [6, 3, 1, 1, 1]);
    const rows = JSON.parse(JSON.stringify(H.summaryRows(d)));
    assert.deepEqual(rows[0], ['ช่วงกะ', 'แผนก', 'ทั้งหมด', 'มา', 'ไม่มา', 'ลาป่วย', 'ลาอื่น', '% มา']);
    assert.deepEqual(rows.at(-1), ['รวมทั้งหมด', '', 6, 3, 1, 1, 1, '50%']);
    assert.ok(rows.some((r: Row) => r[0] === 'กะเช้า รวม' && r[2] === 3));
});

test('Excel export is a real .xlsx: zip with workbook, styles and one sheet per list, valid CRCs', async () => {
    const zlib = await import('node:zlib');
    const code = readFileSync(new URL('../public/legacy/xlsx-lite.js', import.meta.url), 'utf8');
    const ctx: Record<string, Row> = { TextEncoder, Uint8Array, Uint32Array, DataView, ArrayBuffer, String, Number, Math };
    ctx.window = ctx;
    vm.runInNewContext(code, ctx);
    const bytes = Buffer.from(ctx.window.XlsxLite.build([
        { name: 'สรุปรายวัน', title: 'สรุป', rows: [['กะ', 'ทั้งหมด'], ['เช้า', 9], ['<&> "x"', '']] },
        { name: 'มา', rows: [['รหัส'], ['T1']] },
        { name: 'มา', rows: [['รหัส']] },
    ]));
    assert.equal(bytes.readUInt32LE(0), 0x04034b50);
    const entries: Record<string, string> = {};
    for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50;) {
        const crc = bytes.readUInt32LE(at + 14), size = bytes.readUInt32LE(at + 18), nameLen = bytes.readUInt16LE(at + 26);
        const name = bytes.subarray(at + 30, at + 30 + nameLen).toString('utf8');
        const data = bytes.subarray(at + 30 + nameLen, at + 30 + nameLen + size);
        if (typeof (zlib as Row).crc32 === 'function') assert.equal((zlib as Row).crc32(data), crc, name);
        entries[name] = data.toString('utf8');
        at += 30 + nameLen + size;
    }
    assert.deepEqual(Object.keys(entries).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml'].sort());
    assert.match(entries['xl/workbook.xml'], /name="สรุปรายวัน"[\s\S]*name="มา"[\s\S]*name="มา 2"/);
    assert.match(entries['xl/worksheets/sheet1.xml'], /<c r="B3" s="0"><v>9<\/v><\/c>/);
    assert.match(entries['xl/worksheets/sheet1.xml'], /&lt;&amp;&gt; &quot;x&quot;/);
    assert.match(entries['xl/worksheets/sheet1.xml'], /<pane ySplit="2"/);
});

test('every export on the dashboard is Excel (no CSV left)', () => {
    const code = readFileSync(new URL('../public/legacy/hr-attendance-dash.js', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../public/legacy/index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(code, /text\/csv|\.csv`/);
    assert.match(code, /data-had="xlsx-all">Export Excel ทั้งหมด</);
    assert.match(code, /data-had="xlsx-list">Export Excel</);
    assert.ok(html.indexOf('xlsx-lite.js') < html.indexOf('hr-attendance-dash.js'));
});

test('picture export: button next to Excel, draws KPI boxes, Thai full date and the shift table', () => {
    const code = readFileSync(new URL('../public/legacy/hr-attendance-dash.js', import.meta.url), 'utf8');
    assert.match(code, /data-had="png">บันทึกเป็นรูป</);
    assert.match(code, /if \(act === "png"\) return exportImage\(\);/);
    assert.match(code, /dateStyle: "full"/);
    assert.match(code, /rows: summaryRows\(daily\(s\)\)/);
    assert.match(code, /a\.download = `สรุปเข้างาน-\$\{dash\.date\}\.png`/);
    assert.match(code, /name: "ภาพรวม"/, 'Excel workbook starts with the KPI sheet');
});

test('picture export covers the whole tab: hours, shifts picked and departments too', () => {
    const code = readFileSync(new URL('../public/legacy/hr-attendance-dash.js', import.meta.url), 'utf8');
    for (const title of ['สรุปรายวัน · แยกกะและแผนก', 'เวลาเช็คอิน', 'กะที่เลือก', 'แยกตามแผนก']) assert.ok(code.includes(`section("${title}"`), title);
    assert.match(code, /hours: hourCounts\(s, /);
    assert.match(code, /shiftList: shifts\(s\)/);
    assert.match(code, /depts: departments\(s\)/);
});
