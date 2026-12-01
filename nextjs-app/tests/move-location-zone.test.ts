import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const source=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const route=source.slice(source.indexOf('    if (req.method === "POST" && pathname === "/api/inbound/move-location")'),source.indexOf('    if (req.method === "POST" && pathname === "/api/inbound/close")'));
type Occ={houseNumber:string;pallets?:number;boxes?:number};
type Loc={id:string;code:string;zoneId:string;status?:string;maxPallets?:number;occupiedBy:Occ[]};
function db(){return {jobs:[{houseNumber:'H1',status:'Stored',locationId:'A-01',warehouseZoneId:'zA',warehousePallets:2,warehouseBoxes:10},{houseNumber:'H2',status:'Stored',locationId:'C-01'}],locations:[],
  warehouseMap:{log:[] as {action:string;locationCode:string;fromLocation:string}[],zones:[{id:'zA'},{id:'zB'},{id:'zF',storageMode:'Flexible',maxPallets:4}],locations:[
    {id:'A-01',code:'A-01',zoneId:'zA',occupiedBy:[{houseNumber:'H1',pallets:2,boxes:10}]},
    {id:'B-01',code:'B-01',zoneId:'zB',occupiedBy:[]},
    {id:'C-01',code:'C-01',zoneId:'zB',occupiedBy:[{houseNumber:'H2',pallets:1}]},
    {id:'X-09',code:'X-09',zoneId:'zB',status:'Blocked',occupiedBy:[]},
    {id:'F-01',code:'F-01',zoneId:'zF',maxPallets:3,occupiedBy:[{houseNumber:'H9',pallets:2}]}] as Loc[]}};}
async function move(d:ReturnType<typeof db>,payload:Record<string,unknown>,role='WH_Staff'){
  const ctx=vm.createContext({req:{method:'POST'},res:{},pathname:'/api/inbound/move-location',db:d,parseBody:async()=>payload,
    requireSessionRole:(_d:unknown,_r:unknown,roles:string[])=>roles.includes(role)?{id:'U1',role}:null,findJob:(x:typeof d,h:string)=>x.jobs.find(j=>j.houseNumber===h),
    warehouseInbound:require('../src/server/warehouse-inbound.cjs'),warehouseMapLocations:(x:typeof d)=>x.warehouseMap.locations,inboundReceipts:{house:()=>({complete:true})},
    nowIso:()=>'2026-12-01T10:00:00Z',normalizeJob:(j:unknown)=>j,logActivity:()=>{},writeDb:()=>{},whLog:(x:typeof d,e:{action:string;locationCode:string;fromLocation:string})=>x.warehouseMap.log.push(e),
    sendJson:(_r:unknown,status:number,body:{error?:string})=>({status,body})});
  return vm.runInContext('(async()=>{'+route+'})()',ctx) as Promise<{status:number;body:{error?:string}}>;
}
const occ=(d:ReturnType<typeof db>,c:string)=>d.warehouseMap.locations.find(l=>l.code===c)!.occupiedBy.map(o=>[o.houseNumber,o.pallets??0,o.boxes??0]);

test('moving to another zone moves the goods, the zone and the quantities, and logs it on the map',async()=>{
  const d=db();
  // the movement guard fills pallets/boxes from the current location before the handler runs
  assert.equal((await move(d,{houseNumber:'H1',newLocationId:'b-01',pallets:2,boxes:10})).status,200);
  const job=d.jobs[0];
  assert.deepEqual([job.locationId,job.warehouseZoneId,job.warehousePallets,job.warehouseBoxes],['B-01','zB',2,10]);
  assert.deepEqual(occ(d,'A-01'),[]);
  assert.deepEqual(occ(d,'B-01'),[['H1',2,10]]);
  assert.deepEqual(d.warehouseMap.log.map(e=>[e.action,e.fromLocation,e.locationCode]),[['move','A-01','B-01']]);
});

test('move is refused for a missing, occupied, blocked or over-capacity location and for drivers',async()=>{
  for (const [to,err] of [['Z-99','ไม่พบ Location'],['C-01','Location มี House อื่นอยู่'],['X-09','Location ปิดใช้งานหรือถูกบล็อก']]) {
    const d=db(); const r=await move(d,{houseNumber:'H1',newLocationId:to,pallets:2});
    assert.equal(r.body.error,err); assert.equal(d.jobs[0].locationId,'A-01'); assert.equal(d.jobs[0].warehouseZoneId,'zA');
  }
  const d=db(); assert.match((await move(d,{houseNumber:'H1',newLocationId:'F-01',pallets:2})).body.error||'',/เกินความจุ Location/);
  assert.equal((await move(db(),{houseNumber:'H1',newLocationId:'B-01'},'Driver')).status,403);
});

test('Load Plan has a button that opens the Cargo Transfer / weight slip window',()=>{
  assert.match(html,/id="lpCargoTransferBtn"[^>]*>[\s\S]*?ใบขอชั่ง · Cargo Transfer/);
  assert.match(front,/\$\("#lpCargoTransferBtn"\)\?\.addEventListener\("click", \(\) => \{\n\s+if \(!\(state\.loadPlan\?\.rows \|\| \[\]\)\.length\) return toast\([^)]*\);\n\s+openCargoTransferModal\(\);/);
  assert.match(front,/move: "ย้าย"/);
});
