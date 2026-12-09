import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');

test('the web zone picker has a route that lists warehouse zones by name',()=>{
  // The phone check-in no longer asks for a zone.
  assert.ok(!mobile.includes('api("/api/warehouse/zones")'));
  assert.ok(app.includes('api("/api/warehouse/zones", null, "GET")'));
  const start=api.indexOf('pathname === "/api/warehouse/zones")');
  assert.ok(start>0,'route exists');
  // mobile api() posts by default, the web sends GET
  assert.match(api.slice(start-80,start),/req\.method === "GET" \|\| req\.method === "POST"/);
  const body=api.slice(start,api.indexOf('return sendJson',start)+80);
  assert.match(body,/warehouseMap\?\.zones/);
  assert.match(body,/zones \}\)/);
});
