import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const objectStorage=require('../src/server/object-storage.cjs');
const attachmentStorage=require('../src/server/attachment-storage.cjs');
const src=fs.readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');

const tempDir=()=>fs.mkdtempSync(path.join(os.tmpdir(),'scd-objects-'));
const sha=(b:Buffer)=>crypto.createHash('sha256').update(b).digest('hex');

test('STORAGE_BACKEND defaults to Supabase, is separate from STATE_BACKEND, and refuses unsafe settings',()=>{
  assert.deepEqual(objectStorage.resolve({}),{backend:'supabase',dir:''});
  assert.deepEqual(objectStorage.resolve({STATE_BACKEND:'postgres'}),{backend:'supabase',dir:''});
  const dir=tempDir();
  assert.deepEqual(objectStorage.resolve({STORAGE_BACKEND:'local',STORAGE_OBJECT_DIR:dir},{storageDir:'/srv/x/storage'}),{backend:'local',dir});
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'s3'}),/STORAGE_BACKEND/);
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'local'}),/STORAGE_OBJECT_DIR/);
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'local',STORAGE_OBJECT_DIR:'relative/dir'}),/absolute/);
  // /storage/... is served publicly from STORAGE_DIR; medical certificates must never end up there.
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'local',STORAGE_OBJECT_DIR:'/srv/x/storage/objects'},{storageDir:'/srv/x/storage'}),/outside STORAGE_DIR/);
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'local',STORAGE_OBJECT_DIR:'/srv/x'},{storageDir:'/srv/x/storage'}),/outside STORAGE_DIR/);
  // The server reads STORAGE_BACKEND, never STATE_BACKEND, for files.
  assert.match(src,/const STORAGE_CONFIG = objectStorage\.resolve\(process\.env, \{ storageDir: STORAGE_DIR \}\);/);
});

test('Supabase store sends the same requests as before (bucket, encoded path, upsert, service key)',async()=>{
  const calls:{url:string;options:RequestInit}[]=[];
  const store=objectStorage.createObjectStore({url:'https://x.supabase.co',key:'sb_secret_fixture',fetcher:async(url:string,options:RequestInit)=>{calls.push({url,options});return options.method==='PUT'?new Response('{}'):new Response(Buffer.from('jpeg'),{headers:{'content-type':'image/jpeg'}});}});
  assert.equal(store.enabled,true);
  assert.equal((await store.put('attendance/2026/12/ATT-1-ab.jpg',Buffer.from('jpeg'),'image/jpeg')).ok,true);
  const got=await store.get('people-directory/profile/PROFILE-a b.jpg');
  assert.equal(got.ok,true);assert.equal(got.bytes.toString(),'jpeg');assert.equal(got.contentType,'image/jpeg');
  assert.equal(calls[0].url,'https://x.supabase.co/storage/v1/object/scd-documents/attendance/2026/12/ATT-1-ab.jpg');
  assert.equal(calls[0].options.method,'PUT');
  const headers=calls[0].options.headers as Record<string,string>;
  assert.equal(headers['x-upsert'],'true');assert.equal(headers['Content-Type'],'image/jpeg');assert.equal(headers.apikey,'sb_secret_fixture');
  assert.equal(calls[1].url,'https://x.supabase.co/storage/v1/object/scd-documents/people-directory/profile/PROFILE-a%20b.jpg');
  // Missing objects: 404, or 400 with statusCode "404" in the body (Supabase style).
  for(const response of [new Response('',{status:404}),Response.json({statusCode:'404'},{status:400})]){
    const s=objectStorage.createObjectStore({url:'https://x',key:'k',fetcher:async()=>response});
    assert.deepEqual(await s.get('a/b.jpg'),{ok:false,status:response.status,notFound:true});
  }
  const denied=objectStorage.createObjectStore({url:'https://x',key:'k',fetcher:async()=>Response.json({error:'denied'},{status:403})});
  assert.equal((await denied.get('a/b.jpg')).notFound,false);
  assert.equal(objectStorage.createObjectStore({url:'',key:''}).enabled,false);
});

