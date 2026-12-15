/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),auth=require('../src/server/attendance-device-auth.cjs');
const at='2026-11-19T04:00:00.000Z',tokenA='A'.repeat(43),tokenB='B'.repeat(43);

function fixture(){const db:any={users:[{id:'EMP-1',code:'EMP001',name:'Employee One',role:'Driver',status:'Active'}],hr:{auditLogs:[]}};auth.setPin(db,db.users[0],'482905',at);return db;}

test('six digit PIN is hashed and common or employee-derived PINs are rejected',()=>{
 const user={id:'EMP-1',code:'EMP123456'};
 assert.throws(()=>auth.validatePin('123456',user),/เดาง่าย/);assert.throws(()=>auth.validatePin('12345',user),/6 หลัก/);
 const encoded=auth.pinHash('482905');assert.equal(auth.pinMatches('482905',encoded),true);assert.equal(encoded.includes('482905'),false);
});

test('fixed 123456 PIN is provisioned only for the VIEW999 test account and resets its old device',()=>{
 const user:any={id:'VIEW-TEST',code:'VIEW999',isTestAccount:true},db:any={users:[user],hr:{auditLogs:[]},attendanceDeviceBindings:[{id:'OLD',userId:user.id,status:'Active'}]};
 assert.equal(auth.provisionTestPin(db,user,'123456','v1',at).changed,true);
 assert.equal(auth.pinMatches('123456',user.pinHash),true);assert.equal(db.attendanceDeviceBindings[0].status,'Revoked');
 assert.equal(auth.provisionTestPin(db,user,'123456','v1',at).changed,false);
 assert.throws(()=>auth.provisionTestPin(db,{id:'REAL',code:'SCD001'},'123456','v1',at),(error:any)=>error.code==='TEST_ACCOUNT_REQUIRED');
});

test('VIEW001 to VIEW003 receive one initial PIN and must replace it themselves',()=>{
 const user:any={id:'VIEW-1',code:'VIEW001',role:'People_Viewer'},db:any={users:[user],hr:{auditLogs:[]},attendanceDeviceBindings:[{id:'OLD',userId:user.id,status:'Active'}]};
 assert.equal(auth.provisionInitialPin(db,user,'123456','v1',at).changed,true);assert.equal(auth.pinMatches('123456',user.pinHash),true);
 assert.equal(user.mustChangePin,true);assert.equal(db.attendanceDeviceBindings[0].status,'Revoked');
 assert.equal(auth.provisionInitialPin(db,user,'123456','v1',at).changed,false);
 auth.setPin(db,user,'482905',at);assert.equal(user.mustChangePin,false);assert.equal(auth.pinMatches('482905',user.pinHash),true);
 assert.throws(()=>auth.provisionInitialPin(db,{id:'X',code:'VIEW004',role:'People_Viewer'},'123456','v1',at),(error:any)=>error.code==='PIN_ONBOARDING_NOT_ALLOWED');
});

test('standardized SCD accounts retain VIEW aliases for PIN login and onboarding',()=>{
 const user:any={id:'U1',code:'SCD001',loginAliases:['VIEW001'],role:'People_Viewer',status:'Active'},db:any={users:[user],hr:{auditLogs:[]}};
 auth.provisionInitialPin(db,user,'123456','v1',at);
 assert.equal(auth.findUser(db,'view001'),user);assert.equal(auth.findUser(db,'SCD001'),user);assert.equal(auth.pinMatches('123456',user.pinHash),true);
});

test('first valid PIN login binds one employee to one device without storing the raw token',()=>{
 const db=fixture(),result=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 assert.equal(result.user.id,'EMP-1');assert.equal(db.attendanceDeviceBindings.length,1);assert.equal(db.attendanceDeviceBindings[0].deviceHash,auth.deviceHash(tokenA));assert.equal(JSON.stringify(db).includes(tokenA),false);
});

