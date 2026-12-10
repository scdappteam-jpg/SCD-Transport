import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const web=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/mobile-screens.css',import.meta.url),'utf8');
const slice=(src:string,start:string,end:string)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));

// A fake canvas that records what was drawn.
function fakeDocument(){
  const drawn:{text:string[];rects:number[][];images:number[][]}={text:[],rects:[],images:[]};
  const ctx={drawImage:(_i:unknown,...a:number[])=>drawn.images.push(a),fillRect:(...a:number[])=>drawn.rects.push(a),fillText:(t:string)=>drawn.text.push(t),set fillStyle(_v:string){},set font(_v:string){},set textBaseline(_v:string){}};
  const canvas={width:0,height:0,getContext:()=>ctx};
  return {drawn,canvas,document:{createElement:()=>canvas}};
}

test('phone: an attached photo gets a strip below it with Bangkok time and who attached it',()=>{
  const {drawn,canvas,document}=fakeDocument();
  const code=slice(mobile,'function photoStampTime(','function fileToCompressedBase64(');
  const ctx=vm.createContext({document,Intl,Date,Math,currentUser:()=>({code:'SCD999',name:'ณลติกาญต์'})});
  vm.runInContext(code,ctx);
  vm.runInContext('stampedPhotoCanvas({width:2000,height:1000},0.5,new Date("2026-12-04T09:09:12Z"))',ctx);
  assert.equal(canvas.width,1000);assert.ok(canvas.height>500,'strip is added under the photo');
  assert.deepEqual(drawn.images[0],[0,0,1000,500],'the photo itself is not covered');
  assert.match(drawn.text[0],/^แนบรูป .*16:09:12 \(เวลาไทย\) · SCD999 ณลติกาญต์$/);
});

test('every phone and web upload path stamps photos; live-camera photos keep their own stamp',()=>{
  assert.match(mobile,/const meta = window\.LivePhoto\?\.uploadMeta\(file\);\s*const live = meta && meta\.captureSource \? meta : null;/,'uploadMeta returns {} for other photos, which must still be stamped');
  assert.match(mobile,/const gpsReady = live \? Promise\.resolve\(null\) : photoStampGps\(\);/);
  assert.match(mobile,/const out = canvas \|\| stampedPhotoCanvas\(img, scale, new Date, gps\);/);
  assert.match(mobile,/const b64 = \/\^image\\\/\/\.test\(f\.type\) \? \(await fileToCompressedBase64\(\{ files: \[ f \] \}, 1800, \.85\)\)\.base64/);
  assert.match(web,/const canvas = stampedPhotoCanvas\(img, Math\.min\(1, maxWidth \/ img\.width\)\);/);
  assert.match(web,/function stampedPhotoCanvas\(img, scale = 1, at = new Date\)/);
});

test('phone: the strip adds a GPS line, or says GPS is missing',()=>{
  const run=(gps:string)=>{
    const {drawn,canvas,document}=fakeDocument();
    const code=slice(mobile,'function photoStampTime(','function fileToCompressedBase64(');
    const ctx=vm.createContext({document,Intl,Date,Math,Number,navigator:{},currentUser:()=>({code:'SCD999',name:'x'})});
    vm.runInContext(code,ctx);
    vm.runInContext(`stampedPhotoCanvas({width:2000,height:1000},0.5,new Date("2026-12-04T09:09:12Z"),${gps})`,ctx);
    return {drawn,canvas};
  };
  const withGps=run('{lat:13.6900123,lon:100.7501234,accuracy:8.4}');
  assert.equal(withGps.drawn.text.length,2);
  assert.match(withGps.drawn.text[0],/16:09:12 \(เวลาไทย\) · SCD999/);
  assert.equal(withGps.drawn.text[1],'GPS 13.69001, 100.75012 (±8 ม.)');
  assert.equal(run('null').drawn.text[1],'GPS: ไม่มี');
  assert.ok(withGps.canvas.height>run('undefined').canvas.height,'two lines need a taller strip');
});

test('count-correction photos get the same strip',()=>{
  const rc=readFileSync(new URL('../public/legacy/receipt-correction-ui.js',import.meta.url),'utf8');
  assert.match(rc,/const gps = typeof window\.photoStampGps === "function" \? await window\.photoStampGps\(\) : undefined;\s*canvas = window\.stampedPhotoCanvas\(img, scale, new Date\(\), gps\);/);
});

test('the check-in selfie is a small thumbnail that opens full size',()=>{
  assert.match(css,/\.att-thumb\{width:84px;height:112px;/);
  assert.match(mobile,/thumb\.onclick = \(\) => showAttPhotoFull\(thumb\.src\);/);
  assert.match(readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8'),/mobile-screens\.css\?v=20261204-absence/);
});
