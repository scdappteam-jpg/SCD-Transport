import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const stateBackend=require('../src/server/state-backend.cjs');
const stateCommit=require('../src/server/state-commit.cjs');
const sharedStateMemory=require('../src/server/shared-state-memory.cjs');
const schema=readFileSync(new URL('../../deploy/postgres/001_app_state.sql',import.meta.url),'utf8');
const src=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');

// A real PostgreSQL engine (PGlite) so the SQL, jsonb paths and timestamptz
// comparisons are exercised exactly as they will run on the VPS.
async function freshDb(){
  const db=new PGlite();
  await db.exec(schema);
  const statements:string[]=[];
  const query=async(text:string,values:unknown[])=>{statements.push(text);return db.query(text,values);};
  return {db,query,statements,request:stateBackend.createPostgresRequest({query,table:'app_state'})};
}
const json=(value:unknown)=>JSON.parse(JSON.stringify(value));

test('STATE_BACKEND defaults to Supabase and refuses unknown or incomplete settings',()=>{
  assert.equal(stateBackend.resolve({}),'supabase');
  assert.equal(stateBackend.resolve({STATE_BACKEND:''}),'supabase');
  assert.equal(stateBackend.resolve({STATE_BACKEND:'Supabase'}),'supabase');
  assert.equal(stateBackend.resolve({STATE_BACKEND:'postgres',DATABASE_URL:'postgres://u@h/db'}),'postgres');
  assert.throws(()=>stateBackend.resolve({STATE_BACKEND:'postgres'}),/DATABASE_URL/);
  assert.throws(()=>stateBackend.resolve({STATE_BACKEND:'mysql'}),/STATE_BACKEND/);
});

