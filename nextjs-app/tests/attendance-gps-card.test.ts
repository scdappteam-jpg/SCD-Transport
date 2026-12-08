import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('function updateAttStats()'),src.indexOf('\n}\n',src.indexOf('function updateAttStats()'))+3);

test('GPS card counts people sharing a live position out of people on duty, not map points',()=>{
 const out:Record<string,unknown>={};
 const live={liveLocation:true},staff=[
  ...Array.from({length:18},(_,i)=>({userId:`on${i}`,...live})),
  {userId:'onNoGps'},{userId:'onNoGps2'},
  ...Array.from({length:5},(_,i)=>({userId:`out${i}`,checkOutTime:'x',...live}))];
 const ctx={attDash:{staff,allUsers:[],taskGroups:[]},hasAttPoint:(r:{liveLocation?:boolean},kind:string)=>kind==='live'?Boolean(r.liveLocation):true,setText:(id:string,v:unknown)=>{out[id]=v;}};
 vm.createContext(ctx);vm.runInContext(fn+'\nupdateAttStats();',ctx);
 assert.equal(out.statOnDuty,20);assert.equal(out.statGpsPoints,'18/20');
 assert.match(src,/แชร์ตำแหน่งอยู่ \/ คนเข้างาน/);
});
