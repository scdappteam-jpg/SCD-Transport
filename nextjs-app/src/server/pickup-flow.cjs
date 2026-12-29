/* eslint-disable @typescript-eslint/no-require-imports -- server-only compatibility service */
const crypto=require('node:crypto');
const {refuseCancelled}=require('./admin-cancel.cjs');
const checks=['date','customer','place','driver','house','package','handover','route-log','destination'];
// Phones still showing the earlier form send its 10 items and two names instead of the hand-over name.
const earlierChecks=['date','customer','place','driver','house','package','inspector','receiver','route-log','destination'];
const filled=v=>String(v||'').trim()!=='';
function checklistComplete(list){
    const set=new Set(Array.isArray(list)?list:[]);
    return [checks,earlierChecks].some(items=>set.size===items.length&&items.every(c=>set.has(c)));
}
// Who handed the goods over at the customer. The driver's own name comes from the signed-in account.
function hasHandoverName(p){return filled(p.handoverName)||filled(p.inspectorName)&&filled(p.receiverName);}
function fail(message,statusCode=422){throw Object.assign(new Error(message),{statusCode});}
function gps(p){
    const valid=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v));
    if(!valid(p.gpsLat)||!valid(p.gpsLong)||Math.abs(Number(p.gpsLat))>90||Math.abs(Number(p.gpsLong))>180)fail('ไม่พบพิกัด GPS ที่ใช้ได้ กรุณาเปิดตำแหน่งและลองใหม่ก่อนบันทึก');
}
function fingerprint(p,rows){
    const h=crypto.createHash('sha256');h.update(JSON.stringify({rows,checklist:[...p.checklist||[]].sort(),pickupCase:p.pickupCase||'',stickerColor:p.stickerColor||'',pieceCount:String(p.pieceCount||''),packageType:p.packageType||'',inspectorName:p.inspectorName||'',receiverName:p.receiverName||'',...(p.handoverName?{handoverName:p.handoverName}:{})}));
    for(const v of [p.imageBase64,...(p.productImages||[]).map(f=>f.base64),...(p.cargoImages||[]).map(f=>f.base64),...(p.doorClosedImages||[]).map(f=>f.base64)])h.update(JSON.stringify(String(v||''))); 
    return h.digest('hex');
}
function prepare(action,jobs,p,normalize){
    const rows=normalize(p.pickupItems||''),fp=fingerprint(p,rows);
    const replay=field=>jobs.every(j=>j[field]===fp);
    if(action==='route-start'){
        refuseCancelled(jobs);
        if(jobs.every(j=>j.driverRouteStatus==='EnRouteToPickup'&&j.routeStartedAt))return {replayed:true};
        if(jobs.some(j=>j.checkInAt||j.loadedAt||j.completedAt||j.arrivedWh3At||j.routeStartedAt&&j.driverRouteStatus!=='EnRouteToPickup'||!j.routeStartedAt&&j.driverRouteStatus&&!['Assigned','Pending'].includes(j.driverRouteStatus)||!['Pending','Assigned'].includes(j.status)))fail('รอบนี้เริ่มหรือผ่านขั้นตอนแล้ว ไม่สามารถเริ่มย้อนซ้ำได้',409);
    }else if(action==='checkin'){
        if(jobs.every(j=>j.driverRouteStatus==='ArrivedAtPickup'&&j.checkInAt))return {replayed:true};
        if(jobs.some(j=>!j.routeStartedAt||j.driverRouteStatus!=='EnRouteToPickup'))fail('ต้องเริ่มรอบก่อนบันทึกถึงจุดรับ และห้ามย้อนขั้นตอน',409);
    }else if(action==='load'){
        if(jobs.every(j=>j.driverRouteStatus==='Loading'&&j.loadedAt)&&replay('pickupLoadFingerprint'))return {replayed:true};
        if(jobs.some(j=>!j.checkInAt||j.driverRouteStatus!=='ArrivedAtPickup'))fail('ต้องถึงจุดรับสินค้าก่อนโหลด และห้ามย้อนขั้นตอน',409);
    }else if(action==='complete'){
        if(jobs.some(j=>j.completedAt)){
            if(jobs.every(j=>j.completedAt)&&replay('pickupCompletionFingerprint'))return {replayed:true};
            fail('งานนี้จบรับแล้ว ห้ามบันทึกหลักฐานซ้ำหรือเปลี่ยนเวลารับเดิม',409);
        }
        if(jobs.some(j=>!j.checkInAt||!j.loadedAt||j.driverRouteStatus!=='Loading'))fail('ต้องถึงจุดรับและโหลดสินค้าขึ้นรถก่อนจบรับ',409);
    }else if(action==='arrive-wh3'){
        if(jobs.every(j=>j.arrivedWh3At&&j.driverRouteStatus==='ArrivedWH3'))return {replayed:true};
        if(jobs.some(j=>!j.completedAt||j.driverRouteStatus!=='ReturningWH3'))fail('ต้องรับสินค้าครบและอยู่ระหว่างกลับ WH3 ก่อนยืนยันถึงคลัง',409);
    }
    gps(p);
    if(['load','complete'].includes(action)){
        if(!checklistComplete(p.checklist))fail('ต้องตรวจสินค้าให้ครบทุกรายการที่กำหนด');
        if(rows.length!==jobs.length||new Set(rows.map(r=>r.houseNumber)).size!==rows.length||jobs.some(j=>!rows.some(r=>r.houseNumber===j.houseNumber)))fail('รายการ House ต้องครบและตรงกับงานที่เลือก');
        for(const row of rows){const n=Number(row.carton);if(String(row.carton??'').trim()===''||!Number.isSafeInteger(n)||n<=0)fail('จำนวนรับต้องเป็นจำนวนเต็มมากกว่า 0 ห้ามติดลบ');if(String(row.pickupDestination||row.route||'WH3').toUpperCase()!=='WH3')fail('สินค้าต้องกลับ WH3 ก่อนส่ง Terminal');}
        if(p.pieceCount!==undefined&&p.pieceCount!==''&&(!Number.isSafeInteger(Number(p.pieceCount))||Number(p.pieceCount)<=0))fail('จำนวนรับต้องมากกว่า 0 ห้ามติดลบ');
    }
    if(action==='complete'&&!hasHandoverName(p))fail('กรุณาระบุชื่อผู้ส่งมอบของ (ชื่อลูกค้า)');
    return {replayed:false,fingerprint:fp};
}
module.exports={prepare,checks,earlierChecks,checklistComplete,hasHandoverName};