test('a new phone for the same person needs no approval: the old one is replaced and the change is logged',()=>{
 const db=fixture(),first=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 db.attendanceDeviceChangeRequests=[{id:'OLDREQ',userId:'EMP-1',status:'Pending',requestedAt:at}];
 const later='2026-11-20T04:00:00.000Z',result=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenB,deviceLabel:'Phone B',at:later});
 assert.equal(result.binding.deviceHash,auth.deviceHash(tokenB));assert.equal(result.created,true);
 assert.deepEqual(result.changedFrom,{bindingId:first.binding.id,deviceLabel:'Phone A'});assert.deepEqual(result.sharedWith,[]);
 const active=db.attendanceDeviceBindings.filter((x:any)=>x.status==='Active');assert.equal(active.length,1);
 assert.equal(db.attendanceDeviceBindings.find((x:any)=>x.id===first.binding.id).status,'Replaced');
 const log=db.hr.auditLogs.find((x:any)=>x.action==='AttendanceDeviceChanged');
 assert.deepEqual({...log.detail},{employeeId:'EMP-1',bindingId:result.binding.id,deviceLabel:'Phone B',previousBindingId:first.binding.id,previousDeviceLabel:'Phone A'});
 assert.equal(JSON.stringify(db.hr.auditLogs).includes(auth.deviceHash(tokenB)),false,'the log never holds the device fingerprint');
 assert.equal(db.attendanceDeviceChangeRequests[0].status,'Superseded','requests from the old approval flow are closed');
 // The old phone's attendance session stops matching; the new one works.
 assert.throws(()=>auth.verifySession(db,{userId:'EMP-1',authenticationMethod:'PIN+DeviceBinding',deviceBindingId:first.binding.id},'EMP-1',tokenA),(error:any)=>error.code==='DEVICE_BINDING_MISMATCH');
 assert.equal(auth.verifySession(db,{userId:'EMP-1',authenticationMethod:'PIN+DeviceBinding',deviceBindingId:result.binding.id},'EMP-1',tokenB).id,result.binding.id);
 // Signing in again on the same phone is not a change.
 assert.equal(auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenB,at:later}).created,false);
 assert.equal(db.hr.auditLogs.filter((x:any)=>x.action==='AttendanceDeviceChanged').length,1);
});

test('one phone used by two employees is allowed, and every such sign-in is logged with the others named',()=>{
 const db=fixture();db.users.push({id:'EMP-2',code:'EMP002',name:'Employee Two',role:'Driver',status:'Active'});auth.setPin(db,db.users[1],'735190',at);
 assert.deepEqual(auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Shared Phone',at}).sharedWith,[]);
 const second=auth.authenticate(db,{login:'EMP002',pin:'735190',deviceToken:tokenA,deviceLabel:'Shared Phone',at});
 assert.deepEqual(second.sharedWith,['EMP-1']);assert.equal(second.binding.userId,'EMP-2');
 assert.deepEqual(auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,at}).sharedWith,['EMP-2']);
 const shared=db.hr.auditLogs.filter((x:any)=>x.action==='AttendanceSharedDeviceUsed');
 assert.equal(shared.length,2);assert.deepEqual(shared[0].detail.otherEmployeeIds,['EMP-1']);
 // Device log for supervisors: the shared phone is listed with both people; not for drivers.
 const view=auth.listDeviceEvents(db,{id:'LEAD',role:'WH3_TeamLeader'},{now:Date.parse(at)+1000});
 assert.equal(view.sharedDevices.length,1);assert.deepEqual(view.sharedDevices[0].people.map((p:any)=>p.userCode).sort(),['EMP001','EMP002']);
 const sharedEvents=view.events.filter((e:any)=>e.action==='AttendanceSharedDeviceUsed');assert.equal(sharedEvents.length,2);
 assert.deepEqual(sharedEvents.map((e:any)=>`${e.userCode}>${e.others.map((o:any)=>o.userCode).join()}`).sort(),['EMP001>EMP002','EMP002>EMP001']);
 assert.equal(JSON.stringify(view).includes(auth.deviceHash(tokenA)),false);
 assert.throws(()=>auth.listDeviceEvents(db,{id:'EMP-1',role:'Driver'}),(error:any)=>error.code==='FORBIDDEN');
 // Events older than 30 days drop out of the list.
 assert.equal(auth.listDeviceEvents(db,{id:'A',role:'Admin'},{now:Date.parse(at)+31*864e5}).events.length,0);
});

test('attendance verification requires the same session, employee and device token',()=>{
 const db=fixture(),result=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 const session={userId:'EMP-1',authenticationMethod:'PIN+DeviceBinding',deviceBindingId:result.binding.id};
 assert.equal(auth.verifySession(db,session,'EMP-1',tokenA).id,result.binding.id);
 assert.throws(()=>auth.verifySession(db,session,'EMP-1',tokenB),(error:any)=>error.code==='DEVICE_BINDING_MISMATCH');
 assert.throws(()=>auth.verifySession(db,session,'EMP-2',tokenA),(error:any)=>error.code==='DEVICE_REAUTH_REQUIRED');
});

