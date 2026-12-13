import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/styles.css',import.meta.url),'utf8');
const start=app.indexOf('function contactsVisible(');
const visible=vm.runInNewContext(`${app.slice(start,app.indexOf('\nfunction ',start+10))};contactsVisible`);
const contacts=[
 {category:'Airline',organization:'Thai Airways Cargo',name:'Desk',phone:'02-111-1111',airlineCode:'TG'},
 {category:'Agent',organization:'ABC Logistics',name:'คุณเอ',role:'Sales',email:'a@abc.example'},
 {category:'Terminal',organization:'BFS',name:'Shift lead',terminal:'BFS',phone:'02-222-2222'},
];
const orgs=(list:{organization:string}[])=>[...list.map(c=>c.organization)];

test('contacts: every typed word must match, and the category narrows the list',()=>{
 assert.deepEqual(orgs(visible(contacts,'tg cargo')),['Thai Airways Cargo']);
 assert.deepEqual(orgs(visible(contacts,'คุณเอ')),['ABC Logistics']);
 assert.deepEqual(orgs(visible(contacts,'','Terminal')),['BFS']);
 assert.equal(visible(contacts,'tg','Agent').length,0);
 assert.equal(visible(contacts,'').length,3);
});

test('contacts show 30 a page with a pager; HR sections are tabs',()=>{
 assert.match(app,/const CONTACTS_PAGE_SIZE = 30;/);
 assert.match(html,/id="contactsPager"/);
 for (const tab of ['requests','report','absence','setup']) assert.match(html,new RegExp(`data-hr-tab="${tab}"`));
 assert.match(app,/new MutationObserver\(applyHrTab\)\.observe\(view, \{ childList: true \}\)/);
});

test('the HR report table scrolls inside its own box with a fixed header',()=>{
 assert.match(css,/\.hr-rep-tblwrap\{max-height:min\(70vh,640px\);overflow:auto/);
 assert.match(css,/\.hr-rep-tblwrap thead th\{position:sticky;top:0/);
});

test('HR tabs stay hidden on phones and shift labels are shown once',()=>{
 assert.match(css,/#view-hr>\.staff-pane-off\{display:none!important\}/);
 assert.match(app,/const HR_SHIFT_EDITOR_HEAD = /);
 assert.match(app,/if \(!\$\("\.hr-shift-head"\)\) \$\("#hrShiftRows"\)\?\.insertAdjacentHTML\("beforebegin", HR_SHIFT_EDITOR_HEAD\)/);
});

test('HR lists show 5 items and a show-all button on phones and shifts use two lines',()=>{
 assert.match(css,/#hrApprovalQueue:not\(\.hr-list-all\)>article:nth-of-type\(n\+6\)/);
 assert.match(app,/hrListMore\("hrNotificationList"\)/);
 assert.match(css,/\.hr-shift-editor \.hr-shift-row\{grid-template-columns:1fr 1fr auto!important/);
});
