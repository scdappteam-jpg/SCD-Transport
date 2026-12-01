import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const require=createRequire(import.meta.url);
const rules=require('../public/legacy/airline-rules.js');
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const fn=(name:string)=>front.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`,'m'))![0];

test('airline comes from the flight number, then the MAWB prefix',()=>{
    assert.equal(rules.codeFor({flightNo:'QR 837'}),'QR');
    assert.equal(rules.codeFor({flightNo:'tg642'}),'TG');
    assert.equal(rules.codeFor({mawbNumber:'618-69590135'}),'SQ');
    assert.equal(rules.codeFor({mawbNumber:'157 1234 5675'}),'QR');
    assert.equal(rules.codeFor({flightNo:'',mawbNumber:''}),'');
    assert.equal(rules.info('LH').prefix,'020');
});

test('Qatar refuses lithium metal; wrong terminal is flagged',()=>{
    const w=rules.warnings({flightNo:'QR837',productType:'Lithium',terminalDestination:'TG'});
    assert.equal(w[0].level,'danger');
    assert.match(w[0].text,/ไม่รับ Lithium Metal/);
    assert.ok(w.some((x:{level:string;text:string})=>x.level==='warn'&&/ใช้ Terminal BFS แต่งานนี้ตั้งไว้ TG/.test(x.text)));
    assert.ok(!rules.warnings({flightNo:'QR837',productType:'General',terminalDestination:'BFS'}).some((x:{level:string})=>x.level!=='info'));
});

test('security rules from the workbook: Full RA3, dense cargo, K9',()=>{
    const tk=rules.warnings({flightNo:'TK65'}).map((x:{text:string})=>x.text).join('\n');
    assert.match(tk,/TK: ต้องเป็น Full RA3/);
    assert.match(tk,/Dense.*CTN Level/);
    assert.match(tk,/K9 — EU - YES/);
    // TG vs TG Inter is the same building: information only
    assert.ok(rules.warnings({flightNo:'BR123',terminalDestination:'TG'}).every((x:{level:string})=>x.level==='info'));
    assert.deepEqual(rules.warnings({flightNo:'ZZ999'}),[]);
});

test('job contacts: shipper agents, airline and terminal numbers',()=>{
    const contacts=[
        {category:'Agent',organization:'3X LOGISTICS',name:'K.BUS',role:'Pickup / Customs clearance / Handler',phone:'091-813-9232',note:'Shipper: CELESTICA (THAILAND) LIMITED'},
        {category:'Agent',organization:'DSV AIR & SEA',phone:'081-901 0435',note:'Shipper: CELESTICA (THAILAND) LIMITED'},
        {category:'Agent',organization:'JAS',phone:'088-561-0678',note:'Shipper: Amphenol Communication Electro'},
        {category:'Airline',organization:'QATAR AIRWAYS',airlineCode:'QR',phone:'02-1341021-3'},
        {category:'Airline',organization:'EMIRATES',airlineCode:'EK',phone:'02-1343576-7'},
        {category:'Terminal',organization:'BFS',role:'Acceptance',phone:'081-8599543'},
        {category:'Terminal',organization:'TG',role:'Acceptance',phone:'02-1374250'},
    ];
    const ctx=vm.createContext({state:{contacts,contactsLoaded:true},window:{AirlineRules:rules}});
    vm.runInContext('const contactKeyText = '+front.match(/const contactKeyText = ([\s\S]*?\.trim\(\);)/)![1]+'\n'+fn('contactsForJob'),ctx);
    const groups=JSON.parse(vm.runInContext("JSON.stringify(contactsForJob({customerName:'CELESTICA (THAILAND) CO., LTD.',flightNo:'QR837',terminalDestination:'BFS'}))",ctx)) as {title:string;rows:{organization:string}[]}[];
    assert.deepEqual(groups.map(g=>g.title),['Agent ของ CELESTICA (THAILAND) CO., LTD.','สายการบิน QR','Terminal BFS']);
    assert.deepEqual(groups[0].rows.map(r=>r.organization),['3X LOGISTICS','DSV AIR & SEA']);
    assert.equal(groups[1].rows.length,1);
    assert.equal(vm.runInContext("contactsForJob({customerName:'UNKNOWN CO',flightNo:''}).length",ctx),0);
});

test('pages load the rules and show them on the job, open-job form and AOT tab',()=>{
    assert.ok(html.indexOf('airline-rules.js')>0&&html.indexOf('airline-rules.js')<html.indexOf('src="app.js'));
    for (const id of ['orderAirlineRules','orderContacts','adminAirlineRule','aotAirlineRule']) assert.match(html,new RegExp(`id="${id}"`));
    assert.match(front,/renderAirlineRulesCard\(job\);\n\s+renderJobContactsCard\(job\);/);
});
