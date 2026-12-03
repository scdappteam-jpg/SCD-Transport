import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createPersonnelReader}=require('../src/server/personnel-read.cjs');
const {directory}=require('../src/server/people-viewer.cjs');

test('people-directory read returns closed people only when all=1 is asked, export stays active-only',async()=>{
  const db={users:[{id:'SCD001',code:'SCD001',name:'เปิด อยู่',role:'WH_Staff',status:'Active'},{id:'SCD002',code:'SCD002',name:'ปิด แล้ว',role:'WH_Staff',status:'Inactive'}],hr:{employeeProfiles:{},auditLogs:[]}};
  let sent:any=null; let zipped:any=null;
  const reader=createPersonnelReader({shared:()=>false,readLocal:()=>db,actorFor:()=>({id:'v',role:'People_Viewer'}),directory,loginUsers:()=>[],exportZip:(_res:any,items:any)=>{zipped=items;},sendJson:(_res:any,status:number,body:any)=>{sent={status,body};}});
  await reader.handle({url:'/api/people-directory'},{},'/api/people-directory');
  assert.equal(sent.body.count,1);
  await reader.handle({url:'https://x.test/api/people-directory?all=1'},{},'/api/people-directory');
  assert.equal(sent.body.count,2);
  assert.equal(sent.body.items.find((p:any)=>p.id==='SCD002').active,false);
  await reader.handle({url:'/api/people-directory/export?all=1'},{},'/api/people-directory/export');
  assert.equal(zipped.length,1);
});

test('register cards of closed people offer no review button',()=>{
  const js=readFileSync(new URL('../public/legacy/people-directory.js',import.meta.url),'utf8');
  assert.match(js,/\$\{!isActive\(item\) \? "" : item\.recoveryPendingDetails \?/);
});
