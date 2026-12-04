import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const my=require('../src/server/my-profile.cjs');
const staffAccess=require('../src/server/staff-access.cjs');
const AT='2026-12-04T03:00:00Z';

function sampleDb(){
  return {users:[
    {id:'u_admin',code:'SCD999',name:'แอดมิน',role:'Admin',status:'Active'},
    {id:'u_lead',code:'SCD020',name:'หัวหน้า ทีม',role:'WH_Staff',status:'Active'},
    {id:'u_a',code:'SCD021',name:'ลูกทีม เอ',role:'WH_Staff',status:'Active',phone:'0812345678'},
    {id:'u_b',code:'SCD022',name:'คนใหม่ บี',role:'Driver',status:'Active'}
  ],hr:{auditLogs:[] as any[],
    employeeProfiles:{u_a:{supervisorId:'u_lead',position:'พนักงานคลัง',department:'WH3',profilePhotoUrl:'/storage/profile/PROFILE-aaaaaaaaaaaa-1.jpg',address:'99 ถ.สุขุมวิท บางนา กรุงเทพ'}},
    payrollProfiles:{u_a:{employeeId:'u_a',baseSalary:15000,fixedAllowance:1000,fixedDeduction:0,bankName:'กสิกร',bankAccountLast4:'1234'},u_lead:{employeeId:'u_lead',baseSalary:25000}}}} as any;
}
const by=(db:any,id:string)=>db.users.find((u:any)=>u.id===id);
const photoOf=(db:any,user:any)=>db.hr.employeeProfiles[user.id]?.profilePhotoUrl||'';

test('an employee sees only their own record and salary; every contact field is editable',()=>{
  const db=sampleDb();
  const a=my.view(db,{actor:by(db,'u_a'),photoOf});
  assert.equal(a.code,'SCD021');
  assert.equal(a.phone,'0812345678');
  assert.equal(a.supervisorName,'หัวหน้า ทีม');
  assert.equal(a.salary.baseSalary,15000);
  assert.equal(a.salary.bankAccountLast4,'1234');
  assert.equal(a.canAddPhoto,false);
  assert.deepEqual(a.editable,['name','phone','nickname','email','address','emergencyContactName','emergencyContactPhone']);
  assert.doesNotMatch(JSON.stringify(a),/25000/,'never another person\'s salary');
  const b=my.view(db,{actor:by(db,'u_b'),photoOf});
  assert.equal(b.salary,null,'no payroll yet: screen tells them to contact HR');
  assert.equal(b.canAddPhoto,true);
  assert.throws(()=>my.view(db,{actor:null,photoOf}),/เข้าสู่ระบบ/);
});

test('staff edit their own name and contact details any time; every change is audited with old and new values',()=>{
  const db=sampleDb();
  const written=my.fill(db,{actor:by(db,'u_b'),changes:{phone:'081-234-5679',address:'12/3 ม.4 ต.บางพลีใหญ่ อ.บางพลี สมุทรปราการ',emergencyContactName:'แม่'},at:AT});
  assert.deepEqual(written.sort(),['address','emergencyContactName','phone']);
  assert.equal(by(db,'u_b').phone,'0812345679');
  assert.equal(db.hr.employeeProfiles.u_b.address,'12/3 ม.4 ต.บางพลีใหญ่ อ.บางพลี สมุทรปราการ');
  // A filled value can be changed again, and the name too.
  assert.deepEqual(my.fill(db,{actor:by(db,'u_a'),changes:{name:'ลูกทีม เอ ใหม่',phone:'0899999999',address:'99 ถ.สุขุมวิท บางนา กรุงเทพ'},at:AT}).sort(),['name','phone'],'unchanged address is not rewritten');
  assert.equal(by(db,'u_a').name,'ลูกทีม เอ ใหม่');
  const log=db.hr.auditLogs.at(-1);
  assert.equal(log.action,'SelfProfileUpdated');
  assert.deepEqual(log.changes,[{field:'name',from:'ลูกทีม เอ',to:'ลูกทีม เอ ใหม่'},{field:'phone',from:'0812345678',to:'0899999999'}]);
  // An empty value clears an optional field, but never the name.
  my.fill(db,{actor:by(db,'u_a'),changes:{nickname:'เอ'},at:AT});
  my.fill(db,{actor:by(db,'u_a'),changes:{nickname:''},at:AT});
  assert.equal(by(db,'u_a').nickname,'');
  for(const [changes,msg] of [[{name:''},/ชื่อ-นามสกุล/],[{emergencyContactPhone:'1234'},/เบอร์ไทย/],[{email:'nope'},/อีเมล/],[{address:'สั้น'},/ที่อยู่/],[{},/ไม่มีข้อมูลที่เปลี่ยน/],[{phone:'0899999999'},/ไม่มีข้อมูลที่เปลี่ยน/]] as const){
    const before=JSON.stringify(db);
    assert.throws(()=>my.fill(db,{actor:by(db,'u_a'),changes,at:AT}),msg);
    assert.equal(JSON.stringify(db),before,'nothing changes on a rejected edit');
  }
  // Fields outside the list are ignored: no position, role or salary edits.
  my.fill(db,{actor:by(db,'u_b'),changes:{email:'b@example.com',position:'ผู้จัดการ',role:'Admin',baseSalary:99999},at:AT});
  assert.equal(db.hr.employeeProfiles.u_b.position,undefined);
  assert.equal(by(db,'u_b').role,'Driver');
  assert.equal(db.hr.payrollProfiles.u_b,undefined);
});

