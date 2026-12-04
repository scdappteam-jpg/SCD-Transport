import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const sec=require('../src/server/hr-security.cjs');
const ap=require('../src/server/hr-approvals.cjs');
const staffAccess=require('../src/server/staff-access.cjs');
const mc=require('../src/server/sick-certificate.cjs');
const AT='2026-12-04T03:00:00Z';

function sampleDb(){
  return {users:[
    {id:'u_admin',code:'SCD999',name:'แอดมิน',role:'Admin',status:'Active'},
    {id:'u_yui',code:'SCD232',name:'คุณยุ้ย',role:'People_Viewer',status:'Active'},
    {id:'u_lead',code:'SCD020',name:'หัวหน้า',role:'WH_Staff',status:'Active'},
    {id:'u_a',code:'SCD021',name:'ลูกทีม เอ',role:'WH_Staff',status:'Active'},
    {id:'u_b',code:'SCD022',name:'ไม่มีหัวหน้า บี',role:'Driver',status:'Active'},
    {id:'u_gone',code:'SCD050',name:'ลาออก',role:'WH_Staff',status:'Inactive'}
  ],hr:{settings:{},auditLogs:[],employeeProfiles:{u_a:{supervisorId:'u_lead',position:'พนักงานโหลด'},u_b:{}},
    leaveRequests:[
      {id:'LV-A',employeeId:'u_a',type:'personal',startDate:'2026-12-05',endDate:'2026-12-05',days:1,status:'pendingLead',createdAt:'2026-12-04T01:00:00Z',trail:[]},
      {id:'LV-B',employeeId:'u_b',type:'sick',certificateRequired:true,medicalCertificate:{file:'MC-1764817200000-aaaaaaaaaaaaaaaaaaaaaaaa.jpg'},startDate:'2026-12-03',endDate:'2026-12-03',days:1,status:'pendingLead',createdAt:'2026-12-04T02:00:00Z',trail:[]},
      {id:'LV-Y',employeeId:'u_yui',type:'personal',startDate:'2026-12-05',endDate:'2026-12-05',days:1,status:'pendingLead',trail:[]}
    ],
    otRequests:[{id:'OT-B',employeeId:'u_b',date:'2026-12-04',startTime:'18:00',endTime:'20:00',requestedHours:2,status:'pendingExecutive',trail:[{step:'lead',action:'approved',by:'คุณยุ้ย'}]}],
    attendanceCorrections:[{id:'ATC-B',employeeId:'u_b',targetDate:'2026-12-02',requestedCheckIn:'08:00',missed:'checkIn',status:'pendingLead',trail:[]}]}} as any;
}
const by=(db:any,id:string)=>db.users.find((u:any)=>u.id===id);

test('first approver takes step 1 only for staff without a supervisor',()=>{
  const db=sampleDb();
  assert.equal(sec.canLead(db,by(db,'u_yui'),'u_b'),false,'nobody named yet');
  assert.deepEqual(sec.approvalRecipients(db,'u_b'),['u_admin'],'falls back to Admin and Executive');
  ap.setFirstApprover(db,{actor:by(db,'u_admin'),userId:'u_yui',at:AT});
  assert.equal(sec.canLead(db,by(db,'u_yui'),'u_b'),true);
  assert.equal(sec.canLead(db,by(db,'u_yui'),'u_a'),false,'an assigned supervisor still decides for their team');
  assert.equal(sec.canLead(db,by(db,'u_lead'),'u_a'),true);
  assert.deepEqual(sec.approvalRecipients(db,'u_b'),['u_yui']);
  assert.deepEqual(sec.approvalRecipients(db,'u_a'),['u_lead']);
  assert.deepEqual(sec.approvalRecipients(db,'u_yui'),['u_admin'],'her own requests go to Admin and Executive');
  db.hr.employeeProfiles.u_a.supervisorId='u_gone';
  assert.deepEqual(sec.approvalRecipients(db,'u_a'),['u_yui'],'a supervisor who left is skipped');
});

test('only Admin or Executive names the first approver, and it must be an active account',()=>{
  const db=sampleDb();
  assert.throws(()=>ap.setFirstApprover(db,{actor:by(db,'u_yui'),userId:'u_yui',at:AT}),/เฉพาะผู้ดูแลระบบ/);
  assert.throws(()=>ap.setFirstApprover(db,{actor:by(db,'u_admin'),userId:'u_gone',at:AT}),/ไม่พบผู้ใช้/);
  assert.deepEqual(ap.setFirstApprover(db,{actor:by(db,'u_admin'),userId:'u_yui',at:AT}),{id:'u_yui',code:'SCD232',name:'คุณยุ้ย'});
  assert.equal(db.hr.auditLogs.at(-1).action,'first-approver');
  assert.equal(ap.setFirstApprover(db,{actor:by(db,'u_admin'),userId:'',at:AT}),null,'can be cleared');
  assert.throws(()=>sec.preflight(db,'/api/hr/first-approver',{},by(db,'u_lead')),/เฉพาะผู้ดูแลระบบ/);
});

