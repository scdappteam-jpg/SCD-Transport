import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const fn=(name:string)=>front.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`,'m'))![0];

test('open-job form is split into four steps with Back / Next',()=>{
    for (const n of [1,2,3,4]) assert.match(html,new RegExp(`data-admin-step="${n}"`));
    for (const id of ['adminSteps','adminStepBack','adminStepNext']) assert.match(html,new RegExp(`id="${id}"`));
    const at=(id:string)=>html.indexOf(`id="${id}"`), step=(n:number)=>html.indexOf(`data-admin-step="${n}"`);
    assert.ok(step(1)<at('adminHouse')&&at('adminHouse')<step(2)&&step(2)<at('adminPieceCount')&&at('adminPieceCount')<step(3));
    assert.ok(step(3)<at('adminDriverName')&&at('adminDriverName')<step(4)&&step(4)<at('adminFlightNo')&&at('createJobBtn')>step(4));
});

test('Next stops at a step that is missing House, customer, date or driver',()=>{
    const values:Record<string,string>={adminHouse:'',adminCustomer:'c1',adminPickupDate:'',adminDriverName:''};
    const c=vm.createContext({$:(s:string)=>({value:values[s.slice(1)]??''})});
    vm.runInContext(fn('adminStepProblem'),c);
    const p=(n:number)=>vm.runInContext(`adminStepProblem(${n})`,c) as string;
    assert.match(p(1),/House/); values.adminHouse='H-1'; assert.equal(p(1),'');
    assert.equal(p(2),'');
    assert.match(p(3),/วันที่/); values.adminPickupDate='2026-12-02'; assert.match(p(3),/คนขับ/); values.adminDriverName='A'; assert.equal(p(3),'');
});
