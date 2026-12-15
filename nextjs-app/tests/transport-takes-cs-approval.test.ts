import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = (p: string) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const app = read('../public/legacy/app.js');
const api = read('../src/server/legacy-api.cjs');
const html = read('../public/legacy/index.html');

function fn(name: string) {
    const start = app.search(new RegExp(`(async )?function ${name}\\(`));
    assert.ok(start >= 0, `${name} missing`);
    let depth = 0, i = app.indexOf('{', start);
    for (; i < app.length; i++) { if (app[i] === '{') depth++; else if (app[i] === '}' && --depth === 0) break; }
    return app.slice(start, i + 1);
}

test('Team Transport may confirm and reject the CS approval', () => {
    for (const route of ['/api/jobs/cs-confirm', '/api/jobs/cs-reject']) {
        const at = api.indexOf(`pathname === "${route}"`);
        assert.match(api.slice(at, at + 400), /requireSessionRole\(db, req, \[ "Admin", "Executive", "Team_Transport", "CS" \]\)/, route);
    }
    assert.ok(require('../src/server/receipt-count-correction.cjs').REVIEWERS.includes('Team_Transport'));
    assert.match(app, /\[ "Team_Transport", "CS", "Admin", "Executive" \]\.includes\(currentWebUser\(\)\?\.role\)\) return;/);
});

test('CS is not offered for new users but stays for an existing CS user', () => {
    assert.match(html, /<option value="CS" data-retired hidden disabled>/);
    assert.match(fn('openStaffEditor'), /retiredCs\.hidden = retiredCs\.disabled = user\?\.role !== "CS"/);
});

const jobs = [
    { houseNumber: 'H1', customerName: 'C', csContactName: 'Old' },
    { houseNumber: 'H2', customerName: 'C' },
    { houseNumber: 'H3', customerName: 'D' },
];

async function runAsk(choice: string | null, answers: (string | null)[]) {
    const prompts: any[] = [];
    const c = vm.createContext({
        scdChoice: async () => choice,
        scdPrompt: async (o: any) => { prompts.push(o); return answers.shift() ?? null; },
        jobPackingLabel: () => '1 CTN',
    });
    vm.runInContext(fn('csAskBulkContacts') + '\n' + fn('csContactBatches'), c);
    const contacts = await vm.runInContext('csAskBulkContacts', c)(jobs);
    const batches = contacts ? vm.runInContext('csContactBatches', c)(jobs, contacts) : null;
    return { contacts, batches: JSON.parse(JSON.stringify(batches)), prompts };
}

test('after the invoice: one contact for all Houses', async () => {
    const r = await runAsk('same', ['Somchai', '0812345678']);
    assert.deepEqual(r.batches, [{ houseNumbers: ['H1', 'H2', 'H3'], contactName: 'Somchai', contactPhone: '0812345678' }]);
});

test('after the invoice: a contact per House, grouped into one request per contact', async () => {
    const r = await runAsk('each', ['A', '01', 'B', '', 'A', '01']);
    assert.deepEqual(r.batches, [
        { houseNumbers: ['H1', 'H3'], contactName: 'A', contactPhone: '01' },
        { houseNumbers: ['H2'], contactName: 'B', contactPhone: '' },
    ]);
    assert.equal(r.prompts[0].value, 'Old', 'an existing contact is offered');
    assert.match(r.prompts[0].title, /H1 \(1\/3\)/);
});

test('after the invoice: no contact, or cancel', async () => {
    assert.deepEqual((await runAsk('none', [])).batches, [{ houseNumbers: ['H1', 'H2', 'H3'] }]);
    assert.equal((await runAsk(null, [])).contacts, null);
    assert.equal((await runAsk('each', ['A', '01', null])).contacts, null, 'cancel part way stops the confirm');
});

test('bulk confirm asks for contacts right after the invoice and sends them', () => {
    const bulk = fn('csBulkConfirmFiltered');
    assert.ok(bulk.indexOf('csAskBulkContacts(jobs)') > bulk.indexOf('if (!invoiceNo) return;'));
    assert.ok(bulk.indexOf('csAskBulkContacts(jobs)') < bulk.indexOf('showWhConfirm'));
    assert.match(bulk, /for \(const batch of csContactBatches\(jobs, contacts\)\)/);
});
