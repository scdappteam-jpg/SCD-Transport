/* eslint-disable @typescript-eslint/no-require-imports -- Loaded by the CommonJS API adapter. */
const { createHash } = require("node:crypto");

function sha256(content) {
    return createHash("sha256").update(content).digest("hex");
}

function inspect(db, content, { csv = false } = {}) {
    const hashes = db.integrations?.n8nEmailHashes;
    if (!csv) {
        const hash = sha256(content);
        return { hash, duplicate: Boolean(hashes?.[hash]) };
    }
    // FileReader can strip the UTF-8 BOM. Also honour old n8n hashes of raw CSV bytes.
    const text = content.toString("utf8").replace(/^\uFEFF/, "");
    const hash = sha256(text);
    return { hash, duplicate: Boolean(hashes?.[hash] || hashes?.[sha256("\uFEFF" + text)]) };
}

function record(db, hash, importedAt) {
    db.integrations ||= {};
    // Keep the existing key so earlier n8n imports and the data reset path still work.
    const hashes = db.integrations.n8nEmailHashes ||= {};
    hashes[hash] = importedAt;
    const entries = Object.keys(hashes);
    // shortcut: retain the latest 200 imports until an import ledger is needed.
    for (const expired of entries.slice(0, Math.max(0, entries.length - 200))) delete hashes[expired];
}

function duplicateResult() {
    return {
        ok: true,
        duplicateFile: true,
        status: "duplicate_skipped",
        message: "ไฟล์นี้เคยนำเข้าแล้ว ระบบข้ามไฟล์ซ้ำ",
        imported: 0,
        newJobs: 0,
        changedJobs: 0
    };
}

module.exports = { inspect, record, duplicateResult };
