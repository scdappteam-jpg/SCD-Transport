import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const css=readFileSync(new URL('../public/legacy/system-ui.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');

test('sidebar labels and logout are readable on the dark sidebar',()=>{
    assert.match(css,/\.sidebar \.side-nav \.nav-group-label\{font-size:11px !important;color:#9fb3d1 !important\}/);
    assert.match(css,/#logoutBtn svg\{color:#fca5a5 !important\}/);
});

test('dashboard range chips and CS queue checkboxes are bigger targets',()=>{
    assert.match(css,/\.dash-quick-range \.dash-chip\{min-height:36px !important;height:36px\}/);
    assert.match(css,/\.cs-job-row \.cs-job-check\{width:20px !important;height:20px !important/);
});

test('system-ui.css is loaded last and cache-busted',()=>{
    assert.match(html,/system-ui\.css\?v=2026(1129|1130|1201)(ux|ei|pm|osm|map|aot|air|wiz)/);
    const links=[...html.matchAll(/rel="stylesheet" href="([^"?]+)/g)].map(m=>m[1]);
    assert.equal(links.at(-1),'system-ui.css');
});
