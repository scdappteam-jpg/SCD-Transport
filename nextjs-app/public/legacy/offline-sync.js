/* Offline queue with automatic resend, shared by the mobile app and the desktop.
 *
 * - Each app keeps its own queue (storageKey) and stamps every item with the
 *   signed-in user, so one app or account never resends another's work.
 * - Resends in order when the connection is back (online event, every 30 s,
 *   when the page is shown again, and right after login).
 * - Success → removed. Network / 5xx / expired login → kept, tried later.
 *   A business refusal (4xx such as 409/422) → moved to "ส่งไม่ผ่าน" with the
 *   server message, never retried silently; the user can retry or discard it.
 * - A small badge shows "รอส่ง N" / "ส่งไม่ผ่าน N"; tapping it lists the items.
 */
(function (root) {
    "use strict";
    const PERMANENT = new Set([ 400, 403, 404, 409, 410, 413, 422, 423, 428 ]);
    const now = () => new Date().toISOString();
    const uid = () => (root.crypto?.randomUUID ? root.crypto.randomUUID() : `q-${Date.now()}-${Math.random().toString(36).slice(2)}`);

    function create({ storageKey, send, currentUserId = () => "", storage = root.localStorage, onChange = () => {}, notify = () => {} }) {
        const read = key => { try { return JSON.parse(storage.getItem(key) || "[]"); } catch (_) { return []; } };
        let items = read(storageKey);
        let failed = read(storageKey + ":failed");
        let running = null;
        const save = () => {
            try { storage.setItem(storageKey, JSON.stringify(items)); storage.setItem(storageKey + ":failed", JSON.stringify(failed)); } catch (_) {}
            onChange({ pending: items.length, failed: failed.length });
        };

        function enqueue(path, payload, method = "POST") {
            const item = { id: uid(), path, method, payload, userId: currentUserId() || "", createdAt: now(), attempts: 0 };
            items.push(item);
            save();
            return item;
        }

        async function syncOnce() {
            const me = currentUserId() || "";
            let sent = 0, refused = 0, stopped = "";
            for (const item of [ ...items ]) {
                if (item.userId && me && item.userId !== me) continue; // another account's work: keep it
                if (!me) { stopped = "login"; break; }
                let result;
                try { result = await send(item); }
                catch (error) { item.attempts++; item.lastError = error?.message || "network"; stopped = "network"; break; }
                if (result.ok) { items = items.filter(x => x.id !== item.id); sent++; continue; }
                if (result.status === 401) { stopped = "login"; break; }
                if (PERMANENT.has(result.status)) {
                    items = items.filter(x => x.id !== item.id);
                    failed.push({ ...item, failedAt: now(), status: result.status, error: result.error || `HTTP ${result.status}` });
                    refused++;
                    continue;
                }
                item.attempts++; item.lastError = result.error || `HTTP ${result.status}`; stopped = "server"; break;
            }
            save();
            if (sent || refused) notify({ sent, refused, pending: items.length });
            return { sent, refused, pending: items.length, failed: failed.length, stopped };
        }

        function sync() {
            if (running) return running;
            if (root.navigator && root.navigator.onLine === false) return Promise.resolve({ sent: 0, refused: 0, pending: items.length, failed: failed.length, stopped: "offline" });
            running = syncOnce().finally(() => { running = null; });
            return running;
        }

        function retry(id) {
            const item = failed.find(x => x.id === id);
            if (!item) return;
            failed = failed.filter(x => x.id !== id);
            const { failedAt, status, error, ...rest } = item;
            void failedAt; void status; void error;
            items.push({ ...rest, attempts: 0 });
            save();
            return sync();
        }
        function discard(id) { failed = failed.filter(x => x.id !== id); items = items.filter(x => x.id !== id); save(); }

        // Older builds stored the queue under a shared key; adopt it once.
        function adopt(legacyKey, transform = x => x) {
            const old = read(legacyKey);
            if (!old.length) return 0;
            for (const entry of old) items.push({ id: uid(), method: "POST", attempts: 0, userId: "", createdAt: entry.createdAt || now(), ...transform(entry) });
            try { storage.removeItem(legacyKey); } catch (_) {}
            save();
            return old.length;
        }

        return { enqueue, sync, retry, discard, adopt, pending: () => [ ...items ], failed: () => [ ...failed ], refresh: () => { items = read(storageKey); failed = read(storageKey + ":failed"); save(); } };
    }

    // Badge + list (browser only).
    function mountBadge(queue, { label = x => x.path } = {}) {
        const doc = root.document;
        if (!doc) return () => {};
        const badge = doc.createElement("button");
        badge.type = "button";
        badge.className = "offline-sync-badge";
        badge.hidden = true;
        badge.style.cssText = "position:fixed;right:12px;bottom:96px;z-index:9500;width:auto;min-height:40px;padding:8px 14px;border:0;border-radius:999px;font:600 14px Kanit,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.2);cursor:pointer";
        const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        const time = v => { try { return new Date(v).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }); } catch (_) { return v; } };
        function render() {
            const p = queue.pending().length, f = queue.failed().length;
            badge.hidden = !p && !f;
            badge.textContent = [ p ? `⏳ รอส่ง ${p} งาน` : "", f ? `⚠️ ส่งไม่ผ่าน ${f}` : "" ].filter(Boolean).join(" · ");
            badge.style.background = f ? "#fef2f2" : "#fffbeb";
            badge.style.color = f ? "#991b1b" : "#78350f";
        }
        function openList() {
            const sheet = doc.createElement("div");
            sheet.style.cssText = "position:fixed;inset:0;z-index:9600;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center";
            const box = doc.createElement("div");
            box.style.cssText = "width:100%;max-width:560px;max-height:80vh;overflow:auto;background:#fff;border-radius:16px 16px 0 0;padding:18px 16px 24px;font:14px Kanit,sans-serif;color:#111827";
            const rows = (list, kind) => list.map(x => `<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:8px 0"><b>${esc(label(x))}</b><br><small>บันทึกเมื่อ ${esc(time(x.createdAt))}${x.error ? ` · <span style="color:#991b1b">${esc(x.error)}</span>` : x.lastError ? ` · ลองแล้ว ${x.attempts} ครั้ง` : ""}</small>${kind === "failed" ? `<div style="display:flex;gap:8px;margin-top:8px"><button type="button" data-retry="${esc(x.id)}" style="flex:1;min-height:40px">ส่งใหม่</button><button type="button" data-discard="${esc(x.id)}" style="flex:1;min-height:40px;background:#fff;color:#991b1b;border:1px solid #fca5a5">ลบทิ้ง</button></div>` : ""}</div>`).join("");
            const p = queue.pending(), f = queue.failed();
            box.innerHTML = `<h3 style="margin:0 0 6px">งานที่บันทึกตอนไม่มีเน็ต</h3>
                <p style="margin:0 0 10px;color:#4b5563">ระบบจะส่งให้อัตโนมัติเมื่อเน็ตกลับมา ห้ามล้างข้อมูลเบราว์เซอร์หรือออกจากระบบจนกว่าจะส่งครบ</p>
                ${p.length ? `<h4 style="margin:12px 0 0">รอส่ง (${p.length})</h4>${rows(p, "pending")}` : ""}
                ${f.length ? `<h4 style="margin:12px 0 0;color:#991b1b">ส่งไม่ผ่าน (${f.length}) · ระบบปฏิเสธ ต้องตรวจแล้วส่งใหม่หรือลบ</h4>${rows(f, "failed")}` : ""}
                <div style="display:flex;gap:8px;margin-top:12px"><button type="button" data-sync style="flex:1;min-height:44px">ส่งตอนนี้</button><button type="button" data-close style="flex:1;min-height:44px;background:#fff;color:#111827;border:1px solid #d1d5db">ปิด</button></div>`;
            sheet.appendChild(box);
            doc.body.appendChild(sheet);
            const close = () => sheet.remove();
            sheet.addEventListener("click", async e => {
                const t = e.target;
                if (t === sheet || t.closest("[data-close]")) return close();
                if (t.closest("[data-sync]")) { close(); await queue.sync(); return; }
                const r = t.closest("[data-retry]"), d = t.closest("[data-discard]");
                if (r) { close(); await queue.retry(r.dataset.retry); }
                if (d && root.confirm("ลบงานนี้ทิ้ง? ข้อมูลที่บันทึกไว้ตอนออฟไลน์จะหายและไม่ถูกส่ง")) { queue.discard(d.dataset.discard); close(); }
            });
        }
        badge.addEventListener("click", openList);
        const attach = () => { if (!badge.isConnected) doc.body.appendChild(badge); render(); };
        if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", attach); else attach();
        return render;
    }

    function autoSync(queue) {
        const go = () => { void queue.sync(); };
        root.addEventListener?.("online", go);
        root.document?.addEventListener?.("visibilitychange", () => { if (root.document.visibilityState === "visible") go(); });
        setInterval(() => { if (queue.pending().length) go(); }, 30000);
        setTimeout(go, 3000);
    }

    const api = { create, mountBadge, autoSync, PERMANENT };
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.OfflineSync = api;
})(typeof window !== "undefined" ? window : globalThis);