test('a report goes to Admin/Executive, who resolve it; staff cannot list or resolve',()=>{
  const db=sampleDb();
  const r=my.report(db,{actor:by(db,'u_a'),topic:'salary',message:'ฐานเงินเดือนควรเป็น 16,000',at:AT});
  assert.equal(r.status,'open');
  assert.equal(my.view(db,{actor:by(db,'u_a'),photoOf}).reports[0].id,r.id);
  assert.equal(my.view(db,{actor:by(db,'u_b'),photoOf}).reports.length,0);
  assert.throws(()=>my.report(db,{actor:by(db,'u_a'),topic:'other',message:'xxxxx',at:AT}),/หัวข้อ/);
  assert.throws(()=>my.report(db,{actor:by(db,'u_a'),topic:'profile',message:'เบอร์ผิด แก้ให้หน่อย',at:AT}),/หัวข้อ/,'personal info is edited directly, not reported');
  assert.throws(()=>my.report(db,{actor:by(db,'u_a'),topic:'salary',message:'ผิด',at:AT}),/บอกสั้น/);
  assert.throws(()=>my.list(db,{actor:by(db,'u_lead')}),/Admin/);
  assert.throws(()=>my.resolve(db,{actor:by(db,'u_a'),id:r.id,at:AT}),/Admin/);
  assert.equal(my.list(db,{actor:by(db,'u_admin')}).length,1);
  const done=my.resolve(db,{actor:by(db,'u_admin'),id:r.id,note:'แก้แล้ว',at:AT});
  assert.equal(done.status,'resolved');
  assert.equal(my.list(db,{actor:by(db,'u_admin')}).length,0);
  assert.throws(()=>my.resolve(db,{actor:by(db,'u_admin'),id:r.id,at:AT}),/ปิดไปแล้ว/);
  for(let i=0;i<5;i++)my.report(db,{actor:by(db,'u_b'),topic:'salary',message:'เรื่องที่ '+i+' ผิด',at:AT});
  assert.throws(()=>my.report(db,{actor:by(db,'u_b'),topic:'salary',message:'เรื่องที่หก ผิด',at:AT}),/5 เรื่อง/);
});

test('server, phone and web are wired for "ข้อมูลของฉัน"',()=>{
  for(const path of ['/api/hr/my-profile','/api/hr/my-profile/fill','/api/hr/my-profile/report'])assert.ok(staffAccess.allows(path),path);
  for(const path of ['/api/hr/profile-reports','/api/hr/profile-reports/resolve'])assert.equal(staffAccess.allows(path),false,path);
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/myProfile\.view\(db, \{ actor: sessionUser\(db, req\), photoOf: peopleViewer\.photoOf \}\)/);
  assert.match(api,/livePhoto\.check\(payload\.photoMeta \|\| \{\}, 'รูปโปรไฟล์'/);
  assert.match(api,/"emergencyContactName" in payload \? text\(payload\.emergencyContactName\) : profile\.emergencyContactName/);
  assert.match(api,/"\/api\/hr\/my-profile", "\/api\/hr\/my-profile\/fill", "\/api\/hr\/my-profile\/report"\n    \]\);/);
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/nav !== "hr" && nav !== "profile"/);
  assert.match(mobile,/ยังไม่มีข้อมูลเงินเดือนในระบบ กรุณาประสานงานกับ HR/);
  assert.match(mobile,/data-mi-report="salary"/);
  assert.doesNotMatch(mobile,/data-mi-report="profile"/,'only salary is reported');
  const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
  assert.match(html,/data-mnav="profile" onclick="showMnav\('profile'\)">ข้อมูลของฉัน/);
  assert.match(readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8'),/address: \$\("#hrProfileAddress"\)\.value/);
});
