/* eslint-disable @typescript-eslint/no-explicit-any */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
function grab(name:string){const start=src.indexOf(`function ${name}(`);let depth=0,i=src.indexOf('{',start);for(;i<src.length;i++){if(src[i]==='{')depth++;else if(src[i]==='}'&&--depth===0)break;}return src.slice(start,i+1);}

function load(answers:Array<{ok?:any;err?:any}>){
 const calls:any[]=[];
 const ctx:any={navigator:{geolocation:{getCurrentPosition(ok:any,bad:any,opts:any){calls.push(opts);const a=answers.shift()!;setTimeout(()=>a.ok?ok(a.ok):bad(a.err),0);}}}};
 vm.createContext(ctx);vm.runInContext(grab('attendancePosition')+'\n'+grab('attendanceGpsProblem')+'\nthis.attendancePosition=attendancePosition;this.attendanceGpsProblem=attendanceGpsProblem;',ctx);
 return {ctx,calls};
}
const fix={coords:{latitude:13.7,longitude:100.7,accuracy:40}};

test('GPS timeout falls back to Wi-Fi/cell location',async()=>{
 const {ctx,calls}=load([{err:{code:3,message:'Timeout expired'}},{ok:fix}]);
 const pos=await ctx.attendancePosition();
 assert.equal(pos.coords.latitude,13.7);assert.equal(calls.length,2);
 assert.equal(calls[0].enableHighAccuracy,true);assert.equal(calls[1].enableHighAccuracy,false);
});

test('permission denied stops at once with the permission message',async()=>{
 const {ctx,calls}=load([{err:{code:1}}]);
 await assert.rejects(ctx.attendancePosition(),(e:any)=>e.code===1);assert.equal(calls.length,1);
 assert.equal(ctx.attendanceGpsProblem({code:1}).kind,'permission');
});

test('no signal after both tries gives the signal message, not the permission one',async()=>{
 const {ctx}=load([{err:{code:3}},{err:{code:3}}]);
 const error=await ctx.attendancePosition().catch((e:any)=>e);
 const problem=ctx.attendanceGpsProblem(error);
 assert.equal(problem.kind,'signal');assert.match(problem.message,/จับสัญญาณตำแหน่งไม่ได้/);
});

test('check-in, refresh and tracking all use the fallback',()=>{
 for(const fn of ['setupAttendanceGps','refreshGpsForAtt','captureAttendanceTrackingPosition'])assert.match(grab(fn),/attendancePosition\((true)?\)/,fn);
 assert.doesNotMatch(src,/ยังไม่ได้รับพิกัด กรุณาเปิดสิทธิ์ GPS/);
});

test('check-in/out submit never reuses a stored reading, even on the fallback',async()=>{
 const {ctx,calls}=load([{err:{code:3}},{ok:fix}]);
 await ctx.attendancePosition(true);
 assert.deepEqual(calls.map((c:any)=>c.maximumAge),[0,0]);
 assert.match(grab('refreshGpsForAtt'),/attendancePosition\(true\)/);
});
