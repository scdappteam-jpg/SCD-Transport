import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {freeSlots}=require('../src/server/free-slots.cjs');
const inbound=require('../src/server/warehouse-inbound.cjs');
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');

const db=()=>({
  jobs:[{houseNumber:'H1',warehouseReservedZoneId:'zB'},{houseNumber:'H2'},{houseNumber:'H3'}],
  warehouseMap:{zones:[
    {id:'zA',name:'Zone A',rows:1,cols:3},
    {id:'zB',name:'Zone B',rows:1,cols:2},
    {id:'zF',name:'Floor',rows:1,cols:2,storageMode:'Flexible'},
  ],locations:[
    {id:'a1',code:'A-01',zoneId:'zA',row:0,col:0,maxLevels:1,occupiedBy:[]},
    {id:'a2',code:'A-02',zoneId:'zA',row:0,col:1,maxLevels:1,occupiedBy:[{houseNumber:'H2'}]},
    {id:'a3',code:'A-03',zoneId:'zA',row:0,col:2,maxLevels:1,occupiedBy:[],status:'Blocked'},
    {id:'b1',code:'B-01',zoneId:'zB',row:0,col:0,maxLevels:1,occupiedBy:[{houseNumber:'H1'}]},
    {id:'b2',code:'B-02',zoneId:'zB',row:0,col:1,maxLevels:1,occupiedBy:[]},
    {id:'f1',code:'F-01',zoneId:'zF',row:0,col:0,maxBoxes:10,occupiedBy:[{houseNumber:'H2',boxes:4}]},
    {id:'f2',code:'F-02',zoneId:'zF',row:0,col:1,occupiedBy:[{houseNumber:'H3'}]},
  ]}
});

test('free slots: the reserved zone comes first and each slot says if it can take the House',()=>{
  const r=freeSlots(db(),'H1');
  assert.equal(r.zones[0].id,'zB');
  assert.equal(r.zones[0].reserved,true);
  const state=Object.fromEntries(r.zones.flatMap((z:any)=>z.cells.map((c:any)=>[c.code,c.state])));
  assert.deepEqual(state,{'B-01':'mine','B-02':'free','A-01':'free','A-02':'full','A-03':'blocked','F-01':'partial','F-02':'full'});
  const a=r.zones.find((z:any)=>z.id==='zA');
  assert.equal(a.freeCount,1);assert.equal(a.total,2);
});

test('every slot shown as free or partial is accepted by the putaway check',()=>{
  const d=db();const job=d.jobs[0];
  for(const z of freeSlots(d,'H1').zones)for(const c of z.cells){
    const ok=(()=>{try{inbound.validateLocation(d,job,{locationId:c.code,boxes:1});return true;}catch{return false;}})();
    assert.equal(ok,['free','partial','mine'].includes(c.state),c.code+' '+c.state);
  }
});

test('the route needs a warehouse, transport, QC or tagging login',()=>{
  const api=read('../src/server/legacy-api.cjs');
  const i=api.indexOf('pathname === "/api/warehouse/free-slots")');
  assert.ok(i>0);
  assert.match(api.slice(i,i+400),/requireSessionRole\(db, req, \[ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "Team_Transport", "QA_Inspector", "Tagging_Staff" \]\)/);
});

