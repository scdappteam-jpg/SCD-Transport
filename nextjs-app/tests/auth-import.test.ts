import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const authImport=require('../src/server/auth-import.cjs');
const {build}=require('../scripts/auth-import-build.cjs');
const bcrypt=require('bcryptjs');
const src=fs.readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');

// Supabase (Go bcrypt) writes $2a$ hashes; make the fixtures the same way.
const goHash=(password:string)=>bcrypt.hashSync(password,4).replace(/^\$2b\$/,'$2a$');
const secret=()=>crypto.randomBytes(9).toString('base64url');
const EXPORTED='2026-12-08T01:00:00.000Z';
const importDoc=(accounts:unknown[],extra={})=>JSON.stringify({format:authImport.FORMAT,exportedAt:EXPORTED,accounts,...extra});

test('AUTH_BACKEND defaults to Supabase and needs an import file for local',()=>{
  assert.deepEqual(authImport.resolve({}),{backend:'supabase',file:''});
  assert.deepEqual(authImport.resolve({STATE_BACKEND:'postgres',STORAGE_BACKEND:'local'}),{backend:'supabase',file:''});
  assert.deepEqual(authImport.resolve({AUTH_BACKEND:'local',AUTH_IMPORT_FILE:'/srv/x/auth-import.json'}),{backend:'local',file:'/srv/x/auth-import.json'});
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
  assert.deepEqual(auth.summary,{accounts:2,withHash:1,withoutHash:1});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},pw),{managed:true,valid:true});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},other),{managed:true,valid:false});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},''),{managed:true,valid:false});
  assert.deepEqual(await auth.authenticate({id:'U-MIGRATED'},undefined),{managed:true,valid:false});
  // bcrypt ignores bytes past 72; Supabase refuses such passwords, so do we.
  const long='x'.repeat(72);
  const longAuth=authImport.createLocalAuth({imported:authImport.parseImport(importDoc([{legacyUserId:'L',passwordHash:goHash(long)}]))});
  assert.equal((await longAuth.authenticate({id:'L'},long)).valid,true);
  assert.equal((await longAuth.authenticate({id:'L'},long+'extra')).valid,false);
  // Accounts that never used Supabase Auth keep the existing local hash path.
  assert.deepEqual(await auth.authenticate({id:'U-LOCAL',passwordHash:'scrypt$x$y'},pw),{managed:false,valid:false});
});

test('a migrated account without a hash is refused and sent to recovery, even with an older local hash',async()=>{
  const imported=authImport.parseImport(importDoc([{legacyUserId:'U-NOHASH',passwordHash:null}]));
  const auth=authImport.createLocalAuth({imported});
  // A local hash written before the export may hold an old password: it must not be used.
  const user={id:'U-NOHASH',passwordHash:'scrypt$old$hash',passwordChangedAt:'2026-11-01T00:00:00.000Z'};
  assert.deepEqual(await auth.authenticate(user,'anything'),{managed:true,valid:false,recoveryRequired:true});
  assert.deepEqual(await auth.authenticate({id:'U-NOHASH'},'anything'),{managed:true,valid:false,recoveryRequired:true});
  // The login route answers 403 ACCOUNT_RECOVERY_REQUIRED before any local hash check.
  const login=src.slice(src.indexOf('pathname === "/api/auth/login"'),src.indexOf('pathname === "/api/auth/device/login"'));
  assert.ok(login.indexOf('ACCOUNT_RECOVERY_REQUIRED')>0&&login.indexOf('ACCOUNT_RECOVERY_REQUIRED')<login.indexOf('passwordHashForUser(user)'));
});

test('after a change or Admin reset in the new system, the new local credential replaces the imported one',async()=>{
  const pw=secret();
  const imported=authImport.parseImport(importDoc([{legacyUserId:'U',passwordHash:goHash(pw)},{legacyUserId:'R',passwordHash:null}]));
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

test('import file builder keeps only usable hashes and writes owner-only',()=>{
  const ok=goHash(secret());
  const {doc,summary}=build({exportedAt:'2026-12-08 01:00:00.123+00',rows:[
    {legacy_user_id:'A',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:false},
    {legacy_user_id:'B',auth_user_id:crypto.randomUUID(),encrypted_password:'',blocked:false},
    {legacy_user_id:'C',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:true},
    {legacy_user_id:'D',auth_user_id:crypto.randomUUID(),encrypted_password:null,blocked:true},
  ]});
  assert.deepEqual(summary,{accounts:4,withHash:1,withoutHash:3});
  assert.equal(doc.exportedAt,'2026-12-08T01:00:00.123Z');
  assert.deepEqual(doc.accounts.map((a:{passwordHash:string|null})=>Boolean(a.passwordHash)),[true,false,false,false]);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'scd-auth-'));
  const input=path.join(dir,'export.json'),output=path.join(dir,'auth-import.json');
  fs.writeFileSync(input,JSON.stringify({exportedAt:EXPORTED,rows:[{legacy_user_id:'A',auth_user_id:crypto.randomUUID(),encrypted_password:ok,blocked:false}]}));
  const {execFileSync}=require('node:child_process');
  const out=execFileSync(process.execPath,[new URL('../scripts/auth-import-build.cjs',import.meta.url).pathname,input,output],{encoding:'utf8'});
  assert.match(out,/accounts: 1, with hash: 1, need recovery: 0/);
  assert.ok(!out.includes('$2'));
  assert.equal(fs.statSync(output).mode&0o777,0o600);
  assert.equal(authImport.loadImport(output).summary.withHash,1);
  fs.rmSync(dir,{recursive:true,force:true});
});
