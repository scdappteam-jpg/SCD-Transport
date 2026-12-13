import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');

test('the insight rows sit under the KPIs in the main summary card, not in the side column',()=>{
 const main=html.slice(html.indexOf('class="exec-summary-main"'),html.indexOf('class="exec-summary-side"'));
 assert.match(main,/id="execInsightList"/);
 assert.match(main,/<span>งานเสี่ยง<\/span>\s*<strong id="execRiskJobs">/);
});

test('the system-wide strip says it counts the whole system and uses the same CS wording',()=>{
 const start=app.indexOf('function renderProcessControlStrip() {');const strip=app.slice(start,app.indexOf('\nfunction ',start+10));
 assert.match(strip,/นับ<strong>ทั้งระบบ<\/strong>/);
 assert.match(strip,/th: "รอ CS ยืนยัน",\s*en: "Pending CS"/);
});

test('dashboard dates use one day/month/year format in ค.ศ.',()=>{
 const src=app.slice(app.indexOf('function formatDashDate('),app.indexOf('function formatBangkok('));
 const formatDashDate=vm.runInNewContext(`${src};formatDashDate`);
 assert.equal(formatDashDate('2026-11-13'),'13/11/2026');
 assert.equal(formatDashDate('2026-12-10T08:00:00Z',true),'10/12/2026 15:00');
 assert.equal(formatDashDate(''),'');
 assert.match(app,/<b>\$\{safeHtml\(formatDashDate\(job\.effectiveAirportDueAt, true\)\)\}<\/b>/);
});

test('flights whose airport time has passed are split from the ones still ahead',()=>{
 const start=app.indexOf('function splitFlightRisks(');
 const src=app.slice(start,app.indexOf('\nfunction ',start+10));
 const split=vm.runInNewContext(`${src};splitFlightRisks`);
 const now=Date.parse('2026-12-13T05:00:00Z');
 const r=split([
  {houseNumber:'A',effectiveAirportDueAt:'2026-12-11T05:00:00Z'},
  {houseNumber:'B',effectiveAirportDueAt:'2026-12-13T09:00:00Z'},
  {houseNumber:'C',effectiveAirportDueAt:'2026-12-12T05:00:00Z'},
  {houseNumber:'D',effectiveAirportDueAt:'2026-12-13T06:00:00Z'},
 ],now);
 assert.deepEqual([...r.upcoming.map((j:{houseNumber:string})=>j.houseNumber)],['D','B']);
 assert.deepEqual([...r.overdue.map((j:{houseNumber:string})=>j.houseNumber)],['C','A']);
 assert.match(app,/<details class="flight-risk-overdue">/);
});
