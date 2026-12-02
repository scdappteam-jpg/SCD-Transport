import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const telegram=require('../src/server/telegram-notify.cjs');
const alerts=require('../src/server/srs-alerts.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');

type Alert=Record<string,unknown>;
const createAlert=async(db:{alerts:Alert[]},message:string,severity:string)=>{const a:Alert={id:'A1',message,severity};if(/\bSIT(?:UI)?[-A-Z0-9]/i.test(message))a.simulation=true;db.alerts.push(a);return a;};
const jobs=()=>[
  {houseNumber:'4840814312',locationId:'A-01',pieceCount:3,flightNo:'TG642',aotVehiclePlate:'70-1234',customerName:'QMB CO., LTD'},
  {houseNumber:'4840814313',slotNo:'B-02',flightNo:'TG642'},
];

test('issuing a Cargo Transfer tells WH which Houses to find and where they are',async()=>{
  const db={alerts:[] as Alert[]};
  const a=await alerts.cargoTransferIssued(db,createAlert,jobs(),{vehiclePlate:'70-1234',vehicleType:'6 ล้อ',transferTo:'TG',transferDate:'2026-12-02',transferTime:'14:00'});
  assert.equal(a.kind,'WH-PickList');
  assert.deepEqual(a.audience,['WH_Staff','WH3_TeamLeader','Admin']);
  assert.equal(a.pickList.length,2);
  assert.equal(a.pickList[0].location,'A-01');
  assert.equal(a.pickList[1].location,'B-02');
  assert.match(a.message,/4840814312 QMB CO\., LTD \(A-01\)/);
  assert.equal(a.pickList[0].customerName,'QMB CO., LTD');
  assert.match(a.telegramText,/1\) 4840814312 · QMB CO\., LTD · ช่อง A-01 · 3 ชิ้น · TG642/);
  assert.match(a.telegramText,/2\) 4840814313 · ช่อง B-02/);
  assert.match(a.telegramText,/รถ 70-1234 6 ล้อ ไป TG · 2026-12-02 14:00/);
  assert.equal(a.telegramStatus,'NotConfigured');
});

