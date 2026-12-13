import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {directory,createPerson,updatePerson}=require('../src/server/people-viewer.cjs');
const deviceAuth=require('../src/server/attendance-device-auth.cjs');
const admin={id:'u_admin_01',role:'Admin'};

function sampleDb(){
  const users:any[]=[
    {id:'u_admin_01',code:'ADMIN',name:'Admin',role:'Admin',status:'Active'},
    {id:'SCD001',code:'SCD001',name:'ผู้จัดการ ไม่มีรูป',role:'Executive',status:'Active'},
    {id:'SCD005',code:'SCD005',name:'ข ขาวรูป',role:'WH_Staff',status:'Active'},
    {id:'u_emp_02',code:'SCD150',name:'ก กอรูป',role:'WH_Staff',status:'Active'},
    {id:'u_drv_01',code:'SCD172',name:'คนขับ ไม่มีรูป',role:'Driver',status:'Active'},
    {id:'u_viewer_yui',code:'SCD232',name:'คุณยุ้ย',nickname:'ยุ้ย',role:'People_Viewer',status:'Active'},
    {id:'sit-role-driver',code:'SIT005',name:'SIT Driver',role:'Driver',status:'Active'},
    {id:'u_old',code:'SCD090',name:'เก่า',role:'Driver',status:'Inactive'}
  ];
  const profiles:any={
    SCD001:{department:'บริหาร'},
    SCD232:{department:'บริหาร'},
    SCD005:{department:'คลังสินค้า WH3',profilePhotoUrl:'/p/5.jpg'},
    u_emp_02:{department:'คลังสินค้า WH3',profilePhotoUrl:'/p/2.jpg'},
    u_drv_01:{department:'Transport'},
    'sit-role-driver':{department:'SIT ทดสอบ'}
  };
  return {users,hr:{employeeProfiles:profiles,auditLogs:[] as any[]}} as any;
}

test('register editors can close and reopen staff; a reopened person whose code was reused gets a free one',()=>{
  const db:any={users:[
    {id:'SCD010',code:'SCD010',name:'เปิด อยู่',role:'WH_Staff',status:'Active'},
    {id:'SCD011',code:'SCD004',name:'ได้ รหัสใหม่',role:'WH_Staff',status:'Active'},
    {id:'SCD004',code:'SCD004',name:'ปิด ไปแล้ว',role:'Billing',status:'Inactive'},
    {id:'u_viewer',code:'SCD233',name:'พลอย',role:'People_Viewer',status:'Active'}
  ],hr:{employeeProfiles:{},auditLogs:[]}};
  const viewer={id:'u_viewer',role:'People_Viewer'};
  const all=directory(db,{includeInactive:true});
  assert.equal(all.length,4);
  assert.equal(all.find((p:any)=>p.id==='SCD004').active,false);
  assert.equal(directory(db).length,3);
  const base={firstName:'เปิด',lastName:'อยู่',position:'x',department:'คลังสินค้า WH3'};
  const closed=updatePerson(db,{actor:viewer,employeeId:'SCD010',changes:{...base,active:false}});
  assert.equal(closed.active,false);
  assert.equal(db.users[0].status,'Inactive');
  const reopened=updatePerson(db,{actor:viewer,employeeId:'SCD004',changes:{firstName:'ปิด',lastName:'ไปแล้ว',position:'x',department:'ธุรการ',active:true}});
  assert.equal(reopened.active,true);
  assert.notEqual(reopened.employeeCode,'SCD004');
  assert.equal(db.users.filter((u:any)=>u.status!=='Inactive'&&u.code===reopened.employeeCode).length,1);
  assert.throws(()=>updatePerson(db,{actor:viewer,employeeId:'SCD233',changes:{firstName:'พลอย',position:'x',department:'บริหาร',active:false}}),/ผู้ดูแลทะเบียน/);
  // saving without the status field keeps the current status
  updatePerson(db,{actor:viewer,employeeId:'SCD010',changes:base});
  assert.equal(db.users[0].status,'Inactive');
});

test('the register cleanup tool is removed: no API route and no server function',()=>{
  const fs=require('node:fs');
  const api=fs.readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  const pv=require('../src/server/people-viewer.cjs');
  assert.doesNotMatch(api,/\/api\/admin\/people-cleanup/);
  assert.equal(pv.cleanupAndRenumber,undefined);
  assert.equal(pv.undoCleanup,undefined);
});

test('the staff page has no made-up uptime figure',()=>{
  const fs=require('node:fs');
  const html=fs.readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/System Uptime|99\.9%/);
  assert.match(html,/<div class="metric-grid staff-metrics">/);
});
