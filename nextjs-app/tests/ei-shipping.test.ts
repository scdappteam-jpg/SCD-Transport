import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const ei = require('../src/server/ei-shipping.cjs');
type Row = Record<string, unknown>;
const at = '2026-11-28T03:00:00.000Z';
function db() {
    const base = { csConfirmed: true, customerName: 'SIT ONLY' };
    return {
        jobs: [
            { ...base, houseNumber: 'SIT-PREP', completedAt: at, status: 'PickedUp', flightTime: '2026-11-28T10:00:00Z' },
            { ...base, houseNumber: 'SIT-PREP-DONE', completedAt: at, status: 'PickedUp', shippingDocStatus: { state: 'Completed' } },
            { ...base, houseNumber: 'SIT-ARRIVED', completedAt: at, arrivedWh3At: at, status: 'AwaitingReleaseDocument', flightTime: '2026-11-28T08:00:00Z' },
            { ...base, houseNumber: 'SIT-PERMIT', releaseDocumentReceivedAt: at, status: 'WaitingForDock' },
            { ...base, houseNumber: 'SIT-OUT', outboundPickedAt: at, status: 'OutboundConfirmed' },
            { ...base, houseNumber: 'SIT-CANCEL', completedAt: at, status: 'Cancelled' },
            { houseNumber: 'SIT-NOCS', completedAt: at, status: 'PickedUp' }
        ] as Row[],
        attachments: [{ houseNumber: 'SIT-PERMIT', fileType: 'ReleaseDocument', fileId: 'F1', url: '/storage/f1.jpg' }],
        alerts: [{ kind: 'EI-Step1', message: 'm', createdAt: at }, { kind: 'Other', message: 'x' }]
    };
}

test('EI queue sorts work into the three tabs and leaves out closed or unconfirmed Houses', () => {
    const q = ei.queue(db(), { id: 'E', role: 'EI_Customer' });
    assert.deepEqual(q.prep.map((r: Row) => r.houseNumber), ['SIT-ARRIVED', 'SIT-PREP']);
    assert.deepEqual(q.arrived.map((r: Row) => r.houseNumber), ['SIT-ARRIVED']);
    assert.equal(q.permit, undefined, 'EI no longer re-checks the release document');
    assert.deepEqual(q.outbound.map((r: Row) => r.houseNumber), ['SIT-OUT']);
    assert.deepEqual(q.counts, { prep: 2, arrived: 1, outbound: 1 });
    assert.equal(q.warehouse, undefined, 'the EAGLE/WH3 storage choice was removed');
    assert.equal(q.canChooseWarehouse, undefined);
    assert.equal(q.alerts.length, 1);
    assert.equal(q.canReview, true);
    assert.equal(ei.queue(db(), { id: 'L', role: 'WH3_TeamLeader' }).canReview, false);
    assert.throws(() => ei.queue(db(), { id: 'D', role: 'Driver' }), /สิทธิ์/);
});

test('the EI release-document check is gone: no tab, no review route, no reject alert', () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.equal(ei.reviewPermit, undefined);
    assert.doesNotMatch(read('../src/server/legacy-api.cjs'), /\/api\/shipping\/permit-review/);
    assert.doesNotMatch(read('../src/server/telegram-notify.cjs'), /Permit-Rejected/);
    const page = read('../public/legacy/shipping-ei-page.js');
    assert.doesNotMatch(page, /ตรวจใบตรวจปล่อย|data-permit|permit-review/);
    assert.match(page, /if \(!TABS\.some\(\(\[key\]\) => key === tab\)\) tab = "prep";/, 'a saved "permit" tab falls back to prep');
    // The driver's release document still opens the dock queue.
    const d = db();
    assert.equal((d.jobs as { houseNumber: string; status?: string }[]).find(j => j.houseNumber === 'SIT-PERMIT')?.status, 'WaitingForDock');
});
