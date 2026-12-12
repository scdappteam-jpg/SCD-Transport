/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const auth=require('../src/server/attendance-device-auth.cjs'),reqs=require('../src/server/pin-reset-request.cjs');
const at='2026-12-08T04:00:00.000Z',PHONE='P'.repeat(43);

function db(mustChangePin:boolean):any{return {users:[{id:'U1',code:'SCD1',name:'One',status:'Active',pinHash:auth.pinHash('482913'),mustChangePin}],attendanceDeviceBindings:[]};}
const tryLogin=(d:any,login:string)=>()=>auth.authenticate(d,{login,pin:'000000',pinMatched:false,deviceToken:PHONE,at});

test('wrong first-time PIN says the first-time PIN is wrong',()=>{
 assert.throws(tryLogin(db(true),'SCD1'),(e:any)=>e.code==='INITIAL_PIN_WRONG'&&/คุณกรอกรหัสครั้งแรกผิด/.test(e.message));
});

test('wrong own PIN points to the PIN they set and to the forgot-PIN button',()=>{
 assert.throws(tryLogin(db(false),'SCD1'),(e:any)=>e.code==='PIN_WRONG'&&/กรุณาใส่รหัสที่คุณตั้งไว้/.test(e.message)&&/ลืมรหัส/.test(e.message));
});

test('unknown employee code keeps the generic message',()=>{
 assert.throws(tryLogin(db(false),'NOPE'),(e:any)=>e.code==='AUTH_FAILED'&&/ข้อมูลยืนยันไม่ถูกต้อง/.test(e.message));
});

test('forgot PIN opens one request per person and answers the same for unknown codes',()=>{
 const d=db(false),user=d.users[0];
 const first=reqs.request(d,{user,at});assert.equal(first.created,true);assert.equal(d.pinResetRequests.length,1);
 const again=reqs.request(d,{user,at:'2026-12-08T04:05:00.000Z'});assert.equal(again.created,false);assert.equal(again.renotify,undefined);
 const later=reqs.request(d,{user,at:'2026-12-08T04:30:00.000Z'});assert.equal(later.renotify,true);assert.equal(d.pinResetRequests.length,1);
 const unknown=reqs.request(d,{user:undefined,at});assert.equal(unknown.message,first.message);assert.equal(unknown.created,false);
 reqs.closeFor(d,'U1','ADMIN',at);assert.equal(d.pinResetRequests[0].status,'Done');
});

test('attendance page has a forgot-PIN button and the route notifies Admin',()=>{
 const page=readFileSync(new URL('../src/app/attendance-auth/page.tsx',import.meta.url),'utf8');
 assert.match(page,/ลืมรหัส<\/button>/);assert.match(page,/\/api\/auth\/device\/forgot-pin/);
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
 assert.match(api,/pathname === "\/api\/auth\/device\/forgot-pin"/);assert.match(api,/pinResetRequest\.closeFor\(db, target\.id/);
 assert.ok(api.indexOf('/api/auth/device/forgot-pin')<api.indexOf('if (SERVER_AUTH_REQUIRED'),'route must work without a session');
});

test('Admin sees open forgot-PIN requests with current names; others are refused',()=>{
 const d:any={users:[{id:'U1',code:'SCD1',name:'One',department:'WH',status:'Active'},{id:'U2',code:'SCD2',name:'Two',status:'Inactive'}],pinResetRequests:[
  {id:'R1',userId:'U1',code:'SCD1',status:'Pending',requestedAt:'2026-12-08T03:00:00.000Z'},
  {id:'R2',userId:'U2',code:'SCD2',status:'Pending',requestedAt:'2026-12-08T04:00:00.000Z'},
  {id:'R3',userId:'U1',code:'SCD1',status:'Done',requestedAt:'2026-12-07T04:00:00.000Z'}]};
 const items=reqs.listOpen(d,{id:'A',role:'Admin'});
 assert.deepEqual(items.map((i:any)=>i.id),['R2','R1']);assert.equal(items[1].name,'One');assert.equal(items[1].department,'WH');assert.equal(items[0].inactive,true);
 assert.throws(()=>reqs.listOpen(d,{id:'C',role:'CS'}),(e:any)=>e.code==='FORBIDDEN');
 assert.throws(()=>reqs.listOpen(d,null),(e:any)=>e.code==='FORBIDDEN');
});

test('personnel page has the forgot-PIN request panel for Admin',()=>{
 const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
 assert.match(html,/id="pinResetPanel"[^>]*hidden/);assert.match(html,/pinreq=20261212/);
 assert.match(app,/\/api\/admin\/pin-reset-requests/);assert.match(app,/pinPanel\.hidden = currentWebUser\(\)\?\.role !== "Admin"/);
});

test('forgot-PIN request also goes to the Admin Telegram group, in its own switchable group, without any PIN',async()=>{
 const telegram=require('../src/server/telegram-notify.cjs');
 assert.equal(telegram.categoryOf('PinReset-Request'),'people');
 const d=db(false),user=d.users[0],first=reqs.request(d,{user,at});
 const message=reqs.telegramText(user,first);
 assert.match(message,/SCD1 One กดลืมรหัส/);assert.match(message,/หน้าบุคลากร/);assert.doesNotMatch(message,/\d{6}/);
 const sent:any[]=[];const fetchImpl=async(_url:string,init:any)=>{sent.push(JSON.parse(init.body));return {ok:true};};
 const env={TELEGRAM_BOT_TOKEN:'1:x',TELEGRAM_CHAT_ID:'-100123'};
 assert.equal(await telegram.send({kind:'PinReset-Request',title:'คำขอรีเซ็ตรหัส PIN',message},env,fetchImpl),'Sent');
 assert.equal(sent[0].chat_id,'-100123');
 assert.equal(await telegram.send({kind:'PinReset-Request',message},{...env,TELEGRAM_MUTED_CATEGORIES:'people'},fetchImpl),'MutedCategory');
 const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
 assert.match(api,/kind: "PinReset-Request"[\s\S]{0,200}telegramNotify\.send\(telegramAlert, telegramNotify\.effectiveEnv\(db\)\)\.catch/);
});
