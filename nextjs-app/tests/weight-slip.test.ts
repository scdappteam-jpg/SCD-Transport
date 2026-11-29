import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require=createRequire(import.meta.url);
const ws=require('../public/legacy/weight-slip/index.js');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
type Job=Record<string,unknown>;
const house=(n:string,extra:Job={}):Job=>({houseNumber:n,hawbNumber:n,mawbNumber:'618-69590135',flightNo:'SQ705/29',flightTime:'2026-11-29T09:20:00+07:00',destAirport:'SIN',pieceCount:'1',weight:'17',dgType:'N',cargoType:'normal',productType:'General',vehiclePlate:'70-1234',...extra});

test('one slip per Master with summed pieces and measured weight',()=>{
    const slips=ws.buildSlips([house('4840814312',{terminalWeight:18,terminalDimension:'40x30x30'}),house('4840814313',{pieceCount:'3',weight:'20.5'}),house('X1',{mawbNumber:'205-1'})]);
    assert.equal(slips.length,2);
    const s=slips[0];
    assert.deepEqual(s.houses,['4840814312','4840814313']);
    assert.equal(s.pcs,4);
    assert.equal(s.kgs,38.5);
    assert.equal(s.date,'29/11/2026');
    assert.equal(s.dest,'SIN');
    assert.deepEqual(s.dimensions,[{pcs:1,l:'40',w:'30',h:'30'}]);
    assert.equal(s.kinds.general,true);
});

test('confirmed receipt counts win over planned pieces',()=>{
    const [s]=ws.buildSlips([house('A',{pieceCount:'5',inboundReceipt:{confirmedAt:'2026-11-28',counts:{CTN:3,PLT:1}}})]);
    assert.equal(s.pcs,4);
});

test('dimension text formats',()=>{
    assert.deepEqual(ws.parseDimensions('2@40x30x30, 50*40*30 x3; 3 ctn 60x40x20'),[{pcs:2,l:'40',w:'30',h:'30'},{pcs:3,l:'50',w:'40',h:'30'},{pcs:3,l:'60',w:'40',h:'20'}]);
    assert.deepEqual(ws.parseDimensions('see photo'),[]);
    const [s]=ws.buildSlips([house('A',{dimensionText:Array.from({length:12},()=>'1@10x10x10').join(',')})]);
    assert.equal(s.dimensions.length,10);
    assert.equal(s.dimensionOverflow,2);
});

test('cargo type boxes',()=>{
    assert.deepEqual(ws.cargoKinds([house('A',{isLithium:true,dgType:'L',cargoType:'lithium'})]),{general:false,dg:false,lithium:true,avi:false});
    assert.equal(ws.cargoKinds([house('A',{dgType:'DG'})]).dg,true);
    assert.equal(ws.cargoKinds([house('A',{productType:'AVI'})]).avi,true);
});

test('printed page escapes data, leaves identity fields and an unknown permit blank',()=>{
    const out=ws.documentHtml([house('<b>9</b>',{driverName:'driver-a'})]);
    assert.ok(!out.includes('<b>9</b>,')&&out.includes('&lt;b&gt;9&lt;/b&gt;'));
    assert.match(out,/618-69590135/);
    assert.match(out,/SQ705\/29 \/ 29\/11\/2026/);
    assert.match(out,/<span>Customs Permit No<\/span><b><\/b>/);
    assert.match(out,/<span>หมายเลขบัตร<\/span><b><\/b>/);
    assert.match(out,/แนบสำเนาบัตรประชาชน/);
    assert.equal((out.match(/class="ws-dim"/g)||[]).length,10);
});

test('desktop wiring: script loaded before app.js and button bound',()=>{
    assert.ok(html.indexOf('weight-slip/index.js')>0&&html.indexOf('weight-slip/index.js')<html.indexOf('src="app.js'));
    assert.match(html,/id="ctfWeightSlipBtn"/);
    assert.match(app,/#ctfWeightSlipBtn"\)\?\.addEventListener\("click", printWeightSlips\)/);
});

test('unlinked Pickup Onhand and Consol House for the same HAWB count once',()=>{
    const consol=[house('4840814312',{pieceCount:'1',weight:'17'}),house('4840814681',{pieceCount:'12',weight:'139.5'})];
    const onhand=[house('F842118253',{hawbNumber:'4840814312',onhandNumber:'F842118253',pieceCount:'1',weight:'17'}),
        house('F842119066',{hawbNumber:'4840814681',onhandNumber:'F842119066',pieceCount:'12',weight:'139.5',terminalWeight:140})];
    const [s]=ws.buildSlips([...consol,...onhand]);
    assert.deepEqual(s.houses,['4840814312','4840814681']);
    assert.equal(s.pcs,13);
    assert.equal(s.kgs,157);
});

test('Customs Permit No comes from the saved job value, one list per Master',()=>{
    const [s]=ws.buildSlips([house('A',{customsPermitNo:'A0011234567890'}),house('B',{customsPermitNo:'A0011234567890'}),house('C',{customsPermitNo:' A0019999 '})]);
    assert.equal(s.permit,'A0011234567890, A0019999');
    const out=ws.slipHtml(s);
    assert.match(out,/<span>Customs Permit No<\/span><b>A0011234567890, A0019999<\/b>/);
    assert.match(ws.slipHtml(ws.buildSlips([house('D',{customsPermitNo:'<x>'})])[0]),/&lt;x&gt;/);
});

test('Customs Permit No: typed per Master in Cargo Transfer and saved per House',()=>{
    const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
    assert.match(html,/id="ctfPermitList"/);
    assert.match(app,/renderCtfPermitFields\(\);\n    updateCtfPreview\(\);/);
    assert.match(app,/api\("\/api\/jobs\/customs-permit", \{ houseNumbers: group\.jobs\.map/);
    const route=api.slice(api.indexOf('pathname === "/api/jobs/customs-permit"'),api.indexOf('pathname === "/api/loadplan/tag"'));
    assert.match(route,/requireSessionRole\(db, req, \[ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport", "CS" \]\)/);
    assert.match(route,/permit\.length > 60/);
    assert.match(route,/activityType: "CustomsPermitNoSet"/);
    assert.ok(!/EI_Customer|Driver/.test(route));
});
