import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const source=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const route=source.slice(source.indexOf('    if (req.method === "POST" && pathname === "/api/outbound/aot-booking")'),source.indexOf('    if (req.method === "POST" && pathname === "/api/outbound/load-bay")'));
const fn=(name:string)=>front.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`,'m'))![0];
type Job={houseNumber:string;eiApproved?:boolean;wh3PreDispatchReady?:boolean;aotBookedAt?:string;aotApprovedAt?:string;aotQueueNo?:string;[k:string]:unknown};

function server(job:Job,payload:Record<string,unknown>,role='Admin'){
    let writes=0;
    const db={jobs:[job]};
    const ctx=vm.createContext({outboundTiming:require('../src/server/outbound-timing.cjs'),outboundDriverLeg:require('../src/server/outbound-driver-leg.cjs'),req:{method:'POST',headers:{'x-scd-mobile-compact':'1'}},res:{},pathname:'/api/outbound/aot-booking',db,payload,parseBody:async()=>payload,findJob:(d:typeof db,h:string)=>d.jobs.find(j=>j.houseNumber===h),sessionUser:()=>({id:'SIT-ADM',role}),nowIso:()=>'2026-12-01T04:00:00Z',normalizeTerminal:(t:string)=>t,TERMINAL_PROFILES:{TG:{note:''}},normalizeJob:(j:unknown)=>j,logActivity:()=>{},writeDb:()=>writes++,buildDashboard:(d:typeof db)=>({jobs:d.jobs}),sendJson:(_r:unknown,status:number,body:unknown)=>({status,body})});
    vm.runInContext(source.match(/^function mutationDashboard\([\s\S]*?^}/m)![0],ctx);
    return {run:()=>vm.runInContext('(async()=>{'+route+'})()',ctx) as Promise<{status:number}>,writes:()=>writes};
}

test('AOT queue number is saved on booking, can be added later, and is cleaned',async()=>{
    const job:Job={houseNumber:'H1',eiApproved:true,wh3PreDispatchReady:true};
    assert.equal((await server(job,{houseNumber:'H1',terminalDestination:'TG',aotQueueNo:' Q-12<b> ',approved:false}).run()).status,200);
    assert.equal(job.aotQueueNo,'Q-12b');
    const late:Job={houseNumber:'H2',eiApproved:true,wh3PreDispatchReady:true};
    await server(late,{houseNumber:'H2',terminalDestination:'TG',approved:false}).run();
    assert.equal(late.aotQueueNo,undefined);
    const s=server(late,{houseNumber:'H2',terminalDestination:'TG',aotQueueNo:'Q-99',approved:false});
    assert.equal((await s.run()).status,200);
    assert.equal(late.aotQueueNo,'Q-99');
    assert.equal(s.writes(),1);
});

test('booking rules are unchanged: EI and WH3 documents first, Transport cannot approve',async()=>{
    assert.equal((await server({houseNumber:'H3',eiApproved:false,wh3PreDispatchReady:true},{houseNumber:'H3',approved:false}).run()).status,409);
    assert.equal((await server({houseNumber:'H4',eiApproved:true,wh3PreDispatchReady:false},{houseNumber:'H4',approved:false}).run()).status,409);
    assert.equal((await server({houseNumber:'H5',eiApproved:true,wh3PreDispatchReady:true,aotBookedAt:'x'},{houseNumber:'H5',approved:true},'Team_Transport').run()).status,403);
});

function client(jobs:Job[],fleet:unknown[]=[]){
    const fields:Record<string,{value:string;dataset:Record<string,string>}>={};
    for (const id of ['aotVehiclePlate','aotDriverName','aotVehicleType','aotQueueNo','terminalDestination']) fields['#'+id]={value:'',dataset:{}};
    const list={hidden:true,innerHTML:''};
    const ScdDest={isOther:(v:unknown)=>String(v||'').startsWith('อื่นๆ'),set:(el:{value:string},v:string)=>{el.value=v;}};
    const c=vm.createContext({ScdDest,state:{dashboard:{jobs},fleetPlates:fleet},window:{},normalizeHouseBarcode:(v:string)=>String(v).trim(),safeHtml:(v:string)=>String(v),driverUsers:()=>[],warehouseDriverUsers:()=>[],loadWizardFleetPlates:()=>{},
        $:(sel:string)=>sel==='#aotBatchList'?list:fields[sel]||null,$$:()=>[]});
    vm.runInContext(['aotBlockReason','aotSameVehicleJobs','refreshAotSection','updateAotBatchSummary','vehicleTypeForPlate'].map(fn).join('\n'),c);
    return {c:c as unknown as Record<string,(...a:unknown[])=>unknown>,fields,list};
}

test('vehicle and type fill from the job, the driver only from the booking; typed values are kept',()=>{
    const job:Job={houseNumber:'H1',vehiclePlate:'3ฒง-8504',driverName:'นาย สมเกรียตร์',destination:'BFS'};
    const {c,fields}=client([job],[{plate:'3ฒง-8504',vehicleType:'4 ล้อ'}]);
    c.refreshAotSection(job);
    assert.equal(fields['#aotVehiclePlate'].value,'3ฒง-8504');
    assert.equal(fields['#aotDriverName'].value,'','the pickup driver is not the outbound driver');
    c.refreshAotSection({...job,aotDriverName:'คนขับ Warehouse'});
    assert.equal(fields['#aotDriverName'].value,'คนขับ Warehouse');
    c.refreshAotSection(job);
    assert.equal(fields['#aotDriverName'].value,'','a name filled for another House is cleared');
    assert.equal(fields['#aotVehicleType'].value,'4 ล้อ');
    assert.equal(fields['#terminalDestination'].value,'BFS');
    fields['#aotDriverName'].value='คนขับแทน'; delete fields['#aotDriverName'].dataset.auto;
    c.refreshAotSection({...job,driverName:'อีกคน'});
    assert.equal(fields['#aotDriverName'].value,'คนขับแทน');
});

test('other Houses on the same vehicle are offered; blocked ones explain why',()=>{
    const base={vehiclePlate:'70-1111',pickupDate:'2026-12-01',eiApproved:true,wh3PreDispatchReady:true};
    const jobs:Job[]=[{houseNumber:'H1',...base},{houseNumber:'H2',...base,customerName:'DELTA'},{houseNumber:'H3',...base,eiApproved:false},{houseNumber:'H4',...base,pickupDate:'2026-12-02'},{houseNumber:'H5',...base,aotApprovedAt:'x'},{houseNumber:'H6',...base,vehiclePlate:'71-2222'}];
    const {c,list}=client(jobs);
    c.refreshAotSection(jobs[0]);
    assert.equal(list.hidden,false);
    assert.match(list.innerHTML,/value="H2" checked/);
    assert.match(list.innerHTML,/value="H3" disabled> H3 <small>.*รอแนบเอกสาร EI เซ็น/);
    for (const h of ['H4','H5','H6']) assert.ok(!list.innerHTML.includes(`value="${h}"`),h);
    const group:Job[]=[{houseNumber:'G1',cargoTransferGroup:['G1','G2'],eiApproved:true,wh3PreDispatchReady:true},{houseNumber:'G2',eiApproved:true,wh3PreDispatchReady:true}];
    const g=client(group); g.c.refreshAotSection(group[0]); assert.match(g.list.innerHTML,/value="G2" checked/);
});

test('AOT tab has queue number, status, batch list and an optional AOT link',()=>{
    for (const id of ['aotQueueNo','aotStatusInfo','aotBatchList','aotQueueLink']) assert.match(html,new RegExp(`id="${id}"`));
    assert.match(front,/\$\("#aotBookingBtn"\)\.addEventListener\("click", event => runAction\(event\.currentTarget, \(\) => submitAotBooking\(false\)\)\)/);
    assert.ok(!/userId: "u_admin_01",\n\s+terminalDestination/.test(front));
    const tiles=require('../src/server/map-tiles.cjs');
    assert.match(tiles.script({AOT_QUEUE_URL:'https://queue.example/aot'}),/window\.SCD_AOT_QUEUE_URL="https:\/\/queue\.example\/aot"/);
    assert.match(tiles.script({AOT_QUEUE_URL:'javascript:alert(1)'}),/window\.SCD_AOT_QUEUE_URL="";/);
    // Unset falls back to the AOT EZ Queue site; mobile step 3 shows the same link.
    assert.match(tiles.script({}),/window\.SCD_AOT_QUEUE_URL="https:\/\/ezqueue\.airportthai\.co\.th\/fems\/#\/mainmenu\/queue-booking\/view"/);
    const mobileHtml=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8'),mobileJs=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
    assert.match(mobileHtml,/id="mobileAotQueueLink"[^>]*target="_blank"[^>]*rel="noopener"/);
    assert.match(mobileJs,/\$\("#mobileAotQueueLink"\)[\s\S]{0,200}window\.SCD_AOT_QUEUE_URL/);
});
