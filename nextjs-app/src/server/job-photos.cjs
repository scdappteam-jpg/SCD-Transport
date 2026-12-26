// Every photo and file attached to one House, grouped by work stage, so the team can see,
// open and save them from the web and the phone. Files are those in db.attachments.

// Roles that follow jobs. Drivers and customers are left out (drivers see their own jobs elsewhere).
const VIEW_ROLES = ['Admin', 'Executive', 'CS', 'Team_Transport', 'WH3_TeamLeader', 'WH_Staff', 'Tagging_Staff',
    'QA_Inspector', 'Check_House', 'Console_Office', 'Terminal', 'Billing'];

const STAGES = [
    { key: 'pickup', th: 'รับสินค้าจากลูกค้า' },
    { key: 'wh3', th: 'ถึง WH3 · ลงของ' },
    { key: 'inbound', th: 'รับเข้าคลัง · เอกสาร' },
    { key: 'quality', th: 'ติดแท็ก · QC' },
    { key: 'outbound', th: 'เตรียมส่งออก' },
    { key: 'terminal', th: 'Terminal · สนามบิน' },
    { key: 'billing', th: 'วางบิล' },
    { key: 'other', th: 'อื่น ๆ' }
];

// fileType → [stage, Thai label]
const TYPES = {
    PickupArrivalPhoto: ['pickup', 'ถึงจุดรับสินค้า'],
    ProductImage: ['pickup', 'รูปสินค้า'],
    CargoForm: ['pickup', 'ใบ Cargo Pickup Form'],
    CargoPickupForm: ['pickup', 'ใบ Cargo Pickup Form'],
    SignedCargoForm: ['pickup', 'ใบรับสินค้าที่เซ็นแล้ว'],
    DoorClosedAudit: ['pickup', 'ปิดประตูรถ'],
    PickupDoorClosedPhoto: ['pickup', 'ปิดประตูรถ'],
    AirportArrivalPhoto: ['pickup', 'ถึงสนามบิน'],
    WH3ArrivalPhoto: ['wh3', 'ถึง WH3'],
    ReleaseDocument: ['wh3', 'ใบตรวจปล่อย'],
    WH3UnloadEvidence: ['wh3', 'ลงของที่ Dock'],
    InboundDocument: ['inbound', 'เอกสารรับเข้า (Invoice)'],
    InboundEvidence: ['inbound', 'ใบ Pickup / หลักฐาน EI'],
    ReceiptCorrectionInvoice: ['inbound', 'เอกสารขอแก้ยอด'],
    InboundHoldEvidence: ['inbound', 'หลักฐานพักงาน'],
    InboundHoldDecision: ['inbound', 'ผลตรวจงานที่พัก'],
    TaggingBarcodeEvidence: ['quality', 'รูปติดแท็ก'],
    QABarcodeEvidence: ['quality', 'รูป QC ตรวจแท็ก'],
    ReturnEvidence: ['outbound', 'หลักฐานคืนของ'],
    LithiumDocument: ['outbound', 'เอกสาร Lithium'],
    DGDocument: ['outbound', 'เอกสาร DG'],
    WH3PreDispatchEvidence: ['outbound', 'ตรวจก่อนปล่อยของ'],
    CargoTransferSigned: ['terminal', 'ใบ Cargo ที่ Terminal เซ็นแล้ว'],
    OutboundQcPhoto: ['outbound', 'QC ขาออก ก่อนขึ้นรถ'],
    TerminalRejectDocument: ['terminal', 'เอกสาร Reject จาก Terminal'],
    TerminalRejectCollected: ['terminal', 'รับของ Reject กลับจาก Terminal'],
    CargoTransferReturned: ['outbound', 'ใบโอนสินค้า (คืน)'],
    CargoTransferPermit: ['outbound', 'ใบอนุญาตโอนสินค้า'],
    CargoTransferLithium: ['outbound', 'ใบโอนสินค้า Lithium'],
    OutboundDocument: ['outbound', 'เอกสารหยิบของ'],
    EISignProof: ['outbound', 'หลักฐาน EI เซ็น'],
    PreLoadPhoto: ['outbound', 'ก่อนขึ้นของ'],
    DriverDepartPhoto: ['outbound', 'คนขับ: ปิดประตู ออกจาก WH3'],
    LoadingDetail: ['outbound', 'รายละเอียดการขึ้นของ'],
    TransportEventEvidence: ['terminal', 'หลักฐานระหว่างขนส่ง'],
    TerminalQueueEvidence: ['terminal', 'คิว Terminal'],
    TerminalArrivalEvidence: ['terminal', 'ถึง Terminal'],
    DriverTerminalGatePhoto: ['terminal', 'คนขับ: ถึงทางเข้า Terminal'],
    DriverDoorOpenPhoto: ['terminal', 'คนขับ: เปิดประตูลงของ'],
    DriverUnloadDonePhoto: ['terminal', 'คนขับ: ลงของเสร็จ'],
    DriverReturnDocPhoto: ['terminal', 'คนขับ: เอกสารส่งกลับ WH3'],
    MasterWeightSlip: ['terminal', 'ใบชั่งน้ำหนัก'],
    MasterXRayEvidence: ['terminal', 'X-Ray'],
    MasterReXRayEvidence: ['terminal', 'X-Ray ซ้ำ'],
    InvoiceEmailAttachment: ['billing', 'ไฟล์แนบอีเมลวางบิล'],
    InvoiceDocument: ['billing', 'ใบแจ้งหนี้'],
    CustomsReturnRequest: ['other', 'คำขอคืนศุลกากร'],
    CSApprovalEvidence: ['other', 'หลักฐาน CS อนุมัติ'],
    FieldPhoto: ['other', 'รูปหน้างาน'],
    FieldDocument: ['other', 'เอกสารหน้างาน']
};

