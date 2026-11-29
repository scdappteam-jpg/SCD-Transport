import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const auto=require('../src/server/dock-auto-release.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
type Job=Record<string,unknown>&{houseNumber:string};
type Db={jobs:Job[],dock:{bays:Record<string,unknown>[],log?:Record<string,unknown>[],autoRelease?:{enabled:boolean}}};
const at='2026-11-29T05:00:00.000Z';
function db(unloaded:boolean[]):Db{
    const houses=unloaded.map((_,i)=>`H${i+1}`);
    return {jobs:houses.map((h,i)=>({houseNumber:h,vehiclePlate:'70-1111',driverId:'d1',dockBayId:'D6',...(unloaded[i]?{wh3UnloadCompletedAt:'2026-11-29T04:50:00Z'}:{})})),
        dock:{bays:[{id:'D6',name:'D6',status:'Occupied',houseNumber:houses[0],houseNumbers:houses,vehiclePlate:'70-1111',driverName:'d',assignedAt:'2026-11-29T04:00:00Z',queueNumber:7}]}};
}
const ok=()=>{};

test('bay is freed automatically once every House on the truck is unloaded',()=>{
    const d=db([true,true]);
    const r=auto.release(d,'D6',at,{assertRelease:ok});
    assert.deepEqual(r,{bayId:'D6',houseNumbers:['H1','H2']});
    const bay=d.dock.bays[0];
    assert.equal(bay.status,'Available');assert.deepEqual(bay.houseNumbers,[]);assert.equal(bay.vehiclePlate,'');
    for(const j of d.jobs){assert.equal(j.dockReleasedAt,at);assert.equal(j.dockBayId,'');assert.equal(j.dockAutoReleased,true);}
    assert.equal(d.dock.log!.at(-1)!.action,'AutoReleased');assert.equal(d.dock.log!.at(-1)!.by,'system:auto-release');
});

test('bay stays occupied while any House is still unloading, or when release rules refuse',()=>{
    const partial=db([true,false]);
    assert.equal(auto.release(partial,'D6',at,{assertRelease:ok}),null);
    assert.equal(partial.dock.bays[0].status,'Occupied');
    const refused=db([true]);
    assert.equal(auto.release(refused,'D6',at,{assertRelease:()=>{throw new Error('ต้องตรวจรับลูกค้ามาส่งเองก่อนคืน Dock');}}),null);
    assert.equal(refused.dock.bays[0].status,'Occupied');
});

test('switch off, unknown bay or already free bay: nothing happens',()=>{
    const off=db([true]);off.dock.autoRelease={enabled:false};
    assert.equal(auto.release(off,'D6',at,{assertRelease:ok}),null);
    assert.equal(auto.release(db([true]),'D9',at,{assertRelease:ok}),null);
    const free=db([true]);free.dock.bays[0].status='Available';
    assert.equal(auto.release(free,'D6',at,{assertRelease:ok}),null);
});

test('real release rules are used: Customer Direct needs its receiving inspection',()=>{
    const d=db([true]);d.jobs[0].shipmentSource='CustomerDirect';
    assert.equal(auto.release(d,'D6',at),null,'no inspection yet');
    d.jobs[0].inboundInspection={checkedAt:'2026-11-29T04:55:00Z'};
    assert.ok(auto.release(d,'D6',at));
});

test('both driver unload routes free the bay and call the next truck; driver is told',()=>{
    assert.equal((api.match(/autoReleaseDockAfterUnload\(db,(round|plan)\.bay\.id\)/g)||[]).length,2);
    assert.match(api,/released\.nextAssigned = dockAutoDispatch\.dispatch\(db\)/);
    assert.match(mobile,/dockResult\?\.autoReleased\?`ลงสินค้าครบแล้ว · คืนช่อง \$\{dockResult\.autoReleased\.bayId\} อัตโนมัติ/);
});
