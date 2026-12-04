import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const selfie=require('../src/server/attendance-selfie.cjs');
const staffAccess=require('../src/server/staff-access.cjs');

const NOW=Date.parse('2026-12-04T01:00:00Z');
const jpg='data:image/jpeg;base64,'+Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(2000,7)]).toString('base64');
const fresh={captureSource:'live-camera',capturedAt:new Date(NOW-60e3).toISOString(),captureLat:13.69,captureLon:100.75};

function sampleDb(){
  return {users:[
    {id:'u_admin',code:'SCD999',name:'แอดมิน',role:'Admin'},
    {id:'u_lead',code:'SCD020',name:'หัวหน้า ทีม',role:'WH_Staff'},
    {id:'u_a',code:'SCD021',name:'ลูกทีม เอ',role:'WH_Staff'},
    {id:'u_b',code:'SCD022',name:'คนอื่น บี',role:'Driver'}
  ],hr:{settings:{},auditLogs:[] as any[],employeeProfiles:{u_a:{supervisorId:'u_lead',profilePhotoUrl:'/storage/profile/PROFILE-aaaaaaaaaaaa-1.jpg'}}},
  attendance:[
    {id:'ATT-1',userId:'u_a',date:'2026-12-04',checkInTime:'2026-12-04T01:00:00Z',checkInPhoto:'/storage/attendance/x.jpg'},
    {id:'ATT-2',userId:'u_b',date:'2026-12-04',checkInTime:'2026-12-04T01:05:00Z',checkInPhoto:'/storage/attendance/y.jpg'},
    {id:'ATT-3',userId:'u_lead',date:'2026-12-04',checkInPhoto:'/storage/attendance/z.jpg'},
    {id:'ATT-4',userId:'u_a',date:'2026-12-03',checkInPhoto:'/storage/attendance/old.jpg'},
    {id:'ATT-5',userId:'u_b',date:'2026-12-04',checkInPhoto:'/storage/attendance/sim.jpg',isSimulation:true}
  ]} as any;
}
const by=(db:any,id:string)=>db.users.find((u:any)=>u.id===id);
const photoOf=(db:any,user:any)=>db.hr.employeeProfiles[user.id]?.profilePhotoUrl||'';

test('a real check-in or check-out needs a fresh live front-camera photo',()=>{
  const db=sampleDb();
  assert.throws(()=>selfie.accept(db,{},'checkin',{now:NOW}),/ต้องถ่ายรูปเช็คอิน/);
  assert.throws(()=>selfie.accept(db,{photo:jpg},'checkout',{now:NOW}),/กล้องในแอปเท่านั้น/);
  assert.throws(()=>selfie.accept(db,{photo:jpg,photoMeta:{...fresh,capturedAt:new Date(NOW-11*60e3).toISOString()}},'checkin',{now:NOW}),/นานเกิน 10 นาที/);
  assert.throws(()=>selfie.accept(db,{photo:'data:image/png;base64,AAAA',photoMeta:fresh},'checkin',{now:NOW}),/JPG/);
  assert.throws(()=>selfie.accept(db,{photo:'data:image/jpeg;base64,'+Buffer.alloc(2000).toString('base64'),photoMeta:fresh},'checkin',{now:NOW}),/ไม่สมบูรณ์/);
  const bytes=selfie.accept(db,{photo:jpg,photoMeta:fresh},'checkin',{now:NOW});
  assert.equal(bytes[0],0xff);
  // An offline-queued request is judged by when the button was pressed.
  assert.ok(selfie.accept(db,{photo:jpg,photoMeta:{...fresh,capturedAt:'2026-12-04T00:00:00Z'},actionAt:'2026-12-04T00:01:00Z'},'checkin',{now:NOW}));
});

test('Admin can switch the selfie off; simulations never need one',()=>{
  const db=sampleDb();
  assert.equal(selfie.accept(db,{simulation:true},'checkin',{now:NOW}),null);
  db.hr.settings.attendance={requireSelfie:false};
  assert.equal(selfie.required(db),false);
  assert.equal(selfie.accept(db,{},'checkin',{now:NOW}),null);
  assert.ok(selfie.accept(db,{photo:jpg},'checkin',{now:NOW}),'a photo sent anyway is still kept');
});