test('several first approvers: any one of them decides step 1 and all are notified',()=>{
  const db=sampleDb();
  ap.setFirstApprover(db,{actor:by(db,'u_admin'),userIds:['u_yui','u_lead','u_yui'],at:AT});
  assert.deepEqual(db.hr.settings.firstApproverIds,['u_yui','u_lead']);
  assert.equal(db.hr.settings.firstApproverId,'u_yui','kept for older readers');
  assert.deepEqual(ap.firstApprovers(db).map((u:{code:string})=>u.code),['SCD232','SCD020']);
  assert.deepEqual(sec.approvalRecipients(db,'u_b'),['u_yui','u_lead']);
  assert.equal(sec.canLead(db,by(db,'u_lead'),'u_b'),true);
  assert.equal(sec.canLead(db,by(db,'u_yui'),'u_b'),true);
  assert.deepEqual(sec.approvalRecipients(db,'u_yui'),['u_lead'],'her own request goes to the other first approver');
  assert.deepEqual(sec.approvalRecipients(db,'u_a'),['u_lead'],'an assigned supervisor still wins');
  assert.equal(ap.inbox(db,by(db,'u_lead')).items.some((i:{id:string})=>i.id==='LV-B'),true);
  assert.throws(()=>ap.setFirstApprover(db,{actor:by(db,'u_admin'),userIds:['u_yui','u_gone'],at:AT}),/ไม่พบผู้ใช้/);
  assert.deepEqual(db.hr.settings.firstApproverIds,['u_yui','u_lead'],'a rejected change keeps the old list');
  ap.setFirstApprover(db,{actor:by(db,'u_admin'),userIds:[],at:AT});
  assert.deepEqual(sec.approvalRecipients(db,'u_b'),['u_admin']);
});

test('the phone inbox lists what this person can decide, and nothing else',()=>{
  const db=sampleDb();
  ap.setFirstApprover(db,{actor:by(db,'u_admin'),userId:'u_yui',at:AT});
  const yui=ap.inbox(db,by(db,'u_yui'));
  assert.equal(yui.isApprover,true);
  assert.deepEqual(yui.items.map((i:any)=>i.id).sort(),['ATC-B','LV-B']);
  const sick=yui.items.find((i:any)=>i.id==='LV-B');
  assert.equal(sick.step,'lead');assert.equal(sick.certificate,'attached');assert.equal(sick.name,'ไม่มีหัวหน้า บี');
  assert.equal(mc.checkView(db,{actor:by(db,'u_yui'),id:'LV-B'}).id,'LV-B','she can open the certificate she is approving');
  assert.deepEqual(ap.inbox(db,by(db,'u_lead')).items.map((i:any)=>i.id),['LV-A']);
  const admin=ap.inbox(db,by(db,'u_admin'));
  assert.ok(admin.items.some((i:any)=>i.id==='OT-B'&&i.step==='final'&&i.leadApprovedBy==='คุณยุ้ย'));
  const staff=ap.inbox(db,by(db,'u_a'));
  assert.equal(staff.isApprover,false);assert.deepEqual(staff.items,[]);
  assert.throws(()=>ap.inbox(db,null),/เข้าสู่ระบบ/);
});

test('server, phone and web are wired',()=>{
  assert.ok(staffAccess.allows('/api/hr/approvals'));
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/pathname === "\/api\/hr\/approvals"/);
  assert.match(api,/pathname === "\/api\/hr\/first-approver"/);
  const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
  assert.match(html,/id="mhrApproveBar" class="mhr-approve-bar" onclick="switchMHr\('approve'\)" hidden/);
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/if \(mhrState\.tab === "approve"\) return renderMHrApprovals\(box\);/);
  assert.match(mobile,/fetch\(apiUrl\("\/api\/hr\/approvals"\)\)/);
  assert.match(mobile,/api\("\/api\/hr\/request-action", payload\)/);
  const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(web,/api\("\/api\/hr\/first-approver", \{ userIds \}\)/);
  assert.match(web,/id="hrFirstApproverSelect" multiple/);
  assert.match(api,/user\.id !== payload\.id && !\(user\.status === "Inactive" && payload\.status !== "Inactive"\)\);/,'an old closed account with the same code does not block editing the active one');
});
