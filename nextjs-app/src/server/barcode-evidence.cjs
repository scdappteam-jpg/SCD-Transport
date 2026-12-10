/* eslint-disable @typescript-eslint/no-require-imports -- server scanner adapter */
const crypto=require('node:crypto');
const {evidence}=require('./operations-control.cjs');
const {readScannerResponse}=require('./scanner-response.cjs');
const localReader=require('./barcode-reader-local.cjs');
async function scanImage(file,url,fetcher=fetch) {
    evidence(file,'ภาพบาร์โค้ด');
    if (!String(file.mimeType).startsWith('image/')) throw Object.assign(new Error('QA รับเฉพาะรูปบาร์โค้ด ไม่รับ PDF'),{statusCode:422});
    const bytes=Buffer.from(file.base64.split(',').pop(),'base64');
    const form=new FormData();form.append('image',new Blob([bytes],{type:file.mimeType}),'barcode.png');
    form.append('strict_barcode','true');
    let response=null;
    try { response=await fetcher(url,{method:'POST',body:form,signal:AbortSignal.timeout(30000)}); }
    catch { response=null; }
    // Python scan service down or unreachable (Node says only "fetch failed"): read it in the app instead.
    const result=response?await readScannerResponse(response):await readLocal(bytes,true);
    if (result.strictBarcode!==true) throw Object.assign(new Error('บริการสแกนยังไม่รองรับโหมด Barcode-only สำหรับ QA'),{statusCode:503});
    if (!Array.isArray(result.barcodes)||!result.barcodes.length) throw Object.assign(new Error('ไม่พบบาร์โค้ดในภาพ กรุณาสแกนใหม่'),{statusCode:422});
    return {barcodes:result.barcodes,imageHash:crypto.createHash('sha256').update(bytes).digest('hex')};
}
// Tag / QA photo: an attachment only. The barcode is checked by the live scan elsewhere, so the
// photo is not read; its hash still stops the same photo being reused (pair tags, tagger vs QA).
function photoEvidence(file) {
    evidence(file,'รูปแท็ก');
    if (!String(file.mimeType).startsWith('image/')) throw Object.assign(new Error('รับเฉพาะรูปภาพ ไม่รับ PDF'),{statusCode:422});
    const bytes=Buffer.from(String(file.base64).split(',').pop(),'base64');
    return {photoOnly:true,imageHash:crypto.createHash('sha256').update(bytes).digest('hex')};
}
async function readLocal(bytes,strictBarcode) {
    try { return await localReader.readImage(bytes,{strictBarcode}); }
    catch { throw Object.assign(new Error('ระบบอ่านบาร์โค้ดไม่ทำงานตอนนี้ กรุณาลองใหม่ หรือแจ้งผู้ดูแลระบบ'),{statusCode:503,code:'SCANNER_UNAVAILABLE'}); }
}
module.exports={scanImage,photoEvidence,readLocal};
