import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const authImport=require('../src/server/auth-import.cjs');
const {build,verify}=require('../scripts/auth-import-build.cjs');
const bcrypt=require('bcryptjs');
const src=fs.readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');

// Supabase (Go bcrypt) writes $2a$ hashes; make the fixtures the same way.
const goHash=(password:string)=>bcrypt.hashSync(password,4).replace(/^\$2b\$/,'$2a$');
const secret=()=>crypto.randomBytes(9).toString('base64url');
const EXPORTED='2026-12-08T01:00:00.000Z';
const importDoc=(accounts:unknown[],extra={})=>JSON.stringify({format:authImport.FORMAT,exportedAt:EXPORTED,accounts,localAccounts:[],...extra});

test('AUTH_BACKEND defaults to Supabase and needs an import file for local',()=>{
  assert.deepEqual(authImport.resolve({}),{backend:'supabase',file:'',rollback:null});
  assert.deepEqual(authImport.resolve({STATE_BACKEND:'postgres',STORAGE_BACKEND:'local'}),{backend:'supabase',file:'',rollback:null});
  assert.deepEqual(authImport.resolve({AUTH_BACKEND:'local',AUTH_IMPORT_FILE:'/srv/x/auth-import.json'}),{backend:'local',file:'/srv/x/auth-import.json',rollback:null});
  assert.throws(()=>authImport.resolve({AUTH_BACKEND:'local'}),/AUTH_IMPORT_FILE/);
  assert.throws(()=>authImport.resolve({AUTH_BACKEND:'local',AUTH_IMPORT_FILE:'auth.json'}),/absolute/);
  assert.throws(()=>authImport.resolve({AUTH_BACKEND:'ldap'}),/AUTH_BACKEND/);
});

test('a bad import file stops the server and never prints a hash',()=>{
  const hash=goHash(secret());
  const cases:[string,RegExp][]=[
    ['not json',/valid JSON/],
    [JSON.stringify({format:'other',exportedAt:EXPORTED,accounts:[]}),/format/],
    [importDoc([],{exportedAt:'soon'}),/exportedAt/],
    [importDoc([{legacyUserId:'A',passwordHash:hash},{legacyUserId:'A',passwordHash:hash}]),/duplicate/],
    [importDoc([{legacyUserId:'A',passwordHash:'plain-text-password'}]),/not a bcrypt hash/],
    [importDoc([{legacyUserId:'A',authUserId:'nope',passwordHash:hash}]),/UUID/],
    [importDoc([{legacyUserId:'',passwordHash:hash}]),/legacyUserId/],
    [importDoc([{legacyUserId:'A',passwordHash:hash}],{count:2}),/count/],
  ];
  for(const [text,error] of cases) assert.throws(()=>authImport.parseImport(text),(e:Error)=>error.test(e.message)&&!e.message.includes('$2')&&!e.message.includes('plain-text-password'));
  // The server loads it at start, so a bad file means the server does not start.
  assert.match(src,/const localManagedAuth = AUTH_CONFIG\.backend === "local" \? authImport\.createLocalAuth\(\{ imported: authImport\.loadImport\(AUTH_CONFIG\.file\) \}\) : null;/);
});

test('migrated accounts sign in with their existing password; others are unaffected',async()=>{
  const pw=secret(),other=secret();
  const imported=authImport.parseImport(importDoc([
    {legacyUserId:'U-MIGRATED',authUserId:crypto.randomUUID(),passwordHash:goHash(pw)},
    {legacyUserId:'U-NOHASH',authUserId:crypto.randomUUID(),passwordHash:null},
  ]));
  const auth=authImport.createLocalAuth({imported});
  assert.deepEqual(auth.summary,{accounts:2,withHash:1,withoutHash:1,suspended:0,localAccounts:0});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},pw),{managed:true,valid:true});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},other),{managed:true,valid:false});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},''),{managed:true,valid:false});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},undefined),{managed:true,valid:false});
  // bcrypt ignores bytes past 72; Supabase refuses such passwords, so do we.
  const long='x'.repeat(72);
  const longAuth=authImport.createLocalAuth({imported:authImport.parseImport(importDoc([{legacyUserId:'L',passwordHash:goHash(long)}]))});
  assert.equal((await longAuth.authenticate({id:'L'},long)).valid,true);
  assert.equal((await longAuth.authenticate({id:'L'},long+'extra')).valid,false);
  // Accounts confirmed as never using Supabase Auth keep the existing local hash path.
  const withLocal=authImport.createLocalAuth({imported:authImport.parseImport(importDoc([{legacyUserId:'U-MIGRATED',passwordHash:goHash(pw)}],{localAccounts:['U-LOCAL']}))});
  assert.deepEqual(await withLocal.authenticate({id:'U-LOCAL',passwordHash:'scrypt$x$y'},pw),{managed:false,valid:false});
});

