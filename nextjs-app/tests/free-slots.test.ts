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

test('the route needs a warehouse or transport login',()=>{
  const api=read('../src/server/legacy-api.cjs');
  const i=api.indexOf('pathname === "/api/warehouse/free-slots")');
  assert.ok(i>0);
  assert.match(api.slice(i,i+400),/requireSessionRole\(db, req, \[ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "Team_Transport" \]\)/);
});

test('putaway on mobile and web opens the picker, and mobile no longer pre-fills A-01',()=>{
  const html=read('../public/legacy/mobile.html'),mobile=read('../public/legacy/mobile.js'),page=read('../public/legacy/warehouse-inbound-page.js'),index=read('../public/legacy/index.html');
  assert.ok(!html.includes('id="scanLocation" inputmode="text" autocomplete="off" value="A-01"'));
  assert.ok(html.includes('id="putawayFreeBtn"')&&html.includes('id="moveFreeBtn"'));
  assert.ok(html.indexOf('free-slot-picker.js')<html.indexOf('mobile.js?v='));
  assert.match(mobile,/\$\("#putawayFreeBtn"\)\?\.addEventListener\("click", \(\) => pickFreeSlot\("#scanLocation"\)\)/);
  assert.match(page,/getElementById\('wiFreeSlots'\)\?\.addEventListener\('click',\(\)=>window\.FreeSlotPicker\?\.open/);
  assert.ok(index.indexOf('free-slot-picker.js')<index.indexOf('warehouse-inbound-page.js'));
});

test('the reservation dropdown shows free slots and fill, and warns when nearly full',()=>{
  const app=read('../public/legacy/app.js');
  const label=app.slice(app.indexOf('function reservationZoneLabel('),app.indexOf('async function openWarehouseReservationModal('));
  const fn=new Function(`${label};return reservationZoneLabel;`)();
  const room=new Map([['z1',{free:3,total:10,fillPct:65}],['z2',{free:0,total:4,fillPct:92}]]);
  assert.equal(fn({id:'z1',name:'Zone A'},room),'Zone A · ว่าง 3/10 ช่อง · ใช้ไป 65%');
  assert.equal(fn({id:'z2',name:'Zone B'},room),'Zone B · ว่าง 0/4 ช่อง · ใช้ไป 92% · ⚠ เกือบเต็ม');
  assert.equal(fn({id:'z3',name:'Zone C'},room),'Zone C');
});
