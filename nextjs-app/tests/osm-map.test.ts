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
    assert.equal((app.match(/window\.OsmMap\?\.show\(map,/g)||[]).length,5); // dashboard + fleet, and 3 empty states
    assert.match(app,/osm\.show\(map, \{ points: points\.map/); // attendance operations map
    assert.match(mobile,/window\.OsmMap\?\.show\(map,/);
    // empty states keep the street map and put the message on top
    assert.equal((app.match(/window\.OsmMap\?\.show\(map, \{ (?:areas, )?overlayHtml: emptyHtml, overlayCenter: true \}\)\) map\.innerHTML = emptyHtml;/g)||[]).length,3); // the attendance map also draws the work area
    assert.match(mobile,/window\.OsmMap\?\.show\(map, \{ overlayHtml: emptyHtml, overlayCenter: true \}\)\) map\.innerHTML = emptyHtml;/);
    assert.ok(!/OsmMap\?\.clear\(map\)/.test(app+mobile));
});

test('service worker leaves map tiles to the network',()=>{
    assert.match(read('../public/legacy/sw.js'),/origin !== self\.location\.origin\) return;/);
});

test('map tile provider is configurable on the server, OSM by default',()=>{
    const tiles=require('../src/server/map-tiles.cjs');
    assert.deepEqual(tiles.config({}),{url:tiles.OSM_URL,attribution:tiles.OSM_ATTRIBUTION,maxZoom:19,provider:'osm'});
    const key='https://api.example.com/tiles/{z}/{x}/{y}.png?key=abc';
    assert.deepEqual(tiles.config({MAP_TILE_URL:key,MAP_TILE_ATTRIBUTION:'© Example <b>',MAP_TILE_MAX_ZOOM:'20'}),{url:key,attribution:'© Example b',maxZoom:20,provider:'custom'});
    // bad values fall back to OSM instead of a broken map
    for (const bad of ['http://x.com/{z}/{x}/{y}.png','https://x.com/tiles.png','https://x.com/{z}/{x}/{y}.png" onload="x','javascript:alert(1)'])
        assert.equal(tiles.config({MAP_TILE_URL:bad}).provider,'osm',bad);
    assert.equal(tiles.config({MAP_TILE_URL:key,MAP_TILE_MAX_ZOOM:'40'}).maxZoom,19);
    const js=tiles.script({MAP_TILE_URL:key,MAP_TILE_ATTRIBUTION:'</script>'});
    assert.ok(!js.includes('</script>'));
    const sandbox:{SCD_MAP_TILES?:{url:string}}={};
    new Function('window',js)(sandbox);
    assert.equal(sandbox.SCD_MAP_TILES?.url,key);
});

test('osm-map.js uses the configured tiles and escapes the credit line',()=>{
    const g=globalThis as {SCD_MAP_TILES?:unknown};
    assert.equal(osm.tiles().url,osm.TILE_URL);
    g.SCD_MAP_TILES={url:'https://api.example.com/{z}/{x}/{y}.png',attribution:'<img src=x onerror=1>',maxZoom:18};
    assert.deepEqual(osm.tiles(),{url:'https://api.example.com/{z}/{x}/{y}.png',attribution:'&lt;img src=x onerror=1&gt;',maxZoom:18});
    g.SCD_MAP_TILES={url:'http://insecure/{z}/{x}/{y}.png'};
    assert.equal(osm.tiles().url,osm.TILE_URL);
    delete g.SCD_MAP_TILES;
});

test('pages load /api/map-config.js before osm-map.js',()=>{
    for (const html of [index,mobileHtml]) {
        const c=html.indexOf('src="/api/map-config.js"'), o=html.indexOf('osm-map.js');
        assert.ok(c>0&&c<o);
    }
});
