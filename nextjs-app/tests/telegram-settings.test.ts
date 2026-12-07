/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const telegram=require('../src/server/telegram-notify.cjs');
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');

const TOKEN='123456789:'+'A'.repeat(35);
const OTHER='987654321:'+'B'.repeat(35);
const admin={id:'U-ADMIN',role:'Admin',name:'Admin'};
const hr={id:'U-HR',role:'HR_Manager',name:'HR'};
const AT='2026-12-07T10:00:00.000Z';

// Fake Telegram API: records calls, answers by method and chat id.
function fakeTelegram({chats={'-5544590298':'SCD update','-100222':'WH group'} as Record<string,string>,validTokens=[TOKEN,OTHER],migrated={} as Record<string,string>,sendOk=true}={}){
  const calls:any[]=[];
  const impl=async(url:string,opts:any)=>{
    const m=url.match(/\/bot([^/]+)\/(\w+)$/)!;const token=m[1],method=m[2];const body=JSON.parse(opts.body||'{}');
    calls.push({token,method,body});
    const reply=(ok:boolean,extra:any={})=>({ok,status:ok?200:400,json:async()=>({ok,...extra})});
    if(!validTokens.includes(token))return {ok:false,status:401,json:async()=>({ok:false,description:'Unauthorized'})};
    if(method==='getMe')return reply(true,{result:{username:'scdtransport_bot'}});
    if(method==='getChat'){const id=String(body.chat_id);if(migrated[id])return reply(false,{description:'upgraded',parameters:{migrate_to_chat_id:migrated[id]}});return chats[id]?reply(true,{result:{title:chats[id]}}):reply(false,{description:'chat not found'});}
    if(method==='sendMessage')return reply(sendOk);
    return reply(false);
  };
  return {calls,impl};
}

test('save checks the token and group with Telegram, stores server-side, and never returns the token',async()=>{
  const db:any={};const tg=fakeTelegram();
  const settings=await telegram.save(db,{actor:admin,botToken:` ${TOKEN} `,chatId:'-5544590298',whChatId:'',enabled:true,at:AT},tg.impl);
  assert.deepEqual(tg.calls.map(c=>c.method),['getMe','getChat']);
  assert.equal(db.integrations.telegram.botToken,TOKEN);
  assert.equal(settings.source,'admin');assert.equal(settings.chatTitle,'SCD update');assert.equal(settings.botUsername,'scdtransport_bot');
  assert.ok(!JSON.stringify(settings).includes(TOKEN));
  assert.ok(!JSON.stringify(telegram.status(db)).includes(TOKEN));
  const log=db.hr.auditLogs.at(-1);
  assert.equal(log.action,'TelegramSettingsSaved');assert.equal(log.detail.tokenChanged,true);
  assert.ok(!JSON.stringify(db.hr.auditLogs).includes(TOKEN));
});

test('only Admin may read-change-test the settings',async()=>{
  const db:any={};const tg=fakeTelegram();
  await assert.rejects(telegram.save(db,{actor:hr,botToken:TOKEN,chatId:'-5544590298',at:AT},tg.impl),(e:any)=>e.statusCode===403);
  await assert.rejects(telegram.save(db,{actor:null,botToken:TOKEN,chatId:'-5544590298',at:AT},tg.impl),(e:any)=>e.statusCode===401);
  await assert.rejects(telegram.sendTest(db,{actor:hr,at:AT},{},tg.impl),(e:any)=>e.statusCode===403);
  assert.throws(()=>telegram.clear(db,{actor:hr,at:AT}),(e:any)=>e.statusCode===403);
  assert.equal(tg.calls.length,0);
  assert.equal(db.integrations,undefined);
});