test('without STATE_BACKEND the server keeps every state call on Supabase',async()=>{
  const fns=src.slice(src.indexOf('function sharedStateEnabled()'),src.indexOf('function sanitizedClone(db)'));
  for(const [backend,supabase,expected] of [['supabase',true,'supabase'],['supabase',false,'supabase'],['postgres',false,'postgres']] as const){
    const calls:string[]=[];
    const context=vm.createContext({STATE_BACKEND:backend,supabaseEnabled:()=>supabase,
      postgresStateRequest:backend==='postgres'?async()=>{calls.push('postgres');}:null,
      supabaseRequest:async()=>{calls.push('supabase');}});
    vm.runInContext(fns,context);
    assert.equal(vm.runInContext('sharedStateEnabled()',context),backend==='postgres'||supabase);
    await vm.runInContext('stateRequest("GET","?id=eq.x&select=data",null)',context);
    assert.deepEqual(calls,[expected]);
  }
  // Attachments and Supabase Auth sign-in are not part of this switch.
  assert.match(src,/async function streamSupabaseAttachment\(res, pathname\) \{\n    if \(!objectStore\.enabled\) return false;/);
  assert.match(src,/if \(!user \|\| !supabaseEnabled\(\)\) return \{ managed: false, valid: false \};/);
});

test('request shapes the app never sends are refused instead of guessed',()=>{
  const bad:[string,string,unknown][]=[
    ['DELETE','?id=eq.x',null],
    ['GET','?id=eq.x',null],
    ['GET','?id=like.x&select=data',null],
    ['GET','?id=eq.x&select=data;drop table app_state',null],
    ['GET','?id=eq.x&select=data->a b',null],
    ['PATCH','?id=eq.x&select=updated_at',{data:{},updated_at:'2026-12-07T00:00:00Z'}],
    ['POST','?id=eq.x',{id:'x',data:{},updated_at:'2026-12-07T00:00:00Z'}],
    ['POST','',{data:{},updated_at:'2026-12-07T00:00:00Z'}],
  ];
  for(const [method,query,body] of bad) assert.throws(()=>stateBackend.buildStatement('app_state',method,query,body),{code:'STATE_REQUEST_UNSUPPORTED'},`${method} ${query}`);
  assert.throws(()=>stateBackend.buildStatement('app_state; drop','GET','?id=eq.x&select=data',null),{code:'STATE_REQUEST_UNSUPPORTED'});
});

test('main row, chunks, sessions and personnel reads match the PostgREST responses',async()=>{
  const {request}=await freshDb();
  const v1='2026-12-07T01:00:00.000Z';
  const seeded=await request('POST','',{id:'scd-transport',data:{users:[{code:'SCD001'}],hr:{employeeProfiles:{SCD001:{dept:'HR'}},auditLogs:[{a:1}]}},updated_at:v1},{returnRepresentation:true});
  assert.equal(seeded.length,1);
  // The explicit first seed must never overwrite a row another worker created.
  await assert.rejects(request('POST','',{id:'scd-transport',data:{users:[]},updated_at:v1},{returnRepresentation:true}),(error:{nonRetryable?:boolean})=>error.nonRetryable===true);

  const chunkA=stateCommit.contentChunkId('scd-transport','jobs',0,[{house:'A'}]);
  const chunkB=stateCommit.contentChunkId('scd-transport','jobs',1,[{house:'B'}]);
  assert.equal(await request('POST','',{id:chunkA,data:{items:[{house:'A'}]},updated_at:v1}),null);
  await request('POST','',{id:chunkB,data:{items:[{house:'B'}]},updated_at:v1});
  await request('POST','',{id:chunkB,data:{items:[{house:'B'}]},updated_at:v1}); // idempotent upsert
  const rows=await request('GET',`?or=(${[chunkA,chunkB,'missing'].map(id=>`id.eq.${encodeURIComponent(id)}`).join(',')})&select=id,data`,null);
  assert.deepEqual(json(rows).sort((x:{id:string},y:{id:string})=>x.id.localeCompare(y.id)),[{id:chunkA,data:{items:[{house:'A'}]}},{id:chunkB,data:{items:[{house:'B'}]}}].sort((x,y)=>x.id.localeCompare(y.id)));

  const main=await request('GET','?id=eq.scd-transport&select=data,updated_at',null);
  assert.equal(main[0].updated_at,'2026-12-07T01:00:00.000000Z');
  assert.equal(Date.parse(main[0].updated_at),Date.parse(v1));
  assert.deepEqual(json(main[0].data.users),[{code:'SCD001'}]);
  assert.deepEqual(json(await request('GET','?id=eq.scd-transport&select=updated_at',null)),[{updated_at:'2026-12-07T01:00:00.000000Z'}]);
  assert.deepEqual(json(await request('GET','?id=eq.nothing&select=updated_at',null)),[]);

  const sessionsId=`scd-transport:auth-sessions`;
  await request('POST','',{id:sessionsId,data:{sessions:[{userId:'SCD001'}]},updated_at:v1});
  await request('POST','',{id:sessionsId,data:{sessions:[{userId:'SCD001'},{userId:'SCD002'}]},updated_at:'2026-12-07T01:00:01.000Z'});
  assert.deepEqual(json(await request('GET',`?id=eq.${encodeURIComponent(sessionsId)}&select=data`,null)),[{data:{sessions:[{userId:'SCD001'},{userId:'SCD002'}]}}]);

  // personnel-read.cjs reads only these parts of the document.
  const people=await request('GET','?id=eq.scd-transport&select=users:data->users,profiles:data->hr->employeeProfiles,auditLogs:data->hr->auditLogs,updated_at',null);
  assert.deepEqual(json(people),[{users:[{code:'SCD001'}],profiles:{SCD001:{dept:'HR'}},auditLogs:[{a:1}],updated_at:'2026-12-07T01:00:00.000000Z'}]);
});

test('two workers saving from the same version: one wins, the other gets a conflict and changes nothing',async()=>{
  const {request}=await freshDb();
  const v0='2026-12-07T02:00:00.000Z';
  await request('POST','',{id:'scd-transport',data:{users:['original'],jobs:['original']},updated_at:v0},{returnRepresentation:true});
  const [version]=await request('GET','?id=eq.scd-transport&select=updated_at',null);
  const writers=['worker-a','worker-b','worker-c'].map(commitId=>stateCommit.commitMain({request,id:'scd-transport',main:{users:[commitId],jobs:[commitId]},expectedVersion:version.updated_at,commitId}));
  const results=await Promise.allSettled(writers);
  const won=results.filter(r=>r.status==='fulfilled');
  const lost=results.filter(r=>r.status==='rejected') as PromiseRejectedResult[];
  assert.equal(won.length,1);
  assert.equal(lost.length,2);
  for(const r of lost) assert.equal(r.reason.code,'STATE_WRITE_CONFLICT');
  const [row]=await request('GET','?id=eq.scd-transport&select=data,updated_at',null);
  const winner=row.data.stateCommitId;
  assert.deepEqual(json(row.data.users),[winner]);
  assert.deepEqual(json(row.data.jobs),[winner]);
  assert.equal(row.updated_at,(won[0] as PromiseFulfilledResult<string>).value);
  assert.ok(Date.parse(row.updated_at)>Date.parse(v0));
  // The next save must start from the winner's version; the old one is refused.
  await assert.rejects(stateCommit.commitMain({request,id:'scd-transport',main:{users:['late']},expectedVersion:version.updated_at,commitId:'late'}),{code:'STATE_WRITE_CONFLICT'});
  const next=await stateCommit.commitMain({request,id:'scd-transport',main:{users:['next']},expectedVersion:row.updated_at,commitId:'next'});
  assert.ok(Date.parse(next)>Date.parse(row.updated_at));
});

test('a save that committed but lost its response is recognised on retry and not applied twice',async()=>{
  const fresh=await freshDb();
  let dropNextPatch=true;
  const flaky=stateBackend.createPostgresRequest({table:'app_state',query:async(text:string,values:unknown[])=>{
    const result=await fresh.query(text,values);
    if(dropNextPatch&&text.startsWith('UPDATE')){dropNextPatch=false;throw Object.assign(new Error('Connection terminated unexpectedly'),{code:'ECONNRESET'});}
    return result;
  }});
  await fresh.request('POST','',{id:'scd-transport',data:{counter:1},updated_at:'2026-12-07T03:00:00.000Z'},{returnRepresentation:true});
  const [{updated_at:expected}]=await fresh.request('GET','?id=eq.scd-transport&select=updated_at',null);
  const save={request:flaky,id:'scd-transport',main:{counter:2},expectedVersion:expected,commitId:'commit-1'};
  // First attempt: the row is updated in PostgreSQL but the worker sees an error.
  await assert.rejects(stateCommit.commitMain(save),/Connection terminated/);
  const [afterLost]=await fresh.request('GET','?id=eq.scd-transport&select=data,updated_at',null);
  assert.equal(afterLost.data.counter,2);
  // The retry queue resends with the same version and commit ID: success, same version, no second write.
  const statementsBefore=fresh.statements.length;
  const retried=await stateCommit.commitMain(save);
  assert.equal(retried,afterLost.updated_at);
  const [afterRetry]=await fresh.request('GET','?id=eq.scd-transport&select=data,updated_at',null);
  assert.equal(afterRetry.updated_at,afterLost.updated_at);
  assert.deepEqual(json(afterRetry.data),{counter:2,stateCommitId:'commit-1'});
  assert.equal(fresh.statements.slice(statementsBefore).filter(s=>s.startsWith('UPDATE')).length,1); // the CAS ran and matched nothing
  // A different save holding the stale version is still a conflict.
  await assert.rejects(stateCommit.commitMain({...save,commitId:'commit-2',main:{counter:3}}),{code:'STATE_WRITE_CONFLICT'});
});

test('versions written with microsecond precision (copied from Supabase) still match the compare-and-swap',async()=>{
  const {db,request}=await freshDb();
  await db.query(`INSERT INTO app_state (id,data,updated_at) VALUES ('scd-transport','{"n":1}'::jsonb,'2026-12-05T21:18:15.123456+00')`);
  const [{updated_at:version}]=await request('GET','?id=eq.scd-transport&select=updated_at',null);
  assert.equal(version,'2026-12-05T21:18:15.123456Z');
  const next=await stateCommit.commitMain({request,id:'scd-transport',main:{n:2},expectedVersion:version,commitId:'c'});
  assert.ok(Date.parse(next)>Date.parse(version));
  // The PostgREST-style "+00:00" spelling of the same instant matches too.
  await db.query(`UPDATE app_state SET updated_at='2026-12-05T21:18:16.5+00' WHERE id='scd-transport'`);
  await stateCommit.commitMain({request,id:'scd-transport',main:{n:3},expectedVersion:'2026-12-05T21:18:16.5+00:00',commitId:'d'});
});

test('the server save and load path keeps chunks, sessions and versions intact on PostgreSQL',async()=>{
  const {request,statements}=await freshDb();
  const slice=src.slice(src.indexOf('function splitStateChunks(items)'),src.indexOf('const supabaseHealth = {'));
  const logs:string[]=[];
  const context=vm.createContext({
    STATE_CHUNK_SIZE:300,STATE_CHUNK_VERSION:1,SUPABASE_STATE_ID:'scd-transport',SUPABASE_STATE_TABLE:'app_state',STATE_BACKEND_LABEL:'PostgreSQL',
    persistedChunkHashes:{jobs:[],alerts:[]},crypto,stateCommit,sharedStateMemory,
    stateRequest:request,sharedStateEnabled:()=>true,sanitizedClone:(v:unknown)=>json(v),nowIso:()=>new Date().toISOString(),
    dbCache:null,dbCacheUpdatedAt:'',authSessionPersistPromise:Promise.resolve(),persistRunning:null,lastSharedStateCheckAt:0,SUPABASE_STATE_CHECK_INTERVAL_MS:15000,
    relationalMirror:{schedule:()=>{}},ensureCoreUsers:()=>({}),ensureDbShape:()=>{},
    process:{env:{SCD_ALLOW_SHARED_STATE_SEED:'true'}},console:{log:(m:string)=>logs.push(m),error:(m:string)=>logs.push(m),warn:(m:string)=>logs.push(m)},
  });
  vm.runInContext(slice,context);
  const jobs=Array.from({length:650},(_,i)=>({id:`JOB-${i}`,house:`H${i}`}));
  const initial={users:[{code:'SCD001'}],hr:{employeeProfiles:{},auditLogs:[]},jobs,alerts:[{id:'AL-1'}]};
  context.seed=initial;
  await vm.runInContext('persistDbToSupabase(seed, "")',context);
  const seededVersion=context.dbCacheUpdatedAt;
  assert.ok(seededVersion);
  context.sessions=[{id:'SES-1',userId:'SCD001',tokenHash:'h'}];
  await vm.runInContext('scheduleAuthSessionPersist(sessions)',context);

  // A second worker starting cold loads everything back from PostgreSQL.
  context.dbCache=null;context.dbCacheUpdatedAt='';
  context.process.env.SCD_ALLOW_SHARED_STATE_SEED='false';
  await vm.runInContext('loadDbFromSupabase()',context);
  const loaded=json(context.dbCache);
  assert.equal(loaded.jobs.length,650);
  assert.deepEqual(loaded.jobs.map((j:{id:string})=>j.id),jobs.map(j=>j.id));
  assert.deepEqual(loaded.alerts,[{id:'AL-1'}]);
  assert.deepEqual(loaded.authSessions,[{id:'SES-1',userId:'SCD001',tokenHash:'h'}]);
  assert.equal(loaded.stateChunks.jobs,3);
  assert.equal(Date.parse(context.dbCacheUpdatedAt),Date.parse(seededVersion));

  // Editing one job rewrites only that chunk and commits a newer version.
  const before=statements.length;
  const logsBefore=logs.length;
  context.dbCache.jobs[400].house='CHANGED';
  await vm.runInContext('persistDbToSupabase(dbCache)',context);
  const inserts=statements.slice(before).filter(s=>s.startsWith('INSERT'));
  assert.equal(inserts.length,1);
  const [event]=logs.slice(logsBefore).filter(line=>line.startsWith('[db] shared_state_write '));
  assert.ok(event);
  const metrics=JSON.parse(event.slice('[db] shared_state_write '.length));
  assert.equal(metrics.backend,'PostgreSQL');
  assert.equal(metrics.outcome,'committed');
  assert.equal(metrics.chunks,1);
  assert.ok(metrics.elapsedMs>=0 && metrics.mainBytes>0 && metrics.chunkBytes>0);
  assert.equal(metrics.payloadBytes,metrics.mainBytes+metrics.chunkBytes);
  assert.doesNotMatch(event,/CHANGED|SCD001|commitId/);
  assert.ok(Date.parse(context.dbCacheUpdatedAt)>Date.parse(seededVersion));
  context.dbCache=null;
  await vm.runInContext('loadDbFromSupabase()',context);
  assert.equal(context.dbCache.jobs[400].house,'CHANGED');
  assert.equal(context.dbCache.jobs.length,650);

  // The 15-second version check sees no change from this worker's own save.
  let reloads=0;const load=context.loadDbFromSupabase;
  context.loadDbFromSupabase=async()=>{reloads++;return load();};
  await vm.runInContext('refreshDbIfSharedStateChanged(true, true)',context);
  assert.equal(reloads,0);
  assert.ok(logs.some(m=>m.includes('Loaded shared data from PostgreSQL')));
});

test('the RESTORE_SUPABASE seed shortcut cannot overwrite a PostgreSQL state database',async()=>{
  const start=src.indexOf('if ((req.method === "GET" || req.method === "POST") && pathname === "/api/admin/seed-bundle-db") {');
  const route=src.slice(start,src.indexOf('if (req.method === "GET" && pathname === "/api/warehouse/maps")',start));
  const run=async({backend,supabase,seed,confirm,role='Admin'}:{backend:string;supabase:boolean;seed:boolean;confirm:string;role?:string|null})=>{
    const writes:string[]=[];let status=0;
    const context=vm.createContext({URL,PORT:3000,db:{},sessionUser:()=>role?{id:'u',role}:null,STATE_BACKEND:backend,STATE_BACKEND_LABEL:backend,process:{env:{SEED_BUNDLE_DB:seed?'true':''}},
      supabaseEnabled:()=>supabase,sharedStateEnabled:()=>backend==='postgres'||supabase,
      req:{method:'POST',url:'/api/admin/seed-bundle-db'},res:{},pathname:'/api/admin/seed-bundle-db',parseBody:async()=>({confirm}),
      sendJson:(_r:unknown,code:number)=>{status=code;},readBundledDb:()=>({users:[]}),DB_FILE:'/nonexistent/db.json',fs:{existsSync:()=>false,copyFileSync:()=>writes.push('file')},path:{join:()=>'x'},ROOT:'/',
      ensureCoreUsers:()=>{},ensureDbShape:()=>{},persistDbToSupabase:async()=>{writes.push('shared');},writeDb:()=>writes.push('cache'),readDb:()=>({}),summarizeDb:()=>({}),buildDashboard:()=>({}),dbCache:null});
    await vm.runInContext(`(async()=>{${route}})()`,context);
    return {status,writes};
  };
  // PostgreSQL with seeding off: the shortcut is refused and nothing is written.
  for(const confirm of ['RESTORE_SUPABASE','LOCAL','']){
    const r=await run({backend:'postgres',supabase:true,seed:false,confirm});
    assert.equal(r.status,403,confirm);assert.deepEqual(r.writes,[],confirm);
  }
  // Unchanged on Supabase: the shortcut still works there, and off without Supabase.
  assert.equal((await run({backend:'supabase',supabase:true,seed:false,confirm:'RESTORE_SUPABASE'})).status,200);
  assert.equal((await run({backend:'supabase',supabase:false,seed:false,confirm:'RESTORE_SUPABASE'})).status,403);
  // The explicit SEED_BUNDLE_DB=true + LOCAL path keeps its existing meaning.
  assert.equal((await run({backend:'postgres',supabase:false,seed:true,confirm:'LOCAL'})).status,200);
  // Together with the Admin-only rule (#119): every role other than Admin is
  // refused on every backend and seed setting, before anything is written.
  for(const role of [null,'Driver','HR','Executive','People_Viewer'])
    for(const backend of ['supabase','postgres'])
      for(const seed of [false,true])
        for(const confirm of ['RESTORE_SUPABASE','LOCAL']){
          const r=await run({backend,supabase:true,seed,confirm,role});
          assert.equal(r.status,403,`${role} ${backend} ${seed} ${confirm}`);assert.deepEqual(r.writes,[],`${role} ${backend} ${seed} ${confirm}`);
        }
  // Admin on PostgreSQL with seeding off is still refused (the #117 rule).
  const admin=await run({backend:'postgres',supabase:true,seed:false,confirm:'RESTORE_SUPABASE',role:'Admin'});
  assert.equal(admin.status,403);assert.deepEqual(admin.writes,[]);
});
