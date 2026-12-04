import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const p=require('../src/server/consol-plan.cjs');
type Row=(string|number|null)[];
type Master={key:string;ic:string;section:string;mawbNumber:string;flightNo:string;flightDate:string;etd:string;destAirport:string;jobHouses:string[]};
type House={hawb:string;section:string;pieceCount:string;weight:string;backBy:string;edocCin:boolean|null;jobHouseNumber:string};
type Alert={kind:string;severity:string;roles:string[];message:string};
const at=(cols:Record<number,string|number>):Row=>{const r:Row=[];for(const [i,v] of Object.entries(cols))r[Number(i)]=v;return r;};
const MASTER_HEAD=at({1:'IC',10:'MAWB',18:'FLT',24:'FLT DATE',32:'ETD',37:'SHIPPER',42:'CONSIGNEE',49:'DEST',51:'Remarks'});
const HOUSE_HEAD=at({1:'HAWB',7:'DC_CARRIER',12:'BackByDate/ETA-BKK',26:'SHIPPER',34:'CONSIGNEE',39:'H# DEST',41:'PCS',43:'GRS WGT',46:'CBM',53:'EDOC_RLD',54:'EDOC_CIN',56:'EDOC_(INV)'});
// Excel serials: 46294 = 2026-09-29, 46366 = 2026-12-10, 0.996527 ≈ 23:55
const file=(extra:Row[]=[]):Row[]=>[
  at({1:'CONSOL PLANNING'}),
  at({1:'IC',3:'MAWB',13:'FLT',14:'FLT DATE',16:'DEST',25:'GRS WGT',31:'EDOC_CIN'}),
  at({1:'XX',3:'XXXX'}),
  at({1:'Master without houses'}),MASTER_HEAD,
  at({1:'BKK1204583',10:'11423727163',18:'LY082/29',24:46294,32:0.996527,37:'EXPEDITORS THAILAND',42:'Transworld',49:'TLV',51:'MIX: NON-BUP'}),
  at({1:'BKK1205473',18:'TG622/27',24:46294,49:'KIX'}),
  ...extra,
  at({1:'Advance Master'}),MASTER_HEAD,
  at({1:'D840010624',49:'AMS'}),at({1:'D840010624',18:'KL876',49:'AMS'}),at({1:3840015360,49:'BOM'}),
  at({1:'Unlink Houses'}),at({1:'EDOC_RLD = Edoc Release'}),HOUSE_HEAD,
  at({1:4840812046,12:46366.958333,26:'DELTA',34:'Google',39:'SFO',41:7,43:13.18,46:0.156,53:'✗',54:'✓',56:'✗'}),
  at({1:'43Y0009213',39:'JFK',41:94,43:700}),
  at({1:'SEA/AIR SHIPMENT'}),HOUSE_HEAD,
];

test('reads Masters waiting for Houses, Advance Masters and unlinked Houses; skips the main table and notes',()=>{
  const r=p.parse(file());
  assert.deepEqual(r.masters.map((m:Master)=>[m.section,m.ic]),[['withoutHouses','BKK1204583'],['withoutHouses','BKK1205473'],['advance','D840010624'],['advance','D840010624'],['advance','3840015360']]);
  const m=r.masters[0] as Master;
  assert.equal(m.mawbNumber,'114-23727163');assert.equal(m.flightDate,'2026-09-29');assert.equal(m.etd,'23:55');assert.equal(m.destAirport,'TLV');
  assert.equal((r.masters[1] as Master).mawbNumber,'','no Master number booked yet');
  assert.deepEqual(r.masters.slice(2,4).map((x:Master)=>x.key),['D840010624','D840010624#2'],'the same IC on two flights stays two rows');
  assert.deepEqual(r.houses.map((h:House)=>[h.section,h.hawb]),[['unlinked','4840812046'],['unlinked','43Y0009213']]);
  const h=r.houses[0] as House;
  assert.equal(h.pieceCount,'7');assert.equal(h.weight,'13.18');assert.equal(h.backBy,'2026-12-10 23:00');assert.equal(h.edocCin,true);
});

test('the plan links to jobs already in the system and never changes them',()=>{
  const job={id:'J1',houseNumber:'F842122660',hawbNumber:'4840812046',mawbNumber:'114-23727163',status:'Pending'};
  const db:{jobs:typeof job[];consolPlan?:{masters:Master[];houses:House[]}}={jobs:[job]};
  const before=JSON.stringify(db.jobs);
  const report=p.store(db,p.parse(file()),{at:'2026-12-04T03:00:00Z',fileName:'Consol.xlsx'});
  assert.equal(JSON.stringify(db.jobs),before);
  assert.equal(db.consolPlan?.houses[0].jobHouseNumber,'F842122660');
  assert.deepEqual(db.consolPlan?.masters[0].jobHouses,['F842122660']);
  assert.equal(report.housesInJobs,1);
  const a=p.alerts(report) as Alert[];
  assert.equal(a.length,1,'the first file is one summary, not hundreds of new-Master alerts');
  assert.equal(a[0].kind,'ConsolPlan-Loaded');assert.match(a[0].message,/Master รอ House 5 · House ยังไม่ผูก Master 2/);
  assert.equal(p.store(db,{masters:[],houses:[]},{at:'x'}),null,'an empty read keeps the previous plan');
  assert.equal(db.consolPlan?.masters.length,5);
});

test('the next file alerts on new Masters, a booked Master number and a flight change',()=>{
  const db={jobs:[]};
  p.store(db,p.parse(file()),{at:'t1'});
  const next=file([at({1:'BKK1209999',18:'TG644/08',24:46366,49:'NGO'})]);
  next[6]=at({1:'BKK1205473',10:'21712345675',18:'TG622/28',24:46295,49:'KIX'});
  const a=p.alerts(p.store(db,p.parse(next),{at:'t2'})) as Alert[];
  assert.deepEqual(a.map(x=>x.kind),['ConsolPlan-NewMasters','ConsolPlan-MawbAssigned','ConsolPlan-FlightChanged']);
  for(const x of a)assert.deepEqual(x.roles,['CS','Team_Transport','Admin']);
  assert.match(a[0].message,/IC BKK1209999 · TG644\/08 2026-12-10 → NGO/);
  assert.match(a[1].message,/IC BKK1205473 · Master 217-12345675/);
  assert.match(a[2].message,/\(เดิม TG622\/27 2026-09-29\)/);assert.equal(a[2].severity,'warning');
  assert.deepEqual(p.alerts(p.store(db,p.parse(next),{at:'t3'})),[],'the same file again: nothing new');
});

test('manual, email and folder Consol imports read the plan; CS can view it',()=>{
  const api=readFileSync(new URL('../src/server/legacy-api.cjs',import.meta.url),'utf8');
  assert.equal(api.match(/(?<!function )readConsolPlan\(db, rows, /g)?.length,3);
  assert.match(api,/await sendConsolPlanAlerts\(db, summary\.planReports\);/);
  assert.match(api,/pathname === "\/api\/import\/consol-plan"\) \{\n\s+const actor = requireSessionRole\(db, req, \[ "CS", "Team_Transport", "Admin", "Executive" \]\);/);
  assert.match(readFileSync(new URL('../public/legacy/index.html',import.meta.url),'utf8'),/\/legacy\/consol-plan\.html/);
});
