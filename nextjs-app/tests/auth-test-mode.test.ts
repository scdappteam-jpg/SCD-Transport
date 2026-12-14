import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),mode=require('../src/server/auth-test-mode.cjs');
const now=Date.parse('2026-10-24T08:00:00Z'),hash=(s:string)=>createHash('sha256').update(s).digest('hex');
type Session = {id:string;userId:string;tokenHash:string;expiresAt:string;kind?:string;issuedByAdmin?:string};
function fixture(): {users:{id:string;role:string;status:string}[];authSessions:Session[]} {return{users:[{id:'admin',role:'Admin',status:'Active'},{id:'A',role:'Driver',status:'Active'},{id:'inactive',role:'CS',status:'Inactive'}],authSessions:[{id:'parent',userId:'admin',tokenHash:hash('admin-token'),expiresAt:new Date(now+12*3600000).toISOString()},{id:'driver',userId:'A',tokenHash:hash('driver-token'),expiresAt:new Date(now+12*3600000).toISOString()}]};}
test('Anonymous users and ordinary Driver sessions cannot enable a picker; failures are atomic',()=>{for(const token of ['', 'invalid','driver-token']){const db=fixture(),before=structuredClone(db);assert.throws(()=>mode.handle(db,token,{action:'start'},now),/Admin/);assert.deepEqual(db,before);}});
test('A valid Admin enables two hours of role selection without changing users or passwords',()=>{const db=fixture(),users=structuredClone(db.users),r=mode.handle(db,'admin-token',{action:'start'},now);assert.ok(r.token.length>30);assert.equal(Date.parse(r.expiresAt),now+2*3600000);assert.deepEqual(db.users,users);assert.equal(mode.sessionFor(db,r.token,now),null);assert.ok(!JSON.stringify(db).includes(r.token));});
test('A grant cannot act as Admin on normal API endpoints, but may create a real Driver session',()=>{const db=fixture(),grant=mode.handle(db,'admin-token',{action:'start'},now),child=mode.handle(db,grant.token,{action:'switch',userId:'A'},now);assert.equal(mode.sessionFor(db,child.token,now).userId,'A');assert.equal(mode.sessionFor(db,grant.token,now),null);assert.equal(child.user.role,'Driver');assert.equal(db.authSessions.at(-1)?.issuedByAdmin,'admin');});
test('Existing credentials and ordinary session tokens cannot be used as grants',()=>{const db=fixture();assert.throws(()=>mode.handle(db,'admin-token',{action:'switch',userId:'A'},now),/หมดอายุ/);});
test('A selected Admin test session cannot renew or extend its own picker',()=>{const db=fixture(),grant=mode.handle(db,'admin-token',{action:'start'},now),child=mode.handle(db,grant.token,{action:'switch',userId:'admin'},now);assert.throws(()=>mode.handle(db,child.token,{action:'start'},now),/รหัสผ่าน/);});
test('Unknown or inactive selected users fail without creating sessions',()=>{for(const userId of ['missing','inactive']){const db=fixture(),g=mode.handle(db,'admin-token',{action:'start'},now),before=structuredClone(db);assert.throws(()=>mode.handle(db,g.token,{action:'switch',userId},now),/ไม่พบ/);assert.deepEqual(db,before);}});
test('Expiry denies both switching and previously issued sessions at the exact deadline',()=>{const db=fixture(),g=mode.handle(db,'admin-token',{action:'start'},now),s=mode.handle(db,g.token,{action:'switch',userId:'A'},now);assert.equal(mode.sessionFor(db,s.token,now+2*3600000),null);assert.throws(()=>mode.handle(db,g.token,{action:'switch',userId:'admin'},now+2*3600000));});
test('Grant expiry never exceeds the parent session expiry',()=>{const db=fixture();db.authSessions[0].expiresAt=new Date(now+30000).toISOString();const g=mode.handle(db,'admin-token',{action:'start'},now);assert.equal(Date.parse(g.expiresAt),now+30000);});
test('Revoking a picker immediately denies every child while keeping normal Admin and Driver sessions',()=>{const db=fixture(),g=mode.handle(db,'admin-token',{action:'start'},now),a=mode.handle(db,g.token,{action:'switch',userId:'A'},now),b=mode.handle(db,g.token,{action:'switch',userId:'admin'},now);mode.handle(db,g.token,{action:'stop'},now);assert.equal(mode.sessionFor(db,a.token,now),null);assert.equal(mode.sessionFor(db,b.token,now),null);assert.ok(mode.sessionFor(db,'admin-token',now));assert.ok(mode.sessionFor(db,'driver-token',now));});
test('Removed or demoted parent Admin invalidates delegated sessions',()=>{for(const change of ['remove','demote']){const db=fixture(),g=mode.handle(db,'admin-token',{action:'start'},now),s=mode.handle(db,g.token,{action:'switch',userId:'A'},now);if(change==='remove')db.authSessions=db.authSessions.filter(s=>s.id!=='parent');else db.users[0].role='Driver';assert.equal(mode.sessionFor(db,s.token,now),null);assert.throws(()=>mode.handle(db,g.token,{action:'switch',userId:'admin'},now));}});
test('Repeated switching bounds delegated tokens without evicting the Admin parent',()=>{const db=fixture(),g=mode.handle(db,'admin-token',{action:'start'},now);for(let i=0;i<230;i++)mode.handle(db,g.token,{action:'switch',userId:'A'},now+i);assert.ok(mode.sessionFor(db,'admin-token',now+231));assert.equal(db.authSessions.filter(s=>s.kind==='TestUserSession').length,100);});
test('Frontend sends the scoped grant only to the switching endpoint, expires it and does not use an absent grant',async()=>{
 const storage=new Map<string,string>(),calls:Array<{url:string,headers:Record<string,string>,body:string}>=[];const c=vm.createContext({window:{SMART_LOGISTICS_API_BASE:'',addEventListener:()=>{}},localStorage:{getItem:(k:string)=>storage.get(k)||null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},Date,JSON,Error,setTimeout:()=>0,clearTimeout:()=>{},location:{reload:()=>{}},fetch:async(url:string,opts:{headers:Record<string,string>,body:string})=>{calls.push({url,...opts});return{ok:true,json:async()=>({ok:true,token:'scoped-token',expiresAt:new Date(Date.now()+60000).toISOString()})};}});
 vm.runInContext(readFileSync(new URL('../public/legacy/test-user-mode.js',import.meta.url),'utf8'),c);const api=c.window.SCDTestUserMode;assert.equal(api.available(),false);await assert.rejects(api.switchUser('A'));await api.start('admin-token');assert.equal(api.available(),true);await api.switchUser('A');assert.equal(calls[1].headers.Authorization,'Bearer scoped-token');assert.equal(calls[1].url,'/api/auth/test-mode');assert.equal(JSON.parse(calls[1].body).userId,'A');await api.stop();assert.equal(api.available(),false);
});

