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

test('an employee sees only their own record and salary; empty fields are fillable',()=>{
  const db=sampleDb();
  const a=my.view(db,{actor:by(db,'u_a'),photoOf});
  assert.equal(a.code,'SCD021');
  assert.equal(a.phone,'0812345678');
  assert.equal(a.supervisorName,'หัวหน้า ทีม');
  assert.equal(a.salary.baseSalary,15000);
  assert.equal(a.salary.bankAccountLast4,'1234');
  assert.equal(a.canAddPhoto,false);
  assert.deepEqual(a.fillable.sort(),['email','emergencyContactName','emergencyContactPhone','nickname'].sort());
  assert.doesNotMatch(JSON.stringify(a),/25000/,'never another person\'s salary');
  const b=my.view(db,{actor:by(db,'u_b'),photoOf});
  assert.equal(b.salary,null,'no payroll yet: screen tells them to contact HR');
  assert.equal(b.canAddPhoto,true);
  assert.equal(b.fillable.length,6);
  assert.throws(()=>my.view(db,{actor:null,photoOf}),/เข้าสู่ระบบ/);
});

test('filling works only for empty fields, validates values, and is audited',()=>{
  const db=sampleDb();
  const written=my.fill(db,{actor:by(db,'u_b'),changes:{phone:'081-234-5679',address:'12/3 ม.4 ต.บางพลีใหญ่ อ.บางพลี สมุทรปราการ',emergencyContactName:'แม่'},at:AT});
  assert.deepEqual(written.sort(),['address','emergencyContactName','phone']);
  assert.equal(by(db,'u_b').phone,'0812345679');
  assert.equal(db.hr.employeeProfiles.u_b.address,'12/3 ม.4 ต.บางพลีใหญ่ อ.บางพลี สมุทรปราการ');
  assert.equal(db.hr.auditLogs.at(-1).action,'SelfProfileFilled');
  assert.throws(()=>my.fill(db,{actor:by(db,'u_b'),changes:{phone:'0899999999'},at:AT}),/มีอยู่แล้ว/);
  assert.throws(()=>my.fill(db,{actor:by(db,'u_a'),changes:{address:'ที่อยู่ใหม่ ยาวพอสมควร'},at:AT}),/แจ้งข้อมูลไม่ถูกต้อง/);
  for(const [changes,msg] of [[{emergencyContactPhone:'1234'},/เบอร์ไทย/],[{email:'nope'},/อีเมล/],[{address:'สั้น'},/ที่อยู่/],[{},/ยังไม่ได้กรอก/]] as const){
    const before=JSON.stringify(db);
    assert.throws(()=>my.fill(db,{actor:by(db,'u_b'),changes,at:AT}),msg);
    assert.equal(JSON.stringify(db),before,'nothing changes on a rejected fill');
  }
  // Fields outside the self-fill list are ignored.
  my.fill(db,{actor:by(db,'u_b'),changes:{email:'b@example.com',position:'ผู้จัดการ',baseSalary:99999},at:AT});
  assert.equal(db.hr.employeeProfiles.u_b.position,undefined);
  assert.equal(db.hr.payrollProfiles.u_b,undefined);
});

test('a report goes to Admin/Executive, who resolve it; staff cannot list or resolve',()=>{
  const db=sampleDb();
  const r=my.report(db,{actor:by(db,'u_a'),topic:'salary',message:'ฐานเงินเดือนควรเป็น 16,000',at:AT});
  assert.equal(r.status,'open');
  assert.equal(my.view(db,{actor:by(db,'u_a'),photoOf}).reports[0].id,r.id);
  assert.equal(my.view(db,{actor:by(db,'u_b'),photoOf}).reports.length,0);
  assert.throws(()=>my.report(db,{actor:by(db,'u_a'),topic:'other',message:'xxxxx',at:AT}),/หัวข้อ/);
  assert.throws(()=>my.report(db,{actor:by(db,'u_a'),topic:'profile',message:'ผิด',at:AT}),/บอกสั้น/);
  assert.throws(()=>my.list(db,{actor:by(db,'u_lead')}),/Admin/);
  assert.throws(()=>my.resolve(db,{actor:by(db,'u_a'),id:r.id,at:AT}),/Admin/);
  assert.equal(my.list(db,{actor:by(db,'u_admin')}).length,1);
  const done=my.resolve(db,{actor:by(db,'u_admin'),id:r.id,note:'แก้แล้ว',at:AT});
  assert.equal(done.status,'resolved');
  assert.equal(my.list(db,{actor:by(db,'u_admin')}).length,0);
  assert.throws(()=>my.resolve(db,{actor:by(db,'u_admin'),id:r.id,at:AT}),/ปิดไปแล้ว/);
  for(let i=0;i<5;i++)my.report(db,{actor:by(db,'u_b'),topic:'profile',message:'เรื่องที่ '+i+' ผิด',at:AT});
  assert.throws(()=>my.report(db,{actor:by(db,'u_b'),topic:'profile',message:'เรื่องที่หก ผิด',at:AT}),/5 เรื่อง/);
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
  const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
  assert.match(html,/data-mnav="profile" onclick="showMnav\('profile'\)">ข้อมูลของฉัน/);
  assert.match(readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8'),/address: \$\("#hrProfileAddress"\)\.value/);
});
