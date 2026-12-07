import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');

test('only Admin can replace the shared state from the bundled seed file',async()=>{
  const start=src.indexOf('if ((req.method === "GET" || req.method === "POST") && pathname === "/api/admin/seed-bundle-db") {');
  const route=src.slice(start,src.indexOf('if (req.method === "GET" && pathname === "/api/warehouse/maps")',start));
  for(const [role,expected] of [[null,403],['Driver',403],['HR',403],['Executive',403],['Admin',200]] as const){
    const writes:string[]=[];let status=0;
    const context=vm.createContext({URL,PORT:3000,process:{env:{}},db:{},sessionUser:()=>role?{id:'u',role}:null,
      supabaseEnabled:()=>true,STATE_BACKEND:'supabase',STATE_BACKEND_LABEL:'Supabase',sharedStateEnabled:()=>true,req:{method:'POST',url:'/api/admin/seed-bundle-db'},res:{},pathname:'/api/admin/seed-bundle-db',parseBody:async()=>({confirm:'RESTORE_SUPABASE'}),
      sendJson:(_r:unknown,code:number)=>{status=code;},readBundledDb:()=>({users:[]}),DB_FILE:'/nonexistent',fs:{existsSync:()=>false,copyFileSync:()=>writes.push('file')},path:{join:()=>'x'},ROOT:'/',
      ensureCoreUsers:()=>{},ensureDbShape:()=>{},persistDbToSupabase:async()=>{writes.push('shared');},writeDb:()=>writes.push('cache'),readDb:()=>({}),summarizeDb:()=>({}),buildDashboard:()=>({}),dbCache:null});
    await vm.runInContext(`(async()=>{${route}})()`,context);
    assert.equal(status,expected,String(role));
    if(expected===403)assert.deepEqual(writes,[],String(role));
  }
});
