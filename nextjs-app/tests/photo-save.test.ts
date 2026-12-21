import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
const src=read('../public/legacy/photo-save.js');

function load(apiImpl:(...a:unknown[])=>Promise<unknown>){
  const timers:(()=>void)[]=[];
  const ctx={document:{querySelector:()=>null},navigator:{},URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},
    setTimeout:(fn:()=>void)=>{timers.push(fn);return timers.length},clearTimeout(){},api:apiImpl} as unknown as Ctx;
  ctx.window=ctx;
  vm.runInNewContext(src,ctx);
  return {ctx,timers,PS:ctx.PhotoSave};
}
type PS={taken(f:{name:string}):void,sending(f:{name:string}):void,pending():number};
type Ctx=Record<string,unknown>&{api:(...a:unknown[])=>Promise<unknown>,PhotoSave:PS};
const photo=(name:string)=>({name});

test('photos are offered only after the request that carried them succeeds', async()=>{
  const {ctx,PS}=load(async()=>({ok:true}));
  PS.taken(photo('a.jpg')); PS.taken(photo('b.jpg')); PS.taken(photo('c.jpg'));
  assert.equal(PS.pending(),0,'taking photos alone asks nothing');
  PS.sending(photo('a.jpg')); PS.sending(photo('b.jpg'));
  await ctx.api('/api/step',{});
  assert.equal(PS.pending(),2,'the two sent photos wait for one question');
  PS.sending(photo('c.jpg')); await ctx.api('/api/next',{});
  assert.equal(PS.pending(),3,'a following step adds to the same question until it is shown');
  await ctx.api('/api/ping',{});
  assert.equal(PS.pending(),3,'a request without photos changes nothing');
});

test('a failed request keeps its photos for the retry', async()=>{
  let fail=true;
  const {ctx,PS}=load(async()=>{ if(fail) throw new Error('offline'); return {}; });
  PS.taken(photo('x.jpg')); PS.sending(photo('x.jpg'));
  await assert.rejects(ctx.api('/api/step',{}));
  assert.equal(PS.pending(),0);
  fail=false; PS.sending(photo('x.jpg')); await ctx.api('/api/step',{});
  assert.equal(PS.pending(),1);
});

test('photos not taken with the work camera (selfies, gallery) are never offered', async()=>{
  const {ctx,PS}=load(async()=>({}));
  PS.sending(photo('selfie.jpg')); await ctx.api('/api/attendance/check-in',{});
  assert.equal(PS.pending(),0);
  const live=read('../public/legacy/live-photo.js');
  assert.match(live,/if \(\(options\.facing \|\| "environment"\) !== "user"\) window\.PhotoSave\?\.taken\(file\)/);
  assert.match(live,/await captureAndOffer\(\{ title: label \}\)/,'camera buttons on forms go through the offer too');
  assert.match(live,/window\.LivePhoto = \{ capture: captureAndOffer,/);
});

test('the phone page loads the save question after the app scripts', ()=>{
  const html=read('../public/legacy/mobile.html');
  assert.ok(html.indexOf('photo-save.js')>html.indexOf('mobile.js?v'),'loads after api() exists');
  assert.match(src,/บันทึกรูปของขั้นนี้ลงเครื่องไหม\?/);
  assert.match(src,/navigator\.share\(\{ files \}\)/);
});
