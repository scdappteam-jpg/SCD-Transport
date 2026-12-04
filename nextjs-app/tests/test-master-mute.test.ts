import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const mute=require('../src/server/test-master-mute.cjs');
const srs=require('../src/server/srs-alerts.cjs');
type Job={id:string;houseNumber:string;hawbNumber?:string;mawbNumber:string;status:string;driverId?:string};
type Db={jobs:Job[];users:unknown[];alerts:Record<string,unknown>[];testMasterMutes?:{master:string;status:string}[];masterRehearsalMasters?:{master:string;status:string;houseNumbers:string[]}[]};
const ADMIN={id:'u_admin',role:'Admin'};
const db=():Db=>({users:[],alerts:[],jobs:[
  {id:'J1',houseNumber:'F842122660',hawbNumber:'4840813201',mawbNumber:'160-20358892',status:'Pending'},
  {id:'J2',houseNumber:'F842121215',hawbNumber:'4840815437',mawbNumber:'160-20358892',status:'Pending'},
  {id:'J3',houseNumber:'F842100001',hawbNumber:'4840800001',mawbNumber:'618-69590135',status:'Pending'},
]});

test('Admin mutes a real Master before the test; its Houses, HAWBs and the Master number are matched',()=>{
  const d=db();
  assert.throws(()=>mute.mute(d,{id:'c',role:'CS'},'160-20358892','t'),/Admin required/);
  assert.throws(()=>mute.mute(d,ADMIN,'999-12345678','t'),/ไม่พบงาน/);
  const e=mute.mute(d,ADMIN,'16020358892','t');
  assert.equal(e.master,'160-20358892');assert.deepEqual(e.houseNumbers,['F842122660','F842121215']);
  assert.throws(()=>mute.mute(d,ADMIN,'160-20358892','t'),/อยู่แล้ว/);
  for(const text of ['CS ยืนยัน F842122660','HAWB 4840815437 ไฟลท์เปลี่ยน','Master 160-20358892 (2 House)','MAWB 16020358892'])assert.equal(mute.isMuted(d,text),true,text);
  assert.equal(mute.isMuted(d,'ข้อความทั่วไป','F842121215'),true,'matched by the alert House too');
  assert.equal(mute.isMuted(d,'งาน F842100001 · Master 618-69590135'),false,'other Masters still send');
  mute.unmute(d,ADMIN,'160-20358892','t2');
  assert.equal(mute.isMuted(d,'F842122660'),false);
  assert.deepEqual(mute.list(d),[]);
});

test('a Master registered on the reset tool is muted without a separate step',()=>{
  const d=db();d.masterRehearsalMasters=[{master:'618-69590135',status:'Active',houseNumbers:['F842100001']}];
  assert.equal(mute.isMuted(d,'คนขับถึงจุดรับ F842100001'),true);
  d.masterRehearsalMasters[0].status='Removed';
  assert.equal(mute.isMuted(d,'คนขับถึงจุดรับ F842100001'),false);
});

test('a muted alert stays on the dashboard but LINE, Telegram and e-mail are not sent',async()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  const start=api.indexOf('async function createAlert');const end=api.indexOf('\n}\n',start)+3;
  const sent:string[]=[];
  const env={LINE_WEBHOOK_URL:'https://line.invalid',ALERT_EMAIL_WEBHOOK_URL:'https://mail.invalid',TELEGRAM_BOT_TOKEN:'x',TELEGRAM_CHAT_ID:'1'};
  const saved={...process.env};Object.assign(process.env,env);
  const realFetch=globalThis.fetch;
  globalThis.fetch=(async(url:string)=>{sent.push(String(url).replace(/bot[^/]+/,'bot*'));return {ok:true,json:async()=>({ok:true})};}) as unknown as typeof fetch;
  try{
    const createAlert=new Function('testMasterMute','nowIso','process','fetch',api.slice(start,end)+';return createAlert;')(mute,()=>'t',process,globalThis.fetch);
    const d=db();mute.mute(d,ADMIN,'160-20358892','t');
    const quiet=await srs.notify(d,createAlert,{kind:'Test',message:'รถถึง WH3',houseNumber:'F842122660',roles:['CS']});
    assert.equal(quiet.simulation,true);assert.equal(quiet.testMaster,true);assert.equal(quiet.emailStatus,'SuppressedSimulation');
    assert.deepEqual(sent,[]);assert.equal(d.alerts.length,1,'still on the dashboard');
    await createAlert(d,'งาน F842100001 พร้อม','info');
    assert.deepEqual(sent,['https://line.invalid'],'a real Master still goes to LINE');
  }finally{globalThis.fetch=realFetch;for(const k of Object.keys(env))delete process.env[k];Object.assign(process.env,saved);}
});

test('the reset page offers mute and unmute to Admin',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.match(api,/if\(p\.action==='mute'\|\|p\.action==='unmute'\)\{\n\s+const entry=testMasterMute\[p\.action\]\(db,actor,p\.master,nowIso\(\)\);/);
  assert.match(readFileSync(new URL('../src/server/srs-alerts.cjs',import.meta.url),'utf8'),/createAlert\(db, message, severity, \{ houseNumber \}\)/);
  const page=readFileSync(new URL('../public/legacy/master-rehearsal.js',import.meta.url),'utf8');
  assert.match(page,/request\(\{action:'mute',master:m\}\)/);assert.match(page,/request\(\{action:'unmute',master:m\}\)/);
});
