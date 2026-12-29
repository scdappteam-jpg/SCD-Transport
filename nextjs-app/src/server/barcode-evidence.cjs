/* eslint-disable @typescript-eslint/no-require-imports -- server scanner adapter */
const crypto=require('node:crypto');
const {evidence}=require('./operations-control.cjs');
const {readScannerResponse}=require('./scanner-response.cjs');
const localReader=require('./barcode-reader-local.cjs');
async function scanImage(file,url,fetcher=fetch) {
    evidence(file,'ภาพบาร์โค้ด');
    if (!String(file.mimeType).startsWith('image/')) throw Object.assign(new Error('QC รับเฉพาะรูปบาร์โค้ด ไม่รับ PDF'),{statusCode:422});
    const bytes=Buffer.from(file.base64.split(',').pop(),'base64');
    const form=new FormData();form.append('image',new Blob([bytes],{type:file.mimeType}),'barcode.png');
    form.append('strict_barcode','true');
    let response=null;
    try { response=await fetcher(url,{method:'POST',body:form,signal:AbortSignal.timeout(30000)}); }
    catch { response=null; }
    // Python scan service down or unreachable (Node says only "fetch failed"): read it in the app instead.
    const result=response?await readScannerResponse(response):await readLocal(bytes,true);
    if (result.strictBarcode!==true) throw Object.assign(new Error('บริการสแกนยังไม่รองรับโหมด Barcode-only สำหรับ QC'),{statusCode:503});
    if (!Array.isArray(result.barcodes)||!result.barcodes.length) throw Object.assign(new Error('ไม่พบบาร์โค้ดในภาพ กรุณาสแกนใหม่'),{statusCode:422});
    return {barcodes:result.barcodes,imageHash:crypto.createHash('sha256').update(bytes).digest('hex')};
}
// Tag / QC photo: kept as evidence; its hash stops the same photo being reused (pair tags, tagger vs QC).
// The House number on it is read by tagCodes below.
function photoEvidence(file) {
    evidence(file,'รูปแท็ก');
    if (!String(file.mimeType).startsWith('image/')) throw Object.assign(new Error('รับเฉพาะรูปภาพ ไม่รับ PDF'),{statusCode:422});
    const bytes=Buffer.from(String(file.base64).split(',').pop(),'base64');
    return {photoOnly:true,imageHash:crypto.createHash('sha256').update(bytes).digest('hex')};
}
// Barcodes on a tag photo. A reader problem gives none (the person scans or types the number instead).
async function tagCodes(file,reader=localReader) {
    try { return (await reader.readImage(Buffer.from(String(file.base64).split(',').pop(),'base64'),{strictBarcode:true})).barcodes||[]; }
    catch { return []; }
}
async function readLocal(bytes,strictBarcode) {
    try { return await localReader.readImage(bytes,{strictBarcode}); }
    catch { throw Object.assign(new Error('ระบบอ่านบาร์โค้ดไม่ทำงานตอนนี้ กรุณาลองใหม่ หรือแจ้งผู้ดูแลระบบ'),{statusCode:503,code:'SCANNER_UNAVAILABLE'}); }
}
module.exports={scanImage,photoEvidence,tagCodes,readLocal};
