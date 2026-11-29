import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const scope=require('../src/server/ei-scope.cjs');
const ei=require('../src/server/ei-shipping.cjs');
const docs=require('../src/server/shipping-doc-status.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
type Job={houseNumber:string,customerId:string,[k:string]:unknown};
const jobs:Job[]=[{houseNumber:'A1',customerId:'c_a'},{houseNumber:'B1',customerId:'c_b'},{houseNumber:'C1',customerId:'c_c'}];
const db=()=>({customers:[{id:'c_a',name:'A'},{id:'c_b',name:'B'},{id:'c_c',name:'C'}],jobs:structuredClone(jobs).map(j=>({...j,csConfirmed:true,status:'AwaitingReleaseDocument',completedAt:'2026-11-29T01:00:00Z'})),attachments:[],alerts:[]});
const eiA={id:'e1',role:'EI_Customer',eiCustomerIds:['c_a']};

test('only EI accounts with linked customers are scoped; no link = sees every customer',()=>{
    assert.equal(scope.scopeFor({role:'Admin',eiCustomerIds:['c_a']}),null);
    assert.equal(scope.scopeFor({role:'EI_Customer'}),null);
    assert.equal(scope.scopeFor({role:'EI_Customer',eiCustomerIds:[]}),null);
    assert.deepEqual([...scope.scopeFor(eiA)],['c_a']);
});

test('every response to a scoped EI hides other customers: dashboard, jobs, job, alerts, files, customers',()=>{
    const s=scope.scopeFor({role:'EI_Customer',eiCustomerIds:['c_a','c_b']}),d=db();
    const payload={dashboard:{jobs:d.jobs,flightRiskJobs:d.jobs,attachments:[{houseNumber:'A1'},{houseNumber:'C1'}],alerts:[{houseNumber:'B1'},{houseNumber:'C1'},{message:'Batch assigned: 30 jobs'}],billing:[{houseNumber:'C1'}],importChanges:[{x:1}],staffStats:[{x:1}],receiptMasters:[{x:1}],metrics:{openJobs:3,billedAmount:9,pendingAmount:5}},
        jobs:d.jobs,job:d.jobs[2],customers:d.customers,alerts:[{houseNumber:'C1'},{houseNumber:'A1'}]};
    const out=scope.filterPayload(payload,s,d);
    assert.deepEqual(out.dashboard.jobs.map((j:Job)=>j.houseNumber),['A1','B1']);
    assert.deepEqual(out.dashboard.flightRiskJobs.map((j:Job)=>j.houseNumber),['A1','B1']);
    assert.deepEqual(out.dashboard.attachments,[{houseNumber:'A1'}]);
    assert.deepEqual(out.dashboard.alerts,[{houseNumber:'B1'}],'house-less alerts are dropped too');
    assert.deepEqual(out.dashboard.billing,[]);
    assert.deepEqual(out.dashboard.importChanges,[]);assert.deepEqual(out.dashboard.staffStats,[]);
    assert.equal(out.dashboard.metrics.billedAmount,0);
    assert.deepEqual(out.jobs.map((j:Job)=>j.houseNumber),['A1','B1']);
    assert.equal(out.job,undefined);
    assert.deepEqual(out.customers.map((c:{id:string})=>c.id),['c_a','c_b']);
    assert.deepEqual(out.alerts,[{houseNumber:'A1'}]);
    assert.equal(scope.filterPayload(payload,null,d),payload,'unscoped: untouched');
});

test('Shipping · EI page lists only linked customers; actions on other customers are refused',()=>{
    const d=db();
    const q=ei.queue(d,eiA);
    assert.deepEqual(q.arrived.map((r:Job)=>r.houseNumber),['A1']);
    assert.equal(ei.queue(d,{role:'Admin'}).arrived.length,3);
    assert.throws(()=>docs.update(d,eiA,{houseNumbers:['B1'],state:'Completed'},'t'),/ไม่ได้ดูแลลูกค้า/);
    assert.equal(docs.update(d,eiA,{houseNumbers:['A1'],state:'Completed'},'t').length,1);
    (d.jobs[1] as Record<string,unknown>).releaseDocumentReceivedAt='t';
    assert.throws(()=>ei.reviewPermit(d,eiA,{houseNumbers:['B1'],decision:'Approved'},'t'),/ไม่ได้ดูแลลูกค้า/);
});

test('Admin input: only existing customers can be linked',()=>{
    assert.deepEqual(scope.sanitizeIds(db(),['c_a',' c_b ','c_a','']),['c_a','c_b']);
    assert.throws(()=>scope.sanitizeIds(db(),['c_zzz']),/ไม่พบลูกค้า/);
});

test('wired: every JSON response, user save, EI approval; Admin picker in the staff editor',()=>{
    assert.match(api,/if \(res\?\.scdEiScope\) payload = eiScope\.filterPayload\(payload, res\.scdEiScope, res\.scdEiDb\);/);
    assert.match(api,/const eiScopeSet = eiScope\.scopeFor\(sessionUser\(db, req\)\);/);
    assert.match(api,/eiCustomerIds: payload\.role === "EI_Customer" \?/);
    assert.match(api,/try \{ eiScope\.assertJobs\(eiScope\.scopeFor\(actor\), \[ job \]\); \}/);
    assert.match(html,/id="staffEiCustomersField"[^>]*hidden/);
    assert.match(app,/eiCustomerIds: \$\$\("#staffEiCustomerList input:checked"\)/);
    assert.match(app,/eiField\.hidden = \$\("#staffRole"\)\.value !== "EI_Customer"/);
});
