import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const osm=require('../public/legacy/osm-map.js');
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
const app=read('../public/legacy/app.js'), mobile=read('../public/legacy/mobile.js');
const index=read('../public/legacy/index.html'), mobileHtml=read('../public/legacy/mobile.html');

test('open-map links point to OpenStreetMap',()=>{
    assert.equal(osm.url(13.69,100.75),'https://www.openstreetmap.org/?mlat=13.69&mlon=100.75#map=17/13.69/100.75');
    assert.match(osm.TILE_URL,/^https:\/\/tile\.openstreetmap\.org\//);
});

test('no Google Maps links remain in the legacy pages',()=>{
    for (const src of [app,mobile,index,mobileHtml]) assert.ok(!/maps\.google|google\.com\/maps/.test(src));
    assert.match(app,/function mapLinkUrl\(lat, lon\)/);
    assert.match(mobile,/function mapLinkUrl\(lat, lon\)/);
});

test('show() reports false without Leaflet so pages keep the old view',()=>{
    assert.equal(osm.available(),false);
    assert.equal(osm.show({},{points:[{lat:13.7,lon:100.7}]}),false);
});

test('Leaflet is self-hosted and loaded before osm-map.js and the page scripts',()=>{
    for (const f of ['leaflet.js','leaflet.css','LICENSE','images/marker-icon.png']) assert.ok(existsSync(new URL(`../public/legacy/vendor/leaflet-1.9.4/${f}`,import.meta.url)),f);
    for (const [html,page] of [[index,'src="app.js'],[mobileHtml,'src="mobile.js']]) {
        const l=html.indexOf('vendor/leaflet-1.9.4/leaflet.js'), o=html.indexOf('osm-map.js'), p=html.indexOf(page);
        assert.ok(l>0&&l<o&&o<p);
        assert.match(html,/vendor\/leaflet-1\.9\.4\/leaflet\.css/);
    }
});

test('all four maps draw on OpenStreetMap with a fallback',()=>{
    assert.equal((app.match(/window\.OsmMap\?\.show\(map,/g)||[]).length,2); // dashboard, fleet
    assert.match(app,/osm\.show\(map, \{ points: points\.map/); // attendance operations map
    assert.match(mobile,/window\.OsmMap\?\.show\(map,/);
    assert.equal((app.match(/window\.OsmMap\?\.clear\(map\)/g)||[]).length,3);
});

test('service worker leaves map tiles to the network',()=>{
    assert.match(read('../public/legacy/sw.js'),/origin !== self\.location\.origin\) return;/);
});
