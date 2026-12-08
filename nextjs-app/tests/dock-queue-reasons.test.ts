/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{ready,blockers}=require('../src/server/dock-readiness.cjs');

function job(extra:any={}){return {houseNumber:'H1',status:'WaitingForDock',csConfirmed:true,cargoIssuedAt:'2026-12-08T04:49:00Z',driverId:'D1',vehiclePlate:'70-1234',arrivedWh3At:'2026-12-08T04:55:00Z',releaseDocumentReceivedAt:'2026-12-08T04:56:00Z',...extra};}
const db=(jobs:any[])=>({jobs});

test('a job with everything in place has no reasons and is ready',()=>{
 const d=db([job()]),entry={houseNumber:'H1'};
 assert.deepEqual(blockers(d,entry),[]);assert.equal(ready(d,entry),true);
});

test('missing plate is the reason, and the entry is not ready',()=>{
 const d=db([job({vehiclePlate:''})]),entry={houseNumber:'H1'};
 assert.deepEqual(blockers(d,entry),['ยังไม่มีทะเบียนรถ']);assert.equal(ready(d,entry),false);
});

test('each missing step is named; paused queue says so',()=>{
 const d=db([job({csConfirmed:false,releaseDocumentReceivedAt:'',arrivedWh3At:null})]);
 assert.deepEqual(blockers(d,{houseNumber:'H1',autoDispatchPaused:true}),['พักคิวอยู่','CS ยังไม่อนุมัติ','รถยังไม่ถึง WH3','ยังไม่ได้ใบตรวจปล่อย']);
});

test('several Houses on one truck: reasons carry the House number',()=>{
 const d=db([job({vehicleGroupId:'G'}),job({houseNumber:'H2',vehicleGroupId:'G',releaseDocumentReceivedAt:''})]);
 const reasons=blockers(d,{houseNumber:'H1',houseNumbers:['H1','H2']});
 assert.ok(reasons.includes('H2: ยังไม่ได้ใบตรวจปล่อย'),reasons.join(','));
});

test('outbound entries are never auto-ready and the board sends reasons with each queue row',()=>{
 assert.equal(ready(db([job()]),{houseNumber:'H1',queueType:'Outbound'}),false);
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8'),app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
 assert.match(api,/notReadyReasons: item\.queueType === "Outbound" \? \[\] : dockReadiness\.blockers\(db, item\)/);
 assert.match(app,/เรียกเข้าท่าไม่ได้: ' \+ q\.notReadyReasons\.map\(safeHtml\)/);
});
