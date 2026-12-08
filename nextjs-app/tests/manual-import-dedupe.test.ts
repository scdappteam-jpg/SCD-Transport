import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const importFileHistory = require('../src/server/import-file-history.cjs');
const source = readFileSync(new URL('../src/server/legacy-api.cjs', import.meta.url), 'utf8');
const manualStart = source.indexOf('    if (req.method === "POST" && pathname === "/api/admin/import-xlsx")');
const manualEnd = source.indexOf('\n    if (req.method', source.indexOf('        });\n    }', source.indexOf('        const autoMerge', source.indexOf('/api/admin/import-scd', manualStart))));
const emailStart = source.indexOf('async function processEmailAttachments(');
const emailEnd = source.indexOf('// Targeted alerts', emailStart);
const at = '2026-12-06T02:32:52.474Z';
const result = { imported: [], newJobs: 0, changedJobs: 0, changes: [] };

function harness() {
    const db = { integrations: {}, jobs: ['existing'], billing: ['keep'] };
    const effects = { parsed: 0, imports: 0, writes: 0, history: 0, alerts: 0 };
    const importRows = () => { effects.imports++; return result; };
    const context = vm.createContext({
        db, importFileHistory, Buffer,
        requireSessionRole: () => ({ id: 'admin' }),
        parseBody: async (req: { body: object }) => req.body,
        sendJson: (_res: object, code: number, body: object) => ({ code, body }),
        parseXlsxRows: (buffer: Buffer) => {
            effects.parsed++;
            if (buffer.toString() === 'invalid') throw new Error('invalid Excel');
            return [];
        },
        detectXlsxKind: () => 'consol',
        consolXlsxToCsv: () => '',
        importGlobalConsolRows: importRows,
        importScdRows: importRows,
        isGlobalConsolFormat: () => false,
        importWatch: { before: () => ({}), after: () => ({}) },
        readConsolPlan: () => null,
        recordImportHistory: () => { effects.history++; },
        autoMergeAfterImport: () => ({}),
        sendImportAlerts: async () => {},
        sendConsolPlanAlerts: async () => {},
        createAlert: async () => { effects.alerts++; },
        buildDashboard: () => ({}), mutationDashboard: () => ({}),
        writeDb: () => { effects.writes++; },
        nowIso: () => at,
    });
    assert.ok(manualStart >= 0 && manualEnd > manualStart && emailEnd > emailStart);
    const manual = vm.runInContext(`(async (pathname, body) => {
        const req = { method: "POST", body }, res = {};
        ${source.slice(manualStart, manualEnd)}
    })`, context);
    const email = vm.runInContext(`(async (attachment) => {
        ${source.slice(emailStart, emailEnd)}
        return processEmailAttachments(db, [attachment]);
    })`, context);
    return { db, effects, manual, email };
}

test('an already imported Gmail Excel is skipped by manual import before parse or replacement', async () => {
    const h = harness();
    const data = Buffer.from('PK report');
    importFileHistory.record(h.db, createHash('sha256').update(data).digest('hex'), at);
    const reply = await h.manual('/api/admin/import-xlsx', {
        fileName: 'renamed.xlsx', fileBase64: data.toString('base64'), replaceAll: true,
    });
    assert.equal(reply.body.status, 'duplicate_skipped');
    assert.deepEqual(h.db.jobs, ['existing']);
    assert.deepEqual(h.db.billing, ['keep']);
    assert.deepEqual(h.effects, { parsed: 0, imports: 0, writes: 0, history: 0, alerts: 0 });
});

test('manual CSV is skipped on repeat and when the same bytes arrive in Gmail with a BOM', async () => {
    const h = harness();
    const text = 'House,Qty\n100,1\n';
    const first = await h.manual('/api/admin/import-scd', { csvText: text, fileName: 'first.csv' });
    assert.equal(first.code, 200);
    const second = await h.manual('/api/admin/import-scd', { csvText: text, fileName: 'other.csv' });
    assert.equal(second.body.status, 'duplicate_skipped');
    const mail = await h.email({ fileName: 'email.csv', base64: Buffer.from('\uFEFF' + text).toString('base64') });
    assert.equal(mail.files[0].status, 'duplicate_skipped');
    assert.equal(h.effects.imports, 1);
    assert.equal(h.effects.history, 1);
    assert.equal(h.effects.alerts, 1);

    const revised = await h.manual('/api/admin/import-scd', { csvText: text.replace(',1', ',2') });
    assert.equal(revised.code, 200);
    assert.equal(h.effects.imports, 2);
});

test('a legacy n8n CSV hash with BOM matches text from a browser without BOM', () => {
    const text = 'House,Qty\n100,1\n';
    const oldHash = createHash('sha256').update('\uFEFF' + text).digest('hex');
    const db = { integrations: { n8nEmailHashes: { [oldHash]: at } } };
    assert.equal(importFileHistory.inspect(db, text, { csv: true }).duplicate, true);
});

test('unreadable Excel can be retried and never claims a successful import', async () => {
    const h = harness();
    const payload = { fileBase64: Buffer.from('invalid').toString('base64') };
    assert.equal((await h.manual('/api/admin/import-xlsx', payload)).code, 422);
    assert.equal((await h.manual('/api/admin/import-xlsx', payload)).code, 422);
    assert.equal(h.effects.parsed, 2);
    assert.equal(h.effects.writes, 0);
});
