import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const css=readFileSync(new URL('../public/legacy/mobile.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/legacy/mobile.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/mobile.html',import.meta.url),'utf8');

test('no late global rule turns every button text dark (blue buttons need white text)',()=>{
    assert.doesNotMatch(css,/button,input,select,textarea\{[^}]*color:#111827/);
    assert.match(css,/input,select,textarea\{color:#111827\}/);
    assert.match(css,/\.fo-bottomnav button:not\(\.active\):not\(\.fo-search-tab\)\{color:#5b6b82!important\}/);
});

test('non-driver roles get a short compact job list; drivers keep full cards',()=>{
    assert.match(js,/const mobileListLimit = isDriver \? 100 : 20;/);
    assert.match(js,/isDriver \? foDriverJobCard\(job, index\) : mobileCompactJobRow\(job\)/);
    assert.match(js,/function mobileCompactJobRow\(job\)/);
});

test('dock booking card only for driver roles; urgent board drops flights gone over 2 hours',()=>{
    assert.match(js,/if \(!\[ "Driver", "Team_Transport" \]\.includes\(user\?\.role\)\) \{ box\.hidden = true; return; \}/);
    assert.match(js,/r\.min < 12 \* 60 && r\.min > -120\)/);
});

test('mobile css and js cache-busted',()=>{
    assert.match(html,/mobile\.css\?v=[^"]*ux=20261129/);
    assert.match(html,/mobile\.js\?v=[^"]*ux=20261129/);
});