test('a migrated account without a hash is refused and sent to recovery, even with an older local hash',async()=>{
  const imported=authImport.parseImport(importDoc([{legacyUserId:'U-NOHASH',passwordHash:null}]));
  const auth=authImport.createLocalAuth({imported});
  // A local hash written before the export may hold an old password: it must not be used.
  const user={id:'U-NOHASH',passwordHash:'scrypt$old$hash',passwordChangedAt:'2026-11-01T00:00:00.000Z'};
  assert.deepEqual(await auth.authenticate(user,'anything'),{managed:true,valid:false,recoveryRequired:true,reason:'NO_HASH'});
  assert.deepEqual(await auth.authenticate({id:'U-NOHASH'},'anything'),{managed:true,valid:false,recoveryRequired:true,reason:'NO_HASH'});
  // The login route answers 403 ACCOUNT_RECOVERY_REQUIRED before any local hash check.
  const login=src.slice(src.indexOf('pathname === "/api/auth/login"'),src.indexOf('pathname === "/api/auth/device/login"'));
  assert.ok(login.indexOf('ACCOUNT_RECOVERY_REQUIRED')>0&&login.indexOf('ACCOUNT_RECOVERY_REQUIRED')<login.indexOf('passwordHashForUser(user)'));
});

test('after a change or Admin reset in the new system, the new local credential replaces the imported one',async()=>{
  const pw=secret();
  const imported=authImport.parseImport(importDoc([{legacyUserId:'U',passwordHash:goHash(pw)},{legacyUserId:'R',passwordHash:null}],{localAccounts:['L']}));
  const auth=authImport.createLocalAuth({imported});
  const later='2026-12-08T02:00:00.000Z',earlier='2026-12-08T00:59:59.000Z';
  // Changed after the export: local path (the old Supabase password no longer applies).
  assert.deepEqual(await auth.authenticate({id:'U',passwordHash:'scrypt$a$b',passwordChangedAt:later},pw),{managed:false,valid:false});
  // Recovery: Admin reset sets passwordChangedAt now, so the account can sign in with the new PIN.
  assert.deepEqual(await auth.authenticate({id:'R',passwordHash:'scrypt$a$b',passwordChangedAt:later},'x'),{managed:false,valid:false});
  // Changed before the export (already reflected in Supabase): still the imported hash.
  assert.deepEqual(await auth.authenticate({id:'U',passwordHash:'scrypt$a$b',passwordChangedAt:earlier},pw),{managed:true,valid:true});
  // A timestamp without a local hash does not switch paths.
  assert.deepEqual(await auth.authenticate({id:'U',passwordChangedAt:later},pw),{managed:true,valid:true});
  // Every credential write path sets passwordChangedAt with the hash, and the
  // Supabase update is skipped under local sign-in.
  const adminReset=fs.readFileSync(new URL('../src/server/admin-pin-reset.cjs',import.meta.url),'utf8');
  const staffAccess=fs.readFileSync(new URL('../src/server/staff-access.cjs',import.meta.url),'utf8');
  assert.match(adminReset,/passwordHash: hash,[\s\S]*passwordChangedAt: at,/);
  assert.match(staffAccess,/passwordChangedAt: at/);
  assert.match(src,/target\.passwordHash = encoded;[\s\S]{0,300}target\.passwordChangedAt = nowIso\(\);/);
  assert.match(src,/async function updateSupabaseAuthPassword\(user, password\) \{[\s\S]{0,300}if \(localManagedAuth\) return \{ managed: false \};/);
  assert.match(src,/async function authenticateWithSupabaseAuth\(user, password\) \{\n    if \(localManagedAuth\) return localManagedAuth\.authenticate\(user, password\);/);
});

test('import file builder writes a complete roster, checks the source count, and writes owner-only',()=>{
  const ok=goHash(secret());
  const rows=[
    {legacy_user_id:'A',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:false},
    {legacy_user_id:'B',auth_user_id:crypto.randomUUID(),encrypted_password:'',blocked:false},
    {legacy_user_id:'C',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:true},
    {legacy_user_id:'D',auth_user_id:crypto.randomUUID(),encrypted_password:null,blocked:true},
  ];
  const {doc,summary}=build({exportedAt:'2026-12-08 01:00:00.123+00',managedCount:4,rows},['A','B','C','D','L1','L2']);
  assert.deepEqual(summary,{accounts:4,withHash:1,withoutHash:3,suspended:2,localAccounts:2,managedNotInApp:0});
  assert.equal(doc.exportedAt,'2026-12-08T01:00:00.123Z');
  assert.deepEqual(doc.accounts.map((a:{passwordHash:string|null})=>Boolean(a.passwordHash)),[true,false,false,false]);
  // Banned/deleted is kept apart from "no usable hash".
  assert.deepEqual(doc.accounts.map((a:{suspended:boolean})=>a.suspended),[false,false,true,true]);
  assert.throws(()=>build({exportedAt:EXPORTED,managedCount:1,rows:[{legacy_user_id:'A',encrypted_password:ok}]},['A']),/blocked must be true or false/);
  assert.deepEqual(doc.localAccounts,['L1','L2']);
  // A short export (rows lost between count and list) is refused.
  assert.throws(()=>build({exportedAt:EXPORTED,managedCount:5,rows},['A']),/counted 5/);
  assert.throws(()=>build({exportedAt:EXPORTED,rows},['A']),/managedCount/);
  assert.throws(()=>build({exportedAt:EXPORTED,managedCount:4,rows},['A','A']),/duplicates/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'scd-auth-'));
  const input=path.join(dir,'export.json'),users=path.join(dir,'users.json'),output=path.join(dir,'auth-import.json'),source=path.join(dir,'ids.json');
  fs.writeFileSync(input,JSON.stringify({exportedAt:EXPORTED,managedCount:1,rows:[{legacy_user_id:'A',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:false}]}));
  fs.writeFileSync(users,JSON.stringify(['A','L1']));
  const {execFileSync}=require('node:child_process');
  const script=new URL('../scripts/auth-import-build.cjs',import.meta.url).pathname;
  const out=execFileSync(process.execPath,[script,'build',input,users,output],{encoding:'utf8'});
  assert.match(out,/Supabase Auth accounts: 1 \(with hash: 1, without hash: 0, of which suspended: 0\), local-only: 1/);
  assert.ok(!out.includes('$2'));
  assert.equal(fs.statSync(output).mode&0o777,0o600);
  assert.equal(authImport.loadImport(output).summary.withHash,1);
  // verify against a fresh source list: match, then a source account the file lacks.
  fs.writeFileSync(source,JSON.stringify(['A']));
  assert.match(execFileSync(process.execPath,[script,'verify',output,source,users],{encoding:'utf8'}),/MATCH/);
  fs.writeFileSync(source,JSON.stringify(['A','B']));
  assert.throws(()=>execFileSync(process.execPath,[script,'verify',output,source,users],{encoding:'utf8',stdio:'pipe'}),(e:{status:number;stdout:string})=>e.status===1&&/missing from the file: B/.test(e.stdout));
  fs.rmSync(dir,{recursive:true,force:true});
});

test('verify finds accounts dropped from the file, extra accounts, and app accounts in neither list',()=>{
  const ok=goHash(secret());
  const doc=JSON.parse(importDoc([{legacyUserId:'A',passwordHash:ok},{legacyUserId:'X',passwordHash:null}],{localAccounts:['L']}));
  assert.deepEqual(verify(doc,['A','X'],['A','X','L']).ok,true);
  const result=verify(doc,['A','B'],['A','X','L','NEW']);
  assert.equal(result.ok,false);
  assert.deepEqual(result.problems,['Supabase Auth account missing from the file: B','File lists an account Supabase Auth does not have: X','App account in neither list: NEW']);
  // An export that lost a row puts the account among local-only ones; the fresh source list catches it.
  assert.deepEqual(verify(doc,['A','X','L'],['A','X','L']).problems,['Supabase Auth account listed as local-only: L']);
});

test('an account that used Supabase Auth but is missing from the file entirely cannot sign in with its old local password',async()=>{
  const pw=secret(),old=secret();
  // DROPPED was a Supabase Auth account; the export lost it. It still has a local hash from before.
  const imported=authImport.parseImport(importDoc([{legacyUserId:'KEPT',passwordHash:goHash(pw)}],{localAccounts:['LOCAL']}));
  const auth=authImport.createLocalAuth({imported});
  const dropped={id:'DROPPED',passwordHash:require('../src/server/attendance-device-auth.cjs').pinHash(old),passwordChangedAt:'2026-11-01T00:00:00.000Z'};
  assert.deepEqual(await auth.authenticate(dropped,old),{managed:true,valid:false,recoveryRequired:true,reason:'NOT_IN_IMPORT'});
  assert.deepEqual(await auth.authenticate({id:'DROPPED'},old),{managed:true,valid:false,recoveryRequired:true,reason:'NOT_IN_IMPORT'});
  // After an Admin reset (credential set after the export) it signs in again through the local path.
  assert.deepEqual(await auth.authenticate({...dropped,passwordChangedAt:'2026-12-08T03:00:00.000Z'},'x'),{managed:false,valid:false});
  // Accounts created after cutover get passwordChangedAt from their first credential.
  const provisioning=require('../src/server/user-provisioning.cjs');
  const created:{passwordChangedAt?:string}={};
  provisioning.initializeCredential(created,'482916','2026-12-08T04:00:00.000Z');
  assert.equal(created.passwordChangedAt,'2026-12-08T04:00:00.000Z');
  assert.deepEqual(await auth.authenticate({id:'NEW',...created},'482916'),{managed:false,valid:false});
  // Same file rules the server applies at start.
  assert.throws(()=>authImport.parseImport(JSON.stringify({format:authImport.FORMAT,exportedAt:EXPORTED,accounts:[]})),/localAccounts/);
  assert.throws(()=>authImport.parseImport(importDoc([{legacyUserId:'A',passwordHash:null}],{localAccounts:['A']})),/both/);
});

test('rollback window: both ends required, in order, and not in the future',()=>{
  const until='2026-12-08T06:00:00.000Z',now=Date.parse('2026-12-09T00:00:00.000Z');
  assert.deepEqual(authImport.rollbackWindow({AUTH_ROLLBACK_SINCE:EXPORTED,AUTH_ROLLBACK_UNTIL:until},now),{since:Date.parse(EXPORTED),until:Date.parse(until)});
  assert.equal(authImport.rollbackWindow({},now),null);
  assert.throws(()=>authImport.rollbackWindow({AUTH_ROLLBACK_SINCE:EXPORTED},now),/set together/);
  assert.throws(()=>authImport.rollbackWindow({AUTH_ROLLBACK_SINCE:'yesterday',AUTH_ROLLBACK_UNTIL:until},now),/AUTH_ROLLBACK_SINCE/);
  assert.throws(()=>authImport.rollbackWindow({AUTH_ROLLBACK_SINCE:until,AUTH_ROLLBACK_UNTIL:EXPORTED},now),/later than/);
  assert.throws(()=>authImport.rollbackWindow({AUTH_ROLLBACK_SINCE:EXPORTED,AUTH_ROLLBACK_UNTIL:'2027-01-01T00:00:00Z'},now),/future/);
  assert.throws(()=>authImport.resolve({AUTH_ROLLBACK_SINCE:EXPORTED}),/set together/);
});

test('rollback: a password changed in local mode needs an Admin reset; no sync, no fallback to the pre-move password',()=>{
  const window={since:Date.parse(EXPORTED),until:Date.parse('2026-12-08T06:00:00.000Z')};
  const at=(t:string)=>({passwordHash:'scrypt$a$b',passwordChangedAt:t});
  assert.equal(authImport.changedDuringLocal(at('2026-12-08T02:00:00.000Z'),window),true);
  assert.equal(authImport.changedDuringLocal(at('2026-12-08T06:00:00.000Z'),window),true);
  // Before the export: Supabase holds it.  After UNTIL: set in Supabase mode (reset wrote Supabase Auth first).
  assert.equal(authImport.changedDuringLocal(at('2026-12-07T23:00:00.000Z'),window),false);
  assert.equal(authImport.changedDuringLocal(at('2026-12-08T07:00:00.000Z'),window),false);
  assert.equal(authImport.changedDuringLocal({passwordChangedAt:'2026-12-08T02:00:00.000Z'},window),false);
  assert.equal(authImport.changedDuringLocal(at('2026-12-08T02:00:00.000Z'),null),false);
  // The server sends these accounts to recovery after the Supabase profile lookup; the login-time sync is gone.
  assert.match(src,/if \(!profile\?\.auth_user_id \|\| !profile\.login_email\) return \{ managed: false, valid: false \};\n(?:\s*\/\/[^\n]*\n)*\s*if \(authImport\.changedDuringLocal\(user, AUTH_CONFIG\.rollback\)\) return \{ managed: true, valid: false, recoveryRequired: true, reason: "CHANGED_DURING_LOCAL" \};/);
  assert.doesNotMatch(src,/rollbackPendingSignIn|auth\/v1\/admin\/users\/\$\{encodeURIComponent\(authUserId\)\}`;\n/);
  // Every Supabase-mode password write goes to Supabase Auth before the local save.
  assert.match(src,/await updateSupabaseAuthPassword\(target, pin\);\n\s*const result = adminPinReset\.apply/);
  // The list for the rollback runbook: ids only.
  const {rollbackList}=require('../scripts/auth-import-build.cjs');
  const users=[{id:'B',...at('2026-12-08T02:00:00.000Z')},{id:'A',...at('2026-12-08T03:00:00.000Z')},{id:'OLD',...at('2026-12-01T00:00:00.000Z')},{id:'AFTER',...at('2026-12-08T07:00:00.000Z')},{id:'NOHASH',passwordChangedAt:'2026-12-08T02:00:00.000Z'},{id:'LOCALONLY',...at('2026-12-08T02:00:00.000Z')}];
  // Local-only accounts keep their local password, so they are not listed.
  assert.deepEqual(rollbackList(users,['A','B','OLD','AFTER','NOHASH'],EXPORTED,'2026-12-08T06:00:00.000Z',Date.parse('2026-12-09T00:00:00.000Z')),['A','B']);
  // PIN sign-in and open sessions follow the same rule as password sign-in.
  assert.match(src,/function accountBlocked\(user\) \{\n\s*return Boolean\(localManagedAuth\?\.isSuspended\(user\)\) \|\| rollbackRecoveryPending\(user\);/);
  assert.match(src,/return user && accountBlocked\(user\) \? null : user;/);
  assert.match(src,/function requestAuthSession\(db,req\)\{[^\n]*accountBlocked\(user\)\?null:session;\}/);
  assert.match(src,/if\(candidate&&rollbackRecoveryPending\(candidate\)\)return sendJson\(res,403,/);
  // Until the Supabase account list has loaded, changed accounts are blocked (fail closed).
  assert.match(src,/return rollbackManagedIds === null \|\| rollbackManagedIds\.has\(String\(user\.id\)\);/);
});

test('suspended at export stays suspended after an Admin PIN reset until lifted on purpose',async()=>{
  const pw=secret();
  const imported=authImport.parseImport(importDoc([{legacyUserId:'BANNED',passwordHash:null,suspended:true},{legacyUserId:'NOHASH',passwordHash:null}],{localAccounts:['ADMIN']}));
  assert.equal(imported.summary.suspended,1);
  const auth=authImport.createLocalAuth({imported});
  const banned:{id:string;role:string;passwordHash?:string;passwordChangedAt?:string;importSuspensionLiftedAt?:string}={id:'BANNED',role:'Driver'};
  assert.deepEqual(await auth.authenticate(banned,pw),{managed:true,valid:false,suspended:true});
  // Admin PIN reset (credential set after export) does not lift it.
  Object.assign(banned,{passwordHash:require('../src/server/attendance-device-auth.cjs').pinHash(pw),passwordChangedAt:'2026-12-08T03:00:00.000Z'});
  assert.deepEqual(await auth.authenticate(banned,pw),{managed:true,valid:false,suspended:true});
  assert.equal(auth.isSuspended(banned),true);
  // Recovery (no hash) is a different state: a reset lets it in.
  assert.equal(auth.isSuspended({id:'NOHASH'}),false);
  // Lift: Admin only, with a reason, audited.
  const admin={id:'ADMIN',role:'Admin'},db={users:[admin,banned,{id:'NOHASH',role:'Driver'}],hr:{auditLogs:[] as {action:string}[]}};
  assert.throws(()=>auth.liftSuspension(db,{actor:{id:'X',role:'Driver'},userId:'BANNED',reason:'ok',at:'2026-12-08T04:00:00.000Z'}),/Admin/);
  assert.throws(()=>auth.liftSuspension(db,{actor:admin,userId:'BANNED',reason:' ',at:'2026-12-08T04:00:00.000Z'}),/เหตุผล/);
  assert.throws(()=>auth.liftSuspension(db,{actor:admin,userId:'NOHASH',reason:'x',at:'2026-12-08T04:00:00.000Z'}),(e:{code:string})=>e.code==='NOT_SUSPENDED');
  assert.deepEqual(auth.liftSuspension(db,{actor:admin,userId:'BANNED',reason:'confirmed with HR',at:'2026-12-08T04:00:00.000Z'}),{ok:true,userId:'BANNED',recoveryRequired:false});
  assert.equal(db.hr.auditLogs.at(-1)?.action,'AuthImportSuspensionLifted');
  assert.deepEqual(await auth.authenticate(banned,pw),{managed:false,valid:false});
  // File rules.
  assert.throws(()=>authImport.parseImport(importDoc([{legacyUserId:'B',passwordHash:goHash(pw),suspended:true}])),/must not carry a hash/);
  assert.throws(()=>authImport.parseImport(importDoc([{legacyUserId:'B',passwordHash:null,suspended:'yes'}])),/true or false/);
});
