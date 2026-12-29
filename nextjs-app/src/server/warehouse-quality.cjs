/* eslint-disable @typescript-eslint/no-require-imports -- server-only domain service */
const crypto = require('node:crypto');
const inbound = require('./warehouse-inbound.cjs');
const references = require('../../public/legacy/shipment-references.js');
const movementPaths = new Set(['/api/inbound/twin-scan','/api/inbound/move-location','/api/warehouse/location/assign','/api/warehouse/location/release','/api/outbound/picking','/api/outbound/return','/api/outbound/load-bay','/api/outbound/transfer-form','/api/outbound/loading-detail']);
const inboundPutawayPaths=new Set(['/api/inbound/twin-scan','/api/inbound/move-location','/api/warehouse/location/assign']);
const clean = value => String(value || '').replace(/[^A-Za-z0-9]/g,'').toUpperCase();
const identity = job => crypto.createHash('sha256').update(JSON.stringify([job.houseNumber,job.hawbNumber||'',job.onhandNumber||'',job.trackType||'Single',job.stickerColor||'',job.inboundStickerColor||''])).digest('hex');
function fail(message, statusCode=409) { throw Object.assign(new Error(message),{statusCode}); }
function roles(actor, allowed) { if (!actor || !allowed.includes(actor.role)) fail('ไม่มีสิทธิ์ดำเนินการ QC/ติดแท็ก',403); }
function matchingCodes(db, job) {
    const refs = references.grouped(job,references.createIndex(db.jobs || []));
    return new Set([job.houseNumber,...refs.house,...refs.onhand].map(clean).filter(Boolean));
}
// Carton labels encode House + "+" + carton number (4840815431+0004); the scanner drops the "+",
// so 48408154310004 counts as House 4840815431 when the tail is a 3-4 digit carton number
// within the House's piece count. The tag records the House, so QC may scan another carton.
function labelCode(code, expected, job) {
    const value = clean(code);
    if (expected.has(value)) return value;
    const pieces = Number(job.pieceCount) || 0;
    for (const house of expected) {
        const tail = value.startsWith(house) ? value.slice(house.length) : '';
        if (/^\d{3,4}$/.test(tail) && Number(tail) >= 1 && (!pieces || Number(tail) <= pieces)) return house;
    }
    return value;
}
// A move needs at least one carton of the House scanned on the spot, then the mover confirms that
// every carton went to the new location. Scanning every carton is optional and is recorded.
function moveScan(db, job, p) {
    const scans = (Array.isArray(p.cartonScans) ? p.cartonScans : []).map(code => String(code || '').trim()).filter(Boolean).slice(0, 2000);
    if (!scans.length) fail(`ยิงบาร์โค้ดกล่องของ House ${job.houseNumber} อย่างน้อย 1 กล่องก่อนย้าย`,422);
    const expected = matchingCodes(db,job), total = Number(job.pieceCount) || 0;
    const range = {pieceCount: Number(job.splitTotalPieceCount) || total};
    const cartons = new Set();
    let houseLabels = 0;
    for (const raw of scans) {
        const value = clean(raw);
        if (expected.has(value)) { houseLabels++; continue; }
        const house = labelCode(raw, expected, range);
        if (!expected.has(house)) fail(`บาร์โค้ด ${raw} ไม่ใช่กล่องของ House ${job.houseNumber}`,422);
        cartons.add(Number(value.slice(house.length)));
    }
    if (p.confirmMoved !== true) fail(`ต้องกดยืนยันว่าย้ายของ House ${job.houseNumber} ครบทุกกล่องแล้ว`,422);
    const allScanned = total > 0 && cartons.size >= total;
    return {mode: allScanned ? 'AllScanned' : 'Confirmed', scannedCartons: [...cartons].sort((a,b)=>a-b), houseLabels, totalCartons: total};
}
// Moving goods that are already stored follows the move rule on every path: Move Location,
// a Lock Location to a different slot, and assigning from the warehouse map.
function relocates(db, job, path, p) {
    if (path === '/api/inbound/move-location') return true;
    if (path !== '/api/inbound/twin-scan' && path !== '/api/warehouse/location/assign') return false;
    const house = job.houseNumber;
    const held = (db.warehouseMap?.locations || []).find(l => (l.occupiedBy || []).some(o => o.houseNumber === house))
        || (db.locations || []).find(l => l.currentHouseId === house);
    if (!held) return false;
    const target = String(p.locationId || '').trim().toUpperCase();
    return ![held.id, held.code].filter(Boolean).some(ref => String(ref).trim().toUpperCase() === target);
}
function scanSet(db, job, mode, scans) {
    const count = mode === 'Pair' ? 2 : mode === 'Single' ? 1 : 0;
    if (!count || !Array.isArray(scans) || scans.length !== count) fail('ต้องสแกนรูปแท็กให้ครบตามชนิด Single/Pair',422);
    const expected = matchingCodes(db,job), hashes = new Set();
    const mawb = clean(job.mawbNumber);
    return scans.map(scan => {
        if (!scan.imageHash || (!scan.photoOnly && !Array.isArray(scan.barcodes))) fail('ต้องใช้รูปที่ส่งผ่านเซิร์ฟเวอร์เท่านั้น',422);
        if (scan.photoOnly) {
            // Photo attachment only: one photo per tag, each a different picture.
            if (hashes.has(scan.imageHash)) fail('แท็กคู่ต้องแนบรูปคนละรูป ห้ามใช้รูปเดิมซ้ำ',422);
            hashes.add(scan.imageHash);
            return {barcode:clean(job.houseNumber),imageHash:scan.imageHash,photoOnly:true};
        }
        // A tag photo may also show the invoice, MAWB and shipper labels. Ignore this job's MAWB and
        // codes that cannot be a House (letters, or under 8 digits); any other House-like number,
        // known or not, still makes the photo ambiguous.
        const codes = scan.barcodes.map(code => labelCode(code, expected, job))
            .filter(code => expected.has(code) || (code !== mawb && /^\d{8,}$/.test(code)));
        const matches = [...new Set(codes)];
        if (matches.length !== 1 || !expected.has(matches[0])) fail('บาร์โค้ดไม่ตรงกับ House/Onhand หรือมีหลายเลขที่ไม่ชัดเจน',422);
        if (hashes.has(scan.imageHash)) fail('แท็กคู่ต้องสแกนหลักฐานคนละภาพ ห้ามใช้ภาพเดิมซ้ำ',422);
        hashes.add(scan.imageHash);
        return {barcode:matches[0],imageHash:scan.imageHash};
    });
}
// The tag photo must show this House. `read`: barcodes the server read from the photos; `sent`: what the
// phone read, or what the person scanned or typed because the photo could not be read.
function tagRead(db, job, read, sent) {
    const expected = matchingCodes(db,job);
    const own = list => list.map(code => labelCode(code,expected,job)).find(code => expected.has(code));
    const fromPhoto = own(read);
    if (fromPhoto) return {code:fromPhoto,source:'photo'};
    const other = read.map(clean).map(code => (db.jobs||[]).find(j => j!==job && [j.houseNumber,j.hawbNumber,j.onhandNumber].some(v => { const h=clean(v); return h && (code===h || (code.startsWith(h) && /^\d{3,4}$/.test(code.slice(h.length)))); }))).find(Boolean);
    if (other) fail(`รูปนี้เป็นแท็กของ House ${other.houseNumber} ไม่ใช่ House ${job.houseNumber}`,422);
    const typed = own((Array.isArray(sent) ? sent : []).slice(0,4).map(code => String(code||'').slice(0,80)));
    if (typed) return {code:typed,source:'scan'};
    fail(`อ่านเลข House ${job.houseNumber} จากรูปแท็กไม่ได้ ถ่ายให้เห็นบาร์โค้ดชัดๆ หรือสแกน/พิมพ์เลขแทน`,422);
}
function tagPlan(db, job, actor, p, scans, at) {
    roles(actor,['WH_Staff','WH3_TeamLeader','Tagging_Staff']);
    if (job.csRejected || job.status==='Cancelled') fail('งานถูกพักหรือยกเลิก');
    if (job.invoiceId || job.readyForBilling || job.terminalClosedAt) fail('งานผ่าน Terminal/วางบิลแล้ว ต้องตรวจแก้ไขผ่านผู้รับผิดชอบก่อนเปลี่ยนแท็ก');
    const mode = p.tagMode || job.trackType || 'Single';
    const tags = scanSet(db,job,mode,scans);
    const revision = job.tagInspection?.revision || 0;
    if (p.expectedRevision !== revision) fail('แท็กเปลี่ยนแล้ว กรุณารีเฟรช');
    return {revision:revision+1,mode,tags,taggedBy:actor.id,taggedAt:at};
}
function approvalPlan(db, job, actor, p, scans, at) {
    // WH staff rotate duties, so they may QC too; never a House they tagged themselves (below).
    roles(actor,['QA_Inspector','Check_House','WH_Staff','WH3_TeamLeader']);
    const tagging = job.tagInspection;
    if (!tagging) fail('ยังไม่มีบันทึกติดแท็ก');
    if (tagging.taggedBy===actor.id) fail('ผู้ติดแท็กและผู้ตรวจ QC ต้องเป็นคนละคน',403);
    require('./inbound-measure.cjs').assertBeforeQc(job);
    if (p.expectedRevision!==tagging.revision) fail('แท็กเปลี่ยนแล้ว ต้องสแกน QC ใหม่');
    if (job.csRejected || job.status==='Cancelled') fail('งานถูกพักหรือยกเลิก');
    const tags = scanSet(db,job,tagging.mode,scans);
    if (tags.some((tag,i)=>tag.barcode!==tagging.tags[i].barcode)) fail('ผลสแกนไม่ตรงกับแท็กที่ลงทะเบียน');
    if (tags.some(tag=>tagging.tags.some(original=>original.imageHash===tag.imageHash))) fail('QC ต้องถ่ายรูปใหม่เอง ไม่ใช้รูปเดิมของผู้ติดแท็ก');
    // Master/Flight at approval time: a later change needs a House + Master pair scan.
    return {id:crypto.randomUUID(),revision:tagging.revision,approvedBy:actor.id,approvedAt:at,tags,reference:require('./pair-scan.cjs').reference(job)};
}
function applyTag(job, record) {
    job.trackType=record.mode;
    record.identity=identity(job);
    job.tagInspectionHistory = [...job.tagInspectionHistory || [],record];
    job.tagInspection = record;
    job.qaRequired = true;
    job.qaApproval = null;
}
function approved(job) {
    const tag=job.tagInspection,qa=job.qaApproval;
    return Boolean(tag && qa && tag.identity===identity(job) && qa.revision===tag.revision && qa.approvedBy && qa.approvedBy!==tag.taggedBy && qa.tags?.length===tag.tags?.length && qa.tags.every((t,i)=>t.barcode===tag.tags[i].barcode));
}
function assertApproved(job) { inbound.assertNotHeld(job); if (!approved(job)) fail('ไม่อนุญาตให้ย้ายของจนกว่า QC จะอนุมัติ'); }
// The current tag (not changed since tagging). Put-away comes before QC, so QC can check the goods at the Location.
function tagged(job) { return Boolean(job.tagInspection && job.tagInspection.identity===identity(job)); }
function assertTagged(job) { inbound.assertNotHeld(job); if (!tagged(job)) fail('ต้องติดแท็กก่อนเก็บเข้า Location'); }
function assertStoredLocation(db,job){
    assertApproved(job);
    const key=String(job.warehouseLocation||job.locationId||'').trim().toLowerCase();
    if(!key)fail('ยังปิดรับเป็น Stored ไม่ได้: ต้องเก็บเข้า Location ก่อน');
    const level=key.match(/-l(\d+)$/i),base=level?key.slice(0,level.index):key;
    const matches=l=>[l.id,l.code].some(v=>String(v||'').trim().toLowerCase()===base);
    const legacy=(db.locations||[]).find(matches);
    const mapped=[...db.warehouseMap?.locations||[],...(db.warehouseMaps||[]).flatMap(m=>(m.zones||[]).flatMap(z=>z.slots||[]))].filter(matches);
    const legacyOwned=legacy?.status==='Occupied'&&legacy.currentHouseId===job.houseNumber;
    const mapOwned=mapped.some(l=>l.active!==false&&!['Closed','Blocked'].includes(l.status)&&(l.occupiedBy||[]).some(o=>o.houseNumber===job.houseNumber&&(!level||Number(o.level)===Number(level[1]))));
    if(legacy?.status==='Occupied'&&legacy.currentHouseId!==job.houseNumber)fail('Location ถูกใช้งานโดย House อื่น ต้องตรวจตำแหน่งก่อนปิดรับ');
    if(!legacyOwned&&!mapOwned)fail('Location ไม่พบการจัดเก็บของ House นี้ ต้องตรวจตำแหน่งก่อนปิดรับ');
}
function movementJobs(db,path,p) {
    let moves = movementPaths.has(path);
    if (path==='/api/operations/control') moves = (['driver-event','transport-event'].includes(p.action)&&['wh3-load-start','wh3-depart'].includes(p.event)) || (p.action==='terminal'&&['arrival','load'].includes(p.stage));
    if (!moves) return [];
    let houses = p.houseNumbers || p.houses || p.houseNumber && [p.houseNumber];
    if (typeof houses === 'string') houses=houses.split(/[\s,;]+/).filter(Boolean);
    if (path==='/api/warehouse/location/release' && p.locationId) {
        houses=(db.warehouseMap?.locations || []).find(l=>l.id===p.locationId)?.occupiedBy?.map(o=>o.houseNumber);
    }
    if (p.master && !houses) return (db.jobs || []).filter(j=>clean(j.mawbNumber||j.masterNumber)===clean(p.master)&&(!p.flightNo || j.flightNo===p.flightNo));
    return (houses || []).map(h=>db.jobs.find(j=>j.houseNumber===h)).filter(Boolean);
}
function enforceMovement(db,path,p) {
    for (const job of movementJobs(db,path,p)) {
        inbound.assertNotHeld(job);
        // Core cargo gates must not depend on a rollout flag or a client flag.
        // Receiving put-away (until the receipt is closed) needs the tag; QC is then done at the Location.
        // Every other move, and any move after closing, still needs QC approval.
        if (inboundPutawayPaths.has(path) && !job.inboundClosedAt && !approved(job)) assertTagged(job);
        else assertApproved(job);
        // Lithium: document + Console Office scan before goods leave storage.
        if (require('./lithium-control.cjs').releasesGoods(path,p)) {
            require('./lithium-control.cjs').assertReleased(db,job);
            require('./pair-scan.cjs').assertCurrent(job);
        }
        if (!inboundPutawayPaths.has(path) && path !== '/api/warehouse/location/release') require('./inbound-receipts.cjs').assertReceiptComplete(job);
        if(inboundPutawayPaths.has(path))inbound.assertPutaway(db,job,p);
        if (relocates(db,job,path,p)) p.moveScan = moveScan(db,job,p);
        if (p.trackType && p.trackType!==(job.trackType||'Single')) fail('ข้อมูลแท็กเปลี่ยน ต้องลงทะเบียนและสแกน QC ใหม่ก่อนย้าย');
    }
}
module.exports={tagRead,labelCode,moveScan,relocates,tagPlan,approvalPlan,applyTag,approved,tagged,assertTagged,assertApproved,assertStoredLocation,enforceMovement,movementPaths};
