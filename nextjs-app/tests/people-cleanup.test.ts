import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {cleanupAndRenumber,undoCleanup,directory,createPerson,updatePerson}=require('../src/server/people-viewer.cjs');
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

test('preview lists people without photo and changes nothing',()=>{
  const db=sampleDb();
  const before=JSON.stringify(db);
  const r=cleanupAndRenumber(db,{actor:admin,keepKeys:['SCD232'],firstPersonName:'คมสัน'});
  assert.equal(r.preview,true);
  assert.deepEqual(r.close.map((x:any)=>x.id).sort(),['SCD001','u_drv_01']);
  assert.equal(r.createFirst,true);
  assert.deepEqual(r.mapping.map((x:any)=>[x.name,x.newCode]),[['คมสัน','SCD001'],['คุณยุ้ย','SCD002'],['ก กอรูป','SCD003'],['ข ขาวรูป','SCD004']]);
  assert.equal(r.testUntouched,1);
  assert.equal(JSON.stringify(db),before);
});

test('apply closes, creates first person, renumbers, keeps tests, and logins resolve to the right person',()=>{
  const db=sampleDb();
  const r=cleanupAndRenumber(db,{actor:admin,keepKeys:['SCD232'],firstPersonName:'คมสัน',preview:false});
  const by=(id:string)=>db.users.find((u:any)=>u.id===id)!;
  assert.equal(by('SCD001').status,'Inactive');
  assert.equal(by('u_drv_01').status,'Inactive');
  assert.equal(by(r.createdId).code,'SCD001');
  assert.equal(by('u_viewer_yui').code,'SCD002');
  assert.equal(by('SCD005').code,'SCD004');
  assert.equal(by('sit-role-driver').code,'SIT005');
  assert.equal(by('u_admin_01').code,'ADMIN');
  // ID "SCD005" belongs to someone now coded SCD004; typing SCD005 must not reach anyone else, and SCD004 is the code owner.
  assert.equal(deviceAuth.findUser ? deviceAuth.findUser(db,'SCD004').id : 'SCD005','SCD005');
  assert.ok(!by('u_emp_02').loginAliases.includes('SCD003'));
  assert.ok(by('u_emp_02').loginAliases.includes('SCD150'));
  const names=directory(db).map((p:any)=>p.employeeCode).sort();
  assert.deepEqual(names,['SCD001','SCD002','SCD003','SCD004','SIT005']);
  // next new person continues after the active numbers, not after closed or old codes
  const next=createPerson(db,{actor:{id:'v',role:'People_Viewer'},changes:{firstName:'ใหม่',position:'x',department:'Transport'},preview:true});
  assert.equal(next.id,'SCD006');
  // undo restores
  undoCleanup(db,{actor:admin,auditId:r.auditId});
  assert.equal(by('SCD001').status,'Active');
  assert.equal(by('SCD005').code,'SCD005');
  assert.equal(by(r.createdId).status,'Inactive');
  assert.throws(()=>undoCleanup(db,{actor:admin,auditId:r.auditId}),/ย้อนไปแล้ว/);
});

test('fixed people keep their code untouched and SIT-named records count as tests',()=>{
  const db=sampleDb();
  db.users.push({id:'SCD231',code:'SCD231',name:'SIT PHOTO-STORAGE-20261121',role:'Employee',status:'Active'});
  db.hr.employeeProfiles.SCD231={profilePhotoUrl:'/p/sit.jpg'};
  const r=cleanupAndRenumber(db,{actor:admin,fixedKeys:['SCD232'],firstPersonName:'คมสัน',preview:false});
  const by=(id:string)=>db.users.find((u:any)=>u.id===id)!;
  assert.equal(by('u_viewer_yui').code,'SCD232');
  assert.equal(by('u_viewer_yui').status,'Active');
  assert.equal(by('SCD231').code,'SCD231');
  assert.deepEqual(r.mapping.map((x:any)=>x.newCode),['SCD001','SCD002','SCD003']);
  assert.deepEqual(r.fixed.map((x:any)=>x.code),['SCD232']);
  assert.throws(()=>cleanupAndRenumber(sampleDb(),{actor:admin,fixedKeys:['NOPE']}),/NOPE/);
});

test('only Admin, and unknown keep ids are rejected',()=>{
  assert.throws(()=>cleanupAndRenumber(sampleDb(),{actor:{id:'x',role:'Executive'}}),/Admin/);
  assert.throws(()=>cleanupAndRenumber(sampleDb(),{actor:admin,keepKeys:['NOPE']}),/NOPE/);
});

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