function typeInfo(fileType) {
    const t = String(fileType || '');
    if (TYPES[t]) return TYPES[t];
    if (/^LoadingDetail_\d+$/.test(t)) return ['outbound', 'รายละเอียดการขึ้นของ'];
    if (/^PalletPhoto_\d+$/.test(t)) return ['outbound', 'รูปพาเลท'];
    if (/DocumentFileIds?$|Document$/.test(t)) return ['other', 'เอกสาร'];
    return ['other', t || 'ไฟล์'];
}

// Which stage the job is in now (highlighted in the gallery).
const STATUS_STAGE = {
    Pending: 'pickup', Assigned: 'pickup', ArrivedAtPickup: 'pickup', Loading: 'pickup', PickedUp: 'pickup',
    ReturningWH3: 'pickup', AwaitingReleaseDocument: 'wh3', WaitingForDock: 'wh3', ReceivedAtWH3: 'wh3',
    DocumentChecked: 'inbound', PendingEI: 'inbound', InboundOpened: 'inbound', HouseIdentified: 'quality', Stored: 'quality',
    ReadyForTerminal: 'outbound', OutboundLocated: 'outbound', OutboundPicking: 'outbound', EIApproved: 'outbound',
    AOTQueueBooked: 'terminal', AOTQueueApproved: 'terminal', GoodsLoaded: 'terminal', TerminalArrived: 'terminal',
    WeightDimensionRecorded: 'terminal', XRayPassed: 'terminal', XRayHold: 'terminal', ReXRayRequired: 'terminal',
    PackingConsolidation: 'terminal', ReadyForBilling: 'billing', PendingBillingReview: 'billing', BillingReviewed: 'billing',
    InvoiceDrafted: 'billing', InvoiceSent: 'billing', Billed: 'billing', Completed: 'billing'
};

// Who saved a file, where the job keeps it: tag and QC records list their file ids.
function knownUploaders(job) {
    const by = new Map();
    const add = (ids, user) => { if (user) for (const id of ids || []) if (!by.has(id)) by.set(id, user); };
    add(job.tagInspection && job.tagInspection.fileIds, job.tagInspection && job.tagInspection.taggedBy);
    add(job.qaApproval && job.qaApproval.fileIds, job.qaApproval && job.qaApproval.approvedBy);
    for (const h of job.qaHistory || []) add(h.fileIds, h.approvedBy || h.by);
    if (job.inboundHold) {
        add(job.inboundHold.fileIds, job.inboundHold.by || job.inboundHold.requestedBy);
        add(job.inboundHold.decisionFileIds, job.inboundHold.decidedBy);
    }
    return by;
}

// Otherwise, the one person whose activity on this House was saved within 15 seconds of the file.
function uploaderFromLogs(logs, createdAt) {
    const t = Date.parse(createdAt || '');
    if (!Number.isFinite(t)) return '';
    const users = new Set();
    for (const l of logs) {
        const lt = Date.parse(l.createdAt || '');
        if (Number.isFinite(lt) && Math.abs(lt - t) <= 15000 && l.userId) users.add(l.userId);
    }
    return users.size === 1 ? [...users][0] : '';
}

function extension(file) {
    const m = /\.([a-z0-9]{2,5})$/i.exec(String(file.url || ''));
    if (m) return m[1].toLowerCase();
    return ({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' })[file.mimeType] || 'jpg';
}

function list(db, job) {
    const house = job.houseNumber;
    const logs = (db.activityLogs || []).filter(l => l.houseNumber === house);
    const known = knownUploaders(job);
    const userName = id => {
        const u = (db.users || []).find(x => x.id === id);
        return u ? u.id + (u.name ? ' · ' + u.name : '') : (id || '');
    };
    const files = (db.attachments || [])
        .filter(f => f.houseNumber === house && f.url)
        .map(f => {
            const [stage, label] = typeInfo(f.fileType);
            const byId = known.get(f.fileId) || uploaderFromLogs(logs, f.createdAt);
            const ext = extension(f);
            return {
                fileId: f.fileId, fileType: f.fileType || '', label, stage, url: f.url,
                mimeType: f.mimeType || '', isImage: ext !== 'pdf' && !/pdf/i.test(f.mimeType || ''),
                createdAt: f.createdAt || '', by: byId ? userName(byId).trim() : ''
            };
        })
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const groups = STAGES.map(s => ({ key: s.key, th: s.th, files: files.filter(f => f.stage === s.key) }));
    return {
        houseNumber: house,
        customerName: job.customerName || '',
        status: job.status || '',
        currentStage: STATUS_STAGE[job.status] || '',
        total: files.length,
        groups
    };
}

// File name inside the ZIP: "02-wh3/20261210-0930_WH3ArrivalPhoto_FILE-....jpg" (ASCII, sorts by stage then time).
function zipName(file, groupIndex) {
    const d = new Date(file.createdAt);
    const stamp = Number.isFinite(d.getTime())
        ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
            .format(d).replace(/[-:]/g, '').replace(', ', '-')
        : 'nodate';
    const safe = v => String(v || '').replace(/[^A-Za-z0-9_-]+/g, '');
    const ext = extension(file);
    return String(groupIndex + 1).padStart(2, '0') + '-' + file.stage + '/' + stamp + '_' + (safe(file.fileType) || 'file') + '_' + safe(file.fileId) + '.' + ext;
}

module.exports = { VIEW_ROLES, STAGES, TYPES, STATUS_STAGE, typeInfo, list, zipName, uploaderFromLogs };
