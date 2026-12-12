import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const requests=require('../src/server/pin-reset-request.cjs');

const at='2026-12-12T03:00:00.000Z';
const user={id:'EMP-1',code:'SCD101',name:'ทดสอบ',status:'Active'};

test('forgot PIN gives the phone a token that reads Pending, then Done after an Admin reset',()=>{
 const db:any={users:[user]};
 const first=requests.request(db,{user,at});
 assert.match(first.token,/^[A-Za-z0-9_-]{30,}$/);
 assert.deepEqual(requests.status(db,first.token),{status:'Pending'});
 // The raw token is never stored.
 assert.ok(!JSON.stringify(db).includes(first.token));
 // A second phone (or a second press) gets its own token on the same request.
 const second=requests.request(db,{user,at:'2026-12-12T03:01:00.000Z'});
 assert.notEqual(second.token,first.token);
 assert.equal(db.pinResetRequests.length,1);
 assert.equal(second.changed,true);
 requests.closeFor(db,'EMP-1','u_admin',at);
 assert.equal(requests.status(db,first.token).status,'Done');
 assert.equal(requests.status(db,second.token).status,'Done');
});

test('an unknown code still gets a token, and unknown or bad tokens read Pending',()=>{
 const db:any={users:[]};
 const result=requests.request(db,{user:null,at});
 assert.match(result.token,/^[A-Za-z0-9_-]{30,}$/);
 assert.equal(db.pinResetRequests,undefined);
 assert.deepEqual(requests.status(db,result.token),{status:'Pending'});
 assert.deepEqual(requests.status(db,'../../x'),{status:'Pending'});
 assert.deepEqual(requests.status(db,''),{status:'Pending'});
});

test('sign-in page follows its request and the Admin list sits first with a menu badge',()=>{
 const page=readFileSync(new URL('../src/app/attendance-auth/page.tsx',import.meta.url),'utf8');
 assert.match(page,/forgot-pin\/status\?token=/);
 assert.match(page,/รอแอดมินรีเซ็ตรหัส/);
 assert.match(page,/localStorage\.removeItem\(RESET_KEY\)/);
 const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
 assert.match(html,/id="staffPinBadge"/);
 assert.ok(html.indexOf('id="pinResetPanel"')<html.indexOf('id="staffAccessPanel"'));
 const server=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
 assert.match(server,/pathname === "\/api\/auth\/device\/forgot-pin\/status"/);
});
