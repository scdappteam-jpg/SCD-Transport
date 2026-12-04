import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');

test('every legacy login page loads the eye button for PIN boxes',()=>{
  for(const page of ['index.html','mobile.html','people-directory.html'])assert.match(read('../public/legacy/'+page),/pin-eye\.js\?v=20261204/,page);
  const js=read('../public/legacy/pin-eye.js');
  assert.match(js,/input\.type = input\.type === 'password' \? 'text' : 'password';/);
  assert.match(js,/querySelectorAll\('input\[type="password"\]'\)/);
  assert.match(js,/new MutationObserver/,'forms drawn later get it too');
});

test('the QR check-in login page has the eye button on all three PIN boxes',()=>{
  const page=read('../src/app/attendance-auth/page.tsx');
  assert.equal((page.match(/type=\{showPin\?"text":"password"\}/g)||[]).length,3);
  assert.equal((page.match(/<PinEye shown=\{showPin\}/g)||[]).length,3);
  assert.ok(!page.includes('type="password"'));
});
