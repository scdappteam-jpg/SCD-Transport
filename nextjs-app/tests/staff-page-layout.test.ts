import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/styles.css',import.meta.url),'utf8');
const start=app.indexOf('function staffListVisible(');
const visible=vm.runInNewContext(`${app.slice(start,app.indexOf('\nfunction ',start+10))};staffListVisible`);
const people=[
 {code:'SCD101',name:'สมชาย ใจดี',nickname:'ชาย',department:'WH3',position:'พนักงานคลัง',phone:'0811111111'},
 {code:'SCD102',name:'สมหญิง รักงาน',nickname:'หญิง',department:'CS',position:'เจ้าหน้าที่ CS',phone:'0822222222'},
 {code:'SCD203',name:'วิชัย ขับดี',nickname:'',department:'Transport',position:'คนขับรถ',phone:'0833333333'},
];
const codes=(list:{code:string}[])=>[...list.map(p=>p.code)];

test('the staff list can be searched by name, code, nickname, position or phone and narrowed by department',()=>{
 assert.deepEqual(codes(visible(people,'All','สมหญิง')),['SCD102']);
 assert.deepEqual(codes(visible(people,'All','scd2')),['SCD203']);
 assert.deepEqual(codes(visible(people,'All','ชาย')),['SCD101']);
 assert.deepEqual(codes(visible(people,'All','คนขับ')),['SCD203']);
 assert.deepEqual(codes(visible(people,'All','0822')),['SCD102']);
 assert.deepEqual(codes(visible(people,'WH3','')),['SCD101']);
 assert.equal(visible(people,'CS','วิชัย').length,0);
 assert.equal(visible(people,'All','').length,3);
});

test('the staff page shows one section at a time and the list in pages',()=>{
 for (const pane of ['access','device','spoof','list']) assert.match(html,new RegExp(`data-staff-pane="${pane}"`));
 for (const tab of ['list','access','device','spoof']) assert.match(html,new RegExp(`data-staff-tab="${tab}"`));
 assert.match(app,/const STAFF_PAGE_SIZE = 25;/);
 assert.match(html,/id="staffPager"/);
 assert.match(app,/data-device-more/);
});

test('phones: wide parts shrink or scroll inside their own box instead of being cut off',()=>{
 assert.match(css,/\.page :is\(div,section,article\):has\(> table\):not\(\.table-wrap\)\{overflow-x:auto/);
 assert.match(css,/\.page \.metric-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
 assert.match(css,/#view-staff #staffTable tr,#view-staff \.staff-access-panel tbody tr\{display:flex;flex-wrap:wrap/);
});

test('staff list reads like the HR sheet: ตำแหน่ง (system role) > แผนก > ตำแหน่งย่อย', () => {
 const list=[
  {code:'SCD1',name:'ก',roleTitle:'Terminal',department:'โหลด TG',position:'ทีมชั่ง A'},
  {code:'SCD2',name:'ข',roleTitle:'Terminal',department:'โหลด INTER',position:'ทีมโหลด 1'},
  {code:'SCD3',name:'ค',roleTitle:'หัวหน้าคลัง WH3',department:'WH (คลังสินค้า)',position:'หัวหน้างาน A'},
 ];
 assert.deepEqual(codes(visible(list,'All','','Terminal')),['SCD1','SCD2']);
 assert.deepEqual(codes(visible(list,'โหลด TG','','Terminal')),['SCD1']);
 assert.deepEqual(codes(visible(list,'All','หัวหน้าคลัง','All')),['SCD3'], 'search finds the role title');
 assert.match(html,/<th>ตำแหน่ง<\/th><th>แผนก<\/th><th>ตำแหน่งย่อย<\/th>/);
 assert.match(html,/id="staffTitleFilter"/);
 assert.match(app,/roleTitle: staffRoleTitle\(person\)/);
 assert.match(app,/a\.roleOrder - b\.roleOrder \|\| a\.roleTitle\.localeCompare\(b\.roleTitle, "th"\) \|\| a\.department\.localeCompare/);
 const viewer=readFileSync(new URL('../src/server/people-viewer.cjs',import.meta.url),'utf8');
 assert.match(viewer,/role: cleanText\(user\.role, 40\),/);
});