test('local store keeps bucket object paths, writes atomically and returns the right content type',async()=>{
  const dir=tempDir();
  const store=objectStorage.createObjectStore({backend:'local',dir});
  const pdf=Buffer.from('%PDF-1.7 test');
  assert.deepEqual(await store.put('SIT-1/2026/12/FILE-1-abc.pdf',pdf,'application/pdf'),{ok:true,status:200});
  assert.equal(sha(fs.readFileSync(path.join(dir,'SIT-1/2026/12/FILE-1-abc.pdf'))),sha(pdf));
  assert.deepEqual(fs.readdirSync(path.join(dir,'SIT-1/2026/12')),['FILE-1-abc.pdf']); // no temp files left
  const got=await store.get('SIT-1/2026/12/FILE-1-abc.pdf');
  assert.equal(got.ok,true);assert.equal(got.contentType,'application/pdf');assert.equal(sha(got.bytes),sha(pdf));
  await store.put('SIT-1/2026/12/FILE-1-abc.pdf',Buffer.from('%PDF-2'),'application/pdf'); // upsert like x-upsert
  assert.equal((await store.get('SIT-1/2026/12/FILE-1-abc.pdf')).bytes.toString(),'%PDF-2');
  assert.equal((await store.get('people-directory/profile/PROFILE-0123456789ab-1.png')).notFound,true);
  for(const [p,type] of [['a.jpg','image/jpeg'],['a.png','image/png'],['a.webp','image/webp']]){await store.put(`x/${p}`,Buffer.from('i'),type);assert.equal((await store.get(`x/${p}`)).contentType,type);}
});

test('local store refuses paths that leave its folder and treats them as missing',async()=>{
  const parent=tempDir();const dir=path.join(parent,'objects');fs.mkdirSync(dir);
  fs.writeFileSync(path.join(parent,'secret.txt'),'secret');
  const store=objectStorage.createObjectStore({backend:'local',dir});
  for(const bad of ['../secret.txt','a/../../secret.txt','','/etc/passwd','a//b','a\\b','.']){
    const got=await store.get(bad);
    assert.equal(got.ok,false,bad);assert.equal(got.notFound,true,bad);
    assert.equal((await store.put(bad,Buffer.from('x'),'text/plain')).ok,false,bad);
  }
  assert.equal(fs.readFileSync(path.join(parent,'secret.txt'),'utf8'),'secret');
});

test('a local write failure is reported, not hidden, so uploads still answer 503',async()=>{
  const dir=tempDir();fs.writeFileSync(path.join(dir,'blocked'),'file in the way');
  const store=objectStorage.createObjectStore({backend:'local',dir});
  const warn=console.warn;console.warn=()=>{};
  try{assert.deepEqual(await store.put('blocked/x.jpg',Buffer.from('x'),'image/jpeg'),{ok:false,status:503});}
  finally{console.warn=warn;}
  const storage=attachmentStorage.createStorage({store});
  storage.queue({fileId:'FILE-1',houseNumber:'blocked',url:'/storage/blocked/FILE-1.jpg',mimeType:'image/jpeg',createdAt:'2026-12-07T00:00:00Z'},Buffer.from('x'));
  console.warn=()=>{};
  try{await assert.rejects(storage.flush(),{statusCode:503});}finally{console.warn=warn;}
});

test('job attachments queue, flush and SIT restore work on the local store',async()=>{
  const dir=tempDir();
  const store=objectStorage.createObjectStore({backend:'local',dir});
  const storage=attachmentStorage.createStorage({store});
  const png=fs.readFileSync(new URL('./fixtures/sit-terminal-evidence.png',import.meta.url));
  const file={fileId:'FILE-1765000000000-abc123',houseNumber:'SIT-0001',url:'/storage/SIT-0001/FILE-1765000000000-abc123.png',mimeType:'image/png',createdAt:'2026-12-06T10:00:00.000Z'};
  storage.queue(file,png);await storage.flush();
  const key=attachmentStorage.objectPath(file);
  assert.equal(key,'SIT-0001/2026/12/FILE-1765000000000-abc123.png');
  assert.equal(sha(fs.readFileSync(path.join(dir,key))),sha(png));
  const db={jobs:[{houseNumber:'SIT-0001'}],attachments:[file]};
  const payload={houseNumber:'SIT-0001',files:[{fileId:file.fileId,base64:png.toString('base64'),sha256:sha(png)}]};
  const same=await storage.restore(db,{role:'Admin'},payload);
  assert.equal(same.files[0].alreadyPresent,true);
  fs.writeFileSync(path.join(dir,key),Buffer.concat([png,Buffer.from('x')]));
  await assert.rejects(storage.restore(db,{role:'Admin'},payload),{statusCode:409});
  fs.rmSync(path.join(dir,key));
  const restored=await storage.restore(db,{role:'Admin'},payload);
  assert.equal(restored.files[0].alreadyPresent,false);
  assert.equal(sha(fs.readFileSync(path.join(dir,key))),sha(png));
});

