/* HR page, tab "ภาพรวมเข้างาน": one day of check-ins compared with the day
 * before. Every number is a button that opens the list of people behind it.
 * Data: GET /api/hr/attendance-dashboard?date=YYYY-MM-DD (scoped on the server
 * like the attendance history, so a team lead sees only their team). */
(function () {
    const LATE_MIN = 15;          // late = more than this many minutes after the shift start
    const WRONG_SHIFT_MIN = 180;  // this late is most likely a wrong shift pick
    const dash = { date: "", data: null, prev: null, list: null, search: "", loading: false, requestId: 0 };

    const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const bkk = iso => new Date(Date.parse(iso) + 7 * 3600e3);
    const hhmm = iso => iso ? bkk(iso).toISOString().slice(11, 16) : "";
    const hourOf = iso => bkk(iso).getUTCHours();
    const minuteOfDay = iso => { const d = bkk(iso); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
    const todayBkk = () => bkk(new Date().toISOString()).toISOString().slice(0, 10);
    const shiftDay = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * 864e5).toISOString().slice(0, 10);
    const thaiDate = date => { try { return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z")); } catch (_) { return date; } };
    const pct = (n, d) => d ? Math.round(n / d * 100) + "%" : "–";
    const LEAVE_TYPE = { sick: "ลาป่วย", personal: "ลากิจ", vacation: "ลาพักร้อน", other: "ลาอื่น ๆ" };
    const LEAVE_STATUS = { approved: "อนุมัติแล้ว", pendingLead: "รอหัวหน้า", pendingExecutive: "รอผู้บริหาร", pendingHr: "รอ HR" };

    async function load(date) {
        const id = ++dash.requestId;
        dash.loading = true; dash.date = date; render();
        try {
            const [data, prev] = await Promise.all([
                api("/api/hr/attendance-dashboard?date=" + encodeURIComponent(date), null, "GET"),
                api("/api/hr/attendance-dashboard?date=" + encodeURIComponent(shiftDay(date, -1)), null, "GET").catch(() => null),
            ]);
            if (id !== dash.requestId) return;
            dash.data = data; dash.prev = prev; dash.loadedAt = Date.now(); dash.error = "";
        } catch (error) {
            if (id !== dash.requestId) return;
            dash.data = null; dash.prev = null;
            dash.error = error.message || "โหลดข้อมูลไม่สำเร็จ";
        } finally {
            if (id === dash.requestId) { dash.loading = false; render(); }
        }
    }

    // Counts and the people behind each one.
    function summarize(data) {
        const rows = data.rows || [], roster = data.roster || [];
        const inIds = new Set(rows.map(r => r.id));
        const firstRow = new Map();
        rows.forEach(r => { if (!firstRow.has(r.id)) firstRow.set(r.id, r); });
        const checkedIn = [...firstRow.values()];
        const onLeave = roster.filter(p => p.leave && !inIds.has(p.id));
        const notIn = roster.filter(p => !inIds.has(p.id) && !p.leave);
        const late = checkedIn.filter(r => !r.driver && r.lateMinutes > LATE_MIN);
        const open = checkedIn.filter(r => !r.checkOutTime);
        return { rows, roster, checkedIn, onLeave, notIn, late, open, inIds };
    }

    function departments(s) {
        const map = new Map();
        const row = name => { if (!map.has(name)) map.set(name, { name, roster: 0, in: [], notIn: [], late: [], leave: [] }); return map.get(name); };
        s.roster.forEach(p => row(p.department).roster++);
        s.checkedIn.forEach(r => row(r.department).in.push(r));
        s.notIn.forEach(p => row(p.department).notIn.push(p));
        s.late.forEach(r => row(r.department).late.push(r));
        s.onLeave.forEach(p => row(p.department).leave.push(p));
        return [...map.values()].sort((a, b) => b.roster - a.roster || a.name.localeCompare(b.name, "th"));
    }

    function shifts(s) {
        const map = new Map();
        s.checkedIn.forEach(r => {
            const name = r.driver && !r.shiftName ? "คนขับ (ไม่มีกะ)" : (r.shiftName || "ไม่ได้เลือกกะ");
            if (!map.has(name)) map.set(name, []);
            map.get(name).push(r);
        });
        return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
    }

    // End-of-day summary: every roster person once, placed in a shift period
    // (the shift they checked in for, else the one they used most in the last
    // 14 days) and a department group, with what happened that day.
    const PERIODS = [["morning", "กะเช้า", "เริ่ม 04:00–11:59"], ["afternoon", "กะบ่าย", "เริ่ม 12:00–17:59"], ["night", "กะดึก", "เริ่ม 18:00–03:59"], ["driver", "คนขับ", "ไม่ต้องเลือกกะ"], ["unknown", "ไม่ทราบกะ", "ไม่มีเช็คอินใน 14 วันก่อน"]];
    const GROUPS = ["WH", "Terminal", "อื่น ๆ"];
    const STATUS = { came: "มา", absent: "ไม่มา", sick: "ลาป่วย", leave: "ลาอื่น" };
    const groupOf = dept => /terminal/i.test(dept) ? "Terminal" : /WH|คลัง/i.test(dept) ? "WH" : "อื่น ๆ";
    const periodLabel = key => (PERIODS.find(p => p[0] === key) || PERIODS[4])[1];

    function daily(s) {
        const first = new Map();
        s.rows.forEach(r => { if (!first.has(r.id)) first.set(r.id, r); });
        const people = s.roster.map(p => {
            const r = first.get(p.id);
            const period = (r && (r.period || (r.driver ? "driver" : ""))) || p.usualPeriod || (p.role === "Driver" ? "driver" : "") || "unknown";
            const status = r ? "came" : p.leave ? (p.leave.type === "sick" ? "sick" : "leave") : "absent";
            return { ...p, ...(r || {}), leave: p.leave, period, group: groupOf(p.department), status, guessed: !r };
        });
        const cell = (period, group) => {
            const list = people.filter(x => (!period || x.period === period) && (!group || x.group === group));
            const by = key => list.filter(x => x.status === key);
            return { all: list, came: by("came"), absent: by("absent"), sick: by("sick"), leave: by("leave") };
        };
        return { people, cell };
    }

    // Open a list: kind "in" rows (checked-in people) or "people" (roster entries).
    function openList(title, kind, people, note) {
        dash.list = { title, kind, people, note: note || "" };
        dash.search = "";
        render();
        document.getElementById("hrAttDashList")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function listHtml() {
        const list = dash.list;
        if (!list) return '<p class="had-hint">กดตัวเลขด้านบน แผนก กะ หรือแท่งเวลา เพื่อดูรายชื่อ</p>';
        const q = dash.search.trim().toLowerCase();
        const people = q ? list.people.filter(p => [p.code, p.name, p.nickname, p.department, p.shiftName].join(" ").toLowerCase().includes(q)) : list.people;
        if (list.kind === "day") return listHead(list, people, q) + (people.length ? `<div class="had-table-wrap"><table class="had-table"><thead><tr><th>รหัส</th><th>ชื่อ</th><th>แผนก</th><th>กะ</th><th>สถานะ</th><th>เข้า</th><th>ออก</th><th>หมายเหตุ</th></tr></thead><tbody>${people.map(p => `<tr><td class="had-code">${esc(p.code)}</td><td>${esc(p.name)}${p.nickname ? ` <small>(${esc(p.nickname)})</small>` : ""}</td><td>${esc(p.department)}</td><td>${p.shiftName ? esc(p.shiftName) : esc(periodLabel(p.period))}${p.guessed && p.period !== "unknown" ? ' <small>(กะที่ใช้ประจำ)</small>' : ""}</td><td>${statusTag(p)}</td><td class="had-num">${esc(hhmm(p.checkInTime))}</td><td class="had-num">${p.status === "came" ? (p.checkOutTime ? esc(hhmm(p.checkOutTime)) : '<span class="had-tag amber">ยังไม่ออก</span>') : ""}</td><td>${p.status === "came" ? noteFor(p) : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="had-hint">ไม่มีรายชื่อ</p>');
        const head = list.kind === "in"
            ? "<tr><th>รหัส</th><th>ชื่อ</th><th>แผนก</th><th>กะ</th><th>เข้า</th><th>ออก</th><th>หมายเหตุ</th></tr>"
            : "<tr><th>รหัส</th><th>ชื่อ</th><th>แผนก</th><th>ตำแหน่ง</th><th>หมายเหตุ</th></tr>";
        const body = people.map(p => list.kind === "in"
            ? `<tr><td class="had-code">${esc(p.code)}</td><td>${esc(p.name)}${p.nickname ? ` <small>(${esc(p.nickname)})</small>` : ""}</td><td>${esc(p.department)}</td><td>${esc(p.shiftName || (p.driver ? "คนขับ" : "–"))}${p.shiftStart ? ` <small>${esc(p.shiftStart)}–${esc(p.shiftEnd)}</small>` : ""}</td><td class="had-num">${esc(hhmm(p.checkInTime))}</td><td class="had-num">${p.checkOutTime ? esc(hhmm(p.checkOutTime)) : '<span class="had-tag amber">ยังไม่ออก</span>'}</td><td>${noteFor(p)}</td></tr>`
            : `<tr><td class="had-code">${esc(p.code)}</td><td>${esc(p.name)}${p.nickname ? ` <small>(${esc(p.nickname)})</small>` : ""}</td><td>${esc(p.department)}</td><td>${esc(p.role)}</td><td>${p.leave ? `<span class="had-tag blue">${esc(LEAVE_TYPE[p.leave.type] || "ลา")} · ${esc(LEAVE_STATUS[p.leave.status] || p.leave.status)}</span>` : ""}</td></tr>`).join("");
        return listHead(list, people, q) + `
            ${people.length ? `<div class="had-table-wrap"><table class="had-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>` : '<p class="had-hint">ไม่มีรายชื่อ</p>'}`;
    }

    function listHead(list, people, q) {
        return `<div class="had-list-head"><div><h3>${esc(list.title)} <span class="had-count">${people.length}${q ? " / " + list.people.length : ""} คน</span></h3>${list.note ? `<p class="had-hint">${esc(list.note)}</p>` : ""}</div>
            <div class="had-list-tools"><input type="search" id="hrAttDashSearch" placeholder="ค้นหา รหัส ชื่อ แผนก กะ" value="${esc(dash.search)}" aria-label="ค้นหาในรายชื่อ">
            <button type="button" class="ghost-button" data-had="xlsx-list">Export Excel</button><button type="button" class="ghost-button" data-had="close" aria-label="ปิดรายชื่อ">ปิด</button></div></div>`;
    }

    function statusTag(p) {
        const label = p.status === "absent" && dash.date === todayBkk() ? "ยังไม่มา" : STATUS[p.status];
        const tone = { came: "green", absent: "red", sick: "blue", leave: "blue" }[p.status];
        const extra = p.leave && p.status !== "came" ? ` · ${esc(LEAVE_STATUS[p.leave.status] || p.leave.status)}` : "";
        return `<span class="had-tag ${tone}">${esc(label)}${p.status === "leave" && p.leave ? " (" + esc(LEAVE_TYPE[p.leave.type] || "ลา") + ")" : ""}${extra}</span>`;
    }

    function noteFor(r) {
        const tags = [];
        if (r.driver) tags.push('<span class="had-tag gray">คนขับ</span>');
        if (!r.driver && r.lateMinutes > WRONG_SHIFT_MIN) tags.push(`<span class="had-tag red">สาย ${r.lateMinutes} นาที · อาจเลือกกะผิด</span>`);
        else if (!r.driver && r.lateMinutes > LATE_MIN) tags.push(`<span class="had-tag amber">สาย ${r.lateMinutes} นาที</span>`);
        if (r.closedBySystem) tags.push('<span class="had-tag red">ระบบปิดให้</span>');
        return tags.join(" ");
    }

    // Excel: one row per person, same columns everywhere.
    const XL_HEAD = ["รหัส", "ชื่อ", "ชื่อเล่น", "แผนก", "กลุ่ม", "ช่วงกะ", "กะที่เลือก", "สถานะ", "เข้า", "ออก", "สาย (นาที)", "หมายเหตุ"];
    const XL_WIDTHS = [10, 28, 10, 18, 10, 10, 18, 14, 8, 8, 10, 30];
    function xlRow(p) {
        const notes = [];
        if (p.driver) notes.push("คนขับ");
        if (p.status === "came" && !p.driver && p.lateMinutes > WRONG_SHIFT_MIN) notes.push("สายเกิน 3 ชม. อาจเลือกกะผิด");
        if (p.status === "came" && !p.checkOutTime) notes.push("ยังไม่เช็คเอาต์");
        if (p.closedBySystem) notes.push("ระบบปิดให้");
        if (p.guessed && p.period !== "unknown") notes.push("ช่วงกะจากกะที่ใช้ประจำ 14 วัน");
        if (p.leave && p.status !== "came") notes.push((LEAVE_TYPE[p.leave.type] || "ลา") + " " + (LEAVE_STATUS[p.leave.status] || p.leave.status));
        const status = p.status === "absent" && dash.date === todayBkk() ? "ยังไม่มา" : STATUS[p.status] || "";
        return [p.code, p.name, p.nickname, p.department, p.group || groupOf(p.department), periodLabel(p.period), p.shiftName || "", status,
            hhmm(p.checkInTime), hhmm(p.checkOutTime), p.status === "came" && !p.driver ? p.lateMinutes || 0 : "", notes.join(" · ")];
    }
    const asOf = () => `${thaiDate(dash.date)} ${dash.date.slice(0, 4) * 1 + 543} · ข้อมูล ณ ${hhmm(dash.data.generatedAt)} น.`;
    function byId(list) {
        const d = daily(document.getElementById("hrAttDash")._summary);
        const map = new Map(d.people.map(p => [p.id, p]));
        return list.map(p => map.get(p.id) || { ...p, status: p.checkInTime ? "came" : "absent", period: p.period || p.usualPeriod || "unknown", group: groupOf(p.department) });
    }

    function exportList() {
        const list = dash.list;
        if (!list || !window.XlsxLite) return;
        const q = dash.search.trim().toLowerCase();
        const people = q ? list.people.filter(p => [p.code, p.name, p.nickname, p.department, p.shiftName].join(" ").toLowerCase().includes(q)) : list.people;
        const rows = list.kind === "day" ? people : byId(people).map((p, i) => list.kind === "in" ? { ...p, ...people[i], status: "came" } : p);
        window.XlsxLite.download(`เข้างาน-${dash.date}-${list.title.replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 60)}.xlsx`,
            [{ name: list.title, title: `${list.title} · ${asOf()}`, rows: [XL_HEAD, ...rows.map(xlRow)], widths: XL_WIDTHS }]);
    }

    function summaryRows(d) {
        const out = [["ช่วงกะ", "แผนก", "ทั้งหมด", "มา", dash.date === todayBkk() ? "ยังไม่มา" : "ไม่มา", "ลาป่วย", "ลาอื่น", "% มา"]];
        PERIODS.forEach(([key, label]) => {
            const total = d.cell(key);
            if (!total.all.length) return;
            GROUPS.forEach(g => { const c = d.cell(key, g); if (c.all.length) out.push([label, g, c.all.length, c.came.length, c.absent.length, c.sick.length, c.leave.length, pct(c.came.length, c.all.length)]); });
            out.push([label + " รวม", "", total.all.length, total.came.length, total.absent.length, total.sick.length, total.leave.length, pct(total.came.length, total.all.length)]);
        });
        const t = d.cell();
        out.push(["รวมทั้งหมด", "", t.all.length, t.came.length, t.absent.length, t.sick.length, t.leave.length, pct(t.came.length, t.all.length)]);
        return out;
    }

    function exportAll() {
        const box = document.getElementById("hrAttDash"), s = box?._summary;
        if (!s || !window.XlsxLite) return;
        const d = daily(s);
        const order = { morning: 0, afternoon: 1, night: 2, driver: 3, unknown: 4 };
        const sorted = [...d.people].sort((a, b) => order[a.period] - order[b.period] || a.group.localeCompare(b.group) || String(a.code).localeCompare(String(b.code)));
        const sheet = (name, list) => ({ name, title: `${name} · ${asOf()}`, rows: [XL_HEAD, ...list.map(xlRow)], widths: XL_WIDTHS });
        const t = d.cell();
        window.XlsxLite.download(`สรุปเข้างาน-${dash.date}.xlsx`, [
            { name: "ภาพรวม", title: `ภาพรวมการเข้างาน ${fullDate(dash.date)} · ข้อมูล ณ ${hhmm(dash.data.generatedAt)} น.`, rows: [["หัวข้อ", "จำนวน (คน)", "รายละเอียด"], ...(box._kpis || []).map(k => [k.label, parseInt(k.value, 10) || 0, k.sub])], widths: [22, 12, 60] },
            { name: "สรุปรายวัน", title: `สรุปการเข้างาน ${asOf()}`, rows: summaryRows(d), widths: [16, 12, 10, 8, 10, 10, 10, 8] },
            sheet("รายชื่อทั้งหมด", sorted),
            sheet("มา", t.came), sheet(dash.date === todayBkk() ? "ยังไม่มา" : "ไม่มา", t.absent), sheet("ลาป่วย", t.sick), sheet("ลาอื่น", t.leave),
            sheet("สายเกิน 15 นาที", byId(s.late).map((p, i) => ({ ...p, ...s.late[i], status: "came" }))),
            sheet("ไม่ได้เช็คเอาต์", byId(s.open).map((p, i) => ({ ...p, ...s.open[i], status: "came" }))),
        ]);
    }

    const fullDate = date => { try { return new Intl.DateTimeFormat("th-TH", { dateStyle: "full", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z")); } catch (_) { return date; } };

    // Picture (.png) of the KPI boxes and the shift summary, ready to send in a chat.
    // The whole tab as one picture: header, KPI boxes, shift summary, check-ins
    // per hour, shifts picked and departments. Drawn twice: once to measure the
    // height, once for real.
    function drawImage(canvas, info) {
        const W = 1200, PAD = 40, S = 2;
        const paint = (g, measureOnly) => {
            const { kpis, rows, date, asOf, font, isToday, hours, shiftList, depts } = info;
            const ink = "#14213d", muted = "#5b6475", line = "#dde3ee", blue = "#1e4fa3";
            const tones = { blue: ["#eef4ff", blue], amber: ["#fff6dc", "#9a4a00"], red: ["#fdecec", "#b42318"], "": ["#ffffff", ink] };
            const txt = (t, x, y, size, color, weight, align) => { g.font = `${weight || 400} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align || "left"; g.fillText(String(t), x, y); };
            const width = (t, size, weight) => { g.font = `${weight || 400} ${size}px ${font}`; return g.measureText(String(t)).width; };
            const round = (x, y, w, h, r, fill, stroke) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } };
            const wrap = (t, maxW, size) => { const out = []; let cur = ""; for (const part of String(t).split(/(?<=[ ·])/)) { if (width(cur + part, size) > maxW && cur) { out.push(cur.trim()); cur = part; } else cur += part; } if (cur.trim()) out.push(cur.trim()); return out.slice(0, 2); };
            const section = (title, note, y) => { txt(title, PAD, y + 22, 20, ink, 700); if (note) txt(note, PAD + width(title, 20, 700) + 12, y + 22, 14, muted); return y + 38; };
            // A table; style(i, r) → "head" | "sub" | "total" | "" ; numbers from column `firstNum` on are right-aligned.
            const table = (y, colW, list, style, firstNum, accent) => {
                const ROW_H = 36, tableW = W - PAD * 2, scale = tableW / colW.reduce((x, z) => x + z, 0);
                round(PAD, y - 6, tableW, ROW_H * list.length + 12, 12, "#ffffff", line);
                list.forEach((r, i) => {
                    const kind = style(i, r);
                    if (kind === "total") round(PAD + 6, y, tableW - 12, ROW_H, 8, "#e6efff");
                    else if (kind === "sub") { g.fillStyle = "#f1f5fb"; g.fillRect(PAD + 6, y, tableW - 12, ROW_H); }
                    let x = PAD + 16;
                    r.forEach((cell, c) => {
                        const w = colW[c] * scale, right = c >= firstNum;
                        if (cell !== "" && cell != null) txt(cell, right ? x + w - 32 : x, y + 24, kind === "head" ? 14 : 16, kind === "head" ? muted : c === accent ? blue : ink, kind ? 700 : 400, right ? "right" : "left");
                        x += w;
                    });
                    if (kind !== "total" && i < list.length - 1) { g.fillStyle = line; g.fillRect(PAD + 12, y + ROW_H, tableW - 24, 1); }
                    y += ROW_H;
                });
                return y + 30;
            };

            g.fillStyle = "#f6f8fb"; g.fillRect(0, 0, W, 20000);
            txt("สรุปการเข้างาน", PAD, PAD + 30, 30, ink, 700);
            txt(`${date} · ข้อมูล ณ ${asOf} น.`, PAD, PAD + 62, 18, muted);
            txt("S.C.D. TRANSPORT", W - PAD, PAD + 30, 16, muted, 600, "right");
            let y = PAD + 92;

            // KPI boxes
            const GAP = 16, BOX_H = 138, boxW = (W - PAD * 2 - GAP * (kpis.length - 1)) / kpis.length;
            kpis.forEach((k, i) => {
                const x = PAD + i * (boxW + GAP), [bg, fg] = tones[k.tone || ""] || tones[""];
                round(x, y, boxW, BOX_H, 14, bg, k.tone === "amber" ? "#f2c94c" : line);
                txt(k.label, x + 18, y + 30, 16, muted, 500);
                txt(k.value, x + 18, y + 74, 36, fg, 700);
                wrap(k.sub, boxW - 36, 14).forEach((l, j) => txt(l, x + 18, y + 104 + j * 19, 14, muted));
            });
            y += BOX_H + 36;

            // Shift summary
            y = section("สรุปรายวัน · แยกกะและแผนก", "", y);
            const shown = rows.map((r, i) => (i > 1 && rows[i - 1][0] === r[0] && !/รวม/.test(String(r[0])) ? ["", ...r.slice(1)] : r));
            y = table(y, [210, 170, 123, 123, 123, 123, 123, 125], shown, (i, r) => i === 0 ? "head" : r[0] === "รวมทั้งหมด" ? "total" : / รวม$/.test(String(r[0])) ? "sub" : "", 2, 3);

            // Check-ins per hour
            y = section("เวลาเช็คอิน", "คนต่อชั่วโมง", y);
            const CH = 170, chartW = W - PAD * 2, colWd = chartW / 24, max = Math.max(1, ...hours.cur, ...hours.prev);
            round(PAD, y - 6, chartW, CH + 64, 12, "#ffffff", line);
            const base = y + CH;
            for (let h = 0; h < 24; h++) {
                const x = PAD + h * colWd, bw = Math.min(14, colWd / 2 - 4);
                const hp = hours.prev[h] / max * (CH - 30), hc = hours.cur[h] / max * (CH - 30);
                if (hp) round(x + colWd / 2 - bw - 1, base - hp, bw, hp, 3, "#c7d3e6");
                if (hc) round(x + colWd / 2 + 1, base - hc, bw, hc, 3, blue);
                if (hours.cur[h]) txt(hours.cur[h], x + colWd / 2 + 1 + bw / 2, base - hc - 6, 12, blue, 700, "center");
                txt(String(h).padStart(2, "0"), x + colWd / 2, base + 20, 12, muted, 400, "center");
            }
            round(PAD + 16, base + 34, 12, 12, 3, blue); txt(hours.curLabel, PAD + 34, base + 45, 13, muted);
            const lx = PAD + 34 + width(hours.curLabel, 13) + 24;
            round(lx, base + 34, 12, 12, 3, "#c7d3e6"); txt(hours.prevLabel, lx + 18, base + 45, 13, muted);
            y = base + 64 + 36;

            // Shifts picked, as chips
            y = section("กะที่เลือก", "คนที่เช็คอินแล้ว", y);
            let cx = PAD;
            if (!shiftList.length) { txt("ยังไม่มีคนเช็คอิน", PAD, y + 20, 15, muted); y += 34; }
            shiftList.forEach(([name, n]) => {
                const cw = width(name, 15, 600) + width(n, 15, 700) + 40;
                if (cx + cw > W - PAD) { cx = PAD; y += 44; }
                round(cx, y, cw, 34, 17, "#ffffff", line);
                txt(name, cx + 16, y + 23, 15, ink, 600);
                txt(n, cx + cw - 16, y + 23, 15, blue, 700, "right");
                cx += cw + 10;
            });
            if (shiftList.length) y += 34 + 36;

            // Departments
            y = section("แยกตามแผนก", "", y);
            const tot = depts.reduce((a, d) => ({ roster: a.roster + d.roster, in: a.in + d.in, notIn: a.notIn + d.notIn, leave: a.leave + d.leave, late: a.late + d.late }), { roster: 0, in: 0, notIn: 0, leave: 0, late: 0 });
            const pc = (n, d) => d ? Math.round(n / d * 100) + "%" : "–";
            const deptRows = [["แผนก", "คนในระบบ", "เข้างาน", "% เข้า", isToday ? "ยังไม่เข้า" : "ไม่เข้า", "ลา", "สาย"],
                ...depts.map(d => [d.name, d.roster, d.in, pc(d.in, d.roster), d.notIn, d.leave, d.late]),
                ["รวม", tot.roster, tot.in, pc(tot.in, tot.roster), tot.notIn, tot.leave, tot.late]];
            y = table(y, [300, 130, 130, 110, 130, 110, 110], deptRows, (i, r) => i === 0 ? "head" : i === deptRows.length - 1 ? "total" : "", 1, 2);

            txt(`${isToday ? "วันนี้ยังไม่จบ: กะบ่าย/ดึกที่ยังไม่ถึงเวลานับเป็น “ยังไม่มา” · " : ""}คนที่ไม่มาหรือลา นับในกะที่ใช้ประจำ (14 วันก่อนหน้า) · ไม่นับบัญชีทดสอบ`, PAD, y, 14, muted);
            return y + 30;
        };
        canvas.width = W; canvas.height = 10;
        const height = Math.ceil(paint(canvas.getContext("2d"), true));
        canvas.width = W * S; canvas.height = height * S;
        const g = canvas.getContext("2d");
        g.scale(S, S);
        paint(g);
        return canvas;
    }

    function hourCounts(s, p) {
        const count = rows => [...Array(24).keys()].map(h => rows.filter(r => hourOf(r.checkInTime) === h).length);
        return { cur: count(s.rows), prev: count(p ? p.rows : []), curLabel: thaiDate(dash.date), prevLabel: "วันก่อนหน้า " + thaiDate(shiftDay(dash.date, -1)) };
    }

    async function exportImage() {
        const box = document.getElementById("hrAttDash"), s = box?._summary;
        if (!s) return;
        try { await document.fonts?.ready; } catch (_) { /* draw with what is loaded */ }
        const canvas = drawImage(document.createElement("canvas"), {
            kpis: box._kpis || [], rows: summaryRows(daily(s)), date: fullDate(dash.date), asOf: hhmm(dash.data.generatedAt),
            hours: hourCounts(s, dash.prev ? summarize(dash.prev) : null),
            shiftList: shifts(s).map(([name, people]) => [name, people.length]),
            depts: departments(s).map(d => ({ name: d.name, roster: d.roster, in: d.in.length, notIn: d.notIn.length, leave: d.leave.length, late: d.late.length })),
            font: getComputedStyle(document.body).fontFamily || "Tahoma, sans-serif", isToday: dash.date === todayBkk(),
        });
        canvas.toBlob(blob => {
            if (!blob) return;
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `สรุปเข้างาน-${dash.date}.png`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, "image/png");
    }

    function dailyHtml(s) {
        const d = daily(s), isToday = dash.date === todayBkk();
        const btn = (list, key, label) => `<button type="button" class="had-link" data-had-cell="${key}" ${list.length ? "" : "disabled"} aria-label="${esc(label)} ${list.length} คน">${list.length}</button>`;
        const rowHtml = (label, sub, c, key, cls) => `<tr class="${cls || ""}"><td>${label}${sub ? `<small class="had-sub">${esc(sub)}</small>` : ""}</td>
            <td class="had-num">${btn(c.all, key + "|all", label + " ทั้งหมด")}</td><td class="had-num">${btn(c.came, key + "|came", label + " มา")} <small>${pct(c.came.length, c.all.length)}</small></td>
            <td class="had-num">${btn(c.absent, key + "|absent", label + " ไม่มา")}</td><td class="had-num">${btn(c.sick, key + "|sick", label + " ลาป่วย")}</td><td class="had-num">${btn(c.leave, key + "|leave", label + " ลาอื่น")}</td></tr>`;
        const body = PERIODS.map(([key, label, sub]) => {
            const total = d.cell(key);
            if (!total.all.length) return "";
            return `<tbody class="had-period"><tr class="had-period-head"><th colspan="6">${esc(label)} <small>${esc(sub)}</small></th></tr>
                ${GROUPS.map(g => { const c = d.cell(key, g); return c.all.length ? rowHtml(esc(g), "", c, key + "|" + g) : ""; }).join("")}
                ${rowHtml("รวม" + esc(label), "", total, key + "|", "had-subtotal")}</tbody>`;
        }).join("");
        const t = d.cell();
        return `<section class="had-daily"><div class="had-list-head"><div><h3>สรุปรายวัน · แยกกะและแผนก</h3>
            <p class="had-hint">${isToday ? "วันนี้ยังไม่จบ: คนกะบ่าย/ดึกที่ยังไม่ถึงเวลาจะนับเป็น “ยังไม่มา” · " : ""}คนที่ไม่มาหรือลา นับในกะที่ใช้ประจำ (14 วันก่อนหน้า)</p></div>
            <div class="had-list-tools"><button type="button" class="ghost-button" data-had="png">บันทึกเป็นรูป</button><button type="button" class="primary-button" data-had="xlsx-all">Export Excel ทั้งหมด</button></div></div>
            <div class="had-table-wrap"><table class="had-table had-daily-table"><thead><tr><th>กะ / แผนก</th><th>ทั้งหมด</th><th>มา</th><th>${isToday ? "ยังไม่มา" : "ไม่มา"}</th><th>ลาป่วย</th><th>ลาอื่น</th></tr></thead>
            ${body}<tfoot>${rowHtml("รวมทั้งหมด", "", t, "|", "had-total")}</tfoot></table></div></section>`;
    }

    function hoursHtml(s, p) {
        const today = s.rows, before = p ? p.rows : [];
        const count = (rows, h) => rows.filter(r => hourOf(r.checkInTime) === h).length;
        const max = Math.max(1, ...[...Array(24).keys()].map(h => Math.max(count(today, h), count(before, h))));
        return `<div class="had-hours" role="group" aria-label="จำนวนคนเช็คอินรายชั่วโมง">${[...Array(24).keys()].map(h => {
            const a = count(today, h), b = count(before, h);
            return `<button type="button" class="had-hour" data-had-hour="${h}" ${a ? "" : "disabled"} title="${String(h).padStart(2, "0")}:00–${String(h).padStart(2, "0")}:59 · ${thaiDate(dash.date)} ${a} คน · วันก่อน ${b} คน" aria-label="${String(h).padStart(2, "0")} นาฬิกา ${a} คน">
                <span class="had-bars"><i class="prev" style="height:${Math.round(b / max * 100)}%"></i><i class="cur" style="height:${Math.round(a / max * 100)}%"></i></span>
                <span class="had-hour-n">${a || ""}</span><span class="had-hour-l">${String(h).padStart(2, "0")}</span></button>`;
        }).join("")}</div>
        <div class="had-legend"><span><i class="cur"></i>${esc(thaiDate(dash.date))}</span><span><i class="prev"></i>วันก่อนหน้า ${esc(thaiDate(shiftDay(dash.date, -1)))}</span></div>`;
    }

    function render() {
        const box = ensureBox();
        if (!box) return;
        const today = todayBkk();
        const head = `<div class="card-head had-head"><div><h2>ภาพรวมการเข้างาน</h2><p>${dash.data ? "ข้อมูล ณ " + esc(hhmm(dash.data.generatedAt)) + " น. · " : ""}กดตัวเลขเพื่อดูรายชื่อ · ไม่นับบัญชีทดสอบ</p></div>
            <div class="had-controls"><button type="button" class="ghost-button${dash.date === today ? " active" : ""}" data-had="today">วันนี้</button><button type="button" class="ghost-button${dash.date === shiftDay(today, -1) ? " active" : ""}" data-had="yesterday">เมื่อวาน</button>
            <input type="date" id="hrAttDashDate" value="${esc(dash.date)}" max="${esc(today)}" aria-label="เลือกวันที่"><button type="button" class="ghost-button" data-had="refresh">${dash.loading ? "กำลังโหลด…" : "รีเฟรช"}</button></div></div>`;
        if (!dash.data) {
            box.innerHTML = head + `<div class="empty-state">${dash.loading ? "กำลังโหลด…" : esc(dash.error || "ยังไม่มีข้อมูล")}</div>`;
            return;
        }
        const s = summarize(dash.data), p = dash.prev ? summarize(dash.prev) : null;
        const isToday = dash.date === today;
        const nowMin = minuteOfDay(dash.data.generatedAt);
        const prevSameTime = p && isToday ? new Set(p.rows.filter(r => minuteOfDay(r.checkInTime) <= nowMin).map(r => r.id)).size : null;
        const wrongShift = s.late.filter(r => r.lateMinutes > WRONG_SHIFT_MIN).length;
        const kpis = [];
        const tile = (key, label, value, sub, tone) => (kpis.push({ label, value, sub, tone }), `<button type="button" class="had-tile ${tone || ""}" data-had-list="${key}"><span class="had-tile-label">${label}</span><strong>${value}</strong><span class="had-tile-sub">${sub}</span></button>`);
        const tiles = [
            tile("in", "เข้างานแล้ว", s.checkedIn.length + " คน", `${pct(s.checkedIn.length, s.roster.length)} ของ ${s.roster.length} คน` + (prevSameTime != null ? ` · เมื่อวานเวลาเดียวกัน ${prevSameTime}` : p ? ` · วันก่อน ${p.checkedIn.length}` : ""), "blue"),
            tile("notIn", "ยังไม่เข้างาน", s.notIn.length + " คน", isToday ? "รวมคนที่เข้ากะบ่าย/ดึก" : "ไม่มีเช็คอินและไม่ได้ลา", ""),
            tile("leave", "ลา", s.onLeave.length + " คน", "อนุมัติแล้วหรือรออนุมัติ", ""),
            tile("late", `สายเกิน ${LATE_MIN} นาที`, s.late.length + " คน", wrongShift ? `${wrongShift} คนสายเกิน 3 ชม. อาจเลือกกะผิด` : "เทียบกับเวลาเริ่มกะที่เลือก", s.late.length ? "amber" : ""),
            tile("open", isToday ? "ยังไม่เช็คเอาต์" : "ไม่ได้เช็คเอาต์", s.open.length + " คน", isToday ? "ยังทำงานอยู่ หรือลืมออก" : "ต้องส่งคำขอแก้เวลาออกงาน", !isToday && s.open.length ? "red" : ""),
        ].join("");
        const deptRows = departments(s).map((d, i) => `<tr><td>${esc(d.name)}</td><td class="had-num">${d.roster}</td>
            <td class="had-num"><button type="button" class="had-link" data-had-dept="${i}" data-had-part="in" ${d.in.length ? "" : "disabled"}>${d.in.length}</button> <small>${pct(d.in.length, d.roster)}</small></td>
            <td class="had-num"><button type="button" class="had-link" data-had-dept="${i}" data-had-part="notIn" ${d.notIn.length ? "" : "disabled"}>${d.notIn.length}</button></td>
            <td class="had-num"><button type="button" class="had-link" data-had-dept="${i}" data-had-part="leave" ${d.leave.length ? "" : "disabled"}>${d.leave.length}</button></td>
            <td class="had-num"><button type="button" class="had-link" data-had-dept="${i}" data-had-part="late" ${d.late.length ? "" : "disabled"}>${d.late.length}</button></td></tr>`).join("");
        const shiftChips = shifts(s).map(([name, people], i) => `<button type="button" class="had-chip" data-had-shift="${i}">${esc(name)} <b>${people.length}</b></button>`).join("");
        box._kpis = kpis;
        box.innerHTML = head + `<div class="had-tiles">${tiles}</div>
            ${dailyHtml(s)}
            <div class="had-grid">
              <section><h3>เวลาเช็คอิน <small>(คนต่อชั่วโมง · กดแท่งเพื่อดูรายชื่อ)</small></h3>${hoursHtml(s, p)}</section>
              <section><h3>กะที่เลือก</h3><div class="had-chips">${shiftChips || '<p class="had-hint">ยังไม่มีคนเช็คอิน</p>'}</div></section>
            </div>
            <section><h3>แยกตามแผนก</h3><div class="had-table-wrap"><table class="had-table had-dept"><thead><tr><th>แผนก</th><th>คนในระบบ</th><th>เข้างาน</th><th>ยังไม่เข้า</th><th>ลา</th><th>สาย</th></tr></thead><tbody>${deptRows}</tbody>
              <tfoot><tr><td>รวม</td><td class="had-num">${s.roster.length}</td><td class="had-num">${s.checkedIn.length} <small>${pct(s.checkedIn.length, s.roster.length)}</small></td><td class="had-num">${s.notIn.length}</td><td class="had-num">${s.onLeave.length}</td><td class="had-num">${s.late.length}</td></tr></tfoot></table></div></section>
            <section id="hrAttDashList" class="had-list">${listHtml()}</section>`;
        box._summary = s;
    }

    function ensureBox() {
        let box = document.getElementById("hrAttDash");
        if (box) return box;
        const tabs = document.getElementById("hrTabs");
        if (!tabs) return null;
        box = document.createElement("section");
        box.id = "hrAttDash";
        box.className = "card hr-att-dash";
        tabs.insertAdjacentElement("afterend", box);
        box.addEventListener("click", onClick);
        box.addEventListener("change", event => { if (event.target.id === "hrAttDashDate" && event.target.value) load(event.target.value); });
        box.addEventListener("input", event => {
            if (event.target.id !== "hrAttDashSearch") return;
            dash.search = event.target.value;
            const pos = event.target.selectionStart;
            render();
            const input = document.getElementById("hrAttDashSearch");
            if (input) { input.focus(); input.setSelectionRange(pos, pos); }
        });
        return box;
    }

    function onClick(event) {
        const box = document.getElementById("hrAttDash"), s = box?._summary;
        const btn = event.target.closest("button");
        if (!btn || btn.disabled) return;
        const act = btn.dataset.had;
        if (act === "today") return load(todayBkk());
        if (act === "yesterday") return load(shiftDay(todayBkk(), -1));
        if (act === "refresh") return load(dash.date || todayBkk());
        if (act === "close") { dash.list = null; return render(); }
        if (act === "xlsx-list") return exportList();
        if (act === "xlsx-all") return exportAll();
        if (act === "png") return exportImage();
        if (!s) return;
        const day = thaiDate(dash.date);
        if (btn.dataset.hadList) {
            const key = btn.dataset.hadList;
            if (key === "in") return openList(`เข้างานแล้ว ${day}`, "in", s.checkedIn);
            if (key === "notIn") return openList(`ยังไม่เข้างาน ${day}`, "people", s.notIn, "ไม่มีเช็คอินในวันนี้ และไม่มีใบลา");
            if (key === "leave") return openList(`ลา ${day}`, "people", s.onLeave);
            if (key === "late") return openList(`สายเกิน ${LATE_MIN} นาที ${day}`, "in", [...s.late].sort((a, b) => b.lateMinutes - a.lateMinutes), "ไม่นับคนขับ · สายเกิน 3 ชม. มักเกิดจากเลือกกะผิด");
            if (key === "open") return openList(`${dash.date === todayBkk() ? "ยังไม่เช็คเอาต์" : "ไม่ได้เช็คเอาต์"} ${day}`, "in", s.open);
        }
        if (btn.dataset.hadCell) {
            const [period, group, part] = btn.dataset.hadCell.split("|");
            const c = daily(s).cell(period || "", group || "");
            const name = [period ? periodLabel(period) : "ทุกกะ", group].filter(Boolean).join(" · ");
            const label = { all: "ทั้งหมด", came: "มา", absent: dash.date === todayBkk() ? "ยังไม่มา" : "ไม่มา", sick: "ลาป่วย", leave: "ลาอื่น" }[part];
            return openList(`${name} · ${label} ${day}`, "day", c[part]);
        }
        if (btn.dataset.hadDept) {
            const d = departments(s)[Number(btn.dataset.hadDept)];
            const part = btn.dataset.hadPart;
            const label = { in: "เข้างาน", notIn: "ยังไม่เข้างาน", leave: "ลา", late: "สาย" }[part];
            return openList(`${d.name} · ${label} ${day}`, part === "in" || part === "late" ? "in" : "people", d[part]);
        }
        if (btn.dataset.hadShift) {
            const [name, people] = shifts(s)[Number(btn.dataset.hadShift)];
            return openList(`กะ ${name} ${day}`, "in", people);
        }
        if (btn.dataset.hadHour) {
            const h = Number(btn.dataset.hadHour);
            const hh = String(h).padStart(2, "0");
            return openList(`เช็คอิน ${hh}:00–${hh}:59 ${day}`, "in", s.rows.filter(r => hourOf(r.checkInTime) === h));
        }
    }

    // Called by renderHR(): first visit loads today; later visits refresh the same day.
    // Loads only while the tab is open, and refreshes data older than 2 minutes.
    const stale = () => !dash.data || Date.now() - (dash.loadedAt || 0) > 120e3;
    const tabOpen = () => document.querySelector('#hrTabs [data-hr-tab="dashboard"]')?.getAttribute("aria-selected") === "true";
    window.renderHrAttDash = function () {
        const box = ensureBox();
        const tabs = document.getElementById("hrTabs");
        if (tabs && !tabs.dataset.hadReady) {
            tabs.dataset.hadReady = "1";
            tabs.addEventListener("click", event => {
                if (event.target.closest('[data-hr-tab="dashboard"]') && !dash.loading && stale()) load(dash.date || todayBkk());
            });
        }
        if (box && tabOpen() && !dash.loading && stale()) load(dash.date || todayBkk());
    };
    window.HrAttDash = { summarize, departments, shifts, daily, summaryRows, groupOf, LATE_MIN, WRONG_SHIFT_MIN };
})();