test('bad input is refused before anything is saved',async()=>{
  const db:any={};const tg=fakeTelegram();
  await assert.rejects(telegram.save(db,{actor:admin,botToken:'',chatId:'-5544590298',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_TOKEN_REQUIRED');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:'not-a-token',chatId:'-5544590298',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_TOKEN_FORMAT');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_CHAT_REQUIRED');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'SCD update',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_CHAT_FORMAT');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:'111111111:'+'Z'.repeat(35),chatId:'-5544590298',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_TOKEN_INVALID');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-999999',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_CHAT_INVALID');
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',whChatId:'-777777',at:AT},tg.impl),(e:any)=>e.code==='TELEGRAM_CHAT_INVALID');
  const mig=fakeTelegram({migrated:{'-5544590298':'-1005544590298'}});
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',at:AT},mig.impl),(e:any)=>e.code==='TELEGRAM_CHAT_MIGRATED'&&e.message.includes('-1005544590298'));
  assert.equal(db.integrations?.telegram,undefined);
});

test('a blank token keeps the saved one; a new token replaces it',async()=>{
  const db:any={};const tg=fakeTelegram();
  await telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',at:AT},tg.impl);
  await telegram.save(db,{actor:admin,botToken:'',chatId:'-5544590298',whChatId:'-100222',at:AT},tg.impl);
  assert.equal(db.integrations.telegram.botToken,TOKEN);
  assert.equal(db.integrations.telegram.whChatTitle,'WH group');
  assert.equal(db.hr.auditLogs.at(-1).detail.tokenChanged,false);
  await telegram.save(db,{actor:admin,botToken:OTHER,chatId:'-5544590298',at:AT},tg.impl);
  assert.equal(db.integrations.telegram.botToken,OTHER);
  assert.equal(db.hr.auditLogs.at(-1).detail.tokenChanged,true);
});

test('saved settings win over the server env; paused stops sending; clear falls back to env',async()=>{
  const env={TELEGRAM_BOT_TOKEN:OTHER,TELEGRAM_CHAT_ID:'-1'};
  const db:any={};const tg=fakeTelegram();
  assert.equal(telegram.status(db,env).source,'server');
  assert.equal(telegram.effectiveEnv(db,env),env);
  await telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',at:AT},tg.impl);
  const eff=telegram.effectiveEnv(db,env);
  assert.equal(eff.TELEGRAM_BOT_TOKEN,TOKEN);assert.equal(eff.TELEGRAM_CHAT_ID,'-5544590298');
  tg.calls.length=0;
  assert.equal(await telegram.send({message:'x'},eff,tg.impl),'Sent');
  assert.equal(tg.calls[0].token,TOKEN);assert.equal(tg.calls[0].body.chat_id,'-5544590298');
  await telegram.save(db,{actor:admin,botToken:'',chatId:'-5544590298',enabled:false,at:AT},tg.impl);
  tg.calls.length=0;
  assert.equal(await telegram.send({message:'x'},telegram.effectiveEnv(db,env),tg.impl),'Paused');
  assert.equal(tg.calls.length,0);
  await assert.rejects(telegram.sendTest(db,{actor:admin,at:AT},env,tg.impl),(e:any)=>e.code==='TELEGRAM_PAUSED');
  const after=telegram.clear(db,{actor:admin,at:AT},env);
  assert.equal(after.source,'server');assert.equal(db.integrations.telegram,undefined);
  assert.equal(db.hr.auditLogs.at(-1).action,'TelegramSettingsCleared');
});

test('test message goes to each group and records the result without the token',async()=>{
  const db:any={};const tg=fakeTelegram();
  await assert.rejects(telegram.sendTest(db,{actor:admin,at:AT},{},tg.impl),(e:any)=>e.code==='TELEGRAM_NOT_CONFIGURED');
  await telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',whChatId:'-100222',at:AT},tg.impl);
  tg.calls.length=0;
  const result=await telegram.sendTest(db,{actor:admin,at:AT},{},tg.impl);
  assert.equal(result.ok,true);assert.deepEqual(result.results,{main:'Sent',warehouse:'Sent'});
  assert.deepEqual(tg.calls.map(c=>c.body.chat_id),['-5544590298','-100222']);
  assert.equal(result.settings.lastTest.ok,true);
  assert.ok(!JSON.stringify(result).includes(TOKEN));
  const failing=fakeTelegram({sendOk:false});
  const bad=await telegram.sendTest(db,{actor:admin,at:AT},{},failing.impl);
  assert.equal(bad.ok,false);assert.equal(bad.results.main,'Failed 400');
});

test('Telegram unreachable gives a clear error and saves nothing',async()=>{
  const db:any={};
  await assert.rejects(telegram.save(db,{actor:admin,botToken:TOKEN,chatId:'-5544590298',at:AT},async()=>{throw new Error('ECONNRESET');}),(e:any)=>e.statusCode===502&&!e.message.includes(TOKEN));
  assert.equal(db.integrations?.telegram,undefined);
});

test('alerts use the saved settings; the API and page are wired for Admin only',()=>{
  const alerts=readFileSync(new URL('../src/server/srs-alerts.cjs',import.meta.url),'utf8');
  assert.match(alerts,/telegram\.send\(alert, telegram\.effectiveEnv\(db\)\)/);
  assert.match(api,/pathname === "\/api\/admin\/telegram"/);
  assert.match(api,/pathname === "\/api\/admin\/telegram\/test"/);
  assert.match(api,/telegram: \(\(\{ configured, enabled \}\) => \(\{ configured, enabled \}\)\)/);
  assert.match(html,/id="telegramSettingsCard"[^>]*hidden/);
  assert.match(html,/id="telegramBotToken" type="password" autocomplete="new-password"/);
  assert.match(app,/card\.hidden = currentWebUser\(\)\?\.role !== "Admin"/);
  assert.match(app,/token\.value = ""/);
});
