/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {setPlate}=require('../src/server/dock-set-plate.cjs'),{ready,blockers}=require('../src/server/dock-readiness.cjs'),auto=require('../src/server/dock-auto-dispatch.cjs');
const at='2026-12-08T06:00:00.000Z';

function fixture():any{
 return {jobs:[{houseNumber:'4840815371',status:'WaitingForDock',csConfirmed:true,cargoIssuedAt:at,driverId:'sit-role-driver',driverName:'SIT ทดสอบ Driver',vehiclePlate:'',arrivedWh3At:at,releaseDocumentReceivedAt:at,customerName:'QMB'}],
  dock:{queue:[{id:'Q1',houseNumber:'4840815371',queueType:'Inbound',vehiclePlate:'',arrivedAt:at}],bays:[{id:'D1',name:'ท่า 1',status:'Available',zone:'A'},{id:'D6',name:'ท่า 6',status:'Available',zone:'WH3'}]}};
}

test('setting the plate on a queued round clears the only blocker and the truck is auto-called',()=>{
 const db=fixture(),entry=db.dock.queue[0];
 assert.deepEqual(blockers(db,entry),['ยังไม่มีทะเบียนรถ']);
 const result=setPlate(db,{actor:{id:'A',role:'Admin'},houseNumber:'4840815371',vehiclePlate:' SIT-TEST ',at});
 assert.deepEqual(result,{houses:['4840815371'],vehiclePlate:'SIT-TEST'});
 assert.equal(db.jobs[0].vehiclePlate,'SIT-TEST');assert.equal(db.jobs[0].vehiclePlateSetBy,'A');assert.equal(entry.vehiclePlate,'SIT-TEST');
 assert.equal(ready(db,entry),true);
 const assigned=auto.dispatch(db,at);
 assert.equal(assigned.length,1);assert.equal(assigned[0].bayId,'D6');assert.equal(db.dock.bays[1].status,'Occupied');assert.equal(db.dock.bays[1].vehiclePlate,'SIT-TEST');assert.equal(db.dock.bays[0].status,'Available');
 assert.equal(db.dock.queue.length,0);
});

test('only Admin, WH3 lead and Transport team; plate required; House must be in the queue',()=>{
 const db=fixture();
 assert.throws(()=>setPlate(db,{actor:{id:'D',role:'Driver'},houseNumber:'4840815371',vehiclePlate:'70-1',at}),(e:any)=>e.code==='FORBIDDEN');
 assert.throws(()=>setPlate(db,{actor:{id:'A',role:'Admin'},houseNumber:'4840815371',vehiclePlate:' ',at}),(e:any)=>e.code==='PLATE_REQUIRED');
 assert.throws(()=>setPlate(db,{actor:{id:'A',role:'WH3_TeamLeader'},houseNumber:'NOPE',vehiclePlate:'70-1',at}),(e:any)=>e.code==='NOT_IN_QUEUE');
 assert.equal(db.jobs[0].vehiclePlate,'');
});

test('route and queue button are wired',()=>{
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8'),app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
 assert.match(api,/pathname === "\/api\/dock\/set-plate"[\s\S]{0,600}writeDb\(db\); \/\/ also runs the automatic bay call/);
 assert.match(app,/includes\("ยังไม่มีทะเบียนรถ"\)[\s\S]{0,200}dockSetPlate\(this\.dataset\.house\)/);
});

test('bay suggestion only offers bays that take the truck type (inbound never gets D1)',()=>{
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
 const fn=api.slice(api.indexOf('function dockSuggestBay('),api.indexOf('function dockNormalizeQueue('));
 assert.match(fn,/dockLayout\.accepts\(bay, type\)/);assert.match(fn,/!dockLayout\.isRetired\(bay\)/);
});