test('the issue route raises the pick list alert only when issuing',()=>{
  const route=api.slice(api.indexOf('pathname === "/api/outbound/transfer-form")'),api.indexOf('pathname === "/api/outbound/picking")'));
  assert.match(route,/if \(payload\.action === "issue"\) \{\s*try \{ await srsAlerts\.cargoTransferIssued\(db, createAlert, jobs, payload\)/);
  assert.ok(route.indexOf('cargoTransferIssued')<route.indexOf('writeDb(db)'));
});

test('Telegram sends to the WH group for WH alerts and to the main chat otherwise',async()=>{
  const env={TELEGRAM_BOT_TOKEN:'t0k',TELEGRAM_CHAT_ID:'-100main',TELEGRAM_WH_CHAT_ID:'-100wh'};
  assert.deepEqual(telegram.chatIds({audience:['WH_Staff','Admin']},env),['-100wh']);
  assert.deepEqual(telegram.chatIds({audience:['CS','Admin']},env),['-100main']);
  assert.deepEqual(telegram.chatIds({audience:['WH_Staff']},{TELEGRAM_CHAT_ID:'-1a, -1b'}),['-1a','-1b']);
  const calls:{url:string;body:{chat_id:string;text:string}}[]=[];
  const fake=async(url:string,init:{body:string})=>{calls.push({url,body:JSON.parse(init.body)});return {ok:true,status:200};};
  const a:Alert={title:'WH หาสินค้า 2 House',severity:'warning',message:'m',telegramText:'line1\nline2',audience:['WH_Staff']};
  assert.equal(await telegram.send(a,env,fake),'Sent');
  assert.equal(calls[0].url,'https://api.telegram.org/bott0k/sendMessage');
  assert.equal(calls[0].body.chat_id,'-100wh');
  assert.equal(calls[0].body.text,'🟠 WH หาสินค้า 2 House\nline1\nline2');
});

test('Telegram stays off without settings and never sends SIT test alerts',async()=>{
  let called=0;const fake=async()=>{called++;return {ok:true,status:200};};
  assert.equal(await telegram.send({message:'x'},{},fake),'NotConfigured');
  assert.equal(await telegram.send({message:'x',simulation:true},{TELEGRAM_BOT_TOKEN:'t',TELEGRAM_CHAT_ID:'1'},fake),'SuppressedSimulation');
  assert.equal(await telegram.send({message:'x'},{TELEGRAM_BOT_TOKEN:'t',TELEGRAM_CHAT_ID:'1'},async()=>({ok:false,status:403})),'Failed 403');
  assert.equal(called,0);
});

test('WH mobile home lists Houses to find, grouped by truck, until they are picked',()=>{
  const start=mobile.indexOf('function mobilePickGroups(');
  const fn=mobile.slice(start,mobile.indexOf('function renderMPick(',start));
  const groups=vm.runInNewContext(`${fn}\nmobilePickGroups(list)`,{list:[
    {houseNumber:'H1',cargoTransferIssuedAt:'2026-12-01T05:00:00Z',cargoTransferGroup:['H1','H2'],aotVehiclePlate:'70-1',terminalDestination:'TG',locationId:'A-01'},
    {houseNumber:'H2',cargoTransferIssuedAt:'2026-12-01T05:00:00Z',cargoTransferGroup:['H2','H1'],aotVehiclePlate:'70-1',terminalDestination:'TG',outboundFoundAt:'x'},
    {houseNumber:'H3',cargoTransferIssuedAt:'2026-12-01T06:00:00Z',outboundPickedAt:'x'},
    {houseNumber:'H4',cargoTransferIssuedAt:'2026-12-01T06:00:00Z',goodsLoadedAt:'x'},
    {houseNumber:'H5'},
    {houseNumber:'H6',cargoTransferIssuedAt:'2026-12-01T07:00:00Z',status:'Cancelled'},
  ]});
  assert.equal(groups.length,1);
  assert.equal(groups[0].plate,'70-1');
  assert.equal(groups[0].jobs.map((j:{houseNumber:string})=>j.houseNumber).join(','),'H1,H2');
  assert.ok(html.includes('id="foPickCard"'));
  assert.ok(mobile.includes('renderMPick();\n    renderMFlight();'));
});

test('the WH pick card shows the customer of each House',()=>{
  const fn=mobile.slice(mobile.indexOf('function renderMPick('),mobile.indexOf('function renderMFlight('));
  assert.match(fn,/j\.customerName \? `<em class="cust">\$\{escapeHtmlMobile\(j\.customerName\)\}<\/em>`/);
});

test('WH can search the pick list by House, customer, slot or flight, and rows follow slot order',()=>{
  const start=mobile.indexOf('function mobilePickText(');
  const fn=mobile.slice(start,mobile.indexOf('const M_PICK_FOLD',start));
  const g=[{plate:'70-1',to:'TG',jobs:[
    {houseNumber:'4840814312',customerName:'QMB CO., LTD',locationId:'B-10',flightNo:'TG642'},
    {houseNumber:'4840814681',customerName:'QMB CO., LTD',locationId:'B-2',flightNo:'TG642',outboundFoundAt:'x'},
    {houseNumber:'4840814771',customerName:'CELESTICA (THAILAND)',locationId:'A-05',flightNo:'EK371'},
    {houseNumber:'4840819999',locationId:'A-01'},
  ]}];
  const run=(f:object)=>vm.runInNewContext(`${fn}\nmobilePickView(g,f).flatMap(x=>x.jobs.map(j=>j.houseNumber)).join(',')`,{g,f});
  assert.equal(run({}),'4840819999,4840814771,4840814312,4840814681');
  assert.equal(run({q:'4312'}),'4840814312');
  assert.equal(run({q:'qmb'}),'4840814312,4840814681');
  assert.equal(run({q:'ek371'}),'4840814771');
  assert.equal(run({q:'b-10'}),'4840814312');
  assert.equal(run({q:'qmb 4681'}),'4840814681');
  assert.equal(run({customer:'CELESTICA (THAILAND)'}),'4840814771');
  assert.equal(run({customer:'ไม่ระบุลูกค้า'}),'4840819999');
  assert.equal(run({q:'nope'}),'');
});

test('the pick card offers search and customer chips once the list grows, and folds long trucks',()=>{
  const fn=mobile.slice(mobile.indexOf('function renderMPick('),mobile.indexOf('function renderMFlight('));
  assert.match(fn,/const tools = all\.length > 4;/);
  assert.match(fn,/id="foPickSearch"/);
  assert.match(fn,/data-pick-cust/);
  assert.match(fn,/ดูอีก \$\{g\.jobs\.length - M_PICK_FOLD\} House/);
});
