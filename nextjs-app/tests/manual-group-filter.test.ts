import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/styles.css',import.meta.url),'utf8');
const start=app.indexOf('function wizardPickVisibleJobs(');
const pick=vm.runInNewContext(`${app.slice(start,app.indexOf('\nfunction ',start+10))};wizardPickVisibleJobs`);
const jobs=[
 {houseNumber:'4840815787',customerName:'TEAM PRECISION PUBLIC COMPANY',flightNo:'JL708/09'},
 {houseNumber:'4840816150',customerName:'QMB CO., LTD',flightNo:'JL708/09'},
 {houseNumber:'4840814263',customerName:'CELESTICA (THAILAND) LIMITED',flightNo:'BR6004/30'},
];
const houses=(list:{houseNumber:string}[])=>[...list.map(j=>j.houseNumber)];

test('typing part of a customer name, House or Flight narrows the list (any case, several words)',()=>{
 assert.deepEqual(houses(pick(jobs,'celes')),['4840814263']);
 assert.deepEqual(houses(pick(jobs,'jl708')),['4840815787','4840816150']);
 assert.deepEqual(houses(pick(jobs,'qmb jl708')),['4840816150']);
 assert.deepEqual(houses(pick(jobs,'6150')),['4840816150']);
 assert.equal(pick(jobs,'').length,3);
});

test('the company list and the typed text combine',()=>{
 assert.deepEqual(houses(pick(jobs,'','QMB CO., LTD')),['4840816150']);
 assert.equal(pick(jobs,'celes','QMB CO., LTD').length,0);
});

test('with a filter on, select/clear only touch the rows on screen',()=>{
 assert.match(app,/g\.selectedHouses = action === "all" \? \[ \.\.\.kept, \.\.\.shown \] : kept;/);
});

test('the Back/Next bar stays on screen in the grouping window',()=>{
 assert.match(css,/\.auto-group-modal>\.modal-actions\{position:sticky;bottom:0/);
 assert.match(css,/\.auto-group-modal>\.group-wizard-body\{flex:1 1 auto;min-height:0/);
});