test('photos get unguessable names and a monthly Supabase path that the server can read back',()=>{
  const name=selfie.newFilename(Date.parse('2026-11-30T18:00:00Z'));
  assert.match(name,/^ATT-\d{13}-[a-f0-9]{24}\.jpg$/);
  assert.equal(selfie.objectPath(name),`attendance/2026/12/${name}`,'Bangkok month, not UTC');
  assert.equal(selfie.filenameFromUrl('/storage/attendance/'+name),name);
  assert.equal(selfie.filenameFromUrl('/storage/attendance/ATT-1764000000000-abc123.jpg'),'ATT-1764000000000-abc123.jpg','older names still stream');
  for(const bad of ['/storage/attendance/../db.json','/storage/profile/'+name,'/storage/attendance/x.jpg'])assert.equal(selfie.filenameFromUrl(bad),'',bad);
});

test('review list shows only the team the viewer leads, never their own or simulated records',()=>{
  const db=sampleDb();
  const lead=selfie.reviewList(db,{actor:by(db,'u_lead'),date:'2026-12-04',photoOf});
  assert.deepEqual(lead.map((r:any)=>r.id),['ATT-1']);
  assert.equal(lead[0].registerPhoto,'/storage/profile/PROFILE-aaaaaaaaaaaa-1.jpg');
  assert.deepEqual(selfie.reviewList(db,{actor:by(db,'u_admin'),date:'2026-12-04',photoOf}).map((r:any)=>r.id),['ATT-3','ATT-1','ATT-2'],'sorted by code; Admin sees everyone but themselves');
  assert.deepEqual(selfie.reviewList(db,{actor:by(db,'u_b'),date:'2026-12-04',photoOf}),[]);
  assert.throws(()=>selfie.reviewList(db,{actor:by(db,'u_lead'),date:'bad',photoOf}),/วันที่/);
});

test('a reviewer marks match or mismatch for their team only, and it is audited',()=>{
  const db=sampleDb();
  const r=selfie.review(db,{actor:by(db,'u_lead'),attendanceId:'ATT-1',result:'mismatch',note:'เป็นคนอื่น',at:'2026-12-04T02:00:00Z'});
  assert.equal(r.result,'mismatch');
  assert.equal(db.attendance[0].faceReview.by,'u_lead');
  assert.equal(db.hr.auditLogs.at(-1).action,'AttendanceFaceReview');
  assert.throws(()=>selfie.review(db,{actor:by(db,'u_lead'),attendanceId:'ATT-2',result:'match',at:'x'}),/ลูกทีม/);
  assert.throws(()=>selfie.review(db,{actor:by(db,'u_lead'),attendanceId:'ATT-3',result:'match',at:'x'}),/ลูกทีม/,'not their own');
  assert.throws(()=>selfie.review(db,{actor:by(db,'u_admin'),attendanceId:'ATT-5',result:'match',at:'x'}),/ไม่พบ/);
  assert.throws(()=>selfie.review(db,{actor:by(db,'u_admin'),attendanceId:'ATT-1',result:'maybe',at:'x'}),/ตรงกัน/);
});

test('server, phone and web are wired for the selfie',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/attendanceSelfie\.accept\(db, payload, "checkin"\)/);
  assert.match(api,/attendanceSelfie\.accept\(db, payload, "checkout"\)/);
  assert.match(api,/streamSupabaseAttendancePhoto\(res, pathname\)/);
  assert.match(api,/\.\.\.previousAttendance, defaultRadiusMeters, enforceAssignedLocations, requireSelfie/);
  assert.ok(staffAccess.allows('/api/hr/attendance-photos')&&staffAccess.allows('/api/hr/attendance-photos/review'));
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(mobile,/LivePhoto\.capture\(\{ title, facing: "user"/);
  assert.match(mobile,/takeAttSelfie\("checkin"\)/);
  assert.match(mobile,/takeAttSelfie\("checkout"\)/);
  const live=readFileSync(new URL('../public/legacy/live-photo.js',import.meta.url),'utf8');
  assert.match(live,/facingMode: \{ ideal: selfie \? "user" : "environment" \}/);
  const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  assert.match(app,/function openFaceReview\(\)/);
  assert.match(readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8'),/data-hr-face hidden onclick="openFaceReview\(\)"/);
});
