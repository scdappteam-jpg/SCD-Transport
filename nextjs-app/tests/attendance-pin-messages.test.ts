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
