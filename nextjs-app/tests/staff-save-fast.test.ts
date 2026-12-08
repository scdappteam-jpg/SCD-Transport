import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');

test('saving one staff member returns only that account, not every job and user',()=>{
 const start=api.indexOf('pathname === "/api/users/upsert"'),end=api.indexOf('pathname === "/api/alerts/dismiss"');
 const route=api.slice(start,end);
 assert.match(route,/return sendJson\(res, 200, \{ ok: true, user: publicUser\(user\) \}\);/);
 assert.doesNotMatch(route,/buildDashboard\(db\)/);assert.doesNotMatch(route,/publicUsers\(db\)/);
});

test('staff editor puts the saved account into the list in place',()=>{
 const start=app.indexOf('const data = await api("/api/users/upsert"'),block=app.slice(start,start+1600);
 assert.match(block,/users\.map\(user => user\.id === data\.user\.id \? data\.user : user\)/);
 assert.doesNotMatch(block,/state\.dashboard = data\.dashboard/);
});