test('wrong PINs never lock device login; the 10th in 15 minutes raises one Admin alert',()=>{
 const now=Date.parse('2026-11-19T04:10:00.000Z'),attempts=(n:number)=>Array.from({length:n},(_,i)=>({userId:'EMP-1',result:'Failed',at:new Date(now-i*1000).toISOString()}));
 assert.equal(auth.rateState({deviceLoginAttempts:attempts(5)},'EMP-1',now).locked,false);
 assert.equal(auth.rateState({deviceLoginAttempts:attempts(9)},'EMP-1',now).alert,false);
 assert.equal(auth.rateState({deviceLoginAttempts:attempts(10)},'EMP-1',now).alert,true);
 assert.equal(auth.rateState({deviceLoginAttempts:attempts(11)},'EMP-1',now).alert,false);
 // Older than 15 minutes: not counted.
 assert.equal(auth.rateState({deviceLoginAttempts:attempts(10)},'EMP-1',now+16*60*1000).failures,0);
});

test('the right PIN works straight after many wrong ones',()=>{
 const db:any=fixture();
 for(let i=0;i<8;i++)assert.throws(()=>auth.authenticate(db,{login:'EMP001',pin:'000000',deviceToken:tokenA,deviceLabel:'Phone A',at}),(error:any)=>/PIN_WRONG/.test(error.code));
 assert.equal(auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at}).user.id,'EMP-1');
});

test('"ไม่ใช่ฉัน" ends the session and gives the old phone back; nothing stays tied to the new phone',()=>{
 const db=fixture();auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 const later='2026-11-19T05:00:00.000Z',result=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenB,deviceLabel:'Phone B',at:later});
 assert.equal(result.created,true);assert.equal(result.replacedIds.length,1);
 const session:any={id:'S1',userId:'EMP-1',authenticationMethod:'PIN+DeviceBinding',expiresAt:'2026-11-20T00:00:00.000Z',newBindingId:result.binding.id,replacedBindingIds:result.replacedIds};
 const rejectedAt='2026-11-19T05:01:00.000Z';
 assert.deepEqual(auth.rejectIdentity(db,session,rejectedAt),{ok:true,bindingUndone:true});
 assert.equal(session.expiresAt,rejectedAt);
 const active=db.attendanceDeviceBindings.filter((item:any)=>item.status==='Active');
 assert.equal(active.length,1);assert.equal(active[0].deviceLabel,'Phone A');assert.equal(active[0].replacedAt,undefined);
 assert.equal(db.attendanceDeviceBindings.find((item:any)=>item.id===result.binding.id).status,'Rejected');
 assert.equal(db.hr.auditLogs.at(-1).action,'AttendanceIdentityRejected');
 assert.equal(auth.listDeviceEvents(db,{id:'A',role:'Admin'},{now:Date.parse(rejectedAt)+1000}).events[0].action,'AttendanceIdentityRejected');
});

test('"ไม่ใช่ฉัน" on a phone that was already bound keeps that binding and only ends the session',()=>{
 const db=fixture(),first=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 const again=auth.authenticate(db,{login:'EMP001',pin:'482905',deviceToken:tokenA,deviceLabel:'Phone A',at});
 assert.equal(again.created,false);
 const session:any={id:'S2',userId:'EMP-1',authenticationMethod:'PIN+DeviceBinding',expiresAt:'2026-11-20T00:00:00.000Z'};
 assert.equal(auth.rejectIdentity(db,session,at).bindingUndone,false);
 assert.equal(db.attendanceDeviceBindings.find((item:any)=>item.id===first.binding.id).status,'Active');
});

test('the is-this-you card shows code, name, nickname, position and department only',()=>{
 const db:any={users:[{id:'EMP-1',code:'EMP001',name:'Employee One',nickname:'One',pinHash:'x',role:'Driver'}],hr:{employeeProfiles:{'EMP-1':{position:'Driver',department:'WH3',salary:99999}}}};
 assert.deepEqual(auth.identityCard(db,db.users[0]),{code:'EMP001',name:'Employee One',nickname:'One',position:'Driver',department:'WH3'});
});
