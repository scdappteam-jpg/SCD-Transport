import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const mobileOnly=require('../src/server/mobile-only.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
type Db=Record<string,unknown>;
const req=(headers:Record<string,string>={})=>({headers});
const run=(o:{db?:Db,role:string,headers?:Record<string,string>,path?:string,method?:string,session?:unknown})=>()=>mobileOnly.enforce({db:o.db||{},req:req(o.headers),method:o.method||'POST',pathname:o.path||'/api/inbound/piece-scan',actor:{id:'u1',role:o.role},session:o.session||null});

test('every warehouse field write is covered',()=>{
    for(const p of ['/api/warehouse/inbound-control','/api/inbound/receive-counts','/api/inbound/piece-scan','/api/warehouse/quality/tag','/api/warehouse/quality/scan','/api/qa/pair-scan'])assert.ok(mobileOnly.PATHS.has(p),p);
});

test('desktop saves are refused for field roles; mobile client passes',()=>{
    for(const role of ['WH_Staff','WH3_TeamLeader','Team_Transport','Tagging_Staff','QA_Inspector','Check_House','Executive']){
        assert.throws(run({role}),(e:{statusCode:number,code:string})=>e.statusCode===428&&e.code==='MOBILE_ONLY',role);
        assert.doesNotThrow(run({role,headers:{'x-scd-client':'mobile'}}),role);
    }
});

test('Admin may save from desktop for emergencies; reads are never blocked',()=>{
    assert.doesNotThrow(run({role:'Admin'}));
    assert.doesNotThrow(run({role:'WH_Staff',method:'GET'}));
    assert.doesNotThrow(run({role:'WH_Staff',path:'/api/inbound/receipts/preview'}));
});

test('with attendance device binding on, the mobile request must come from the bound phone',()=>{
    const db={operationalReadiness:{attendance:{enabled:true}},attendanceDeviceBindings:[]};
    assert.throws(run({db,role:'WH_Staff',headers:{'x-scd-client':'mobile'}}),(e:{statusCode:number,code:string})=>e.statusCode===428&&e.code==='DEVICE_REAUTH_REQUIRED');
    const off={operationalReadiness:{attendance:{enabled:true,requireDeviceBinding:false}}};
    assert.doesNotThrow(run({db:off,role:'WH_Staff',headers:{'x-scd-client':'mobile'}}));
});

test('API runs the guard before the handlers; mobile app marks every API request',()=>{
    const guard=api.indexOf('mobileOnly.PATHS.has(pathname)');
    assert.ok(guard>0);
    for(const marker of ["if (pathname === '/api/warehouse/inbound-control') {",'["/api/inbound/receive-counts", "/api/inbound/receipts/preview"].includes(pathname)','if (pathname === "/api/inbound/piece-scan") {','pathname === "/api/qa/pair-scan"','if (meetingApi.paths.has(pathname)) {'])assert.ok(api.indexOf(marker)>guard,marker);
    assert.match(mobile,/headers\.set\("X-SCD-Client", "mobile"\);/);
});