test('putaway on mobile and web opens the picker, and mobile no longer pre-fills A-01',()=>{
  const html=read('../public/legacy/mobile.html'),mobile=read('../public/legacy/mobile.js'),page=read('../public/legacy/warehouse-inbound-page.js'),index=read('../public/legacy/index.html');
  assert.ok(!html.includes('id="scanLocation" inputmode="text" autocomplete="off" value="A-01"'));
  assert.ok(html.includes('id="putawayFreeBtn"')&&html.includes('id="moveFreeBtn"'));
  assert.ok(html.indexOf('free-slot-picker.js')<html.indexOf('mobile.js?v='));
  assert.match(mobile,/\$\("#putawayFreeBtn"\)\?\.addEventListener\("click", \(\) => pickFreeSlot\("#scanLocation"\)\)/);
  assert.match(page,/getElementById\('wiFreeSlots'\)\?\.addEventListener\('click',\(\)=>window\.FreeSlotPicker\?\.open\(\{houseNumber:house,needPallets:/);
  assert.ok(index.indexOf('free-slot-picker.js')<index.indexOf('warehouse-inbound-page.js'));
});

test('the reservation dropdown shows pallets left per zone, and warns when nearly full',()=>{
  const app=read('../public/legacy/app.js');
  const label=app.slice(app.indexOf('function reservationZoneLabel('),app.indexOf('async function openWarehouseReservationModal('));
  const fn=new Function(`${label};return reservationZoneLabel;`)();
  const room=new Map([['z1',{max:40,left:14,fillPct:65}],['z2',{max:20,left:1,fillPct:95}],['z3',{max:0,left:0,fillPct:0}]]);
  assert.equal(fn({id:'z1',name:'Zone A'},room),'Zone A · เหลือ 14/40 PLT · ใช้ไป 65%');
  assert.equal(fn({id:'z2',name:'Zone B'},room),'Zone B · เหลือ 1/20 PLT · ใช้ไป 95% · ⚠ เกือบเต็ม');
  assert.equal(fn({id:'z3',name:'Zone C'},room),'Zone C · ยังไม่ตั้งความจุ');
  assert.equal(fn({id:'z9',name:'Zone D'},room),'Zone D');
});

const capDb=()=>({
  jobs:[{houseNumber:'H1'},{houseNumber:'H2'},{houseNumber:'H3',warehouseReservedZoneId:'zS',warehouseReservationStatus:'Reserved',warehouseReservedPallets:5}],
  warehouseMap:{zones:[{id:'zS',name:'โซนเก็บสินค้า',prefix:'STORAGE',rows:1,cols:2,maxPallets:20},{id:'zN',name:'ไม่ตั้งความจุ',prefix:'R003',rows:1,cols:1}],
  locations:[{id:'s1',code:'S-01',zoneId:'zS',row:0,col:0,maxLevels:1,occupiedBy:[{houseNumber:'H2',pallets:12}]},{id:'s2',code:'S-02',zoneId:'zS',row:0,col:1,maxLevels:1,occupiedBy:[]},{id:'n1',code:'N-01',zoneId:'zN',row:0,col:0,maxLevels:1,occupiedBy:[]}]}
});

test('zones are sized in pallets: used, reserved by others and the zone-level code',()=>{
  const z=freeSlots(capDb(),'H1').zones.find((x:any)=>x.id==='zS');
  assert.equal(z.floorCode,'STORAGE-ZONE');
  assert.equal(z.maxPallets,20);assert.equal(z.usedPallets,12);assert.equal(z.reservedPallets,5);assert.equal(z.houseCount,1);
  assert.equal(z.cells.length,2,'the zone-level area is not drawn as a slot');
});

test('storing by zone shares the zone, needs pallets, and stops at the zone pallet limit',()=>{
  const d=capDb();const job=d.jobs[0];
  assert.throws(()=>inbound.validateLocation(d,job,{locationId:'STORAGE-ZONE'}),/ต้องใส่จำนวนพาเลท/);
  // A cartons-only House is stored by its carton count, with no pallet estimate.
  assert.equal(inbound.validateLocation(capDb(),capDb().jobs[0],{locationId:'STORAGE-ZONE',boxes:14}).code,'STORAGE-ZONE');
  const loc=inbound.validateLocation(d,job,{locationId:'storage-zone',pallets:8});
  assert.equal(loc.zoneLevel,true);assert.equal(loc.code,'STORAGE-ZONE');
  assert.equal(d.warehouseMap.locations.filter((l:any)=>l.zoneLevel).length,1,'created once');
  loc.occupiedBy.push({houseNumber:'H3',pallets:4});
  assert.ok(inbound.validateLocation(d,job,{locationId:'STORAGE-ZONE',pallets:4}),'shared with another House, 12+4+4=20');
  assert.throws(()=>inbound.validateLocation(d,job,{locationId:'STORAGE-ZONE',pallets:5}),/เกินความจุ Zone: pallets/);
  assert.ok(inbound.validateLocation(d,job,{locationId:'R003-ZONE',pallets:50}),'no limit set: accepted');
  assert.throws(()=>inbound.validateLocation(d,job,{locationId:'NOPE-ZONE',pallets:1}),/ไม่พบ Location/);
});

test('the picker says if a House fits a zone by pallets',()=>{
  const src=read('../public/legacy/free-slot-picker.js');
  const ctx:any={window:{},document:{}};
  new Function('window','document',src)(ctx.window,ctx.document);
  const fit=ctx.window.FreeSlotPicker.zoneFit;
  const zone={active:true,maxPallets:20,usedPallets:12,reservedPallets:5};
  assert.equal(fit(zone,2).state,'tight');
  assert.equal(fit(zone,9).state,'over');assert.equal(fit(zone,9).pickable,false);
  assert.equal(fit({...zone,reservedPallets:0},2).state,'ok');
  assert.equal(fit({...zone,maxPallets:0},30).state,'unset');assert.equal(fit({...zone,maxPallets:0},30).pickable,true);
});

test('putaway and move keep the zone and quantities, and end the reservation',()=>{
  const api=read('../src/server/legacy-api.cjs');
  const twin=api.slice(api.indexOf('pathname === "/api/inbound/twin-scan"'),api.indexOf('pathname === "/api/inbound/move-location"'));
  assert.match(twin,/job\.warehouseZoneId = wmLocation\.zoneId;\s*job\.warehouseReservedZoneId = "";/);
  const move=api.slice(api.indexOf('pathname === "/api/inbound/move-location"'));
  assert.ok(move.indexOf('storageQuantities(db, job, payload)')<move.indexOf('validateLocation('));
  const assign=api.slice(api.indexOf('pathname === "/api/warehouse/location/assign"'));
  assert.match(assign.slice(0,1500),/loc\.zoneLevel === true\) \{[\s\S]*?validateLocation\(db, job/);
});
