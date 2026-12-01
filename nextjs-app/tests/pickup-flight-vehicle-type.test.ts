import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const front=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
function fn(name:string){return front.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`,'m'))![0];}
const toDateTimeInput=(v:string)=>{const d=new Date(v);const l=new Date(d.getTime()+7*3600e3);return l.toISOString().slice(0,16);}; // Bangkok

function ctx(extra:Record<string,unknown>={}){
    const c=vm.createContext({toDateTimeInput,toDateInput:()=>'',state:{fleetPlates:[]},driverUsers:()=>[],...extra});
    vm.runInContext(['cargoFlightLabelTime','cargoFlightBlock','vehicleTypeForPlate','jobCargoData','cargoSheetHtml'].map(fn).join('\n'),c);
    return c as unknown as Record<string,(...a:unknown[])=>unknown>;
}

test('pickup form shows the flight under the logo once the job has one',()=>{
    const c=ctx();
    const withFlight=c.cargoSheetHtml(c.jobCargoData({houseNumber:'H1',flightNo:'tg642',flightTime:'2026-12-01T07:30:00.000Z',pickupItems:[]})) as string;
    const logo=withFlight.indexOf('cargo-logo-text'), flight=withFlight.indexOf('cargo-flight'), title=withFlight.indexOf('CARGO PICKUP FORM');
    assert.ok(logo>0&&logo<flight&&flight<title,'flight sits under the logo, above the title');
    assert.match(withFlight,/<b style="font-size:10pt">TG642<\/b><br><span style="font-size:8pt">01\/12\/2026 14:30<\/span>/);
    const none=c.cargoSheetHtml(c.jobCargoData({houseNumber:'H2',flightNo:'',pickupItems:[]})) as string;
    assert.ok(!none.includes('cargo-flight'));
});

test('several Houses list each flight once and escape the text',()=>{
    const c=ctx();
    const block=c.cargoFlightBlock({},[{flightNo:'TG642',flightTime:'2026-12-01T14:30'},{flightNo:'tg642'},{flightNo:'EK<b>'}]) as string;
    assert.equal((block.match(/TG642/g)||[]).length,1);
    assert.match(block,/EK&lt;B&gt;/);
});

test('vehicle type comes from the fleet list by plate, then the driver',()=>{
    const c=ctx({state:{fleetPlates:[{plate:'69-0981+71-9905',primaryPlate:'69-0981',vehicleType:'6 ล้อพ่วง'},{plate:'3ฒง-8504',vehicleType:'4 ล้อ'}]},driverUsers:()=>[{vehiclePlate:'70-1111',vehicleType:'6 ล้อ'}]});
    assert.equal(c.vehicleTypeForPlate('3ฒง-8504'),'4 ล้อ');
    assert.equal(c.vehicleTypeForPlate(' 69-0981 + 71-9905 '),'6 ล้อพ่วง');
    assert.equal(c.vehicleTypeForPlate('69-0981'),'6 ล้อพ่วง');
    assert.equal(c.vehicleTypeForPlate('70-1111'),'6 ล้อ');
    assert.equal(c.vehicleTypeForPlate('99-9999',{vehicleType:'เทรลเลอร์'}),'เทรลเลอร์');
    assert.equal(c.vehicleTypeForPlate(''),'');
    const sheet=c.cargoSheetHtml(c.jobCargoData({houseNumber:'H3',vehiclePlate:'3ฒง-8504',pickupItems:[]})) as string;
    assert.match(sheet,/\(ประเภทรถ\)<\/em><\/span><b>4 ล้อ<\/b>/);
});

test('open-job form has a vehicle type field saved with the job; no demo flight number',()=>{
    assert.match(html,/<input id="adminVehicleType"[^>]*list="adminVehicleTypeList"/);
    for (const t of ['4 ล้อ','6 ล้อ','6 ล้อพ่วง','เทรลเลอร์']) assert.ok(html.includes(`<option value="${t}">`));
    assert.ok(!/id="adminFlightNo"[^>]*value="TG642"/.test(html));
    assert.match(front,/vehicleType: \$\("#adminVehicleType"\)\?\.value\.trim\(\) \|\| "",/);
    assert.match(server,/Flight <b style="font-size:11px">\$\{escapeHtml\(String\(job\.flightNo\)\.toUpperCase\(\)\)\}<\/b>/);
});
