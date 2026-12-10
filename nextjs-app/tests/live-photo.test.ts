import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const livePhoto=require('../src/server/live-photo.cjs');
const { route, valid, fixture, image }=require('./helpers/pickup-flow-fixture.cjs');
const mobile=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');
const cam=readFileSync(new URL('../public/legacy/live-photo.js',import.meta.url),'utf8');
type Photo={base64:string,mimeType:string,captureSource?:string,capturedAt?:string};
const ago=(min:number)=>new Date(Date.now()-min*60e3).toISOString();
const shot=(min=0):Photo=>({...image,captureSource:'live-camera',capturedAt:ago(min)});
const gallery=():Photo=>({...image});

test('policy: gallery files, missing time and stale photos are refused; fresh live photos pass',()=>{
    assert.doesNotThrow(()=>livePhoto.check([shot(1)],'รูปสินค้า'));
    assert.throws(()=>livePhoto.check([gallery()],'รูปสินค้า'),/ห้ามแนบรูปจากคลังภาพ/);
    assert.throws(()=>livePhoto.check([{...image,captureSource:'live-camera'}],'รูปสินค้า'),/ไม่มีเวลาถ่าย/);
    assert.throws(()=>livePhoto.check([shot(11)],'รูปถึงจุดรับ'),/นานเกิน 10 นาที/);
    assert.doesNotThrow(()=>livePhoto.check([shot(25)],'รูปสินค้า',{maxAgeMinutes:30}));
    assert.throws(()=>livePhoto.check([shot(-10)],'รูป'),/เวลาใน/);
    assert.throws(()=>livePhoto.check([],'รูปสินค้า'),/ต้องถ่าย/);
});

test('policy: an offline-queued request is judged by when the driver pressed the button',()=>{
    const pressed=ago(120);
    const photo={...image,captureSource:'live-camera',capturedAt:ago(121)};
    assert.doesNotThrow(()=>livePhoto.check([photo],'รูปถึง WH3',{payload:{actionAt:pressed}}));
    assert.throws(()=>livePhoto.check([photo],'รูปถึง WH3',{payload:{actionAt:ago(60*25)}}),/นานเกิน/,'actionAt older than 24h falls back to now');
    assert.equal(livePhoto.enabled({}),true);
    assert.equal(livePhoto.enabled({operationalReadiness:{livePhotos:{enabled:false}}}),false);
});

test('API: check-in needs a live arrival photo',async()=>{
    const d=fixture();
    assert.equal((await route(d,'route-start')).status,200);
    const none=await route(d,'checkin',{arrivalPhoto:null});
    assert.equal(none.status,422);assert.equal(none.body.code,'LIVE_PHOTO_REQUIRED');
    assert.equal((await route(d,'checkin',{arrivalPhoto:gallery()})).status,422);
    const ok=await route(d,'checkin',{arrivalPhoto:shot(0)});
    assert.equal(ok.status,200);
    assert.ok(d.attachments.some((a:{fileType:string})=>a.fileType==='PickupArrivalPhoto'));
});

test('API: completing a pickup refuses gallery or stale step-3 photos',async()=>{
    const d=fixture();
    for(const step of ['route-start','checkin'])assert.equal((await route(d,step)).status,200);
    assert.equal((await route(d,'load',valid())).status,200);
    for(const key of ['productImages','cargoImages','doorClosedImages']){
        const before=structuredClone(d.jobs);
        assert.equal((await route(d,'complete',{...valid(),[key]:[{...image,captureSource:'file'}]})).status,422,key);
        assert.equal((await route(d,'complete',{...valid(),[key]:[shot(31)]})).status,422,key+' stale');
        assert.deepEqual(d.jobs,before,'no change on refusal');
    }
    assert.equal((await route(d,'complete',valid())).status,200);
});

test('mobile: in-app camera only, wired to check-in, WH3 arrival and step-3 photos',()=>{
    assert.match(cam,/getUserMedia/);
    assert.doesNotMatch(cam,/type\s*=\s*["']file["']/,'no file picker inside the camera');
    assert.match(cam,/captureSource: "live-camera"/);
    assert.equal((mobile.match(/livePhotoUpload\("ถึง WH3/g)||[]).length,2,'both WH3 arrival buttons take a photo');
    assert.match(mobile,/livePhotoUpload\("ถึงจุดรับสินค้า/);
    assert.match(mobile,/\[ "productImages", "รูปสินค้า" \], \[ "cargoImages"/);
    assert.match(mobile,/const meta = window\.LivePhoto\?\.uploadMeta\(file\);\s*const live = meta && meta\.captureSource \? meta : null;/); assert.match(mobile,/\.\.\.\(live \|\| \{\}\)/);
    assert.ok(html.indexOf('live-photo.js')>0&&html.indexOf('live-photo.js')<html.indexOf('src="mobile.js'));
});