test('every Supabase Storage call in the server goes through the switchable store',()=>{
  assert.doesNotMatch(src,/storage\/v1\/object/);
  for(const name of ['readPeopleDirectoryPhoto','saveAttendancePhoto','saveMedicalCertificate','readMedicalCertificate','savePeopleDirectoryPhoto','streamSupabaseAttachment','streamSupabaseAttendancePhoto','streamSupabasePeopleDirectoryPhoto']){
    const start=src.indexOf(`async function ${name}(`);assert.ok(start>0,name);
    const body=src.slice(start,src.indexOf('\n}\n',start));
    assert.match(body,/objectStore\.(get|put)\(/,name);
    assert.doesNotMatch(body,/supabaseEnabled\(\)/,name);
  }
});

test('bucket copy records source count and checksums, keeps object paths, and verify catches gaps',async()=>{
  const copy=require('../scripts/storage-copy.cjs');
  const objects:Record<string,Buffer>={
    'attendance/2026/12/ATT-1765000000000-aaaaaa.jpg':Buffer.from('selfie'),
    'hr-medical/2026/12/MC-1765000000000-bbbbbbbbbbbbbbbbbbbbbbbb.pdf':Buffer.from('%PDF cert'),
    'people-directory/profile/PROFILE-0123456789ab-1.png':Buffer.from('photo'),
    'SIT-0001/2026/12/FILE-1-abc.pdf':Buffer.from('%PDF job'),
  };
  const lists:string[]=[];
  const fetcher=async(url:string,options:RequestInit={})=>{
    if(url.includes('/object/list/scd-documents')){
      const {prefix,limit,offset}=JSON.parse(String(options.body));lists.push(prefix);
      const names=new Map<string,boolean>();
      for(const p of Object.keys(objects)){if(prefix&&!p.startsWith(prefix+'/'))continue;const rest=(prefix?p.slice(prefix.length+1):p).split('/');names.set(rest[0],rest.length>1);}
      const items=[...names].sort().map(([name,folder])=>folder?{name,id:null}:{name,id:'x',metadata:{size:objects[(prefix?prefix+'/':'')+name].length}});
      return Response.json(items.slice(offset,offset+limit));
    }
    const p=decodeURIComponent(url.split('/object/scd-documents/')[1]);
    return objects[p]?new Response(new Uint8Array(objects[p])):new Response('',{status:404});
  };
  const dir=tempDir();const publicDir=tempDir();
  const manifest=await copy.copyBucket({url:'https://x',key:'k',dir,storageDir:publicDir,fetcher,log:()=>{}});
  assert.equal(manifest.count,4);
  assert.deepEqual(manifest.files.map((f:{path:string})=>f.path),Object.keys(objects).sort());
  for(const f of manifest.files){assert.equal(f.sha256,sha(objects[f.path]));assert.equal(sha(fs.readFileSync(path.join(dir,f.path))),f.sha256);}
  assert.ok(lists.includes('')&&lists.includes('attendance/2026/12'));
  // The copied folder serves through the same store the app uses.
  const store=objectStorage.createObjectStore({backend:'local',dir});
  assert.equal((await store.get('hr-medical/2026/12/MC-1765000000000-bbbbbbbbbbbbbbbbbbbbbbbb.pdf')).bytes.toString(),'%PDF cert');
  assert.equal(copy.verifyCopy({dir,manifest}).ok,true);
  // A second run (final copy in the cutover window) picks up a new upload and a changed object.
  objects['attendance/2026/12/ATT-1765000000001-cccccc.jpg']=Buffer.from('later selfie');
  const again=await copy.copyBucket({url:'https://x',key:'k',dir,storageDir:publicDir,fetcher,log:()=>{}});
  assert.equal(again.count,5);
  // verify reports missing and altered files.
  fs.rmSync(path.join(dir,'SIT-0001/2026/12/FILE-1-abc.pdf'));
  fs.writeFileSync(path.join(dir,'people-directory/profile/PROFILE-0123456789ab-1.png'),'changed');
  const result=copy.verifyCopy({dir,manifest:again});
  assert.equal(result.ok,false);
  assert.deepEqual(result.problems.map((p:{problem:string})=>p.problem).sort(),['checksum differs','missing']);
  // A failed download stops the copy instead of writing a partial manifest.
  delete objects['SIT-0001/2026/12/FILE-1-abc.pdf'];
  const broken=async(url:string,options:RequestInit={})=>url.includes('/object/list/')?fetcher(url,options):url.includes('FILE-1-abc')?new Response('',{status:500}):fetcher(url,options);
  objects['SIT-0001/2026/12/FILE-1-abc.pdf']=Buffer.from('%PDF job');
  await assert.rejects(copy.copyBucket({url:'https://x',key:'k',dir,storageDir:publicDir,fetcher:broken,log:()=>{}}),/Download failed/);
});

test('folder boundaries are real folders, not string prefixes, and follow symlinks',()=>{
  assert.equal(objectStorage.inside('/srv/storage','/srv/storage/a/b.jpg'),true);
  assert.equal(objectStorage.inside('/srv/storage','/srv/storage'),true);
  assert.equal(objectStorage.inside('/srv/storage','/srv/storage-private/a.pdf'),false);
  assert.equal(objectStorage.inside('/srv/storage','/srv/storage/../objects/a.pdf'),false);
  assert.equal(objectStorage.inside('/srv/storage','/srv/storage/..data/a.pdf'),true); // a folder named "..data" is inside
  const root=tempDir();
  const pub=path.join(root,'storage');fs.mkdirSync(pub);
  // Sibling whose name starts with the public folder name: allowed.
  assert.equal(objectStorage.assertPrivateDir(path.join(root,'storage-private'),pub),path.join(root,'storage-private'));
  for(const bad of [pub,path.join(pub,'objects'),root]) assert.throws(()=>objectStorage.assertPrivateDir(bad,pub),/outside STORAGE_DIR/,bad);
  // A symlink that looks outside but points inside the public folder.
  fs.mkdirSync(path.join(pub,'hidden'));fs.symlinkSync(path.join(pub,'hidden'),path.join(root,'objects-link'));
  assert.throws(()=>objectStorage.assertPrivateDir(path.join(root,'objects-link'),pub),/outside STORAGE_DIR/);
  assert.throws(()=>objectStorage.assertPrivateDir(path.join(root,'objects-link','not-yet-created'),pub),/outside STORAGE_DIR/);
  // And a public folder reached through a symlink.
  fs.symlinkSync(pub,path.join(root,'public-link'));
  assert.throws(()=>objectStorage.assertPrivateDir(path.join(pub,'x'),path.join(root,'public-link')),/outside STORAGE_DIR/);
  // Unknown public folder: refuse rather than guess.
  assert.throws(()=>objectStorage.assertPrivateDir(path.join(root,'objects'),''),/STORAGE_DIR/);
  assert.throws(()=>objectStorage.resolve({STORAGE_BACKEND:'local',STORAGE_OBJECT_DIR:path.join(root,'objects-link')},{storageDir:pub}),/outside STORAGE_DIR/);
});

test('the copy script refuses a destination where the web serves files, before contacting Supabase',async()=>{
  const copy=require('../scripts/storage-copy.cjs');
  const root=tempDir();const pub=path.join(root,'storage');fs.mkdirSync(pub);
  let fetched=0;const fetcher=async()=>{fetched++;return Response.json([]);};
  for(const dir of [pub,path.join(pub,'objects')]){
    await assert.rejects(copy.copyBucket({url:'https://x',key:'k',dir,storageDir:pub,fetcher,log:()=>{}}),/outside STORAGE_DIR/);
  }
  await assert.rejects(copy.copyBucket({url:'https://x',key:'k',dir:path.join(root,'objects'),storageDir:'',fetcher,log:()=>{}}),/STORAGE_DIR/);
  assert.equal(fetched,0);
  const errors:string[]=[];const error=console.error;console.error=(m:string)=>errors.push(m);
  try{
    const env={SUPABASE_URL:'https://x',SUPABASE_SERVICE_ROLE_KEY:'k'};
    assert.equal(await copy.main(['copy',path.join(pub,'objects'),path.join(root,'m.json')],{...env,STORAGE_DIR:pub}),2);
    assert.equal(await copy.main(['verify',path.join(pub,'objects'),path.join(root,'m.json')],{...env,STORAGE_DIR:pub}),2);
    assert.equal(await copy.main(['copy',path.join(root,'objects'),path.join(root,'m.json')],env),2); // STORAGE_DIR not given
  }finally{console.error=error;}
  assert.ok(errors.every(m=>/STORAGE_DIR/.test(m)));
  assert.equal(fs.existsSync(path.join(pub,'objects')),false);
});

test('private files copied from the bucket cannot be fetched through /storage, even with traversal or symlinks',async()=>{
  const root=tempDir();
  const pub=path.join(root,'storage'),objects=path.join(root,'storage-private'),data=path.join(root,'data');
  [pub,objects,data].forEach(d=>fs.mkdirSync(d,{recursive:true}));
  // A copied bucket with a medical certificate, next to a public attachment.
  const copy=require('../scripts/storage-copy.cjs');
  const cert='hr-medical/2026/12/MC-1765000000000-bbbbbbbbbbbbbbbbbbbbbbbb.pdf';
  const objectsInBucket:Record<string,Buffer>={[cert]:Buffer.from('%PDF private')};
  const fetcher=async(url:string)=>url.includes('/object/list/')?Response.json(url&&Object.keys(objectsInBucket).length?[]:[]):new Response(new Uint8Array(objectsInBucket[cert]));
  const store=objectStorage.createObjectStore({backend:'local',dir:objects});
  await store.put(cert,objectsInBucket[cert],'application/pdf');
  await copy.copyBucket({url:'https://x',key:'k',dir:objects,storageDir:pub,fetcher,log:()=>{}});
  fs.mkdirSync(path.join(pub,'SIT-1'));fs.writeFileSync(path.join(pub,'SIT-1','FILE-1.pdf'),'%PDF public');
  fs.symlinkSync(objects,path.join(pub,'sneaky'));
  // Run the real serveStatic against these folders.
  const vm=require('node:vm');
  const start=src.indexOf('async function serveStatic(req, res, pathname) {');
  const fn=src.slice(start,src.indexOf('\nconst requestHandler',start));
  const served:string[]=[];
  const run=async(pathname:string)=>{
    let status=0;
    const context=vm.createContext({path,fs,decodeURIComponent,Buffer,STORAGE_DIR:pub,SERVER_AUTH_REQUIRED:false,__dirname:root,objectStorage,
      sendJson:(_r:unknown,code:number)=>{status=code;},streamFile:(_r:unknown,file:string)=>{served.push(file);status=200;},
      invoiceDocument:{savedHtml:()=>null},readDb:()=>({}),
      streamSupabasePeopleDirectoryPhoto:async()=>false,streamSupabaseAttendancePhoto:async()=>false,streamSupabaseAttachment:async()=>false});
    vm.runInContext(fn,context);
    await vm.runInContext(`serveStatic({}, {}, ${JSON.stringify(pathname)})`,context);
    return status;
  };
  assert.equal(await run('/storage/SIT-1/FILE-1.pdf'),200);
  const attempts=[
    '/storage/'+cert,
    '/storage/..%2Fstorage-private%2F'+encodeURIComponent(cert),
    '/storage/../storage-private/'+cert,
    '/storage/sneaky/'+cert,
    '/storage/..%2Fdata%2Fdb.json',
    '/storage/',
  ];
  for(const p of attempts){const s=await run(p);assert.ok(s===403||s===404,`${p} -> ${s}`);}
  assert.deepEqual(served,[path.join(pub,'SIT-1','FILE-1.pdf')]);
  assert.equal(objectStorage.withinDir(pub,path.join(objects,cert)),false);
});