test('Only a SIT account opened from Admin test mode skips the first-PIN step',()=>{
 const db:any=fixture();
 db.users.push({id:'sit',code:'SIT003',role:'CS',status:'Active',initialCredentialRequired:true},{id:'staff',code:'SCD101',role:'CS',status:'Active',initialCredentialRequired:true});
 db.authSessions.push({id:'sit-own',userId:'sit',tokenHash:hash('sit-own-token'),expiresAt:new Date(now+3600e3).toISOString()});
 const g=mode.handle(db,'admin-token',{action:'start'},now);
 const sit=mode.handle(db,g.token,{action:'switch',userId:'sit'},now),staff=mode.handle(db,g.token,{action:'switch',userId:'staff'},now);
 assert.equal(mode.skipsInitialPin(db,sit.token,now),true);
 assert.equal(mode.skipsInitialPin(db,staff.token,now),false,'real staff from test mode still set a PIN');
 assert.equal(mode.skipsInitialPin(db,'sit-own-token',now),false,'a normal SIT sign-in still sets a PIN');
 assert.equal(mode.skipsInitialPin(db,g.token,now),false,'the picker grant itself is not a session');
 assert.equal(mode.skipsInitialPin(db,'admin-token',now),false);
 mode.handle(db,g.token,{action:'stop'},now);
 assert.equal(mode.skipsInitialPin(db,sit.token,now),false,'ends with the grant');
 assert.match(readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8'),/initialCredentialRequired === true && pathname !== "\/api\/auth\/change-password"\n\s+&& !authTestMode\.skipsInitialPin\(db,/);
});
