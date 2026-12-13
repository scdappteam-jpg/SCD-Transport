import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const start=app.indexOf('function staffCheckinSummary(');
const summary=vm.runInNewContext(`${app.slice(start,app.indexOf('\nfunction ',start+10))};staffCheckinSummary`);

test('check-in summary counts each person once and splits working from checked out',()=>{
 const s=summary([
  {userId:'SCD001',checkInTime:'08:00'},
  {userId:'SCD002',checkInTime:'08:10',checkOutTime:'12:00'},
  {userId:'SCD002',checkInTime:'13:00'},
  {userId:'SCD003',checkInTime:'09:00',checkOutTime:'18:00'},
  {checkInTime:'09:00'}
 ],1);
 assert.deepEqual([...s.ids].sort(),['SCD001','SCD002','SCD003']);
 assert.deepEqual([...s.onDuty].sort(),['SCD001','SCD002']);
});

test('the staff page shows today\'s check-ins instead of the job KPI average',()=>{
 assert.doesNotMatch(html,/staffAvgKpi|Avg Performance/);
 assert.match(html,/<strong id="staffCheckedIn">/);
 assert.match(app,/api\("\/api\/attendance\/today", null, "GET"\)/);
 assert.doesNotMatch(app,/<small>KPI<\/small>/);
 assert.match(app,/<small>ลงเวลาวันนี้<\/small>/);
});
