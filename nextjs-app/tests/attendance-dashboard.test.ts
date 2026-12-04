import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/system-ui.css',import.meta.url),'utf8');
const slice=(start:string,end:string)=>web.slice(web.indexOf(start),web.indexOf(end,web.indexOf(start)));

test('no check-out yet, or a 0,0 position, is not drawn as an end point',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(slice('function attNumber(','function attPoint('),ctx);
  const has=(r:object,t:string)=>vm.runInContext(`hasAttPoint(${JSON.stringify(r)},${JSON.stringify(t)})`,ctx);
  assert.equal(has({checkInLat:13.7,checkInLon:100.75,checkOutLat:null,checkOutLon:null},'out'),false);
  assert.equal(has({checkOutTime:'t',checkOutLat:0,checkOutLon:0},'out'),false);
  assert.equal(has({checkOutTime:'t',checkOutLat:13.7,checkOutLon:100.75},'out'),true);
  assert.equal(has({checkInLat:13.7,checkInLon:100.75},'in'),true);
});

test('"not arrived" counts open staff accounts without a check-in today; SIT, closed, Admin and customers are left out',()=>{
  assert.match(web,/attDash\.allUsers = \(dashRes\.users \|\| \[\]\)\.filter\(u => !\[ "Inactive", "Resigned" \]\.includes\(u\.status\) && !\[ "Admin", "Executive", "EI_Customer", "Terminal" \]\.includes\(u\.role\) && !\/\^SIT\/i\.test/);
  assert.match(web,/const absent = attDash\.allUsers\.filter\(u => !present\.has\(u\.id\)\)\.length;/);
});

test('a selfie in a map marker stays inside the marker circle',()=>{
  assert.match(css,/\.att-map-marker span img\{width:100%!important;height:100%!important;max-width:100%!important/);
});
