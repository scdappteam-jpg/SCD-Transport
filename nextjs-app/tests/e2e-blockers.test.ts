import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const api = read('../src/server/legacy-api.cjs');
const mobile = read('../public/legacy/mobile.js');
const mobileHtml = read('../public/legacy/mobile.html');
const quality = read('../public/legacy/mobile-quality.js');
const web = read('../public/legacy/app.js');
const webHtml = read('../public/legacy/index.html');

function stepTracker() {
    const start = api.indexOf('const OUTBOUND_STEP_MILESTONES = {');
    const end = api.indexOf('\n}\n', api.indexOf('function updateTrackedStep(db, job, payload) {')) + 3;
    const ctx: Record<string, unknown> = { nowIso: () => '2026-12-08T01:00:00.000Z', logActivity: () => ({ logId: 'log-1' }) };
    vm.runInNewContext(api.slice(start, end) + '\nthis.updateTrackedStep = updateTrackedStep;', ctx);
    return ctx.updateTrackedStep as (db: object, job: Record<string, unknown>, payload: object) => Record<string, unknown>;
}

test('a stage cannot be finished until its real milestone is saved', () => {
    const update = stepTracker();
    const db = { activityLogs: [] };
    const job: Record<string, unknown> = { houseNumber: 'H1' };
    update(db, job, { stepKey: 'outbound_close', action: 'start', userId: 'u1' });
    assert.throws(() => update(db, job, { stepKey: 'outbound_close', action: 'finish', userId: 'u1' }), /ยังจบขั้นตอนไม่ได้.*Loading Detail.*Close Complete/);
    assert.equal((job.stepTracking as Record<string, { status: string }>).outbound_close.status, 'InProgress');
    Object.assign(job, { loadingDetailUploaded: true, terminalClosedAt: '2026-12-08T01:00:00Z' });
    assert.equal(update(db, job, { stepKey: 'outbound_close', action: 'finish', userId: 'u1' }).status, 'Completed');
});

test('steps without a milestone (return goods) still finish as before', () => {
    const update = stepTracker();
    const job: Record<string, unknown> = { houseNumber: 'H1' };
    assert.equal(update({ activityLogs: [] }, job, { stepKey: 'return_goods', action: 'finish', userId: 'u1' }).status, 'Completed');
});

test('mobile mirrors the server milestones and reopens a stage recorded as done too early', () => {
    const keys = (source: string) => [...source.slice(source.indexOf('const OUTBOUND_STEP_MILESTONES = {'), source.indexOf('};', source.indexOf('const OUTBOUND_STEP_MILESTONES = {'))).matchAll(/^\s+(outbound_\w+):/gm)].map(m => m[1]);
    assert.deepEqual(keys(mobile), keys(api));
    assert.match(mobile, /recorded\?\.status === "Completed" && outboundStepMissing\(job, key\)\.length/);
    assert.match(mobile, /data-step-action="finish" \$\{status !== "InProgress" \|\| missing\.length \? "disabled" : ""\}/);
});

test('pair scan lives on mobile (QA tab), not as a web form the server rejects', () => {
    assert.match(mobileHtml, /id="mqPairSection"/);
    assert.match(quality, /api\("\/api\/qa\/pair-scan", \{ houseNumber: qualityJob\.houseNumber, houseCode, masterCode \}\)/);
    assert.doesNotMatch(web, /pair-scan-form/);
    const meeting = read('../src/server/meeting-api.cjs');
    assert.match(meeting, /pairScanRequired:pairScan\.required\(j\)/);
});

test('admin can enter the Master (MAWB) when opening a job; mobile blocks close without it', () => {
    assert.match(webHtml, /id="adminMawb"/);
    assert.match(web, /mawbNumber: \$\("#adminMawb"\)\?\.value\.trim\(\) \|\| ""/);
    assert.match(mobileHtml, /id="closeBlockNote"/);
    assert.match(mobile, /ยังไม่มีเลข Master \(MAWB\)/);
});

test('a failed action never shows the success tick', () => {
    assert.match(mobile, /showMobileActionModal\("ยังดำเนินการไม่สำเร็จ", message, "error"\)/);
    assert.match(mobile, /icon\.textContent = kind === "error" \? "!" : "✓"/);
});

test('outbound field labels keep a Thai part for the TH/EN toggle', () => {
    for (const en of ['Outbound weighing slip issued by WH3', 'Security original', 'Confirm WH3 documents']) {
        assert.match(mobileHtml, new RegExp(`[\\u0E00-\\u0E7F][^<>]* / ${en}`), en);
    }
    assert.doesNotMatch(mobileHtml, /terminalUnloadDoneBtn/);
});

test('edited browser scripts still parse', () => {
    for (const [name, source] of [['app.js', web], ['mobile.js', mobile], ['mobile-quality.js', quality]]) {
        assert.doesNotThrow(() => new vm.Script(source, { filename: name }), name);
    }
});
