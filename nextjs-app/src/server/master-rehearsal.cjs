/* eslint-disable @typescript-eslint/no-require-imports -- isolated server operation */
const crypto = require('node:crypto');
// An Admin may register a real Master number (or a SIT- copy) for a test run done with SIT people.
// Every House must already have a SIT driver, so a Master that real staff are working is refused.
// Registering locks its House list; every step re-checks it is still test-only.
const MAX_HOUSES = 30;
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = message => {throw Object.assign(new Error(message),{statusCode:409});};
const digits = value => String(value||'').replace(/\D/g,'');
const isSitNumber = value => /^\s*SIT/i.test(String(value||''));
function normalizeMaster(value){
 const d=digits(value),sit=isSitNumber(value);
 if(sit?d.length<4||d.length>11:d.length!==11)throw Object.assign(new Error('เลข Master ต้องเป็นตัวเลข 11 หลัก เช่น 160-19207930 หรือขึ้นต้นด้วย SIT-'),{statusCode:400});
 return (sit?'SIT-':'')+d.slice(0,3)+'-'+d.slice(3);
}
// The SIT prefix is part of the key, so SIT-160-19207930 never matches the real 160-19207930.
const masterKey = value => (isSitNumber(value)?'SIT':'')+digits(value);
const masterOf = job => masterKey(job.mawbNumber||job.masterNumber);
// SIT test people: code SIT001.., an explicit test flag, or a sit_/sit- id.
function isTestUser(db,id){
 if(!id)return false;
 if(/^sit[_-]/i.test(id))return true;
 const user=(db.users||[]).find(u=>u.id===id);
 return !!user&&(user.isTestAccount===true||/^SIT\d{3}$/i.test(String(user.code||''))||/^SIT\b/.test(String(user.name||'')));
}
function requireAdmin(actor){if(actor?.role!=='Admin')throw Object.assign(new Error('Admin required'),{statusCode:403});}
function registry(db){return (db.masterRehearsalMasters||[]).filter(r=>r.status!=='Removed');}
function context(db,master){
 const m=normalizeMaster(master),entry=registry(db).find(r=>r.master===m);
 if(!entry)fail('Master '+m+' ยังไม่ได้ลงทะเบียนเป็น Master ทดสอบ');
 return {master:m,houses:entry.houseNumbers};
}
const keys = ['id','houseNumber','hawbNumber','onhandNumber','mawbNumber','masterNumber','icNumber','customerId','customerName','invoiceNo','contact','tel','shippingDoc','shipperName','terminalDestination','terminalBranch','airlineCode','flightNo','flightTime','destination','destAirport','consigneeName','booking','pieceCount','packageType','packageCounts','weight','volWeight','cbm','cargoType','productType','isLithium','requiresLithiumDocs','dgType','cargoDesc','readyTime','closeTime','cargoCutoffAt','airportDueAt','pickupDate','workDate','pickupLocation','routeType','shipmentSource','createdAt','source','sourceChannel','sourceFile','importedAt','planSource','planRound'];
const collections = ['attachments','billing','taskGroups','notifications','serviceRecords'];
async function backupFiles(snapshot,readEvidence){
 const output=[],registered=snapshot.records.attachments;
 for(let start=0;start<registered.length;start+=4){
  const batch=await Promise.all(registered.slice(start,start+4).map(async file=>{
   let bytes;
   if(file.fileType==='InvoiceDocument'){
    const bill=snapshot.records.billing.find(b=>file.fileId==='INVOICE-DOC-'+b.id&&file.url===`/storage/invoices/${b.id}.html`&&file.houseNumber===b.houseNumber);
    if(!bill||typeof file.htmlContent!=='string'||!file.htmlContent.length)fail('สำรอง Invoice HTML ไม่สำเร็จ '+file.fileId);
    bytes=Buffer.from(file.htmlContent,'utf8');
   }else bytes=await readEvidence(file);
   if(!bytes?.length)fail('ไม่พบหลักฐาน '+file.fileId+' ยังไม่รีเซ็ต');
   return {fileId:file.fileId,size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64'),url:file.url,mimeType:file.mimeType};
  }));
  output.push(...batch);
 }
 return output;
}
function refs(row){
 const result = new Set();
 function walk(v,k='') {
  if(Array.isArray(v)){for(const item of v)walk(item,k);return;}
  if(v&&typeof v==='object'){for(const [key,item]of Object.entries(v))walk(item,key);return;}
  if(typeof v==='string'&&/^(houseNumber|house|hawb|jobHouseNumber|houseNumbers|houses|currentHouseId)$/.test(k)&&v)result.add(v);
 }
 walk(row);return [...result];
}
function selected(db,ctx){
 const jobs=(db.jobs||[]).filter(j=>masterOf(j)===masterKey(ctx.master));
 const houses=ctx.houses;
 if(jobs.length!==houses.length||new Set(jobs.map(j=>j.houseNumber)).size!==houses.length||jobs.some(j=>!houses.includes(j.houseNumber)))fail('ชุด House ของ Master ไม่ตรงกับ '+houses.length+' House ที่ลงทะเบียนไว้ ลงทะเบียนใหม่ก่อน');
 return jobs;
}
function related(row,houses){return refs(row).some(h=>houses.includes(h));}
function testOnlyChecks(db,jobs,records){
 if(records.billing.some(b=>b.testOnly!==true||['Sent','EmailQueued'].includes(b.status)||b.emailDeliveryStatus==='Sent'))fail('ย้อนรอบได้เฉพาะใบวางบิล SIT ที่ไม่ได้ส่งออกภายนอก');
 if(jobs.some(j=>j.driverId&&!isTestUser(db,j.driverId)))fail('งานนี้ไม่ได้ใช้คนขับ SIT');
}
function collect(db,jobs,houses){
 const records={};
 for(const key of collections){
  records[key]=(db[key]||[]).filter(r=>related(r,houses)||(key==='billing'&&jobs.some(j=>j.invoiceId===r.id)));
  if(records[key].some(r=>refs(r).some(h=>!houses.includes(h))))fail('พบเอกสารร่วมกับ House อื่น: '+key);
 }
 return records;
}
function scope(db,ctx){
 const jobs=selected(db,ctx),houses=ctx.houses;
 const rounds=new Set(jobs.map(j=>j.transportRoundId).filter(Boolean));
 if((db.jobs||[]).some(j=>!houses.includes(j.houseNumber)&&rounds.has(j.transportRoundId)))fail('รอบรถมีงานอื่นร่วมอยู่ ห้ามรีเซ็ต');
 const records=collect(db,jobs,houses);
 testOnlyChecks(db,jobs,records);
 const busy=[...(db.dock?.queue||[]),...(db.dock?.bays||[]),...(db.locations||[]),...(db.warehouseMap?.locations||[]),...(db.warehouseMaps||[]).flatMap(m=>(m.zones||[]).flatMap(z=>z.slots||[]))].filter(r=>related(r,houses));
 if(busy.length)fail('ยังมีคิว Dock หรือ Location ของ Master นี้ ต้องตรวจให้ว่างก่อนรีเซ็ต');
 return clone({jobs,records});
}
// Admin marks a Master as a test Master. Only SIT drivers and SIT-only bills may be on it.
function register(db,actor,master,confirm,at){
 requireAdmin(actor);
 const m=normalizeMaster(master);
 if(confirm!=='TEST:'+m)fail('พิมพ์เลข Master ให้ตรงเพื่อยืนยันว่าเป็นงานทดสอบ');
 const jobs=(db.jobs||[]).filter(j=>masterOf(j)===masterKey(m));
 if(!jobs.length)fail('ไม่พบงานของ Master '+m);
 if(jobs.length>MAX_HOUSES)fail('Master นี้มี '+jobs.length+' House เกิน '+MAX_HOUSES+' ใช้เป็น Master ทดสอบไม่ได้');
 const houses=[...new Set(jobs.map(j=>j.houseNumber).filter(Boolean))];
 if(houses.length!==jobs.length)fail('มี House ซ้ำหรือว่างใน Master นี้');
 if(jobs.some(j=>!isTestUser(db,j.driverId)))fail('ทุก House ต้องจัดคนขับ SIT แล้ว ก่อนลงทะเบียน');
 testOnlyChecks(db,jobs,collect(db,jobs,houses));
 db.masterRehearsalMasters||=[];
 const previous=db.masterRehearsalMasters.find(r=>r.master===m&&r.status!=='Removed');
 if(previous)Object.assign(previous,{status:'Removed',removedAt:at,removedBy:actor.id});
 const entry={master:m,houseNumbers:houses,status:'Active',registeredAt:at,registeredBy:actor.id};
 db.masterRehearsalMasters.push(entry);
 return entry;
}
function list(db,actor){
 requireAdmin(actor);
 return registry(db).map(r=>({master:r.master,houseNumbers:r.houseNumbers,registeredAt:r.registeredAt,
  archives:(db.masterRehearsalArchives||[]).filter(a=>a.master===r.master).map(a=>({id:a.id,status:a.status,createdAt:a.createdAt,resetAt:a.resetAt||'',restoredAt:a.restoredAt||''}))}));
}
function prepare(db,actor,master){
 requireAdmin(actor);
 const ctx=context(db,master),snapshot=scope(db,ctx);
 if(snapshot.jobs.some(j=>j.workflowRehearsalId&&j.status==='Pending'&&!j.csConfirmed))fail('Master นี้พร้อมเริ่มจาก CS อยู่แล้ว');
 return {master:ctx.master,houseNumbers:ctx.houses,snapshot,sha256:hash(snapshot)};
}
function archive(db,actor,master,expectedHash,files,at){
 const p=prepare(db,actor,master);if(p.sha256!==expectedHash)fail('ข้อมูลเปลี่ยนหลังตรวจ กรุณาสำรองใหม่');
 if(files.length!==p.snapshot.records.attachments.length||files.some((f,i)=>f.fileId!==p.snapshot.records.attachments[i].fileId||!f.sha256))fail('สำรองหลักฐานไม่ครบ');
 const record={id:crypto.randomUUID(),master:p.master,houseNumbers:p.houseNumbers,createdAt:at,createdBy:actor.id,sha256:p.sha256,snapshot:p.snapshot,files:files.map(({fileId,sha256,size})=>({fileId,sha256,size})),status:'BackedUp'};
 db.masterRehearsalArchives||=[];db.masterRehearsalArchives.push(record);return record;
}
function resetJob(j,id,at){
 const base=Object.fromEntries(keys.filter(k=>j[k]!==undefined).map(k=>[k,clone(j[k])]));
 return {...base,status:'Pending',csConfirmed:false,csApprovalRequired:true,approvalStatus:'PendingCSApproval',manualExtra:true,planMatched:false,mustReturnWh3:true,routePolicy:'ReturnWH3BeforeTerminal',doorClosedPhotoRequired:true,evidenceRequired:true,evidenceChannel:'SIT',evidenceNote:'SIT rehearsal reset; original workflow retained in archive '+id,driverId:'',driverName:'',vehiclePlate:'',readyForBilling:false,workflowRehearsalId:id,workflowResetAt:at,updatedAt:at};
}
const derivedKeys=new Set(['planDate','planRound','planSource','planMatched','manualExtra','afterFinalRound','csConfirmed','approvalStatus','csApprovalRequired','evidenceRequired','mustReturnWh3','routePolicy','doorClosedPhotoRequired','flightNumberDigits','slaProfile','slaHoursBeforeFlight','mustNotMissFlight','effectiveAirportDueAt','wh3DueAt','minutesToAirportDue','flightRiskStatus','flightRiskReason','flightRiskAlertKey']);
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,canonical(v)])):value;
const stable=jobs=>jobs.map(j=>canonical(Object.fromEntries(Object.entries(j).filter(([k])=>!derivedKeys.has(k)))));
const recordContext=record=>({master:record.master,houses:record.houseNumbers});
function findRecord(db,id){
 const record=(db.masterRehearsalArchives||[]).find(r=>r.id===id);
 if(record&&!record.houseNumbers?.length)fail('Backup นี้ไม่มีรายการ House');
 return record;
}
function pristineReset(db,record){
 const houses=record.houseNumbers,jobs=selected(db,recordContext(record));
 if(jobs.some(j=>j.csConfirmed&&(j.approvalStatus!=='ConfirmedByPlan'||j.csConfirmedAt)))return false;
 if((db.attachments||[]).some(r=>related(r,houses)))return false;
 return hash(stable(jobs))===hash(stable(record.snapshot.jobs.map(j=>resetJob(j,record.id,record.resetAt))));
}
function apply(db,actor,id,confirm,at){
 requireAdmin(actor);
 const record=findRecord(db,id);
 if(!record||confirm!=='RESET:'+record.master)fail('ต้องมี Backup และยืนยันเลข Master ให้ตรง');
 const ctx=recordContext(record),HOUSES=ctx.houses;
 if(record.status==='Reset'){
  if(hash(selected(db,ctx))===record.resetJobsHash)return {replayed:true,archiveId:id,houseNumbers:HOUSES};
  if(!pristineReset(db,record))fail('มีการทำรายการหลังรีเซ็ตแล้ว ห้ามย้อนทับ');
  const repaired=record.snapshot.jobs.map(j=>resetJob(j,id,record.resetAt));
  db.jobs=db.jobs.map(j=>HOUSES.includes(j.houseNumber)?repaired.find(n=>n.houseNumber===j.houseNumber):j);
  record.resetJobsHash=hash(repaired);record.repairedAt=at;
  return {repaired:true,archiveId:id,houseNumbers:HOUSES,status:'PendingCSApproval'};
 }
 if(record.status!=='BackedUp'||hash(scope(db,ctx))!==record.sha256)fail('ข้อมูลเปลี่ยนหลังสำรอง ห้ามเขียนทับ กรุณาสำรองใหม่');
 const next=record.snapshot.jobs.map(j=>resetJob(j,id,at));
 // Validate the complete scope before changing anything. Preserve all original
 // records in the durable archive; never delete stored evidence bytes.
 db.jobs=db.jobs.map(j=>HOUSES.includes(j.houseNumber)?next.find(n=>n.houseNumber===j.houseNumber):j);
 for(const key of collections){
  const rows=record.snapshot.records[key];
  if(key==='billing'){
   // Keep invoice IDs reserved: the legacy generator allocates by array length.
   db.billing=(db.billing||[]).map(b=>rows.some(r=>r.id===b.id)?{id:b.id,status:'ArchivedSIT',testOnly:true,amount:0,houseNumbers:[],houseNumber:'',archiveId:id,originalStatus:b.status}:b);
  }else if(rows.length){
   const serialized=new Set(rows.map(r=>JSON.stringify(r)));
   db[key]=(db[key]||[]).filter(r=>!serialized.has(JSON.stringify(r)));
  }
 }
 record.status='Reset';record.resetAt=at;record.resetBy=actor.id;record.resetJobsHash=hash(next);
 return {archiveId:id,master:record.master,houseNumbers:HOUSES,status:'PendingCSApproval'};
}
function restore(db,actor,id,confirm,at){
 requireAdmin(actor);
 const record=findRecord(db,id);
 if(!record||confirm!=='RESTORE:'+record.master||record.status!=='Reset')fail('ไม่พบรอบรีเซ็ตที่กู้คืนได้');
 const HOUSES=record.houseNumbers;
 if(!pristineReset(db,record))fail('เริ่มทำรอบใหม่แล้ว ห้ามกู้ทับข้อมูลล่าสุด');
 for(const key of collections){
  if(key==='billing'){
   const originals=record.snapshot.records.billing;
   if(originals.some(b=>!(db.billing||[]).some(v=>v.id===b.id&&v.archiveId===id&&v.status==='ArchivedSIT')))fail('บิลเปลี่ยนแล้ว ห้ามกู้ทับ');
  }else if((db[key]||[]).some(r=>related(r,HOUSES)))fail('พบรายการใหม่หลังรีเซ็ต ห้ามกู้ทับ');
 }
 db.jobs=db.jobs.map(j=>HOUSES.includes(j.houseNumber)?clone(record.snapshot.jobs.find(v=>v.houseNumber===j.houseNumber)):j);
 for(const key of collections){
  if(key==='billing')db.billing=(db.billing||[]).map(b=>clone(record.snapshot.records.billing.find(v=>v.id===b.id)||b));
  else if(record.snapshot.records[key].length)db[key]=[...(db[key]||[]),...clone(record.snapshot.records[key])];
 }
 record.status='Restored';record.restoredAt=at;record.restoredBy=actor.id;
 return {archiveId:id,master:record.master,houseNumbers:HOUSES,status:'Restored'};
}
module.exports={MAX_HOUSES,normalizeMaster,masterKey,isTestUser,register,list,prepare,archive,apply,restore,hash,backupFiles};
