import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const ei=require('../src/server/ei-shipping.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const quality=readFileSync(new URL('../src/server/meeting-api.cjs',import.meta.url),'utf8');
const inbound=readFileSync(new URL('../src/server/warehouse-inbound.cjs',import.meta.url),'utf8');
const ui=readFileSync(new URL('../public/legacy/storage-warehouse.js',import.meta.url),'utf8');
const page=readFileSync(new URL('../public/legacy/shipping-ei-page.js',import.meta.url),'utf8');
const index=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const mobileHtml=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
const now='2026-12-01T08:00:00.000Z';
type Job=Record<string,unknown>;
const ei1={id:'EI-1',role:'EI_Customer',name:'EI One'};
const cs1={id:'CS-1',role:'CS',name:'CS One'};
const db=()=>({jobs:[
  {houseNumber:'H1',customerId:'C1',csConfirmed:true,status:'Stored',arrivedWh3At:now},
  {houseNumber:'H2',customerId:'C2',csConfirmed:true,status:'Stored',arrivedWh3At:now,storageWarehouse:{warehouse:'WH3',by:'EI-1',at:now}},
  {houseNumber:'H3',customerId:'C1',csConfirmed:true,status:'Stored',arrivedWh3At:now,tagInspection:{revision:1}},
  {houseNumber:'H4',customerId:'C1',csConfirmed:true,status:'Pending'},
  {houseNumber:'H5',customerId:'C1',csConfirmed:true,status:'EIApproved',arrivedWh3At:now,cargoTransferIssuedAt:now},
] as Job[],attachments:[],alerts:[]});

test('the tab lists received, untagged Houses with the ones still to choose first; only SCD may choose',()=>{
  const q=ei.queue(db(),ei1);
  assert.equal(q.canChooseWarehouse,false);
  assert.equal(ei.queue(db(),cs1).canChooseWarehouse,true);
  assert.equal(ei.queue(db(),{id:'L',role:'WH3_TeamLeader'}).canChooseWarehouse,true);
  assert.deepEqual(q.warehouse.map((r:Job)=>r.houseNumber),['H1','H2']);
  assert.equal(q.counts.warehouse,1);
  assert.equal(q.warehouse[1].storageWarehouse.warehouse,'WH3');
});

test('SCD staff can set EAGLE or WH3 for several Houses and the history is kept',()=>{
  const d=db();
  const r=ei.setWarehouse(d,cs1,{houseNumbers:['H1','H2'],warehouse:'eagle'},now);
  assert.equal(r.warehouse,'EAGLE');
  assert.equal(r.changed.length,2);
  const h2=d.jobs[1] as {storageWarehouse:{warehouse:string;previous:string;byName:string};storageWarehouseHistory:unknown[]};
  assert.equal(h2.storageWarehouse.warehouse,'EAGLE');
  assert.equal(h2.storageWarehouse.previous,'WH3');
  assert.equal(h2.storageWarehouse.byName,'CS One');
  assert.equal(h2.storageWarehouseHistory.length,1);
  assert.equal(ei.setWarehouse(d,{id:'A',role:'Admin'},{houseNumber:'H1',warehouse:'EAGLE'},now).changed.length,0);
});

test('choice is refused for EI, other roles, unknown warehouses and tagged goods',()=>{
  assert.throws(()=>ei.setWarehouse(db(),ei1,{houseNumber:'H1',warehouse:'EAGLE'},now),/เฉพาะทีม SCD/);
  assert.throws(()=>ei.setWarehouse(db(),{id:'W',role:'WH_Staff'},{houseNumber:'H1',warehouse:'EAGLE'},now),/เฉพาะทีม SCD/);
  assert.throws(()=>ei.setWarehouse(db(),cs1,{houseNumber:'H1',warehouse:'BKK'},now),/EAGLE หรือ WH3/);
  assert.throws(()=>ei.setWarehouse(db(),cs1,{houseNumber:'H3',warehouse:'EAGLE'},now),/ติดแท็กแล้ว/);
  assert.throws(()=>ei.setWarehouse(db(),cs1,{houseNumber:'NOPE',warehouse:'WH3'},now),/ไม่พบ House/);
});

test('route alerts WH staff only when something changed, and receivers get the field',()=>{
  const route=api.slice(api.indexOf('pathname === "/api/shipping/storage-warehouse"'),api.indexOf('pathname === "/api/shipping/doc-status"'));
  assert.match(route,/if \(result\.changed\.length\)/);
  assert.match(route,/kind: "WH-StorageWarehouse"/);
  assert.match(route,/roles: \["WH_Staff", "WH3_TeamLeader", "Admin"\]/);
  assert.ok(quality.includes('storageWarehouse:j.storageWarehouse||null'));
  assert.ok(inbound.includes("const keys=['houseNumber','storageWarehouse',"));
});

test('badge tells receivers where the goods go, on web and mobile',()=>{
  const win:{StorageWarehouseUI?:{badge:(j:unknown,o?:unknown)=>string}}={};
  const doc={getElementById:()=>null,createElement:()=>({}),head:{append(){}}};
  vm.runInNewContext(ui,{window:win,document:doc});
  const badge=win.StorageWarehouseUI!.badge;
  assert.match(badge({storageWarehouse:{warehouse:'EAGLE',byName:'EI One',at:now}}),/sw-badge eagle.*ไปคลัง EAGLE.*เลือกโดย EI One/s);
  assert.match(badge({storageWarehouse:{warehouse:'WH3'}},{compact:true}),/sw-chip wh3">เก็บคลัง WH3/);
  assert.match(badge({}),/รอ SCD เลือกคลัง/);
  assert.ok(page.includes('data.canChooseWarehouse ? `<div class="ei-wh-actions">'));
  assert.ok(page.includes('"/api/shipping/storage-warehouse"'));
  assert.ok(index.indexOf('storage-warehouse.js')<index.indexOf('shipping-ei-page.js'));
  assert.ok(mobileHtml.indexOf('storage-warehouse.js')<mobileHtml.indexOf('mobile-quality.js'));
});
