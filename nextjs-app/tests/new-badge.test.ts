import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
type Win={scdNewItems:(list:string,ids:string[])=>(id:string)=>boolean;scdNewBadge:string};
const src=readFileSync(new URL('../public/legacy/new-badge.js',import.meta.url),'utf8');
// One browser = one storage; one page load = one run of the script.
function browser(){
  const store:Record<string,string>={};
  const localStorage={getItem:(k:string)=>store[k]??null,setItem:(k:string,v:string)=>{store[k]=v;}};
  return ()=>{const window={} as Win;vm.runInNewContext(src,{window,localStorage,JSON});return window;};
}

test('first visit marks nothing; a request that arrives later is NEW until the next visit',()=>{
  const open=browser();
  let w=open();
  let isNew=w.scdNewItems('hr:u1',['leave:1','ot:2']);
  assert.equal(isNew('leave:1'),false,'the first visit only records what is already there');
  isNew=w.scdNewItems('hr:u1',['leave:1','ot:2','leave:3']);
  assert.equal(isNew('leave:3'),true,'arrived while the page was open');
  isNew=w.scdNewItems('hr:u1',['leave:1','ot:2','leave:3']);
  assert.equal(isNew('leave:3'),true,'stays NEW through a refresh on the same visit');
  w=open();
  isNew=w.scdNewItems('hr:u1',['leave:1','ot:2','leave:3','ot:4']);
  assert.equal(isNew('leave:3'),false,'seen on the previous visit');
  assert.equal(isNew('ot:4'),true);
  assert.match(w.scdNewBadge,/>NEW</);
});

test('each user and each queue is tracked on its own',()=>{
  const open=browser();
  const w=open();
  w.scdNewItems('cs:u1',['F1']);w.scdNewItems('cs:u2',[]);
  assert.equal(w.scdNewItems('cs:u2',['F1'])('F1'),true,'another user on the same browser has not seen it');
  assert.equal(w.scdNewItems('hr:u1',['F1'])('F1'),false,'first visit of the HR queue');
});

test('the CS queue, HR web and HR phone lists use it',()=>{
  const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
  const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
  assert.match(app,/isNewCs\(j\.houseNumber\) \? window\.scdNewBadge/);
  assert.match(app,/window\.scdNewItems\("cs:" \+ newBadgeViewer\(\), \(_csQueueData \|\| \[\]\)\.map/);
  assert.match(app,/isNewHr\(req\.kind \+ ":" \+ req\.id\) \? window\.scdNewBadge/);
  assert.match(mobile,/isNew\(r\.kind \+ ":" \+ r\.id\) \? window\.scdNewBadge/);
  for(const page of ['index.html','mobile.html'])assert.match(readFileSync(new URL('../public/legacy/'+page,import.meta.url),'utf8'),/<script src="new-badge\.js\?v=20261204"><\/script>/);
});
