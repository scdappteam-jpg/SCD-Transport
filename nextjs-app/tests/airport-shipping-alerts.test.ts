import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const docs=require('../src/server/shipping-doc-status.cjs');
const ei=require('../src/server/ei-shipping.cjs');
const { route, completed, image }=require('./helpers/pickup-flow-fixture.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
type Alert={kind?:string,message:string,audience?:string[]};
type Job=Record<string,unknown>&{houseNumber:string};
const live=()=>({...image,captureSource:'live-camera',capturedAt:new Date().toISOString()});

test('airport arrival: live photo, alerts Shipping, keeps the WH3 step next, runs once',async()=>{
    const d=await completed();
    assert.equal((await route(d,'arrive-airport',{arrivalPhoto:{...image}})).status,422,'gallery photo refused');
    const r=await route(d,'arrive-airport',{arrivalPhoto:live()});
    assert.equal(r.status,200);
    const job=d.jobs[0];
    assert.ok(job.arrivedAirportAt);
    assert.equal(job.driverRouteStatus,'ReturningWH3','WH3 button stays available');
    const alert=(d.alerts as Alert[]).find(a=>a.kind==='EI-Airport');
    assert.ok(alert&&/ถึงสนามบินแล้ว/.test(alert.message));
    assert.ok(alert!.audience!.includes('EI_Customer'));
    const again=await route(d,'arrive-airport',{arrivalPhoto:live()});
    assert.equal(again.body.replayed,true);
    assert.equal((d.alerts as Alert[]).filter(a=>a.kind==='EI-Airport').length,1,'no duplicate alert');
    assert.equal((await route(d,'arrive-wh3',{arrivalPhoto:live()})).status,200,'WH3 still works after airport');
    const wh3=(d.alerts as Alert[]).find(a=>a.kind==='EI-Step2');
    assert.ok(wh3&&/ถึง WH3 แล้ว/.test(wh3.message)&&!/สนามบิน/.test(wh3.message),'WH3 alert is its own message');
});

test('airport arrival is refused before the pickup round is complete',async()=>{
    const { fixture }=require('./helpers/pickup-flow-fixture.cjs');
    const d=fixture();
    assert.equal((await route(d,'arrive-airport',{arrivalPhoto:live()})).status,409);
});

test('Shipping doc status completes itself at WH3 once the release document and document check are in',()=>{
    const base={houseNumber:'H1',arrivedWh3At:'2026-11-29T01:00:00Z',releaseDocumentReceivedAt:'2026-11-29T01:10:00Z'};
    assert.deepEqual(docs.autoComplete([{...base}],'2026-11-29T02:00:00Z'),[],'documents not checked yet');
    const found:Job={...base,inboundDocStatus:'Found',shippingDocStatus:{state:'InProgress',reasons:['NoInvoice']}};
    const changed=docs.autoComplete([found],'2026-11-29T02:00:00Z');
    assert.equal(changed.length,1);
    assert.equal((found.shippingDocStatus as {state:string}).state,'Completed');
    assert.equal((found.shippingDocStatus as {auto:boolean}).auto,true);
    assert.equal((found.shippingDocHistory as {previousState:string}[]).at(-1)!.previousState,'InProgress');
    const inspected:Job={...base,inboundInspection:{checks:{references:true,invoice:true,packing:true,condition:true}}};
    assert.equal(docs.autoComplete([inspected],'2026-11-29T02:00:00Z').length,1,'receiving inspection counts as a document check');
    assert.deepEqual(docs.autoComplete([found],'2026-11-29T03:00:00Z'),[],'already completed: no change, no second alert');
    assert.deepEqual(docs.autoComplete([{...base,arrivedWh3At:'',inboundDocStatus:'Found'}],'x'),[],'not at WH3 yet');
});

test('auto-complete is wired to WH3 arrival, release document, document check and inspection; Terminal arrival alerts Shipping',()=>{
    assert.ok((api.match(/await autoCompleteShippingDocs\(db/g)||[]).length>=4);
    assert.match(api,/if\(payload\.action==='inspection'\)\{const live=findJob\(db,result\.job\.houseNumber\);if\(live\)await autoCompleteShippingDocs/);
    assert.equal((api.match(/srsAlerts\.arrivedTerminal\(/g)||[]).length,2,'both Terminal arrival paths');
});

test('Shipping page lists the new alerts and the airport time; driver app has the airport button',()=>{
    const db={jobs:[],attachments:[],alerts:['EI-Airport','EI-DocsComplete','EI-Terminal','Other'].map(kind=>({kind,message:kind}))};
    const q=ei.queue(db,{role:'EI_Customer'});
    assert.deepEqual(q.alerts.map((a:Alert)=>a.kind).sort(),['EI-Airport','EI-DocsComplete','EI-Terminal']);
    assert.match(html,/id="arriveAirportBtn"[^>]*>📷 ถึงสนามบินแล้ว/);
    assert.ok(html.indexOf('arriveAirportBtn')<html.indexOf('arriveWh3Btn'));
    assert.match(mobile,/api\("\/api\/pickup\/arrive-airport"/);
    assert.match(mobile,/livePhotoUpload\("ถึงสนามบิน/);
});
