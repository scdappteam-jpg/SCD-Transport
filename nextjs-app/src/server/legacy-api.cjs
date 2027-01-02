const invoiceDocument = require('./invoice-document.cjs');
const billingClose = require('./billing-close.cjs');
const stateHttp = require('./state-http.cjs');
const stateCommit = require('./state-commit.cjs');
const stateBackend = require('./state-backend.cjs');
const objectStorage = require('./object-storage.cjs');
const authImport = require('./auth-import.cjs');
const personnelRead = require('./personnel-read.cjs');
const supabaseServiceAuth = require('./supabase-service-auth.cjs');
const meetingPolicy=require('./meeting-policy.cjs');
const hrSecurity = require('./hr-security.cjs');
const hrWorkflows = require('./hr-workflows.cjs');
const hrBulkImport = require('./hr-bulk-import.cjs');
const contactDirectory = require('./contact-directory.cjs');
const fleetDriverImport = require('./fleet-driver-import.cjs');
const peopleViewer = require('./people-viewer.cjs');
const userProvisioning = require('./user-provisioning.cjs');
const testAccounts = require('./test-accounts.cjs');
const { ZipArchive } = require('archiver');
const http = require("http");

const https = require("https");

const fs = require("fs");

const path = require("path");

const crypto = require("crypto");

const zlib = require("zlib");

const { createProductionRelationalMirror } = require("./production-relational-mirror.cjs");
const { consolPacking } = require("./consol-packing.cjs");
const { planShipmentMerges, applyShipmentMerges, restoreShipmentMerge, updateMergedPickup } = require("./shipment-merge.cjs");
const { autoMergeAfterImport } = require("./auto-shipment-merge.cjs");
const { planReferenceFill, applyReferenceFill, restoreReferenceFill } = require("./shipment-reference-fill.cjs");
const inboundReceipts = require("./inbound-receipts.cjs");
const inboundFlight = require("./inbound-flight.cjs");
const flightRisk = require("./flight-risk.cjs");
const consolSchedule = require("./consol-schedule.cjs");
const cargoIssuePlan = require("./cargo-issue-plan.cjs");
const shippingGuards = require("./shipping-guards.cjs");
const outboundTiming = require("./outbound-timing.cjs");
const outboundActionAccess = require("./outbound-action-access.cjs");
const shippingPresentation = require("./shipping-presentation.cjs");
const xlsxXml = require("./xlsx-xml.cjs");
const cargoTransfer = require("./cargo-transfer.cjs");
const cargoTransferPdf = require("./cargo-transfer-pdf.cjs");
const workflowIntegrity = require("./workflow-integrity.cjs");
const operationsControl = require("./operations-control.cjs");
const sharedStateMemory = require("./shared-state-memory.cjs");
const authTestMode = require("./auth-test-mode.cjs");
const testEvidence = require("./test-evidence.cjs");
const csDispatch = require("./cs-dispatch.cjs");
const pickupFlow = require("./pickup-flow.cjs");
const pickupUnitCounts = require("./pickup-unit-counts.cjs");
const pickupCountCheck = require("./pickup-count-check.cjs");
const splitLegs = require("./split-legs.cjs");
const srsAlerts = require("./srs-alerts.cjs");
const telegramNotify = require("./telegram-notify.cjs");
const importWatch = require("./import-watch.cjs");
const importFileHistory = require("./import-file-history.cjs");
const consolPlan = require("./consol-plan.cjs");
const dockLayout = require("./dock-layout.cjs");
const whGeofence = require("./wh-geofence.cjs");
const workAreaGeofence = require("./work-area-geofence.cjs");
const attendanceOvertime = require("./attendance-overtime.cjs");
const lithiumControl = require("./lithium-control.cjs");
const pieceScan = require("./piece-scan.cjs");
const truckLink = require("./truck-link.cjs");
const partialUnload = require("./partial-unload.cjs");
const eiShipping = require("./ei-shipping.cjs");
const importSchedule = require("./import-schedule.cjs");
const pairScan = require("./pair-scan.cjs");
const billingMatch = require("./billing-match.cjs");
const customsReturn = require("./customs-return.cjs");
const adminCancel = require("./admin-cancel.cjs");
const closeDeparted = require("./close-departed.cjs");
const shippingDocStatus = require("./shipping-doc-status.cjs");
const attachmentStorageService = require("./attachment-storage.cjs");
const warehouseReservationList = require("./warehouse-reservation-list.cjs");
const meetingApi = require("./meeting-api.cjs");
const jobPhotos = require("./job-photos.cjs");
const photoThumbs = require("./photo-thumbs.cjs");
const attendanceDeviceAuth = require("./attendance-device-auth.cjs");
const adminPinReset = require("./admin-pin-reset.cjs");
const pinResetRequest = require("./pin-reset-request.cjs");
const receiptCorrection = require("./receipt-count-correction.cjs");
const attendanceSpoof = require("./attendance-spoof-flags.cjs");
const attendanceShift = require("./attendance-shift.cjs");
const staffAccess = require("./staff-access.cjs");
const bulkRole = require("./bulk-role.cjs");
const attendanceFailures = require("./attendance-failures.cjs");
const attendancePhotoUpload = require("./attendance-photo-upload.cjs");
const attendanceRecheckin = require("./attendance-recheckin.cjs");
const outboundDriverLeg = require("./outbound-driver-leg.cjs");
const outboundDocuments = require("./outbound-documents.cjs");
const terminalReject = require("./terminal-reject.cjs");
const terminalInspection = require("./terminal-inspection.cjs");
const driverPickupSignal = require("./driver-pickup-signal.cjs");
const attendanceDashboard = require("./attendance-dashboard.cjs");
const sessionPolicy = require("./session-policy.cjs");
const mobileOnly = require("./mobile-only.cjs");
const livePhoto = require("./live-photo.cjs");
const attendanceSelfie = require("./attendance-selfie.cjs");
const hrApprovals = require("./hr-approvals.cjs");
const hrAbsence = require("./hr-absence.cjs");
const myProfile = require("./my-profile.cjs");
const sickCertificate = require("./sick-certificate.cjs");
const dockAutoRelease = require("./dock-auto-release.cjs");
const eiScope = require("./ei-scope.cjs");
const storageAccess = require("./storage-access.cjs");
const personHistory = require("./person-history.cjs");
const mapTiles = require("./map-tiles.cjs");
const warehouseInbound = require("./warehouse-inbound.cjs");
const freeSlots = require("./free-slots.cjs");
const meetingDriver = require("./meeting-driver-policy.cjs");
const warehouseQuality = require("./warehouse-quality.cjs");
const dockPlanning = require("./dock-planning.cjs");
const dockReadiness = require("./dock-readiness.cjs");
const dockSetPlate = require("./dock-set-plate.cjs");
const dockAutoDispatch = require('./dock-auto-dispatch.cjs');
const dockDisplay = require('./dock-display.cjs');
const dockVehicleGroup = require('./dock-vehicle-group.cjs');
const driverDock = require('../../public/legacy/driver-dock-core.js');
const driverDockEvents = require('./driver-dock-events.cjs');
const inboundAttachments = require('./inbound-attachments.cjs');
const releaseDocuments = require('./release-documents.cjs');
const startAtWh3 = require('./start-at-wh3.cjs');
const currentFeedPolicy = require('./current-feed-policy.cjs');
const masterRehearsal = require('./master-rehearsal.cjs');
const customerMerge = require('./customer-merge.cjs');
const testMasterMute = require('./test-master-mute.cjs');

const PORT = Number(process.env.PORT || 3e3);

const HOST = process.env.HOST || "0.0.0.0";

const TZ = "Asia/Bangkok";
const bangkokLabelFormatter = new Intl.DateTimeFormat("th-TH", {timeZone: TZ, dateStyle: "short", timeStyle: "short"});
const bangkokHourFormatter = new Intl.DateTimeFormat("en-US", {timeZone: TZ, hour: "2-digit", hour12: false});

const ROOT = path.resolve(__dirname, "../..");

const HTTPS_KEY_FILE = process.env.HTTPS_KEY_FILE || path.join(ROOT, "certs", "key.pem");

const HTTPS_CERT_FILE = process.env.HTTPS_CERT_FILE || path.join(ROOT, "certs", "cert.pem");

const ENABLE_HTTPS = process.env.ENABLE_HTTPS === "1" || process.env.ENABLE_HTTPS === "true";

let DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");

let STORAGE_DIR = process.env.STORAGE_DIR ? path.resolve(process.env.STORAGE_DIR) : path.join(ROOT, "storage");

let INVOICE_DIR = path.join(STORAGE_DIR, "invoices");

let DB_FILE = path.join(DATA_DIR, "db.json");

let IMPORT_FEED_DIR = process.env.IMPORT_FEED_DIR || path.join(DATA_DIR, "import-feed");

const IMPORT_INTERVAL_MS = Number(process.env.IMPORT_INTERVAL_MS || 2 * 60 * 60 * 1e3);

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");

const SUPABASE_KEY = supabaseServiceAuth.serviceKey();

const SUPABASE_STATE_TABLE = process.env.SUPABASE_STATE_TABLE || "app_state";
// Where durable file copies live: "supabase" (default, unchanged) or "local"
// (STORAGE_OBJECT_DIR, same object paths as the Supabase bucket).  Separate
// from STATE_BACKEND.  A wrong value stops the server.
const STORAGE_CONFIG = objectStorage.resolve(process.env, { storageDir: STORAGE_DIR });
const objectStore = objectStorage.createObjectStore({ backend: STORAGE_CONFIG.backend, url: SUPABASE_URL, key: SUPABASE_KEY, dir: STORAGE_CONFIG.dir });
const durableAttachments = attachmentStorageService.createStorage({ store: objectStore });

const SUPABASE_STATE_ID = process.env.SUPABASE_STATE_ID || "scd-transport";

// Where the shared state document lives: "supabase" (default, unchanged) or
// "postgres" (DATABASE_URL).  Attachments and password sign-in still use
// Supabase until they move separately.  A wrong value stops the server.
const STATE_BACKEND = stateBackend.resolve(process.env);
const postgresStateRequest = STATE_BACKEND === "postgres"
    ? stateBackend.createPostgresRequest({ query: (text, values) => stateBackend.createPoolOnce(process.env.DATABASE_URL).query(text, values), table: SUPABASE_STATE_TABLE })
    : null;
const STATE_BACKEND_LABEL = STATE_BACKEND === "postgres" ? "PostgreSQL" : "Supabase";

// app_state is the production source of truth.  The relational mirror is an
// optional migration/reporting bridge and can generate a large amount of
// outbound traffic when it mirrors a busy operational database.  Keep it
// opt-in so a missing environment value can never exhaust Render bandwidth.
const RELATIONAL_MIRROR_ENABLED = String(process.env.RELATIONAL_MIRROR_ENABLED || "false").toLowerCase() === "true";

// A worker must not ask Supabase for the version document on every request.
// Local writes update dbCache immediately; this only controls how quickly a
// different warm worker observes another worker's change.
const SUPABASE_STATE_CHECK_INTERVAL_MS = Math.max(5000, Number(process.env.SUPABASE_STATE_CHECK_INTERVAL_MS || 15000));
// Who checks passwords of accounts that Supabase Auth used to check:
// "supabase" (default, unchanged) or "local" (bcrypt hashes exported from
// Supabase, AUTH_IMPORT_FILE).  A wrong value or unreadable file stops the server.
const AUTH_CONFIG = authImport.resolve(process.env);
const localManagedAuth = AUTH_CONFIG.backend === "local" ? authImport.createLocalAuth({ imported: authImport.loadImport(AUTH_CONFIG.file) }) : null;
if (AUTH_CONFIG.rollback) console.log(`[auth] Rollback from local sign-in: passwords set between ${new Date(AUTH_CONFIG.rollback.since).toISOString()} and ${new Date(AUTH_CONFIG.rollback.until).toISOString()} need an Admin reset.`);
if (localManagedAuth) console.log(`[auth] Local sign-in for imported accounts: ${localManagedAuth.summary.accounts} accounts, ${localManagedAuth.summary.withoutHash - localManagedAuth.summary.suspended} need recovery, ${localManagedAuth.summary.suspended} suspended, ${localManagedAuth.summary.localAccounts} local-only.`);
const SUPABASE_AUTH_TIMEOUT_MS = Math.max(3000, Number(process.env.SUPABASE_AUTH_TIMEOUT_MS || 12000));

// Production must fail closed.  The old SCD_SERVER_AUTH_REQUIRED=false flag
// existed during the migration and must not be able to reopen the operational
// API.  Local test environments may opt out only with this explicit name.
const SERVER_AUTH_REQUIRED = String(process.env.SCD_ALLOW_INSECURE_NO_AUTH || "false").toLowerCase() !== "true";

let SERVER_PASSWORD_HASHES = {};
try { SERVER_PASSWORD_HASHES = JSON.parse(process.env.SCD_AUTH_PASSWORD_HASHES || "{}"); } catch (_) { SERVER_PASSWORD_HASHES = {}; }

const SCAN_SERVICE_URL = process.env.SCAN_SERVICE_URL || "http://localhost:5000/scan";

const CARTRACK_BASE_URL = (process.env.CARTRACK_BASE_URL || "").replace(/\/$/, "");

const CARTRACK_USERNAME = process.env.CARTRACK_USERNAME || "";

const CARTRACK_PASSWORD = process.env.CARTRACK_PASSWORD || "";

const CARTRACK_DEMO_ENABLED = String(process.env.CARTRACK_DEMO_ENABLED || "false").toLowerCase() === "true";

let dbCache = null;
let dbCacheUpdatedAt = "";
let lastSharedStateCheckAt = 0;

let dbPersistPromise = Promise.resolve();
let authSessionPersistPromise = Promise.resolve();

// The original app_state JSON document grew beyond Supabase's statement
// timeout once imports reached several thousand jobs.  Keep the compatibility
// document, but store its two growing collections in small sibling documents.
const STATE_CHUNK_SIZE = 300;
const STATE_CHUNK_VERSION = 1;
let persistedChunkHashes = { jobs: [], alerts: [] };

const relationalMirror = createProductionRelationalMirror({
    url: SUPABASE_URL,
    key: SUPABASE_KEY,
    storageDir: STORAGE_DIR,
    enabled: RELATIONAL_MIRROR_ENABLED
});

const TERMINAL_REACHED_STATUSES = new Set([ "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ]);

const FLIGHT_RISK_ALERT_STATUSES = new Set([ "DueToday", "Warning", "Urgent", "Critical", "Breached" ]);

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
};

function ensureRuntimeFiles() {
    try {
        fs.mkdirSync(DATA_DIR, {
            recursive: true
        });
        fs.mkdirSync(STORAGE_DIR, {
            recursive: true
        });
        fs.mkdirSync(INVOICE_DIR, {
            recursive: true
        });
        fs.mkdirSync(IMPORT_FEED_DIR, {
            recursive: true
        });
    } catch (err) {
        console.warn(`[runtime] Cannot write DATA_DIR/STORAGE_DIR (${err.code || err.message}). Falling back to project-local data folders.`);
        DATA_DIR = path.join(ROOT, "data");
        STORAGE_DIR = path.join(ROOT, "storage");
        INVOICE_DIR = path.join(STORAGE_DIR, "invoices");
        DB_FILE = path.join(DATA_DIR, "db.json");
        IMPORT_FEED_DIR = process.env.IMPORT_FEED_DIR || path.join(DATA_DIR, "import-feed");
        fs.mkdirSync(DATA_DIR, {
            recursive: true
        });
        fs.mkdirSync(STORAGE_DIR, {
            recursive: true
        });
        fs.mkdirSync(INVOICE_DIR, {
            recursive: true
        });
        fs.mkdirSync(IMPORT_FEED_DIR, {
            recursive: true
        });
    }
    const bundledDb = path.join(ROOT, "data", "db.json");
    const shouldSeedFromBundle = String(process.env.SEED_BUNDLE_DB || "").toLowerCase() === "true";
    if (shouldSeedFromBundle && fs.existsSync(bundledDb)) {
        if (fs.existsSync(DB_FILE)) {
            fs.copyFileSync(DB_FILE, DB_FILE + ".before-bundle-seed");
        }
        fs.copyFileSync(bundledDb, DB_FILE);
        return;
    }
    if (!fs.existsSync(DB_FILE)) {
        if (path.resolve(bundledDb) !== path.resolve(DB_FILE) && fs.existsSync(bundledDb)) {
            fs.copyFileSync(bundledDb, DB_FILE);
            return;
        }
        const now = (new Date).toISOString();
        const seed = {
            users: [ {
                id: "u_driver_01",
                role: "Driver",
                name: "คนขับ A",
                status: "Active"
            }, {
                id: "u_wh_01",
                role: "WH_Staff",
                name: "พนักงาน WH3",
                status: "Active"
            }, {
                id: "u_wh_leader_01",
                role: "WH3_TeamLeader",
                name: "หัวหน้า WH3",
                status: "Active"
            }, {
                id: "u_transport_01",
                role: "Team_Transport",
                name: "ทีม Transport",
                status: "Active"
            }, {
                id: "u_ei_01",
                role: "EI_Customer",
                name: "EI / Customer",
                status: "Active"
            }, {
                id: "u_checkhouse_01",
                role: "Check_House",
                name: "Check House",
                status: "Active"
            }, {
                id: "u_terminal_01",
                role: "Terminal",
                name: "Terminal Lead",
                status: "Active"
            }, {
                id: "u_billing_01",
                role: "Billing",
                name: "บัญชี",
                status: "Active"
            }, {
                id: "u_admin_01",
                role: "Admin",
                name: "Admin / แอดมิน",
                status: "Active"
            }, {
                id: "u_cs_01",
                role: "CS",
                name: "CS / ลูกค้าสัมพันธ์",
                status: "Active"
            }, {
                id: "u_exec_01",
                role: "Executive",
                name: "ผู้บริหาร",
                status: "Active"
            } ],
            customers: [ {
                id: "c_wd",
                name: "WD Export Co., Ltd.",
                taxId: "0105559000001",
                billingEmail: "billing@example.com",
                creditTerm: 30
            }, {
                id: "c_general",
                name: "General Air Cargo",
                taxId: "0105559000002",
                billingEmail: "finance@example.com",
                creditTerm: 15
            } ],
            locations: [ {
                id: "A-01",
                status: "Available",
                currentHouseId: ""
            }, {
                id: "A-02",
                status: "Available",
                currentHouseId: ""
            }, {
                id: "B-01",
                status: "Occupied",
                currentHouseId: "H-1002"
            } ],
            jobs: [ {
                id: "JOB-1001",
                houseNumber: "H-1001",
                customerId: "c_wd",
                customerName: "WD Export Co., Ltd.",
                flightNo: "TG640",
                flightTime: addHoursIso(7),
                status: "Pending",
                driverId: "u_driver_01",
                routeType: "WH3",
                productType: "Lithium",
                requiresLithiumDocs: true,
                xrayStatus: "Pending",
                loadingDetailUploaded: false,
                readyForBilling: false,
                amount: 12500,
                createdAt: now,
                updatedAt: now
            }, {
                id: "JOB-1002",
                houseNumber: "H-1002",
                customerId: "c_general",
                customerName: "General Air Cargo",
                flightNo: "BFS210",
                flightTime: addHoursIso(3),
                status: "Inbound",
                driverId: "u_driver_01",
                routeType: "CrossDock",
                productType: "General",
                requiresLithiumDocs: false,
                xrayStatus: "Passed",
                loadingDetailUploaded: false,
                readyForBilling: false,
                amount: 8300,
                createdAt: now,
                updatedAt: now
            } ],
            activityLogs: [],
            attachments: [],
            alerts: [],
            billing: []
        };
        writeDb(seed);
    }
}

function addHoursIso(hours) {
    return new Date(Date.now() + hours * 60 * 60 * 1e3).toISOString();
}

/* ══════════ งานบริการรายวัน (เตรียมวางบิล) ══════════ */
const SERVICE_RATE_DEFAULTS = {
    open: 50,           // เปิดตรวจ บาท/ชิ้น
    strap: 90,          // รัดสายรัด บาท/ชิ้น
    wrap: 350,          // พันฟิล์ม บาท/ชิ้น
    cable: 500,         // สลิงเหล็ก บาท/ชิ้น
    wrappingUnit: 160,  // Google wrapping บาท/หน่วย
    pallet120x100: 162, // พาเลทค้างคลัง บาท/ใบ/รอบ
    pallet120x80: 152,
    loadBFS: 0.6,       // งานโหลด บาท/กก.
    loadTG: 0.9,
    loadINTER: 0.9
};

const SERVICE_TYPES = {
    inspect: "เปิดตรวจ",
    wrapping: "Wrapping",
    stock: "พาเลทค้างคลัง",
    load: "งานโหลด"
};

function serviceRates(db) {
    db.serviceRates ||= {};
    for (const key of Object.keys(SERVICE_RATE_DEFAULTS)) {
        if (typeof db.serviceRates[key] !== "number") db.serviceRates[key] = SERVICE_RATE_DEFAULTS[key];
    }
    return db.serviceRates;
}

function serviceAmount(rates, rec) {
    const n = v => Number(v || 0);
    if (rec.type === "inspect") {
        return n(rec.palletQty) * n(rec.palletRate) + n(rec.openQty) * rates.open + n(rec.strapQty) * rates.strap
             + n(rec.wrapQty) * rates.wrap + n(rec.cableQty) * rates.cable;
    }
    if (rec.type === "wrapping") return n(rec.qty) * rates.wrappingUnit;
    if (rec.type === "stock") {
        const rate = rec.palletSize === "120*80" ? rates.pallet120x80 : rates.pallet120x100;
        return n(rec.qty) * rate;
    }
    if (rec.type === "load") {
        const rate = rec.station === "BFS" ? rates.loadBFS : (rec.station === "TG" ? rates.loadTG : rates.loadINTER);
        return n(rec.weightKg) * rate;
    }
    return 0;
}

function serviceNormalize(db, rec) {
    const out = { ...rec };
    // ยอดถูกล็อกไว้ตอนบันทึก — แก้ตารางเรทภายหลังจะไม่ย้อนไปเปลี่ยนบิลเก่า
    out.amount = typeof rec.amount === "number"
        ? rec.amount
        : Math.round(serviceAmount(serviceRates(db), rec) * 100) / 100;
    out.typeLabel = SERVICE_TYPES[rec.type] || rec.type;
    return out;
}

function serviceFiltered(db, query) {
    const from = query.from || "";
    const to = query.to || "";
    const type = query.type || "";
    const customer = String(query.customer || "").trim().toLowerCase();
    return (db.serviceRecords || []).filter(rec => {
        if (from && String(rec.date || "") < from) return false;
        if (to && String(rec.date || "") > to) return false;
        if (type && rec.type !== type) return false;
        if (customer && !String(rec.customerName || "").toLowerCase().includes(customer)) return false;
        return true;
    }).map(rec => serviceNormalize(db, rec));
}

function serviceSummary(rows) {
    const byCustomer = {};
    const byDay = {};
    const byType = { inspect: 0, wrapping: 0, stock: 0, load: 0 };
    let total = 0;
    for (const r of rows) {
        const cust = r.customerName || "(ไม่ระบุลูกค้า)";
        byCustomer[cust] ||= { customerName: cust, inspect: 0, wrapping: 0, stock: 0, load: 0, total: 0, count: 0 };
        byCustomer[cust][r.type] = (byCustomer[cust][r.type] || 0) + r.amount;
        byCustomer[cust].total += r.amount;
        byCustomer[cust].count += 1;
        byDay[r.date] ||= { date: r.date, inspect: 0, wrapping: 0, stock: 0, load: 0, total: 0 };
        byDay[r.date][r.type] = (byDay[r.date][r.type] || 0) + r.amount;
        byDay[r.date].total += r.amount;
        byType[r.type] = (byType[r.type] || 0) + r.amount;
        total += r.amount;
    }
    const round = o => { for (const k of Object.keys(o)) if (typeof o[k] === "number") o[k] = Math.round(o[k] * 100) / 100; return o; };
    return {
        byCustomer: Object.values(byCustomer).map(round).sort((a, b) => b.total - a.total),
        byDay: Object.values(byDay).map(round).sort((a, b) => String(a.date).localeCompare(String(b.date))),
        byType: round(byType),
        total: Math.round(total * 100) / 100,
        count: rows.length
    };
}

// Bay layout lives in dock-layout.cjs (8 bays: D1–D5 outbound, D6–D8 inbound).

function dockBayList(db) {
    if (!db.dock || !Array.isArray(db.dock.bays) || !db.dock.bays.length) {
        db.dock ||= {};
        db.dock.bays = dockLayout.defaults();
    }
    return db.dock.bays;
}

function dockFindBay(db, bayId) {
    const key = String(bayId || "").trim().toUpperCase();
    return dockBayList(db).find(bay => String(bay.id).toUpperCase() === key
        || String(bay.name).replace(/\s+/g, "").toUpperCase() === key.replace(/\s+/g, "")) || null;
}

/* เสนอช่องเทียบที่เหมาะที่สุด: ว่างอยู่ + โซนใกล้ช่องเก็บปลายทาง */
function dockSuggestBay(db, job) {
    if (meetingPolicy.active(db,[job])) return dockPlanning.suggest(db,job,dockVehicleGroup.entryForHouse(db.dock?.queue,job?.houseNumber));
    // Only bays that take this kind of truck (inbound D6–D8, outbound D1–D5);
    // suggesting D1 to an inbound truck made the manual call fail.
    const entry = dockVehicleGroup.entryForHouse(db.dock?.queue, job?.houseNumber) || {};
    const type = dockPlanning.kind(job, entry);
    const bays = dockBayList(db).filter(bay => bay.status === "Available" && !bay.houseNumber && !dockLayout.isRetired(bay) && dockLayout.accepts(bay, type));
    if (!bays.length) return null;
    const target = String(job && (job.locationId || job.plannedLocationId) || "").trim().toUpperCase();
    const zone = target ? target.charAt(0) : "";
    return bays.find(bay => zone && String(bay.zone).toUpperCase() === zone) || bays[0];
}

function dockNormalizeQueue(db) {
    return dockVehicleGroup.normalizeQueue(db);
}

function dockBoard(db) {
    dockNormalizeQueue(db);
    const bays = dockBayList(db).map(bay => {
        const groupedJobs=dockVehicleGroup.forHouses(db,dockVehicleGroup.houses(bay));
        const job = groupedJobs[0] || null;
        return {
            ...bay,
            customerName: job ? job.customerName : "",
            pieceCount: groupedJobs.reduce((sum,item)=>sum+(Number(item.pieceCount)||0),0) || (job ? job.pieceCount : ""),
            packageCounts: shippingPresentation.packageCounts(groupedJobs),
            houseCount: groupedJobs.length,
            locationId: job ? job.locationId : "",
            flightNo: job ? job.flightNo : ""
        };
    });
    // Same order the system calls trucks in (auto-call, manual "most urgent first" check, TV display),
    // so the board's #1 is always the truck that may be called next.
    const queue = dockPlanning.queue(db).filter(item=>dockPlanning.isActive(findJob(db,item.houseNumber),item)).map((item, index) => {
        const job = findJob(db, item.houseNumber);
        return {
            ...item,
            position: item.position || index + 1,
            customerName: job ? job.customerName : item.customerName || "",
            pieceCount: job ? job.pieceCount : item.pieceCount || "",
            packageCounts: shippingPresentation.packageCounts(dockVehicleGroup.forHouses(db,dockVehicleGroup.houses(item))),
            suggestedBayId: (dockSuggestBay(db, job) || {}).id || "",
            // Why this entry cannot be called to a bay yet (empty = ready).
            notReadyReasons: item.queueType === "Outbound" ? [] : dockReadiness.blockers(db, item),
            // Same truck has a next trip waiting: it moves up so it can unload and go.
            nextTrip: item.queueType === "Outbound" ? null : dockPlanning.nextTrip(db, dockVehicleGroup.forHouses(db, dockVehicleGroup.houses(item)))
        };
    });
    const waitMinutes = queue.map(item => {
        const ms = Date.now() - new Date(item.arrivedAt || item.createdAt || nowIso()).getTime();
        return isNaN(ms) ? 0 : Math.max(0, Math.round(ms / 6e4));
    });
    return {
        bays: bays,
        queue: queue,
        summary: {
            total: bays.length,
            available: bays.filter(bay => bay.status === "Available" && !bay.houseNumber).length,
            busy: bays.filter(bay => bay.houseNumber).length,
            reserved: bays.filter(bay => bay.status === "Reserved" && !bay.houseNumber).length,
            closed: bays.filter(bay => bay.status === "Closed").length,
            waiting: queue.length,
            avgWaitMinutes: waitMinutes.length ? Math.round(waitMinutes.reduce((a, b) => a + b, 0) / waitMinutes.length) : 0
        },
        autoDispatch: {enabled:dockAutoDispatch.enabled(db)},
        updatedAt: nowIso()
    };
}

function ensureDbShape(db) {
    db.jobs ||= [];
    db.billing ||= [];
    db.loadPlans ||= [];
    db.locations ||= [];
    db.activityLogs ||= [];
    db.attachments ||= [];
    db.importChanges ||= [];
    db.importHistory ||= [];
    db.alerts ||= [];
    db.customers ||= [];
    db.contacts ||= [];
    db.contactImports ||= [];
    db.fleetVehicles ||= [];
    db.fleetImports ||= [];
    db.attendance ||= [];
    db.taskGroups ||= [];
    db.notifications ||= [];
    db.authSessions ||= [];
    db.serviceRecords ||= [];
    serviceRates(db);
    db.dock ||= {};
    dockLayout.migrate(db);
    db.dock.queue ||= [];
    db.dock.log ||= [];
    db.hr ||= {};
    db.hr.leaveRequests ||= [];
    db.hr.otRequests ||= [];
    db.hr.employeeProfiles ||= {};
    db.hr.checkInLocations ||= [];
    db.hr.attendanceCorrections ||= [];
    db.hr.payrollProfiles ||= {};
    db.hr.payrollRuns ||= [];
    db.hr.settings ||= {};
    db.hr.settings.quotas ||= {
        sick: 30,
        personal: 6,
        vacation: 10,
        other: 0
    };
    db.hr.settings.otRates ||= {
        normal: 1.5,
        holidayWork: 2,
        holidayOt: 3
    };
    db.hr.settings.attendance ||= {
        defaultRadiusMeters: 200,
        enforceAssignedLocations: false
    };
    db.warehouseMaps ||= [];
    db.warehouseProfiles ||= [];
    db.integrations ||= {};
    for (const job of db.jobs) {
        if (!job.approvalStatus || job.mustReturnWh3 !== true || job.doorClosedPhotoRequired !== true) {
            deriveApprovalFields(db, job, {
                skipUpdatedAt: true
            });
        }
    }
}

// Warehouse maps created by the current admin UI store slots under
// warehouseMaps[].zones[].slots, while an older warehouse editor used
// warehouseMap.locations.  Inbound/outbound actions must recognise both so a
// valid slot such as A-01 is never reported as missing.
function warehouseMapLocations(db) {
    const legacyLocations = db.warehouseMap?.locations || [];
    const mappedSlots = (db.warehouseMaps || []).flatMap(map => (map.zones || []).flatMap(zone => zone.slots || []));
    return [ ...legacyLocations, ...mappedSlots ];
}

function supabaseEnabled() {
    return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function sharedStateEnabled() {
    return STATE_BACKEND === "postgres" || supabaseEnabled();
}

function stateRequest(method, query, body, options) {
    return postgresStateRequest ? postgresStateRequest(method, query, body, options) : supabaseRequest(method, query, body, options);
}

function sanitizedClone(db) {
    return sharedStateMemory.sanitizedClone(db);
}

async function supabaseRequest(method, query, body, {returnRepresentation = false} = {}) {
    const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_STATE_TABLE}${query}`;
    const payload = body ? JSON.stringify(body) : undefined;
    return stateHttp.requestJson(url, {
        method,
        headers: {
            ...supabaseServiceAuth.serviceHeaders(SUPABASE_KEY),
            "Content-Type": "application/json",
            Prefer: method === "GET" || returnRepresentation ? "return=representation" : "resolution=merge-duplicates,return=minimal"
        },
        body: payload
    }, stateHttp.limitsFor(payload));
}

function splitStateChunks(items) {
    const rows = Array.isArray(items) ? items : [];
    const chunks = [];
    for (let index = 0; index < rows.length; index += STATE_CHUNK_SIZE) chunks.push(rows.slice(index, index + STATE_CHUNK_SIZE));
    return chunks;
}

function stateChunkId(kind, index) {
    return `${SUPABASE_STATE_ID}:${kind}:${index}`;
}

function authSessionStateId() {
    return `${SUPABASE_STATE_ID}:auth-sessions`;
}

// Sign-ins save the whole session list.  Coalesce them like the state
// document: one upload carries every session added while the last one ran.
let authSessionLatest = [];
let authSessionDirty = false;
let authSessionRunning = null;

function scheduleAuthSessionPersist(sessions) {
    if (!sharedStateEnabled()) return Promise.resolve();
    authSessionLatest = Array.isArray(sessions) ? sessions : [];
    authSessionDirty = true;
    if (!authSessionRunning) authSessionRunning = authSessionPersistPromise.catch(() => {}).then(drainAuthSessionPersist);
    authSessionPersistPromise = authSessionRunning;
    return authSessionPersistPromise;
}

async function drainAuthSessionPersist() {
    try {
        while (authSessionDirty) {
            authSessionDirty = false;
            const snapshot = sanitizedClone(authSessionLatest);
            await stateRequest("POST", "", { id: authSessionStateId(), data: { sessions: snapshot }, updated_at: nowIso() });
        }
    } finally {
        authSessionRunning = null;
    }
}

async function loadAuthSessions(db) {
    const rows = await stateRequest("GET", `?id=eq.${encodeURIComponent(authSessionStateId())}&select=data`, null);
    // A sign-in whose session is still being saved is newer than the stored list.
    if (authSessionRunning || authSessionDirty) { db.authSessions = authSessionLatest; return; }
    if (Array.isArray(rows) && Array.isArray(rows[0]?.data?.sessions)) db.authSessions = rows[0].data.sessions;
}

function chunkHash(rows) {
    return crypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}

function compactStateDocument(db) {
    // scheduleSupabasePersist already owns an isolated, sanitized snapshot.
    // Splitting it must not copy the complete database a second time.
    const { jobs = [], alerts = [], ...main } = db;
    const jobChunks = splitStateChunks(jobs);
    const alertChunks = splitStateChunks(alerts);
    main.stateChunks = { version: STATE_CHUNK_VERSION, jobs: jobChunks.length, alerts: alertChunks.length };
    return { main, jobChunks, alertChunks };
}

async function loadChunkedState(main) {
    const manifest = main?.stateChunks;
    if (!manifest || manifest.version !== STATE_CHUNK_VERSION) return main;
    const loadKind = async (kind, count) => {
        if (!count) return [];
        const loaded = await sharedStateMemory.loadStateChunks({kind, count, idFor: (k, i) => manifest.keys?.[k]?.[i] || stateChunkId(k, i), hash: chunkHash,
            fetchRows: ids => stateRequest("GET", `?or=(${ids.map(id => `id.eq.${encodeURIComponent(id)}`).join(",")})&select=id,data`, null)
        });
        persistedChunkHashes[kind] = loaded.hashes;
        return loaded.items;
    };
    const [ jobs, alerts ] = await Promise.all([ loadKind("jobs", Number(manifest.jobs) || 0), loadKind("alerts", Number(manifest.alerts) || 0) ]);
    return { ...main, jobs, alerts };
}

// People who arrive together share one reload instead of each downloading
// the complete shared state.
let dbLoadRunning = null;
function loadDbFromSupabase() {
    if (!dbLoadRunning) dbLoadRunning = loadDbFromSupabaseNow().finally(() => { dbLoadRunning = null; });
    return dbLoadRunning;
}

async function loadDbFromSupabaseNow() {
    if (!sharedStateEnabled()) return;
    try {
        const rows = await stateRequest("GET", `?id=eq.${encodeURIComponent(SUPABASE_STATE_ID)}&select=data,updated_at`, null);
        if (Array.isArray(rows) && rows[0]?.data) {
            const loaded = await loadChunkedState(rows[0].data);
            await loadAuthSessions(loaded);
            const coreUserResult = ensureCoreUsers(loaded);
            ensureDbShape(loaded);
            dbCache = loaded;
            dbCacheUpdatedAt = String(rows[0].updated_at || "");
            if (coreUserResult?.scdViewerAccessChanged) {
                scheduleSupabasePersist(dbCache);
                scheduleAuthSessionPersist(dbCache.authSessions || []);
            }
            console.log(`[db] Loaded shared data from ${STATE_BACKEND_LABEL} (${SUPABASE_STATE_TABLE}/${SUPABASE_STATE_ID}).`);
            return;
        }
        if (String(process.env.SCD_ALLOW_SHARED_STATE_SEED || "false").toLowerCase() !== "true") {
            throw new Error("Shared state document is missing; automatic seed is disabled to protect production data");
        }
        const seed = readDbFromFile();
        await persistDbToSupabase(seed);
        dbCache = seed;
        relationalMirror.schedule(dbCache);
        console.log(`[db] Seeded ${STATE_BACKEND_LABEL} shared data from bundled/runtime db.json.`);
    } catch (err) {
        console.error(`[db] ${STATE_BACKEND_LABEL} load failed; keeping last verified shared snapshot: ${err.message}`);
    }
}

// Render may serve consecutive requests from different warm workers.  Keep
// their in-memory snapshots cheap to validate on dashboard bootstrap, while
// retaining the full chunked reload only for a newer shared-state version.
async function refreshDbIfSharedStateChanged(force = false, onlyIfChanged = false) {
    if (!sharedStateEnabled()) return;
    // Our own upload is still running: the version differs only because of
    // it.  Reloading now would drop writes queued behind it.
    if (persistRunning) return;
    const now = Date.now();
    if (!force && now - lastSharedStateCheckAt < SUPABASE_STATE_CHECK_INTERVAL_MS) return;
    lastSharedStateCheckAt = now;
    try {
        const rows = await stateRequest("GET", `?id=eq.${encodeURIComponent(SUPABASE_STATE_ID)}&select=updated_at`, null);
        const sharedUpdatedAt = String(rows?.[0]?.updated_at || "");
        if ((force && !onlyIfChanged) || (sharedUpdatedAt && sharedUpdatedAt !== dbCacheUpdatedAt)) await loadDbFromSupabase();
    } catch (err) {
        // A transient version check must never take the operational UI down.
        console.warn(`[db] Shared-state version check skipped: ${err.message}`);
    }
}

// Bulk imports must not report success unless the shared database took the
// write. writeDb() persists in the background, and on a version conflict the
// snapshot is dropped. Here the import waits for the shared write; on a
// conflict it reloads the latest shared state and applies the import once
// more. If the write still is not stored, the caller gets an error.
async function persistConfirmed(apply) {
    for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt && sharedStateEnabled()) await refreshDbIfSharedStateChanged(true);
        const current = readDb();
        const result = apply(current);
        if (!result || result.preview) return result;
        writeDb(current);
        if (!sharedStateEnabled()) return result;
        await dbPersistPromise.catch(() => {});
        if (lastStateWriteError?.code === "STATE_WRITE_CONFLICT") { lastStateWriteError = null; continue; }
        if (supabaseHealth.pendingWrites) throw Object.assign(new Error("ยังบันทึกลงฐานข้อมูลกลางไม่สำเร็จ ระบบจะลองใหม่อัตโนมัติ กรุณาเปิดหน้านี้ตรวจอีกครั้งใน 2 นาที"), { statusCode: 503 });
        return result;
    }
    throw Object.assign(new Error("ข้อมูลกลางเปลี่ยนระหว่างบันทึก กรุณากดนำเข้าอีกครั้ง"), { statusCode: 409 });
}

async function persistDbToSupabase(db, expectedVersion = dbCacheUpdatedAt, commitId) {
    if (!sharedStateEnabled()) return;
    const { main, jobChunks, alertChunks } = compactStateDocument(db);
    const previousKeys = db.stateChunks?.keys || {};
    main.stateChunks.keys = {jobs: [], alerts: []};
    const writeKind = async (kind, chunks) => {
        const hashes = chunks.map(chunkHash);
        const keys = chunks.map((items, index) => stateCommit.contentChunkId(SUPABASE_STATE_ID, kind, index, items));
        main.stateChunks.keys[kind] = keys;
        const changed = chunks.map((items, index) => ({ items, index })).filter(({ index }) => keys[index] !== previousKeys[kind]?.[index]);
        await Promise.all(changed.map(({ items, index }) => stateRequest("POST", "", {
            id: keys[index],
            data: { items },
            updated_at: (new Date).toISOString()
        })));
        persistedChunkHashes[kind] = hashes;
    };
    await Promise.all([ writeKind("jobs", jobChunks), writeKind("alerts", alertChunks) ]);
    if (!expectedVersion && String(process.env.SCD_ALLOW_SHARED_STATE_SEED || 'false').toLowerCase() === 'true') {
        // Explicit bootstrap must not upsert over a row another worker created.
        const version = nowIso();
        await stateRequest('POST', '', {id: SUPABASE_STATE_ID, data: main, updated_at: version}, {returnRepresentation: true});
        dbCacheUpdatedAt = version;
    } else {
        dbCacheUpdatedAt = await stateCommit.commitMain({request: stateRequest, id: SUPABASE_STATE_ID, main, expectedVersion, commitId});
    }
    db.stateChunks = main.stateChunks;
    if (dbCache) dbCache.stateChunks = main.stateChunks;
    relationalMirror.schedule(db);
}

const supabaseHealth = {
    ok: true,
    lastSuccessAt: null,
    lastErrorAt: null,
    lastError: null,
    hint: "",
    pendingWrites: 0,
    failingSince: null,
    retrying: false
};

let pendingSnapshot = null;
let retryTimer = null;
let lastStateWriteError = null;
const snapshotVersions = new WeakMap();

function describeSupabaseError(message) {
    return supabaseServiceAuth.syncErrorHint(message);
}

function markSupabaseOk() {
    supabaseHealth.ok = true;
    supabaseHealth.lastSuccessAt = nowIso();
    supabaseHealth.lastError = null;
    supabaseHealth.hint = "";
    supabaseHealth.pendingWrites = 0;
    supabaseHealth.failingSince = null;
}

function markSupabaseFailed(err) {
    supabaseHealth.ok = false;
    // When this run of failures began: a one-off timeout that the 60 s retry
    // fixes should not alarm everyone, a failure that lasts should.
    if (!supabaseHealth.failingSince) supabaseHealth.failingSince = nowIso();
    supabaseHealth.lastErrorAt = nowIso();
    supabaseHealth.lastError = String((err && err.message) || err).slice(0, 300);
    supabaseHealth.hint = describeSupabaseError(supabaseHealth.lastError);
}

function queueRetry() {
    if (retryTimer || !pendingSnapshot) return;
    retryTimer = setTimeout(async () => {
        retryTimer = null;
        await retrySupabasePersist();
    }, 60000);
    if (typeof retryTimer.unref === "function") retryTimer.unref();
}

async function retrySupabasePersist() {
    if (!pendingSnapshot || supabaseHealth.retrying) return supabaseHealth;
    supabaseHealth.retrying = true;
    const snapshot = pendingSnapshot;
    try {
        const version = snapshotVersions.get(snapshot);
        await persistDbToSupabase(snapshot, version?.expected, version?.commitId);
        if (pendingSnapshot === snapshot) pendingSnapshot = null;
        markSupabaseOk();
    } catch (err) {
        markSupabaseFailed(err);
        if (err.code === 'STATE_WRITE_CONFLICT') {
            lastStateWriteError = err;
            if (pendingSnapshot === snapshot) pendingSnapshot = null;
            dbCache = null;
            return supabaseHealth;
        }
        supabaseHealth.pendingWrites += 0;
        queueRetry();
    } finally {
        supabaseHealth.retrying = false;
    }
    return supabaseHealth;
}

// Many people saving at once (sign-in, PIN change) must not queue one full
// snapshot upload per request.  While an upload is running, later writes only
// mark the state dirty; the next upload sends the newest state once.  Each
// upload is based on the version this worker last committed, so writes queued
// behind our own upload no longer fail as version conflicts.
let persistLatestDb = null;
let persistDirty = false;
let persistRunning = null;

function scheduleSupabasePersist(db) {
    if (!sharedStateEnabled()) return;
    lastStateWriteError = null;
    persistLatestDb = db;
    persistDirty = true;
    if (!persistRunning) persistRunning = dbPersistPromise.catch(() => {}).then(drainSupabasePersist);
    dbPersistPromise = persistRunning;
}

async function drainSupabasePersist() {
    try {
        while (persistDirty) {
            persistDirty = false;
            const source = persistLatestDb;
            const snapshot = sanitizedClone(source);
            snapshotVersions.set(snapshot, {expected: dbCacheUpdatedAt, commitId: crypto.randomUUID()});
            pendingSnapshot = snapshot;
            try {
                // A reload replaced the cache under this write: never upload an
                // older object on top of the newer shared version.
                if (source !== dbCache) throw Object.assign(new Error("ข้อมูลกลางเปลี่ยนระหว่างบันทึก กรุณาโหลดข้อมูลล่าสุดก่อนทำรายการใหม่"), {code: "STATE_WRITE_CONFLICT"});
                const version = snapshotVersions.get(snapshot);
                const startedAt = Date.now();
                await persistDbToSupabase(snapshot, version.expected, version.commitId);
                const tookMs = Date.now() - startedAt;
                if (tookMs > 2000) console.warn(`[db] Shared state save took ${tookMs} ms`);
                if (pendingSnapshot === snapshot) pendingSnapshot = null;
                markSupabaseOk();
            } catch (err) {
                // ข้อมูลยังอยู่ในเครื่องและในหน่วยความจำ ไม่หาย — เข้าคิวลองใหม่ ไม่ขวางผู้ใช้
                markSupabaseFailed(err);
                if (err.code === 'STATE_WRITE_CONFLICT') {
                    lastStateWriteError = err;
                    if (pendingSnapshot === snapshot) pendingSnapshot = null;
                    dbCache = null;
                    persistDirty = false;
                    return;
                }
                supabaseHealth.pendingWrites = 1;
                queueRetry();
                return;
            }
        }
    } finally {
        persistRunning = null;
    }
}

let lastMirrorError = null;

function mirrorHealth() {
    return lastMirrorError;
}

async function flushSupabasePersistence() {
    // งานเขียนทั้งหมดถูกดักไว้แล้วภายใน (ข้อมูลเก็บลงเครื่อง + เข้าคิวลองใหม่)
    // จึงไม่โยน error ออกไปทำให้คำสั่งของผู้ใช้กลายเป็น 503 อีกต่อไป
    try {
        await dbPersistPromise;
    } catch (err) {
        markSupabaseFailed(err);
    }
    try {
        await relationalMirror.flush();
        lastMirrorError = null;
    } catch (err) {
        lastMirrorError = { at: nowIso(), message: String((err && err.message) || err).slice(0, 300) };
        console.error("[mirror] ข้ามการซิงก์ตารางสำเนา:", lastMirrorError.message);
    }
}

// Request handlers must confirm that the source-of-truth state document is
// saved, but should not wait for the additive relational mirror to upsert the
// entire production dataset.  The mirror retries independently in background.
async function flushSharedStatePersistence() {
    try {
        await dbPersistPromise;
    } catch (err) {
        markSupabaseFailed(err);
    }
}

// Check-in/out and location pings must not queue behind other people's
// uploads.  At a shift change dozens of phones save at once, the upload queue
// never empties, and each check-out waited ~40 s (phones gave up at 45 s
// although the server saved the check-out).  These requests wait at most
// half a second (API saves run one at a time, so every wait here is also a
// wait for everyone queued behind); the in-memory state is already current,
// and their own save joins the next upload.
const ATTENDANCE_QUEUE_FREE_PATHS = new Set(["/api/attendance/checkin", "/api/attendance/checkout", "/api/attendance/location-ping", "/api/attendance/location-stop", "/api/attendance/client-failure"]);
const ATTENDANCE_FLUSH_WAIT_MS = 500;

async function flushSharedStatePersistenceWithin(ms) {
    let timer;
    try {
        await Promise.race([flushSharedStatePersistence(), new Promise(resolve => { timer = setTimeout(resolve, ms); })]);
    } finally {
        clearTimeout(timer);
    }
}

// A mutation is only acknowledged after its source-of-truth snapshot reaches
// Supabase.  Keep a stalled retry queue from holding a field screen forever.
async function flushMutationPersistence() {
    await stateHttp.confirmBooking(flushSharedStatePersistence, supabaseEnabled, () => pendingSnapshot);
    if (lastStateWriteError) throw lastStateWriteError;
}

async function flushAuthSessionPersistence() {
    await authSessionPersistPromise;
}

function readDbFromFile() {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    ensureCoreUsers(db);
    ensureDbShape(db);
    return db;
}

function readDb() {
    if (sharedStateEnabled() && dbCache) {
        ensureCoreUsers(dbCache);
        ensureDbShape(dbCache);
        return dbCache;
    }
    try {
        return readDbFromFile();
    } catch (err) {
        console.error("[readDb] db.json parse error — returning empty DB:", err.message);
        const empty = {
            users: [],
            customers: [],
            jobs: [],
            locations: [],
            activityLogs: [],
            attachments: [],
            alerts: [],
            billing: [],
            integrations: {},
            importChanges: [],
            warehouseMaps: [],
            warehouseProfiles: [],
            attendance: [],
            taskGroups: [],
            notifications: []
        };
        ensureCoreUsers(empty);
        ensureDbShape(empty);
        return empty;
    }
}

function writeDb(db, { isolatedWorkflow = false } = {}) {
    if (!isolatedWorkflow) { refreshFlightSla(db); dockAutoDispatch.dispatch(db); }
    if (sharedStateEnabled()) {
        if (!isolatedWorkflow) { ensureCoreUsers(db); ensureDbShape(db); }
        dbCache = db;
        scheduleSupabasePersist(db);
    }
    try {
        const content = JSON.stringify(db, (k, v) => typeof v === "string" ? v.replace(/[\uFFFD\uFFFE\uFFFF]/g, "") : v);
        const tmpFile = DB_FILE + ".tmp";
        fs.writeFileSync(tmpFile, content, "utf8");
        fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
        console.error("[writeDb] failed to write db.json:", err.message);
    }
}

ensureRuntimeFiles();

function summarizeDb(db = {}) {
    return {
        users: Array.isArray(db.users) ? db.users.length : 0,
        customers: Array.isArray(db.customers) ? db.customers.length : 0,
        jobs: Array.isArray(db.jobs) ? db.jobs.length : 0,
        attachments: Array.isArray(db.attachments) ? db.attachments.length : 0,
        billing: Array.isArray(db.billing) ? db.billing.length : 0,
        loadPlans: Array.isArray(db.loadPlans) ? db.loadPlans.length : 0,
        activityLogs: Array.isArray(db.activityLogs) ? db.activityLogs.length : 0,
        contacts: Array.isArray(db.contacts) ? db.contacts.length : 0,
        fleetVehicles: Array.isArray(db.fleetVehicles) ? db.fleetVehicles.length : 0,
        contactImports: Array.isArray(db.contactImports) ? db.contactImports.length : 0
    };
}

function readBundledDb() {
    const bundledDb = path.join(ROOT, "data", "db.json");
    if (!fs.existsSync(bundledDb)) return null;
    return JSON.parse(fs.readFileSync(bundledDb, "utf8"));
}

function ensureCoreUsers(db) {
    db.users ||= [];
    const defaults = [ {
        id: "u_driver_01",
        role: "Driver",
        name: "Driver A / คนขับ A",
        vehiclePlate: "70-1234",
        status: "Active"
    }, {
        id: "u_driver_02",
        role: "Driver",
        name: "Driver B / คนขับ B",
        vehiclePlate: "71-2234",
        status: "Active"
    }, {
        id: "u_driver_03",
        role: "Driver",
        name: "Driver C / คนขับ C",
        vehiclePlate: "72-3345",
        status: "Active"
    }, {
        id: "u_wh_leader_01",
        role: "WH3_TeamLeader",
        name: "หัวหน้า WH3 / WH3 Team Leader",
        status: "Active"
    }, {
        id: "u_transport_01",
        role: "Team_Transport",
        name: "ทีม Transport / Team Transport",
        status: "Active"
    }, {
        id: "u_ei_01",
        role: "EI_Customer",
        name: "EI / Customer",
        status: "Active"
    }, {
        id: "u_checkhouse_01",
        role: "Check_House",
        name: "Check House / Terminal Staff",
        status: "Active"
    }, {
        id: "u_admin_01",
        role: "Admin",
        name: "Admin / แอดมิน",
        status: "Active"
    } ];
    for (const user of defaults) {
        const found = db.users.find(item => item.id === user.id);
        if (found) {
            Object.assign(found, {
                ...user,
                ...found,
                vehiclePlate: found.vehiclePlate || user.vehiclePlate || ""
            });
        } else {
            db.users.push(user);
        }
    }
    const testViewer = db.users.find(user => String(user.code || '').toUpperCase() === peopleViewer.TEST_VIEWER_CODE && user.isTestAccount === true);
    if (testViewer) {
        // v2 restores the fixed test PIN after the 28/11 SIT re-issue also
        // reset VIEW999, and clears the first-login lock that re-issue set.
        const restored = attendanceDeviceAuth.provisionTestPin(db, testViewer, '123456', 'view999-pin-123456-v2', nowIso());
        if (restored.changed) Object.assign(testViewer, { initialCredentialRequired: false, mustChangePin: false });
    }
    const viewerCodes = user => [ user?.code, ...(user?.loginAliases || []) ].map(value => String(value || '').toUpperCase());
    const hasPrimaryPersonnelViewers = db.users.some(user => user.role === peopleViewer.VIEWER_ROLE && viewerCodes(user).some(code => code === 'VIEW001' || code === 'VIEW002'));
    let yuiViewer = db.users.find(user => user.role === peopleViewer.VIEWER_ROLE && (viewerCodes(user).includes('VIEW003') || String(user.name || '').trim() === 'คุณยุ้ย'));
    if (hasPrimaryPersonnelViewers && !yuiViewer) {
        const createdAt = nowIso();
        peopleViewer.provisionAdditional(db, {
            actor: { id: 'system_personnel_onboarding', role: 'Admin' },
            record: { code: 'VIEW003', name: 'คุณยุ้ย', nickname: 'ยุ้ย', position: 'ผู้ดูแลข้อมูล', department: 'บริหาร', temporaryPassword: 'Test2026' },
            preview: false,
            now: createdAt
        });
        yuiViewer = db.users.find(user => String(user.code || '').toUpperCase() === 'VIEW003');
        const highestScdNumber = db.users.reduce((highest, user) => {
            const matched = /^SCD(\d+)$/.exec(String(user.code || '').toUpperCase());
            return matched ? Math.max(highest, Number(matched[1])) : highest;
        }, 0);
        yuiViewer.loginAliases = [ ...new Set([ ...(yuiViewer.loginAliases || []), 'VIEW003' ]) ];
        yuiViewer.code = `SCD${String(highestScdNumber + 1).padStart(3, '0')}`;
        yuiViewer.updatedAt = createdAt;
        db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, action: 'PersonnelViewerOnboarded', actorId: 'system_personnel_onboarding', accountCode: yuiViewer.code, loginAlias: 'VIEW003', at: createdAt });
    }
    for (const code of [ 'VIEW001', 'VIEW002', 'VIEW003' ]) {
        const viewer = db.users.find(user => viewerCodes(user).includes(code));
        if (viewer?.role === peopleViewer.VIEWER_ROLE) attendanceDeviceAuth.provisionInitialPin(db, viewer, '123456', 'people-viewers-pin-123456-v1', nowIso());
    }
    const scdViewerAccess = peopleViewer.provisionScdViewerAccess(db, { now: nowIso() });
    return { scdViewerAccessChanged: scdViewerAccess.changed > 0 };
}

function escapeHtml(value) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function sendJson(res, status, payload) {
    // A refused check-in / check-out is logged with its reason, so HR can see why people get stuck.
    if (status >= 400 && res?.scdAttendanceAttempt && !res.scdAttendanceLogged) {
        res.scdAttendanceLogged = true;
        try {
            const failDb = readDb();
            if (attendanceFailures.recordServer(failDb, { ...res.scdAttendanceAttempt, status, code: payload?.code, message: payload?.error, at: nowIso() })) writeDb(failDb);
        } catch (error) { console.warn("attendance failure log skipped", error.message); }
    }
    // EI accounts linked to customers only ever receive those customers' data.
    if (res?.scdEiScope) payload = eiScope.filterPayload(payload, res.scdEiScope, res.scdEiDb);
    const body = JSON.stringify(payload);
    const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-SCD-Mobile-Compact"
    };
    // nginx in front does not compress JSON, so /api/bootstrap went out as
    // ~11 MB of plain text (13-24 s per page refresh).  Job JSON repeats the
    // same keys and labels thousands of times and gzips about 20:1.  The
    // compression runs on libuv's thread pool so it does not block other
    // requests.
    if (res?.scdAcceptsGzip && Buffer.byteLength(body) >= JSON_GZIP_MIN_BYTES) {
        zlib.gzip(body, { level: 6 }, (error, compressed) => {
            if (error) {
                res.writeHead(status, headers);
                return res.end(body);
            }
            res.writeHead(status, { ...headers, "Content-Encoding": "gzip", "Vary": "Accept-Encoding", "Content-Length": compressed.length });
            res.end(compressed);
        });
        return;
    }
    res.writeHead(status, headers);
    res.end(body);
}

const JSON_GZIP_MIN_BYTES = 2048;

function acceptsGzip(req) {
    return /\bgzip\b/i.test(String(req?.headers?.["accept-encoding"] || ""));
}

// Save endpoints used to return the full dashboard (every job).  Both the
// desktop (runAction -> refresh) and Mobile reload their bootstrap after a
// successful save and send X-SCD-Mobile-Compact: 1, so for them building and
// sending the production dataset again only turns a one-field update into a
// multi-megabyte response and makes buttons appear frozen.  Callers without
// the header (older cached clients) still get the full dashboard.
function mutationDashboard(req, db) {
    return String(req.headers["x-scd-mobile-compact"] || "") === "1" ? {} : {
        dashboard: buildDashboard(db)
    };
}

function cartrackConfigured() {
    return Boolean(CARTRACK_BASE_URL && CARTRACK_USERNAME && CARTRACK_PASSWORD);
}

function firstDefined(...values) {
    return values.find(value => value !== undefined && value !== null && value !== "") ?? null;
}

function normalizeCartrackVehicles(payload) {
    const source = Array.isArray(payload) ? payload : firstDefined(payload?.data, payload?.vehicles, payload?.result?.vehicles, payload?.result, payload?.items, []);
    const rows = Array.isArray(source) ? source : [];
    const vehiclesById = new Map;
    rows.forEach((row, index) => {
        const location = row.location || row.lastLocation || row.position || row.gps || {};
        const id = String(firstDefined(row.vehicle_id, row.id, row.vehicleId, row.unitId, row.deviceId, index + 1));
        const speedKph = firstDefined(row.speedKph, row.speed, row.speedKMH, row.speedKmh);
        const ignition = firstDefined(row.ignition, row.ignitionStatus);
        const driverName = [ row.driver?.first_name, row.driver?.last_name ].filter(Boolean).join(" ");
        vehiclesById.set(id, {
            id: id,
            label: String(firstDefined(row.registration, row.registrationNumber, row.vehicleName, row.name, row.vehicle, row.plateNumber, row.id, "Vehicle " + (index + 1))),
            driver: firstDefined(driverName, row.driver?.name, row.driverName, row.currentDriver?.name),
            status: firstDefined(row.status, row.vehicleStatus, row.currentStatus, ignition === true ? "IgnitionOn" : ignition === false ? "IgnitionOff" : null),
            latitude: firstDefined(location.latitude, location.lat, row.latitude, row.lat),
            longitude: firstDefined(location.longitude, location.lng, row.longitude, row.lng),
            speedKph: speedKph,
            updatedAt: firstDefined(location.updated, location.updatedAt, location.timestamp, row.updatedAt, row.lastUpdated, row.gpsTime, row.timestamp),
            address: firstDefined(location.position_description, location.address, location.description, row.address, row.locationName)
        });
    });
    return [ ...vehiclesById.values() ];
}

async function getCartrackDemoVehicles() {
    if (!CARTRACK_DEMO_ENABLED) throw new Error("Cartrack demo is disabled. Set CARTRACK_DEMO_ENABLED=true to test live data.");
    if (!cartrackConfigured()) throw new Error("Cartrack credentials are not configured on the server.");
    const controller = new AbortController;
    const timeout = setTimeout(() => controller.abort(), 15e3);
    try {
        const response = await fetch(`${CARTRACK_BASE_URL}/vehicles/status`, {
            headers: {
                Authorization: `Basic ${Buffer.from(`${CARTRACK_USERNAME}:${CARTRACK_PASSWORD}`).toString("base64")}`,
                Accept: "application/json"
            },
            signal: controller.signal
        });
        const raw = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(`Cartrack returned ${response.status}`);
        return normalizeCartrackVehicles(raw);
    } finally {
        clearTimeout(timeout);
    }
}

function readRawBody(req, limit = 20 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", chunk => {
            size += chunk.length;
            if (size > limit) {
                reject(new Error("Payload too large"));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks)));
        req.on("error", reject);
    });
}

function parseBody(req) {
    if (req.scdJsonBodyPromise) return req.scdJsonBodyPromise;
    req.scdJsonBodyPromise = new Promise((resolve, reject) => {
        let data = "";
        req.on("data", chunk => {
            data += chunk;
            if (data.length > 20 * 1024 * 1024) {
                reject(new Error("Payload too large"));
                req.destroy();
            }
        });
        req.on("end", () => {
            if (!data) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch (error) {
                reject(new Error("Invalid JSON"));
            }
        });
        req.on("error", reject);
    });
    return req.scdJsonBodyPromise;
}

function nowIso() {
    return (new Date).toISOString();
}

function peopleDirectoryPhotoObjectPath(filename) {
    return `people-directory/profile/${filename}`;
}

function peopleDirectoryCsvCell(value) {
    let text = String(value ?? "").replace(/\r?\n/g, " ").trim();
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}

function peopleDirectoryExportName(value, fallback = "employee") {
    const cleaned = String(value || "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/\s+/g, " ").trim();
    return (cleaned || fallback).slice(0, 120);
}

function peopleDirectoryPhotoExtension(photoUrl, contentType = "") {
    const type = String(contentType || "").toLowerCase();
    if (type.includes("png")) return "png";
    if (type.includes("webp")) return "webp";
    if (type.includes("jpeg") || type.includes("jpg")) return "jpg";
    const match = String(photoUrl || "").match(/\.(jpe?g|png|webp)(?:[?#]|$)/i);
    return match ? (match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase()) : "jpg";
}

async function readPeopleDirectoryPhoto(photoUrl) {
    let pathname;
    try { pathname = new URL(String(photoUrl || ""), "https://scd.local").pathname; }
    catch { return null; }
    if (!pathname.startsWith("/storage/profile/")) return null;
    const filename = path.basename(decodeURIComponent(pathname));
    if (!filename || filename !== decodeURIComponent(pathname).slice("/storage/profile/".length)) return null;
    const localPath = path.join(STORAGE_DIR, "profile", filename);
    if (fs.existsSync(localPath)) return { bytes: fs.readFileSync(localPath), contentType: "" };
    if (!objectStore.enabled) return null;
    const object = await objectStore.get(peopleDirectoryPhotoObjectPath(filename));
    if (!object.ok) return null;
    return { bytes: object.bytes, contentType: object.contentType };
}

async function exportPeopleDirectoryZip(res, items, now = new Date()) {
    const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now).replace(/-/g, "");
    const filename = `SCD-People-Generation-Package-${stamp}.zip`;
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const chunks = [];
    const archiveComplete = new Promise((resolve, reject) => {
        archive.on("data", chunk => chunks.push(Buffer.from(chunk)));
        archive.on("end", resolve);
        archive.on("error", reject);
    });
    archive.on("warning", error => console.warn("People directory ZIP warning:", error.message));

    const exportedRows = [];
    const missingRows = [];
    const failedRows = [];
    for (const item of items) {
        let photoFile = "";
        let photoStatus = item.photoUrl ? "พบ URL แต่โหลดรูปไม่สำเร็จ" : "ยังไม่มีรูป";
        if (item.photoUrl) {
            try {
                const photo = await readPeopleDirectoryPhoto(item.photoUrl);
                if (photo?.bytes?.length) {
                    const extension = peopleDirectoryPhotoExtension(item.photoUrl, photo.contentType);
                    const stem = [item.id, item.firstName, item.lastName].filter(Boolean).map(value => peopleDirectoryExportName(value)).join("_");
                    photoFile = `photos/${stem}.${extension}`;
                    archive.append(photo.bytes, { name: photoFile });
                    photoStatus = "พร้อมส่งเจน";
                } else failedRows.push(item);
            } catch { failedRows.push(item); }
        } else missingRows.push(item);
        exportedRows.push({ ...item, photoFile, photoStatus });
    }

    const headers = ["รหัสพนักงาน", "ชื่อ", "นามสกุล", "ชื่อเล่น", "เบอร์โทร", "ตำแหน่ง", "แผนก", "ชื่อไฟล์รูป", "สถานะรูป"];
    const rows = exportedRows.map(item => [item.id, item.firstName, item.lastName, item.nickname, item.phone, item.position, item.department, item.photoFile, item.photoStatus]);
    const csv = "\uFEFF" + [headers, ...rows].map(row => row.map(peopleDirectoryCsvCell).join(",")).join("\r\n");
    archive.append(Buffer.from(csv, "utf8"), { name: "personnel.csv" });

    const missingHeaders = ["รหัสพนักงาน", "ชื่อ", "นามสกุล", "เหตุผล"];
    const missingCsvRows = [
        ...missingRows.map(item => [item.id, item.firstName, item.lastName, "ยังไม่มีรูปในระบบ"]),
        ...failedRows.map(item => [item.id, item.firstName, item.lastName, "มีรายการรูป แต่ไม่สามารถอ่านไฟล์ต้นฉบับได้"])
    ];
    const missingCsv = "\uFEFF" + [missingHeaders, ...missingCsvRows].map(row => row.map(peopleDirectoryCsvCell).join(",")).join("\r\n");
    archive.append(Buffer.from(missingCsv, "utf8"), { name: "missing-photos.csv" });

    const brief = [
        "SCD Personnel Photo Generation Brief",
        "",
        "1. ใช้รูปในโฟลเดอร์ photos เป็นรูปต้นฉบับเท่านั้น",
        "2. รักษาใบหน้าและเอกลักษณ์ของบุคคล ห้ามเปลี่ยนโครงหน้า สีผิว หรืออายุ",
        "3. เปลี่ยนพื้นหลังเป็นสีขาวสะอาด และจัดใบหน้าให้อยู่กึ่งกลาง",
        "4. หากเปลี่ยนเสื้อ ให้ใช้แบบเสื้อมาตรฐานเดียวกันทุกคน",
        "5. ส่งคืนเป็น JPG หรือ PNG โดยคงรหัสพนักงานไว้ต้นชื่อไฟล์",
        "6. ห้ามใช้ข้อมูลหรือรูปในชุดนี้นอกขอบเขตงานที่ได้รับมอบหมาย",
        "",
        `จำนวนรายชื่อทั้งหมด: ${items.length}`,
        `จำนวนรูปที่ส่งออกได้: ${exportedRows.filter(item => item.photoFile).length}`,
        `จำนวนที่ยังไม่มีรูป: ${missingRows.length}`,
        `จำนวนไฟล์ที่อ่านไม่สำเร็จ: ${failedRows.length}`
    ].join("\r\n");
    archive.append(Buffer.from(brief, "utf8"), { name: "generation-brief.txt" });
    await archive.finalize();
    await archiveComplete;
    const body = Buffer.concat(chunks);
    res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": body.length,
        "Cache-Control": "private, no-store"
    });
    res.end(body);
}

// Check-in/out selfie: local copy plus a durable copy in Supabase (Render disks do not survive a deploy).
// The check-in does not wait for the cloud copy (see attendance-photo-upload.cjs).
async function saveAttendancePhoto(bytes, recordId, metaKey) {
    const filename = bytes ? attendanceSelfie.newFilename(Date.now()) : "";
    return attendancePhotoUpload.save({
        bytes, filename,
        writeLocal: (name, data) => {
            const attDir = path.join(STORAGE_DIR, "attendance");
            fs.mkdirSync(attDir, { recursive: true });
            fs.writeFileSync(path.join(attDir, name), data);
        },
        put: objectStore.enabled ? data => objectStore.put(attendanceSelfie.objectPath(filename), data, "image/jpeg") : null,
        // Marks the record in memory only; it is saved with the next write (no extra upload at peak).
        onLate: ok => { attendancePhotoUpload.markLate(readDb(), recordId, metaKey, ok); },
        warn: message => console.warn(message)
    });
}

// Medical certificates are private: kept outside the public /storage folder
// (in DATA_DIR) and in Supabase, and served only through an API call that
// checks who is asking.
async function saveMedicalCertificate(decoded) {
    const filename = sickCertificate.newFilename(decoded.ext, Date.now());
    const dir = path.join(DATA_DIR, "hr-medical");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, filename), decoded.bytes);
    if (objectStore.enabled) {
        const response = await objectStore.put(sickCertificate.objectPath(filename), decoded.bytes, decoded.mimeType);
        if (!response.ok) throw Object.assign(new Error("เก็บใบรับรองแพทย์ไม่สำเร็จ ลองใหม่อีกครั้ง"), { statusCode: 503 });
    }
    return filename;
}

async function readMedicalCertificate(filename) {
    if (!sickCertificate.validFilename(filename)) return null;
    const localPath = path.join(DATA_DIR, "hr-medical", filename);
    if (fs.existsSync(localPath)) return fs.readFileSync(localPath);
    if (!objectStore.enabled) return null;
    const object = await objectStore.get(sickCertificate.objectPath(filename));
    return object.ok ? object.bytes : null;
}

function notifyCertificateAttached(db, request, actor) {
    const name = (db.users || []).find(user => user.id === request.employeeId)?.name || request.employeeId;
    const recipients = new Set([ ...hrSecurity.approvalRecipients(db, request.employeeId), ...(db.users || []).filter(user => [ "Admin", "Executive" ].includes(user.role) && user.status !== "Inactive").map(user => user.id) ]);
    recipients.delete(actor.id);
    recipients.forEach(recipientUserId => createHrNotification(db, { recipientUserId, title: "แนบใบรับรองแพทย์แล้ว", body: `${name} แนบใบรับรองแพทย์ของใบลาป่วย ${request.startDate}${request.endDate !== request.startDate ? ` ถึง ${request.endDate}` : ""}`, request, kind: "leave", actor }));
}

async function savePeopleDirectoryPhoto(photoBase64, identity) {
    if (!photoBase64) return "";
    const match = String(photoBase64).match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) throw Object.assign(new Error("รองรับรูป JPG, PNG หรือ WEBP เท่านั้น"), { statusCode: 400 });
    const content = Buffer.from(match[2], "base64");
    if (!content.length || content.length > 8 * 1024 * 1024) throw Object.assign(new Error("รูปถ่ายต้องมีขนาดไม่เกิน 8 MB"), { statusCode: 400 });
    const profileDir = path.join(STORAGE_DIR, "profile");
    fs.mkdirSync(profileDir, { recursive: true });
    const extension = match[1] === "jpeg" ? "jpg" : match[1];
    const filename = `PROFILE-${crypto.createHash("sha256").update(String(identity || "")).digest("hex").slice(0, 12)}-${Date.now()}.${extension}`;
    fs.writeFileSync(path.join(profileDir, filename), content);
    if (objectStore.enabled) {
        const response = await objectStore.put(peopleDirectoryPhotoObjectPath(filename), content, `image/${match[1]}`);
        if (!response.ok) throw Object.assign(new Error("ไม่สามารถเก็บรูปถ่ายลงพื้นที่จัดเก็บถาวรได้"), { statusCode: 503 });
    }
    return `/storage/profile/${filename}`;
}

function serverPasswordMatchesAsync(password, encoded) {
    return attendanceDeviceAuth.pinMatchesAsync(String(password || ""), encoded);
}

function serverPasswordMatches(password, encoded) {
    const [ algorithm, salt, expected ] = String(encoded || "").split("$");
    if (algorithm !== "scrypt" || !salt || !expected) return false;
    const actual = crypto.scryptSync(String(password || ""), Buffer.from(salt, "base64"), 64).toString("base64");
    const expectedBuffer = Buffer.from(expected, "base64"), actualBuffer = Buffer.from(actual, "base64");
    return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

// Production accounts are normally configured through Render environment
// variables.  A separately provisioned SIT account may instead carry a
// one-way password hash in the protected shared database, which lets a test
// run use every UI role without exposing or changing a real user's password.
// Environment configuration always wins so this cannot override a deployed
// production credential.
function passwordHashForUser(user) {
    if (!user) return "";
    if (user.passwordChangedAt && user.passwordHash) return user.passwordHash;
    return SERVER_PASSWORD_HASHES[user.id] || user.passwordHash || "";
}

// Once a legacy directory user has an auth_user_id, Supabase Auth becomes the
// credential source for that account.  Accounts not yet provisioned continue
// through the existing hash path until the staged migration is complete.
async function fetchSupabaseAuth(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SUPABASE_AUTH_TIMEOUT_MS);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timeout);
    }
}

async function authenticateWithSupabaseAuth(user, password) {
    if (localManagedAuth) return localManagedAuth.authenticate(user, password);
    if (!user || !supabaseEnabled()) return { managed: false, valid: false };
    const profileUrl = `${SUPABASE_URL}/rest/v1/user_profiles?legacy_user_id=eq.${encodeURIComponent(user.id)}&select=auth_user_id,login_email&limit=1`;
    let profileResponse;
    try {
        profileResponse = await fetchSupabaseAuth(profileUrl, {
            headers: supabaseServiceAuth.serviceHeaders(SUPABASE_KEY)
        });
    } catch (_) {
        return { managed: false, valid: false, unavailable: true };
    }
    if (!profileResponse.ok) return { managed: false, valid: false, unavailable: true };
    const profiles = await profileResponse.json().catch(() => []);
    const profile = Array.isArray(profiles) ? profiles[0] : null;
    if (!profile?.auth_user_id || !profile.login_email) return { managed: false, valid: false };
    // After a rollback from local sign-in (see auth-import.cjs): a password
    // changed in local mode is neither checked locally nor replaced by the
    // pre-move Supabase one.  The account waits for an Admin reset.
    if (authImport.changedDuringLocal(user, AUTH_CONFIG.rollback)) return { managed: true, valid: false, recoveryRequired: true, reason: "CHANGED_DURING_LOCAL" };
    try {
        const response = await fetchSupabaseAuth(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: "POST",
            headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ email: profile.login_email, password: String(password || "") })
        });
        return { managed: true, valid: response.ok };
    } catch (_) {
        return { managed: true, valid: false, unavailable: true };
    }
}

// Rollback: which accounts Supabase Auth checks.  Loaded at start (paged);
// until it has loaded, every account changed in local mode counts as pending,
// so PIN and session checks fail closed.  An Admin reset sets
// passwordChangedAt after AUTH_ROLLBACK_UNTIL, which ends the pending state.
let rollbackManagedIds = AUTH_CONFIG.rollback && !supabaseEnabled() ? new Set() : null;
async function loadRollbackManagedIds() {
    const ids = new Set(), page = 1000;
    for (let offset = 0; ; offset += page) {
        const response = await fetchSupabaseAuth(`${SUPABASE_URL}/rest/v1/user_profiles?select=legacy_user_id&auth_user_id=not.is.null&login_email=not.is.null&order=legacy_user_id&limit=${page}&offset=${offset}`, {
            headers: supabaseServiceAuth.serviceHeaders(SUPABASE_KEY)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error("unexpected response");
        for (const row of rows) if (row?.legacy_user_id) ids.add(String(row.legacy_user_id));
        if (rows.length < page) return ids;
    }
}
function scheduleRollbackManagedIds(delayMs) {
    setTimeout(async () => {
        try {
            rollbackManagedIds = await loadRollbackManagedIds();
            console.log(`[auth] Rollback: ${rollbackManagedIds.size} Supabase Auth accounts loaded; changed-in-local-mode accounts among them wait for an Admin reset.`);
        } catch (error) {
            console.warn(`[auth] Rollback: Supabase Auth account list not loaded (${error.message}); changed accounts stay blocked, retrying in 30s.`);
            scheduleRollbackManagedIds(30000);
        }
    }, delayMs);
}
if (AUTH_CONFIG.rollback && supabaseEnabled()) scheduleRollbackManagedIds(0);
function rollbackRecoveryPending(user) {
    if (!authImport.changedDuringLocal(user, AUTH_CONFIG.rollback)) return false;
    return rollbackManagedIds === null || rollbackManagedIds.has(String(user.id));
}

async function updateSupabaseAuthPassword(user, password) {
    // Local sign-in: every caller also stores the new local hash with
    // passwordChangedAt, which from then on replaces the imported hash.
    if (localManagedAuth) return { managed: false };
    if (!user || !supabaseEnabled()) return { managed: false };
    const profileUrl = `${SUPABASE_URL}/rest/v1/user_profiles?legacy_user_id=eq.${encodeURIComponent(user.id)}&select=auth_user_id&limit=1`;
    let profileResponse;
    try {
        profileResponse = await fetchSupabaseAuth(profileUrl, { headers: supabaseServiceAuth.serviceHeaders(SUPABASE_KEY) });
    } catch (_) {
        throw Object.assign(new Error("Supabase Auth ใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่"), { statusCode: 503 });
    }
    if (!profileResponse.ok) throw Object.assign(new Error("ไม่สามารถตรวจสอบบัญชีส่วนกลางได้"), { statusCode: 503 });
    const profiles = await profileResponse.json().catch(() => []);
    const authUserId = Array.isArray(profiles) ? profiles[0]?.auth_user_id : "";
    if (!authUserId) return { managed: false };
    let response;
    try {
        response = await fetchSupabaseAuth(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(authUserId)}`, {
            method: "PUT",
            headers: { ...supabaseServiceAuth.serviceHeaders(SUPABASE_KEY), "Content-Type": "application/json" },
            body: JSON.stringify({ password: String(password || "") })
        });
    } catch (_) {
        throw Object.assign(new Error("บันทึกรหัสผ่านส่วนกลางไม่สำเร็จ กรุณาลองใหม่"), { statusCode: 503 });
    }
    if (!response.ok) throw Object.assign(new Error("บันทึกรหัสผ่านส่วนกลางไม่สำเร็จ กรุณาลองใหม่"), { statusCode: 503 });
    return { managed: true };
}

// Never send password fields back to a browser.  This is deliberately kept
// close to the session helpers so every authentication endpoint uses the same
// safe representation of a user.
function publicUser(user) {
    if (!user) return null;
    const { password, passwordHash, pinHash, ...safeUser } = user;
    return safeUser;
}

function publicUsers(db) {
    return (db.users || []).map(publicUser);
}

function loginUsers(db) {
    return (db.users || []).map(user => ({
        id: user.id,
        code: user.code || "",
        name: user.name,
        role: user.role,
        vehiclePlate: user.vehiclePlate || "",
        status: user.status || "Active"
    }));
}

function sessionUser(db, req) {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return null;
    const session = authTestMode.sessionFor(db, token);
    const user = session ? (db.users || []).find(item => item.id === session.userId) || null : null;
    return user && accountBlocked(user) ? null : user;
}
// Every sign-in path and every open session stop for an account that is
// suspended at the auth import, or waits for an Admin reset after a rollback.
function accountBlocked(user) {
    return Boolean(localManagedAuth?.isSuspended(user)) || rollbackRecoveryPending(user);
}
// SIT rehearsal evidence is allowed only on SIT houses assigned to that driver.
function livePhotoSimulation(db, jobs, payload) {
    return payload?.simulation === true && jobs.every(item => testEvidence.allowed(db, item.houseNumber) && item.driverId === payload.userId);
}
function requireLivePhotos(db, jobs, payload, checks) {
    if (!livePhoto.enabled(db) || livePhotoSimulation(db, jobs, payload)) return;
    for (const [files, label, maxAgeMinutes] of checks) {
        livePhoto.check(files, label, { payload, maxAgeMinutes });
        for (const file of (Array.isArray(files) ? files : [ files ])) operationsControl.evidence(file, label);
    }
}
async function autoCompleteShippingDocs(db, jobs) {
    const changed = shippingDocStatus.autoComplete(jobs, nowIso());
    if (changed.length) { try { await srsAlerts.docsCompleted(db, createAlert, changed); } catch (error) { console.warn("Shipping docs alert failed", error.message); } }
    return changed;
}
// After the driver confirms the whole truck is unloaded: free the bay and call the next truck.
function autoReleaseDockAfterUnload(db, bayId) {
    const released = dockAutoRelease.release(db, bayId, nowIso());
    if (!released) return null;
    for (const house of released.houseNumbers) logActivity(db, { houseNumber: house, activityType: "DockAutoReleased", dockBay: released.bayId, userId: "system:auto-release" });
    try { released.nextAssigned = dockAutoDispatch.dispatch(db); } catch (error) { console.warn("auto dispatch after release failed", error.message); }
    try { dockDisplay.ensureTickets(db); } catch (_) {}
    return released;
}
function requestAuthSession(db,req){const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const session=authTestMode.sessionFor(db,token);const user=session?(db.users||[]).find(item=>item.id===session.userId):null;return user&&accountBlocked(user)?null:session;}

function formatBangkok(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "";
    return bangkokLabelFormatter.format(d);
}

function bangkokDate(iso = nowIso()) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return new Date(d.getTime() + 7 * 36e5).toISOString().slice(0, 10);
}

function dateOnlyBangkok(value) {
    if (!value) return "";
    const text = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return bangkokDate(text);
    const d = new Date(text);
    return isNaN(d.getTime()) ? "" : bangkokDate(d.toISOString());
}

function jobBusinessDates(job = {}) {
    return currentFeedPolicy.jobBusinessDates(job);
}

function jobBelongsToBusinessDate(job, date) {
    return currentFeedPolicy.jobBelongsToDate(job, date);
}

// Live location of an open shift is shared for at most 15 hours after check-in.
const LOCATION_TRACKING_MAX_MS = 15 * 60 * 60 * 1000;

function createHrNotification(db, { recipientUserId, title, body, request, kind, actor }) {
    if (!recipientUserId) return;
    db.notifications ||= [];
    db.notifications.push({
        id: `HRN-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        module: "HR",
        type: "hr_workflow",
        title,
        body,
        targetUserIds: [ recipientUserId ],
        targetRoles: [],
        requestId: request?.id || "",
        requestKind: kind || "",
        actorId: actor?.id || "",
        createdAt: nowIso(),
        read: false
    });
}

// Work-area geofence alert: Admin/Executive and the person's step-1 leads are
// told once per shift and kind; the person gets a gentle reminder.
function notifyWorkArea(db, user, alert) {
    if (!alert || !user) return;
    if ((db.notifications || []).some(item => item.requestId === alert.key)) return;
    for (const recipientUserId of workAreaGeofence.recipients(db, user, hrSecurity.approvalRecipients(db, user.id))) createHrNotification(db, { recipientUserId, title: alert.title, body: alert.body, request: { id: alert.key }, kind: "work-area" });
    const own = workAreaGeofence.employeeMessage(alert.kind, workAreaGeofence.settings(db));
    createHrNotification(db, { recipientUserId: user.id, title: own.title, body: own.body, request: { id: alert.key }, kind: "work-area" });
}

// A phone that is the attendance device of more than one employee: sign-in is
// allowed, and the person's first approvers and every Admin are told, once a
// day per person.  The event itself is in the HR audit log every time.
function notifySharedDevice(db, user, otherIds, at) {
    const key = `DEVSHARE-${user.id}-${bangkokDate(at)}`;
    if ((db.notifications || []).some(item => item.requestId === key)) return;
    const label = item => `${item?.code || ""} ${item?.name || ""}`.trim();
    const others = otherIds.map(id => label((db.users || []).find(item => item.id === id)) || id).join(", ");
    const recipients = new Set([ ...hrSecurity.approvalRecipients(db, user.id), ...(db.users || []).filter(item => item.role === "Admin" && item.status !== "Inactive").map(item => item.id) ]);
    recipients.delete(user.id);
    for (const recipientUserId of recipients) createHrNotification(db, { recipientUserId, title: "พบการลงเวลาจากเครื่องเดียวกันหลายคน", body: `${label(user)} เข้าใช้ด้วยเครื่องเดียวกับ ${others}`, request: { id: key }, kind: "device-shared" });
}

// Wrong PINs no longer lock anyone out.  When one account gets many wrong PINs
// in 15 minutes, every Admin and the Admin Telegram group are told once, so a
// guessing attempt is still seen.
function notifyPinFailures(db, user) {
    if (!user) return;
    const rate = attendanceDeviceAuth.rateState(db, user.id);
    if (!rate.alert) return;
    const label = `${user.code || ""} ${user.name || ""}`.trim();
    const body = `${label} กรอก PIN ผิด ${rate.failures} ครั้งใน 15 นาที ถ้าไม่ใช่เจ้าของบัญชี ให้รีเซ็ต PIN ที่หน้าบุคลากร`;
    for (const admin of (db.users || []).filter(item => item.role === "Admin" && item.status !== "Inactive" && item.id !== user.id)) {
        createHrNotification(db, { recipientUserId: admin.id, title: "มีการกรอก PIN ผิดหลายครั้ง", body });
    }
    telegramNotify.send({ kind: "Pin-Failures", severity: "warning", title: "กรอก PIN ผิดหลายครั้ง", message: body }, telegramNotify.effectiveEnv(db)).catch(() => {});
}

function notifyHrApprover(db, request, kind) {
    hrSecurity.approvalRecipients(db, request.employeeId).forEach(recipientUserId => {
        createHrNotification(db, { recipientUserId, title: "มีคำขอ HR รออนุมัติ", body: `${(db.users || []).find(user => user.id === request.employeeId)?.name || request.employeeId} ส่งคำขอ${kind === "ot" ? "โอที" : kind === "attendance" ? "แก้ไขเวลาเข้างาน" : "ลา"}`, request, kind });
    });
}

function notifyHrExecutive(db, request, kind, actor) {
    (db.users || []).filter(user => [ "Admin", "Executive" ].includes(user.role)).forEach(user => createHrNotification(db, { recipientUserId: user.id, title: "มีคำขอ HR รออนุมัติขั้นสุดท้าย", body: `คำขอ${kind === "ot" ? "โอที" : kind === "attendance" ? "แก้ไขเวลาเข้างาน" : "ลา"} ผ่านหัวหน้างานแล้ว`, request, kind, actor }));
}

function notifyHrEmployee(db, request, kind, title, body) {
    createHrNotification(db, { recipientUserId: request.employeeId, title, body, request, kind });
}

// No-show without leave: tell the employee and their step-1 approvers; tell the employee the decision.
function notifyAbsence(db, record) {
    const name = (db.users || []).find(user => user.id === record.employeeId)?.name || record.employeeId;
    createHrNotification(db, { recipientUserId: record.employeeId, title: "ขาดงานโดยไม่ได้แจ้งลา", body: `ระบบไม่พบการเช็คอินวันที่ ${record.date} และไม่มีใบลา กรุณาชี้แจงในแอป หรือยื่นใบลา/ขอแก้เวลา`, request: record, kind: "absence" });
    hrSecurity.approvalRecipients(db, record.employeeId).forEach(recipientUserId => createHrNotification(db, { recipientUserId, title: "พนักงานขาดงานไม่แจ้ง รอหัวหน้ายืนยัน", body: `${name} ไม่เช็คอินวันที่ ${record.date} และไม่มีใบลา`, request: record, kind: "absence" }));
}

function notifyAbsenceStep(db, record, action, actor) {
    if (action === "explain") {
        const name = (db.users || []).find(user => user.id === record.employeeId)?.name || record.employeeId;
        hrSecurity.approvalRecipients(db, record.employeeId).forEach(recipientUserId => createHrNotification(db, { recipientUserId, title: "พนักงานชี้แจงการขาดงานแล้ว", body: `${name} วันที่ ${record.date}: ${record.explanation}`, request: record, kind: "absence", actor }));
    } else {
        notifyHrEmployee(db, record, "absence", record.status === "violation" ? "หัวหน้ายืนยัน: ขาดงานไม่แจ้ง" : "หัวหน้ายกเว้นการขาดงานแล้ว", `วันที่ ${record.date}${record.decisionNote ? ` · ${record.decisionNote}` : ""}`);
    }
}

function runAbsenceScan(db) {
    return hrAbsence.scan(db, nowIso(), record => notifyAbsence(db, record));
}

function applyApprovedAttendanceCorrection(db, request) {
    return hrWorkflows.applyCorrection(db, request, nowIso());
}

function hrRequireSelfServiceActor(db, req, employeeId) {
    const actor = sessionUser(db, req);
    if (!actor) return { error: "ไม่พบผู้ยื่นคำขอ" };
    if (actor.id !== employeeId && ![ "Admin", "Executive" ].includes(actor.role)) return { error: "ยื่นคำขอแทนได้เฉพาะผู้ดูแลระบบหรือผู้บริหาร" };
    return { actor };
}

function requireBillingActor(actor) {
    return actor && [ "Billing", "Admin", "Executive" ].includes(actor.role) ? actor : null;
}

function requireSessionRole(db, req, roles) {
    const actor = sessionUser(db, req);
    return actor && roles.includes(actor.role) ? actor : null;
}

function requirePickupActor(db, req, jobs) {
    const actor = requireSessionRole(db, req, [ "Driver", "Admin", "Executive", "Team_Transport" ]);
    if (!actor) return null;
    if (actor.role === "Driver" && jobs.some(job => String(job.driverId || "") !== actor.id)) return null;
    return actor;
}

const LOAD_PLAN_ROUNDS = String(process.env.LOAD_PLAN_ROUNDS || "08:00,12:00,16:00").split(",").map(value => value.trim()).filter(Boolean);

const TERMINAL_PROFILES = {
    TG: {
        label: "TG",
        note: "TG flow: booking, plate/bay confirm, original documents, weighing, dimension, X-Ray, Re-X-Ray, loading.",
        statuses: [ "BookingRequested", "TerminalConfirmed", "LoadedFromWH3", "ArrivedAtTerminal", "WeighingCompleted", "DimensionCompleted", "XRayPassed", "LoadingCompleted", "LoadingDetailCompleted" ],
        checklist: [ "cargo_transfer", "permit" ],
        slaMinutes: 180
    },
    TGINT: {
        label: "TG Inter",
        note: "TG Inter requires tighter document tracking and frequent Re-X-Ray monitoring.",
        statuses: [ "BookingRequested", "TerminalConfirmed", "LoadedFromWH3", "ArrivedAtTerminal", "WeighingCompleted", "DimensionCompleted", "XRayPassed", "ReXRayRequired", "LoadingCompleted", "LoadingDetailCompleted" ],
        checklist: [ "cargo_transfer", "permit" ],
        slaMinutes: 180
    },
    BFS: {
        label: "BFS",
        note: "BFS focus: queue risk, narrow trailer parking, short unloading target, and grouping same-product multi-vehicle jobs.",
        statuses: [ "BookingRequested", "TerminalConfirmed", "LoadedFromWH3", "ArrivedAtTerminal", "WeighingCompleted", "DimensionCompleted", "XRayPassed", "LoadingCompleted", "LoadingDetailCompleted" ],
        checklist: [ "cargo_transfer", "permit" ],
        slaMinutes: 30
    }
};

const WH3_DOCUMENT_LABELS = outboundDocuments.LABELS;

function normalizeTerminal(value) {
    // Another warehouse keeps its typed name ("อื่นๆ: <name>"); it follows the same steps as TG.
    if (/^\s*อื่นๆ/.test(String(value || ""))) return String(value).trim().slice(0, 80);
    const text = String(value || "").trim().toUpperCase().replace(/[\s_-]/g, "");
    if (text === "TGINT" || text === "TGINTER" || text === "TGINTERNATIONAL") return "TGINT";
    if (text === "BFS") return "BFS";
    return "TG";
}

function requiredWh3Checklist(job = {}) {
    return outboundDocuments.wh3Required(job);
}

function checklistStatus(checked = [], required = []) {
    const checkedSet = new Set(Array.isArray(checked) ? checked : []);
    const missing = required.filter(item => !checkedSet.has(item));
    return {
        required: required,
        checked: [ ...checkedSet ],
        missing: missing,
        ready: missing.length === 0,
        labels: required.map(key => ({
            key: key,
            label: WH3_DOCUMENT_LABELS[key] || key,
            checked: checkedSet.has(key)
        }))
    };
}

function wh3DispatchStatus(job = {}) {
    const required = requiredWh3Checklist(job);
    return checklistStatus(job.wh3PreDispatchChecklist, required);
}

function processTrackingStatus(job = {}) {
    const terminal = normalizeTerminal(job.terminalDestination || job.destination || job.routeType || "TG");
    const xrayState = job.status === "ReXRayRequired" || job.requiresRescan ? "ReXRayRequired" : job.xrayStatus === "Passed" ? "XRayPassed" : "";
    const approval = job.approvalStatus || (job.csConfirmed ? job.manualExtra ? "ManualExtraApproved" : "CSApproved" : "PendingCSApproval");
    return {
        planning: job.planMatched ? "ConfirmedByPlan" : job.manualExtra ? "ManualExtraEntered" : "Pending",
        approval: approval,
        wh3Documents: job.wh3PreDispatchReady ? "DocumentReady" : "DocumentPending",
        transport: job.terminalWorkflowStatus || (job.aotApprovedAt ? "TerminalConfirmed" : job.aotBookedAt ? "BookingRequested" : ""),
        terminal: terminal,
        terminalStatus: xrayState || job.status || "",
        closing: job.closingStatus || (job.loadingDetailUploaded ? "LoadingDetailCompleted" : ""),
        billing: job.billingStatus || (job.readyForBilling ? "ReadyForBilling" : "")
    };
}

function planVersionLabel(plan = {}) {
    return [ plan.flightDate || plan.workDate || "", plan.planRound || "", plan.id || "" ].filter(Boolean).join(" / ");
}

function normalizePlanRound(value, importedAt = nowIso()) {
    const text = String(value || "").trim();
    const matched = LOAD_PLAN_ROUNDS.find(round => text.startsWith(round.slice(0, 2)) || text === round);
    if (matched) return matched;
    const hour = bangkokHour(importedAt);
    if (hour < 12) return "08:00";
    if (hour < 16) return "12:00";
    return "16:00";
}

function bangkokHour(iso = nowIso()) {
    return Number(bangkokHourFormatter.format(new Date(iso)));
}

function jobWorkDate(job = {}) {
    return job.workDate || job.pickupDate || bangkokDate(job.readyTime || job.flightTime || job.createdAt || nowIso());
}

function latestPlanForDate(db, workDate) {
    const plans = (db.loadPlans || []).filter(plan => plan.flightDate === workDate);
    return plans[plans.length - 1] || null;
}

function jobInPlan(plan, houseNumber) {
    return Boolean(plan?.rows?.some(row => row.houseNumber === houseNumber));
}

function deriveApprovalFields(db, job, payload = {}) {
    const now = nowIso();
    const workDate = payload.workDate || payload.pickupDate || jobWorkDate(job);
    const latestPlan = latestPlanForDate(db, workDate);
    const inPlan = Boolean(payload.planMatched ?? jobInPlan(latestPlan, job.houseNumber));
    const planRound = payload.planRound || (inPlan ? latestPlan?.planRound : job.planRound) || "";
    const manualSource = payload.planSource || payload.sourceChannel || job.planSource || "ManualExtra";
    const isManualExtra = !inPlan && (payload.manualExtra === true || manualSource !== "LoadPlan");
    const afterFinalRound = !inPlan && (payload.afterFinalRound === true || planRound === "After16" || planRound === "หลัง 16:00" || bangkokHour(payload.createdAt || job.createdAt || now) >= 16);
    let csConfirmed = inPlan ? true : Boolean(payload.csConfirmed ?? job.csConfirmed);
    // Work starts at WH3: no CS step, so a new job passes as it comes in.
    if (!csConfirmed && startAtWh3.enabled(db) && startAtWh3.passCs(job, now)) csConfirmed = true;
    Object.assign(job, {
        workDate: workDate,
        planDate: workDate,
        planRound: inPlan ? planRound || "08:00" : planRound || job.planRound || "Manual",
        planSource: inPlan ? "LoadPlan" : manualSource,
        planMatched: inPlan,
        manualExtra: isManualExtra,
        afterFinalRound: afterFinalRound,
        csConfirmed: csConfirmed,
        approvalStatus: inPlan ? "ConfirmedByPlan" : csConfirmed ? "ManualExtraApproved" : "PendingCSApproval",
        csApprovalRequired: !inPlan && !csConfirmed,
        evidenceRequired: !inPlan && !csConfirmed,
        evidenceChannel: payload.evidenceChannel || job.evidenceChannel || (isManualExtra ? "Line/Email" : ""),
        evidenceNote: payload.evidenceNote || job.evidenceNote || "",
        mustReturnWh3: true,
        routePolicy: "ReturnWH3BeforeTerminal",
        doorClosedPhotoRequired: true,
        updatedAt: payload.skipUpdatedAt ? job.updatedAt : now
    });
}

function applyPlanConfirmation(db, plan, importedBy = "LoadPlan") {
    const now = nowIso();
    let confirmed = 0;
    for (const row of plan.rows || []) {
        const job = findJob(db, row.houseNumber);
        if (!job) continue;
        const wasPendingManual = job.manualExtra && !job.csConfirmed;
        deriveApprovalFields(db, job, {
            planMatched: true,
            planRound: plan.planRound,
            pickupDate: plan.flightDate,
            planSource: "LoadPlan"
        });
        job.csConfirmedBy = importedBy || "LoadPlan";
        job.csConfirmedAt = job.csConfirmedAt || now;
        job.confirmedByPlanAt = now;
        job.confirmedByPlanId = plan.id;
        if (wasPendingManual) job.manualExtraResolvedByPlan = true;
        job.approvalTrail ||= [];
        job.approvalTrail.push({
            at: now,
            type: wasPendingManual ? "ManualExtraResolvedByPlan" : "ConfirmedByPlan",
            by: importedBy || "LoadPlan",
            from: wasPendingManual ? "PendingCSApproval" : job.approvalStatus,
            to: "ConfirmedByPlan",
            planId: plan.id || "",
            planRound: plan.planRound || "",
            planVersion: planVersionLabel(plan)
        });
        confirmed += 1;
    }
    return confirmed;
}

function deriveFlightSla(job, referenceTime = Date.now()) {
    return flightRisk.derive(job, referenceTime);
}

function refreshFlightSla(db) {
    return flightRisk.refresh(db, { now: Date.now(), formatTime: formatBangkok });
}

function normalizeJob(job) {
    const flightRisk = deriveFlightSla(job);
    const flightMs = new Date(job.flightTime).getTime();
    const hoursToFlight = isNaN(flightMs) ? null : Math.round((flightMs - Date.now()) / 36e5 * 10) / 10;
    const loadingDone = Boolean(job.loadingDetailUploaded);
    const terminal = normalizeTerminal(job.terminalDestination || job.destination || job.routeType || "TG");
    const wh3Documents = wh3DispatchStatus({
        ...job,
        terminalDestination: terminal
    });
    const publicJob = { ...job };
    for (const key of ["transportCost", "fuelCost", "costConfirmedAt", "costConfirmedBy"]) delete publicJob[key];
    if (publicJob.operationsEvents) publicJob.operationsEvents = publicJob.operationsEvents.filter(event => event.action !== "price");
    return {
        ...publicJob,
        inboundReceiptSummary: inboundReceipts.house(job),
        qaVerified: warehouseQuality.approved(job),
        pairScanRequired: Boolean(job.qaApproval || job.pairScanRef || job.pairScanAt) && pairScan.required(job),
        terminalProfile: TERMINAL_PROFILES[terminal],
        wh3Documents: wh3Documents,
        processTracking: processTrackingStatus(job),
        flightTimeLabel: formatBangkok(job.flightTime),
        hoursToFlight: hoursToFlight,
        redFlag: hoursToFlight !== null && hoursToFlight >= 0 && hoursToFlight < 4 && !loadingDone,
        ...flightRisk,
        canUploadLoadingDetail: false
    };
}

function buildDashboard(db) {
    db.billing ||= [];
    db.loadPlans ||= [];
    db.locations ||= [];
    db.activityLogs ||= [];
    db.attachments ||= [];
    db.importChanges ||= [];
    db.importHistory ||= [];
    db.alerts ||= [];
    db.customers ||= [];
    // A waiting next trip says which truck it waits for, so boards can show why it has not moved.
    const jobs = (db.jobs || []).map(job => {
        const normalized = normalizeJob(job);
        const wait = job.nextTripAfter ? cargoIssuePlan.nextTripWait(db, job) : null;
        return wait ? { ...normalized, nextTripWait: wait } : normalized;
    });
    // Round 1 jobs say which next trip their truck goes on to, while that trip still waits.
    dockPlanning.markRoundNextTrips(db, jobs);
    const byFlight = new Map;
    for (const job of jobs) {
        if (!byFlight.has(job.flightNo)) byFlight.set(job.flightNo, []);
        byFlight.get(job.flightNo).push(job);
    }
    for (const group of byFlight.values()) {
        const canUpload = group.every(job => job.xrayStatus === "Passed");
        for (const job of group) job.canUploadLoadingDetail = canUpload;
    }
    const openJobs = jobs.filter(job => job.status !== "Billed").length;
    const readyForBilling = jobs.filter(job => job.readyForBilling).length;
    const billedAmount = db.billing.reduce((sum, bill) => sum + Number(bill.amount || 0), 0);
    const pendingAmount = jobs.filter(job => job.readyForBilling).reduce((sum, job) => sum + Number(job.amount || 0), 0);
    const averageDurationMinutes = averageCompletedDuration(db.activityLogs);
    const planToday = bangkokDate();
    const currentPlan = latestPlanForDate(db, planToday);
    const approvalSummary = {
        inPlan: jobs.filter(job => job.planMatched || job.approvalStatus === "ConfirmedByPlan").length,
        manualExtra: jobs.filter(job => job.manualExtra).length,
        pendingCs: jobs.filter(job => job.approvalStatus === "PendingCSApproval" || job.csApprovalRequired).length,
        evidenceRequired: jobs.filter(job => job.evidenceRequired).length,
        csApproved: jobs.filter(job => [ "CSApproved", "ManualExtraApproved" ].includes(job.approvalStatus)).length,
        afterFinalRound: jobs.filter(job => job.afterFinalRound).length,
        mustReturnWh3: jobs.filter(job => job.mustReturnWh3).length,
        // Keep legacy values while the pickup flow uses Loading → PickedUp.
        missingDoorPhoto: jobs.filter(job => job.doorClosedPhotoRequired && !job.doorClosedPhotoAt && [ "CargoLoaded", "Delivered", "Loading", "PickedUp" ].includes(job.status)).length,
        paused: jobs.filter(job => job.kpiPaused).length,
        documentReady: jobs.filter(job => job.wh3Documents?.ready || job.wh3PreDispatchReady).length,
        documentPending: jobs.filter(job => job.terminalDestination && !(job.wh3Documents?.ready || job.wh3PreDispatchReady)).length,
        bookingRequested: jobs.filter(job => job.terminalWorkflowStatus === "BookingRequested" || job.aotBookedAt).length,
        terminalConfirmed: jobs.filter(job => job.terminalWorkflowStatus === "TerminalConfirmed" || job.aotApprovedAt).length,
        loadingDetailCompleted: jobs.filter(job => job.loadingDetailUploaded).length,
        latestPlanRound: currentPlan?.planRound || "",
        latestPlanRows: currentPlan?.totalRows || 0
    };
    const terminalJobs = jobs.filter(job => job.terminalDestination || [ "TG", "TGINT", "BFS" ].includes(normalizeTerminal(job.destination || job.routeType)));
    const terminalSummary = Object.keys(TERMINAL_PROFILES).map(key => {
        const rows = terminalJobs.filter(job => normalizeTerminal(job.terminalDestination || job.destination || job.routeType) === key);
        return {
            key: key,
            label: TERMINAL_PROFILES[key].label,
            total: rows.length,
            bookingRequested: rows.filter(job => job.terminalWorkflowStatus === "BookingRequested" || job.aotBookedAt).length,
            terminalConfirmed: rows.filter(job => job.terminalWorkflowStatus === "TerminalConfirmed" || job.aotApprovedAt).length,
            queued: rows.filter(job => job.terminalWorkflowStatus === "VehicleQueued").length,
            arrived: rows.filter(job => [ "Arrived", "ArrivedAtTerminal" ].includes(job.terminalWorkflowStatus) || job.terminalArrivedAt).length,
            unloading: rows.filter(job => job.terminalWorkflowStatus === "UnloadingStarted").length,
            completed: rows.filter(job => job.terminalWorkflowStatus === "UnloadingCompleted" || job.loadingDetailUploaded).length,
            slaMinutes: TERMINAL_PROFILES[key].slaMinutes,
            risks: rows.filter(job => job.terminalRiskFlag || key === "BFS" && job.terminalWorkflowStatus === "VehicleQueued").length
        };
    });
    const documentMatrix = jobs.filter(job => job.terminalDestination || job.destination || job.wh3PreDispatchReady || job.manualExtra || job.planMatched).slice(0, 80).map(job => {
        const docs = job.wh3Documents || wh3DispatchStatus(job);
        return {
            houseNumber: job.houseNumber,
            customerName: job.customerName || "",
            flightNo: job.flightNo || "",
            terminal: normalizeTerminal(job.terminalDestination || job.destination || job.routeType),
            workDate: job.workDate || job.planDate || job.pickupDate || "",
            approvalStatus: job.approvalStatus || "",
            ready: Boolean(docs.ready),
            missing: docs.missing || [],
            labels: docs.labels || []
        };
    });
    const flightRiskJobs = jobs.filter(job => FLIGHT_RISK_ALERT_STATUSES.has(job.flightRiskStatus) && job.effectiveAirportDueAt && !TERMINAL_REACHED_STATUSES.has(job.status)).sort((a, b) => new Date(a.effectiveAirportDueAt) - new Date(b.effectiveAirportDueAt)).slice(0, 60);
    const flightRiskSummary = {
        dueToday: jobs.filter(job => job.flightRiskStatus === "DueToday").length,
        warning: jobs.filter(job => job.flightRiskStatus === "Warning").length,
        urgent: jobs.filter(job => job.flightRiskStatus === "Urgent").length,
        critical: jobs.filter(job => [ "Critical", "Breached" ].includes(job.flightRiskStatus)).length,
        noMiss: jobs.filter(job => job.mustNotMissFlight && !TERMINAL_REACHED_STATUSES.has(job.status)).length
    };
    return {
        startAtWh3: startAtWh3.enabled(db),
        jobs: jobs,
        receiptMasters: [...inboundReceipts.overview(db.jobs || []).masters.values()],
        locations: db.locations,
        billing: db.billing.slice(-20).reverse(),
        attachments: db.attachments.slice(-30).reverse(),
        importChanges: (db.importChanges || []).slice(-50).reverse(),
        importHistory: (db.importHistory || []).slice(-5).reverse(),
        alerts: (db.alerts || []).slice(-20).reverse(),
        flightRiskJobs: flightRiskJobs,
        staffStats: buildStaffStats(db),
        metrics: {
            openJobs: openJobs,
            readyForBilling: readyForBilling,
            billedAmount: billedAmount,
            pendingAmount: pendingAmount,
            averageDurationMinutes: averageDurationMinutes,
            approvalSummary: approvalSummary,
            terminalSummary: terminalSummary,
            flightRiskSummary: flightRiskSummary,
            documentMatrix: documentMatrix
        }
    };
}

// Keep the mobile bootstrap deliberately small.  Calling buildDashboard here
// would calculate desktop-only aggregates and staff statistics across every
// job before filtering, which can make a field phone appear stuck on loading.
function buildMobileDashboard(db, viewer) {
    const role = viewer?.role || "";
    if (role === "People_Viewer") return { jobs: [], receiptMasters: [], locations: [], alerts: [], billing: [], attachments: [], metrics: {} };
    if (role === "Employee") return { jobs: [], receiptMasters: [], locations: [], alerts: [], billing: [], attachments: [], metrics: {} };
    const ownDriverJob = job => job.driverId === viewer?.id && job.csConfirmed && job.cargoIssuedAt;
    const jobsForRole = {
        Driver: job => ownDriverJob(job),
        // Use the persisted workflow states.  The former aliases
        // WaitingRelease/WaitingDock/Unloading were never emitted by the
        // current Driver → WH3 flow, so Warehouse users could not find a job
        // after the driver received the release document.
        WH_Staff: job => [ "ReturnInProgress", "ReturningWH3", "ArrivedWH3", "AwaitingReleaseDocument", "WaitingForDock", "ReceivedAtWH3", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal", "Inbound", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved" ].includes(job.status),
        WH3_TeamLeader: job => [ "ReturnInProgress", "ReturningWH3", "ArrivedWH3", "AwaitingReleaseDocument", "WaitingForDock", "ReceivedAtWH3", "DocumentChecked", "PendingEI", "InboundOpened", "HouseIdentified", "Stored", "ReadyForTerminal", "Inbound", "OutboundLocated", "OutboundPicking", "EIApproved", "AOTQueueBooked", "AOTQueueApproved" ].includes(job.status),
        Team_Transport: job => ![ "Billed", "Completed", "Cancelled" ].includes(job.status),
        EI_Customer: job => [ "ReadyForTerminal", "OutboundLocated", "OutboundPicking", "OutboundConfirmed", "EIApprovalPending", "EIApproved", "AOTQueueBooked", "AOTQueueApproved" ].includes(job.status),
        Check_House: job => [ "ReturnInProgress", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "XRayHold", "ReXRayRequired", "PackingConsolidation", "OutboundLoading", "AtTerminal", "Weighing", "XRay", "ReadyForBilling" ].includes(job.status),
        Terminal: job => [ "ReturnInProgress", "AOTQueueApproved", "GoodsLoaded", "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "XRayHold", "ReXRayRequired", "PackingConsolidation", "OutboundLoading", "AtTerminal", "Weighing", "XRay", "ReadyForBilling" ].includes(job.status),
        Billing: job => job.readyForBilling || [ "PendingBillingReview", "BillingReviewed", "InvoiceDrafted", "InvoiceSent" ].includes(job.status)
    }[role];
    const source = role === "Driver" ? splitLegs.workItems(db.jobs).map(splitLegs.plain) : (db.jobs || []);
    let jobs = source.filter(jobsForRole || (() => true)).map(job => driverDock.project(normalizeJob(job),db.dock));
    // A next trip stays locked on the driver's phone until the round before it reaches WH3.
    if (role === "Driver") jobs = jobs.map(job => job.nextTripAfter ? { ...job, nextTripWaiting: cargoIssuePlan.nextTripWaiting(db, job) } : job);
    // The driver's screen offers test evidence only where the server would accept it.
    if (role === "Driver") jobs = jobs.map(job => !testEvidence.SIT_HOUSE.test(String(job.houseNumber || "")) && testEvidence.allowed(db, job.houseNumber) ? { ...job, testEvidence: true } : job);
    // WH sees which trucks at WH3 must unload first because they go on to a next trip.
    if (["Admin", "Executive", "WH_Staff", "WH3_TeamLeader"].includes(role)) {
        const trips = new Map();
        jobs = jobs.map(job => {
            if (!job.batchId || !job.arrivedWh3At || job.wh3UnloadCompletedAt) return job;
            if (!trips.has(job.batchId)) trips.set(job.batchId, dockPlanning.nextTrip(db, [job]));
            const trip = trips.get(job.batchId);
            return trip ? { ...job, nextTrip: { houses: trip.houses, flightNo: trip.flightNo, unloadByAt: trip.unloadByAt } } : job;
        });
    }
    const relevantHouses = new Set(jobs.map(job => job.houseNumber));
    const relevantMasters = new Set(jobs.map(job => inboundReceipts.masterKey(job)).filter(Boolean));
    return {
        jobs,
        ...(role === "Driver" ? { pickupSignature: driverPickupSignal.signature(db, viewer.id) } : {}),
        receiptMasters: ["Admin", "Executive", "WH_Staff", "WH3_TeamLeader"].includes(role) ? [...inboundReceipts.overview(db.jobs || []).masters.entries()].filter(([key]) => relevantMasters.has(key)).map(([, summary]) => summary) : [],
        locations: db.locations || [],
        alerts: (db.alerts || []).filter(alert => !alert.houseNumber || relevantHouses.has(alert.houseNumber)).slice(-100).reverse(),
        billing: [],
        attachments: [],
        metrics: {}
    };
}

function buildStaffStats(db) {
    // Pickup work is complete for the driver once every assigned House has
    // been collected, including the return-to-WH3 and release/dock stages.
    // Retain legacy Delivered for historical records.
    const finishedStatuses = new Set([ "Delivered", "PickedUp", "ReturningWH3", "ArrivedWH3", "AwaitingReleaseDocument", "WaitingForDock", "Stored", "ReadyForTerminal", "TerminalArrived", "ReadyForBilling", "InvoiceSent", "Billed" ]);
    return (db.users || []).map(user => {
        const logRows = (db.activityLogs || []).filter(log => log.userId === user.id);
        const houses = new Set(logRows.map(log => log.houseNumber).filter(Boolean));
        if (user.role === "Driver") {
            db.jobs.filter(job => job.driverId === user.id).forEach(job => houses.add(job.houseNumber));
        }
        const jobs = [ ...houses ].map(house => findJob(db, house)).filter(Boolean);
        const completed = jobs.filter(job => finishedStatuses.has(job.status)).length;
        const errors = logRows.filter(log => /Error|Hold|Rescan|Re-XRay/i.test(log.activityType || "")).length;
        const durations = logRows.filter(log => log.startTime && log.endTime).map(log => (new Date(log.endTime) - new Date(log.startTime)) / 6e4).filter(value => Number.isFinite(value) && value >= 0);
        const averageDurationMinutes = durations.length ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : 0;
        const completionRate = jobs.length ? completed / jobs.length : 0;
        const errorRate = logRows.length ? errors / logRows.length : 0;
        const kpi = jobs.length ? Math.max(0, Math.min(100, Math.round(completionRate * 80 + (1 - errorRate) * 20))) : 0;
        return {
            userId: user.id,
            totalJobs: jobs.length,
            completedJobs: completed,
            errors: errors,
            averageDurationMinutes: averageDurationMinutes,
            kpi: kpi
        };
    });
}

function averageCompletedDuration(logs) {
    const durations = logs.filter(log => log.startTime && log.endTime).map(log => (new Date(log.endTime) - new Date(log.startTime)) / 6e4).filter(value => Number.isFinite(value) && value >= 0);
    if (!durations.length) return 0;
    return Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length);
}

function findJob(db, houseNumber) {
    return db.jobs.find(job => job.houseNumber === houseNumber || job.id === houseNumber)
        || db.jobs.find(job => (job.mergedHouseNumbers || []).includes(houseNumber));
}

// Pickup actions: a split House resolves to the acting driver's truck (leg view).
function pickupTargets(db, req, payload) {
    return splitLegs.targets(findPayloadJobs(db, payload), sessionUser(db, req), payload) || [];
}

function findPayloadJobs(db, payload) {
    const houses = Array.isArray(payload.houseNumbers) && payload.houseNumbers.length ? payload.houseNumbers : [ payload.houseNumber ];
    if (houses.some(house => typeof house !== "string" || !house.trim())) return [];
    const jobs = [...new Set(houses.map(house => house.trim()))].map(house => findJob(db, house));
    return jobs.length && jobs.every(Boolean) ? jobs : [];
}

function pickupRoundKey(job) { return require("../../public/legacy/transport-round-core.js").identity(job).id; }

function findPickupArrivalRoundJobs(db, requestedJobs) {
    if (!requestedJobs.length) return [];
    const roundKeys = new Set(requestedJobs.map(pickupRoundKey).filter(Boolean));
    if (!roundKeys.size) return requestedJobs;
    const driverIds = new Set(requestedJobs.map(job => String(job.driverId || "")));
    const pool = requestedJobs.some(job => splitLegs.parentOf(job) !== job) ? splitLegs.workItems(db.jobs) : (db.jobs || []);
    const expanded = pool.filter(job =>
        driverIds.has(String(job.driverId || "")) && roundKeys.has(pickupRoundKey(job))
        // A House cancelled before the truck left must not hold up the rest of its round.
        && !(job.status === "Cancelled" && !job.routeStartedAt && !requestedJobs.includes(job))
    );
    return expanded.length ? expanded : requestedJobs;
}

function pickupDispatchIsReady(jobs) {
    return jobs.length > 0 && jobs.every(job => job.csConfirmed && job.cargoIssuedAt);
}

function upsertJob(db, payload) {
    const houseNumber = String(payload.houseNumber || "").trim();
    if (!houseNumber) throw new Error("House number is required");
    const now = nowIso();
    let job = findJob(db, houseNumber);
    if (payload.customerId && !payload.customerName && !db.customers.some(item => item.id === payload.customerId)) throw new Error("ไม่พบลูกค้าที่เลือก กรุณาเลือกใหม่");
    const customer = payload.customerName ? getOrCreateCustomer(db, payload.customerName, payload)
        : db.customers.find(item => item.id === (payload.customerId || job?.customerId))
            || getOrCreateCustomer(db, job?.customerName || "ไม่ระบุลูกค้า", payload);
    if (!job) {
        job = {
            id: payload.jobId && !db.jobs.some(item => item.id === payload.jobId) ? payload.jobId : `JOB-${crypto.randomUUID()}`,
            houseNumber: houseNumber,
            createdAt: now
        };
        db.jobs.push(job);
    }
    if (db.jobs.some(item => item !== job && item.id === job.id)) {
        const previousId = job.id;
        job.id = `JOB-${crypto.randomUUID()}`;
        for (const plan of db.loadPlans || []) for (const row of plan.rows || []) {
            if (row.houseNumber === job.houseNumber && row.jobId === previousId) row.jobId = job.id;
        }
    }
    Object.assign(job, {
        customerId: customer.id,
        customerName: customer.name,
        flightNo: payload.flightNo || job.flightNo || "TBC",
        // ไม่มีเวลาบินจริง = ปล่อยว่าง (เดิมเติมเวลาปัจจุบัน +8 ชม. ทำให้ทุกงานกลายเป็นงานด่วนปลอม)
        flightTime: payload.flightTime || job.flightTime || "",
        status: payload.status || job.status || "Pending",
        driverId: payload.driverId ?? job.driverId ?? "",
        driverName: payload.driverName ?? job.driverName ?? "",
        vehiclePlate: payload.vehiclePlate ?? job.vehiclePlate ?? "",
        batchId: payload.batchId || job.batchId || "",
        booking: payload.booking || job.booking || "",
        actualCount: payload.actualCount || job.actualCount || "",
        invoiceNo: payload.invoiceNo || job.invoiceNo || "",
        contact: payload.contact || job.contact || "",
        tel: payload.tel || job.tel || "",
        shippingDoc: payload.shippingDoc || job.shippingDoc || "",
        pickupLocation: payload.pickupLocation || job.pickupLocation || "",
        pickupDate: payload.pickupDate || job.pickupDate || "",
        workDate: payload.workDate || payload.pickupDate || job.workDate || job.pickupDate || "",
        csConfirmed: payload.csConfirmed ?? job.csConfirmed ?? false,
        planRound: payload.planRound || job.planRound || "",
        planSource: payload.planSource || payload.sourceChannel || job.planSource || "",
        approvalStatus: payload.approvalStatus || job.approvalStatus || "",
        evidenceChannel: payload.evidenceChannel || job.evidenceChannel || "",
        evidenceNote: payload.evidenceNote || job.evidenceNote || "",
        evidenceRequired: Boolean(payload.evidenceRequired ?? job.evidenceRequired),
        manualExtra: Boolean(payload.manualExtra ?? job.manualExtra),
        afterFinalRound: Boolean(payload.afterFinalRound ?? job.afterFinalRound),
        driverType: payload.driverType || job.driverType || "",
        subcontractorRate: payload.subcontractorRate ?? job.subcontractorRate ?? "",
        terminalDestination: payload.terminalDestination || job.terminalDestination || "",
        terminalWorkflowStatus: payload.terminalWorkflowStatus || job.terminalWorkflowStatus || "",
        terminalWorkflowEvents: Array.isArray(job.terminalWorkflowEvents) ? job.terminalWorkflowEvents : [],
        wh3PreDispatchChecklist: Array.isArray(payload.wh3PreDispatchChecklist) ? payload.wh3PreDispatchChecklist : Array.isArray(job.wh3PreDispatchChecklist) ? job.wh3PreDispatchChecklist : [],
        wh3PreDispatchReady: Boolean(payload.wh3PreDispatchReady ?? job.wh3PreDispatchReady),
        wh3PreDispatchNote: payload.wh3PreDispatchNote || job.wh3PreDispatchNote || "",
        productType: payload.productType || job.productType || (payload.isLithium ?? job.isLithium ? "Lithium" : "General"),
        amount: payload.amount ?? job.amount ?? "",
        readyForBilling: Boolean(payload.readyForBilling ?? job.readyForBilling),
        vehicleType: payload.vehicleType || job.vehicleType || "",
        destination: payload.destination || job.destination || "WH3",
        pieceCount: payload.pieceCount || job.pieceCount || "",
        pickupItems: normalizePickupItems(payload.pickupItems || job.pickupItems || ""),
        destAirport: payload.destAirport || job.destAirport || "",
        consigneeName: payload.consigneeName || job.consigneeName || "",
        mawbNumber: payload.mawbNumber || job.mawbNumber || "",
        icNumber: payload.icNumber || job.icNumber || "",
        packageType: payload.packageType || job.packageType || "",
        weight: payload.weight ?? job.weight ?? "",
        volWeight: payload.volWeight ?? job.volWeight ?? "",
        cbm: payload.cbm ?? job.cbm ?? "",
        cargoType: payload.cargoType || job.cargoType || "normal",
        isLithium: Boolean(payload.isLithium ?? job.isLithium),
        requiresLithiumDocs: Boolean(payload.isLithium ?? job.requiresLithiumDocs),
        dgType: payload.dgType || job.dgType || "",
        cargoDesc: payload.cargoDesc || job.cargoDesc || "",
        edocCin: payload.edocCin ?? job.edocCin ?? "",
        edocInv: payload.edocInv ?? job.edocInv ?? "",
        readyTime: payload.readyTime || job.readyTime || "",
        closeTime: payload.closeTime || job.closeTime || "",
        // เวลาปิดรับสินค้าของสายการบิน ใช้คำนวณกำหนดส่งเมื่อยังไม่รู้เที่ยวบิน
        cargoCutoffAt: payload.cargoCutoffAt || job.cargoCutoffAt || "",
        pickupPhone: payload.pickupPhone || job.pickupPhone || "",
        contactPerson: payload.contactPerson || job.contactPerson || "",
        carrier: payload.carrier || job.carrier || "",
        ownerCode: payload.ownerCode || job.ownerCode || "",
        refsNo: payload.refsNo || job.refsNo || "",
        source: payload.source || job.source || "",
        pickupCase: payload.pickupCase || job.pickupCase || (payload.adminPrepared ?? job.adminPrepared ? "SpecialMD" : "GeneralManual"),
        cargoFormMode: payload.cargoFormMode || job.cargoFormMode || (payload.adminPrepared ?? job.adminPrepared ? "AdminPrepared" : "DriverWrites"),
        adminPrepared: Boolean(payload.adminPrepared ?? job.adminPrepared),
        updatedAt: now
    });
    deriveApprovalFields(db, job, payload);
    return job;
}

function getOrCreateCustomer(db, name, payload = {}) {
    const cleanName = String(name || "").trim() || "Unknown Customer";
    const found = db.customers.find(customer => customer.name.toLowerCase() === cleanName.toLowerCase());
    if (found) return customerMerge.resolve(db, found);
    // A name cut at 20 characters by the source file joins the customer that has the full name,
    // only when there is exactly one; several full names are left for Admin to choose.
    const full = customerMerge.fullMatches(db, cleanName);
    if (full.length === 1) return full[0];
    const idBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "customer";
    let id = `c_${idBase}`;
    let counter = 2;
    while (db.customers.some(customer => customer.id === id)) {
        id = `c_${idBase}_${counter++}`;
    }
    const customer = {
        id: id,
        name: cleanName,
        taxId: "",
        billingEmail: "",
        creditTerm: 0,
        phone: payload.pickupPhone || "",
        contactPerson: payload.contactPerson || "",
        address: payload.pickupLocation || ""
    };
    db.customers.push(customer);
    return customer;
}

function normalizePickupItems(value) {
    if (Array.isArray(value)) return value;
    return String(value || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
        const [houseNumber, dest, carton, pickupDate, route, booking, invoiceNo, contact, tel] = line.split(",").map(cell => cell.trim());
        return {
            houseNumber: houseNumber,
            dest: dest || "",
            destination: dest || "",
            // dest is the flight destination.  Pickup must always follow the
            // separately supplied route, which defaults to WH3.
            pickupDestination: route || "WH3",
            carton: carton || "",
            pickupDate: pickupDate || "",
            route: route || "",
            routeType: route || "",
            booking: booking || "",
            bookingNo: booking || "",
            invoiceNo: invoiceNo || "",
            contact: contact || "",
            tel: tel || ""
        };
    });
}

function parseCsvRows(csvText) {
    return String(csvText || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => line.split(",").map(cell => cell.trim()));
}

function parseCsvTable(csvText) {
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    const text = String(csvText || "");
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const next = text[i + 1];
        if (char === '"' && inQuotes && next === '"') {
            cell += '"';
            i++;
        } else if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
            row.push(cell);
            cell = "";
        } else if ((char === "\n" || char === "\r") && !inQuotes) {
            if (char === "\r" && next === "\n") i++;
            row.push(cell);
            if (row.some(value => String(value).trim())) rows.push(row);
            row = [];
            cell = "";
        } else {
            cell += char;
        }
    }
    row.push(cell);
    if (row.some(value => String(value).trim())) rows.push(row);
    if (!rows.length) return [];
    const headers = rows[0].map(header => String(header || "").replace(/^\uFEFF/, "").trim());
    return rows.slice(1).map(values => {
        const record = {};
        headers.forEach((header, index) => record[header] = String(values[index] || "").trim());
        return record;
    });
}

function parseScdDate(value) {
    const raw = String(value || "").trim();
    const match = raw.match(/^(\d{2})\.(\d{2})\.(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
    if (!match) return "";
    const [, dd, mm, yy, hh = "00", min = "00"] = match;
    const year = Number(yy) >= 70 ? `19${yy}` : `20${yy}`;
    return new Date(`${year}-${mm}-${dd}T${hh}:${min}:00+07:00`).toISOString();
}

function csvCell(row, ...names) {
    for (const name of names) {
        const exact = row[name];
        if (exact !== undefined && exact !== null && String(exact).trim() !== "") return String(exact).trim();
        const normalizedName = String(name).toLowerCase().replace(/[\s_-]+/g, "");
        const foundKey = Object.keys(row).find(key => key.toLowerCase().replace(/[\s_-]+/g, "") === normalizedName);
        if (foundKey) {
            const value = row[foundKey];
            if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
        }
    }
    return "";
}

function isScdWorkRow(row) {
    const onhand = csvCell(row, "ONHAND", "ON_HAND", "House Number", "house_number");
    if (!onhand || /^\d{2}\.\d{2}\.\d{2}$/.test(onhand)) return false;
    return Boolean(csvCell(row, "PICKUP", "CUSTOMER", "CUSTOMER_NAME") || csvCell(row, "HAWB", "HOUSE_NUMBER") || csvCell(row, "DEST", "DESTINATION_CITY"));
}

function importScdRows(db, csvText) {
    const sourceRecords = parseCsvTable(csvText).filter(isScdWorkRow);
    const recordMap = new Map;
    let duplicateRows = 0;
    for (const row of sourceRecords) {
        const hawb = csvCell(row, "HAWB", "HOUSE_NUMBER", "House Number", "house_number");
        const onhand = csvCell(row, "ONHAND", "ON_HAND", "Onhand");
        const houseNumber = hawb && hawb.toUpperCase() !== "AIR" ? hawb : onhand;
        const key = houseNumber.toUpperCase();
        if (!key) continue;
        if (recordMap.has(key)) duplicateRows += 1;
        recordMap.set(key, row);
    }
    const records = [ ...recordMap.values() ];
    const imported = [];
    const changes = [];
    let newJobs = 0;
    let changedJobs = 0;
    let unchangedJobs = 0;
    let notIssuedCount = 0;
    let skippedOldRows = 0;
    for (const row of records) {
        const pick = (...names) => {
            for (const name of names) {
                const value = row[name];
                if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
                const normalizedName = String(name).toLowerCase().replace(/[\s_-]+/g, "");
                const foundKey = Object.keys(row).find(key => key.toLowerCase().replace(/[\s_-]+/g, "") === normalizedName);
                if (foundKey) {
                    const foundValue = row[foundKey];
                    if (foundValue !== undefined && foundValue !== null && String(foundValue).trim() !== "") return String(foundValue).trim();
                }
            }
            return "";
        };
        const hawb = pick("HAWB", "HOUSE_NUMBER", "House Number", "house_number");
        const onhand = pick("ONHAND", "ON_HAND", "Onhand");
        const houseNumber = hawb && hawb.toUpperCase() !== "AIR" ? hawb : onhand;
        const dest = pick("DEST", "Dest", "DESTINATION_CITY", "Destination City");
        const qty = pick("QTY", "Qty", "AMOUNT", "Amount", "CARTON", "Carton");
        const customerName = pick("PICKUP", "Pickup", "CUSTOMER", "Customer", "CUSTOMER_NAME", "Customer Name");
        const route = pick("ROUTE", "Route", "TERMINAL", "Terminal", "DESTINATION_ROUTE", "LOAD_TO") || "WH3";
        const booking = pick("BOOKING", "Booking", "BOOKING_NO", "Booking No", "BK", "BookingNo");
        const invoiceNo = pick("INVOICE", "INVOICE_NO", "Invoice No", "INVOICE NO", "INV", "Invoice");
        const contact = pick("CONTACT_PERSON", "CONTACT", "Contact", "Contact Person");
        const tel = pick("PHONE", "TEL", "Tel", "Telephone", "MOBILE", "PHONE_NO");
        const readyTime = parseScdDate(row.READY);
        const closeTime = parseScdDate(row.CLOSE);
        if (!currentFeedPolicy.allowsImportDate(db, readyTime, closeTime)) {
            skippedOldRows += 1;
            continue;
        }
        const existing = findJob(db, houseNumber);
        const changeSet = [];
        if (!existing) {
            changeSet.push("NEW_JOB");
            newJobs += 1;
        } else {
            if ((existing.destAirport || "").trim() !== dest) changeSet.push("DEST_CHANGED");
            if ((existing.closeTime || existing.flightTime || "") !== (closeTime || readyTime || existing.flightTime || "")) changeSet.push("FLIGHT_TIME_CHANGED");
            if (String(existing.pieceCount || "") !== qty) changeSet.push("QTY_CHANGED");
            if ((existing.customerName || "").trim() !== customerName) changeSet.push("CUSTOMER_CHANGED");
            if (changeSet.length) changedJobs += 1; else unchangedJobs += 1;
        }
        const job = upsertJob(db, {
            jobId: onhand,
            houseNumber: houseNumber,
            onhand: onhand,
            customerName: customerName,
            destAirport: dest,
            pickupDate: readyTime ? readyTime.slice(0, 10) : "",
            pickupLocation: row.Address,
            pickupPhone: tel || row.PHONE,
            contactPerson: contact || row.CONTACT_PERSON,
            contact: contact,
            tel: tel,
            booking: booking,
            invoiceNo: invoiceNo,
            owner: row.OWNER,
            carrier: row.CARRIER,
            pieceCount: qty,
            pickupItems: `${houseNumber},${dest || ""},${qty},${readyTime ? readyTime.slice(0, 10) : ""},${route},${booking},${invoiceNo},${contact},${tel}`,
            packageType: "Carton",
            destination: route,
            routeType: route,
            flightNo: dest || "TBC",
            flightTime: closeTime || readyTime || addHoursIso(8),
            readyTime: readyTime,
            closeTime: closeTime,
            weight: row.WEIGHT,
            refs: row["REFS#"],
            status: existing?.status || "Pending",
            cargoFormMode: existing?.cargoFormMode || "AdminPrepared",
            adminPrepared: existing ? Boolean(existing.adminPrepared) : true,
            csConfirmed: existing ? existing.csConfirmed ?? false : false,
            csConfirmedBy: existing?.csConfirmedBy || null,
            csConfirmedAt: existing?.csConfirmedAt || null,
            csInvoiceNo: existing?.csInvoiceNo || ""
        });
        const notIssued = !job.cargoIssuedAt;
        if (notIssued) notIssuedCount += 1;
        if (changeSet.length || notIssued) {
            const change = {
                id: `CHG-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
                houseNumber: job.houseNumber,
                onhand: onhand,
                customerName: job.customerName,
                changes: changeSet,
                notIssued: notIssued,
                message: buildImportChangeMessage(job, changeSet, notIssued),
                createdAt: nowIso()
            };
            changes.push(change);
        }
        imported.push(job);
    }
    db.importChanges = [ ...db.importChanges || [], ...changes ].slice(-300);
    return {
        imported: imported,
        changes: changes,
        totalRows: sourceRecords.length,
        uniqueRows: records.length,
        newJobs: newJobs,
        changedJobs: changedJobs,
        unchangedJobs: unchangedJobs,
        duplicateRows: duplicateRows,
        duplicateJobs: unchangedJobs + duplicateRows,
        skippedOldRows: skippedOldRows,
        notIssued: notIssuedCount
    };
}

function unescapeXml(value) {
    return String(value || "").replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function parseXlsxRows(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 100) throw new Error("empty file");
    let eocd = -1;
    const minTail = Math.max(0, buf.length - 65557);
    for (let i = buf.length - 22; i >= minTail; i--) {
        if (buf.readUInt32LE(i) === 101010256) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) throw new Error("not an xlsx (zip) file");
    const count = buf.readUInt16LE(eocd + 10);
    let ptr = buf.readUInt32LE(eocd + 16);
    const entries = {};
    for (let n = 0; n < count; n++) {
        if (buf.readUInt32LE(ptr) !== 33639248) break;
        const method = buf.readUInt16LE(ptr + 10);
        const csize = buf.readUInt32LE(ptr + 20);
        const nameLen = buf.readUInt16LE(ptr + 28);
        const extraLen = buf.readUInt16LE(ptr + 30);
        const cmtLen = buf.readUInt16LE(ptr + 32);
        const lho = buf.readUInt32LE(ptr + 42);
        const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);
        entries[name] = {
            method: method,
            csize: csize,
            lho: lho
        };
        ptr += 46 + nameLen + extraLen + cmtLen;
    }
    const readEntry = name => {
        const e = entries[name];
        if (!e) return null;
        const nameLen = buf.readUInt16LE(e.lho + 26);
        const extraLen = buf.readUInt16LE(e.lho + 28);
        const start = e.lho + 30 + nameLen + extraLen;
        const data = buf.slice(start, start + e.csize);
        return xlsxXml.normalize(e.method === 0 ? data.toString("utf8") : zlib.inflateRawSync(data).toString("utf8"));
    };
    const shared = [];
    const ssXml = readEntry("xl/sharedStrings.xml");
    if (ssXml) {
        const siRe = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
        let m;
        while (m = siRe.exec(ssXml)) {
            const ts = m[1].match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || [];
            shared.push(unescapeXml(ts.map(t => t.replace(/^<t[^>]*>/, "").replace(/<\/t>$/, "")).join("")));
        }
    }
    const sheetFile = Object.keys(entries).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))[0];
    if (!sheetFile) throw new Error("no worksheet found");
    const xml = readEntry(sheetFile);
    const rows = [];
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let rm;
    while (rm = rowRe.exec(xml)) {
        const cells = [];
        let cm;
        while (cm = cellRe.exec(rm[1])) {
            const attrs = cm[1];
            const inner = cm[2] || "";
            const ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1];
            const type = (attrs.match(/t="(\w+)"/) || [])[1] || "n";
            let v = null;
            if (type === "inlineStr") {
                const t = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
                v = t ? unescapeXml(t[1]) : "";
            } else {
                const vm = inner.match(/<v[^>]*>([\s\S]*?)<\/v>/);
                if (vm) {
                    if (type === "s") v = shared[Number(vm[1])] ?? ""; else if (type === "str" || type === "b") v = unescapeXml(vm[1]); else v = Number(vm[1]);
                }
            }
            if (ref && v !== null) {
                let ci = 0;
                for (const ch of ref) ci = ci * 26 + (ch.charCodeAt(0) - 64);
                cells[ci - 1] = v;
            }
        }
        rows.push(cells);
    }
    return rows;
}

function xlsxSerialToDate(v) {
    return new Date(Math.round((v - 25569) * 864e5));
}

function xlsxDateStr(v) {
    if (typeof v !== "number" || v < 60) {
        const s = String(v ?? "").trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) {
            const mons = [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ];
            return Number(m[3]) + "-" + mons[Number(m[2]) - 1] + "-" + m[1].slice(2);
        }
        return s;
    }
    const d = xlsxSerialToDate(v);
    const mons = [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ];
    return d.getUTCDate() + "-" + mons[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2);
}

function xlsxTimeStr(v) {
    if (typeof v !== "number") {
        const m = String(v || "").match(/(\d{1,2}):(\d{2})/);
        return m ? m[1].padStart(2, "0") + ":" + m[2] : "00:00";
    }
    const mins = Math.round(v % 1 * 1440);
    return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
}

function xlsxUtcIso(v) {
    if (typeof v !== "number" || v < 60) return "";
    return new Date(Math.round((v - 25569) * 864e5) - 7 * 36e5).toISOString();
}

function xlsxNumStr(v) {
    if (v == null) return "";
    if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
    return String(v).trim();
}

function detectXlsxKind(rows) {
    for (const r of rows.slice(0, 40)) {
        const labels = Array.from(r, v => String(v == null ? "" : v).trim().toUpperCase());
        if (labels.includes("MAWB") && labels.includes("DEST") && (labels.includes("EDOC_CIN") || labels.includes("GRS WGT"))) return "consol";
        if (labels.includes("ONHAND") && labels.includes("PICKUP")) return "pickup";
    }
    return "";
}

function consolPackageInfo(row, map) {
    return consolPacking(row, map);
}

function consolXlsxToCsv(rows) {
    const out = [ [ "IC", "IC", "MAWB" ] ];
    const csvCell = v => {
        const s = String(v == null ? "" : v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    let map = null;
    for (const r of rows) {
        const labels = Array.from(r, v => String(v == null ? "" : v).trim().toUpperCase());
        if (labels.includes("MAWB") && labels.includes("DEST") && (labels.includes("EDOC_CIN") || labels.includes("GRS WGT"))) {
            map = {
                ic: labels.indexOf("IC"),
                mawb: labels.indexOf("MAWB"),
                dg: labels.indexOf("DG"),
                flt: labels.indexOf("FLT"),
                fltDate: labels.indexOf("FLT DATE"),
                dest: labels.indexOf("DEST"),
                etd: labels.indexOf("ETD"),
                grs: labels.indexOf("GRS WGT"),
                vol: labels.indexOf("VOL WGT"),
                cbm: labels.indexOf("CBM"),
                cin: labels.indexOf("EDOC_CIN"),
                inv: labels.findIndex(l => l.startsWith("EDOC_(")),
                desc: labels.indexOf("DESC")
            };
            continue;
        }
        if (!map) continue;
        const cell = i => i >= 0 && r[i] != null ? r[i] : "";
        const S = i => String(cell(i)).trim();
        if (/^total$/i.test(S(map.dest))) continue;
        const cinVal = S(map.cin);
        const dgVal = S(map.dg).toUpperCase();
        const mawbVal = xlsxNumStr(cell(map.mawb));
        const packageInfo = consolPackageInfo(r, map);
        const isDetail = cinVal === "✓" || cinVal === "✗" || /^(N|L|LN|DG)$/.test(dgVal) && /^[A-Z0-9]{6,}$/i.test(mawbVal);
        if (isDetail) {
            if (!mawbVal || !/^[A-Z0-9-]{6,}$/i.test(mawbVal)) continue;
            out.push([ "", xlsxDateStr(cell(map.ic)), mawbVal, dgVal || "N", "", S(map.flt), S(map.fltDate), S(map.dest), packageInfo.pieces, packageInfo.packageType, "", "", xlsxNumStr(cell(map.grs)), xlsxNumStr(cell(map.vol)), xlsxNumStr(cell(map.cbm)), "", cinVal, S(map.inv), S(map.desc), packageInfo.packageCounts.PLT || "", packageInfo.packageCounts.CTN || "" ]);
        } else if (mawbVal) {
            const ic = xlsxNumStr(cell(map.ic)) || mawbVal;
            if (!/^[A-Z0-9]/i.test(ic) || /CONSOL|REPORT/i.test(ic)) continue;
            out.push([ ic, ic, mawbVal, "", "", S(map.flt), xlsxDateStr(cell(map.fltDate)), S(map.dest), xlsxTimeStr(cell(map.etd)) ]);
        }
    }
    return out.map(r => r.map(csvCell).join(",")).join("\n");
}

function loadPlanRowsFromXlsx(xrows) {
    const out = [];
    if (detectXlsxKind(xrows) === "consol") {
        let map = null, master = null;
        for (const r of xrows) {
            const labels = Array.from(r, v => String(v == null ? "" : v).trim().toUpperCase());
            if (labels.includes("MAWB") && labels.includes("DEST") && (labels.includes("EDOC_CIN") || labels.includes("GRS WGT"))) {
                map = {
                    ic: labels.indexOf("IC"),
                    mawb: labels.indexOf("MAWB"),
                    dg: labels.indexOf("DG"),
                    flt: labels.indexOf("FLT"),
                    fltDate: labels.indexOf("FLT DATE"),
                    dest: labels.indexOf("DEST"),
                    etd: labels.indexOf("ETD"),
                    grs: labels.indexOf("GRS WGT"),
                    vol: labels.indexOf("VOL WGT"),
                    cbm: labels.indexOf("CBM"),
                    cin: labels.indexOf("EDOC_CIN"),
                    inv: labels.findIndex(l => l.startsWith("EDOC_(")),
                    desc: labels.indexOf("DESC")
                };
                continue;
            }
            if (!map) continue;
            const cell = i => i >= 0 && r[i] != null ? r[i] : "";
            const S = i => String(cell(i)).trim();
            if (/^total$/i.test(S(map.dest))) continue;
            const cinVal = S(map.cin);
            const dgVal = S(map.dg).toUpperCase();
            const mawbVal = xlsxNumStr(cell(map.mawb));
            const isDetail = cinVal === "✓" || cinVal === "✗" || /^(N|L|LN|DG)$/.test(dgVal) && /^[A-Z0-9]{6,}$/i.test(mawbVal);
            if (isDetail) {
                if (!mawbVal || !/^[A-Z0-9-]{6,}$/i.test(mawbVal)) continue;
                out.push({
                    houseNumber: mawbVal,
                    flightNumber: master?.flight || "",
                    weight: parseFloat(xlsxNumStr(cell(map.grs))) || 0,
                    pieces: parseInt(xlsxNumStr(cell(map.etd))) || 0,
                    destination: S(map.dest) || master?.dest || "",
                    awbNumber: master?.mawb || "",
                    etdFromCsv: master?.etd || "",
                    customerName: S(map.flt)
                });
            } else if (mawbVal) {
                const ic = xlsxNumStr(cell(map.ic)) || mawbVal;
                if (/CONSOL|REPORT/i.test(ic)) continue;
                master = {
                    mawb: mawbVal,
                    flight: S(map.flt),
                    dest: S(map.dest),
                    etd: xlsxTimeStr(cell(map.etd))
                };
            }
        }
        return out;
    }
    let headers = null, hdrIdx = -1;
    for (let i = 0; i < Math.min(xrows.length, 40); i++) {
        const labels = Array.from(xrows[i], v => String(v == null ? "" : v).trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_"));
        if (labels.some(h => /HOUSE|HAWB/.test(h))) {
            headers = labels;
            hdrIdx = i;
            break;
        }
    }
    if (hdrIdx < 0) return out;
    const idx = re => headers.findIndex(h => re.test(String(h || "")));
    const houseCol = idx(/HOUSE|HAWB|AWB/), flightCol = idx(/FLIGHT|FLT/), weightCol = idx(/WEIGHT|WGT/), pcsCol = idx(/PCS|PIECES|PIECE|QTY/), destCol = idx(/DEST/), awbCol = idx(/AWB_NO|AWBNO|MAWB|MASTER/), etdCol = idx(/ETD|FLIGHT_TIME|DEPARTURE/), custCol = idx(/CUSTOMER|SHIPPER|CONSIGN|PICKUP/);
    for (const r of xrows.slice(hdrIdx + 1)) {
        const S = i => i >= 0 && r[i] != null ? String(r[i]).trim() : "";
        const houseNumber = xlsxNumStr(r[houseCol]);
        if (!/^[A-Z]{0,3}[0-9][A-Z0-9-]{4,}$/i.test(houseNumber)) continue;
        out.push({
            houseNumber: houseNumber,
            flightNumber: S(flightCol),
            weight: parseFloat(xlsxNumStr(r[weightCol])) || 0,
            pieces: parseInt(xlsxNumStr(r[pcsCol])) || 0,
            destination: S(destCol),
            awbNumber: S(awbCol),
            etdFromCsv: S(etdCol),
            customerName: S(custCol)
        });
    }
    return out;
}

function importPickupXlsxRows(db, rows) {
    const imported = [], changes = [];
    let newJobs = 0, changedJobs = 0, totalRows = 0, skippedOldRows = 0;
    let map = null;
    for (const r of rows) {
        const labels = Array.from(r, v => String(v == null ? "" : v).trim().toUpperCase());
        if (labels.includes("ONHAND") && labels.includes("PICKUP")) {
            map = {
                onhand: labels.indexOf("ONHAND"),
                hawb: labels.indexOf("HAWB"),
                dest: labels.indexOf("DEST"),
                pickup: labels.indexOf("PICKUP"),
                phone: labels.indexOf("PHONE"),
                contact: labels.indexOf("CONTACT_PERSON"),
                owner: labels.indexOf("OWNER"),
                carrier: labels.indexOf("CARRIER"),
                dra: labels.indexOf("DRA"),
                qty: labels.indexOf("QTY"),
                weight: labels.indexOf("WEIGHT"),
                flt: labels.indexOf("FLT") >= 0 ? labels.indexOf("FLT") : labels.indexOf("FLIGHT"),
                mawb: labels.indexOf("MAWB") >= 0 ? labels.indexOf("MAWB") : labels.indexOf("MASTER"),
                ready: labels.indexOf("READY"),
                close: labels.indexOf("CLOSE"),
                address: labels.indexOf("ADDRESS"),
                refs: labels.findIndex(l => l.startsWith("REFS"))
            };
            continue;
        }
        if (!map) continue;
        const S = i => i >= 0 && r[i] != null ? String(r[i]).trim() : "";
        const onhandRaw = r[map.onhand];
        const onhand = typeof onhandRaw === "number" ? onhandRaw > 1e6 ? xlsxNumStr(onhandRaw) : "" : String(onhandRaw || "").trim();
        if (!/^[A-Z]{0,3}\d{6,}$/i.test(onhand)) continue;
        totalRows += 1;
        const readyTime = xlsxUtcIso(r[map.ready]);
        const closeTime = xlsxUtcIso(r[map.close]);
        if (!currentFeedPolicy.allowsImportDate(db, readyTime, closeTime)) {
            skippedOldRows += 1;
            continue;
        }
        const existing = findJob(db, onhand);
        if (existing && existing.houseNumber !== onhand && (existing.mergedHouseNumbers || []).includes(onhand)) {
            imported.push(updateMergedPickup(existing, {
                onhandNumber: onhand, pieceCount: xlsxNumStr(r[map.qty]),
                pickupLocation: S(map.address), pickupPhone: S(map.phone),
                contactPerson: S(map.contact), readyTime,
                closeTime
            }));
            changedJobs += 1;
            continue;
        }
        if (!existing) {
            newJobs += 1;
            changes.push({
                id: "CHG-" + Date.now() + "-" + crypto.randomBytes(2).toString("hex"),
                houseNumber: onhand,
                customerName: S(map.pickup),
                changes: [ "NEW_JOB" ],
                notIssued: true,
                message: "งาน Pickup ใหม่ " + onhand,
                createdAt: nowIso()
            });
        } else {
            changedJobs += 1;
        }
        const job = upsertJob(db, {
            houseNumber: onhand,
            customerName: S(map.pickup),
            destAirport: S(map.dest),
            pieceCount: xlsxNumStr(r[map.qty]),
            weight: xlsxNumStr(r[map.weight]),
            pickupLocation: S(map.address),
            pickupPhone: S(map.phone),
            tel: S(map.phone),
            contact: S(map.contact),
            contactPerson: S(map.contact),
            carrier: S(map.carrier),
            ownerCode: S(map.owner),
            refsNo: S(map.refs),
            flightNo: S(map.flt),
            mawbNumber: xlsxNumStr(r[map.mawb]),
            readyTime,
            closeTime,
            // CLOSE = เวลาปิดรับของสายการบิน ใช้เป็นกำหนดส่งได้แม้ยังไม่รู้เที่ยวบิน
            cargoCutoffAt: closeTime,
            pickupDate: typeof r[map.ready] === "number" && r[map.ready] > 60 ? xlsxSerialToDate(r[map.ready]).toISOString().slice(0, 10) : "",
            status: existing ? existing.status : "Pending",
            adminPrepared: existing ? Boolean(existing.adminPrepared) : true,
            source: "PickupReportXlsx"
        });
        // Retain both source identifiers. Never replace the persisted job key
        // or carry workflow state from another job with the matching HAWB.
        job.onhandNumber = onhand;
        const hawbNumber = xlsxNumStr(r[map.hawb]);
        if (hawbNumber) job.hawbNumber = hawbNumber;
        imported.push(job);
    }
    return {
        imported: imported,
        changes: changes,
        newJobs: newJobs,
        changedJobs: changedJobs,
        duplicateJobs: changedJobs,
        duplicateRows: 0,
        totalRows: totalRows,
        uniqueRows: totalRows,
        skippedOldRows: skippedOldRows,
        notIssued: imported.filter(j => !j.cargoIssuedAt).length
    };
}

function isGlobalConsolFormat(csvText) {
    const firstLine = String(csvText || "").split(/\r?\n/).find(l => l.trim());
    return /^IC,IC,MAWB/i.test(String(firstLine || "").trim());
}

function parseFltDate(str) {
    const months = {
        Jan: 1,
        Feb: 2,
        Mar: 3,
        Apr: 4,
        May: 5,
        Jun: 6,
        Jul: 7,
        Aug: 8,
        Sep: 9,
        Oct: 10,
        Nov: 11,
        Dec: 12
    };
    const m = String(str || "").match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
    if (!m) return "";
    const day = m[1].padStart(2, "0");
    const monKey = m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase();
    const month = String(months[monKey] || 1).padStart(2, "0");
    const year = m[3].length <= 2 ? "20" + m[3] : m[3];
    return year + "-" + month + "-" + day;
}

function parseGlobalConsolCsv(csvText) {
    const rows = [];
    let row = [], cell = "", inQ = false;
    for (const ch of String(csvText || "")) {
        if (ch === '"') {
            inQ = !inQ;
        } else if (ch === "," && !inQ) {
            row.push(cell.trim());
            cell = "";
        } else if ((ch === "\n" || ch === "\r") && !inQ) {
            row.push(cell.trim());
            cell = "";
            if (row.some(c => c)) rows.push(row);
            row = [];
        } else {
            cell += ch;
        }
    }
    row.push(cell.trim());
    if (row.some(c => c)) rows.push(row);
    const isDgValue = v => /^(N|L|LN|DG)$/i.test((v || "").trim());
    const isHouseNo = v => /^[A-Z0-9]{6,}$/i.test((v || "").trim()) && !/^total$/i.test((v || "").trim());
    const isMasterIc = v => {
        const s = (v || "").trim();
        return s.length >= 8 && /^[A-Z0-9]/i.test(s) && !/^total$/i.test(s);
    };
    const shipments = [];
    let current = null;
    for (const r of rows) {
        const c0 = (r[0] || "").trim();
        const c1 = (r[1] || "").trim();
        const c2 = (r[2] || "").trim();
        const c3 = (r[3] || "").trim();
        if (/^IC$/i.test(c0) && /^IC$/i.test(c1)) continue;
        if (c0 === "HAWB") continue;
        if (!c0 && !c1 && !c2) continue;
        if (c0 && c1 && c0 === c1 && isMasterIc(c0)) {
            current = {
                ic: c0,
                mawb: c2,
                flight: (r[5] || "").trim(),
                fltDate: (r[6] || "").trim(),
                dest: (r[7] || "").trim(),
                etd: (r[8] || "").trim(),
                houses: [],
                format: "A"
            };
            shipments.push(current);
        } else if (isHouseNo(c0) && c1 === "X") {
            const houseNo = c0;
            let standalone = shipments.find(s => s.ic === "__STANDALONE__");
            if (!standalone) {
                standalone = {
                    ic: "__STANDALONE__",
                    mawb: "",
                    flight: "",
                    fltDate: "",
                    dest: "",
                    etd: "",
                    houses: [],
                    format: "B"
                };
                shipments.push(standalone);
            }
            standalone.houses.push({
                date: c3,
                houseNo: houseNo,
                dg: "N",
                shipper: (r[4] || "").trim(),
                consignee: (r[5] || "").trim(),
                dest: (r[6] || "").trim(),
                pcs: (r[7] || "").trim(),
                pkgType: "",
                grsWgt: (r[8] || "").trim().replace(/,/g, ""),
                volWgt: (r[9] || "").trim().replace(/,/g, ""),
                cbm: (r[10] || "").trim(),
                edocCin: (r[13] || "").trim(),
                edocInv: (r[14] || "").trim(),
                desc: ""
            });
        } else if (current && current.format === "A") {
            const houseNo = c2;
            if (!houseNo || /^total$/i.test(houseNo) || !isHouseNo(houseNo)) continue;
            const dg = isDgValue(c3) ? c3.toUpperCase() : "N";
            current.houses.push({
                date: (r[1] || r[0] || "").trim(),
                houseNo: houseNo,
                dg: dg,
                shipper: (r[5] || "").trim(),
                consignee: (r[6] || "").trim(),
                dest: (r[7] || "").trim(),
                pcs: (r[8] || "").trim(),
                pkgType: (r[9] || "").trim(),
                grsWgt: (r[12] || "").trim().replace(/,/g, ""),
                volWgt: (r[13] || "").trim().replace(/,/g, ""),
                cbm: (r[14] || "").trim(),
                edocCin: (r[16] || "").trim(),
                edocInv: (r[17] || "").trim(),
                desc: (r[18] || "").trim(),
                packageCounts: Object.fromEntries([["PLT", Number(r[19])], ["CTN", Number(r[20])]].filter(([, qty]) => Number(qty) > 0))
            });
        }
    }
    return shipments;
}

function importGlobalConsolRows(db, csvText) {
    const shipments = parseGlobalConsolCsv(csvText);
    const imported = [], changes = [], lpRows = [];
    let newJobs = 0, changedJobs = 0, unchangedJobs = 0, totalRows = 0, skippedOldRows = 0;
    for (const s of shipments) {
        const fltDateStr = parseFltDate(s.fltDate);
        const etdRaw = s.etd ? s.etd.replace(/^(\d+:\d+).*/, "$1") : "00:00";
        const [etdH, etdM] = etdRaw.split(":");
        const etdTime = (etdH || "0").padStart(2, "0") + ":" + (etdM || "00").padStart(2, "0");
        const flightDateTime = fltDateStr ? fltDateStr + "T" + etdTime + ":00+07:00" : "";
        for (const h of s.houses) {
            totalRows += 1;
            const houseDate = parseFltDate(h.date);
            if (!currentFeedPolicy.allowsImportDate(db, fltDateStr, houseDate)) {
                skippedOldRows += 1;
                continue;
            }
            const houseNumber = h.houseNo;
            if (!houseNumber) continue;
            const dgUp = (h.dg || "N").toUpperCase();
            const cargoType = dgUp === "L" || dgUp === "LN" ? "lithium" : dgUp === "DG" ? "dg" : "normal";
            const isLithium = cargoType === "lithium";
            const existing = findJob(db, houseNumber);
            const flightBefore = existing ? consolSchedule.scheduleSnapshot(existing) : null;
            const changeSet = [];
            if (!existing) {
                changeSet.push("NEW_JOB");
                newJobs += 1;
            } else {
                const newDest = s.dest || h.dest || "";
                if ((existing.destAirport || "") !== newDest) changeSet.push("DEST_CHANGED");
                const cleanMaster = value => String(value || "").replace(/[\s-]/g, "").toUpperCase();
                if (existing.mawbNumber && s.mawb && cleanMaster(existing.mawbNumber) !== cleanMaster(s.mawb)) {
                    changeSet.push("MASTER_CHANGED");
                    existing.masterChangeHistory = [ ...(existing.masterChangeHistory || []), { at: nowIso(), from: existing.mawbNumber, to: s.mawb, source: "ConsolPlan" } ].slice(-20);
                }
                changeSet.push(...consolSchedule.scheduleChanges(existing, { flightNo: s.flight, flightTime: flightDateTime }));
                if (changeSet.length) changedJobs += 1; else unchangedJobs += 1;
            }
            const job = upsertJob(db, {
                houseNumber: houseNumber,
                customerName: h.shipper,
                consigneeName: h.consignee,
                destAirport: s.dest || h.dest,
                flightNo: s.flight,
                // ไม่มีเที่ยวบินในไฟล์ = ปล่อยว่าง ห้ามเดาเวลาเอง ไม่งั้นงานจะกลายเป็นงานด่วนปลอม
                flightTime: flightDateTime || "",
                mawbNumber: s.mawb,
                icNumber: s.ic,
                pieceCount: h.pcs,
                packageType: h.pkgType || "CTN",
                weight: h.grsWgt,
                volWeight: h.volWgt,
                cbm: h.cbm,
                cargoType: cargoType,
                isLithium: isLithium,
                dgType: h.dg,
                cargoDesc: h.desc,
                edocCin: h.edocCin,
                edocInv: h.edocInv,
                status: existing ? existing.status : "Pending",
                adminPrepared: existing ? Boolean(existing.adminPrepared) : true,
                source: "GlobalConsolCSV"
            });
            if (h.packageCounts && Object.keys(h.packageCounts).length) job.packageCounts = h.packageCounts;
            if (changeSet.length) {
                changes.push({
                    id: "CHG-" + Date.now() + "-" + crypto.randomBytes(2).toString("hex"),
                    houseNumber: houseNumber,
                    customerName: job.customerName,
                    changes: changeSet,
                    flightBefore,
                    flightAfter: consolSchedule.scheduleSnapshot(job),
                    notIssued: !job.cargoIssuedAt,
                    message: buildImportChangeMessage(job, changeSet, !job.cargoIssuedAt),
                    createdAt: nowIso()
                });
            }
            imported.push(job);
            lpRows.push({
                houseNumber: houseNumber,
                flightNumber: s.flight || "",
                destination: (s.dest || h.dest || "").trim(),
                pieces: parseInt(h.pcs) || 0,
                weight: parseFloat((h.grsWgt || "").replace(/,/g, "")) || 0,
                awbNumber: s.mawb || "",
                customerName: (h.shipper || "").trim(),
                consigneeName: (h.consignee || "").trim(),
                matched: true,
                jobStatus: existing ? existing.status : "Pending",
                warehouseLocation: null,
                zoneId: null,
                flightTime: flightDateTime || null
            });
        }
    }
    db.importChanges = [ ...db.importChanges || [], ...changes ].slice(-300);
    return {
        imported: imported,
        changes: changes,
        totalRows: totalRows,
        uniqueRows: imported.length,
        newJobs: newJobs,
        changedJobs: changedJobs,
        unchangedJobs: unchangedJobs,
        duplicateRows: 0,
        duplicateJobs: unchangedJobs,
        skippedOldRows: skippedOldRows,
        notIssued: imported.filter(j => !j.cargoIssuedAt).length,
        format: "GlobalConsol",
        lpRows: lpRows
    };
}

function recordImportHistory(db, result, fileName = "SCD Pickup Report.csv", source = "Manual") {
    const entry = {
        id: `IMP-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        fileName: String(fileName || "SCD Pickup Report.csv").slice(0, 180),
        source: source,
        importedAt: nowIso(),
        totalRows: result.totalRows || 0,
        uniqueRows: result.uniqueRows || 0,
        newJobs: result.newJobs || 0,
        changedJobs: result.changedJobs || 0,
        duplicateJobs: result.duplicateJobs || 0,
        duplicateRows: result.duplicateRows || 0,
        skippedOldRows: result.skippedOldRows || 0,
        notIssued: result.notIssued || 0
    };
    db.importHistory = [ ...db.importHistory || [], entry ].slice(-5);
    return entry;
}

async function processImportFeedDirectory() {
    const db = readDb();
    db.integrations ||= {};
    db.integrations.importedFeedHashes ||= {};
    const files = fs.readdirSync(/* turbopackIgnore: true */ IMPORT_FEED_DIR).filter(name => /\.(csv|xlsx)$/i.test(name));
    const summary = {
        checked: files.length,
        importedFiles: 0,
        jobs: 0,
        changes: 0,
        checkedAt: nowIso()
    };
    for (const name of files) {
        const filePath = path.join(IMPORT_FEED_DIR, name);
        const fileBuf = fs.readFileSync(filePath);
        const hash = crypto.createHash("sha256").update(fileBuf).digest("hex");
        if (db.integrations.importedFeedHashes[name] === hash) continue;
        let result = null;
        if (/\.xlsx$/i.test(name)) {
            try {
                const rows = parseXlsxRows(fileBuf);
                const kind = detectXlsxKind(rows);
                if (kind === "consol") {
                    result = importGlobalConsolRows(db, consolXlsxToCsv(rows));
                    await sendConsolPlanAlerts(db, [ readConsolPlan(db, rows, name) ]);
                } else if (kind === "pickup") result = importPickupXlsxRows(db, rows);
            } catch (err) {
                console.error("[feed] xlsx parse failed:", name, err.message);
            }
            if (!result) {
                db.integrations.importedFeedHashes[name] = hash;
                continue;
            }
        } else {
            const csvText = fileBuf.toString("utf8");
            result = isGlobalConsolFormat(csvText) ? importGlobalConsolRows(db, csvText) : importScdRows(db, csvText);
        }
        recordImportHistory(db, result, name, "Automatic");
        db.integrations.importedFeedHashes[name] = hash;
        summary.importedFiles += 1;
        summary.jobs += result.imported.length;
        summary.changes += result.changes.length;
    }
    // Pickup (ONHAND) and Consol (HAWB) rows for the same shipment become one job when it is safe.
    if (summary.importedFiles) summary.autoMerge = autoMergeAfterImport(db, "system:feed");
    db.integrations.lastFeedRun = summary;
    if (summary.importedFiles) {
        await createAlert(db, `Automatic feed imported ${summary.jobs} jobs from ${summary.importedFiles} CSV file(s); ${summary.changes} change(s)`, summary.changes ? "warning" : "info");
    }
    writeDb(db);
    return summary;
}

function buildImportChangeMessage(job, changes, notIssued) {
    const parts = [];
    if (changes.includes("NEW_JOB")) parts.push(`งานใหม่ ${job.houseNumber}`);
    if (changes.includes("FLIGHT_TIME_CHANGED")) parts.push(`เที่ยวบิน/เวลาปิดเปลี่ยน ${job.houseNumber}`);
    else if (changes.includes("FLIGHT_CHANGED")) parts.push(`เที่ยวบินเปลี่ยน ${job.houseNumber}`);
    if (changes.includes("DEST_CHANGED")) parts.push(`ปลายทางเปลี่ยน ${job.houseNumber}`);
    if (changes.includes("QTY_CHANGED")) parts.push(`จำนวนเปลี่ยน ${job.houseNumber}`);
    if (changes.includes("CUSTOMER_CHANGED")) parts.push(`ลูกค้าเปลี่ยน ${job.houseNumber}`);
    if (notIssued) parts.push(`ยังไม่ออกใบงาน`);
    return parts.join(" · ") || `ยืนยันข้อมูล ${job.houseNumber}`;
}

function saveBase64File(db, {houseNumber: houseNumber, fileType: fileType, base64: base64, mimeType: mimeType}) {
    if (!base64) return null;
    const clean = String(base64).includes(",") ? String(base64).split(",").pop() : String(base64);
    const normalizedMimeType = String(mimeType || "image/jpeg").toLowerCase();
    const extensions = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp"
    };
    const ext = extensions[normalizedMimeType];
    if (!ext) throw new Error("รองรับเฉพาะไฟล์ PDF, JPG, PNG และ WebP");
    const content = Buffer.from(clean, "base64");
    if (content.length > 10 * 1024 * 1024) throw new Error("ไฟล์มีขนาดเกิน 10 MB");
    const fileId = `FILE-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const folder = path.join(/* turbopackIgnore: true */ STORAGE_DIR, houseNumber || "unassigned");
    fs.mkdirSync(folder, {
        recursive: true
    });
    const filename = `${fileId}${ext}`;
    const filePath = path.join(folder, filename);
    fs.writeFileSync(filePath, content);
    const url = `/storage/${encodeURIComponent(houseNumber || "unassigned")}/${filename}`;
    const attachment = {
        fileId: fileId,
        houseNumber: houseNumber,
        fileType: fileType,
        url: url,
        mimeType: normalizedMimeType,
        createdAt: nowIso()
    };
    db.attachments.push(attachment);
    durableAttachments.queue(attachment, content);
    return attachment;
}

function saveBase64Files(db, {houseNumber: houseNumber, fileType: fileType, files: files}) {
    if (!Array.isArray(files)) return [];
    return files.map(file => saveBase64File(db, {
        houseNumber: houseNumber,
        fileType: fileType,
        base64: file.base64,
        mimeType: file.mimeType
    })).filter(Boolean);
}

function whLog(db, entry) {
    if (!db.warehouseMap) return;
    if (!db.warehouseMap.log) db.warehouseMap.log = [];
    db.warehouseMap.log.push({
        ...entry,
        ts: nowIso()
    });
    if (db.warehouseMap.log.length > 500) db.warehouseMap.log = db.warehouseMap.log.slice(-500);
}

function warehouseLayoutPreset202609(existingLog = []) {
    const createdAt = nowIso();
    const zoneSpecs = [
        [ "R004", "R004 · สินค้าทั่วไป + ยาง", 2, 6, 2, "#bfdbfe", 40, 50 ],
        [ "R003", "R003 · สินค้าทั่วไป", 2, 8, 2, "#bfdbfe", 40, 230 ],
        [ "R002", "R002 · Waiting Area", 1, 6, 1, "#e2e8f0", 40, 410 ],
        [ "R001", "R001 · Small Package", 2, 10, 1, "#dbeafe", 40, 520 ],
        [ "LITHIUM", "พาเลท LITHIUM", 3, 6, 2, "#fecaca", 610, 50 ],
        [ "STORAGE", "โซนเก็บสินค้า", 3, 6, 2, "#bbf7d0", 610, 340 ],
        [ "WD", "สินค้า WD", 2, 6, 2, "#e9d5ff", 1180, 50 ],
        [ "RECEIVING", "พื้นที่งานรับ (Receiving)", 2, 6, 1, "#ddd6fe", 1180, 340 ]
    ];
    const zones = zoneSpecs.map(([ prefix, name, rows, cols, defaultLevels, color, canvasX, canvasY ]) => ({
        id: `zone_layout_202609_${prefix}`,
        name, prefix, rows, cols, defaultLevels, color, canvasX, canvasY,
        gridCol: 0, gridRow: 0, maxPallets: 0, maxBoxes: 0, createdAt
    }));
    const locations = zones.flatMap(zone => Array.from({ length: zone.rows * zone.cols }, (_, index) => ({
        id: `loc_${zone.id}_${index + 1}`,
        code: `${zone.prefix}-${String(index + 1).padStart(2, "0")}`,
        zoneId: zone.id,
        row: Math.floor(index / zone.cols),
        col: index % zone.cols,
        maxLevels: zone.defaultLevels,
        occupiedBy: []
    })));
    const dock = (id, x) => ({ id: `layout_202609_${id}`, type: "door", label: id, sublabel: "Dock", color: "#fef3c7", canvasX: x, canvasY: 760, ovW: 62, ovH: 56 });
    const overlays = [
        { id: "layout_202609_room1", type: "label", label: "ห้องที่ 1 · พื้นที่พักสินค้ารอจ่าย", color: "#fef3c7", canvasX: 40, canvasY: 690, ovW: 500, ovH: 55 },
        { id: "layout_202609_office", type: "office", label: "OFFICE", color: "#e5e7eb", canvasX: 610, canvasY: 670, ovW: 360, ovH: 75 },
        { id: "layout_202609_plastic", type: "label", label: "พาเลทพลาสติก", color: "#a5f3fc", canvasX: 610, canvasY: 620, ovW: 360, ovH: 40 },
        { id: "layout_202609_aisle1", type: "aisle", label: "ทางเดิน", color: "#f1f5f9", canvasX: 560, canvasY: 50, ovW: 32, ovH: 690 },
        { id: "layout_202609_aisle2", type: "aisle", label: "ทางเดิน", color: "#f1f5f9", canvasX: 1140, canvasY: 50, ovW: 28, ovH: 690 },
        { id: "layout_202609_main_gate", type: "door", label: "ประตูหลัก", color: "#fef9c3", canvasX: 245, canvasY: 5, ovW: 110, ovH: 34 },
        { id: "layout_202609_receiving_flow", type: "label", label: "รับเข้า → Receiving", color: "#ede9fe", canvasX: 1180, canvasY: 620, ovW: 330, ovH: 40 },
        ...[ 50, 145, 240, 335, 430 ].map((x, index) => dock(`D${index + 1}`, x)),
        ...[ 620, 735, 850 ].map((x, index) => dock(`D${index + 6}`, x)),
        ...[ 1195, 1310, 1425 ].map((x, index) => dock(`D${index + 9}`, x))
    ];
    const map = {
        layoutVersion: "2026-09-01",
        layoutName: "WH3 Layout 1-9-26 · รวม WH ด้านหลัง",
        zones,
        locations,
        overlays,
        buildingOutlines: [
            { id: "building-1", label: "อาคาร 1 · R001–R004 / Waiting Area", canvasX: 15, canvasY: 25, width: 640, height: 850, color: "#60a5fa", background: "rgba(239,246,255,.22)" },
            { id: "building-2", label: "อาคาร 2 · Lithium / เก็บสินค้า / Office", canvasX: 585, canvasY: 25, width: 400, height: 850, color: "#34d399", background: "rgba(236,253,245,.2)" },
            { id: "building-3", label: "อาคาร 3 · WD / Receiving", canvasX: 1155, canvasY: 25, width: 390, height: 850, color: "#a78bfa", background: "rgba(245,243,255,.2)" }
        ],
        log: existingLog
    };
    // The rear six-door area is part of the same physical WH3 plan, not a
    // separate map. Keep it in the base preset so a new layout starts complete.
    applyRearWarehouseLayout(map);
    ensureWarehouseLayoutBuildingGroups(map);
    return map;
}

// Layout drawn from the rear-warehouse plan supplied on 2026-10-13.  It is
// deliberately additive: applying it never replaces the existing WH3 map.
// The four pallet courts are physical 4 x 2 areas (8 pallet positions each).
const REAR_WAREHOUSE_BUILDING_ID = "building-rear-20261013";
const REAR_WAREHOUSE_PREFIX = "rear_20261013_";

function rearWarehouseLayoutComponents(createdAt = nowIso()) {
    const courts = [
        [ "D6", "ลานหลัง · ประตู 6 · ขนถ่ายพาเลท", "RB6", 70, 1550 ],
        [ "D4", "ลานหลัง · ประตู 4 · ขนถ่ายพาเลท", "RB4", 570, 1550 ],
        [ "D2", "ลานหลัง · ประตู 2 · ปิดสนิท", "RB2", 1070, 1550 ],
        [ "D1", "ลานหลัง · ประตู 1 · ปิดสนิท", "RB1", 1320, 1550 ]
    ];
    const zones = courts.map(([ door, name, prefix, canvasX, canvasY ]) => ({
        id: `${REAR_WAREHOUSE_PREFIX}zone_${door}`,
        name,
        prefix,
        rows: 2,
        cols: 4,
        defaultLevels: 1,
        color: "#fb923c",
        canvasX,
        canvasY,
        gridCol: 0,
        gridRow: 0,
        // Each court is four positions across and two positions deep.
        maxPallets: 8,
        maxBoxes: 0,
        storageMode: "Flexible",
        buildingId: REAR_WAREHOUSE_BUILDING_ID,
        createdAt
    }));
    const locations = zones.flatMap(zone => Array.from({ length: 8 }, (_, index) => ({
        id: `loc_${zone.id}_${index + 1}`,
        code: `${zone.prefix}-${String(index + 1).padStart(2, "0")}`,
        zoneId: zone.id,
        row: Math.floor(index / 4),
        col: index % 4,
        maxLevels: 1,
        occupiedBy: []
    })));
    const overlay = (id, type, label, color, canvasX, canvasY, ovW, ovH, sublabel = "") => ({
        id: `${REAR_WAREHOUSE_PREFIX}${id}`,
        type,
        label,
        sublabel,
        color,
        canvasX,
        canvasY,
        ovW,
        ovH,
        buildingId: REAR_WAREHOUSE_BUILDING_ID
    });
    const overlays = [
        overlay("office", "office", "OFFICE", "#dbeafe", 770, 1030, 250, 170, "ตรงกับประตู 3"),
        overlay("door6", "door", "ประตู 6", "#dbeafe", 125, 1450, 165, 38, "ขนถ่ายพาเลท"),
        overlay("door5", "door", "ประตู 5", "#dcfce7", 385, 1450, 165, 38, "คนเดินเข้า-ออก"),
        overlay("door4", "door", "ประตู 4", "#dbeafe", 625, 1450, 165, 38, "ขนถ่ายพาเลท"),
        overlay("door3", "door", "ประตู 3", "#dcfce7", 850, 1450, 165, 38, "คนเดินเข้า-ออก"),
        overlay("door2", "door", "ประตู 2 · ปิดสนิท", "#fecaca", 1110, 1450, 165, 38, "ห้ามใช้งาน"),
        overlay("door1", "door", "ประตู 1 · ปิดสนิท", "#fecaca", 1370, 1450, 165, 38, "ห้ามใช้งาน"),
        overlay("walk5", "aisle", "ทางคนเดิน · ประตู 5 → Office", "#dcfce7", 420, 1190, 75, 260),
        overlay("walk3", "aisle", "ทางคนเดิน · ประตู 3 → Office", "#dcfce7", 895, 1190, 75, 260),
        overlay("officewalk", "aisle", "ทางเดินคนไป Office", "#dcfce7", 420, 1000, 430, 55),
        overlay("forklift", "aisle", "เส้นทางรถโฟล์คลิฟท์ · ลานกลาง", "#ffedd5", 55, 1870, 1500, 85),
        overlay("rearwall", "wall", "ผนังหลัง · คลังสินค้าอาคารฝั่งตรงข้าม", "#e5e7eb", 25, 1980, 1550, 75)
    ];
    return {
        zones,
        locations,
        overlays,
        building: {
            id: REAR_WAREHOUSE_BUILDING_ID,
            label: "WH ด้านหลัง · 6 ประตู",
            canvasX: 20,
            canvasY: 950,
            width: 1580,
            height: 1120,
            color: "#f97316",
            background: "rgba(255,247,237,.32)"
        }
    };
}

function applyRearWarehouseLayout(map) {
    const components = rearWarehouseLayoutComponents();
    map.zones ||= [];
    map.locations ||= [];
    map.overlays ||= [];
    map.buildingOutlines ||= [];
    const rearZoneIds = new Set(map.zones.filter(zone => String(zone.id || "").startsWith(REAR_WAREHOUSE_PREFIX)).map(zone => zone.id));
    const occupied = map.locations.filter(location => rearZoneIds.has(location.zoneId) && (location.occupiedBy || []).length > 0);
    if (occupied.length) {
        const error = new Error(`มีสินค้าอยู่ใน WH ด้านหลัง ${occupied.length} ตำแหน่ง จึงยังปรับแปลนใหม่ไม่ได้`);
        error.statusCode = 409;
        throw error;
    }
    map.zones = map.zones.filter(zone => !String(zone.id || "").startsWith(REAR_WAREHOUSE_PREFIX)).concat(components.zones);
    map.locations = map.locations.filter(location => !rearZoneIds.has(location.zoneId)).concat(components.locations);
    map.overlays = map.overlays.filter(item => !String(item.id || "").startsWith(REAR_WAREHOUSE_PREFIX)).concat(components.overlays);
    map.buildingOutlines = map.buildingOutlines.filter(building => building.id !== REAR_WAREHOUSE_BUILDING_ID).concat(components.building);
    return map;
}

function ensureWarehouseLayoutBuildingGroups(map) {
    if (map?.layoutVersion !== "2026-09-01") return false;
    let changed = false;
    const prefixToBuilding = { R001: "building-1", R002: "building-1", R003: "building-1", R004: "building-1", LITHIUM: "building-2", STORAGE: "building-2", WD: "building-3", RECEIVING: "building-3" };
    const flexiblePrefixes = new Set([ "R003", "R004", "LITHIUM", "STORAGE", "WD" ]);
    for (const zone of map.zones || []) {
        const buildingId = prefixToBuilding[zone.prefix];
        if (buildingId && zone.buildingId !== buildingId) {
            zone.buildingId = buildingId;
            changed = true;
        }
        const storageMode = flexiblePrefixes.has(zone.prefix) ? "Flexible" : "Fixed";
        if (zone.storageMode !== storageMode) {
            zone.storageMode = storageMode;
            changed = true;
        }
    }
    const overlayToBuilding = { layout_202609_room1: "building-1", layout_202609_main_gate: "building-1", layout_202609_office: "building-2", layout_202609_plastic: "building-2", layout_202609_receiving_flow: "building-3" };
    for (const overlay of map.overlays || []) {
        const dock = /^layout_202609_D(\d+)$/.exec(overlay.id || "");
        const buildingId = overlayToBuilding[overlay.id] || (dock ? Number(dock[1]) <= 5 ? "building-1" : Number(dock[1]) <= 8 ? "building-2" : "building-3" : null);
        if (buildingId && overlay.buildingId !== buildingId) {
            overlay.buildingId = buildingId;
            changed = true;
        }
    }
    const dimensions = { "building-1": [ 640, 850 ], "building-2": [ 400, 850 ], "building-3": [ 390, 850 ] };
    for (const [index, building] of (map.buildingOutlines || []).entries()) {
        if (!building.id) {
            building.id = `building-${index + 1}`;
            changed = true;
        }
        const min = dimensions[building.id];
        if (!min) continue;
        if ((building.width || 0) < min[0]) {
            building.width = min[0];
            changed = true;
        }
        if ((building.height || 0) < min[1]) {
            building.height = min[1];
            changed = true;
        }
    }
    return changed;
}

function logActivity(db, payload) {
    // End only an existing timer whose business action has really completed.
    // Keep its original operator; never create timing evidence for API-only work.
    ((p,at)=>{
        const keys={OutboundLocationFound:'outbound_locate',EIApproved:'outbound_picking',TerminalArrived:'outbound_delivery',XRay:'outbound_terminal',LoadingDetailClosed:'outbound_close'};
        const key=keys[p.activityType];if(!key)return;
        const job=(db.jobs||[]).find(j=>j.houseNumber===p.houseNumber),step=job?.stepTracking?.[key];
        if(!step||step.status!=='InProgress')return;
        const verified={outbound_locate:job.outboundFoundAt,outbound_picking:job.outboundPickedAt&&job.eiApproved&&job.eiApprovedAt,outbound_delivery:job.goodsLoadedAt&&job.terminalArrivedAt,outbound_terminal:job.xrayStatus==='Passed'&&job.weighEndedAt,outbound_close:job.loadingDetailUploaded&&job.terminalClosedAt}[key];
        if(!verified)return;
        const start=Date.parse(step.startedAt),end=Date.parse(at);if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return;
        const priorLog=(db.activityLogs||[]).find(l=>l.logId===step.logId);if(priorLog&&!priorLog.endTime)priorLog.endTime=at;
        Object.assign(step,{status:'Completed',completedAt:at,completedBy:p.userId||'',durationMinutes:Math.round((end-start)/60000)});
    })(payload,nowIso());
    const log = {
        logId: `LOG-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        houseNumber: payload.houseNumber,
        activityType: payload.activityType,
        startTime: payload.startTime || nowIso(),
        endTime: payload.endTime || "",
        gpsLat: payload.gpsLat || null,
        gpsLong: payload.gpsLong || null,
        userId: payload.userId || "unknown",
        createdAt: nowIso(),
        ...(payload.flightChange ? { flightChange: payload.flightChange } : {})
    };
    db.activityLogs.push(log);
    return log;
}

function findOpenActivity(db, houseNumber, activityType) {
    return db.activityLogs.slice().reverse().find(log => log.houseNumber === houseNumber && log.activityType === activityType && !log.endTime);
}

// A step may only be marked finished once the work it tracks has really
// happened; otherwise a failed close still shows "เสร็จแล้ว" and locks the stage.
const OUTBOUND_STEP_MILESTONES = {
    outbound_locate: [ [ job => job.outboundFoundAt, "ยังไม่ได้ยืนยันว่าเจอสินค้า" ] ],
    outbound_picking: [ [ job => job.outboundPickedAt, "ยังไม่ได้ยืนยันการเบิกสินค้า" ], [ job => job.eiApproved, "EI ยังไม่อนุมัติ" ] ],
    outbound_delivery: [ [ job => job.goodsLoadedAt, "ยังไม่ได้ยืนยันขึ้นของ" ], [ job => job.terminalArrivedAt, "ยังไม่ได้บันทึกถึง Terminal" ] ],
    outbound_terminal: [ [ job => job.weighEndedAt, "ยังไม่ได้บันทึกชั่ง/วัด" ], [ job => job.xrayStatus === "Passed", "X-Ray ยังไม่ผ่าน" ] ],
    outbound_close: [ [ job => job.loadingDetailUploaded, "ยังไม่ได้อัปโหลด Loading Detail" ], [ job => job.terminalClosedAt, "ยังไม่ได้ปิดงาน (Close Complete)" ] ]
};

function outboundStepMissing(job, stepKey) {
    return (OUTBOUND_STEP_MILESTONES[stepKey] || []).filter(([done]) => !done(job || {})).map(([, label]) => label);
}

// The step timer starts by itself at the first real event of the step (scan, check, weigh).
// A step already running or finished keeps its own start time; finishing stays a deliberate press.
function autoStartStep(job, stepKey, stepName, userId, at) {
    job.stepTracking ||= {};
    if (job.stepTracking[stepKey]?.startedAt) return;
    job.stepTracking[stepKey] = { stepKey, stepName, status: "InProgress", userId: userId || "unknown", startedAt: at, completedAt: "", durationMinutes: 0, autoStarted: true };
}

function updateTrackedStep(db, job, payload) {
    const stepKey = String(payload.stepKey || "").trim();
    if (!stepKey) throw new Error("ไม่พบขั้นตอนที่ต้องการบันทึก");
    if (payload.action === "finish") {
        const missing = outboundStepMissing(job, stepKey);
        if (missing.length) throw new Error(`ยังจบขั้นตอนไม่ได้: ${missing.join(", ")}`);
    }
    job.stepTracking ||= {};
    const current = job.stepTracking[stepKey] || {};
    const timestamp = nowIso();
    if (payload.action === "start") {
        if (current.status === "InProgress") return current;
        const log = logActivity(db, {
            houseNumber: job.houseNumber,
            userId: payload.userId,
            activityType: `Step:${stepKey}`,
            startTime: timestamp
        });
        job.stepTracking[stepKey] = {
            stepKey: stepKey,
            stepName: payload.stepName || stepKey,
            status: "InProgress",
            userId: payload.userId || "unknown",
            startedAt: timestamp,
            completedAt: "",
            durationMinutes: 0,
            logId: log.logId
        };
    } else if (payload.action === "finish") {
        const startedAt = current.startedAt || timestamp;
        const log = db.activityLogs.find(item => item.logId === current.logId);
        if (log) log.endTime = timestamp; else logActivity(db, {
            houseNumber: job.houseNumber,
            userId: payload.userId,
            activityType: `Step:${stepKey}`,
            startTime: startedAt,
            endTime: timestamp
        });
        job.stepTracking[stepKey] = {
            ...current,
            stepKey: stepKey,
            stepName: payload.stepName || current.stepName || stepKey,
            status: "Completed",
            userId: current.userId || payload.userId || "unknown",
            startedAt: startedAt,
            completedAt: timestamp,
            durationMinutes: Math.max(0, Math.round((new Date(timestamp) - new Date(startedAt)) / 6e4))
        };
    } else {
        throw new Error("คำสั่งต้องเป็น เริ่ม หรือ จบ ขั้นตอน");
    }
    job.updatedAt = timestamp;
    return job.stepTracking[stepKey];
}

// Imports plan files pushed by n8n (or held for a scheduled round) and records
// the result. Shared by the webhook and the scheduled round runner.
async function processEmailAttachments(db, attachments, meta = {}) {
    db.integrations ||= {};
    const summary = {
        files: [],
        imported: 0,
        newJobs: 0,
        changedJobs: 0,
        skippedOldRows: 0,
        skipped: 0,
        errors: 0,
        reports: [],
        planReports: []
    };
    for (const att of attachments) {
        const name = String(att.fileName || att.filename || att.name || "attachment").slice(0, 180);
        const raw = String(att.base64 || att.data || att.content || "");
        if (!raw) {
            summary.files.push({ file: name, status: "empty" });
            summary.errors += 1;
            continue;
        }
        const clean = raw.includes(",") ? raw.split(",").pop() : raw;
        let buf = null;
        try {
            buf = Buffer.from(clean, "base64");
        } catch (err) {
            buf = null;
        }
        if (!buf || !buf.length) {
            summary.files.push({ file: name, status: "bad_base64" });
            summary.errors += 1;
            continue;
        }
        const isXlsx = /\.xlsx$/i.test(name) || (buf[0] === 80 && buf[1] === 75);
        const { hash, duplicate } = importFileHistory.inspect(db, buf, { csv: !isXlsx });
        if (duplicate) {
            summary.files.push({ file: name, status: "duplicate_skipped" });
            summary.skipped += 1;
            continue;
        }
        let result = null;
        let kind = "";
        const beforeImport = importWatch.before(db);
        try {
            if (isXlsx) {
                const rows = parseXlsxRows(buf);
                kind = detectXlsxKind(rows);
                if (kind === "consol") {
                    result = importGlobalConsolRows(db, consolXlsxToCsv(rows));
                    summary.planReports.push(readConsolPlan(db, rows, name));
                } else if (kind === "pickup") result = importPickupXlsxRows(db, rows);
            } else {
                const csvText = buf.toString("utf8");
                kind = isGlobalConsolFormat(csvText) ? "consol-csv" : "scd-csv";
                result = kind === "consol-csv" ? importGlobalConsolRows(db, csvText) : importScdRows(db, csvText);
            }
        } catch (err) {
            summary.files.push({ file: name, status: "parse_failed", error: err.message });
            summary.errors += 1;
            continue;
        }
        if (!result) {
            summary.files.push({ file: name, status: "unknown_format", kind: kind });
            summary.errors += 1;
            continue;
        }
        recordImportHistory(db, result, name, "n8n-email");
        if (["consol", "consol-csv", "pickup"].includes(kind)) summary.reports.push(importWatch.after(db, kind === "pickup" ? "pickup" : "consol", beforeImport, result.imported, { at: nowIso(), fileName: name }));
        importFileHistory.record(db, hash, nowIso());
        summary.imported += result.imported.length;
        summary.newJobs += result.newJobs || 0;
        summary.changedJobs += result.changedJobs || 0;
        summary.skippedOldRows += result.skippedOldRows || 0;
        summary.files.push({
            file: name,
            status: "imported",
            kind: kind,
            newJobs: result.newJobs || 0,
            changedJobs: result.changedJobs || 0,
            skippedOldRows: result.skippedOldRows || 0
        });
    }
    if (summary.imported) summary.autoMerge = autoMergeAfterImport(db, "system:n8n-email");
    db.integrations.n8nEmail = {
        lastReceivedAt: nowIso(),
        lastSubject: String(meta.subject || "").slice(0, 200),
        lastFrom: String(meta.from || "").slice(0, 120),
        totalReceived: Number(db.integrations.n8nEmail?.totalReceived || 0) + 1,
        lastSummary: {
            imported: summary.imported,
            newJobs: summary.newJobs,
            changedJobs: summary.changedJobs,
            skippedOldRows: summary.skippedOldRows,
            skipped: summary.skipped,
            errors: summary.errors
        }
    };
    if (summary.imported || summary.newJobs) {
        await createAlert(db, `อีเมลอัตโนมัติ (n8n): เปิดงานใหม่ ${summary.newJobs} งาน อัปเดต ${summary.changedJobs} งาน จาก "${db.integrations.n8nEmail.lastSubject || "อีเมล"}"`, "info");
    } else if (summary.errors) {
        await createAlert(db, `อีเมลอัตโนมัติ (n8n): อ่านไฟล์แนบไม่สำเร็จ ${summary.errors} ไฟล์ — ตรวจสอบรูปแบบไฟล์`, "warning");
    }
    await sendImportAlerts(db, summary.reports);
    await sendConsolPlanAlerts(db, summary.planReports);
    return summary;
}

// Targeted alerts for what changed in each imported plan file (import-watch.cjs).
// Consol Planning sections with no Master-House pairing (consol-plan.cjs): kept as a plan, alerts only.
function readConsolPlan(db, rows, fileName) {
    try { return consolPlan.store(db, consolPlan.parse(rows), { at: nowIso(), fileName: fileName }); } catch (error) { console.warn("Consol plan read failed", error.message); return null; }
}

async function sendConsolPlanAlerts(db, reports) {
    for (const report of reports || []) {
        for (const alert of consolPlan.alerts(report)) {
            try { await srsAlerts.notify(db, createAlert, alert); } catch (error) { console.warn("Consol plan alert failed", error.message); }
        }
    }
}

async function sendImportAlerts(db, reports) {
    for (const report of reports || []) {
        for (const alert of importWatch.alerts(report, startAtWh3.enabled(db))) {
            try { await srsAlerts.notify(db, createAlert, alert); } catch (error) { console.warn("Import alert failed", error.message); }
        }
    }
}

async function createAlert(db, message, severity = "warning", meta = {}) {
    const alert = {
        id: `ALERT-${Date.now()}`,
        message: message,
        severity: severity,
        createdAt: nowIso()
    };
    db.alerts.push(alert);
    if (/\bSIT(?:UI)?[-A-Z0-9]/i.test(message)) { alert.simulation = true; alert.externalNotificationSuppressed = true; }
    // A real Master under test with SIT users (test-master-mute.cjs): kept on the dashboard, never sent out.
    else if (testMasterMute.isMuted(db, message, meta.houseNumber)) { alert.simulation = true; alert.externalNotificationSuppressed = true; alert.testMaster = true; }
    if (process.env.LINE_WEBHOOK_URL && !alert.simulation) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            await fetch(process.env.LINE_WEBHOOK_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                signal: controller.signal,
                body: JSON.stringify({
                    message: message
                })
            });
            alert.sent = true;
        } catch (error) {
            alert.sent = false;
            alert.error = error.name === "AbortError" ? "LINE webhook timeout (5s)" : error.message;
        } finally {
            clearTimeout(timeout);
        }
    }
    return alert;
}

async function deliverInvoiceEmail(bill, attachmentUrls = []) {
    if(bill.testOnly)return {delivered:false,status:'SITOnlyNoExternalDelivery'};
    if (!process.env.EMAIL_WEBHOOK_URL) {
        return {
            delivered: false,
            status: "QueuedForEmailIntegration"
        };
    }
    const response = await fetch(process.env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...process.env.EMAIL_WEBHOOK_TOKEN ? {
                Authorization: `Bearer ${process.env.EMAIL_WEBHOOK_TOKEN}`
            } : {}
        },
        body: JSON.stringify({
            to: bill.billingEmail,
            cc: process.env.BILLING_CC_EMAIL || "",
            subject: `Invoice ${bill.id} - ${bill.customerName}`,
            message: `Please find invoice ${bill.id} attached.`,
            invoiceUrl: bill.pdfUrl,
            attachments: attachmentUrls
        })
    });
    if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
    return {
        delivered: true,
        status: "Delivered"
    };
}

function generateInvoiceHtml(db, bill, job, customer) {
    const invoiceHtml = invoiceDocument.render(bill, job, customer, {escapeHtml,formatBangkok});
    const filename = `${bill.id}.html`;
    const filePath = path.join(INVOICE_DIR, filename);
    fs.writeFileSync(filePath, invoiceHtml, "utf8");
    invoiceDocument.register(db, bill, job, invoiceHtml);
    return `/storage/invoices/${filename}`;
}

// Flight time on the pickup form, Bangkok time: "01/12/2026 14:30".
function cargoFlightTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value || "");
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
    const get = type => p.find(part => part.type === type)?.value || "";
    return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

function generateCargoFormHtml(job, items = []) {
    const rows = [];
    for (let i = 0; i < 5; i++) {
        rows.push(items[i] || {
            houseNumber: "",
            dest: "",
            invoiceNo: "",
            carton: "",
            booking: "",
            actual: ""
        });
    }
    const val = v => v || "";
    const html = `\n<!DOCTYPE html>\n<html lang="th">\n<head>\n    <meta charset="utf-8">\n    <title>Cargo Pickup Form - ${job.houseNumber}</title>\n    <style>\n        @media print { \n            @page { size: A4 portrait; margin: 5mm; } \n            body { -webkit-print-color-adjust: exact; }\n        }\n        body { font-family: "Arial", "Tahoma", sans-serif; font-size: 10px; color: #000; margin: 0; padding: 5mm; line-height: 1.2; }\n        .container { width: 200mm; margin: auto; border: 1.5px solid #000; padding: 2px; box-sizing: border-box; }\n        .inner-border { border: 0.5px solid #000; padding: 3px; }\n        .header { text-align: center; border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 5px; }\n        .header h2 { text-decoration: underline; margin: 2px 0; font-size: 15px; font-weight: bold; }\n        table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 0; }\n        th, td { border: 1px solid #000; padding: 3px; vertical-align: top; overflow: hidden; word-wrap: break-word; }\n        .label { font-size: 8px; display: block; font-weight: bold; margin-bottom: 1px; }\n        .data-val { font-size: 10px; font-weight: bold; }\n        .checkbox-box { display: inline-block; width: 10px; height: 10px; border: 1px solid #000; margin-right: 3px; vertical-align: middle; }\n        \n        /* Remarks Section Layout */\n        .remarks-container { border: 1px solid #000; margin-top: 5px; padding: 3px; }\n        .remarks-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; font-size: 8px; }\n        .remarks-item { display: flex; align-items: flex-start; }\n        .remark-text { line-height: 1.1; }\n        .th-sub { font-size: 7px; color: #444; display: block; }\n\n        /* Signature Section */\n        .sig-table td { height: 35px; vertical-align: top; }\n        .bottom-table td { height: 20px; }\n    </style>\n</head>\n<body>\n    <div class="container">\n    <div class="inner-border">\n        \x3c!-- Header --\x3e\n        <div class="header">\n            <div style="font-size: 7px;">Warehouse Office : Unit 112-113, Warehouse No. 3, Free Zone, Suvarnabhumi Airport...</div>\n            ${job.flightNo ? `<div style="float:right;text-align:right;font-size:9px;line-height:1.3">Flight <b style="font-size:11px">${escapeHtml(String(job.flightNo).toUpperCase())}</b>${job.flightTime ? `<br>${escapeHtml(cargoFlightTime(job.flightTime))}` : ""}</div>` : ""}\n            <h2>CARGO PICKUP FORM</h2>\n        </div>\n\n        \x3c!-- Section 1: Info --\x3e\n        <table>\n            <tr>\n                <td width="25%"><span class="label">Pickup Date (วันที่รับสินค้า):</span><span class="data-val">${val(job.pickupDate)}</span></td>\n                <td width="25%"><span class="label">Pickup Time (เวลารับสินค้า):</span><span class="data-val">${val(job.pickupTime || (job.readyTime ? job.readyTime.slice(11, 16) : ""))}</span></td>\n                <td width="25%"><span class="label">Contact (ติดต่อ):</span><span class="data-val">${val(job.contact || job.contactPerson)}</span></td>\n                <td width="25%"><span class="label">Tel (โทรศัพท์):</span><span class="data-val">${val(job.tel || job.pickupPhone)}</span></td>\n            </tr>\n            <tr>\n                <td colspan="2"><span class="label">Shipper (ชื่อผู้ส่งออก):</span><span class="data-val">${val(job.customerName)}</span></td>\n                <td colspan="2"><span class="label">Place Loading (สถานที่รับสินค้า):</span><span class="data-val">${val(job.pickupLocation)}</span></td>\n            </tr>\n            <tr>\n                <td colspan="1.5"><span class="label">Driver's Name (ชื่อคนขับรถ):</span><span class="data-val">${val(job.driverName)}</span></td>\n                <td><span class="label">Truck License (ทะเบียนรถ):</span><span class="data-val">${val(job.vehiclePlate)}</span></td>\n                <td><span class="label">Type (ประเภทรถ):</span><span class="data-val">${val(job.vehicleType)}</span></td>\n            </tr>\n        </table>\n\n        \x3c!-- Section 2: HAWB Table --\x3e\n        <table style="margin-top: 5px;">\n            <tr style="background: #eee; text-align: center; font-size: 8px;">\n                <th width="20%">HAWB<br>(เฮ้าส์แอร์เวย์บิล)</th>\n                <th width="15%">Dest<br>(เมืองปลายทาง)</th>\n                <th width="20%">Invoice No.<br>(เลขที่อินวอยซ์)</th>\n                <th width="15%">Total Carton<br>(จำนวนหีบห่อ)</th>\n                <th width="15%">Booking<br>(จำนวนที่จอง)</th>\n                <th width="15%">Actual<br>(จำนวนรับจริง)</th>\n            </tr>\n            ${rows.map(r => `\n            <tr style="height: 25px;">\n                <td align="center"><strong>${val(r.houseNumber)}</strong></td>\n                <td align="center">${val(r.dest || r.destination)}</td>\n                <td align="center">${val(r.invoiceNo)}</td>\n                <td align="center">${val(r.carton)}</td>\n                <td align="center">${val(r.booking)}</td>\n                <td></td>\n            </tr>`).join("")}\n        </table>\n\n        \x3c!-- Section 3: Summary & Doc Status --\x3e\n        <table style="margin-top: 5px;">\n            <tr>\n                <td width="65%">\n                    <span class="label">Total Receive From Vendor (จำนวนที่ได้รับ):</span>\n                    <span class="checkbox-box"></span> Carton (กล่อง) &nbsp;&nbsp;\n                    <span class="checkbox-box"></span> Bundle (มัด) &nbsp;&nbsp;\n                    <span class="checkbox-box"></span> Pallet (พาเลท)\n                </td>\n                <td><span class="label">Grand Total (รวมจำนวน):</span><span class="data-val">${val(job.pieceCount)}</span></td>\n            </tr>\n            <tr>\n                <td>\n                    <span class="label">Shipping Document (เอกสารประกอบ):</span>\n                    <span class="checkbox-box"></span> NO (ไม่มี) &nbsp;&nbsp;&nbsp;&nbsp;\n                    <span class="checkbox-box"></span> YES (มี)\n                </td>\n                <td><span class="label">Total Envelope (จำนวนซองเอกสาร):</span></td>\n                <td><span class="label">Airport Checked By:</span><br><span style="font-size:7px;">(เว้นไว้)</span></td>\n            </tr>\n        </table>\n\n        \x3c!-- Section 4: Remarks (2 Columns Grid) --\x3e\n        <div class="remarks-container">\n            <span class="label">Remarks :</span>\n            <div class="remarks-grid">\n                <div class="remarks-item">\n                    <span class="checkbox-box"></span>\n                    <div class="remark-text">\n                        THE EXTERNAL CONDITION OF THE ABOVE PACKAGES IS IN ACCORDANCE TO THE GENERAL STANDARD FOR AIRFREIGHT EXPORT SHIPMENTS.\n                        <span class="th-sub">กล่องสินค้าที่ส่งมอบถูกต้องตามมาตรฐานการส่งออก</span>\n                    </div>\n                </div>\n                <div class="remarks-item">\n                    <span class="checkbox-box"></span>\n                    <div class="remark-text">\n                        ALL PACKAGES HAVE BEEN PACKED AND CLOSED/SEALED BY THE SHIPPER AND HAS NOT BEEN CHECKED BY EXPEDITORS REPRESENTATIVE.\n                        <span class="th-sub">โรงงานผู้ส่งออกเป็นผู้จัดการบรรจุและปิดกล่องสินค้าทั้งหมดด้วยตนเอง บริษัทฯ มิได้ตรวจสอบภายใน</span>\n                    </div>\n                </div>\n                <div class="remarks-item">\n                    <span class="checkbox-box"></span>\n                    <div class="remark-text">\n                        THE EXTERNAL CONDITION OF THE ABOVE PACKAGES IS NOT IN ACCORDANCE... REJECTS ANY RESPONSIBILITIES FOR DAMAGES.\n                        <span class="th-sub">สินค้าไม่ได้มาตรฐาน บริษัทฯ จะไม่รับผิดชอบต่อความเสียหายระหว่างขนส่ง</span>\n                    </div>\n                </div>\n                <div class="remarks-item">\n                    <span class="checkbox-box"></span>\n                    <div class="remark-text">\n                        OTHERS (PLEASE SPECIFY IN DETAIL):\n                        <div style="border-bottom: 0.5px solid #000; width: 100%; margin-top: 8px;"></div>\n                        <span class="th-sub">อื่นๆ โปรดระบุ</span>\n                    </div>\n                </div>\n            </div>\n        </div>\n\n        \x3c!-- Section 5: Seal & Door --\x3e\n        <table style="margin-top: 5px; text-align: center; font-size: 7px;">\n            <tr style="background: #f9f9f9;">\n                <td>Seal Number (ซีล)</td>\n                <td>Rear door (ประตูท้าย)</td>\n                <td>Left door (ประตูด้านซ้าย)</td>\n                <td>Right door (ประตูด้านขวา)</td>\n            </tr>\n            <tr style="height: 18px;">\n                <td></td><td></td><td></td><td></td>\n            </tr>\n        </table>\n\n        \x3c!-- Section 6: Signature --\x3e\n        <table class="sig-table" style="margin-top: 0;">\n            <tr>\n                <td width="60%">\n                    <span class="label">Released Shipment & Seal by (ผู้ตรวจปล่อยสินค้า):</span>\n                    <br><br>_________________________________________\n                </td>\n                <td width="20%"><span class="label">Date (วันที่):</span></td>\n                <td width="20%"><span class="label">Time (เวลา):</span></td>\n            </tr>\n            <tr>\n                <td>\n                    <span class="label">Received by (เจ้าหน้าที่บริษัทฯ รับมอบสินค้า):</span>\n                    <br><br>_________________________________________\n                </td>\n                <td><span class="label">Date (วันที่):</span></td>\n                <td><span class="label">Time (เวลา):</span></td>\n            </tr>\n        </table>\n\n        \x3c!-- Section 7: Bottom Linked Table --\x3e\n        <div style="font-size: 7px; margin: 8px 0 2px 0;">@ ALL ORDER ARE BASED ON OUR STANDARD TRADING CONDITION, A COPY AVAILABLE UPON REQUEST.</div>\n        <table class="bottom-table">\n            <tr style="background: #eee; text-align: center; font-size: 8px;">\n                <th width="20%">HAWB (เฮ้าส์แอร์เวย์บิล)</th>\n                <th width="15%">Dest (ปลายทาง)</th>\n                <th width="10%"><span class="checkbox-box"></span> TG</th>\n                <th width="10%"><span class="checkbox-box"></span> TG INT</th>\n                <th width="10%"><span class="checkbox-box"></span> BFS</th>\n                <th width="10%"><span class="checkbox-box"></span> WH3</th>\n                <th>Total Carton</th>\n            </tr>\n            ${rows.map(r => `\n            <tr align="center">\n                <td><strong>${val(r.houseNumber)}</strong></td>\n                <td>${val(r.dest || r.destination)}</td>\n                <td></td><td></td><td></td><td></td>\n                <td>${val(r.carton)}</td>\n            </tr>`).join("")}\n        </table>\n    </div>\n    </div>\n    <script>window.onload = function() { window.print(); }<\/script>\n</body>\n</html>`;
    return html;
}

function generateBatchInvoiceHtml(db, bill, jobs, customer) {
    const rows = jobs.map((job, index) => `\n    <tr>\n      <td>${index + 1}</td>\n      <td>${escapeHtml(job.houseNumber)}</td>\n      <td>${escapeHtml(job.pickupDate || formatBangkok(job.flightTime))}</td>\n      <td>${escapeHtml(job.routeType || job.destination || "-")}</td>\n      <td>${escapeHtml(shippingPresentation.quantity(job))}</td>\n      <td>${escapeHtml(job.vehiclePlate || "-")}</td>\n    </tr>`).join("");
    const invoiceHtml = `<!doctype html>\n<html lang="th"><head><meta charset="utf-8"><title>${escapeHtml(bill.id)}</title>\n<style>\n@page{size:A4 portrait;margin:12mm}body{font-family:"TH Sarabun New",Arial,sans-serif;margin:0;color:#17201d;font-size:18px}\nheader{display:flex;justify-content:space-between;border-bottom:2px solid #17314f;padding-bottom:10px}h1{margin:0;color:#17314f}.meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:18px 0}.meta div{border-bottom:1px solid #d8e0e8;padding:5px 0}table{width:100%;border-collapse:collapse}th,td{border:1px solid #9baaba;padding:6px;text-align:left}th{background:#edf4fb}.total{text-align:right;font-size:24px;font-weight:700;margin-top:16px}footer{margin-top:24px;color:#65758b}\n</style></head><body>\n<header><div><strong>SmartLogistics</strong><div>ใบวางบิลแบบรวม / Batch Invoice</div></div><div><h1>${bill.testOnly ? "SIT ONLY — TEST INVOICE (NOT FOR PAYMENT)" : "INVOICE"}</h1><strong>${escapeHtml(bill.id)}</strong></div></header>\n<section class="meta">\n<div><strong>ลูกค้า:</strong> ${escapeHtml(customer?.name || bill.customerName)}</div><div><strong>Tax ID:</strong> ${escapeHtml(customer?.taxId || "-")}</div>\n<div><strong>ที่อยู่:</strong> ${escapeHtml(bill.billingAddress || customer?.address || "-")}</div>\n<div><strong>รอบ:</strong> ${escapeHtml(bill.billingMonth)} / ${escapeHtml(bill.billingPeriod)}</div><div><strong>Credit:</strong> ${escapeHtml(customer?.creditTerm || 0)} วัน</div>\n<div><strong>ประเภท:</strong> ${escapeHtml(bill.billingPlan)}</div><div><strong>จำนวน:</strong> ${bill.tripCount} เที่ยว / ${jobs.length} House</div>\n</section>\n<table><thead><tr><th>#</th><th>HAWB / House</th><th>วันที่</th><th>เส้นทาง</th><th>จำนวน</th><th>ทะเบียนรถ</th></tr></thead><tbody>${rows}</tbody></table>\n<p class="total">ยอดรวม ${Number(bill.amount || 0).toLocaleString("th-TH")} บาท</p>\n<footer>Due: ${escapeHtml(formatBangkok(bill.dueDate))} · Billing email: ${escapeHtml(bill.billingEmail || "-")}</footer>\n</body></html>`;
    const filename = `${bill.id}.html`;
    fs.writeFileSync(path.join(INVOICE_DIR, filename), invoiceHtml, "utf8");
    invoiceDocument.register(db, bill, jobs[0], invoiceHtml);
    return `/storage/invoices/${filename}`;
}

function billingDocumentStatus(db, job) {
    const files = db.attachments.filter(file => file.houseNumber === job.houseNumber);
    const hasWeight = Boolean((job.weighEndedAt && (job.terminalWeight || job.terminalMasterWeight)) || files.some(file => /weight/i.test(file.fileType)));
    const hasTransfer = files.some(file => /OutboundDocument|EISignProof|CargoTransfer/i.test(file.fileType));
    const hasLoading = Boolean(job.loadingDetailUploaded || files.some(file => /LoadingDetail/i.test(file.fileType)));
    const hasFieldEvidence = files.some(file => /Pickup|InboundEvidence|PreLoadPhoto|Product|Cargo/i.test(file.fileType));
    const hasPlanApproval = Boolean(job.planMatched || [ "ConfirmedByPlan", "CSApproved", "ManualExtraApproved" ].includes(job.approvalStatus) || job.csConfirmed);
    const hasWh3Dispatch = Boolean(job.wh3PreDispatchReady);
    const hasCsEvidence = !job.manualExtra || Boolean(job.csConfirmed && !job.csRejected || job.csEvidenceAttachedAt || job.evidenceNote || files.some(file => /CSApprovalEvidence/i.test(file.fileType)));
    const hasWorkDate = Boolean(job.workDate || job.planDate || job.pickupDate);
    const hasPlanVersion = Boolean(job.planRound || job.confirmedByPlanId || [ "CSApproved", "ManualExtraApproved" ].includes(job.approvalStatus));
    const blockers = [ !hasWeight && "missing_weight_record", !hasTransfer && "missing_cargo_transfer", !hasLoading && "missing_loading_detail", !hasFieldEvidence && "missing_field_evidence", !hasPlanApproval && "missing_plan_or_cs_approval", !hasWh3Dispatch && "missing_wh3_document_ready", !hasCsEvidence && "missing_cs_evidence", !hasWorkDate && "missing_work_date", !hasPlanVersion && "missing_plan_version" ].filter(Boolean);
    return {
        hasWeight: hasWeight,
        hasTransfer: hasTransfer,
        hasLoading: hasLoading,
        hasFieldEvidence: hasFieldEvidence,
        hasPlanApproval: hasPlanApproval,
        hasWh3Dispatch: hasWh3Dispatch,
        hasCsEvidence: hasCsEvidence,
        hasWorkDate: hasWorkDate,
        hasPlanVersion: hasPlanVersion,
        blockers: blockers,
        ready: blockers.length === 0,
        files: files
    };
}

const SIGN_IN_PATHS = new Set(["/api/auth/login", "/api/auth/device/login", "/api/auth/test-mode"]);
// Sign-in waits on Supabase Auth and the session save, not on other people's
// work, so it does not queue behind dashboard loads and saves (that queue made
// sign-in time out at shift start).  It only reads users and appends a session.
// Device sign-in stays queued: it can also save a device registration.
// Sign-out only ends one session, so it skips the queue too.
const QUEUE_FREE_SIGN_IN = new Set(["/api/auth/login", "/api/auth/logout"]);
const handlesSignIn = (method, pathname) => method === "POST" && QUEUE_FREE_SIGN_IN.has(pathname);

async function handleApi(req, res, pathname) {
    if (res && acceptsGzip(req)) res.scdAcceptsGzip = true;
    if (req && !req.scdStartedAt) req.scdStartedAt = Date.now();
    // A Render request can be served by a warm worker whose in-memory cache
    // predates a write made by another worker.  A few mutations below refresh
    // this reference before retrying a lookup from the shared source of truth.
    if(sharedStateEnabled()&&!dbCache){
        await loadDbFromSupabase();
        if(!dbCache)return sendJson(res,503,{error:'ฐานข้อมูลบุคลากรใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ ข้อมูลเดิมยังไม่ถูกเปลี่ยนแปลง',code:'SHARED_STATE_UNAVAILABLE'});
    }
    let db = readDb();
    if (sharedStateEnabled() && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        // Sign-in does not need to wait for other people's saves to finish
        // uploading; the version check below skips while our upload runs.
        if (ATTENDANCE_QUEUE_FREE_PATHS.has(pathname)) await flushSharedStatePersistenceWithin(ATTENDANCE_FLUSH_WAIT_MS);
        else if (!SIGN_IN_PATHS.has(pathname) && !handlesSignIn(req.method, pathname)) await flushSharedStatePersistence();
        // Queue-free sign-in must not swap the shared state under a queued request.
        if (!handlesSignIn(req.method, pathname)) await refreshDbIfSharedStateChanged(true, true);
        if (!dbCache) return sendJson(res, 503, {error:'กรุณาโหลดข้อมูลล่าสุดก่อนทำรายการใหม่', code:'STATE_WRITE_CONFLICT'});
        db = readDb();
    }
    if ((req.method === "GET" && [ "/api/mobile/bootstrap", "/api/bootstrap" ].includes(pathname)) || pathname === "/api/operations/control") {
        await refreshDbIfSharedStateChanged();
        db = readDb();
    }
    if (!db.warehouseMaps || !db.warehouseMaps.length) {
        const rackSlots = [];
        for (let r = 1; r <= 5; r++) for (let c = 1; c <= 10; c++) rackSlots.push({
            id: `${r}-${String(c).padStart(2, "0")}`,
            col: c - 1,
            row: r - 1
        });
        db.warehouseMaps = [ {
            id: "wh3-main",
            name: "WH3 ชั้น 1 (Main Floor)",
            description: "คลังหลัก — Zone A/B/C + Rack 1-5",
            createdAt: nowIso(),
            landmarks: [ {
                label: "ทางเข้า WH3",
                x: 36,
                y: 1,
                w: 28,
                h: 8,
                type: "entrance"
            }, {
                label: "Office",
                x: 1,
                y: 12,
                w: 27,
                h: 16,
                type: "office"
            } ],
            corridors: [ {
                x: 43,
                y: 10,
                w: 5,
                h: 88,
                label: "ทางเดิน"
            } ],
            zones: [ {
                id: "A",
                label: "Zone A",
                color: "#ef4444",
                x: 1,
                y: 32,
                slotW: 13,
                slotH: 12,
                gap: 2,
                slots: [ {
                    id: "A-01",
                    col: 0,
                    row: 0
                }, {
                    id: "A-02",
                    col: 1,
                    row: 0
                }, {
                    id: "A-03",
                    col: 2,
                    row: 0
                } ]
            }, {
                id: "B",
                label: "Zone B",
                color: "#f97316",
                x: 1,
                y: 48,
                slotW: 13,
                slotH: 12,
                gap: 2,
                slots: [ {
                    id: "B-01",
                    col: 0,
                    row: 0
                }, {
                    id: "B-02",
                    col: 1,
                    row: 0
                }, {
                    id: "B-03",
                    col: 2,
                    row: 0
                } ]
            }, {
                id: "C",
                label: "Zone C",
                color: "#eab308",
                x: 1,
                y: 64,
                slotW: 13,
                slotH: 12,
                gap: 2,
                slots: [ {
                    id: "C-01",
                    col: 0,
                    row: 0
                }, {
                    id: "C-02",
                    col: 1,
                    row: 0
                }, {
                    id: "C-03",
                    col: 2,
                    row: 0
                } ]
            }, {
                id: "RACK",
                label: "Rack (แถว 1-5)",
                color: "#3b82f6",
                x: 50,
                y: 12,
                slotW: 4.5,
                slotH: 13,
                gap: .8,
                slots: rackSlots
            } ]
        } ];
        writeDb(db);
    }
    if (req.method === "GET" && pathname === "/api/auth/users") {
        if (sessionUser(db, req)?.role === peopleViewer.VIEWER_ROLE) return sendJson(res, 403, { error: "บัญชีนี้ดูได้เฉพาะทะเบียนชื่อและรูปถ่าย" });
        return sendJson(res, 200, { users: loginUsers(db) });
    }
    if (req.method === "POST" && pathname === "/api/auth/test-mode") {
        const payload = await parseBody(req);
        try {
            const result = authTestMode.handle(db, String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""), payload);
            if (sharedStateEnabled()) { dbCache = db; scheduleAuthSessionPersist(db.authSessions); }
            else writeDb(db);
            return sendJson(res, 200, result);
        } catch (error) { return sendJson(res, error.statusCode || 400, {error: error.message}); }
    }
    if (req.method === "POST" && pathname === "/api/auth/login") {
        const signInStarted = Date.now();
        const payload = await parseBody(req);
        const loginKey = String(payload.userId || payload.code || "").trim().toUpperCase();
        // Current code wins over an id or an old code kept as alias, so renumbered codes never log into someone else.
        const activeUsers = (db.users || []).filter(item => item.status !== "Inactive");
        const user = activeUsers.find(item => String(item.code || "").toUpperCase() === loginKey)
            || activeUsers.find(item => item.id === payload.userId)
            || activeUsers.find(item => (item.loginAliases || []).some(alias => String(alias || "").toUpperCase() === loginKey));
        if (!user) return sendJson(res, 401, { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
        const supabaseAuth = await authenticateWithSupabaseAuth(user, payload.password);
        const authMs = Date.now() - signInStarted;
        if (supabaseAuth.managed && supabaseAuth.unavailable) {
            console.warn(`[auth] sign-in: Supabase Auth unavailable after ${authMs} ms`);
            return sendJson(res, 503, { error: "Supabase Auth ใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่" });
        }
        if (supabaseAuth.managed && supabaseAuth.suspended) return sendJson(res, 403, { error: "บัญชีนี้ถูกระงับ กรุณาติดต่อ Admin", code: "ACCOUNT_SUSPENDED" });
        if (supabaseAuth.managed && supabaseAuth.recoveryRequired) return sendJson(res, 403, { error: "บัญชีนี้ต้องกู้คืนรหัสผ่าน กรุณาติดต่อ HR หรือ Admin เพื่อรีเซ็ต PIN", code: "ACCOUNT_RECOVERY_REQUIRED" });
        if (supabaseAuth.managed && !supabaseAuth.valid) return sendJson(res, 401, { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
        if (!supabaseAuth.managed) {
            const passwordHash = passwordHashForUser(user);
            if (!passwordHash) return sendJson(res, 503, {
                error: "ยังไม่ได้ตั้งค่ารหัสผ่านฝั่งเซิร์ฟเวอร์",
                code: "SERVER_AUTH_NOT_CONFIGURED"
            });
            if (!await serverPasswordMatchesAsync(payload.password, passwordHash)) return sendJson(res, 401, { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
        }
        const token = crypto.randomBytes(32).toString("base64url");
        // The checks above awaited the network/hash pool; add the session to the live state.
        db = readDb();
        const ttlMs = sessionPolicy.sessionTtlMs(user);
        db.authSessions = sessionPolicy.sessionsBeforeNewLogin(db.authSessions, user.id);
        db.authSessions.push({ id: `SES-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, userId: user.id, tokenHash: crypto.createHash("sha256").update(token).digest("hex"), createdAt: nowIso(), expiresAt: new Date(Date.now() + ttlMs).toISOString() });
        if (sharedStateEnabled()) {
            dbCache = db;
            try { await scheduleAuthSessionPersist(db.authSessions); }
            catch (_) { return sendJson(res, 503, {error: "บันทึกการเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่", code: "SESSION_SAVE_FAILED"}); }
        } else writeDb(db);
        // How long each step took, for tracing slow sign-ins (no user data).
        const totalMs = Date.now() - signInStarted;
        res.setHeader("Server-Timing", `auth;dur=${authMs}, session;dur=${totalMs - authMs}, total;dur=${totalMs}`);
        if (totalMs > 5000) console.warn(`[auth] slow sign-in: auth ${authMs} ms, session save ${totalMs - authMs} ms`);
        return sendJson(res, 200, { ok: true, token, expiresInSeconds: Math.round(ttlMs / 1e3), user: { id: user.id, code: user.code, name: user.name, nickname: user.nickname || "", role: user.role, hrOnly: staffAccess.isLimited(db, user), mustChangePassword: user.mustChangePassword === true, mustChangePin: user.mustChangePin === true }, identity: attendanceDeviceAuth.identityCard(db, user) });
    }
    if (req.method === "POST" && pathname === "/api/auth/device/login") {
        const payload = await parseBody(req);
        try {
            // Check the PIN off the event loop, then work on the live state.
            const candidate=attendanceDeviceAuth.findUser(db,payload.login);
            if(candidate&&localManagedAuth?.isSuspended(candidate))return sendJson(res,403,{error:'บัญชีนี้ถูกระงับ กรุณาติดต่อ Admin',code:'ACCOUNT_SUSPENDED'});
            if(candidate&&rollbackRecoveryPending(candidate))return sendJson(res,403,{error:'บัญชีนี้ต้องกู้คืนรหัสผ่าน กรุณาติดต่อ HR หรือ Admin เพื่อรีเซ็ต PIN',code:'ACCOUNT_RECOVERY_REQUIRED'});
            const pinMatched=candidate?.pinHash?await attendanceDeviceAuth.pinMatchesAsync(payload.pin,candidate.pinHash):false;
            db=readDb();
            const result=attendanceDeviceAuth.authenticate(db,{...payload,pinMatched,at:nowIso()}),user=result.user;
            if(result.sharedWith.length)notifySharedDevice(db,user,result.sharedWith,nowIso());
            const token=crypto.randomBytes(32).toString('base64url');
            const ttlMs=sessionPolicy.sessionTtlMs(user,true);
            db.authSessions=sessionPolicy.sessionsBeforeNewLogin(db.authSessions,user.id);
            db.authSessions.push({id:`SES-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,userId:user.id,tokenHash:crypto.createHash('sha256').update(token).digest('hex'),createdAt:nowIso(),expiresAt:new Date(Date.now()+ttlMs).toISOString(),authenticationMethod:'PIN+DeviceBinding',deviceBindingId:result.binding.id,deviceVerifiedAt:nowIso(),...(result.created?{newBindingId:result.binding.id,replacedBindingIds:result.replacedIds}:{})});
            writeDb(db);
            if(sharedStateEnabled()){
                // A new device binding must reach the shared state before the
                // phone is told it worked; a known device only needs its session.
                try{await Promise.all([result.created?flushMutationPersistence():null,scheduleAuthSessionPersist(db.authSessions)]);}
                catch(error){return sendJson(res,503,{error:'บันทึกการเข้าสู่ระบบไม่สำเร็จ กรุณากดลองอีกครั้ง',code:'DEVICE_SESSION_SAVE_FAILED'});}
            }
            return sendJson(res,200,{ok:true,token,sharedDevice:result.sharedWith.length>0,expiresInSeconds:Math.round(ttlMs/1e3),user:{id:user.id,code:user.code,name:user.name,nickname:user.nickname||'',role:user.role,hrOnly:staffAccess.isLimited(db,user),mustChangePassword:user.mustChangePassword===true,mustChangePin:user.mustChangePin===true},identity:attendanceDeviceAuth.identityCard(db,user)});
        }catch(error){if(error.code==='PIN_WRONG'||error.code==='INITIAL_PIN_WRONG')notifyPinFailures(db,attendanceDeviceAuth.findUser(db,payload.login));if(error.code!=='AUTH_FAILED'||attendanceDeviceAuth.findUser(db,payload.login))writeDb(db);return sendJson(res,Number(error.statusCode)||400,{error:error.message,code:error.code||'DEVICE_LOGIN_FAILED',requestId:error.requestId});}
    }
    if (req.method === "POST" && pathname === "/api/auth/device/forgot-pin") {
        // No session here: the answer never says whether the code exists.
        const payload = await parseBody(req);
        const user = attendanceDeviceAuth.findUser(db, payload.login);
        const at = nowIso();
        const result = pinResetRequest.request(db, { user, at });
        if (result.created || result.renotify) {
            const label = `${user.code || ""} ${user.name || ""}`.trim();
            for (const admin of (db.users || []).filter(item => item.role === "Admin" && item.status !== "Inactive" && item.id !== user.id)) {
                createHrNotification(db, { recipientUserId: admin.id, title: "มีคำขอรีเซ็ตรหัส PIN", body: `${label} กดลืมรหัส กรุณารีเซ็ต PIN ที่หน้าบุคลากร แล้วแจ้งรหัสชั่วคราวให้เจ้าตัว`, request: result.request, kind: "pin-reset" });
            }
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
            // Also to the Admin Telegram group; the phone never waits for Telegram.
            const telegramAlert = { kind: "PinReset-Request", severity: "warning", title: "คำขอรีเซ็ตรหัส PIN", message: pinResetRequest.telegramText(user, result) };
            telegramNotify.send(telegramAlert, telegramNotify.effectiveEnv(db)).catch(() => {});
        } else if (result.changed) {
            // A repeat press within 10 minutes: only its status token is new.
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
        }
        return sendJson(res, 200, { ok: true, message: result.message, token: result.token });
    }
    // The sign-in page asks whether its forgot-PIN request has been handled.
    if (req.method === "GET" && pathname === "/api/auth/device/forgot-pin/status") {
        const token = new URL(req.url, "http://localhost").searchParams.get("token");
        return sendJson(res, 200, pinResetRequest.status(db, token));
    }
    // Truck QR links authenticate with their own expiring token (truck-link.cjs).
    // Public: tile provider for the maps, loaded by a <script> tag before sign-in.
    if (req.method === "GET" && pathname === "/api/map-config.js") {
        res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" });
        return res.end(mapTiles.script());
    }
    // Sign-out: end this session on the server and drop the file cookie.
    // "ไม่ใช่ฉัน" on the is-this-you pop-up after sign-in: end the session and
    // undo the phone binding that sign-in made. Logged for Admin.
    if (req.method === "POST" && pathname === "/api/auth/not-me") {
        const token = storageAccess.bearerToken(req);
        const tokenHash = token ? crypto.createHash("sha256").update(token).digest("hex") : "";
        const session = tokenHash ? (db.authSessions || []).find(item => item.tokenHash === tokenHash && !item.kind && Date.parse(item.expiresAt) > Date.now()) : null;
        if (!session) return sendJson(res, 401, { error: "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่", code: "SESSION_EXPIRED" });
        const result = attendanceDeviceAuth.rejectIdentity(db, session, nowIso());
        writeDb(db);
        if (sharedStateEnabled()) {
            try { await Promise.all([ result.bindingUndone ? flushMutationPersistence() : null, scheduleAuthSessionPersist(db.authSessions) ]); }
            catch (error) { return sendJson(res, 503, { error: "บันทึกไม่สำเร็จ กรุณากดอีกครั้ง", code: "NOT_ME_SAVE_FAILED" }); }
        }
        res.setHeader("Set-Cookie", storageAccess.cookieHeader(req, ""));
        return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && pathname === "/api/auth/logout") {
        const token = storageAccess.bearerToken(req);
        if (token) {
            const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
            const session = (db.authSessions || []).find(item => item.tokenHash === tokenHash && !item.kind);
            if (session && Date.parse(session.expiresAt) > Date.now()) {
                session.expiresAt = nowIso();
                // Save only the session list, not the whole database.
                if (sharedStateEnabled()) await scheduleAuthSessionPersist(db.authSessions).catch(() => {});
                else writeDb(db);
            }
        }
        res.setHeader("Set-Cookie", storageAccess.cookieHeader(req, ""));
        return sendJson(res, 200, { ok: true });
    }
    {
        const fileCookie = storageAccess.syncCookie(req, Boolean(sessionUser(db, req)));
        if (fileCookie) res.setHeader("Set-Cookie", fileCookie);
    }
    if (SERVER_AUTH_REQUIRED && ![ "/api/auth/users", "/api/auth/login", "/api/auth/device/login", "/api/integrations/n8n-email", "/api/integrations/flight-risk", "/api/truck-link/view", "/api/truck-link/arrived" ].includes(pathname) && !sessionUser(db, req)) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบใหม่" });
    {
        const eiScopeSet = eiScope.scopeFor(sessionUser(db, req));
        if (eiScopeSet) { res.scdEiScope = eiScopeSet; res.scdEiDb = db; }
    }
    if (req.method === "POST" && pathname === "/api/auth/set-pin") {
        const actor=sessionUser(db,req),payload=await parseBody(req);
        if(!actor)return sendJson(res,401,{error:'กรุณาเข้าสู่ระบบใหม่'});
        const attendanceSession=requestAuthSession(db,req);
        const currentPinValid=attendanceSession?.authenticationMethod==='PIN+DeviceBinding'&&attendanceDeviceAuth.pinMatches(payload.currentPassword,actor.pinHash);
        let credentialValid=currentPinValid;
        if(!credentialValid){
            const supabaseAuth=await authenticateWithSupabaseAuth(actor,payload.currentPassword);
            credentialValid=supabaseAuth.managed?supabaseAuth.valid:await serverPasswordMatchesAsync(payload.currentPassword,passwordHashForUser(actor));
        }
        if(!credentialValid)return sendJson(res,401,{error:'รหัสผ่านหรือ PIN ปัจจุบันไม่ถูกต้อง'});
        try{const result=attendanceDeviceAuth.setPin(db,actor,payload.newPin,nowIso());writeDb(db);return sendJson(res,200,result);}
        catch(error){return sendJson(res,Number(error.statusCode)||422,{error:error.message,code:error.code});}
    }
    if (req.method === "GET" && pathname === "/api/auth/me") {
        const actor=sessionUser(db,req);
        if(!actor)return sendJson(res,401,{error:"กรุณาเข้าสู่ระบบใหม่"});
        return sendJson(res,200,{user:{id:actor.id,code:actor.code,name:actor.name,role:actor.role,hrOnly:staffAccess.isLimited(db,actor),mustChangePassword:actor.mustChangePassword===true,mustChangePin:actor.mustChangePin===true}});
    }
    if (req.method === "GET" && pathname === "/api/admin/pin-reset-requests") {
        try { return sendJson(res, 200, { items: pinResetRequest.listOpen(db, sessionUser(db, req)) }); }
        catch (error) { return sendJson(res, Number(error.statusCode) || 403, { error: error.message, code: error.code }); }
    }
    // Check-ins whose position looks like a fake-location app (attendance-spoof-flags.cjs).
    if (req.method === "GET" && pathname === "/api/attendance/suspicious") {
        try { return sendJson(res, 200, { items: attendanceSpoof.list(db, sessionUser(db, req), { days: new URL(req.url, "http://x").searchParams.get("days") }), labels: attendanceSpoof.LABELS }); }
        catch (error) { return sendJson(res, error.statusCode || 403, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/attendance/suspicious/review") {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const payload = await parseBody(req);
        try {
            const actor = sessionUser(db, req);
            const result = attendanceSpoof.review(db, actor, payload, nowIso());
            hrWorkflows.audit(db, actor, "/api/attendance/suspicious/review", { recordId: payload.recordId, result: result.result }, result.at);
            writeDb(db);
            return sendJson(res, 200, { ok: true, review: result });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/attendance/device-events") {
        try { return sendJson(res,200,attendanceDeviceAuth.listDeviceEvents(db,sessionUser(db,req))); }
        catch(error){return sendJson(res,Number(error.statusCode)||403,{error:error.message,code:error.code});}
    }
    if (req.method === "POST" && pathname === "/api/attendance/device/reset") {
        const payload=await parseBody(req);
        try { const result=attendanceDeviceAuth.resetBinding(db,sessionUser(db,req),payload.userId,payload.reason,nowIso());writeDb(db);return sendJson(res,200,result); }
        catch(error){return sendJson(res,Number(error.statusCode)||422,{error:error.message,code:error.code});}
    }
    if (req.method === "POST" && pathname === "/api/admin/users/bulk-role") {
        const payload = await parseBody(req);
        await refreshDbIfSharedStateChanged(true, true);
        const currentDb = readDb();
        try {
            const input = { actor: sessionUser(currentDb, req), codes: payload.codes, fromRole: payload.fromRole, toRole: payload.toRole, reason: payload.reason };
            if (payload.preview !== false) return sendJson(res, 200, bulkRole.preview(currentDb, input));
            const result = bulkRole.apply(currentDb, input, nowIso());
            writeDb(currentDb);
            if (sharedStateEnabled()) { dbCache = currentDb; await dbPersistPromise; }
            return sendJson(res, 200, result);
        } catch (error) {
            return sendJson(res, Number(error.statusCode) || 422, { error: error.message });
        }
    }
    if (req.method === "POST" && pathname === "/api/admin/users/reset-pin") {
        const payload = await parseBody(req);
        try {
            const actor = sessionUser(db, req);
            const { target, pin } = adminPinReset.prepare(db, { actor, userId: payload.userId, pin: payload.pin });
            // Accounts signed in through Supabase Auth must get the same temporary PIN there, or login would still use the old one.
            await updateSupabaseAuthPassword(target, pin);
            const result = adminPinReset.apply(db, { actor, target, pin, reason: payload.reason, at: nowIso() });
            pinResetRequest.closeFor(db, target.id, actor.id, nowIso());
            writeDb(db);
            if (sharedStateEnabled()) {
                dbCache = db;
                await Promise.all([dbPersistPromise, scheduleAuthSessionPersist(db.authSessions)]);
            }
            return sendJson(res, 200, result);
        } catch (error) {
            return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code });
        }
    }
    if (req.method === "POST" && pathname === "/api/admin/users/lift-import-suspension") {
        const payload = await parseBody(req);
        if (!localManagedAuth) return sendJson(res, 409, { error: "ใช้ได้เฉพาะเมื่อเปิด AUTH_BACKEND=local", code: "NOT_LOCAL_AUTH" });
        try {
            const result = localManagedAuth.liftSuspension(db, { actor: sessionUser(db, req), userId: payload.userId, reason: payload.reason, at: nowIso() });
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
            return sendJson(res, 200, result);
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    if (req.method === "GET" && pathname === "/api/admin/staff-access") {
        try {
            const result = staffAccess.preview(db, { actor: sessionUser(db, req), hasCredential: user => Boolean(passwordHashForUser(user)) });
            return sendJson(res, 200, { ...result, mode: staffAccess.status(db) });
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    if (req.method === "POST" && pathname === "/api/admin/staff-access/mode") {
        const payload = await parseBody(req);
        try {
            const mode = staffAccess.setMode(db, { actor: sessionUser(db, req), hrOnly: payload.hrOnly, at: nowIso() });
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
            return sendJson(res, 200, { ok: true, mode });
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    if (pathname === "/api/admin/telegram" || pathname === "/api/admin/telegram/test" || pathname === "/api/admin/telegram/clear" || pathname === "/api/admin/telegram/categories") {
        // Telegram alert settings (Admin). The bot token is stored server-side and never sent back.
        try {
            const actor = sessionUser(db, req);
            if (req.method === "GET" && pathname === "/api/admin/telegram") {
                if (!actor) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบใหม่" });
                if (actor.role !== "Admin") return sendJson(res, 403, { error: "เฉพาะ Admin เท่านั้นที่ตั้งค่า Telegram ได้", code: "FORBIDDEN" });
                return sendJson(res, 200, { ok: true, settings: telegramNotify.status(db) });
            }
            if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
            const payload = await parseBody(req);
            let result;
            if (pathname === "/api/admin/telegram") result = { ok: true, settings: await telegramNotify.save(db, { actor, botToken: payload.botToken, chatId: payload.chatId, whChatId: payload.whChatId, enabled: payload.enabled, at: nowIso() }) };
            else if (pathname === "/api/admin/telegram/clear") result = { ok: true, settings: telegramNotify.clear(db, { actor, at: nowIso() }) };
            else if (pathname === "/api/admin/telegram/categories") result = { ok: true, settings: telegramNotify.saveCategories(db, { actor, enabled: payload.enabled, at: nowIso() }) };
            else result = await telegramNotify.sendTest(db, { actor, at: nowIso() });
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
            return sendJson(res, 200, result);
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    if (req.method === "POST" && pathname === "/api/admin/users/issue-pins") {
        const payload = await parseBody(req);
        try {
            const actor = sessionUser(db, req);
            const items = staffAccess.prepareIssue(db, { actor, userIds: payload.userIds, sharedPin: payload.sharedPin, hasCredential: user => Boolean(passwordHashForUser(user)) });
            // Accounts signed in through Supabase Auth must get the same PIN there, or the old one would keep working.
            for (const item of items) await updateSupabaseAuthPassword(item.user, item.pin);
            const result = staffAccess.applyIssue(db, { actor, items, at: nowIso() });
            writeDb(db);
            if (sharedStateEnabled()) {
                dbCache = db;
                await Promise.all([dbPersistPromise, scheduleAuthSessionPersist(db.authSessions)]);
            }
            return sendJson(res, 200, result);
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    const restrictedViewer = sessionUser(db, req);
    if (restrictedViewer?.initialCredentialRequired === true && pathname !== "/api/auth/change-password"
        && !authTestMode.skipsInitialPin(db, String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""))) {
        return sendJson(res,428,{error:"กรุณาตั้ง PIN ใหม่ก่อนใช้งาน",code:"PASSWORD_CHANGE_REQUIRED"});
    }
    const peopleViewerPaths = new Set([
        "/api/people-directory", "/api/people-directory/export", "/api/people-directory/create", "/api/people-directory/update", "/api/people-directory/review", "/api/auth/change-password",
        "/api/mobile/bootstrap", "/api/attendance/today", "/api/attendance/location-status", "/api/attendance/all",
        "/api/attendance/checkin", "/api/attendance/location-ping", "/api/attendance/location-stop", "/api/attendance/checkout", "/api/attendance/overtime-suggestion",
        "/api/hr/my-profile", "/api/hr/my-profile/fill", "/api/hr/my-profile/report"
    ]);
    if (restrictedViewer?.role === peopleViewer.VIEWER_ROLE && !peopleViewerPaths.has(pathname)) {
        return sendJson(res, 403, { error: "บัญชีนี้ใช้ได้เฉพาะทะเบียนบุคลากร" });
    }
    if (staffAccess.isLimited(db, restrictedViewer) && !staffAccess.allows(pathname)) {
        return sendJson(res, 403, { error: "ช่วงนี้บัญชีพนักงานใช้ได้เฉพาะเมนู HR", code: "HR_ONLY" });
    }
    const peopleViewerAttendancePaths = new Set([
        "/api/mobile/bootstrap", "/api/attendance/today", "/api/attendance/location-status", "/api/attendance/all",
        "/api/attendance/checkin", "/api/attendance/location-ping", "/api/attendance/location-stop", "/api/attendance/checkout", "/api/attendance/overtime-suggestion"
    ]);
    if (restrictedViewer?.role === peopleViewer.VIEWER_ROLE && restrictedViewer.mustChangePassword === true && pathname !== "/api/auth/change-password" && !peopleViewerAttendancePaths.has(pathname)) {
        return sendJson(res, 428, { error: "กรุณาเปลี่ยนรหัสผ่านก่อนใช้งาน", code: "PASSWORD_CHANGE_REQUIRED" });
    }
    if (req.method === "POST" && pathname === "/api/auth/change-password") {
        const payload = await parseBody(req);
        const currentDb = readDb();
        const actor = sessionUser(currentDb, req);
        try {
            if (!actor || actor.status === "Inactive") throw Object.assign(new Error("กรุณาเข้าสู่ระบบใหม่"), { statusCode: 401 });
            const nextCredential = String(payload.password || payload.newCredential || "");
            attendanceDeviceAuth.validatePin(nextCredential, actor);
            await updateSupabaseAuthPassword(actor, nextCredential);
            // One hash serves both sign-in paths (same scrypt format); off the event loop.
            const encoded = await attendanceDeviceAuth.pinHashAsync(nextCredential);
            // Other sign-ins may have replaced the cached state while this awaited.
            const liveDb = readDb();
            const target = (liveDb.users || []).find(item => item.id === actor.id) || actor;
            target.passwordHash = encoded;
            target.pinHash = encoded;
            target.mustChangePassword = false;
            target.mustChangePin = false;
            target.initialCredentialRequired = false;
            target.passwordChangedAt = nowIso();
            target.pinUpdatedAt = target.passwordChangedAt;
            target.updatedAt = target.passwordChangedAt;
            writeDb(liveDb);
            return sendJson(res, 200, { ok: true, mustChangePassword: false, mustChangePin: false });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
    }
    if (req.method === "GET" && pathname === "/api/people-directory") {
        // Reload only when another server changed the data; a full reload per
        // viewer made sign-in spin when many people opened the page at once.
        await refreshDbIfSharedStateChanged(true, true);
        db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![peopleViewer.VIEWER_ROLE, "Admin"].includes(actor.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูทะเบียนบุคลากร" });
        const includeInactive = new URL(req.url, "http://localhost").searchParams.get("all") === "1";
        const items = peopleViewer.directory(db, { includeInactive });
        return sendJson(res, 200, { items, count: items.length });
    }
    if (req.method === "GET" && pathname === "/api/people-directory/export") {
        await refreshDbIfSharedStateChanged(true, true);
        db = readDb();
        const actor = sessionUser(db, req);
        if (!peopleViewer.canEditRegister(actor)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลทะเบียนบุคลากรหรือ Admin เท่านั้นที่ส่งออกชุดข้อมูลได้" });
        await exportPeopleDirectoryZip(res, peopleViewer.directory(db));
        return;
    }
    if (req.method === "POST" && pathname === "/api/people-directory/create") {
        const payload = await parseBody(req);
        await refreshDbIfSharedStateChanged(true, true);
        const currentDb = readDb();
        const actor = sessionUser(currentDb, req);
        try {
            const preview = peopleViewer.createPerson(currentDb, { actor, changes: payload, preview: true, now: nowIso() });
            const photoUrl = await savePeopleDirectoryPhoto(payload.photoBase64, preview.id);
            const item = peopleViewer.createPerson(currentDb, { actor, changes: payload, photoUrl, now: nowIso() });
            writeDb(currentDb);
            return sendJson(res, 201, { ok: true, item });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
    }
    if (req.method === "POST" && pathname === "/api/people-directory/update") {
        const payload = await parseBody(req);
        await refreshDbIfSharedStateChanged(true, true);
        const currentDb = readDb();
        const actor = sessionUser(currentDb, req);
        try {
            const photoUrl = await savePeopleDirectoryPhoto(payload.photoBase64, payload.employeeId);
            const item = peopleViewer.updatePerson(currentDb, { actor, employeeId: payload.employeeId, changes: payload, photoUrl, now: nowIso() });
            writeDb(currentDb);
            return sendJson(res, 200, { ok: true, item });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
    }
    if (req.method === "POST" && pathname === "/api/people-directory/review") {
        const payload = await parseBody(req);
        await refreshDbIfSharedStateChanged(true, true);
        const currentDb = readDb();
        const actor = sessionUser(currentDb, req);
        try {
            const item = peopleViewer.reviewPerson(currentDb, { actor, employeeId: payload.employeeId, now: nowIso() });
            writeDb(currentDb);
            return sendJson(res, 200, { ok: true, item });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
    }
    if (req.method === "POST" && pathname === "/api/people-viewers/provision") {
        const payload = await parseBody(req);
        const currentDb = readDb();
        let result;
        try {
            result = peopleViewer.provision(currentDb, {
                actor: sessionUser(currentDb, req),
                records: payload.records,
                preview: payload.preview !== false,
                now: nowIso()
            });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        if (!result.preview) writeDb(currentDb);
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && pathname === "/api/people-viewers/provision-test") {
        const payload = await parseBody(req);
        const currentDb = readDb();
        let result;
        try {
            result = peopleViewer.provisionTest(currentDb, {
                actor: sessionUser(currentDb, req),
                record: payload.record,
                preview: payload.preview !== false,
                now: nowIso()
            });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        if (!result.preview) writeDb(currentDb);
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && pathname === "/api/people-viewers/provision-additional") {
        const payload = await parseBody(req);
        const currentDb = readDb();
        let result;
        try {
            result = peopleViewer.provisionAdditional(currentDb, {
                actor: sessionUser(currentDb, req),
                record: payload.record,
                preview: payload.preview !== false,
                now: nowIso()
            });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        if (!result.preview) writeDb(currentDb);
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && pathname === "/api/admin/people-codes") {
        const payload = await parseBody(req);
        await refreshDbIfSharedStateChanged(true);
        const currentDb = readDb();
        let result;
        try {
            result = peopleViewer.assignScdCodes(currentDb, {
                actor: sessionUser(currentDb, req),
                preview: payload.preview !== false,
                now: nowIso()
            });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        if (!result.preview) writeDb(currentDb);
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && mobileOnly.PATHS.has(pathname)) {
        try { mobileOnly.enforce({ db, req, method: req.method, pathname, actor: sessionUser(db, req), session: requestAuthSession(db, req) }); }
        catch (error) { return sendJson(res, error.statusCode || 428, { error: error.message, code: error.code }); }
    }
    if (pathname === '/api/warehouse/inbound-control') {
        await refreshDbIfSharedStateChanged(); db = readDb();
        try {
            const payload = req.method === 'POST' ? await parseBody(req) : {};
            const actor = sessionUser(db,req);
            const result = await warehouseInbound.handle({db,actor,method:req.method,p:payload,query:Object.fromEntries(new URL(req.url,'http://localhost').searchParams),at:nowIso(),saveFiles:(houseNumber,fileType,files)=>saveBase64Files(db,{houseNumber,fileType,files})});
            if(result.mutated){logActivity(db,{houseNumber:result.job.houseNumber,userId:actor.id,activityType:result.activity});if(payload.action==='hold'){try{await srsAlerts.holdOpened(db,createAlert,result.job,result.job.inboundHold);}catch(error){console.warn('hold alert failed',error.message);}}if(payload.action==='inspection'){const live=findJob(db,result.job.houseNumber);if(live)await autoCompleteShippingDocs(db,[live]);}writeDb(db);}
            return sendJson(res,200,result);
        } catch(error){return sendJson(res,error.statusCode||503,{error:error.message});}
    }
    if (pathname.startsWith('/api/hr/') || pathname.startsWith('/api/attendance/')) {
        try {
            const payload = req.method === 'POST' ? await parseBody(req) : {};
            hrSecurity.preflight(db, pathname, payload, sessionUser(db, req));
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    // All legacy and modern entry points cross this boundary before any file,
    // inventory, location or workflow mutation. Keep the parsed body reusable.
    if (req.method === "POST" && (pathname.startsWith("/api/pickup/") || pathname.startsWith("/api/dock/") || pathname === "/api/attendance/checkin" || warehouseQuality.movementPaths.has(pathname) || pathname === "/api/operations/control")) {
        try {
            const payload = await parseBody(req);
            meetingDriver.preflight(db, pathname, payload, sessionUser(db, req));
            if (warehouseQuality.movementPaths.has(pathname)) whGeofence.enforce(db, sessionUser(db, req), nowIso());
            warehouseQuality.enforceMovement(db, pathname, payload);
        } catch (error) { return sendJson(res, error.statusCode || 422, {error:error.message}); }
    }
    if (meetingApi.paths.has(pathname)) {
        try {
            const payload = req.method === "POST" ? await parseBody(req) : {};
            const result = await meetingApi.handle({db,actor:sessionUser(db,req),path:pathname,method:req.method,payload,query:Object.fromEntries(new URL(req.url,"http://localhost").searchParams),at:nowIso(),scanUrl:SCAN_SERVICE_URL,
                saveFiles:(houseNumber,fileType,files)=>saveBase64Files(db,{houseNumber,fileType,files}),alert:message=>createAlert(db,message,"warning")});
            if (result.mutated) {
                const houseNumber=result.houseNumber || payload.houseNumber;
                if (houseNumber) logActivity(db,{houseNumber,userId:sessionUser(db,req).id,activityType:pathname.endsWith('/tag')?'TaggingRecorded':pathname.endsWith('/scan')?'QAApproved':pathname.endsWith('/external-intake')?'ExternalInvoiceLinked':'SafetyPolicyUpdated'});
                writeDb(db);
            }
            return sendJson(res,200,result);
        } catch (error) {return sendJson(res,error.statusCode || 503,{error:error.message});}
    }
    // WH3 count correction: WH3 asks with the invoice, CS/Admin approve or ask for a new invoice.
    if (req.method === "GET" && pathname === "/api/inbound/count-corrections") {
        try { return sendJson(res, 200, { items: receiptCorrection.list(db, sessionUser(db, req)) }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && ["/api/inbound/count-correction", "/api/inbound/count-correction/review", "/api/inbound/count-correction/invoice"].includes(pathname)) {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const actor = requireSessionRole(db, req, [ ...new Set([ ...receiptCorrection.REQUESTERS, ...receiptCorrection.REVIEWERS ]) ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการคำขอแก้ยอดรับ" });
        const payload = await parseBody(req);
        const at = nowIso();
        try {
            const job = findJob(db, payload.houseNumber);
            if (!job) return sendJson(res, 404, { error: "ไม่พบเลข House นี้" });
            const invoices = () => {
                const files = Array.isArray(payload.invoiceFiles) ? payload.invoiceFiles.slice(0, 5) : [];
                return saveBase64Files(db, { houseNumber: job.houseNumber, fileType: "ReceiptCorrectionInvoice", files });
            };
            let item, kind;
            if (pathname.endsWith("/review")) {
                item = receiptCorrection.review(job, payload, actor, at);
                kind = payload.decision === "approve" ? "approve" : "new-invoice";
                if (kind === "approve") {
                    // The corrected count is what WH3 counted: record it as the WH3 receipt.
                    const previousRevision = job.inboundReceipt?.revision || 0;
                    inboundReceipts.receiveCounts(job, { counts: { ...item.counts }, expectedRevision: previousRevision, requestId: item.id, reason: `อนุมัติแก้ยอดรับ: ${item.reason}` }, item.requestedBy);
                    if (job.qaApproval) { job.qaApproval = null; job.inboundReceipt.qaInvalidatedAt = at; }
                    if (job.inboundHold?.state === "Open" && job.inboundHold.kind === "Over") job.inboundHold = { ...job.inboundHold, state: "Resolved", decision: "Resume", decisionReason: "อนุมัติแก้ยอดรับตามอินวอย", decidedBy: actor.id, decidedAt: at };
                }
            } else if (pathname.endsWith("/invoice")) {
                if (receiptCorrection.OPEN.includes(job.receiptCorrection?.status) === false) return sendJson(res, 409, { error: "ไม่มีคำขอแก้ยอดที่รอดำเนินการ" });
                item = receiptCorrection.addInvoice(job, actor, at, invoices());
                kind = "invoice";
            } else {
                if (!receiptCorrection.REQUESTERS.includes(actor.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์แจ้งแก้ยอดรับ" });
                workflowIntegrity.inbound(job, "receipt");
                if (!payload.invoiceFiles?.length) return sendJson(res, 422, { error: "กรุณาแนบอินวอยอย่างน้อย 1 ไฟล์" });
                item = receiptCorrection.request(job, payload, actor, at, invoices());
                kind = "request";
            }
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: `ReceiptCorrection-${item.status}`, note: item.reason });
            if (kind === "request" || kind === "invoice") {
                for (const reviewer of (db.users || []).filter(user => [ "Team_Transport", "CS", "Admin" ].includes(user.role) && user.status !== "Inactive")) {
                    createHrNotification(db, { recipientUserId: reviewer.id, title: kind === "request" ? "WH3 แจ้งแก้ยอดรับ รอตรวจอินวอย" : "แนบอินวอยใหม่แล้ว รอตรวจ", body: `House ${job.houseNumber}: ยอดคนขับ ${receiptCorrection.label(item.plannedBefore)} → WH3 ${receiptCorrection.label(item.counts)} ตรวจที่ CS Queue › คำขอแก้ยอดรับ`, kind: "ReceiptCorrection" });
                }
            }
            writeDb(db);
            if (sharedStateEnabled()) { dbCache = db; await dbPersistPromise; }
            if (kind === "request" || kind === "new-invoice") {
                const alert = { kind: kind === "request" ? "WH-CountCorrection" : "WH-NewInvoice", severity: "warning", title: kind === "request" ? "WH3 แจ้งแก้ยอดรับ" : "ขออินวอยใหม่", message: receiptCorrection.notifyText(job, item, kind) };
                telegramNotify.send(alert, telegramNotify.effectiveEnv(db)).catch(() => {});
            }
            return sendJson(res, 200, { ok: true, correction: item, job: normalizeJob(job) });
        } catch (error) {
            return sendJson(res, error.statusCode || 409, { error: error.message });
        }
    }
    if (req.method === "POST" && ["/api/inbound/receive-counts", "/api/inbound/receipts/preview"].includes(pathname)) {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const actor = requireSessionRole(db, req, ["Admin", "Executive", "WH3_TeamLeader", "WH_Staff"]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันยอดรับเข้าคลัง" });
        const payload = await parseBody(req);
        try {
            if (pathname.endsWith("/preview")) return sendJson(res, 200, { ok: true, ...inboundReceipts.previewScenario(db.jobs || [], payload) });
            const job = findJob(db, payload.houseNumber);
            if (!job) return sendJson(res, 404, { error: "ไม่พบเลข House นี้" });
            const canonical = inboundReceipts.canonical(db.jobs || []).find(row => row.key === inboundReceipts.houseKey(job));
            if (!canonical || canonical.ambiguous || canonical.job !== job) return sendJson(res, 409, { error: `กรุณาบันทึกยอดที่ House หลัก ${canonical?.job?.houseNumber || "ที่ตรวจสอบแล้ว"}` });
            workflowIntegrity.inbound(job, 'receipt');
            const previousRevision=job.inboundReceipt?.revision||0;
            inboundReceipts.receiveCounts(job, payload, actor.id);
            if(job.inboundReceipt.revision!==previousRevision){
                if(job.qaApproval){job.qaApproval=null;job.inboundReceipt.qaInvalidatedAt=nowIso();}
                const receiptSummary=inboundReceipts.house(job);
                if(Object.values(receiptSummary.over).some(n=>n>0)&&!['Open','Rejected'].includes(job.inboundHold?.state))job.inboundHold={id:crypto.randomUUID(),state:'Open',kind:'Over',reason:'ยอดรับจริงเกินแผน ต้องตรวจ CS ก่อนปลดพัก',openedAt:nowIso(),openedBy:actor.id,receiptRevision:job.inboundReceipt.revision,fileIds:[]};
            }
            writeDb(db);
            return sendJson(res, 200, { ok: true, job: normalizeJob(job) });
        } catch (error) {
            return sendJson(res, 409, { error: error.message });
        }
    }
    if (req.method === "POST" && ["/api/admin/shipment-references/preview", "/api/admin/shipment-references/apply", "/api/admin/shipment-references/restore"].includes(pathname)) {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const actor = requireSessionRole(db, req, ["Admin"]);
        if (!actor) return sendJson(res, 403, { error: "Admin required" });
        const payload = await parseBody(req);
        try {
            if (pathname.endsWith("/preview")) return sendJson(res, 200, { ok: true, rows: planReferenceFill(db) });
            if (pathname.endsWith("/restore")) {
                restoreReferenceFill(db, payload.archiveId);
                writeDb(db);
                return sendJson(res, 200, { ok: true, restored: payload.archiveId });
            }
            if (!Array.isArray(payload.selection) || !payload.selection.length || payload.selection.length > 500) return sendJson(res, 400, { error: "กรุณาเลือกงานที่ตรวจแล้ว" });
            const applied = applyReferenceFill(db, payload.selection, actor.id);
            writeDb(db);
            return sendJson(res, 200, { ok: true, applied, jobs: db.jobs.length });
        } catch (error) {
            return sendJson(res, 409, { error: error.message });
        }
    }
    if (req.method === "POST" && ["/api/admin/shipment-merges/preview", "/api/admin/shipment-merges/apply", "/api/admin/shipment-merges/restore"].includes(pathname)) {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const actor = requireSessionRole(db, req, ["Admin"]);
        if (!actor) return sendJson(res, 403, { error: "Admin required" });
        const payload = await parseBody(req);
        try {
            if (pathname.endsWith("/restore")) {
                restoreShipmentMerge(db, payload.archiveId);
                writeDb(db);
                return sendJson(res, 200, { ok: true, restored: payload.archiveId });
            }
            const masterReview = pathname.endsWith("/preview") && payload.master !== undefined;
            if (masterReview) payload.evidence = shippingPresentation.sourceLinks(db, payload.master);
            if (!Array.isArray(payload.evidence) || payload.evidence.length > 1000) return sendJson(res, 400, { error: "ต้องแนบหลักฐานที่มาของจำนวนสินค้า" });
            if (pathname.endsWith("/preview")) {
                const selected = new Set(payload.evidence.map(row => row.onhand));
                const rows = planShipmentMerges(db, payload.evidence).filter(row => !masterReview || selected.has(row.onhand));
                return sendJson(res, 200, { ok: true, rows, evidence: payload.evidence, eligible: rows.filter(row => row.eligible).length, held: rows.filter(row => !row.eligible).length });
            }
            if (!Array.isArray(payload.selection) || !payload.selection.length || payload.selection.length > 500) return sendJson(res, 400, { error: "กรุณาเลือกงานที่ตรวจแล้ว" });
            const merged = applyShipmentMerges(db, payload.evidence, payload.selection, actor.id);
            writeDb(db);
            return sendJson(res, 200, { ok: true, merged, jobs: db.jobs.length });
        } catch (error) {
            return sendJson(res, 409, { error: error.message });
        }
    }
    // Mobile is used on lower-powered phones and must not download the entire
    // operational database just to render the driver's first screen.  The
    // normal bootstrap endpoint remains the complete payload for the desktop
    // application; this endpoint is intentionally role-scoped.
    if (req.method === "GET" && pathname === "/api/mobile/bootstrap") {
        const viewer = sessionUser(db, req);
        if (!viewer) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบใหม่" });
        if (staffAccess.isLimited(db, viewer)) return sendJson(res, 200, {
            users: staffAccess.visibleUsers(db, viewer).map(publicUser),
            meetingSafety: {enabled:false,geofencingEnabled:false},
            hrOnly: true,
            dashboard: buildMobileDashboard(db, { ...viewer, role: "Employee" })
        });
        return sendJson(res, 200, {
            users: viewer.role === peopleViewer.VIEWER_ROLE ? publicUsers(db).filter(user => user.id === viewer.id) : publicUsers(db),
            meetingSafety: db.meetingSafety || {enabled:false,geofencingEnabled:false},
            dashboard: { ...buildMobileDashboard(db, viewer), startAtWh3: startAtWh3.enabled(db) }
        });
    }
    if (pathname === "/api/operations/control" && ["GET", "POST"].includes(req.method)) {
        const actor = requireSessionRole(db, req, operationsControl.roles);
        if (!actor) return sendJson(res, 403, { error: "เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์ Transport Terminal หรือ Billing" });
        try {
            if (req.method === "GET") {
                const params = Object.fromEntries(new URL(req.url, "http://localhost").searchParams);
                if (params.document === "weigh-slip") return sendJson(res, 200, { html: operationsControl.weighSlip(db, params) });
                return sendJson(res, 200, { ...operationsControl.summary(db, params, undefined, ['Admin', 'Executive', 'Billing'].includes(actor.role)), actor: { id: actor.id, name: actor.name, role: actor.role } });
            }
            const payload = await parseBody(req);
            if (payload.action === "transport-event" && payload.event === "release-document") {
                return sendJson(res, 409, { error: "ใบตรวจปล่อยออกเป็นราย House กรุณาใช้ Driver App แนบหลักฐานให้ครบทุก House บนรอบรถ" });
            }
            const plan = operationsControl.prepare(db, payload, actor);
            for (const job of plan.jobs) for (const file of plan.files) saveBase64File(db, { houseNumber: job.houseNumber, fileType: file.fileType, base64: file.base64, mimeType: file.mimeType });
            operationsControl.apply(plan);
            for (const job of plan.jobs) logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: "OperationsControl", ...plan.event });
            if (payload.stage === "arrival") {
                const live = plan.jobs.map(job => findJob(db, job.houseNumber)).filter(job => job?.cargoReceivedAt === plan.event.at);
                for (const job of live) { try { await srsAlerts.arrivedTerminal(db, createAlert, job, job.terminalDestination); } catch (error) { console.warn("EI terminal alert failed", error.message); } }
            }
            writeDb(db);
            return sendJson(res, 200, { ok: true, affected: plan.jobs.map(job => job.houseNumber), recordedAt: plan.event.at });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/bootstrap" && staffAccess.isLimited(db, sessionUser(db, req))) {
        // Own HR only: no jobs, customers, billing or other staff records.
        const viewer = sessionUser(db, req);
        const users = staffAccess.visibleUsers(db, viewer);
        const empty = { users, hr: db.hr, jobs: [], billing: [], loadPlans: [], locations: [], activityLogs: [], attachments: [], importChanges: [], importHistory: [], alerts: [], customers: [] };
        return sendJson(res, 200, { users: users.map(publicUser), customers: [], hrOnly: true, dashboard: buildDashboard(empty) });
    }
    if (req.method === "GET" && pathname === "/api/bootstrap") {
        if ((db.importInbox || []).length) await runDueImportRound(db);
        if (refreshFlightSla(db)) writeDb(db);
        return sendJson(res, 200, {
            users: publicUsers(db),
            customers: db.customers,
            dashboard: buildDashboard(db)
        });
    }
    if (req.method === "GET" && pathname === "/api/contacts") {
        const viewer = sessionUser(db, req);
        if (!viewer) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบใหม่" });
        if (viewer.role === "EI_Customer") return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูสมุดติดต่อภายใน" });
        const contacts = contactDirectory.visibleContacts(db);
        return sendJson(res, 200, {
            contacts,
            categories: [...new Set(contacts.map(item => item.category))].sort((a, b) => a.localeCompare(b, "th")),
            canImport: viewer.role === "Admin"
        });
    }
    if (req.method === "POST" && pathname === "/api/contacts/bulk-import") {
        const payload = await parseBody(req);
        let result;
        try {
            result = await persistConfirmed(currentDb => contactDirectory.importContacts(currentDb, {
                actor: sessionUser(currentDb, req),
                records: payload.records,
                preview: payload.preview !== false,
                now: nowIso()
            }));
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "GET" && pathname === "/api/fleet/directory") {
        const viewer = sessionUser(db, req);
        if (!viewer) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบใหม่" });
        if (!["Admin", "Executive", "Team_Transport"].includes(viewer.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูทะเบียนรถ" });
        return sendJson(res, 200, { vehicles: fleetDriverImport.visibleFleet(db), canImport: viewer.role === "Admin" });
    }
    if (req.method === "POST" && pathname === "/api/fleet/bulk-import") {
        const payload = await parseBody(req);
        let result;
        try {
            result = await persistConfirmed(currentDb => fleetDriverImport.importFleetDrivers(currentDb, {
                actor: sessionUser(currentDb, req), records: payload.records,
                preview: payload.preview !== false, now: nowIso()
            }));
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && pathname === "/api/scan-barcode") {
        const raw = await readRawBody(req);
        if (!raw || !raw.length) return sendJson(res, 400, {
            error: "ไม่ได้รับรูปภาพ"
        });
        const boundary = `----SCDScan${crypto.randomBytes(8).toString("hex")}`;
        const incomingType = String(req.headers["content-type"] || "").split(";")[0].trim();
        const partType = /^image\//.test(incomingType) ? incomingType : "image/jpeg";
        const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="scan.jpg"\r\nContent-Type: ${partType}\r\n\r\n`, "utf8");
        const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
        const body = Buffer.concat([ head, raw, tail ]);
        try {
            const controller = new AbortController;
            const timeout = setTimeout(() => controller.abort(), 6e4);
            const scanRes = await fetch(SCAN_SERVICE_URL, {
                method: "POST",
                headers: {
                    "Content-Type": `multipart/form-data; boundary=${boundary}`
                },
                body: body,
                signal: controller.signal
            });
            clearTimeout(timeout);
            const data = await require('./scanner-response.cjs').readScannerResponse(scanRes);
            return sendJson(res, 200, data);
        } catch (scanError) {
            let err = scanError;
            // The Python scan service is not running (or unreachable): read the photo in the app instead.
            if (!err.statusCode) {
                try { return sendJson(res, 200, await require('./barcode-evidence.cjs').readLocal(raw, false)); }
                catch (localError) { err = localError; }
            }
            return sendJson(res, err.statusCode || 503, {
                error: err.statusCode ? err.message : 'ติดต่อบริการอ่านบาร์โค้ดไม่ได้ กรุณารอแล้วลองใหม่ ยังไม่อนุมัติ QC',
                upstreamStatus: err.upstreamStatus
            });
        }
    }
    if (req.method === "POST" && pathname === "/api/admin/sit-evidence/restore") {
        try {
            const result = await durableAttachments.restore(db, sessionUser(db, req), await parseBody(req));
            return sendJson(res, 200, result);
        } catch (error) { return sendJson(res, error.statusCode || 503, {error: error.message}); }
    }
    if (req.method === "GET" && pathname === "/api/admin/db-health") {
        return sendJson(res, 200, {
            ok: true,
            sharedDatabase: sharedStateEnabled() ? {
                provider: STATE_BACKEND,
                table: SUPABASE_STATE_TABLE,
                id: SUPABASE_STATE_ID,
                loaded: Boolean(dbCache)
            } : null,
            sync: {
                ok: supabaseHealth.ok,
                lastSuccessAt: supabaseHealth.lastSuccessAt,
                lastErrorAt: supabaseHealth.lastErrorAt,
                lastError: supabaseHealth.lastError,
                hint: supabaseHealth.hint,
                pendingWrites: supabaseHealth.pendingWrites,
                failingSince: supabaseHealth.failingSince,
                failingForMs: supabaseHealth.failingSince ? Math.max(0, Date.now() - Date.parse(supabaseHealth.failingSince)) : 0
            },
            mirror: mirrorHealth(),
            runtime: summarizeDb(db)
        });
    }

    if (req.method === "POST" && pathname === "/api/admin/db-retry-sync") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) {
            return sendJson(res, 403, { error: "เฉพาะ Admin / ผู้บริหาร เท่านั้นที่สั่งซิงก์ใหม่ได้" });
        }
        if (!pendingSnapshot) scheduleSupabasePersist(db);
        const health = await retrySupabasePersist();
        return sendJson(res, 200, { ok: true, sync: { ok: health.ok, lastError: health.lastError, hint: health.hint } });
    }

    if (req.method === "GET" && pathname === "/api/admin/db-info") {
        const bundled = readBundledDb();
        return sendJson(res, 200, {
            ok: true,
            seedBundleEnabled: String(process.env.SEED_BUNDLE_DB || "").toLowerCase() === "true",
            sharedDatabase: sharedStateEnabled() ? {
                provider: STATE_BACKEND,
                table: SUPABASE_STATE_TABLE,
                id: SUPABASE_STATE_ID,
                loaded: Boolean(dbCache),
                mirrorError: mirrorHealth()
            } : null,
            runtime: summarizeDb(db),
            bundled: bundled ? summarizeDb(bundled) : null,
            dataDir: DATA_DIR,
            storageDir: STORAGE_DIR,
            dbFile: DB_FILE
        });
    }
    // Merge customers whose name was cut at 20 characters into the full-name customer.
    // GET or POST {action:'preview', choices} = preview only. POST {expectedHash, choices} applies
    // exactly the reviewed plan.
    if (pathname === '/api/admin/customer-merge' && ['GET','POST'].includes(req.method)) {
        await refreshDbIfSharedStateChanged(true, true); db = readDb();
        const actor = sessionUser(db, req);
        if (actor?.role !== 'Admin') return sendJson(res, 403, { error: 'เฉพาะ Admin' });
        if (req.method === 'GET') return sendJson(res, 200, customerMerge.plan(db));
        const p = await parseBody(req);
        const choices = p.choices && typeof p.choices === 'object' ? p.choices : {};
        if (p.action === 'preview') return sendJson(res, 200, customerMerge.plan(db, choices));
        try {
            const result = customerMerge.apply(db, { actor, expectedHash: p.expectedHash, choices, at: nowIso() });
            logActivity(db, { userId: actor.id, activityType: 'CustomersMerged', detail: JSON.stringify({ merged: result.merged, movedJobs: result.movedJobs, movedBills: result.movedBills }) });
            writeDb(db);
            return sendJson(res, 200, { ok: true, ...result });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (pathname === '/api/admin/master-rehearsal' && ['GET','POST'].includes(req.method)) {
        await refreshDbIfSharedStateChanged(true, true); db=readDb();
        const actor=sessionUser(db,req);
        if(actor?.role!=='Admin')return sendJson(res,403,{error:'Admin required'});
        try {
            if(req.method==='GET'){
                const wanted=new URL(req.url,'http://local').searchParams.get('master');
                if(!wanted)return sendJson(res,200,{masters:masterRehearsal.list(db,actor),maxHouses:masterRehearsal.MAX_HOUSES,mutes:testMasterMute.list(db)});
                const p=masterRehearsal.prepare(db,actor,wanted);
                return sendJson(res,200,{master:p.master,houseNumbers:p.houseNumbers,sha256:p.sha256,attachmentCount:p.snapshot.records.attachments.length,invoices:p.snapshot.records.billing.map(b=>({id:b.id,status:b.status,testOnly:b.testOnly})),jobs:p.snapshot.jobs.map(j=>({houseNumber:j.houseNumber,status:j.status}))});
            }
            const p=await parseBody(req);
            if(p.action==='mute'||p.action==='unmute'){
                const entry=testMasterMute[p.action](db,actor,p.master,nowIso());
                logActivity(db,{userId:actor.id,activityType:p.action==='mute'?'TestMasterMuted':'TestMasterUnmuted',detail:JSON.stringify({master:entry.master})});
                writeDb(db,{isolatedWorkflow:true});
                return sendJson(res,200,{ok:true,mutes:testMasterMute.list(db)});
            }
            if(p.action==='register'){
                const entry=masterRehearsal.register(db,actor,p.master,p.confirm,nowIso());
                logActivity(db,{userId:actor.id,activityType:'SITMasterRegistered',detail:JSON.stringify({master:entry.master,houseNumbers:entry.houseNumbers})});
                writeDb(db,{isolatedWorkflow:true});
                return sendJson(res,200,{ok:true,...entry});
            }
            if(p.action==='backup'){
                const plan=masterRehearsal.prepare(db,actor,p.master);
                if(p.sha256!==plan.sha256)return sendJson(res,409,{error:'ข้อมูลเปลี่ยน กรุณาตรวจใหม่'});
                const files=await masterRehearsal.backupFiles(plan.snapshot,async file=>{
                    const expected='/storage/'+encodeURIComponent(file.houseNumber)+'/';
                    if(!file.url?.startsWith(expected)||!/^FILE-[A-Za-z0-9-]+\.(jpg|jpeg|png|webp|pdf)$/.test(file.url.slice(expected.length)))throw new Error('ไม่สามารถตรวจที่มาหลักฐาน '+file.fileId);
                    const local=path.join(STORAGE_DIR,file.houseNumber,file.url.slice(expected.length));
                    let bytes;
                    if(fs.existsSync(local))bytes=fs.readFileSync(local);
                    else if(objectStore.enabled){
                        const object=await objectStore.get(attachmentStorageService.objectPath(file));
                        if(!object.ok)throw new Error('สำรองไฟล์ไม่สำเร็จ '+file.fileId+' ('+object.status+')');
                        bytes=object.bytes;
                    }
                    if(!bytes?.length)throw new Error('ไม่พบหลักฐาน '+file.fileId+' ยังไม่รีเซ็ต');
                    return bytes;
                });
                const record=masterRehearsal.archive(db,actor,plan.master,p.sha256,files,nowIso());
                writeDb(db,{isolatedWorkflow:true});
                return sendJson(res,200,{ok:true,archiveId:record.id,filename:`Master-${plan.master}-before-CS-reset-${record.id}.json`,backup:{...record,files}});
            }
            if(p.action==='reset'){
                const result=masterRehearsal.apply(db,actor,p.archiveId,p.confirm,nowIso());
                if(!result.replayed){logActivity(db,{userId:actor.id,activityType:'SITMasterResetToCS',detail:JSON.stringify(result)});writeDb(db,{isolatedWorkflow:true});}
                return sendJson(res,200,{ok:true,...result});
            }
            if(p.action==='restore'){
                const result=masterRehearsal.restore(db,actor,p.archiveId,p.confirm,nowIso());
                logActivity(db,{userId:actor.id,activityType:'SITMasterResetRestored',detail:JSON.stringify(result)});writeDb(db,{isolatedWorkflow:true});
                return sendJson(res,200,{ok:true,...result});
            }
            return sendJson(res,422,{error:'Unknown operation'});
        }catch(error){return sendJson(res,error.statusCode||503,{error:error.message});}
    }
    if (req.method === "POST" && pathname === "/api/admin/reset-jobs") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || actor.role !== "Admin") return sendJson(res, 403, {
            ok: false,
            error: "เฉพาะ Admin เท่านั้นที่ล้างงานได้"
        });
        if (payload.confirm !== "RESET_ALL_JOBS") return sendJson(res, 400, {
            ok: false,
            error: "Invalid reset confirmation"
        });
        const removed = {
            jobs: (db.jobs || []).length,
            billing: (db.billing || []).length,
            loadPlans: (db.loadPlans || []).length,
            activityLogs: (db.activityLogs || []).length,
            attachments: (db.attachments || []).length,
            importChanges: (db.importChanges || []).length,
            importHistory: (db.importHistory || []).length,
            alerts: (db.alerts || []).length,
            taskGroups: (db.taskGroups || []).length,
            notifications: (db.notifications || []).length,
            dockQueue: (db.dock?.queue || []).length,
            serviceRecords: payload.includeServiceRecords ? (db.serviceRecords || []).length : 0
        };
        db.jobs = [];
        db.billing = [];
        db.loadPlans = [];
        db.activityLogs = [];
        db.attachments = [];
        db.importChanges = [];
        db.importHistory = [];
        db.alerts = [];
        db.taskGroups = [];
        db.notifications = [];

        // คืนช่องเก็บของในคลังให้ว่าง (ผังคลังยังอยู่ครบ ลบเฉพาะของที่ผูกกับงานเก่า)
        let freedLocations = 0;
        for (const loc of db.warehouseMap?.locations || []) {
            if (Array.isArray(loc.occupiedBy) && loc.occupiedBy.length) {
                loc.occupiedBy = [];
                freedLocations += 1;
            }
            if (loc.status && loc.status !== "Available") loc.status = "Available";
        }
        removed.freedLocations = freedLocations;

        // คืนช่องเทียบท่าให้ว่างทั้งหมด
        db.dock ||= {};
        db.dock.queue = [];
        db.dock.log = [];
        // Clear every round field, including the multi-House list, so a
        // re-imported House can be queued again. Closed bays stay closed.
        for (const bay of db.dock.bays || []) {
            const closed = bay.status === "Closed";
            dockVehicleGroup.clearBay(bay);
            if (closed) bay.status = "Closed";
        }

        // งานบริการ/เตรียมวางบิล ลบเฉพาะเมื่อสั่งมาเท่านั้น (ตารางเรทไม่ถูกแตะ)
        if (payload.includeServiceRecords) db.serviceRecords = [];

        db.integrations ||= {};
        db.integrations.importedFeedHashes = {};
        // สำคัญ: ล้างลายนิ้วมือไฟล์จากอีเมล ไม่งั้นส่งไฟล์ชุดเดิมเข้ามาใหม่ระบบจะมองว่าซ้ำและไม่ import
        db.integrations.n8nEmailHashes = {};
        db.integrations.n8nEmail = null;
        db.integrations.lastFeedRun = {
            checked: 0,
            importedFiles: 0,
            jobs: 0,
            changes: 0,
            checkedAt: nowIso()
        };
        writeDb(db);
        await flushSupabasePersistence();
        return sendJson(res, 200, {
            ok: true,
            removedJobs: removed.jobs,
            removed,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/delete-job") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || actor.role !== "Admin") return sendJson(res, 403, {
            ok: false,
            error: "เฉพาะ Admin เท่านั้นที่ลบงานได้"
        });
        const houseNumber = String(payload.houseNumber || "").trim();
        if (!houseNumber || payload.confirm !== `DELETE:${houseNumber}`) return sendJson(res, 400, {
            ok: false,
            error: "Invalid job deletion confirmation"
        });
        const beforeJobs = db.jobs || [];
        const removedJobs = beforeJobs.filter(job => String(job.houseNumber || "").trim() === houseNumber);
        if (!removedJobs.length) return sendJson(res, 404, { ok: false, error: `ไม่พบ House ${houseNumber}` });
        const referencesHouse = item => {
            const house = item?.houseNumber || item?.house || item?.hawb || item?.jobHouseNumber;
            const houses = Array.isArray(item?.houseNumbers) ? item.houseNumbers : Array.isArray(item?.houses) ? item.houses : [];
            return String(house || "").trim() === houseNumber || houses.map(value => String(value || "").trim()).includes(houseNumber);
        };
        const removed = { jobs: removedJobs.length };
        db.jobs = beforeJobs.filter(job => String(job.houseNumber || "").trim() !== houseNumber);
        for (const key of [ "billing", "loadPlans", "activityLogs", "attachments", "importChanges", "alerts", "taskGroups", "notifications", "serviceRecords" ]) {
            const rows = Array.isArray(db[key]) ? db[key] : [];
            db[key] = rows.filter(item => !referencesHouse(item));
            removed[key] = rows.length - db[key].length;
        }
        db.dock ||= {};
        const dockQueue = Array.isArray(db.dock.queue) ? db.dock.queue : [];
        db.dock.queue = dockQueue.filter(item => !referencesHouse(item));
        removed.dockQueue = dockQueue.length - db.dock.queue.length;
        const dockLog = Array.isArray(db.dock.log) ? db.dock.log : [];
        db.dock.log = dockLog.filter(item => !referencesHouse(item));
        removed.dockLog = dockLog.length - db.dock.log.length;
        let freedLocations = 0;
        for (const location of db.warehouseMap?.locations || []) {
            if (!Array.isArray(location.occupiedBy) || !location.occupiedBy.includes(houseNumber)) continue;
            location.occupiedBy = location.occupiedBy.filter(house => house !== houseNumber);
            if (!location.occupiedBy.length) location.status = "Available";
            freedLocations += 1;
        }
        for (const bay of db.dock.bays || []) {
            if (String(bay.houseNumber || "").trim() !== houseNumber) continue;
            if (bay.status !== "Closed") bay.status = "Available";
            delete bay.houseNumber;
            delete bay.vehiclePlate;
            delete bay.driverName;
            delete bay.assignedAt;
        }
        removed.freedLocations = freedLocations;
        logActivity(db, { activityType: "JobDeleted", actor: actor.name || actor.id, detail: `Admin deleted House ${houseNumber}` });
        writeDb(db);
        await flushSupabasePersistence();
        return sendJson(res, 200, {
            ok: true,
            houseNumber,
            removedJobs: removed.jobs,
            removed,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/purge-old-jobs") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || actor.role !== "Admin") return sendJson(res, 403, {
            ok: false,
            error: "เฉพาะ Admin เท่านั้นที่ล้างงานเก่าได้"
        });
        if (payload.confirm !== "KEEP_TODAY_ONLY") return sendJson(res, 400, {
            ok: false,
            error: "Invalid purge confirmation"
        });
        const keepDate = dateOnlyBangkok(payload.keepDate) || bangkokDate();
        const beforeJobs = db.jobs || [];
        const keepJobs = beforeJobs.filter(job => jobBelongsToBusinessDate(job, keepDate));
        const keepHouses = new Set(keepJobs.map(job => job.houseNumber).filter(Boolean));
        const keepByHouseOrToday = item => {
            const house = item.houseNumber || item.house || item.hawb || item.jobHouseNumber;
            if (house && keepHouses.has(house)) return true;
            const houses = Array.isArray(item.houseNumbers) ? item.houseNumbers : Array.isArray(item.houses) ? item.houses : [];
            if (houses.some(h => keepHouses.has(h))) return true;
            return [ item.workDate, item.planDate, item.pickupDate, item.flightDate, item.date, item.createdAt, item.updatedAt ].map(dateOnlyBangkok).includes(keepDate);
        };
        const removed = {
            keepDate,
            jobs: beforeJobs.length - keepJobs.length,
            billing: (db.billing || []).length,
            loadPlans: (db.loadPlans || []).length,
            activityLogs: (db.activityLogs || []).length,
            attachments: (db.attachments || []).length,
            importChanges: (db.importChanges || []).length,
            importHistory: (db.importHistory || []).length,
            alerts: (db.alerts || []).length,
            taskGroups: (db.taskGroups || []).length,
            notifications: (db.notifications || []).length,
            dockQueue: (db.dock?.queue || []).length,
            serviceRecords: (db.serviceRecords || []).length
        };
        db.jobs = keepJobs;
        db.billing = (db.billing || []).filter(keepByHouseOrToday);
        db.loadPlans = (db.loadPlans || []).filter(keepByHouseOrToday);
        db.activityLogs = (db.activityLogs || []).filter(keepByHouseOrToday);
        db.attachments = (db.attachments || []).filter(keepByHouseOrToday);
        db.importChanges = (db.importChanges || []).filter(keepByHouseOrToday);
        db.importHistory = (db.importHistory || []).filter(keepByHouseOrToday);
        db.alerts = (db.alerts || []).filter(keepByHouseOrToday);
        db.taskGroups = (db.taskGroups || []).filter(keepByHouseOrToday);
        db.notifications = (db.notifications || []).filter(keepByHouseOrToday);
        db.serviceRecords = (db.serviceRecords || []).filter(keepByHouseOrToday);
        removed.billing -= db.billing.length;
        removed.loadPlans -= db.loadPlans.length;
        removed.activityLogs -= db.activityLogs.length;
        removed.attachments -= db.attachments.length;
        removed.importChanges -= db.importChanges.length;
        removed.importHistory -= db.importHistory.length;
        removed.alerts -= db.alerts.length;
        removed.taskGroups -= db.taskGroups.length;
        removed.notifications -= db.notifications.length;
        removed.serviceRecords -= db.serviceRecords.length;

        let freedLocations = 0;
        for (const loc of db.warehouseMap?.locations || []) {
            if (Array.isArray(loc.occupiedBy)) {
                const next = loc.occupiedBy.filter(house => keepHouses.has(house));
                if (next.length !== loc.occupiedBy.length) freedLocations += 1;
                loc.occupiedBy = next;
            }
            if ((!loc.occupiedBy || !loc.occupiedBy.length) && loc.status && loc.status !== "Available") loc.status = "Available";
        }
        removed.freedLocations = freedLocations;

        db.dock ||= {};
        db.dock.queue = (db.dock.queue || []).filter(keepByHouseOrToday);
        removed.dockQueue -= db.dock.queue.length;
        db.dock.log = (db.dock.log || []).filter(keepByHouseOrToday);
        for (const bay of db.dock.bays || []) {
            if (bay.houseNumber && !keepHouses.has(bay.houseNumber)) {
                if (bay.status !== "Closed") bay.status = "Available";
                delete bay.houseNumber;
                delete bay.vehiclePlate;
                delete bay.driverName;
                delete bay.assignedAt;
            }
        }

        db.integrations ||= {};
        // Keep historical file hashes so an old Gmail attachment cannot be
        // imported again immediately after the cleanup.  The watermark also
        // prevents a newly hashed old file from recreating old operational jobs.
        db.integrations.importedFeedHashes ||= {};
        db.integrations.n8nEmailHashes ||= {};
        db.integrations.minimumImportDate = keepDate;
        db.integrations.lastFeedRun = {
            checked: 0,
            importedFiles: 0,
            jobs: 0,
            changes: 0,
            checkedAt: nowIso(),
            note: `Purged old jobs, kept ${keepDate}; older feed rows are blocked`
        };
        logActivity(db, { activityType: "OldJobsPurged", actor: actor.name || actor.id, detail: `เหลืองานวันที่ ${keepDate}: ${keepJobs.length} ใบ / ลบงานเก่า ${removed.jobs} ใบ` });
        writeDb(db);
        await flushSupabasePersistence();
        return sendJson(res, 200, {
            ok: true,
            keepDate,
            keptJobs: keepJobs.length,
            removedJobs: removed.jobs,
            removed,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "GET" && pathname === "/api/process/config") {
        return sendJson(res, 200, {
            ok: true,
            loadPlanRounds: LOAD_PLAN_ROUNDS,
            terminalProfiles: TERMINAL_PROFILES,
            wh3DocumentLabels: WH3_DOCUMENT_LABELS,
            statuses: [ "PlanReceived", "ManualExtraEntered", "PendingCSApproval", "ConfirmedByPlan", "ManualExtraApproved", "DocumentReady", "BookingRequested", "TerminalConfirmed", "VehicleQueued", "LoadedFromWH3", "ArrivedAtTerminal", "UnloadingStarted", "UnloadingCompleted", "WeighingCompleted", "DimensionCompleted", "XRayPassed", "ReXRayRequired", "LoadingCompleted", "LoadingDetailCompleted", "ReadyForBilling", "Invoiced" ]
        });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/admin/seed-bundle-db") {
        const url = new URL(req.url, `http://localhost:${PORT}`);
        const payload = req.method === "POST" ? await parseBody(req) : {};
        // Replaces the whole shared state with the bundled file: Admin only.
        const seedActor = sessionUser(db, req);
        if (!seedActor || seedActor.role !== "Admin") return sendJson(res, 403, { ok: false, error: "เฉพาะ Admin เท่านั้น" });
        const confirmed = url.searchParams.get("confirm") === "LOCAL" || payload.confirm === "LOCAL";
        const restoreSupabase = url.searchParams.get("confirm") === "RESTORE_SUPABASE" || payload.confirm === "RESTORE_SUPABASE";
        const seedEnabled = String(process.env.SEED_BUNDLE_DB || "").toLowerCase() === "true";
        // The RESTORE_SUPABASE shortcut skips SEED_BUNDLE_DB.  It stays limited
        // to the Supabase state backend it was made for; it must never let a
        // bundled file overwrite a PostgreSQL state database.
        const restoreShortcut = STATE_BACKEND === "supabase" && supabaseEnabled() && restoreSupabase;
        if ((!seedEnabled || !confirmed) && !restoreShortcut) {
            return sendJson(res, 403, {
                ok: false,
                error: "Set SEED_BUNDLE_DB=true and call with confirm=LOCAL, or call confirm=RESTORE_SUPABASE when the state backend is Supabase."
            });
        }
        const bundled = readBundledDb();
        if (!bundled) return sendJson(res, 404, {
            ok: false,
            error: "Bundled data/db.json not found in deployment."
        });
        const backupFile = DB_FILE + ".before-manual-seed";
        if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, backupFile);
        if (sharedStateEnabled()) {
            ensureCoreUsers(bundled);
            ensureDbShape(bundled);
            dbCache = bundled;
            await persistDbToSupabase(bundled);
            writeDb(bundled);
        } else {
            fs.copyFileSync(path.join(ROOT, "data", "db.json"), DB_FILE);
        }
        const seeded = readDb();
        return sendJson(res, 200, {
            ok: true,
            message: sharedStateEnabled() ? `Bundled local data copied to ${STATE_BACKEND_LABEL} shared database.` : "Bundled local data copied to runtime database.",
            backupFile: backupFile,
            runtime: summarizeDb(seeded),
            dashboard: buildDashboard(seeded)
        });
    }
    if (req.method === "GET" && pathname === "/api/warehouse/maps") {
        const jobs = db.jobs || [];
        const maps = (db.warehouseMaps || []).map(map => ({
            ...map,
            zones: map.zones.map(zone => ({
                ...zone,
                slots: zone.slots.map(slot => {
                    const job = jobs.find(j => j.locationId === slot.id && ![ "Completed", "Billed", "InvoiceSent", "Paid" ].includes(j.status));
                    return {
                        ...slot,
                        occupied: !!job,
                        houseNumber: job?.houseNumber || null,
                        jobStatus: job?.status || null,
                        customerName: job?.customerName || null
                    };
                })
            }))
        }));
        return sendJson(res, 200, {
            maps: maps
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/maps") {
        const payload = await parseBody(req);
        if (!payload.name) return sendJson(res, 400, {
            error: "name required"
        });
        if (!db.warehouseMaps) db.warehouseMaps = [];
        const rackSlots = [];
        if (payload.rackRows && payload.rackCols) {
            for (let r = 1; r <= payload.rackRows; r++) for (let c = 1; c <= payload.rackCols; c++) rackSlots.push({
                id: `${r}-${String(c).padStart(2, "0")}`,
                col: c - 1,
                row: r - 1
            });
        }
        const newMap = {
            id: "map-" + Date.now(),
            name: payload.name,
            description: payload.description || "",
            createdAt: nowIso(),
            landmarks: payload.landmarks || [ {
                label: "ทางเข้า",
                x: 36,
                y: 1,
                w: 28,
                h: 8,
                type: "entrance"
            } ],
            corridors: payload.corridors || [],
            zones: payload.zones || []
        };
        db.warehouseMaps.push(newMap);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            map: newMap
        });
    }
    if (req.method === "DELETE" && pathname.startsWith("/api/warehouse/maps/")) {
        const mapId = decodeURIComponent(pathname.replace("/api/warehouse/maps/", ""));
        const before = (db.warehouseMaps || []).length;
        db.warehouseMaps = (db.warehouseMaps || []).filter(m => m.id !== mapId);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            deleted: before - (db.warehouseMaps || []).length
        });
    }
    if (req.method === "GET" && pathname === "/api/health") {
        return sendJson(res, 200, {
            ok: true,
            service: "smart-logistics-tracking",
            commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || null,
            time: nowIso()
        });
    }
    if (pathname === "/api/integrations/import-schedule") {
        const viewer = sessionUser(db, req);
        if (!viewer || ![ "Admin", "Executive", "Team_Transport" ].includes(viewer.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูรอบดึงอีเมล" });
        if (req.method === "POST") {
            try { importSchedule.save(db, viewer, await parseBody(req), nowIso()); }
            catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, schedule: importSchedule.status(db, nowIso()) });
    }
    if (req.method === "GET" && pathname === "/api/integrations/status") {
        return sendJson(res, 200, {
            persistence: {
                database: sharedStateEnabled() ? `${STATE_BACKEND_LABEL} shared state` : "Server local state",
                storage: objectStore.enabled ? (objectStore.backend === "local" ? "Server object storage" : "Supabase Storage") : "Server local storage",
                configured: sharedStateEnabled()
            },
            importFeed: {
                directory: IMPORT_FEED_DIR,
                intervalMinutes: Math.round(IMPORT_INTERVAL_MS / 6e4),
                lastRun: db.integrations?.lastFeedRun || null,
                schedule: importSchedule.status(db, nowIso())
            },
            n8n: {
                configured: Boolean(process.env.N8N_WEBHOOK_KEY),
                webhookPath: "/api/integrations/n8n-email",
                flightRiskWebhookPath: "/api/integrations/flight-risk",
                last: db.integrations?.n8nEmail || null
            },
            line: {
                configured: Boolean(process.env.LINE_WEBHOOK_URL)
            },
            telegram: (({ configured, enabled }) => ({ configured, enabled }))(telegramNotify.status(db)),
            email: {
                configured: Boolean(process.env.EMAIL_WEBHOOK_URL),
                cc: process.env.BILLING_CC_EMAIL || ""
            }
        });
    }
    if (req.method === "GET" && pathname === "/api/integrations/cartrack/demo") {
        const viewer = sessionUser(db, req);
        if (!viewer || ![ "Admin", "Executive", "Team_Transport" ].includes(viewer.role)) return sendJson(res, 403, { ok: false, error: "ไม่มีสิทธิ์ดูข้อมูลตำแหน่งรถ" });
        try {
            const vehicles = await getCartrackDemoVehicles();
            return sendJson(res, 200, {
                ok: true,
                mode: "read-only-demo",
                fetchedAt: nowIso(),
                vehicles: vehicles
            });
        } catch (err) {
            return sendJson(res, CARTRACK_DEMO_ENABLED && cartrackConfigured() ? 502 : 503, {
                ok: false,
                error: err.name === "AbortError" ? "Cartrack request timed out" : err.message
            });
        }
    }
    if (req.method === "POST" && pathname === "/api/dock/bays") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        const allowed = actor && [ "Admin", "Executive", "WH3_TeamLeader" ].includes(actor.role);
        if (!allowed) return sendJson(res, 403, { error: "เฉพาะ Admin / ผู้บริหาร / หัวหน้าคลัง เท่านั้นที่แก้ไขช่องเทียบท่าได้" });
        payload.userId = actor.id;
        const bays = dockBayList(db);
        const action = String(payload.action || "").toLowerCase();

        if(action==='auto-dispatch'||action==='pause-auto-queue'){
            if(!['Admin','WH3_TeamLeader'].includes(actor.role))return sendJson(res,403,{error:'เฉพาะ Admin / หัวหน้าคลังเท่านั้นที่ควบคุมการเรียกอัตโนมัติได้'});
            const reason=String(payload.reason||'').trim();
            if(!reason)return sendJson(res,422,{error:'กรุณาระบุเหตุผล'});
            if(action==='auto-dispatch'){
                if(typeof payload.enabled!=='boolean')return sendJson(res,422,{error:'enabled ต้องเป็น true หรือ false'});
                db.dock.autoDispatch={enabled:payload.enabled,updatedAt:nowIso(),updatedBy:actor.id,reason};
            }else{
                const entry=dockVehicleGroup.entryForHouse(db.dock.queue,payload.houseNumber);
                if(!entry)return sendJson(res,404,{error:'ไม่พบคิวรถ'});
                if(typeof payload.paused!=='boolean')return sendJson(res,422,{error:'paused ต้องเป็น true หรือ false'});
                Object.assign(entry,{autoDispatchPaused:payload.paused,pauseReason:reason});
            }
            db.dock.log=[...(db.dock.log||[]),{at:nowIso(),action,houseNumber:payload.houseNumber||'',by:actor.id,enabled:payload.enabled,paused:payload.paused,reason}].slice(-200);
            writeDb(db);
            return sendJson(res,200,{ok:true,...dockBoard(db)});
        }

        if (action === 'ensure-inbound') {
            try {
                const added = dockDisplay.ensureInboundBays(db);
                db.dock.log=[...db.dock.log||[],{at:nowIso(),action:'InboundBaysEnsured',added,by:actor.id}].slice(-200);
                writeDb(db);
                return sendJson(res,200,{ok:true,added,...dockBoard(db)});
            } catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        }

        if(action==='reconcile-vehicle-rounds'){
            if(payload.confirm!==true)return sendJson(res,422,{error:'ต้องยืนยันการรวมรถที่ถูกจัดซ้ำก่อนดำเนินการ'});
            const result=dockVehicleGroup.normalizeBays(db);
            if(result.merged)writeDb(db);
            return sendJson(res,200,{ok:true,...result,...dockBoard(db)});
        }

        if (action === "add") {
            const name = String(payload.name || "").trim() || `ท่า ${bays.length + 1}`;
            if (bays.some(bay => bay.name === name)) return sendJson(res, 409, { error: `มีช่องชื่อ "${name}" อยู่แล้ว` });
            const bay = {
                id: `D${Date.now().toString(36).toUpperCase().slice(-5)}`,
                name: name,
                zone: String(payload.zone || "A").trim().toUpperCase().slice(0, 4),
                status: "Available",
                note: String(payload.note || "").slice(0, 120)
            };
            bays.push(bay);
            db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "BayAdded", bayId: bay.id, by: payload.userId } ].slice(-200);
            writeDb(db);
            return sendJson(res, 200, { ok: true, bay: bay, ...dockBoard(db) });
        }

        if (action === "update") {
            const bay = dockFindBay(db, payload.bayId);
            if (!bay) return sendJson(res, 404, { error: "ไม่พบช่องเทียบท่า" });
            if (payload.name !== undefined) {
                const name = String(payload.name || "").trim();
                if (!name) return sendJson(res, 400, { error: "ชื่อช่องห้ามว่าง" });
                if (bays.some(item => item !== bay && item.name === name)) return sendJson(res, 409, { error: `มีช่องชื่อ "${name}" อยู่แล้ว` });
                bay.name = name;
            }
            if (payload.zone !== undefined) bay.zone = String(payload.zone || "").trim().toUpperCase().slice(0, 4);
            if (payload.note !== undefined) bay.note = String(payload.note || "").slice(0, 120);
            if (payload.status !== undefined) {
                const status = String(payload.status);
                if (status === "Closed" && bay.houseNumber) {
                    return sendJson(res, 409, { error: `${bay.name} มีรถเทียบอยู่ ปล่อยท่าก่อนจึงปิดใช้งานได้` });
                }
                bay.status = [ "Available", "Closed", "Reserved" ].includes(status) ? status : bay.status;
            }
            db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "BayUpdated", bayId: bay.id, by: payload.userId } ].slice(-200);
            writeDb(db);
            return sendJson(res, 200, { ok: true, bay: bay, ...dockBoard(db) });
        }

        if (action === "delete") {
            const bay = dockFindBay(db, payload.bayId);
            if (!bay) return sendJson(res, 404, { error: "ไม่พบช่องเทียบท่า" });
            if (bay.houseNumber) return sendJson(res, 409, { error: `${bay.name} มีรถเทียบอยู่ ลบไม่ได้` });
            if (bays.length <= 1) return sendJson(res, 409, { error: "ต้องเหลือช่องเทียบท่าอย่างน้อย 1 ช่อง" });
            db.dock.bays = bays.filter(item => item !== bay);
            db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "BayDeleted", bayId: bay.id, by: payload.userId } ].slice(-200);
            writeDb(db);
            return sendJson(res, 200, { ok: true, ...dockBoard(db) });
        }

        if (action === "reset") {
            const busy = bays.filter(bay => bay.houseNumber);
            if (busy.length) return sendJson(res, 409, { error: `ยังมีรถเทียบอยู่ ${busy.length} ท่า ปล่อยให้หมดก่อน` });
            const count = Math.max(1, Math.min(40, Number(payload.count || 8)));
            const zones = String(payload.zones || "A,B,C").split(",").map(z => z.trim().toUpperCase()).filter(Boolean);
            db.dock.bays = Array.from({ length: count }, (_, i) => ({
                id: `D${i + 1}`,
                name: `ท่า ${i + 1}`,
                zone: zones[Math.floor(i / Math.ceil(count / zones.length))] || zones[zones.length - 1] || "A",
                status: "Available",
                note: ""
            }));
            db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "BaysReset", count: count, by: payload.userId } ].slice(-200);
            writeDb(db);
            return sendJson(res, 200, { ok: true, ...dockBoard(db) });
        }

        return sendJson(res, 400, { error: "action ต้องเป็น add / update / delete / reset" });
    }
    if (req.method === "POST" && pathname === "/api/billing/remove-draft") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive", "Billing" ].includes(actor.role)) {
            return sendJson(res, 403, { error: "เฉพาะ Admin / ผู้บริหาร / Billing เท่านั้นที่ลบใบแจ้งหนี้ร่างได้" });
        }
        const id = String(payload.id || "");
        const bill = (db.billing || []).find(item => item.id === id);
        if (!bill) return sendJson(res, 404, { error: "ไม่พบใบแจ้งหนี้นี้" });
        if (bill.status && ![ "Draft", "Reviewed" ].includes(bill.status)) {
            return sendJson(res, 400, { error: "ลบได้เฉพาะใบแจ้งหนี้ที่ยังเป็นร่าง/รอตรวจ" });
        }
        db.billing = db.billing.filter(item => item.id !== id);
        // ปลดล็อกรายการงานบริการที่ผูกกับใบนี้ ให้กลับมาวางบิลใหม่ได้
        if (bill.source === "service") {
            for (const rec of db.serviceRecords || []) {
                if (rec.billed && bill.customerName && rec.customerName === bill.customerName) rec.billed = false;
            }
        }
        logActivity(db, { activityType: "BillingDraftRemoved", actor: actor.name || actor.id, detail: id });
        writeDb(db);
        return sendJson(res, 200, { ok: true, removed: id });
    }

    if (req.method === "POST" && pathname === "/api/admin/close-stale-jobs") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) {
            return sendJson(res, 403, { error: "เฉพาะ Admin / ผู้บริหาร เท่านั้นที่ปิดงานค้างได้" });
        }
        if (actor.role !== "Admin" && payload.supervisorConfirmed !== true) {
            return sendJson(res, 403, { error: "การยกเลิกงานต้องได้รับการยืนยันจากหัวหน้าก่อน ยกเว้น Admin" });
        }
        const days = Math.max(1, Number(payload.days || 7));
        const cutoff = Date.now() - days * 864e5;
        const openStatuses = new Set([ "Pending", "PickupStarted", "Assigned" ]);
        const closed = [];
        for (const job of db.jobs || []) {
            if (!openStatuses.has(job.status)) continue;
            const key = job.workDate || job.pickupDate || job.createdAt || "";
            const at = new Date(key).getTime();
            if (isNaN(at) || at >= cutoff) continue;
            job.status = "Cancelled";
            job.cancelReason = `ปิดอัตโนมัติ: ค้างเกิน ${days} วัน`;
            job.cancelledAt = nowIso();
            job.cancelledBy = actor.name || actor.id;
            job.redFlag = false;
            job.flightRiskStatus = "Cancelled";
            job.flightRiskAlertKey = "";
            job.updatedAt = nowIso();
            closed.push(job.houseNumber);
        }
        if (closed.length) {
            const closedSet = new Set(closed);
            db.alerts = (db.alerts || []).filter(alert => !closedSet.has(alert.houseNumber));
            logActivity(db, { activityType: "StaleJobsClosed", actor: actor.name || actor.id, detail: `${closed.length} ใบงาน (ค้างเกิน ${days} วัน)` });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, closed: closed.length, days, houseNumbers: closed.slice(0, 50) });
    }

    /* ══════════ งานบริการรายวัน / เตรียมวางบิล ══════════ */
    if (req.method === "POST" && pathname === "/api/service/rates") {
        const payload = await parseBody(req);
        if (payload.action === "save") {
            const role = String(payload.role || "");
            if (![ "Admin", "Executive", "Billing" ].includes(role)) {
                return sendJson(res, 403, { error: "เฉพาะ Admin / Executive / Billing แก้ตารางเรทได้" });
            }
            const rates = serviceRates(db);
            for (const key of Object.keys(SERVICE_RATE_DEFAULTS)) {
                if (payload.rates && payload.rates[key] !== undefined && payload.rates[key] !== "") {
                    const value = Number(payload.rates[key]);
                    if (!isFinite(value) || value < 0) return sendJson(res, 400, { error: `เรท ${key} ไม่ถูกต้อง` });
                    rates[key] = value;
                }
            }
            logActivity(db, { activityType: "ServiceRatesUpdated", actor: payload.actor || "", detail: JSON.stringify(rates) });
            writeDb(db);
            return sendJson(res, 200, { ok: true, rates });
        }
        return sendJson(res, 200, { ok: true, rates: serviceRates(db), types: SERVICE_TYPES });
    }

    if (req.method === "POST" && pathname === "/api/service/record") {
        const payload = await parseBody(req);
        const type = String(payload.type || "");
        if (!SERVICE_TYPES[type]) return sendJson(res, 400, { error: "ประเภทงานไม่ถูกต้อง" });
        const date = String(payload.date || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(res, 400, { error: "ต้องระบุวันที่ (YYYY-MM-DD)" });

        const houseNumber = String(payload.houseNumber || "").trim();
        const job = houseNumber ? findJob(db, houseNumber) : null;
        const rec = {
            id: `SVC-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
            type, date,
            houseNumber,
            mawbNumber: String(payload.mawbNumber || job?.mawbNumber || "").trim(),
            customerName: String(payload.customerName || job?.customerName || "").trim(),
            destination: String(payload.destination || job?.destAirport || job?.destination || "").trim(),
            packageType: String(payload.packageType || "").trim(),
            station: String(payload.station || "").trim().toUpperCase(),
            palletSize: String(payload.palletSize || "").trim(),
            unit: String(payload.unit || "").trim(),
            qty: Number(payload.qty || 0),
            weightKg: Number(payload.weightKg || 0),
            openQty: Number(payload.openQty || 0),
            strapQty: Number(payload.strapQty || 0),
            wrapQty: Number(payload.wrapQty || 0),
            cableQty: Number(payload.cableQty || 0),
            note: String(payload.note || "").trim(),
            createdBy: String(payload.actor || payload.createdBy || "").trim(),
            createdAt: nowIso(),
            billed: false
        };
        if (type === "load" && ![ "BFS", "TG", "INTER" ].includes(rec.station)) {
            return sendJson(res, 400, { error: "งานโหลดต้องเลือกสถานี BFS / TG / INTER" });
        }
        if (type === "stock" && ![ "120*100", "120*80" ].includes(rec.palletSize)) {
            return sendJson(res, 400, { error: "พาเลทค้างคลังต้องเลือกขนาด 120*100 หรือ 120*80" });
        }
        const ratesNow = serviceRates(db);
        rec.amount = Math.round(serviceAmount(ratesNow, rec) * 100) / 100;
        rec.rateSnapshot = { ...ratesNow };
        const normalized = serviceNormalize(db, rec);
        if (!normalized.amount) return sendJson(res, 400, { error: "ยอดเงินเป็น 0 — ตรวจจำนวนที่กรอกอีกครั้ง" });
        db.serviceRecords.push(rec);
        logActivity(db, { houseNumber, activityType: "ServiceRecorded", actor: rec.createdBy, detail: `${SERVICE_TYPES[type]} ${normalized.amount} บาท` });
        writeDb(db);
        return sendJson(res, 200, { ok: true, record: normalized });
    }

    if (req.method === "POST" && pathname === "/api/service/list") {
        const payload = await parseBody(req);
        const rows = serviceFiltered(db, payload);
        return sendJson(res, 200, {
            ok: true,
            rates: serviceRates(db),
            records: rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))),
            summary: serviceSummary(rows)
        });
    }

    if (req.method === "POST" && pathname === "/api/service/remove") {
        const payload = await parseBody(req);
        const id = String(payload.id || "");
        const index = (db.serviceRecords || []).findIndex(rec => rec.id === id);
        if (index < 0) return sendJson(res, 404, { error: "ไม่พบรายการนี้" });
        const [ removed ] = db.serviceRecords.splice(index, 1);
        logActivity(db, { houseNumber: removed.houseNumber || "", activityType: "ServiceRemoved", actor: payload.actor || "", detail: removed.id });
        writeDb(db);
        return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/service/to-billing") {
        const payload = await parseBody(req);
        const role = String(payload.role || "");
        if (![ "Admin", "Executive", "Billing" ].includes(role)) {
            return sendJson(res, 403, { error: "เฉพาะ Admin / Executive / Billing ออกใบแจ้งหนี้ได้" });
        }
        const rows = serviceFiltered(db, payload).filter(rec => !rec.billed);
        if (!rows.length) return sendJson(res, 400, { error: "ไม่มีรายการที่ยังไม่ได้วางบิลในช่วงนี้" });
        const summary = serviceSummary(rows);
        const created = [];
        db.billing ||= [];
        for (const group of summary.byCustomer) {
            const bill = {
                id: `INV-${(new Date).getFullYear()}-${String(db.billing.length + 1).padStart(4, "0")}`,
                customerName: group.customerName,
                amount: group.total,
                period: `${payload.from || ""} ถึง ${payload.to || ""}`,
                detail: `เปิดตรวจ ${group.inspect} / Wrapping ${group.wrapping} / พาเลท ${group.stock} / โหลด ${group.load}`,
                source: "service",
                status: "Draft",
                createdAt: nowIso()
            };
            db.billing.push(bill);
            created.push(bill);
        }
        const ids = new Set(rows.map(r => r.id));
        for (const rec of db.serviceRecords) if (ids.has(rec.id)) rec.billed = true;
        logActivity(db, { activityType: "ServiceBilled", actor: payload.actor || "", detail: `${created.length} ใบ / ${summary.total} บาท` });
        writeDb(db);
        return sendJson(res, 200, { ok: true, bills: created, summary });
    }

    if (req.method === 'GET' && pathname === '/api/dock/display') {
        res.setHeader('Cache-Control','no-store');
        try {
            const query=new URL(req.url,`http://localhost:${PORT}`).searchParams;
            dockNormalizeQueue(db);
            return sendJson(res,200,dockDisplay.board(db,sessionUser(db,req),query.get('scope')||'live'));
        } catch(error){return sendJson(res,error.statusCode||500,{error:error.message});}
    }
    if (req.method === "GET" && pathname === "/api/dock/board") {
        return sendJson(res, 200, { ok: true, ...dockBoard(db) });
    }
    if (req.method === "POST" && pathname === "/api/dock/set-plate") {
        const payload = await parseBody(req);
        try {
            dockNormalizeQueue(db);
            const actor = sessionUser(db, req), at = nowIso();
            const result = dockSetPlate.setPlate(db, { actor, houseNumber: payload.houseNumber, vehiclePlate: payload.vehiclePlate, at });
            for (const houseNumber of result.houses) logActivity(db, { userId: actor.id, houseNumber, activityType: "VehiclePlateSet", vehiclePlate: result.vehiclePlate });
            writeDb(db); // also runs the automatic bay call
            return sendJson(res, 200, { ok: true, ...result, ...dockBoard(db) });
        } catch (error) { return sendJson(res, Number(error.statusCode) || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === "POST" && pathname === "/api/dock/queue") {
        const payload = await parseBody(req);
        const houseNumber = String(payload.houseNumber || "").trim();
        if (!houseNumber) return sendJson(res, 400, { error: "กรุณาระบุเลข House" });
        const job = findJob(db, houseNumber);
        dockNormalizeQueue(db);
        const roundJobs=dockVehicleGroup.jobs(db,job),roundHouses=roundJobs.length?roundJobs.map(item=>item.houseNumber):[houseNumber];
        if (db.dock.queue.some(item => roundHouses.some(house=>dockVehicleGroup.contains(item,house)))) {
            return sendJson(res, 409, { error: `รถคันนี้อยู่ในคิว Dock แล้ว` });
        }
        if (dockBayList(db).some(bay => roundHouses.some(house=>dockVehicleGroup.contains(bay,house)))) {
            return sendJson(res, 409, { error: `รถคันนี้กำลังเทียบท่าอยู่แล้ว` });
        }
        // SRS 4.2.1: an inbound truck joins the dock queue only after the release
        // document (permit) photo is in for every House on it.
        const missingPermit = (roundJobs.length ? roundJobs : job ? [ job ] : []).filter(item => item.shipmentSource !== "CustomerDirect" && !item.releaseDocumentReceivedAt && !item.heldOnTruck);
        if (payload.queueType !== "Outbound" && missingPermit.length) {
            return sendJson(res, 409, { error: `ยังไม่มีใบตรวจปล่อย (Permit): ${missingPermit.map(item => item.houseNumber).join(", ")} · อัปโหลดใบตรวจปล่อยก่อนเข้าคิว Dock` });
        }
        const entry = {
            id: `DQ-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
            houseNumber: houseNumber,
            houseNumbers: roundHouses,
            customerName: job ? job.customerName : payload.customerName || "",
            pieceCount: job ? job.pieceCount : payload.pieceCount || "",
            vehiclePlate: payload.vehiclePlate || (job ? job.vehiclePlate : "") || "",
            driverName: payload.driverName || (job ? job.driverName : "") || "",
            etaAt: payload.etaAt || "",
            arrivedAt: payload.arrived ? nowIso() : "",
            note: payload.note || "",
            createdBy: payload.userId || "",
            createdAt: nowIso()
        };
        db.dock.queue.push(entry);
        dockDisplay.ensureTickets(db);
        db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "Queued", houseNumber: houseNumber, by: payload.userId || "" } ].slice(-200);
        logActivity(db, { houseNumber: houseNumber, activityType: "DockQueued", vehiclePlate: entry.vehiclePlate });
        writeDb(db);
        return sendJson(res, 200, { ok: true, entry: entry, ...dockBoard(db) });
    }
    if (req.method === "POST" && pathname === "/api/dock/assign") {
        const payload = await parseBody(req);
        const houseNumber = String(payload.houseNumber || "").trim();
        if (!houseNumber) return sendJson(res, 400, { error: "กรุณาระบุเลข House" });
        dockNormalizeQueue(db);
        const job = findJob(db, houseNumber);
        const entry = dockVehicleGroup.entryForHouse(db.dock.queue,houseNumber);
        const roundJobs=entry?dockVehicleGroup.forHouses(db,dockVehicleGroup.houses(entry)):dockVehicleGroup.jobs(db,job);
        const roundHouses=roundJobs.length?roundJobs.map(item=>item.houseNumber):[houseNumber];
        const existingBay=dockBayList(db).find(item=>roundHouses.some(house=>dockVehicleGroup.contains(item,house))&&item.status==='Occupied');
        let bay = payload.bayId ? dockFindBay(db, payload.bayId) : dockSuggestBay(db, job);
        if(existingBay)bay=existingBay;
        if (!bay) return sendJson(res, 409, { error: "ไม่มีช่องเทียบท่าว่างในขณะนี้" });
        if (bay.status === "Closed") return sendJson(res, 409, { error: `${bay.name} ปิดใช้งานอยู่` });
        if (bay.houseNumber && !roundHouses.some(house=>dockVehicleGroup.contains(bay,house))) {
            return sendJson(res, 409, { error: `${bay.name} ถูกใช้โดย House ${bay.houseNumber}` });
        }
        const vehiclePlate=payload.vehiclePlate||existingBay?.vehiclePlate||entry?.vehiclePlate||job?.vehiclePlate||'';
        try{dockVehicleGroup.assertVehicleAvailable(db,vehiclePlate,bay.id);}catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        if (!existingBay) {
            try {dockPlanning.assignment(db,job,entry||{},bay);} catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        }
        dockDisplay.ensureTickets(db);
        const assignedAt=existingBay?.assignedAt||nowIso();
        Object.assign(bay, {
            queueNumber: existingBay?.queueNumber || entry?.queueNumber || null,
            queueType: dockPlanning.kind(job,entry||{}),
            status: "Occupied",
            houseNumber: roundHouses[0],
            houseNumbers: roundHouses,
            vehiclePlate,
            driverName: payload.driverName || existingBay?.driverName || (entry ? entry.driverName : "") || "",
            assignedAt,
            assignedBy: existingBay?.assignedBy || payload.userId || "",
            expectedMinutes: Number(payload.expectedMinutes || (meetingPolicy.active(db,[job]) ? db.meetingSafety.queueMinutes : 30))
        });
        db.dock.queue = db.dock.queue.filter(item => !roundHouses.some(house=>dockVehicleGroup.contains(item,house)));
        for(const item of roundJobs){
            item.dockBayId = bay.id;
            item.dockBayName = bay.name;
            item.dockAssignedAt = bay.assignedAt;
            item.updatedAt = nowIso();
        }
        db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: "Assigned", houseNumber: houseNumber, bayId: bay.id, by: payload.userId || "" } ].slice(-200);
        logActivity(db, { houseNumber: houseNumber, activityType: "DockAssigned", dockBay: bay.name });
        await createAlert(db, `จัดช่องเทียบท่า ${bay.name} ให้รถ 1 คัน (${roundHouses.length} House)`, "info");
        writeDb(db);
        return sendJson(res, 200, { ok: true, bay: bay, ...dockBoard(db) });
    }
    if (req.method === "POST" && pathname === "/api/dock/release") {
        await refreshDbIfSharedStateChanged(); db=readDb();
        const actor=requireSessionRole(db,req,['Admin','WH3_TeamLeader','Team_Transport']);
        if(!actor)return sendJson(res,403,{error:'ไม่มีสิทธิ์คืน Dock'});
        const payload = await parseBody(req);
        const bay = payload.bayId ? dockFindBay(db, payload.bayId)
            : dockBayList(db).find(item => dockVehicleGroup.contains(item,String(payload.houseNumber || "").trim()));
        if (!bay) return sendJson(res, 404, { error: "ไม่พบช่องเทียบท่า" });
        try{warehouseInbound.assertRelease(db,bay,payload);}catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        payload.userId=actor.id;
        const houseNumbers=dockVehicleGroup.houses(bay),houseNumber=houseNumbers[0]||"";
        for(const job of dockVehicleGroup.forHouses(db,houseNumbers)) {
            job.dockReleasedAt = nowIso();
            job.dockBayId = "";
            job.updatedAt = nowIso();
        }
        Object.assign(bay, {
            status: payload.close ? "Closed" : "Available",
            houseNumber: "",
            houseNumbers: [],
            vehiclePlate: "",
            driverName: "",
            assignedAt: "",
            queueNumber: null,
            queueType: "",
            assignedBy: "",
            note: payload.note || bay.note || ""
        });
        db.dock.log = [ ...db.dock.log || [], { at: nowIso(), action: payload.close ? "Closed" : "Released", houseNumber: houseNumber, bayId: bay.id, by: payload.userId || "" } ].slice(-200);
        if (houseNumber) logActivity(db, { houseNumber: houseNumber, activityType: "DockReleased", dockBay: bay.name });
        writeDb(db);
        return sendJson(res, 200, { ok: true, bay: bay, ...dockBoard(db) });
    }
    if(req.method==='POST'&&pathname==='/api/driver/dock-round-event'){
        await refreshDbIfSharedStateChanged();db=readDb();
        try{
            const p=await parseBody(req),actor=sessionUser(db,req);
            const round=driverDockEvents.prepareRound(db,actor,p);
            const proof=p.event==='unload-complete'?driverDockEvents.unloadEvidence(p):[];
            if(proof.length)requireLivePhotos(db,round.plans.map(plan=>plan.job),{...p,userId:actor.id},[[proof,'รูปยืนยันลงสินค้าเสร็จ',30]]);
            const records=[];
            for(const plan of round.plans){
                const files=!plan.replayed?proof.map(file=>saveBase64File(db,{houseNumber:plan.job.houseNumber,fileType:'WH3UnloadEvidence',base64:file.base64,mimeType:file.mimeType})):[];
                records.push(driverDockEvents.apply(plan,files));
                if(!plan.replayed)logActivity(db,{houseNumber:plan.job.houseNumber,userId:actor.id,activityType:'DriverDock:'+p.event,dockBay:plan.bay.id,simulation:plan.record.simulation,endTime:plan.record.at});
            }
            const autoReleased=p.event==='unload-complete'&&round.plans.some(plan=>!plan.replayed)?autoReleaseDockAfterUnload(db,round.bay.id):null;
            if(round.plans.some(plan=>!plan.replayed))writeDb(db);
            return sendJson(res,200,{ok:true,houseNumbers:round.houseNumbers,records,progress:driverDock.progress(round.plans[0].job,round.bay),autoReleased});
        }catch(error){return sendJson(res,error.statusCode||422,{error:error.message});}
    }
    if(req.method==='POST'&&pathname==='/api/driver/dock-event'){
        await refreshDbIfSharedStateChanged();db=readDb();
        try{
            const p=await parseBody(req),actor=sessionUser(db,req);
            const plan=driverDockEvents.prepare(db,actor,p);
            if(plan.replayed)return sendJson(res,200,{ok:true,replayed:true,record:plan.record,progress:plan.progress});
            const proof=p.event==='unload-complete'?driverDockEvents.unloadEvidence(p):[];
            if(proof.length)requireLivePhotos(db,[plan.job],{...p,userId:actor.id},[[proof,'รูปยืนยันลงสินค้าเสร็จ',30]]);
            const files=proof.map(file=>saveBase64File(db,{houseNumber:plan.job.houseNumber,fileType:'WH3UnloadEvidence',base64:file.base64,mimeType:file.mimeType}));
            const record=driverDockEvents.apply(plan,files);
            logActivity(db,{houseNumber:plan.job.houseNumber,userId:actor.id,activityType:'DriverDock:'+record.event,dockBay:record.bayId,simulation:record.simulation,endTime:record.at});
            const autoReleased=record.event==='unload-complete'?autoReleaseDockAfterUnload(db,plan.bay.id):null;
            writeDb(db);
            return sendJson(res,200,{ok:true,record,progress:driverDock.progress(plan.job,plan.bay),autoReleased});
        }catch(error){return sendJson(res,error.statusCode||422,{error:error.message});}
    }
    if (req.method === "GET" && pathname === "/api/dock/my") {
        const url = new URL(req.url, `http://localhost:${PORT}`);
        const house = String(url.searchParams.get("houseNumber") || "").trim();
        const plate = String(url.searchParams.get("vehiclePlate") || "").trim();
        const board = dockBoard(db);
        const actor = sessionUser(db,req);
        const allowed = actor?.role==='Driver'?new Set(db.jobs.filter(job=>job.driverId===actor.id).map(job=>job.houseNumber)):null;
        if(allowed&&house&&!allowed.has(house))return sendJson(res,403,{error:'ดู Dock ได้เฉพาะงานที่มอบหมายให้คุณ'});
        const {bay,queue:queued}=driverDock.lookup(board,house,plate,allowed);
        const progressHouse=bay&&(house&&dockVehicleGroup.contains(bay,house)?house:bay.houseNumber);
        const progressJob=progressHouse?findJob(db,progressHouse):null;
        const progress=bay&&progressJob?driverDock.progress(progressJob,bay):null;
        if(progress)progress.events=progress.events.map(e=>({...e,evidence:(db.attachments||[]).filter(f=>f.houseNumber===progressHouse&&e.evidenceFileIds?.includes(f.fileId)).map(f=>({fileId:f.fileId,url:f.url}))}));
        return sendJson(res, 200, {
            ok: true,
            bay: bay,
            progress,
            receiptConfirmedAt: progressJob?.inboundReceipt?.confirmedAt||null,
            queue: queued,
            ahead: queued ? queued.queueAhead ?? Math.max(0, queued.position - 1) : 0,
            estimatedWaitMinutes: queued?.estimatedWaitMinutes ?? null,
            summary: board.summary
        });
    }
    if (req.method === "GET" && pathname === "/api/flight-risks") {
        if (refreshFlightSla(db)) writeDb(db);
        const dashboard = buildDashboard(db);
        return sendJson(res, 200, {
            risks: dashboard.flightRiskJobs,
            summary: dashboard.metrics.flightRiskSummary
        });
    }
    if (req.method === "POST" && pathname === "/api/integrations/flight-risk") {
        const payload = await parseBody(req);
        const configuredKey = process.env.N8N_WEBHOOK_KEY || "";
        const receivedKey = String(req.headers["x-webhook-key"] || payload.webhookKey || "");
        if (!configuredKey) return sendJson(res, 503, {
            error: "N8N_WEBHOOK_KEY is not set on the server"
        });
        if (receivedKey !== configuredKey) return sendJson(res, 401, {
            error: "Invalid webhook key"
        });
        refreshFlightSla(db);
        db.integrations ||= {};
        db.integrations.flightRisk = {
            lastEvaluatedAt: nowIso(),
            requestedBy: payload.requestedBy || "n8n"
        };
        writeDb(db);
        const dashboard = buildDashboard(db);
        return sendJson(res, 200, {
            ok: true,
            summary: dashboard.metrics.flightRiskSummary,
            risks: dashboard.flightRiskJobs
        });
    }
    if (req.method === "POST" && pathname === "/api/integrations/n8n-email") {
        const payload = await parseBody(req);
        const configuredKey = process.env.N8N_WEBHOOK_KEY || "";
        const receivedKey = String(req.headers["x-webhook-key"] || payload.webhookKey || "");
        if (!configuredKey) return sendJson(res, 503, {
            error: "N8N_WEBHOOK_KEY is not set on the server"
        });
        if (receivedKey !== configuredKey) return sendJson(res, 401, {
            error: "Invalid webhook key"
        });
        const incoming = Array.isArray(payload.attachments) ? payload.attachments : [];
        // Scheduled rounds (SRS 3.2): hold files until the round time.
        if (!importSchedule.isDue(db, nowIso())) {
            const waiting = importSchedule.enqueue(db, incoming, payload, nowIso());
            writeDb(db);
            return sendJson(res, 200, { ok: true, queued: incoming.length, waitingFiles: waiting, nextRunAt: importSchedule.status(db, nowIso()).nextRunAt });
        }
        const attachments = [ ...importSchedule.drain(db, nowIso()), ...incoming ];
        const summary = await processEmailAttachments(db, attachments, payload);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            imported: summary.imported,
            newJobs: summary.newJobs,
            changedJobs: summary.changedJobs,
            skippedOldRows: summary.skippedOldRows,
            skipped: summary.skipped,
            errors: summary.errors,
            files: summary.files
        });
    }
    if (req.method === "POST" && pathname === "/api/integrations/run-import") {
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์สั่งนำเข้าข้อมูล" });
        const summary = await processImportFeedDirectory();
        return sendJson(res, 200, {
            ok: true,
            summary: summary,
            dashboard: buildDashboard(readDb())
        });
    }
    if (req.method === "GET" && pathname === "/api/admin/print-cargo") {
        const urlObj = new URL(req.url, `http://${req.headers.host}`);
        const houseNumber = urlObj.searchParams.get("houseNumber");
        const job = findJob(db, houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!job.csConfirmed) return sendJson(res, 409, {
            error: `งาน ${job.houseNumber} ยังไม่ผ่านการยืนยันจาก CS — พิมพ์ใบ Cargo ไม่ได้`
        });
        let items = [];
        if (Array.isArray(job.pickupItems)) {
            items = job.pickupItems;
        } else if (job.pickupItems) {
            items = normalizePickupItems(job.pickupItems);
        } else {
            items = [ {
                houseNumber: job.houseNumber,
                dest: job.destAirport || job.destination,
                invoiceNo: job.invoiceNo,
                carton: Object.entries(job.packageCounts || {}).filter(([, n]) => Number(n) > 0).map(([u, n]) => `${n} ${u}`).join(" / ") || job.pieceCount,
                booking: job.booking
            } ];
        }
        const html = generateCargoFormHtml(job, items);
        res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8"
        });
        res.end(html);
        return;
    }
    if (req.method === "POST" && pathname === "/api/transport/emergency-job") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เพิ่มงานด่วน" });
        payload.userId = actor.id;
        const houseNumber = String(payload.houseNumber || "").trim().toUpperCase();
        if (!houseNumber) return sendJson(res, 400, { error: "กรุณากรอกเลข House" });
        const existing = findJob(db, houseNumber);
        if (existing && !payload.confirmEdit) {
            return sendJson(res, 200, { ok: false, duplicate: true, job: normalizeJob(existing) });
        }
        if (existing?.cargoIssuedAt) {
            return sendJson(res, 409, { error: `งาน ${houseNumber} ออกใบ Cargo แล้ว กรุณาแก้ไขผ่านผู้ดูแลระบบ` });
        }
        const editing = Boolean(existing);
        const job = upsertJob(db, {
            ...payload,
            houseNumber: houseNumber,
            source: "TransportEmergencyManual",
            planSource: "ManualExtra",
            manualExtra: true,
            afterFinalRound: true,
            evidenceChannel: "Transport manual entry",
            evidenceNote: payload.note || "งานด่วนที่เพิ่มโดย Transport"
        });
        job.urgent = true;
        job.urgentCode = String(payload.urgentCode || "").toUpperCase();
        job.updatedAt = nowIso();
        csDispatch.passOpened(job, actor, job.updatedAt);
        await createAlert(db, `${editing ? "แก้ไข" : "เพิ่ม"}งานด่วน${job.csConfirmed ? "พร้อมออกใบ Cargo" : "รอยืนยัน (เคยถูกปฏิเสธ)"}: ${job.houseNumber}`, "warning");
        writeDb(db);
        return sendJson(res, 200, { ok: true, editing: editing, job: normalizeJob(job), ...mutationDashboard(req, db) });
    }
    if (req.method === "POST" && pathname === "/api/admin/job") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เปิดใบงาน" });
        payload.userId = actor.id;
        try { adminCancel.refuseCancelled([ findJob(db, payload.houseNumber) ]); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        try { Object.assign(payload, csDispatch.assignment(db, payload)); }
        catch (error) { return sendJson(res, 400, { error: error.message }); }
        payload.planSource ||= payload.sourceChannel || "ManualExtra";
        payload.evidenceChannel ||= payload.sourceChannel || "Line/Email";
        payload.manualExtra = payload.planSource !== "LoadPlan";
        const job = upsertJob(db, payload);
        job.updatedAt = nowIso();
        const passed = csDispatch.passOpened(job, actor, job.updatedAt);
        if (passed && !csDispatch.hasTruck(job)) {
            if (!startAtWh3.enabled(db)) await createAlert(db, `งานใหม่รอเลือกคนขับ: ${job.houseNumber} (${job.customerName || "-"})`, "info");
            writeDb(db);
            return sendJson(res, 200, { ok: true, job: normalizeJob(job), ...mutationDashboard(req, db) });
        }
        if (!job.csConfirmed) {
            await createAlert(db, `งานใหม่รอ CS ยืนยัน: ${job.houseNumber} (${job.customerName || "-"})`, "warning");
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                pendingCs: true,
                job: normalizeJob(job),
                ...mutationDashboard(req, db)
            });
        }
        job.cargoIssuedAt = job.cargoIssuedAt || nowIso();
        await createAlert(db, `Job opened and cargo form ready: ${job.houseNumber} / ${job.flightNo}`, "info");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "GET" && pathname === "/api/admin/open-rounds") {
        const actor = requireSessionRole(db, req, ["Admin", "Executive", "Team_Transport"]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูรอบรถ" });
        const driverId = String(new URL(req.url, "http://localhost").searchParams.get("driverId") || "");
        // Unfinished rounds: onRoad ones can take a joining House; all of them can have a next trip.
        return sendJson(res, 200, { ok: true, rounds: driverId ? cargoIssuePlan.unfinishedRoundsFor(db, driverId) : [] });
    }
    if (req.method === "POST" && ["/api/admin/cargo-issue-plan", "/api/admin/cargo-issue-plan/preview"].includes(pathname)) {
        const actor = requireSessionRole(db, req, ["Admin", "Executive", "Team_Transport"]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เปิดใบงานแบบกลุ่ม" });
        const payload = await parseBody(req);
        const preview = pathname.endsWith("/preview");
        let result;
        try { startAtWh3.assertPickupOpen(db); result = cargoIssuePlan.apply(db, payload, actor.id, { preview }); }
        catch (error) { return sendJson(res, 409, { error: error.message }); }
        if (!preview && !result.replayed) {
            for (const job of result.jobs) logActivity(db, { userId: actor.id, houseNumber: job.houseNumber, activityType: "CargoIssued", driverId: job.driverId, vehiclePlate: job.vehiclePlate, requestId: payload.requestId });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, ...result, jobs: result.jobs.map(normalizeJob), ...preview ? {} : { ...mutationDashboard(req, db) } });
    }
    if (req.method === "POST" && pathname === "/api/admin/job-batch") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เปิดใบงานแบบกลุ่ม" });
        payload.userId = actor.id;
        try { Object.assign(payload, csDispatch.assignment(db, payload)); }
        catch (error) { return sendJson(res, 400, { error: error.message }); }
        payload.planSource ||= payload.sourceChannel || "ManualExtra";
        payload.evidenceChannel ||= payload.sourceChannel || "Line/Email";
        payload.manualExtra = payload.planSource !== "LoadPlan";
        const rows = normalizePickupItems(payload.pickupItems || "");
        let rowDrivers;
        try { rowDrivers = csDispatch.rowAssignments(db, payload, rows); }
        catch (error) { return sendJson(res, 400, { error: error.message }); }
        try { adminCancel.refuseCancelled((rows.length ? rows : [ payload ]).map(row => findJob(db, row.houseNumber))); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        const batchId = payload.batchId || `BATCH-${Date.now()}`;
        const workRows = rows.length ? rows : [ {
            houseNumber: payload.houseNumber,
            dest: payload.destAirport || "",
            destination: payload.destAirport || "",
            carton: payload.pieceCount || "",
            route: payload.destination || payload.routeType || "WH3",
            pickupDate: payload.pickupDate || "",
            booking: payload.booking || "",
            invoiceNo: payload.invoiceNo || "",
            contact: payload.contact || payload.contactPerson || "",
            tel: payload.tel || payload.pickupPhone || ""
        } ];
        const issuedAt = nowIso();
        const jobs = workRows.filter(row => row.houseNumber).map(row => {
            const rowDriver = rowDrivers.get(String(row.driverId || "").trim());
            const job = upsertJob(db, {
                ...payload,
                ...(rowDriver || {}),
                batchId: rowDriver ? `${batchId}-${rowDriver.driverId}` : batchId,
                houseNumber: row.houseNumber,
                pickupDate: row.pickupDate || payload.pickupDate,
                pieceCount: row.carton || payload.pieceCount,
                pickupItems: `${row.houseNumber},${row.dest || row.destination || payload.destAirport || ""},${row.carton || payload.pieceCount || ""},${row.pickupDate || payload.pickupDate || ""},${row.route || row.routeType || payload.destination || payload.routeType || "WH3"},${row.booking || row.bookingNo || payload.booking || ""},${row.invoiceNo || payload.invoiceNo || ""},${row.contact || payload.contact || payload.contactPerson || ""},${row.tel || payload.tel || payload.pickupPhone || ""}`,
                destAirport: row.dest || row.destination || payload.destAirport || "",
                destination: row.route || row.routeType || payload.destination || "WH3",
                routeType: row.route || row.routeType || payload.routeType || "WH3",
                booking: row.booking || row.bookingNo || payload.booking || "",
                invoiceNo: row.invoiceNo || payload.invoiceNo || ""
            });
            const passed = csDispatch.passOpened(job, actor, issuedAt);
            if (job.csConfirmed && (!passed || csDispatch.hasTruck(job))) job.cargoIssuedAt = job.cargoIssuedAt || issuedAt;
            job.updatedAt = issuedAt;
            return job;
        });
        const pendingCsJobs = jobs.filter(job => !job.csConfirmed);
        if (pendingCsJobs.length) {
            await createAlert(db, `งานใหม่ ${pendingCsJobs.length} ใบ รอ CS ยืนยันก่อนออกใบ Cargo`, "warning");
        }
        const issuedJobs = jobs.filter(job => job.csConfirmed && job.cargoIssuedAt);
        const noTruckJobs = jobs.length - pendingCsJobs.length - issuedJobs.length;
        if (noTruckJobs && !startAtWh3.enabled(db)) await createAlert(db, `งานใหม่ ${noTruckJobs} ใบ รอเลือกคนขับ`, "info");
        if (issuedJobs.length) {
            await createAlert(db, `Batch assigned and cargo forms ready: ${issuedJobs.length} jobs / ${[ payload.driverName || payload.driverId, ...[ ...rowDrivers.values() ].map(d => d.driverName) ].filter(Boolean).join(", ") || "-"}`, "info");
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            pendingCs: pendingCsJobs.length > 0,
            pendingCsHouses: pendingCsJobs.map(j => j.houseNumber),
            jobs: jobs.map(normalizeJob),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/issue-cargo") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ออกใบ Cargo" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { adminCancel.refuseCancelled([ job ]); startAtWh3.assertPickupOpen(db, job); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!job.csConfirmed) return sendJson(res, 409, {
            error: `งาน ${job.houseNumber} ยังไม่ผ่านการยืนยันจาก CS — กรุณาให้ CS Confirm ก่อนออกใบ Cargo`
        });
        job.cargoIssuedAt = nowIso();
        job.adminPrepared = true;
        job.cargoFormMode = "AdminPrepared";
        job.updatedAt = nowIso();
        await createAlert(db, `Cargo form issued: ${job.houseNumber}`, "info");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/import-flight") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์นำเข้าไฟล์เที่ยวบิน" });
        payload.userId = actor.id;
        const rows = parseCsvRows(payload.csvText);
        const imported = [];
        const headers = rows[0]?.map(header => String(header || "").trim()) || [];
        const headerKey = key => String(key || "").toLowerCase().replace(/[\s_-]+/g, "");
        const hasHeader = headers.some(header => headerKey(header) === "housenumber");
        const rowValue = (row, names, fallbackIndex) => {
            for (const name of names) {
                const index = headers.findIndex(header => headerKey(header) === headerKey(name));
                if (index >= 0 && row[index] !== undefined && String(row[index]).trim() !== "") return String(row[index]).trim();
            }
            return row[fallbackIndex] !== undefined ? String(row[fallbackIndex]).trim() : "";
        };
        for (const row of rows) {
            if (hasHeader && row === rows[0]) continue;
            if (row[0]?.toLowerCase() === "house_number") continue;
            const houseNumber = rowValue(row, [ "house_number", "houseNumber", "hawb" ], 0);
            const customerId = rowValue(row, [ "customer_id", "customerId" ], 1);
            const flightNo = rowValue(row, [ "flight_no", "flightNo" ], 2);
            const flightTime = rowValue(row, [ "flight_time", "flightTime" ], 3);
            const productType = rowValue(row, [ "product_type", "productType" ], 4);
            const routeType = rowValue(row, [ "route_type", "routeType", "route" ], 5);
            const amount = rowValue(row, [ "amount", "carton", "qty", "piece_count" ], 6);
            const dest = rowValue(row, [ "dest", "destination_city", "dest_city" ], 7);
            const booking = rowValue(row, [ "booking", "booking_no", "bookingNo", "bk" ], 8);
            const invoiceNo = rowValue(row, [ "invoice_no", "invoiceNo", "invoice", "inv" ], 9);
            const contact = rowValue(row, [ "contact", "contact_person", "contactPerson" ], 10);
            const tel = rowValue(row, [ "tel", "phone", "telephone", "mobile" ], 11);
            if (!houseNumber) continue;
            imported.push(upsertJob(db, {
                houseNumber: houseNumber,
                customerId: customerId,
                flightNo: flightNo,
                flightTime: flightTime ? new Date(flightTime).toISOString() : addHoursIso(8),
                productType: productType,
                routeType: routeType,
                destination: routeType || "WH3",
                destAirport: dest,
                amount: amount,
                pieceCount: amount,
                booking: booking,
                invoiceNo: invoiceNo,
                contactPerson: contact,
                pickupPhone: tel,
                pickupItems: `${houseNumber},${dest},${amount},${flightTime ? new Date(flightTime).toISOString().slice(0, 10) : ""},${routeType || "WH3"},${booking},${invoiceNo},${contact},${tel}`
            }));
        }
        await createAlert(db, `Imported ${imported.length} jobs from flight feed`, "info");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            imported: imported.length,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "GET" && pathname === "/api/import/consol-plan") {
        const actor = requireSessionRole(db, req, [ "CS", "Team_Transport", "Admin", "Executive" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูแผน Consol" });
        return sendJson(res, 200, { ok: true, plan: db.consolPlan || null });
    }
    if (req.method === "POST" && pathname === "/api/import/file-change-accept") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "CS", "Team_Transport", "Admin", "Executive" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันการเปลี่ยนจากไฟล์" });
        try {
            const review = importWatch.acceptReview(db, { actor, houseNumber: String(payload.houseNumber || ""), at: nowIso() });
            logActivity(db, { houseNumber: payload.houseNumber, userId: actor.id, activityType: "FileChangeAccepted", detail: JSON.stringify(review.changes || []) });
            writeDb(db);
            return sendJson(res, 200, { ok: true, review });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/admin/import-xlsx") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์นำเข้าไฟล์" });
        payload.userId = actor.id;
        if (!payload.fileBase64) return sendJson(res, 400, {
            error: "fileBase64 required"
        });
        let rows, fileHash;
        try {
            const clean = String(payload.fileBase64).includes(",") ? String(payload.fileBase64).split(",").pop() : String(payload.fileBase64);
            const file = Buffer.from(clean, "base64");
            const { hash, duplicate } = importFileHistory.inspect(db, file);
            if (duplicate) return sendJson(res, 200, importFileHistory.duplicateResult());
            fileHash = hash;
            rows = parseXlsxRows(file);
        } catch (err) {
            return sendJson(res, 422, {
                error: "อ่านไฟล์ xlsx ไม่ได้: " + err.message
            });
        }
        const kind = detectXlsxKind(rows);
        if (kind === "consol") {
            // A controlled replacement is used for a full daily planning file.
            // Keep master/configuration data such as users and warehouse maps,
            // but discard operational records that reference the previous jobs.
            const replacedPreviousJobs = Boolean(payload.replaceAll);
            if (replacedPreviousJobs) {
                try { importWatch.blockReplaceAll(db); } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
                db.jobs = [];
                db.billing = [];
                db.loadPlans = [];
                db.taskGroups = [];
                db.attachments = [];
                db.activityLogs = [];
                db.importChanges = [];
                db.importHistory = [];
                db.alerts = [];
                db.notifications = [];
            }
            const beforeImport = importWatch.before(db);
            const result = importGlobalConsolRows(db, consolXlsxToCsv(rows));
            const history = recordImportHistory(db, result, payload.fileName || "Consol Planning.xlsx", "Manual");
            const fileReport = importWatch.after(db, "consol", beforeImport, result.imported, { at: nowIso(), fileName: payload.fileName || "Consol Planning.xlsx" });
            const autoMerge = autoMergeAfterImport(db, actor.id);
            importFileHistory.record(db, fileHash, nowIso());
            await sendImportAlerts(db, [ fileReport ]);
            const planReport = readConsolPlan(db, rows, payload.fileName || "Consol Planning.xlsx");
            await sendConsolPlanAlerts(db, [ planReport ]);
            const criticalChanges = result.changes.filter(change => change.changes.some(item => item !== "NEW_JOB"));
            if (criticalChanges.length) {
                await createAlert(db, `Consol update: มี ${criticalChanges.length} งานที่ข้อมูลเปลี่ยน กรุณาตรวจเที่ยวบินและปลายทาง`, "danger");
            } else {
                await createAlert(db, `Consol import: งานใหม่ ${result.newJobs} งาน อัปเดต ${result.changedJobs || 0} งาน`, "info");
            }
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                kind: kind,
                fileReport: fileReport,
                plan: planReport ? { masters: planReport.masters, houses: planReport.houses, housesInJobs: planReport.housesInJobs, newMasters: planReport.newMasters.length, mawbAssigned: planReport.mawbAssigned.length, flightChanged: planReport.flightChanged.length } : null,
                imported: result.imported.length,
                newJobs: result.newJobs,
                changedJobs: result.changedJobs || 0,
                replacedPreviousJobs: replacedPreviousJobs,
                autoMerge: autoMerge,
                changes: result.changes,
                history: history,
                ...mutationDashboard(req, db)
            });
        }
        if (kind === "pickup") {
            const beforeImport = importWatch.before(db);
            const result = importPickupXlsxRows(db, rows);
            const history = recordImportHistory(db, result, payload.fileName || "Pickup Report.xlsx", "Manual");
            const fileReport = importWatch.after(db, "pickup", beforeImport, result.imported, { at: nowIso(), fileName: payload.fileName || "Pickup Report.xlsx" });
            const autoMerge = autoMergeAfterImport(db, actor.id);
            importFileHistory.record(db, fileHash, nowIso());
            await sendImportAlerts(db, [ fileReport ]);
            await createAlert(db, `Pickup import: งานใหม่ ${result.newJobs} งาน อัปเดต ${result.changedJobs} งาน`, "info");
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                kind: kind,
                fileReport: fileReport,
                imported: result.imported.length,
                newJobs: result.newJobs,
                changedJobs: result.changedJobs,
                changes: result.changes,
                autoMerge: autoMerge,
                history: history,
                ...mutationDashboard(req, db)
            });
        }
        return sendJson(res, 422, {
            error: "ไม่รู้จักรูปแบบไฟล์ — ต้องเป็น Consol Planning หรือ Pickup Report (.xlsx)"
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/import-scd") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์นำเข้าไฟล์ SCD" });
        payload.userId = actor.id;
        const { hash, duplicate } = importFileHistory.inspect(db, String(payload.csvText || ""), { csv: true });
        if (duplicate) return sendJson(res, 200, importFileHistory.duplicateResult());
        const result = isGlobalConsolFormat(payload.csvText) ? importGlobalConsolRows(db, payload.csvText) : importScdRows(db, payload.csvText);
        const history = recordImportHistory(db, result, payload.fileName, "Manual");
        const autoMerge = autoMergeAfterImport(db, actor.id);
        importFileHistory.record(db, hash, nowIso());
        const criticalChanges = result.changes.filter(change => change.changes.some(item => item !== "NEW_JOB"));
        if (criticalChanges.length) {
            await createAlert(db, `SCD update: มี ${criticalChanges.length} งานที่ข้อมูลเปลี่ยน กรุณาตรวจเที่ยวบิน ปลายทาง และจำนวน`, "danger");
        } else {
            await createAlert(db, `SCD update: งานใหม่ ${result.newJobs} งาน ข้อมูลซ้ำ ${result.duplicateJobs} งาน ไม่มีข้อมูลปฏิบัติการเปลี่ยน`, "info");
        }
        if (result.lpRows?.length) {
            if (!db.loadPlans) db.loadPlans = [];
            const autoLp = {
                id: `lp_${Date.now()}`,
                importedAt: nowIso(),
                importedBy: payload.importedBy || "admin",
                flightDate: (new Date).toISOString().slice(0, 10),
                totalRows: result.lpRows.length,
                matchedCount: result.lpRows.length,
                rows: result.lpRows,
                source: "GlobalConsolCSV",
                changes: {
                    added: result.lpRows,
                    removed: [],
                    hasChanges: true
                }
            };
            db.loadPlans.push(autoLp);
            if (db.loadPlans.length > 20) db.loadPlans = db.loadPlans.slice(-20);
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            imported: result.imported.length,
            changes: result.changes,
            changed: criticalChanges.length,
            newJobs: result.newJobs,
            duplicateJobs: result.duplicateJobs,
            duplicateRows: result.duplicateRows,
            totalRows: result.totalRows,
            uniqueRows: result.uniqueRows,
            notIssued: result.notIssued,
            autoMerge: autoMerge,
            history: history,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/dock/partial-unload") {
        const payload = await parseBody(req);
        let result;
        try { result = partialUnload.approve(db, sessionUser(db, req), payload, nowIso(), job => findPickupArrivalRoundJobs(db, [ job ])); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        for (const item of result.jobs) logActivity(db, { houseNumber: item.houseNumber, userId: result.approval.by, activityType: item.heldOnTruck ? "HeldOnTruck" : "PartialUnloadApproved", note: result.approval.reason });
        await createAlert(db, `หัวหน้าคลังอนุมัติลงของบางส่วน: ค้างบนรถ ${result.approval.held.join(", ")} · ${result.approval.reason}`, "warning");
        writeDb(db);
        return sendJson(res, 200, { ok: true, approval: result.approval, jobs: result.jobs.map(normalizeJob) });
    }
    if (pathname.startsWith("/api/truck-link")) {
        try {
            if (req.method === "GET" && pathname === "/api/truck-link/view") {
                return sendJson(res, 200, { ok: true, ...truckLink.view(db, new URL(req.url, "http://localhost").searchParams.get("t"), nowIso()) });
            }
            if (req.method === "POST" && pathname === "/api/truck-link/arrived") {
                const payload = await parseBody(req);
                const link = truckLink.reportArrived(db, payload.t, payload, nowIso());
                await srsAlerts.notify(db, createAlert, { kind: "TruckLink-Arrived", title: "รถร่วมแจ้งถึง WH3", severity: "warning", roles: [ "WH3_TeamLeader", "WH_Staff", "Team_Transport", "Admin" ], houseNumber: link.houseNumbers[0],
                    message: `รถ ${link.vehiclePlate}${link.company ? " (" + link.company + ")" : ""} แจ้งถึง WH3 ผ่าน QR · House ${link.houseNumbers.join(", ")}` });
                writeDb(db);
                return sendJson(res, 200, { ok: true, arrivedReportedAt: link.arrivedReportedAt });
            }
            const actor = sessionUser(db, req);
            if (req.method === "GET" && pathname === "/api/truck-link") return sendJson(res, 200, { ok: true, links: truckLink.list(db, actor, nowIso()) });
            if (req.method === "POST" && pathname === "/api/truck-link") {
                const result = truckLink.create(db, actor, await parseBody(req), nowIso());
                writeDb(db);
                return sendJson(res, 200, { ok: true, ...result });
            }
            if (req.method === "POST" && pathname === "/api/truck-link/revoke") {
                const link = truckLink.revoke(db, actor, (await parseBody(req)).id, nowIso());
                writeDb(db);
                return sendJson(res, 200, { ok: true, link });
            }
            return sendJson(res, 404, { error: "Not found" });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (pathname === "/api/inbound/piece-scan") {
        const actor = sessionUser(db, req);
        try {
            if (req.method === "GET") return sendJson(res, 200, { ok: true, ...pieceScan.view(db, actor, new URL(req.url, "http://localhost").searchParams.get("houseNumber")) });
            const result = pieceScan.scan(db, actor, await parseBody(req), nowIso());
            writeDb(db);
            return sendJson(res, 200, { ok: true, ...result });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/qa/pair-scan") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        let result;
        try { result = pairScan.scan(db, actor, payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        logActivity(db, { houseNumber: result.job.houseNumber, userId: actor.id, activityType: result.ok ? "PairScanMatched" : "PairScanMismatch", note: result.error || "" });
        if (!result.ok) {
            try { await srsAlerts.notify(db, createAlert, { kind: "PairScan-Mismatch", title: "สแกนคู่บาร์โค้ดไม่ตรงแผน", severity: "danger", roles: [ "WH3_TeamLeader", "QA_Inspector", "Admin" ], houseNumber: result.job.houseNumber, message: result.error }); }
            catch (error) { console.warn("pair scan alert failed", error.message); }
        }
        writeDb(db);
        return sendJson(res, result.ok ? 200 : 422, result.ok ? { ok: true, job: normalizeJob(result.job) } : { error: result.error });
    }
    if (req.method === "POST" && pathname === "/api/lithium/confirm") {
        const payload = await parseBody(req);
        let job;
        try { job = lithiumControl.confirm(db, sessionUser(db, req), payload, nowIso(), (houseNumber, fileType, files) => saveBase64Files(db, { houseNumber, fileType, files })); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        logActivity(db, { houseNumber: job.houseNumber, userId: sessionUser(db, req)?.id, activityType: `${lithiumControl.kindOf(job)}ConsoleConfirmed` });
        writeDb(db);
        return sendJson(res, 200, { ok: true, job: normalizeJob(job) });
    }
    if (req.method === "GET" && pathname === "/api/shipping/queue") {
        try { return sendJson(res, 200, eiShipping.queue(db, sessionUser(db, req))); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/shipping/doc-status") {
        const payload = await parseBody(req);
        let jobs;
        try { jobs = shippingDocStatus.update(db, sessionUser(db, req), payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        writeDb(db);
        return sendJson(res, 200, { ok: true, jobs: jobs.map(normalizeJob) });
    }
    if (req.method === "POST" && pathname === "/api/pickup/route-start") {
        const payload = await parseBody(req);
        const requestedJobs = pickupTargets(db, req, payload);
        let jobs = findPickupArrivalRoundJobs(db, requestedJobs);
        // A House added to a round already past the start (CS "add to running round") starts on its own;
        // the Houses that already left keep their progress instead of blocking the new one.
        const notStarted = item => !item.routeStartedAt && !item.checkInAt && !item.loadedAt && !item.completedAt && !item.arrivedWh3At && [ "Pending", "Assigned" ].includes(item.status);
        if (requestedJobs.length && requestedJobs.every(notStarted) && jobs.some(item => !notStarted(item) && item.driverRouteStatus !== "EnRouteToPickup")) jobs = jobs.filter(notStarted);
        const actor = requirePickupActor(db, req, jobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เริ่มรอบรับสินค้านี้" });
        payload.userId = actor.id;
        const job = jobs[0];
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        if (jobs.some(item => cargoIssuePlan.nextTripWaiting(db, item))) return sendJson(res, 409, { error: "งานนี้เป็นเที่ยวถัดไป ต้องขนของรอบแรกลงที่ WH3 ให้เสร็จก่อนจึงเริ่มได้" });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, { error: "งานยังไม่พร้อมเริ่มรอบ ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน" });
        let flow;
        try { flow = pickupFlow.prepare("route-start", jobs, payload, normalizePickupItems); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (flow.replayed) return sendJson(res, 200, { ok: true, replayed: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))), job: normalizeJob(splitLegs.plain(job)) });
        const startedAt = nowIso();
        for (const item of jobs) {
            // A retry can complete an older, partially started round without
            // rewriting the original start time, GPS or audit event.
            if (item.routeStartedAt) continue;
            item.driverRouteStatus = "EnRouteToPickup";
            item.routeStartedAt = item.routeStartedAt || startedAt;
            item.routeStartGps = `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`;
            item.updatedAt = startedAt;
            logActivity(db, { ...payload, houseNumber: item.houseNumber, activityType: "RouteStarted", startTime: startedAt });
        }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, { ok: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))) });
    }
    if (req.method === "POST" && pathname === "/api/pickup/checkin") {
        const payload = await parseBody(req);
        const jobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, jobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เช็กอินงานนี้" });
        payload.userId = actor.id;
        const job = jobs[0];
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, {
            error: "งานยังไม่พร้อมรับสินค้า ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน"
        });
        let flow;
        try { flow = pickupFlow.prepare("checkin", jobs, payload, normalizePickupItems); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (flow.replayed) return sendJson(res, 200, { ok: true, replayed: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))), job: normalizeJob(splitLegs.plain(job)) });
        try { requireLivePhotos(db, jobs, payload, [ [ payload.arrivalPhoto, "รูปถึงจุดรับสินค้า", 10 ] ]); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        if (payload.arrivalPhoto) for (const item of jobs) saveBase64Files(db, { houseNumber: item.houseNumber, fileType: "PickupArrivalPhoto", files: [ payload.arrivalPhoto ] });
        const checkInAt = payload.startTime || nowIso();
        const logs = [];
        for (const item of jobs) {
            let log = findOpenActivity(db, item.houseNumber, "CheckIn");
            if (!log) {
                log = logActivity(db, {
                    ...payload,
                    houseNumber: item.houseNumber,
                    activityType: "CheckIn",
                    startTime: checkInAt
                });
            }
            logs.push(log);
            item.status = "ArrivedAtPickup";
            item.driverRouteStatus = "ArrivedAtPickup";
            item.startPlace = payload.startPlace || item.startPlace;
            item.checkInAt = item.checkInAt || checkInAt;
            item.arrivedAtPickupAt = item.arrivedAtPickupAt || checkInAt;
            item.checkInGps = `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`;
            item.updatedAt = nowIso();
        }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(splitLegs.plain(job)),
            jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))),
            logs: logs
        });
    }
    if (req.method === "POST" && pathname === "/api/pickup/pause") {
        const payload = await parseBody(req);
        const jobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, jobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์พักรอบงานนี้" });
        payload.userId = actor.id;
        const job = jobs[0];
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        const action = payload.action === "resume" ? "resume" : "pause";
        const ts = nowIso();
        for (const item of jobs) {
            item.pauseEvents ||= [];
            if (action === "pause") {
                item.pauseEvents.push({
                    startedAt: ts,
                    reason: payload.reason || "WarehouseDelay",
                    note: payload.note || "",
                    userId: payload.userId || ""
                });
                item.kpiPaused = true;
                item.kpiPauseReason = payload.reason || "WarehouseDelay";
                logActivity(db, {
                    ...payload,
                    houseNumber: item.houseNumber,
                    activityType: "PauseTime",
                    startTime: ts
                });
            } else {
                const open = [ ...item.pauseEvents ].reverse().find(event => !event.endedAt);
                if (open) {
                    open.endedAt = ts;
                    open.durationMinutes = Math.max(0, Math.round((new Date(ts) - new Date(open.startedAt)) / 6e4));
                }
                item.kpiPaused = item.pauseEvents.some(event => !event.endedAt);
                logActivity(db, {
                    ...payload,
                    houseNumber: item.houseNumber,
                    activityType: "ResumeTime",
                    endTime: ts
                });
            }
            item.updatedAt = ts;
        }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            action: action,
            jobs: jobs.map(item => normalizeJob(splitLegs.plain(item)))
        });
    }
    if (req.method === "POST" && pathname === "/api/pickup/load") {
        const payload = await parseBody(req);
        const jobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, jobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกการรับสินค้านี้" });
        payload.userId = actor.id;
        const job = jobs[0];
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, {
            error: "งานยังไม่พร้อมดำเนินการ ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน"
        });
        let flow;
        try { flow = pickupFlow.prepare("load", jobs, payload, normalizePickupItems); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (flow.replayed) return sendJson(res, 200, { ok: true, replayed: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))), job: normalizeJob(splitLegs.plain(job)) });
        const checklist = Array.isArray(payload.checklist) ? payload.checklist : [];
        if (!pickupFlow.checklistComplete(checklist)) return sendJson(res, 422, {
            error: "ติ๊ก Checklist รับสินค้าให้ครบก่อน"
        });
        const pickupRows = normalizePickupItems(payload.pickupItems || "");
        try {
            const sent = [ [ payload.productImages, "รูปสินค้า", 30 ], [ payload.cargoImages, "รูปใบ Cargo ที่ลงชื่อ", 30 ], [ payload.doorClosedImages, "รูปปิดประตูตู้/ท้ายรถ", 30 ] ].filter(([ files ]) => Array.isArray(files) && files.length);
            requireLivePhotos(db, jobs, payload, sent);
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        const loadedAt = nowIso();
        if (meetingPolicy.active(db,jobs)) {
            const fingerprint=meetingDriver.pickupEvidence(payload);
            for (const item of jobs) {
                const recorded=[];
                for (const [key,fileType] of [["productImages","ProductImage"],["cargoImages","CargoForm"],["doorClosedImages","DoorClosedAudit"]]) recorded.push(...saveBase64Files(db,{houseNumber:item.houseNumber,fileType,files:payload[key]}));
                item.safetyPickupEvidenceFingerprint=fingerprint;
                item.safetyPickupEvidenceFileIds=recorded.map(file=>file.fileId);
                item.pickupPhotoRecordedAt=loadedAt;
                item.inspectorName=payload.inspectorName||item.inspectorName;item.receiverName=payload.receiverName||item.receiverName;item.handoverName=payload.handoverName||item.handoverName;
            }
        }
        for (const item of jobs) {
            const ownRows = pickupRows.filter(row => row.houseNumber === item.houseNumber);
            const rowDestination = "WH3";
            Object.assign(item, {
                pickupCase: payload.pickupCase || item.pickupCase,
                stickerColor: payload.stickerColor || item.stickerColor,
                pickupChecklist: checklist,
                pickupItems: ownRows.length ? ownRows : normalizePickupItems(item.pickupItems || ""),
                destination: rowDestination,
                endPlace: "WH3",
                routeNextModule: "Module2",
                routeComplianceStatus: "MustReturnWH3",
                loadedAt: loadedAt,
                pickupLoadFingerprint: flow.fingerprint,
                loadedGps: `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`,
                status: "Loading",
                driverRouteStatus: "Loading",
                updatedAt: nowIso()
            });
            logActivity(db, {
                ...payload,
                houseNumber: item.houseNumber,
                activityType: "Loading",
                startTime: payload.startTime || loadedAt,
                endTime: loadedAt
            });
        }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(splitLegs.plain(job)),
            jobs: jobs.map(item => normalizeJob(splitLegs.plain(item)))
        });
    }
    if (req.method === "POST" && pathname === "/api/pickup/complete") {
        const payload = await parseBody(req);
        const jobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, jobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ปิดรับสินค้านี้" });
        payload.userId = actor.id;
        const job = jobs[0];
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, {
            error: "งานยังไม่พร้อมดำเนินการ ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน"
        });
        if (payload.simulation === true && jobs.some(item => !testEvidence.allowed(db, item.houseNumber) || item.driverId !== payload.userId)) {
            return sendJson(res, 403, { error: "หลักฐานจำลองใช้ได้เฉพาะงาน SIT ที่มอบหมายให้คนขับเท่านั้น" });
        }
        let flow;
        try { flow = pickupFlow.prepare("complete", jobs, payload, normalizePickupItems); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (flow.replayed) return sendJson(res, 200, { ok: true, replayed: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))), job: normalizeJob(splitLegs.plain(job)) });
        if (jobs.some(item => !item.checkInAt)) return sendJson(res, 409, {
            error: "ต้องเช็กอินถึงจุดรับก่อนยืนยันรับสินค้า"
        });
        let countCheck, unitCounts = null;
        try {
            // New phones send counts per House per unit (pallet / carton / bundle);
            // older ones send one number per House.
            unitCounts = pickupUnitCounts.normalize(payload.pickupUnitCounts, [...new Set(jobs.map(item => item.houseNumber))]);
            countCheck = unitCounts ? pickupUnitCounts.check(jobs, unitCounts, payload.countMismatchReason)
                : pickupCountCheck.check(jobs, normalizePickupItems(payload.pickupItems || ""), payload.countMismatchReason);
        }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (!Array.isArray(payload.productImages) || !payload.productImages.length) {
            return sendJson(res, 422, {
                error: "ต้องถ่ายรูปสินค้าอย่างน้อย 1 รูป"
            });
        }
        if ((!Array.isArray(payload.cargoImages) || !payload.cargoImages.length) && !payload.imageBase64) {
            return sendJson(res, 422, {
                error: "ต้องถ่ายรูปใบ Cargo Pickup Form ที่เซ็นแล้ว"
            });
        }
        const nonWh3Rows = normalizePickupItems(payload.pickupItems || "").filter(row => String(row.pickupDestination || "WH3").toUpperCase() !== "WH3");
        if (nonWh3Rows.length) {
            return sendJson(res, 422, {
                error: `ตามกฎประชุม สินค้าต้องกลับเข้า WH3 ก่อนส่ง Terminal — พบเส้นทางอื่น: ${nonWh3Rows.map(r => r.houseNumber + "→" + r.pickupDestination).join(", ")}`
            });
        }
        if (!Array.isArray(payload.doorClosedImages) || !payload.doorClosedImages.length) {
            return sendJson(res, 422, {
                error: "ต้องถ่ายรูปประตูตู้/รถที่ปิดแล้วก่อนออกจากจุดรับ"
            });
        }
        try {
            payload.productImages.forEach(file => operationsControl.evidence(file, "ภาพสินค้า"));
            payload.doorClosedImages.forEach(file => operationsControl.evidence(file, "ภาพประตูปิด"));
            if (Array.isArray(payload.cargoImages)) payload.cargoImages.forEach(file => operationsControl.evidence(file, "ใบรับสินค้าลงชื่อ"));
            if (payload.imageBase64) operationsControl.evidence({ base64: payload.imageBase64, mimeType: payload.mimeType || "image/jpeg" }, "ใบรับสินค้าลงชื่อ");
            requireLivePhotos(db, jobs, payload, [ [ payload.productImages, "รูปสินค้า", 30 ], [ payload.cargoImages, "รูปใบ Cargo ที่ลงชื่อ", 30 ], [ payload.doorClosedImages, "รูปปิดประตูตู้/ท้ายรถ", 30 ] ]);
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        let image = null;
        for (const item of jobs) {
            if (item.safetyPickupEvidenceFingerprint) continue;
            saveBase64Files(db, {
                houseNumber: item.houseNumber,
                fileType: "ProductImage",
                files: payload.productImages
            });
            saveBase64Files(db, {
                houseNumber: item.houseNumber,
                fileType: "CargoForm",
                files: payload.cargoImages
            });
            saveBase64Files(db, {
                houseNumber: item.houseNumber,
                fileType: "DoorClosedAudit",
                files: payload.doorClosedImages
            });
            image = saveBase64File(db, {
                houseNumber: item.houseNumber,
                fileType: "SignedCargoForm",
                base64: payload.imageBase64,
                mimeType: payload.mimeType
            });
        }
        const completedAt = nowIso();
        for (const item of jobs) {
            const openCheckIn = findOpenActivity(db, item.houseNumber, "CheckIn");
            if (openCheckIn) openCheckIn.endTime = completedAt;
            logActivity(db, {
                ...payload,
                houseNumber: item.houseNumber,
                activityType: "PickupComplete",
                startTime: payload.startTime || item.checkInAt || completedAt,
                endTime: completedAt
            });
        }
        const pickupRows = normalizePickupItems(payload.pickupItems || "");
        for (const item of jobs) {
            const ownRows = pickupRows.filter(row => row.houseNumber === item.houseNumber);
            const rowDestination = "WH3";
            Object.assign(item, {
                pickupCase: payload.pickupCase || item.pickupCase,
                stickerColor: payload.stickerColor || item.stickerColor,
                pickupChecklist: Array.isArray(payload.checklist) ? payload.checklist : item.pickupChecklist,
                plannedPieceCount: item.plannedPieceCount ?? item.pieceCount,
                pickupReceivedCount: ownRows[0]?.carton || payload.pieceCount || item.pieceCount,
                pickupCountMismatch: (() => { const m = countCheck.mismatches.find(x => x.houseNumber === item.houseNumber); return m ? { planned: m.planned, received: m.received, diff: m.diff, reason: countCheck.reason, reportedAt: completedAt } : null; })(),
                pickupCompletionFingerprint: flow.fingerprint,
                pickupItems: ownRows.length ? ownRows : normalizePickupItems(item.pickupItems || ""),
                packageType: unitCounts ? item.packageType : (payload.packageType || item.packageType),
                inspectorName: payload.inspectorName || item.inspectorName,
                receiverName: payload.receiverName || item.receiverName,
                handoverName: payload.handoverName || item.handoverName,
                endPlace: "WH3",
                destination: rowDestination,
                routeNextModule: "Module2",
                routeComplianceStatus: "MustReturnWH3",
                doorClosedPhotoAt: completedAt,
                completedAt: completedAt,
                completeGps: `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`,
                status: "PickedUp",
                driverRouteStatus: "ReturningWH3",
                returningWh3At: completedAt,
                updatedAt: nowIso()
            });
            if (unitCounts) pickupUnitCounts.apply(item, unitCounts.get(item.houseNumber), completedAt);
        }
        try { await srsAlerts.leftFactory(db, createAlert, jobs, payload, completedAt); } catch (error) { console.warn("EI step 1 alert failed", error.message); }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(splitLegs.plain(job)),
            jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))),
            image: image
        });
    }
    if (req.method === "POST" && pathname === "/api/pickup/arrive-airport") {
        // Driver entered the airport area on the way back to WH3 (optional step before "ถึง WH3").
        const payload = await parseBody(req);
        const requestedJobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, requestedJobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันถึงสนามบินสำหรับงานนี้" });
        payload.userId = actor.id;
        const jobs = findPickupArrivalRoundJobs(db, requestedJobs);
        if (actor.role === "Driver" && jobs.some(item => String(item.driverId || "") !== actor.id)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันถึงสนามบินสำหรับงานนี้" });
        if (!jobs.length) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        if (jobs.every(item => item.arrivedAirportAt)) return sendJson(res, 200, { ok: true, replayed: true, updatedCount: jobs.length, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))) });
        if (jobs.some(item => ![ "PickedUp", "ReturningWH3" ].includes(item.status))) return sendJson(res, 409, { error: "รับสินค้าให้ครบก่อนยืนยันถึงสนามบิน" });
        try { requireLivePhotos(db, jobs, payload, [ [ payload.arrivalPhoto, "รูปถึงสนามบิน", 10 ] ]); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        const at = nowIso();
        for (const item of jobs) {
            if (payload.arrivalPhoto) saveBase64Files(db, { houseNumber: item.houseNumber, fileType: "AirportArrivalPhoto", files: [ payload.arrivalPhoto ] });
            Object.assign(item, { arrivedAirportAt: item.arrivedAirportAt || at, arrivedAirportGps: `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`, updatedAt: at });
            logActivity(db, { ...payload, houseNumber: item.houseNumber, activityType: "ArrivedAirport", endTime: at });
        }
        try { await srsAlerts.arrivedAirportArea(db, createAlert, jobs); } catch (error) { console.warn("EI airport alert failed", error.message); }
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, { ok: true, updatedCount: jobs.length, roundHouseNumbers: jobs.map(item => item.houseNumber), jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))) });
    }
    if (req.method === "POST" && pathname === "/api/pickup/arrive-wh3") {
        const payload = await parseBody(req);
        const requestedJobs = pickupTargets(db, req, payload);
        const actor = requirePickupActor(db, req, requestedJobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันถึง WH3 สำหรับงานนี้" });
        payload.userId = actor.id;
        const jobs = findPickupArrivalRoundJobs(db, requestedJobs);
        if (actor.role === "Driver" && jobs.some(item => String(item.driverId || "") !== actor.id)) {
            return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันถึง WH3 สำหรับงานนี้" });
        }
        const job = jobs[0];
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, { error: "งานยังไม่พร้อมดำเนินการ ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน" });
        let flow;
        try { flow = pickupFlow.prepare("arrive-wh3", jobs, payload, normalizePickupItems); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (flow.replayed) return sendJson(res, 200, { ok: true, replayed: true, jobs: jobs.map(item => normalizeJob(splitLegs.plain(item))), job: normalizeJob(splitLegs.plain(job)) });
        if (jobs.some(item => ![ "PickedUp", "ReturningWH3" ].includes(item.status))) {
            return sendJson(res, 409, { error: "รับสินค้าให้ครบก่อนยืนยันถึง WH3" });
        }
        try { requireLivePhotos(db, jobs, payload, [ [ payload.arrivalPhoto, "รูปรถถึงหน้าคลัง WH3", 10 ] ]); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        const arrivedAt = nowIso();
        if (payload.arrivalPhoto) for (const item of jobs) saveBase64Files(db, { houseNumber: item.houseNumber, fileType: "WH3ArrivalPhoto", files: [ payload.arrivalPhoto ] });
        for (const item of jobs) {
            Object.assign(item, {
                status: "AwaitingReleaseDocument",
                driverRouteStatus: "ArrivedWH3",
                arrivedWh3At: arrivedAt,
                arrivedWh3Gps: `${Number(payload.gpsLat)},${Number(payload.gpsLong)}`,
                updatedAt: arrivedAt
            });
            logActivity(db, { ...payload, houseNumber: item.houseNumber, activityType: "ArrivedWH3", endTime: arrivedAt });
        }
        try { await srsAlerts.arrivedAirport(db, createAlert, jobs); } catch (error) { console.warn("EI step 2 alert failed", error.message); }
        await autoCompleteShippingDocs(db, jobs);
        splitLegs.syncTouched(jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            updatedCount: jobs.length,
            roundHouseNumbers: jobs.map(item => item.houseNumber),
            jobs: jobs.map(item => normalizeJob(splitLegs.plain(item)))
        });
    }
    if (req.method === "POST" && pathname === "/api/pickup/release-document") {
        const payload = await parseBody(req);
        const requestedJobs = findPayloadJobs(db, payload);
        const actor = requirePickupActor(db, req, requestedJobs);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์รับใบตรวจปล่อยสำหรับงานนี้" });
        payload.userId = actor.id;
        // Houses the WH3 lead approved to stay on the truck are left out of this release.
        const jobs = partialUnload.releaseScope(findPickupArrivalRoundJobs(db, requestedJobs), requestedJobs);
        if (actor.role === "Driver" && jobs.some(item => String(item.driverId || "") !== actor.id)) {
            return sendJson(res, 403, { error: "ไม่มีสิทธิ์รับใบตรวจปล่อยสำหรับงานนี้" });
        }
        const job = jobs[0];
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        if (!pickupDispatchIsReady(jobs)) return sendJson(res, 409, { error: "งานยังไม่พร้อมดำเนินการ ต้องได้รับอนุมัติจาก CS และเปิดใบงานก่อน" });
        if (jobs.some(item => item.status !== "AwaitingReleaseDocument")) {
            return sendJson(res, 409, { error: "ต้องยืนยันถึง WH3 ก่อนรับใบตรวจปล่อย" });
        }
        let documents;
        try { documents = releaseDocuments.validate(jobs, payload, operationsControl.evidence); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        const documentByHouse = new Map(documents.map(document => [ document.houseNumber, document ]));
        const releasedAt = nowIso();
        for (const item of jobs) {
            const document = documentByHouse.get(item.houseNumber);
            const savedFiles = saveBase64Files(db, {
                houseNumber: item.houseNumber,
                fileType: "ReleaseDocument",
                files: document.files
            });
            const sla = deriveFlightSla(item, new Date(releasedAt).getTime());
            Object.assign(item, {
                status: "WaitingForDock",
                driverRouteStatus: "ReleasedForDock",
                releaseDocumentReceivedAt: releasedAt,
                releaseDocumentNumber: document.documentNumber,
                releaseDocumentFileIds: savedFiles.map(file => file.fileId).filter(Boolean),
                ...(item.heldOnTruck ? { heldOnTruckReleasedAt: releasedAt } : {}),
                wh3QueuePriorityMinutes: sla.minutesToAirportDue,
                updatedAt: releasedAt
            });
            logActivity(db, { ...payload, houseNumber: item.houseNumber, releaseDocumentNumber: document.documentNumber, activityType: "ReleaseDocumentReceived", endTime: releasedAt });
            delete item.heldOnTruck;
        }
        {
            db.dock||={};db.dock.queue||=[];
            const houses=jobs.map(item=>item.houseNumber);
            db.dock.queue=db.dock.queue.filter(entry=>!houses.some(house=>dockVehicleGroup.contains(entry,house)));
            db.dock.queue.push({id:crypto.randomUUID(),houseNumber:houses[0],houseNumbers:houses,queueType:jobs[0].shipmentSource==="CustomerDirect"?"External":"Inbound",arrivedAt:jobs.map(item=>item.arrivedWh3At).filter(Boolean).sort()[0]||releasedAt,createdAt:releasedAt,createdBy:actor.id,vehiclePlate:jobs[0].vehiclePlate||"",driverName:jobs[0].driverName||"",...(jobs.some(splitLegs.isSplit)?{extraVehiclePlates:[...new Set(jobs.filter(splitLegs.isSplit).flatMap(item=>item.splitLegs.slice(1).map(leg=>leg.vehiclePlate)).filter(Boolean))]}:{})});
            dockDisplay.ensureTickets(db);
        }
        await autoCompleteShippingDocs(db, jobs);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            updatedCount: jobs.length,
            roundHouseNumbers: jobs.map(item => item.houseNumber),
            jobs: jobs.map(normalizeJob)
        });
    }
    // Start at WH3 (start-at-wh3.cjs): the switch, finding the goods that arrived, and recording the arrival.
    if (pathname === "/api/inbound/start-mode") {
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive", "WH3_TeamLeader" ].includes(actor.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูการตั้งค่านี้" });
        if (req.method !== "POST") return sendJson(res, 200, startAtWh3.setting(db, actor));
        try {
            const result = startAtWh3.setEnabled(db, actor, (await parseBody(req)).enabled, nowIso());
            logActivity(db, { userId: actor.id, activityType: result.enabled ? "StartAtWH3On" : "StartAtWH3Off" });
            writeDb(db);
            return sendJson(res, 200, { ok: true, ...result });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    if (pathname === "/api/inbound/start") {
        if (req.method === "POST") { await refreshDbIfSharedStateChanged(); db = readDb(); }
        const actor = requireSessionRole(db, req, startAtWh3.RECEIVERS);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์รับของเข้า WH3" });
        if (req.method !== "POST") return sendJson(res, 200, { ok: true, enabled: startAtWh3.enabled(db), ...startAtWh3.search(db, new URL(req.url, "http://localhost").searchParams.get("query")) });
        try {
            const at = nowIso(), result = startAtWh3.arrive(db, actor, await parseBody(req), at);
            for (const job of result.started) logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: "GoodsArrivedWH3", endTime: at });
            // EI brings the release document when the goods are at WH3, as before.
            if (result.started.length) {
                try { await srsAlerts.goodsAtWh3(db, createAlert, result.started); } catch (error) { console.warn("EI step 2 alert failed", error.message); }
                writeDb(db);
            }
            return sendJson(res, 200, { ok: true, startedCount: result.started.length, jobs: result.jobs.map(normalizeJob) });
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
    }
    // Add Invoice photos or a truck's Cargo Pickup Form at any point before closing, without re-opening the job.
    if (req.method === "POST" && pathname === "/api/inbound/attach") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์แนบเอกสารขาเข้า" });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        let result;
        try {
            workflowIntegrity.inbound(job, job.wh3StartAt ? 'attach' : 'documents');
            result = inboundAttachments.attach(job, payload, actor.id,
                (fileType, files) => saveBase64Files(db, { houseNumber: job.houseNumber, fileType, files }).length, nowIso());
        } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: result.kind === "release" ? "ReleaseDocumentReceived" : result.kind === "pickup" ? "InboundPickupFormAttached" : "InboundInvoiceAttached", note: result.legId || "", endTime: nowIso() });
        writeDb(db);
        return sendJson(res, 200, { ok: true, ...result, job: normalizeJob(job) });
    }
    if (req.method === "POST" && pathname === "/api/inbound/document-check") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตรวจเอกสารขาเข้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { workflowIntegrity.inbound(job, 'documents'); } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if(!['Found','Missing'].includes(payload.documentStatus))return sendJson(res,422,{error:'สถานะเอกสารต้องเป็น Found หรือ Missing; ยืนยัน EI แยกตอนเปิดรับ'});
        saveBase64Files(db, {
            houseNumber: job.houseNumber,
            fileType: "InboundDocument",
            files: payload.documentFiles
        });
        // Cargo Pickup Form brought by the driver: kept as the closing evidence, so closing does not ask again.
        if (Array.isArray(payload.pickupFormFiles) && payload.pickupFormFiles.length) {
            try {
                inboundAttachments.attach(job, { kind: "pickup", legId: payload.pickupLegId, files: payload.pickupFormFiles }, actor.id,
                    (fileType, files) => saveBase64Files(db, { houseNumber: job.houseNumber, fileType, files }).length, nowIso());
            } catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        }
        job.inboundDocStatus = payload.documentStatus || "Found";
        job.inboundDocumentCheckedAt = nowIso();
        job.inboundDocumentCheckedBy = actor.id;
        job.inboundDocNote = payload.note || "";
        job.status = job.inboundDocStatus === "Missing" ? "PendingEI" : "DocumentChecked";
        job.updatedAt = nowIso();
        await autoCompleteShippingDocs(db, [ job ]);
        await createAlert(db, job.inboundDocStatus === "Missing" ? `Inbound pending EI confirm: ${job.houseNumber}` : `Inbound document checked: ${job.houseNumber}`, job.inboundDocStatus === "Missing" ? "warning" : "info");
        logActivity(db, {
            ...payload,
            activityType: "InboundDocumentCheck"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job)
        });
    }
    if (req.method === "POST" && pathname === "/api/inbound/open") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เปิดงานขาเข้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { workflowIntegrity.inbound(job, 'open', payload); } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if(Number.isFinite(Date.parse(job.inboundOpenedAt))&&Date.parse(job.inboundOpenedAt)>=Date.parse(job.arrivedWh3At)&&(job.shipmentSource==='CustomerDirect'||Date.parse(job.inboundOpenedAt)>=Date.parse(job.releaseDocumentReceivedAt))&&(!job.inboundDocumentCheckedAt||Date.parse(job.inboundOpenedAt)>=Date.parse(job.inboundDocumentCheckedAt))&&(job.inboundDocStatus!=='Missing'||job.inboundEiConfirmedAt===job.inboundOpenedAt))return sendJson(res,200,{ok:true,replayed:true,job:normalizeJob(job)});
        job.inboundOpenedAt = nowIso();
        // Houses opened from now on are measured (วัดได) before QC; see inbound-measure.cjs.
        job.inboundMeasureRequired = true;
        job.inboundEiConfirmedAt = job.inboundDocStatus==='Missing'&&payload.eiConfirmed===true?job.inboundOpenedAt:null;
        job.inboundEiConfirmedBy = job.inboundEiConfirmedAt?actor.id:null;
        job.status = "InboundOpened";
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "InboundOpened"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job)
        });
    }
    if (req.method === "POST" && pathname === "/api/inbound/flight/preview") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตรวจ Flight ขาเข้า" });
        await refreshDbIfSharedStateChanged();
        db = readDb();
        try {
            const result = inboundFlight.preview(db.jobs, payload, actor.id);
            result.after.sla = deriveFlightSla({ ...findJob(db, payload.houseNumber), flightNo: result.after.flightNo, flightTime: result.after.flightTime, cargoCutoffAt: result.after.cargoCutoffAt });
            return sendJson(res, 200, result);
        } catch (error) {
            return sendJson(res, 409, { error: error.message });
        }
    }
    if (req.method === "POST" && pathname === "/api/inbound/scan-house") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์สแกน House ขาเข้า" });
        await refreshDbIfSharedStateChanged();
        db = readDb();
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบเลข House นี้"
        });
        let flightResult;
        try {
            flightResult = inboundFlight.scanHouse(job, payload, actor.id, nowIso());
        } catch (error) {
            return sendJson(res, 409, { error: error.message });
        }
        if (flightResult.replayed || (payload.flightChanged === true && !flightResult.changed)) return sendJson(res, 200, { ok: true, changed: false, job: normalizeJob(job) });
        if (flightResult.changed) {
            Object.assign(job, deriveFlightSla(job));
            await createAlert(db, `Flight เปลี่ยน: House ${job.houseNumber} · Master ${job.mawbNumber || "-"} · ${flightResult.record.oldFlightNo || "-"} (${formatBangkok(flightResult.record.oldFlightTime)}) → ${job.flightNo} (${formatBangkok(job.flightTime)}) · ปิดรับ ${formatBangkok(flightResult.record.oldCargoCutoffAt)} → ${formatBangkok(flightResult.record.newCargoCutoffAt)} · เหตุผล ${flightResult.record.reason}`, "warning");
        }
        logActivity(db, {
            ...payload,
            activityType: flightResult.changed ? "InboundFlightChanged" : "InboundHouseScan",
            flightChange: flightResult.record
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job)
        });
    }
    if (req.method === "POST" && pathname === "/api/inbound/twin-scan") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์สแกนตรวจซ้ำขาเข้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res,404,{error:"House number not found"});
        let target;
        try { target=warehouseInbound.validateLocation(db,job,payload); }
        catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        const location=db.locations.includes(target)?target:null;
        const wmLocation=location?null:target;
        const wmLocs=warehouseMapLocations(db);
        const isWd = /wd|western digital/i.test(job.customerName || "");
        // Same rule as the shared check (warehouse-inbound.cjs): every WD item ticked.
        if (isWd && !require("./warehouse-inbound.cjs").wdChecklistComplete(job, payload)) {
            return sendJson(res, 422, {
                error: "ติ๊ก Checklist สภาพสินค้า WD ให้ครบทุกข้อก่อนเก็บเข้า Location"
            });
        }
        const finalLocId = location ? location.id : (wmLocation.code || wmLocation.id);
        if (job.locationId && job.locationId !== finalLocId) {
            const previousLocation = db.locations.find(item => item.id === job.locationId);
            if (previousLocation && previousLocation.currentHouseId === job.houseNumber) {
                previousLocation.status = "Available";
                previousLocation.currentHouseId = "";
            }
            const previousWm = wmLocs.find(l => (l.code || l.id) === job.locationId || l.id === job.locationId);
            if (previousWm) {
                previousWm.occupiedBy = (previousWm.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
            }
            job.previousLocationId = job.locationId;
            job.locationMovedAt = nowIso();
            if (payload.moveScan) job.lastMoveScan = { ...payload.moveScan, from: job.previousLocationId, to: finalLocId, userId: payload.userId, at: job.locationMovedAt };
        }
        if (location) {
            location.status = "Occupied";
            location.currentHouseId = job.houseNumber;
        }
        if (wmLocation) {
            wmLocation.occupiedBy = (wmLocation.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
            wmLocation.occupiedBy.push({
                houseNumber: job.houseNumber,
                level: Number(payload.level)||1,
                pallets: Number(payload.pallets)||0,
                boxes: Number(payload.boxes)||0,
                areaSqm: Number(payload.areaSqm)||0,
                volumeCbm: Number(payload.volumeCbm)||0,
                pieces: Array.isArray(payload.pieces) && payload.pieces.length ? payload.pieces.length : undefined,
                at: nowIso()
            });
        }
        const scanMode = String(payload.scanMode || "");
        const resolvedTrack = payload.trackType || (scanMode === "dual" ? "Pair" : scanMode === "single" ? "Single" : job.trackType || "Single");
        payload.trackType = resolvedTrack;
        if (Array.isArray(payload.pieces) && payload.pieces.length) {
            job.scannedPieces = payload.pieces.slice();
            job.scannedPieceCount = payload.pieces.length;
        }
        // Before QC (put-away now comes first) the House stays Stored; QC approval moves a Pair House on.
        job.status = payload.trackType === "Pair" && inboundReceipts.house(job).complete && warehouseQuality.approved(job) ? "ReadyForTerminal" : "Stored";
        if (wmLocation?.zoneId) {
            // Zone capacity counts jobs by warehouseZoneId; a stored House no longer holds a reservation.
            job.warehouseZoneId = wmLocation.zoneId;
            job.warehouseReservedZoneId = "";
            job.warehouseReservedPallets = 0;
            job.warehouseReservationStatus = "";
        }
        job.locationId = finalLocId;
        // A zone-level or flexible area has no shelf levels: it reads "C-ZONE" on inbound and outbound alike.
        job.warehouseLocation = (() => { const zone = (db.warehouseMap?.zones || []).find(z => z.id === wmLocation?.zoneId); return !wmLocation || wmLocation.zoneLevel === true || zone?.storageMode === "Flexible" ? finalLocId : `${finalLocId}-L${Number(payload.level) || 1}`; })();
        job.dimensionText = payload.dimensionText || job.dimensionText || "";
        job.trackType = payload.trackType || job.trackType || "Single";
        job.wdChecklist = Array.isArray(payload.wdChecklist) && payload.wdChecklist.length ? payload.wdChecklist : job.wdChecklist?.length ? job.wdChecklist : job.inboundInspection?.wdChecklist || [];
        if (payload.pallets !== undefined) job.warehousePallets = Number(payload.pallets) || 0;
        if (payload.boxes !== undefined) job.warehouseBoxes = Number(payload.boxes) || 0;
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "TwinScan"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            location: location || wmLocation
        });
    }
    if (req.method === "POST" && pathname === "/api/inbound/move-location") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ย้ายตำแหน่งคลัง" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res,404,{error:"House number not found"});
        Object.assign(payload, warehouseInbound.storageQuantities(db, job, payload));
        let target;
        try { target=warehouseInbound.validateLocation(db,job,payload); }
        catch(error){return sendJson(res,error.statusCode||409,{error:error.message});}
        const newLocation=db.locations.includes(target)?target:null;
        const newWmLocation=newLocation?null:target;
        const wmLocsMove=warehouseMapLocations(db);
        const previousLocationId = job.locationId || "";
        const previousLocation = db.locations.find(item => item.id === previousLocationId);
        if (previousLocation && previousLocation.currentHouseId === job.houseNumber) {
            previousLocation.status = "Available";
            previousLocation.currentHouseId = "";
        }
        const previousWmMove = wmLocsMove.find(l => (l.code || l.id) === previousLocationId || l.id === previousLocationId);
        if (previousWmMove) {
            previousWmMove.occupiedBy = (previousWmMove.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
        }
        const finalMoveId = newLocation ? newLocation.id : (newWmLocation.code || newWmLocation.id);
        if (newLocation) {
            newLocation.status = "Occupied";
            newLocation.currentHouseId = job.houseNumber;
        }
        if (newWmLocation) {
            newWmLocation.occupiedBy = (newWmLocation.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
            newWmLocation.occupiedBy.push({ houseNumber: job.houseNumber, level:Number(payload.level)||1,pallets:Number(payload.pallets)||0,boxes:Number(payload.boxes)||0,areaSqm:Number(payload.areaSqm)||0,volumeCbm:Number(payload.volumeCbm)||0,at: nowIso() });
        }
        job.previousLocationId = previousLocationId;
        job.locationId = finalMoveId;
        job.warehouseLocation = (() => { const zone = (db.warehouseMap?.zones || []).find(z => z.id === newWmLocation?.zoneId); return !newWmLocation || newWmLocation.zoneLevel === true || zone?.storageMode === "Flexible" ? finalMoveId : `${finalMoveId}-L${Number(payload.level) || 1}`; })();
        // Zone capacity (wh-status) counts jobs by warehouseZoneId: follow the goods to the new zone.
        if (newWmLocation?.zoneId) job.warehouseZoneId = newWmLocation.zoneId;
        if (newWmLocation) {
            for (const [field, key] of [["pallets","warehousePallets"],["boxes","warehouseBoxes"],["areaSqm","warehouseAreaSqm"],["volumeCbm","warehouseVolumeCbm"]]) {
                if (payload[field] !== undefined && Number.isFinite(Number(payload[field]))) job[key] = Number(payload[field]);
            }
            whLog(db, { action: "move", houseNumber: job.houseNumber, fromLocation: previousLocationId, locationCode: finalMoveId, level: Number(payload.level) || 1, userId: payload.userId });
        }
        job.locationMovedAt = nowIso();
        job.locationMoveNote = payload.note || "";
        if (payload.moveScan) job.lastMoveScan = { ...payload.moveScan, from: previousLocationId, to: finalMoveId, userId: payload.userId, at: job.locationMovedAt };
        job.status = job.status === "ReadyForTerminal" && inboundReceipts.house(job).complete ? job.status : "Stored";
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "LocationMove",
            locationId: finalMoveId,
            previousLocationId: previousLocationId
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            location: newLocation || newWmLocation,
            previousLocationId: previousLocationId
        });
    }
    if (req.method === "POST" && pathname === "/api/inbound/measure") {
        const measure = require("./inbound-measure.cjs");
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, measure.ROLES);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกขนาดสินค้า" });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        let result;
        try { result = measure.save(job, actor, payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (!result.replayed) {
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: "InboundMeasured", dimensionText: job.dimensionText });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, replayed: result.replayed, job: normalizeJob(job) });
    }
    if (req.method === "POST" && pathname === "/api/inbound/close") {
        await refreshDbIfSharedStateChanged();
        db = readDb();
        const payload = await parseBody(req);
        // QC closes the receipt right after passing it at the Location (the receiver does not come back).
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "QA_Inspector" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ปิดงานขาเข้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try {
            if (inboundReceipts.closeConfirmed(job, payload)) return sendJson(res, 200, { ok: true, replayed: true, job: normalizeJob(job) });
            workflowIntegrity.inbound(job, 'close');
            inboundReceipts.assertReceiptComplete(job);
            warehouseQuality.assertStoredLocation(db,job);
        } catch (error) {
            return sendJson(res, 409, { error: error.message, receipt: inboundReceipts.house(job) });
        }
        if(!/^[A-Za-z0-9-]{8,100}$/.test(String(payload.requestId||'')))return sendJson(res,422,{error:'ต้องมีรหัสคำขอปิดรับเพื่อป้องกันการบันทึกซ้ำ'});
        const closeFiles = Array.isArray(payload.evidenceFiles) ? payload.evidenceFiles : [];
        const pickupForms = inboundAttachments.pickupStatus(job);
        if (!closeFiles.length && !inboundAttachments.pickupCovered(job)) {
            const plates = pickupForms.rows.length > 1 ? pickupForms.missing.map(row => row.vehiclePlate || row.legId).join(", ") : "";
            return sendJson(res, 422, {
                error: plates ? `ยังไม่ได้แนบใบ Cargo Pickup Form ของรถ ${plates} (หรือแนบหลักฐานการยืนยันจาก EI)` : "ต้องแนบใบ Cargo Pickup Form หรือหลักฐานการยืนยันจาก EI"
            });
        }
        if (closeFiles.length) saveBase64Files(db, {
            houseNumber: job.houseNumber,
            fileType: "InboundEvidence",
            files: closeFiles
        });
        job.status = job.trackType === "Pair" ? "ReadyForTerminal" : "Stored";
        job.inboundClosedAt = nowIso();
        job.inboundClosedRevision = job.inboundReceipt.revision;
        job.inboundCloseRequestId = payload.requestId || "";
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "InboundClosed",
            endTime: nowIso()
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job)
        });
    }
    if (req.method === "POST" && pathname === "/api/activity/step") {
        const payload = await parseBody(req);
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try {
            const step = updateTrackedStep(db, job, payload);
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                step: step,
                job: normalizeJob(job),
                ...mutationDashboard(req, db)
            });
        } catch (error) {
            return sendJson(res, 422, {
                error: error.message
            });
        }
    }
    if (req.method === "POST" && pathname === "/api/outbound/return") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการคืนสินค้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        // Goods that reached the Terminal come back with a remark and a Location (terminal-reject.cjs), not with this form.
        if (job.terminalArrivedAt || terminalReject.open(job)) return sendJson(res, 409, { error: "ของถึง Terminal แล้ว ให้ทีม Terminal กด \"สินค้าตีกลับ (Terminal Reject)\" แล้ว WH3 รับกลับพร้อมใส่หมายเหตุและ Location" });
        const action = payload.action === "complete" ? "finish" : "start";
        const step = updateTrackedStep(db, job, {
            ...payload,
            action: action,
            stepKey: "return_goods",
            stepName: "Returned Goods"
        });
        job.returnProcess = {
            ...job.returnProcess || {},
            reason: payload.reason || job.returnProcess?.reason || "",
            destination: payload.destination || job.returnProcess?.destination || "WH3",
            status: action === "finish" ? "Returned" : "ReturnInProgress",
            startedAt: step.startedAt,
            completedAt: step.completedAt || "",
            userId: step.userId
        };
        job.status = job.returnProcess.status;
        saveBase64Files(db, {
            houseNumber: job.houseNumber,
            fileType: "ReturnEvidence",
            files: payload.evidenceFiles
        });
        if (action === "finish") {
            await createAlert(db, `Returned goods completed: ${job.houseNumber} -> ${job.returnProcess.destination}`, "warning");
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            step: step,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/validate") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, outboundActionAccess.terminalDocumentRoles);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตรวจเอกสารขาออก" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try {
            terminalReject.assertNone(job);
            const missing = Array.isArray(payload.terminalDocChecklist) ? outboundDocuments.terminalMissing(job, payload.terminalDocChecklist) : "";
            if (missing) return sendJson(res, 422, { error: `เอกสารที่ Terminal ยังไม่ครบ: ${missing}` });
        } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        // A Lithium document attached earlier (Console Office or Cargo Transfer) counts: no second upload.
        const missingLithiumDocs = job.requiresLithiumDocs && !payload.lithiumDocBase64 && !lithiumControl.hasDocument(db, job);
        if (missingLithiumDocs) return sendJson(res, 422, {
            error: "ต้องแนบเอกสาร Lithium"
        });
        if (payload.lithiumDocBase64) {
            const lithiumFile = saveBase64File(db, {
                houseNumber: job.houseNumber,
                fileType: "LithiumDocument",
                base64: payload.lithiumDocBase64,
                mimeType: payload.mimeType || "image/jpeg"
            });
            job.lithiumDocumentFileIds = [ ...new Set([ ...(job.lithiumDocumentFileIds || []), lithiumFile?.fileId || "attached" ]) ];
        }
        job.documentValidated = true;
        job.documentValidatedAt = nowIso();
        autoStartStep(job, "outbound_terminal", "Terminal Check, Weight & X-Ray", payload.userId, job.documentValidatedAt);
        if (Array.isArray(payload.terminalDocChecklist)) {
            job.terminalDocChecklist = payload.terminalDocChecklist;
        }
        job.updatedAt = nowIso();
        logActivity(db, {
            houseNumber: job.houseNumber,
            activityType: "TerminalDocValidated",
            terminalDocChecklist: job.terminalDocChecklist
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/wh3-dispatch-check") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตรวจปล่อยออกจาก WH3" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (/^อื่นๆ\s*:?\s*$/.test(String(payload.terminalDestination || "").trim())) return sendJson(res, 422, { error: "เลือกปลายทาง \"อื่นๆ\" แล้ว กรุณาระบุชื่อคลังที่จะไป" });
        const terminal = normalizeTerminal(payload.terminalDestination || job.terminalDestination || job.destination || "TG");
        const required = requiredWh3Checklist(job);
        const checked = Array.isArray(payload.checklist) ? payload.checklist : [];
        const missing = required.filter(item => !checked.includes(item));
        if (missing.length) {
            return sendJson(res, 422, {
                error: `เอกสาร WH3 ก่อนออกยังไม่ครบ: ${missing.map(item => WH3_DOCUMENT_LABELS[item] || item).join(", ")}`,
                missing: missing,
                required: required.map(key => ({
                    key: key,
                    label: WH3_DOCUMENT_LABELS[key] || key
                }))
            });
        }
        const now = nowIso();
        saveBase64Files(db, {
            houseNumber: job.houseNumber,
            fileType: "WH3PreDispatchEvidence",
            files: payload.evidenceFiles
        });
        Object.assign(job, {
            terminalDestination: terminal,
            wh3PreDispatchChecklist: checked,
            wh3PreDispatchReady: true,
            wh3PreDispatchAt: now,
            wh3PreDispatchBy: payload.userId || "",
            wh3PreDispatchNote: payload.note || "",
            documentReadyAt: now,
            documentReadyBy: payload.userId || "",
            status: job.status === "ReadyForTerminal" ? "ReadyForTerminal" : job.status,
            terminalProfileNote: TERMINAL_PROFILES[terminal]?.note || "",
            updatedAt: now
        });
        autoStartStep(job, "outbound_delivery", "WH3 Dispatch & Delivery", payload.userId, now);
        logActivity(db, {
            houseNumber: job.houseNumber,
            userId: payload.userId,
            activityType: "WH3PreDispatchChecked",
            terminalDestination: terminal,
            checklist: checked
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            terminalProfile: TERMINAL_PROFILES[terminal]
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/transfer-form/pdf") {
        const actor=requireSessionRole(db,req,["Admin","Executive","WH3_TeamLeader","WH_Staff","Team_Transport","Terminal","Billing"]);
        if(!actor)return sendJson(res,403,{error:"ไม่มีสิทธิ์ดาวน์โหลด Cargo Transfer PDF"});
        const payload=await parseBody(req);
        try {
            const models=cargoTransferPdf.select(db,payload?.houses,findJob);
            const pdf=await cargoTransferPdf.render(models);
            const name=String(payload.houses[0]).replace(/[^A-Za-z0-9-]/g,'').slice(0,64);
            res.writeHead(200,{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="Cargo-Transfer-${name}.pdf"`,"Content-Length":pdf.length,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});
            res.end(pdf);return;
        }catch(error){if(!error.statusCode)console.error('Cargo Transfer PDF generation failed',error);return sendJson(res,error.statusCode||500,{error:error.statusCode?error.message:"สร้าง PDF ไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ"});}
    }
    if (req.method === "POST" && pathname === "/api/outbound/transfer-form") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport", ...(payload.action === "record" ? ["Terminal"] : []) ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ออก Cargo Transfer Form" });
        payload.userId = actor.id;
        let houses, jobs, details;
        try { ({ houses, jobs, details } = cargoTransfer.prepare(db, payload, findJob)); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        const issuedAt = nowIso();
        const document = payload.action === "issue" ? cargoTransfer.snapshot(jobs, payload, issuedAt, actor.id) : null;
        jobs.forEach(job => {
            if (payload.action === "record") {
                job.cargoTransferDetailsHistory = [...(job.cargoTransferDetailsHistory || []), {before:job.cargoTransferDetails || null, at:issuedAt, by:actor.id}];
                job.cargoTransferDetails = {...(job.cargoTransferDetails || {}), ...details, updatedAt:issuedAt, updatedBy:actor.id};
            } else if (payload.action === "return") {
                saveBase64File(db, {
                    houseNumber: job.houseNumber,
                    fileType: "CargoTransferReturned",
                    base64: payload.imageBase64,
                    mimeType: payload.mimeType || "image/jpeg"
                });
                job.cargoTransferReturnedAt = issuedAt;
            } else {
                saveBase64Files(db, {
                    houseNumber: job.houseNumber,
                    fileType: "CargoTransferPermit",
                    files: payload.permitFiles
                });
                saveBase64Files(db, {
                    houseNumber: job.houseNumber,
                    fileType: "CargoTransferLithium",
                    files: payload.lithiumFiles
                });
                Object.assign(job, {
                    cargoTransferDocument: document,
                    cargoTransferIssuedAt: issuedAt,
                    cargoTransferGroup: houses,
                    cargoTransferDate: payload.transferDate || "",
                    cargoTransferTime: payload.transferTime || "",
                    cargoTransferFrom: payload.transferFrom || "WH3",
                    terminalDestination: payload.transferTo || job.destination || "TG",
                    aotDriverName: payload.driverName || job.driverName || "",
                    aotVehiclePlate: payload.vehiclePlate || job.vehiclePlate || "",
                    outboundDriverId: outboundDriverLeg.linkFor(db.users, job, payload),
                    aotVehicleType: payload.vehicleType || "",
                    cargoTransferReleaseBy: payload.releaseBy || "",
                    eiBarcodeReference: payload.eiBarcodeReference || ""
                });
                job.cargoTransferPermitAttached = Array.isArray(payload.permitFiles) && payload.permitFiles.length > 0;
                job.cargoTransferLithiumAttached = Array.isArray(payload.lithiumFiles) && payload.lithiumFiles.length > 0;
            }
            job.updatedAt = issuedAt;
            logActivity(db, {
                houseNumber: job.houseNumber,
                userId: payload.userId,
                activityType: payload.action === "record" ? "CargoTransferDetailsUpdated" : payload.action === "return" ? "CargoTransferReturned" : "CargoTransferIssued"
            });
        });
        if (payload.action === "issue") {
            try { await srsAlerts.cargoTransferIssued(db, createAlert, jobs, payload); } catch (error) { console.warn("WH pick list alert failed", error.message); }
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            jobs: jobs.map(normalizeJob),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/picking") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์หยิบสินค้าออกคลัง" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (job.locationId && !job.outboundFoundAt) {
            return sendJson(res, 409, {
                error: "ต้องยืนยัน Location และสแกนป้ายสินค้าก่อนเบิก"
            });
        }
        try { shippingGuards.pick(db, job); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        saveBase64Files(db, {
            houseNumber: job.houseNumber,
            fileType: "OutboundDocument",
            files: payload.documentFiles
        });
        job.cargoTransferNote = payload.note || job.cargoTransferNote || "";
        job.status = "OutboundPicking";
        job.outboundPickedAt = nowIso();
        autoStartStep(job, "outbound_picking", "Picking", payload.userId, job.outboundPickedAt);
        if (job.locationId) {
            const location = db.locations.find(item => item.id === job.locationId);
            if (location) {
                location.status = "Available";
                location.currentHouseId = "";
            }
            const wmLocsPick = warehouseMapLocations(db);
            const wmLocPick = wmLocsPick.find(l => (l.code || l.id) === job.locationId || l.id === job.locationId);
            if (wmLocPick) {
                wmLocPick.occupiedBy = (wmLocPick.occupiedBy || []).filter(o => o.houseNumber !== job.houseNumber);
            }
            job.releasedLocationId = job.locationId;
            job.locationReleasedAt = nowIso();
        }
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "OutboundPicking"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/confirm-location") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันตำแหน่งสินค้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        const scannedHouse = String(payload.scannedHouse || "").trim().toUpperCase();
        const expectedHouse = String(job.houseNumber || "").trim().toUpperCase();
        if (!scannedHouse || scannedHouse !== expectedHouse) {
            return sendJson(res, 409, {
                error: `ป้ายที่สแกนไม่ตรงกับ House ${job.houseNumber}`
            });
        }
        job.outboundFoundAt = nowIso();
        autoStartStep(job, "outbound_locate", "Locate", payload.userId, job.outboundFoundAt);
        job.outboundFoundBy = payload.userId || "";
        job.status = "OutboundLocated";
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "OutboundLocationFound"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/ei-approve") {
        const payload = await parseBody(req);
        // WH3 may finish this step by attaching the paper EI signed (no EI account needed).
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "EI_Customer", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์อนุมัติ EI" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { eiScope.assertJobs(eiScope.scopeFor(actor), [ job ]); } catch (error) { return sendJson(res, error.statusCode || 403, { error: error.message }); }
        if (!job.outboundPickedAt) return sendJson(res, 409, {
            error: "ต้องยืนยันเบิกสินค้าก่อนแนบเอกสาร EI เซ็น"
        });
        if (!payload.imageBase64) return sendJson(res, 422, {
            error: "ต้องแนบรูปเอกสารที่ EI เซ็น"
        });
        saveBase64File(db, {
            houseNumber: job.houseNumber,
            fileType: "EISignProof",
            base64: payload.imageBase64,
            mimeType: payload.mimeType || "image/jpeg"
        });
        job.eiApproved = true;
        job.eiApprovedAt = nowIso();
        job.eiApprovedBy = actor.id;
        job.eiApprovalSource = actor.role === "EI_Customer" ? "ei-account" : "signed-paper";
        job.status = "EIApproved";
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "EIApproved",
            note: job.eiApprovalSource === "signed-paper" ? "แนบเอกสารที่ EI เซ็นแล้ว" : payload.note
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/aot-booking") {
        const payload = await parseBody(req);
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!job.eiApproved) return sendJson(res, 409, {
            error: "ต้องแนบรูปเอกสารที่ EI เซ็นก่อนจองคิว AOT"
        });
        if (!job.wh3PreDispatchReady) return sendJson(res, 409, {
            error: "ติ๊กเช็กเอกสารตัวจริง WH3 ให้ครบ แล้วกด ยืนยันเอกสาร WH3 ครบ ก่อนจองคิว"
        });
        const actor = sessionUser(db, req);
        const canBook = actor && [ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport" ].includes(actor.role);
        const canApprove = actor && [ "Admin", "Executive", "WH3_TeamLeader" ].includes(actor.role);
        if (!canBook || payload.approved && !canApprove) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จองหรืออนุมัติคิว AOT" });
        if (payload.changeDriver === true) {
            let changed;
            try { changed = outboundDriverLeg.changeDriver(db, actor, job, payload, nowIso()); }
            catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
            for (const item of changed.jobs) logActivity(db, { houseNumber: item.houseNumber, userId: actor.id, activityType: "OutboundDriverChanged", note: `${item.aotDriverName} · ${item.aotVehiclePlate}` });
            writeDb(db);
            return sendJson(res, 200, { ok: true, reprint: changed.reprint, houses: changed.jobs.map(item => item.houseNumber), job: normalizeJob(job), ...mutationDashboard(req, db) });
        }
        let pickedDriver = null;
        try { if (payload.outboundDriverId && !payload.approved) pickedDriver = outboundDriverLeg.picked(db.users, payload.outboundDriverId); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (pickedDriver) payload.driverName = pickedDriver.name;
        if (payload.approved && job.aotApprovedAt) return sendJson(res, 200, { ok: true, idempotent: true, job: normalizeJob(job), ...mutationDashboard(req, db) });
        const aotQueueNo = String(payload.aotQueueNo || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
        if (aotQueueNo && aotQueueNo !== job.aotQueueNo && !payload.approved && job.aotBookedAt) {
            job.aotQueueNo = aotQueueNo;
            job.updatedAt = nowIso();
            writeDb(db);
        }
        if (!payload.approved && job.aotBookedAt) return sendJson(res, 200, { ok: true, idempotent: true, job: normalizeJob(job), ...mutationDashboard(req, db) });
        if (payload.approved && !job.aotBookedAt) return sendJson(res, 409, {
            error: "ต้องจองคิว AOT ก่อนอนุมัติ"
        });
        if (/^อื่นๆ\s*:?\s*$/.test(String(payload.terminalDestination || "").trim())) return sendJson(res, 422, { error: "เลือกปลายทาง \"อื่นๆ\" แล้ว กรุณาระบุชื่อคลังที่จะไป" });
        const terminal = normalizeTerminal(payload.terminalDestination || job.terminalDestination || job.destination || "TG");
        const workflowStatus = payload.approved ? "TerminalConfirmed" : "BookingRequested";
        payload.userId = actor.id;
        const event = {
            at: nowIso(),
            status: workflowStatus,
            terminal: terminal,
            userId: payload.userId || "",
            vehiclePlate: payload.vehiclePlate || "",
            driverName: payload.driverName || ""
        };
        Object.assign(job, {
            terminalDestination: terminal,
            ...outboundTiming.booking(job, payload),
            outboundDriverId: pickedDriver ? pickedDriver.id : outboundDriverLeg.linkFor(db.users, job, payload),
            aotQueueStatus: payload.approved ? "Approved" : "Booked",
            ...(aotQueueNo ? { aotQueueNo } : {}),
            aotBookedAt: job.aotBookedAt || nowIso(),
            aotApprovedAt: payload.approved ? nowIso() : job.aotApprovedAt,
            status: payload.approved ? "AOTQueueApproved" : "AOTQueueBooked",
            terminalWorkflowStatus: workflowStatus,
            terminalProfileNote: TERMINAL_PROFILES[terminal]?.note || "",
            updatedAt: nowIso()
        });
        job.terminalWorkflowEvents ||= [];
        job.terminalWorkflowEvents.push(event);
        logActivity(db, {
            ...payload,
            activityType: payload.approved ? "AOTQueueApproved" : "AOTQueueBooked"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "GET" && pathname === "/api/outbound/drivers") {
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูรายชื่อคนขับขาออก" });
        return sendJson(res, 200, { drivers: outboundDriverLeg.choices(db.users) });
    }
    if (req.method === "GET" && pathname === "/api/outbound/driver-leg") {
        const actor = requireSessionRole(db, req, [ "Driver", "Admin", "Executive" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูงานขาออกของคนขับ" });
        return sendJson(res, 200, { runs: outboundDriverLeg.runsFor(db, actor.id), rejects: terminalReject.forDriver(db, actor.id), ...(actor.role === "Driver" ? { pickupSignature: driverPickupSignal.signature(db, actor.id) } : {}) });
    }
    if (req.method === "POST" && pathname === "/api/outbound/driver-leg") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Driver", "Admin", "Executive" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกงานขาออกของคนขับ" });
        let result;
        try { result = outboundDriverLeg.record(db, actor, payload, nowIso(), (job, fileType, files) => saveBase64Files(db, { houseNumber: job.houseNumber, fileType, files })); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!result.idempotent) {
            for (const job of result.jobs) logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: outboundDriverLeg.EVENTS[payload.event].activity });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, idempotent: result.idempotent, houses: result.jobs.map(job => job.houseNumber), runs: outboundDriverLeg.runsFor(db, actor.id) });
    }
    if (req.method === "POST" && pathname === "/api/outbound/qc") {
        const outboundQc = require("./outbound-qc.cjs");
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, outboundQc.ROLES);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตรวจ QC ขาออก" });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        let result;
        try { result = outboundQc.save(db, job, actor, payload, nowIso(), files => saveBase64Files(db, { houseNumber: job.houseNumber, fileType: "OutboundQcPhoto", files })); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!result.replayed) {
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: job.outboundQc.passed ? "OutboundQcPassed" : "OutboundQcFailed", note: job.outboundQc.note });
            if (!job.outboundQc.passed) await createAlert(db, `QC ขาออกไม่ผ่าน House ${job.houseNumber}: ${job.outboundQc.note}`, "warning", { houseNumber: job.houseNumber });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, replayed: result.replayed, job: normalizeJob(job), ...mutationDashboard(req, db) });
    }
    if (req.method === "POST" && pathname === "/api/outbound/terminal-reject") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Terminal", "WH3_TeamLeader", "WH_Staff", "Driver" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการงาน Reject" });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        let result;
        const at = nowIso();
        try { result = terminalReject.act(db, actor, job, payload, at, (fileType, files) => saveBase64Files(db, { houseNumber: job.houseNumber, fileType, files })); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!result.replayed) {
            job.updatedAt = at;
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: terminalReject.ACTIONS[payload.action].activity, note: payload.action === "stored" ? `${job.terminalReject.storedLocation} · ${job.terminalReject.storedNote}` : job.terminalReject?.note || "" });
            if (result.alert) await createAlert(db, result.alert, "warning", { houseNumber: job.houseNumber });
            writeDb(db);
        }
        if (actor.role === "Driver") return sendJson(res, 200, { ok: true, replayed: result.replayed, rejects: terminalReject.forDriver(db, actor.id) });
        return sendJson(res, 200, { ok: true, replayed: result.replayed, job: normalizeJob(job), ...mutationDashboard(req, db) });
    }
    if (req.method === "POST" && pathname === "/api/outbound/load-bay") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, outboundActionAccess.loadBayRoles(payload));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกการโหลดเข้า Terminal" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!job.aotApprovedAt) return sendJson(res, 409, {
            error: "คิว AOT ต้องได้รับอนุมัติก่อนโหลดสินค้า"
        });
        try { shippingGuards.load(job, payload); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        const terminal = normalizeTerminal(job.terminalDestination || payload.terminalDestination || job.destination || "TG");
        const progressedStatuses = [ "TerminalArrived", "WeightDimensionRecorded", "XRayPassed", "PackingConsolidation", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ];
        const alreadyArrived = Boolean(!payload.phase && payload.arrived && (job.terminalArrivedAt || progressedStatuses.includes(job.status)));
        const alreadyLoaded = Boolean(!payload.phase && !payload.arrived && (job.goodsLoadedAt || [ "GoodsLoaded", ...progressedStatuses ].includes(job.status)));
        if (alreadyArrived || alreadyLoaded) {
            job.terminalDestination = terminal;
            job.updatedAt = nowIso();
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                idempotent: true,
                job: normalizeJob(job),
                ...mutationDashboard(req, db)
            });
        }
        let timing;
        const milestoneAt = nowIso();
        try { if (payload.phase !== "queue") outboundDriverLeg.requireDriver(job); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        try { timing = outboundTiming.prepare(job, payload, milestoneAt); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (payload.phase) {
            if (!timing.idempotent) {
                Object.assign(job, timing.patch, { updatedAt: milestoneAt });
                logActivity(db, { ...payload, activityType: timing.activity });
                writeDb(db);
            }
            return sendJson(res, 200, { ok: true, idempotent: !!timing.idempotent, job: normalizeJob(job), ...mutationDashboard(req, db) });
        }
        if (!payload.arrived && !payload.imageBase64) return sendJson(res, 422, {
            error: "ต้องถ่ายรูปรถก่อนปิดท้าย"
        });
        if (!payload.arrived) saveBase64File(db, {
            houseNumber: job.houseNumber,
            fileType: "PreLoadPhoto",
            base64: payload.imageBase64,
            mimeType: payload.mimeType || "image/jpeg"
        });
        const workflowStatus = payload.arrived ? "ArrivedAtTerminal" : "VehicleQueued";
        job.status = payload.arrived ? "TerminalArrived" : "GoodsLoaded";
        job.goodsLoadedAt = job.goodsLoadedAt || nowIso();
        job.terminalArrivedAt = payload.arrived ? nowIso() : job.terminalArrivedAt;
        if (payload.arrived && !timing.idempotent) { try { await srsAlerts.arrivedTerminal(db, createAlert, job, terminal); } catch (error) { console.warn("EI terminal alert failed", error.message); } }
        Object.assign(job, timing.patch);
        job.terminalDestination = terminal;
        job.terminalWorkflowStatus = workflowStatus;
        job.terminalWorkflowEvents ||= [];
        job.terminalWorkflowEvents.push({
            at: nowIso(),
            status: workflowStatus,
            terminal: terminal,
            userId: payload.userId || ""
        });
        if (terminal === "BFS" && workflowStatus === "VehicleQueued") {
            job.terminalRiskFlag = true;
            job.terminalRiskReason = "BFS queue/trailer parking needs monitoring";
        }
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: payload.arrived ? "TerminalArrived" : "GoodsLoaded"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/weigh-start") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Terminal" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เริ่มชั่งสินค้า" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { workflowIntegrity.terminal(job, payload, false); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (job.weighStartedAt && !job.weighEndedAt) return sendJson(res, 200, { ok: true, idempotent: true, weighStartedAt: job.weighStartedAt });
        const terminal = normalizeTerminal(job.terminalDestination || payload.terminalDestination || job.destination || "TG");
        job.weighStartedAt = nowIso();
        autoStartStep(job, "outbound_terminal", "Terminal Check, Weight & X-Ray", payload.userId, job.weighStartedAt);
        job.unloadingStartedAt = job.unloadingStartedAt || job.weighStartedAt;
        job.terminalWorkflowStatus = "UnloadingStarted";
        job.terminalDestination = terminal;
        job.terminalWorkflowEvents ||= [];
        job.terminalWorkflowEvents.push({
            at: job.weighStartedAt,
            status: "UnloadingStarted",
            terminal: terminal,
            userId: payload.userId || ""
        });
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "WeighStart"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            weighStartedAt: job.weighStartedAt
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/weight-dimension") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Terminal" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกน้ำหนักและขนาด" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { workflowIntegrity.terminal(job, payload, true); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        job.terminalWeight = payload.weight || (payload.packing ? job.terminalWeight : "");
        job.terminalDimension = payload.dimension || (payload.packing ? job.terminalDimension : "");
        // A corrective re-weigh can legitimately happen after X-Ray or even
        // after Loading Detail.  Keep the later workflow state intact so the
        // job does not disappear from Billing merely because its measurement
        // was corrected.
        const laterTerminalStates = new Set([ "XRayPassed", "PackingConsolidation", "ReadyForBilling", "BillingReviewed", "InvoiceDrafted", "InvoiceSent", "Billed" ]);
        if (payload.packing) job.status = "PackingConsolidation";
        else if (!laterTerminalStates.has(job.status)) job.status = "WeightDimensionRecorded";
        if (payload.packing) job.packingCompletedAt = nowIso();
        if (!payload.packing) {
        job.weighEndedAt = nowIso();
        job.unloadingCompletedAt = job.weighEndedAt;
        job.terminalWorkflowStatus = "UnloadingCompleted";
        job.terminalWorkflowEvents ||= [];
        job.terminalWorkflowEvents.push({
            at: job.weighEndedAt,
            status: "UnloadingCompleted",
            terminal: normalizeTerminal(job.terminalDestination || job.destination || "TG"),
            userId: payload.userId || ""
        });
        const startMs = new Date(job.unloadingStartedAt || job.weighStartedAt || job.terminalArrivedAt || job.weighEndedAt).getTime();
        const endMs = new Date(job.weighEndedAt).getTime();
        const terminal = normalizeTerminal(job.terminalDestination || job.destination || "TG");
        if (!isNaN(startMs) && !isNaN(endMs)) {
            job.unloadingMinutes = Math.max(0, Math.round((endMs - startMs) / 6e4));
            job.terminalSlaMinutes = TERMINAL_PROFILES[terminal]?.slaMinutes || 180;
            job.terminalSlaStatus = job.unloadingMinutes > job.terminalSlaMinutes ? "OverSLA" : "WithinSLA";
        }
        }
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "WeightDimension"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/xray") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Terminal" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกผล X-Ray" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        try { shippingGuards.xray(job, payload); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        Object.assign(job, outboundTiming.xray(job, payload, nowIso()));
        job.xrayStatus = payload.hold ? "Hold" : payload.passed ? "Passed" : "Failed";
        job.requiresRescan = Boolean(payload.requiresRescan);
        job.status = job.xrayStatus === "Passed" ? "XRayPassed" : payload.hold ? "XRayHold" : "ReXRayRequired";
        if (job.status === "ReXRayRequired" || job.status === "XRayHold") {
            job.reXrayReason = payload.reason || payload.reXrayReason || job.reXrayReason || "";
            job.reXrayCount = Number(job.reXrayCount || 0) + 1;
            job.reXrayAt = nowIso();
            job.terminalWorkflowEvents ||= [];
            job.terminalWorkflowEvents.push({
                at: job.reXrayAt,
                status: job.status,
                terminal: normalizeTerminal(job.terminalDestination || job.destination || "TG"),
                reason: job.reXrayReason,
                userId: payload.userId || ""
            });
        }
        if (job.xrayStatus === "Passed") terminalInspection.inherit(db, job);
        job.updatedAt = nowIso();
        logActivity(db, {
            ...payload,
            activityType: "XRay",
            startTime: payload.startTime || nowIso(),
            endTime: nowIso()
        });
        if (job.requiresRescan) {
            await srsAlerts.reXray(db, createAlert, job);
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/outbound/terminal-inspection") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, terminalInspection.ROLES);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกค่าเปิดตรวจ" });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        let result;
        const at = nowIso();
        try { result = terminalInspection.save(db, job, actor, payload, at, bangkokDate(at)); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!result.replayed) {
            const { opened, pallets, price, amount } = result.answer;
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: "TerminalInspection", note: opened ? `เปิดตรวจ ${pallets} พาเลท × ${price} = ${amount} บาท` : "ไม่มีเปิดตรวจ" });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, replayed: result.replayed, inspection: result.answer, job: normalizeJob(job), ...mutationDashboard(req, db) });
    }
    if (req.method === "POST" && pathname === "/api/outbound/loading-detail") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Terminal" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์บันทึกรายละเอียดการโหลด" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        let flightJobs;
        try { flightJobs = shippingGuards.loading(db, job, payload); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (flightJobs.every(item => item.loadingDetailUploaded && item.terminalClosedAt)) return sendJson(res, 200, { ok: true, idempotent: true, ...mutationDashboard(req, db) });
        try { terminalInspection.assertAnswered(db, job); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        // SRS 4.5.1: Close Complete needs the ULD / pallet number seen in the photo.
        const uldNumber = String(payload.uldNumber || payload.trayNumber || "").trim().slice(0, 80);
        if (!uldNumber) return sendJson(res, 422, { error: "กรุณากรอกเลข ULD หรือ Pallet ที่เห็นในรูป ก่อนกด Close Complete" });
        if (payload.imageBase64) {
            saveBase64File(db, {
                houseNumber: job.houseNumber,
                fileType: "LoadingDetail_1",
                base64: payload.imageBase64,
                mimeType: payload.mimeType || "image/jpeg"
            });
        }
        if (payload.loadingImage2Base64) {
            saveBase64File(db, {
                houseNumber: job.houseNumber,
                fileType: "LoadingDetail_2",
                base64: payload.loadingImage2Base64,
                mimeType: payload.loadingImage2MimeType || "image/jpeg"
            });
        }
        if (Array.isArray(payload.palletPhotos)) {
            payload.palletPhotos.forEach((photo, idx) => {
                if (photo.base64) {
                    saveBase64File(db, {
                        houseNumber: job.houseNumber,
                        fileType: `PalletPhoto_${idx + 1}`,
                        base64: photo.base64,
                        mimeType: photo.mimeType || "image/jpeg"
                    });
                }
            });
        }
        job.trayNumber = payload.trayNumber || job.trayNumber || "";
        job.loadingDetailCount = payload.loadingDetailCount || 1;
        job.packingCompletedAt = job.packingCompletedAt || nowIso();
        for (const item of flightJobs) {
            terminalInspection.inherit(db, item);
            item.loadingDetailUploaded = true;
            item.readyForBilling = true;
            item.closingStatus = "LoadingDetailCompleted";
            item.terminalWorkflowEvents ||= [];
            item.terminalWorkflowEvents.push({
                at: nowIso(),
                status: "LoadingDetailCompleted",
                terminal: normalizeTerminal(item.terminalDestination || item.destination || "TG"),
                userId: payload.userId || ""
            });
            item.status = "ReadyForBilling";
            item.terminalClosedAt = nowIso();
            item.closeCompleteAt = item.terminalClosedAt;
            item.uldNumber = uldNumber;
            item.updatedAt = nowIso();
            logActivity(db,{houseNumber:item.houseNumber,userId:actor.id,activityType:'LoadingDetailClosed'});
        }
        await createAlert(db, `Close Complete (โหลดเสร็จ) ULD ${uldNumber} · Flight ${job.flightNo} · พร้อมวางบิล`, "info");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/billing/review-batch") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        const jobs = findPayloadJobs(db, payload);
        if (!jobs.length) return sendJson(res, 404, {
            error: "ไม่พบงานที่พร้อมวางบิลตามเงื่อนไข"
        });
        const invalid = jobs.filter(job => !job.readyForBilling && ![ "BillingReviewed", "InvoiceDrafted", "PendingBillingReview" ].includes(job.status));
        if (invalid.length) return sendJson(res, 409, {
            error: `งานยังไม่พร้อมวางบิล: ${invalid.map(job => job.houseNumber).join(", ")}`
        });
        const documentProblems = [];
        jobs.forEach(job => {
            const docs = billingDocumentStatus(db, job);
            // The physical documents must be matched before review (SRS 4.5.2).
            const ready = docs.ready && billingMatch.isMatched(job);
            if (!billingMatch.isMatched(job)) docs.blockers = [ ...docs.blockers, "physical_documents_not_matched" ];
            job.billingReviewStatus = ready ? "Reviewed" : "PendingBillingReview";
            job.billingReviewNote = payload.groupName || "Batch review";
            job.billingDocuments = docs;
            job.status = ready ? "BillingReviewed" : "PendingBillingReview";
            job.updatedAt = nowIso();
            job.billingReviewedAt = job.updatedAt;
            job.billingReviewedBy = payload.userId || "";
            if (!ready) documentProblems.push({
                houseNumber: job.houseNumber,
                documents: docs
            });
        });
        writeDb(db);
        return sendJson(res, documentProblems.length ? 422 : 200, {
            ok: !documentProblems.length,
            ...(documentProblems.length ? { error: billingMatch.problemsMessage(documentProblems) } : {}),
            reviewed: jobs.length - documentProblems.length,
            documentProblems: documentProblems,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/billing/generate-batch") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        let jobs;
        try {
            jobs = workflowIntegrity.selection(db, payload, findJob);
            workflowIntegrity.billing(db, jobs, payload, billingDocumentStatus, { batch: true });
        } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!jobs.length) return sendJson(res, 404, {
            error: "ไม่พบงานที่พร้อมวางบิลตามเงื่อนไข"
        });
        const customerIds = [ ...new Set(jobs.map(job => job.customerId).filter(Boolean)) ];
        if (customerIds.length !== 1) return sendJson(res, 409, {
            error: "Invoice รวมต้องเป็นลูกค้ารายเดียวกันเท่านั้น"
        });
        const notReviewed = jobs.filter(job => job.billingReviewStatus !== "Reviewed" && job.status !== "BillingReviewed");
        if (notReviewed.length) return sendJson(res, 409, {
            error: `ตรวจเอกสารก่อน: ${notReviewed.map(job => job.houseNumber).join(", ")}`
        });
        const customer = invoiceDocument.customerForDraft(db,jobs[0],payload);
        const bill = {
            id: `INV-${(new Date).getFullYear()}-${String(db.billing.length + 1).padStart(4, "0")}`,
            batch: true,
            testOnly: payload.testOnly===true,
            billingAddress: customer?.address || "",
            houseNumber: jobs[0].houseNumber,
            houseNumbers: jobs.map(job => job.houseNumber),
            customerId: customerIds[0],
            customerName: customer?.name || jobs[0].customerName,
            billingEmail: customer?.billingEmail || "",
            billingMonth: payload.billingMonth || "",
            billingPeriod: payload.billingPeriod || "FullMonth",
            billingPlan: payload.billingPlan || "General",
            tripCount: workflowIntegrity.tripCount(jobs, payload),
            amount: payload.amount != null && String(payload.amount).trim() !== "" ? Number(payload.amount) : require("../../public/legacy/transport-round-core.js").batchAmount(jobs.flatMap(require("./split-legs.cjs").billingTrips)),
            draftedAt: nowIso(),
            dueDate: new Date(Date.now() + Number(customer?.creditTerm || 0) * 864e5).toISOString(),
            status: "Draft"
        };
        bill.pdfUrl = generateBatchInvoiceHtml(db, bill, jobs, customer);
        db.billing.push(bill);
        jobs.forEach(job => {
            job.status = "InvoiceDrafted";
            job.invoiceId = bill.id;
            job.billingStatus = "InvoiceDrafted";
            job.updatedAt = nowIso();
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            bill: bill,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/billing/refresh-document") {
        const payload=await parseBody(req);
        try {
            const plan=invoiceDocument.refreshPlan(db,sessionUser(db,req),payload);
            plan.bill.billingAddress=plan.customer.address;
            generateInvoiceHtml(db,plan.bill,plan.job,plan.customer);
            writeDb(db);
            return sendJson(res,200,{ok:true,invoiceId:plan.bill.id,houseNumber:plan.job.houseNumber,pdfUrl:plan.bill.pdfUrl});
        } catch(error) { return sendJson(res,error.statusCode||409,{error:error.message}); }
    }
    if (req.method === "POST" && pathname === "/api/billing/generate") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        // A job opened without a charge: Billing types the amount when creating the invoice.
        if (payload.amount != null && String(payload.amount).trim() !== "" && !(Number(job.amount) > 0)) {
            const amount = Number(String(payload.amount).replace(/,/g, ""));
            if (!Number.isFinite(amount) || amount < 0) return sendJson(res, 422, { error: "ยอดค่าขนส่งต้องเป็นตัวเลขไม่ติดลบ" });
            job.amount = String(amount);
            job.amountSetAtBilling = { by: actor.id, at: nowIso(), amount: amount };
        }
        try { workflowIntegrity.billing(db, [job], payload, billingDocumentStatus); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        if (!job.readyForBilling) return sendJson(res, 409, {
            error: "งานนี้ยังไม่พร้อมวางบิล"
        });
        const docs = billingDocumentStatus(db, job);
        if (job.billingReviewStatus !== "Reviewed" && !payload.forceDraft) {
            return sendJson(res, 409, {
                error: "ตรวจเอกสารวางบิลให้ครบก่อนออก Invoice"
            });
        }
        const customer = invoiceDocument.customerForDraft(db,job,payload);
        const bill = {
            id: `INV-${(new Date).getFullYear()}-${String(db.billing.length + 1).padStart(4, "0")}`,
            testOnly: payload.testOnly===true,
            billingAddress: customer?.address || "",
            houseNumber: job.houseNumber,
            customerId: job.customerId,
            customerName: customer ? customer.name : job.customerName,
            billingEmail: customer ? customer.billingEmail : "",
            amount: Number(job.amount || 0),
            draftedAt: nowIso(),
            dueDate: new Date(Date.now() + Number(customer?.creditTerm || 0) * 864e5).toISOString(),
            status: "Draft",
            documentStatus: docs
        };
        bill.pdfUrl = generateInvoiceHtml(db, bill, job, customer);
        db.billing.push(bill);
        job.status = "InvoiceDrafted";
        job.invoiceId = bill.id;
        job.billingStatus = "InvoiceDrafted";
        job.updatedAt = nowIso();
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            bill: bill,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/admin/close-departed-jobs") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        let result;
        try { result = closeDeparted.close(db, actor, payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (!result.dryRun && result.count) {
            logActivity(db, { userId: actor.id, activityType: "DepartedJobsClosed", note: `${result.count} ใบงาน เลยเวลาบินแล้ว ส่งออกนอกระบบ · ${JSON.stringify(result.byStatus)}` });
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "POST" && pathname === "/api/admin/cancel-job") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        let result;
        try { result = adminCancel.cancel(db, actor, payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        logActivity(db, { houseNumber: result.job.houseNumber, userId: actor.id, activityType: "JobCancelledByAdmin", note: `${result.previousStatus} → Cancelled · ${result.job.cancelReason}` });
        writeDb(db);
        return sendJson(res, 200, { ok: true, job: normalizeJob(result.job) });
    }
    if (req.method === "POST" && pathname === "/api/jobs/customs-cancel") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        let result;
        try { result = customsReturn.cancel(db, actor, payload, nowIso(), (houseNumber, fileType, files) => saveBase64Files(db, { houseNumber, fileType, files })); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        logActivity(db, { houseNumber: result.job.houseNumber, userId: actor.id, activityType: "CancelledAfterCustoms", note: result.job.cancelReason });
        logActivity(db, { houseNumber: result.returnJob.houseNumber, userId: actor.id, activityType: "ReturnJobCreated", note: `ตีกลับจาก ${result.job.houseNumber}` });
        try {
            await srsAlerts.notify(db, createAlert, { kind: "Customs-Return", title: "ยกเลิกหลังผ่านศุลกากร", severity: "warning", roles: [ "Team_Transport", "CS", "Billing", "Admin" ], houseNumber: result.job.houseNumber,
                message: `ยกเลิก House ${result.job.houseNumber} หลังผ่านศุลกากร (${result.job.customsCancellation.categoryLabel}) · สร้างงานตีกลับ ${result.returnJob.houseNumber} รอจัดรถ${result.job.customsCancellation.chargeable ? " · เรียกเก็บค่าบริการ" : ""}` });
        } catch (error) { console.warn("customs return alert failed", error.message); }
        writeDb(db);
        return sendJson(res, 200, { ok: true, job: normalizeJob(result.job), returnJob: normalizeJob(result.returnJob) });
    }
    if (req.method === "GET" && pathname === "/api/jobs/cancellation-stats") {
        const viewer = sessionUser(db, req);
        if (!viewer || ![ "Admin", "Executive", "Billing", "CS", "Team_Transport" ].includes(viewer.role)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูสถิติการยกเลิก" });
        const month = new URL(req.url, "http://localhost").searchParams.get("month") || "";
        return sendJson(res, 200, { ok: true, ...customsReturn.stats(db, /^\d{4}-\d{2}$/.test(month) ? month : "") });
    }
    if (req.method === "POST" && pathname === "/api/billing/match") {
        const payload = await parseBody(req);
        let jobs;
        try { jobs = billingMatch.match(db, sessionUser(db, req), payload, nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        for (const job of jobs) logActivity(db, { houseNumber: job.houseNumber, userId: job.physicalDocMatch.by, activityType: job.physicalDocMatch.matched ? "PhysicalDocMatched" : "PhysicalDocMismatch", note: job.physicalDocMatch.note });
        writeDb(db);
        return sendJson(res, 200, { ok: true, jobs: jobs.map(normalizeJob), ...mutationDashboard(req, db) });
    }
    if (req.method === "POST" && pathname === "/api/billing/review") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        if (!job.readyForBilling && job.status !== "InvoiceDrafted") {
            return sendJson(res, 409, {
                error: "งานนี้ไม่อยู่ในคิววางบิล"
            });
        }
        const docs = billingDocumentStatus(db, job);
        const approved = payload.status === "Reviewed";
        if (approved && !billingMatch.isMatched(job)) {
            return sendJson(res, 422, { error: "ยังไม่ได้ Match เอกสารฉบับจริงกับรูปในระบบ กด Match ก่อนตรวจผ่าน", docs: docs });
        }
        if (approved && !docs.ready) {
            return sendJson(res, 422, {
                error: billingMatch.problemsMessage([ { houseNumber: job.houseNumber, documents: docs } ]),
                docs: docs
            });
        }
        job.billingReviewStatus = approved ? "Reviewed" : "PendingBillingReview";
        job.billingReviewNote = payload.note || "";
        job.billingDocuments = docs;
        job.status = approved ? "BillingReviewed" : "PendingBillingReview";
        job.updatedAt = nowIso();
        job.billingReviewedAt = job.updatedAt;
        job.billingReviewedBy = payload.userId || "";
        await createAlert(db, approved ? `เอกสารพร้อมวางบิล: ${job.houseNumber}` : `พักรายการวางบิล: ${job.houseNumber}`, approved ? "info" : "warning");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            docs: docs,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/billing/send-email") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        let bill = db.billing.find(item => item.id === payload.invoiceId);
        // Recover from a stale Render worker.  The invoice may already have
        // been created by a concurrent request and committed to Supabase.
        if (!bill && sharedStateEnabled()) {
            await loadDbFromSupabase();
            db = readDb();
            bill = db.billing.find(item => item.id === payload.invoiceId);
        }
        if (!bill) return sendJson(res, 404, {
            error: "ไม่พบ Invoice นี้"
        });
        try {
            if (billingClose.emailPlan(bill)) return sendJson(res, 200, { ok: true, idempotent: true, bill, ...mutationDashboard(req, db) });
        } catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        const emailAttachments = saveBase64Files(db, {
            houseNumber: bill.houseNumber,
            fileType: "InvoiceEmailAttachment",
            files: payload.emailFiles
        });
        bill.emailAttachments = [ ...bill.emailAttachments || [], ...emailAttachments.map(file => ({
            fileId: file.fileId,
            url: file.url,
            mimeType: file.mimeType,
            createdAt: file.createdAt
        })) ];
        const delivery = await deliverInvoiceEmail(bill, bill.emailAttachments.map(item => item.url));
        bill.status = delivery.delivered ? "Sent" : "EmailQueued";
        bill.emailDeliveryStatus = delivery.status;
        bill.sentAt = nowIso();
        const billJobs = (bill.houseNumbers || [ bill.houseNumber ]).map(houseNumber => findJob(db, houseNumber)).filter(Boolean);
        billJobs.forEach(job => {
            job.status = "InvoiceSent";
            job.billingStatus = "InvoiceSent";
            job.updatedAt = nowIso();
        });
        await createAlert(db, `${delivery.delivered ? "Invoice sent" : "Invoice queued"}: ${bill.id} to ${bill.billingEmail} (${bill.emailAttachments.length} attachments)`, "info");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            bill: bill,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/billing/mark-billed") {
        const payload = await parseBody(req);
        const actor = requireBillingActor(sessionUser(db, req));
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดำเนินการวางบิล" });
        payload.userId = actor.id;
        // Refresh even when a warm worker has an older Draft for this invoice.
        const closedBill = db.billing.find(item => item.id === payload.invoiceId && item.status === "Billed");
        if (closedBill) return sendJson(res, 200, { ok: true, bill: closedBill, ...mutationDashboard(req, db) });
        if (sharedStateEnabled()) {
            await loadDbFromSupabase();
            db = readDb();
        }
        let bill = db.billing.find(item => item.id === payload.invoiceId);
        // Same stale-worker recovery as email delivery: never reject a
        // committed invoice just because this request landed on another
        // warm process.
        if (!bill && sharedStateEnabled()) {
            await loadDbFromSupabase();
            db = readDb();
            bill = db.billing.find(item => item.id === payload.invoiceId);
        }
        if (!bill) return sendJson(res, 404, {
            error: "ไม่พบ Invoice นี้"
        });
        if (billingClose.closeInvoice(db, bill, { nowIso, findJob })) {
            await createAlert(db, `Billed: ${bill.id}`, "info");
            writeDb(db);
        }
        return sendJson(res, 200, {
            ok: true,
            bill: bill,
            ...mutationDashboard(req, db)
        });
    }
    if (req.method === "POST" && pathname === "/api/customers/upsert") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Billing", "CS" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์แก้ไขข้อมูลลูกค้า" });
        const name = String(payload.name || "").trim();
        if (!name) return sendJson(res, 400, {
            error: "กรุณาระบุชื่อลูกค้า"
        });
        let customer = payload.id ? db.customers.find(item => item.id === payload.id) : null;
        if (!customer) {
            customer = db.customers.find(item => item.name.toLowerCase() === name.toLowerCase());
        }
        if (!customer) {
            customer = getOrCreateCustomer(db, name, payload);
        }
        customer.name = name;
        customer.billingEmail = payload.billingEmail || "";
        customer.phone = payload.phone || "";
        customer.taxId = payload.taxId || "";
        customer.creditTerm = Number(payload.creditTerm || 0);
        customer.address = payload.address || "";
        for (const job of db.jobs) {
            if (job.customerId === customer.id || job.customerName === name || job.houseNumber === payload.houseNumber) {
                job.customerId = customer.id;
                job.customerName = customer.name;
                job.updatedAt = nowIso();
            }
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            customer: customer,
            ...mutationDashboard(req, db),
            customers: db.customers
        });
    }
    if (req.method === "POST" && pathname === "/api/users/provision-test-suite") {
        const actor = requireSessionRole(db, req, ["Admin"]);
        if (!actor) return sendJson(res,403,{error:"ไม่มีสิทธิ์สร้างบัญชีทดสอบ"});
        await parseBody(req);
        try {
            const accounts=userProvisioning.provisionSuite(db,actor,nowIso());
            writeDb(db);
            return sendJson(res,200,{ok:true,accounts});
        } catch(error) { return sendJson(res,error.statusCode||400,{error:error.message}); }
    }
    if (req.method === "POST" && pathname === "/api/users/reissue-test-credentials") {
        const actor = requireSessionRole(db, req, ["Admin"]);
        if (!actor) return sendJson(res,403,{error:"ไม่มีสิทธิ์ออกรหัสบัญชีทดสอบ"});
        const payload = await parseBody(req);
        if (payload.confirm !== "REISSUE_SIT") return sendJson(res,400,{error:"ต้องยืนยันการออกรหัสใหม่"});
        try {
            const accounts = await persistConfirmed(current => userProvisioning.reissueSuite(current, actor, nowIso()));
            // Keep Supabase Auth in step for any SIT account it manages.
            const current = readDb();
            for (const account of accounts) await updateSupabaseAuthPassword(current.users.find(u => u.id === account.id), account.initialPin);
            return sendJson(res,200,{ok:true,accounts:accounts.map(({id,...rest})=>rest)});
        } catch(error) { return sendJson(res,error.statusCode||400,{error:error.message}); }
    }
    if (pathname === "/api/admin/test-accounts" || pathname === "/api/admin/test-accounts/create" || pathname === "/api/admin/test-accounts/fixed-pin" || pathname === "/api/admin/test-accounts/close") {
        // Admin page "บัญชีทดสอบ / ฝึก" (test-accounts.cjs).
        try {
            const actor = sessionUser(db, req);
            if (req.method === "GET" && pathname === "/api/admin/test-accounts") return sendJson(res, 200, { ok: true, ...testAccounts.list(db, { actor }) });
            if (req.method !== "POST" || pathname === "/api/admin/test-accounts") return sendJson(res, 405, { error: "Method not allowed" });
            const payload = await parseBody(req);
            const at = nowIso();
            let accounts;
            if (pathname.endsWith("/create")) accounts = testAccounts.create(db, { actor, role: payload.role, label: payload.label, count: payload.count, pin: payload.pin, fixedPin: payload.fixedPin === true, at });
            else if (pathname.endsWith("/fixed-pin")) {
                // Check first, then Supabase Auth (an account signed in through it must get the same PIN there), then save.
                for (const user of testAccounts.prepareFixedPin(db, { actor, ids: payload.ids, pin: payload.pin })) await updateSupabaseAuthPassword(user, String(payload.pin));
                const users = testAccounts.setFixedPin(db, { actor, ids: payload.ids, pin: payload.pin, at });
                accounts = testAccounts.list(db, { actor }).accounts.filter(a => users.some(u => u.id === a.id));
            } else accounts = testAccounts.close(db, { actor, ids: payload.ids, at });
            writeDb(db);
            if (sharedStateEnabled()) {
                dbCache = db;
                await Promise.all([dbPersistPromise, scheduleAuthSessionPersist(db.authSessions)]);
            }
            return sendJson(res, 200, { ok: true, accounts });
        } catch (error) { return sendJson(res, Number(error.statusCode) || 422, { error: error.message, code: error.code }); }
    }
    if (req.method === "POST" && pathname === "/api/users/upsert") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการผู้ใช้งาน" });
        const name = String(payload.name || "").trim();
        const code = String(payload.code || "").trim().toUpperCase();
        const allowedRoles = new Set(userProvisioning.ROLES);
        if (!name || !code) return sendJson(res, 400, {
            error: "Employee code and name are required"
        });
        if (!allowedRoles.has(payload.role)) return sendJson(res, 400, {
            error: "Invalid role"
        });
        // A closed account that once had this code does not block the active account that has it now.
        const duplicate = db.users.find(user => String(user.code || "").toUpperCase() === code && user.id !== payload.id && !(user.status === "Inactive" && payload.status !== "Inactive"));
        if (duplicate) return sendJson(res, 409, {
            error: `Employee code ${code} already exists`
        });
        let user = payload.id ? db.users.find(item => item.id === payload.id) : null;
        if (payload.id && !user) return sendJson(res,404,{error:"ไม่พบบัญชีที่ต้องการแก้ไข"});
        let eiCustomerIdsInput = [];
        if (payload.role === "EI_Customer" && Array.isArray(payload.eiCustomerIds)) {
            try { eiCustomerIdsInput = eiScope.sanitizeIds(db, payload.eiCustomerIds); }
            catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        }
        if (!user && payload.initialPin) {
            try { attendanceDeviceAuth.validatePin(payload.initialPin,{code}); }
            catch(error){return sendJson(res,error.statusCode||422,{error:error.message});}
        }
        if (!user) {
            const roleKey = String(payload.role).toLowerCase().replace(/[^a-z0-9]+/g, "_");
            user = {
                id: `u_${roleKey}_${Date.now()}`,
                createdAt: nowIso()
            };
            db.users.push(user);
            if (payload.initialPin) userProvisioning.initializeCredential(user,String(payload.initialPin),nowIso());
        }
        Object.assign(user, {
            code: code,
            name: name,
            thaiName: name,
            englishName: String(payload.englishName || "").trim().slice(0, 220),
            nickname: String(payload.nickname || "").trim().slice(0, 100),
            nationality: String(payload.nationality || "").trim().slice(0, 100),
            role: payload.role,
            vehiclePlate: payload.role === "Driver" ? String(payload.vehiclePlate || "").trim() : "",
            // Transport (inbound pickup) or Warehouse (outbound); an older form that sends none keeps the saved group.
            driverGroup: payload.role === "Driver" ? (payload.driverGroup ? (payload.driverGroup === "Warehouse" ? "Warehouse" : "Transport") : (user.driverGroup || "Transport")) : "",
            eiCustomerIds: payload.role === "EI_Customer" ? (Array.isArray(payload.eiCustomerIds) ? eiCustomerIdsInput : (user.eiCustomerIds || [])) : [],
            phone: String(payload.phone || "").trim(),
            lineUserId: String(payload.lineUserId || "").trim(),
            lineConnected: Boolean(payload.lineUserId),
            status: payload.status === "Inactive" ? "Inactive" : "Active",
            updatedAt: nowIso()
        });
        db.hr ||= {};
        db.hr.employeeProfiles ||= {};
        db.hr.employeeProfiles[user.id] = {
            ...(db.hr.employeeProfiles[user.id] || {}),
            employeeId: user.id,
            englishName: user.englishName,
            nickname: user.nickname,
            nationality: user.nationality,
            updatedAt: nowIso()
        };
        writeDb(db);
        // Only the saved account: rebuilding the whole dashboard (every job)
        // and every user here made one staff save take 30 s to 3 min.
        return sendJson(res, 200, { ok: true, user: publicUser(user) });
    }
    if (req.method === "POST" && pathname === "/api/alerts/dismiss") {
        const payload = await parseBody(req);
        const {id: id, type: type} = payload;
        if (!id) return sendJson(res, 400, {
            error: "id required"
        });
        const db = readDb();
        if (type === "system") {
            const before = (db.alerts || []).length;
            db.alerts = (db.alerts || []).filter(a => a.id !== id);
            const removed = before - db.alerts.length;
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                removed: removed
            });
        } else {
            const before = (db.importChanges || []).length;
            db.importChanges = (db.importChanges || []).filter(c => c.id !== id);
            const removed = before - db.importChanges.length;
            writeDb(db);
            return sendJson(res, 200, {
                ok: true,
                removed: removed
            });
        }
    }
    if (req.method === "GET" && pathname === "/api/warehouse/profiles") {
        if (!db.warehouseProfiles) db.warehouseProfiles = [];
        return sendJson(res, 200, {
            profiles: db.warehouseProfiles.map(p => ({
                id: p.id,
                name: p.name,
                description: p.description,
                createdAt: p.createdAt,
                zoneCount: (p.zones || []).length,
                locationCount: (p.locations || []).length
            }))
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/profiles/save") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        if (!payload.name) return sendJson(res, 400, {
            error: "name required"
        });
        if (!db.warehouseMap) db.warehouseMap = {
            zones: [],
            locations: [],
            overlays: [],
            log: []
        };
        if (!db.warehouseProfiles) db.warehouseProfiles = [];
        const existingIdx = db.warehouseProfiles.findIndex(p => p.name === payload.name);
        const profile = {
            id: existingIdx >= 0 ? db.warehouseProfiles[existingIdx].id : "prof-" + Date.now(),
            name: payload.name,
            description: payload.description || "",
            createdAt: existingIdx >= 0 ? db.warehouseProfiles[existingIdx].createdAt : nowIso(),
            updatedAt: nowIso(),
            zones: JSON.parse(JSON.stringify(db.warehouseMap.zones || [])),
            locations: JSON.parse(JSON.stringify(db.warehouseMap.locations || [])),
            overlays: JSON.parse(JSON.stringify(db.warehouseMap.overlays || [])),
            buildingOutlines: JSON.parse(JSON.stringify(db.warehouseMap.buildingOutlines || []))
        };
        if (existingIdx >= 0) db.warehouseProfiles[existingIdx] = profile; else db.warehouseProfiles.push(profile);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            profile: {
                id: profile.id,
                name: profile.name,
                zoneCount: profile.zones.length
            }
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/profiles/load") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        payload.userId = actor.id;
        if (!payload.id) return sendJson(res, 400, {
            error: "id required"
        });
        const profile = (db.warehouseProfiles || []).find(p => p.id === payload.id);
        if (!profile) return sendJson(res, 404, {
            error: "Profile not found"
        });
        db.warehouseMap = {
            zones: JSON.parse(JSON.stringify(profile.zones || [])),
            locations: JSON.parse(JSON.stringify(profile.locations || [])),
            overlays: JSON.parse(JSON.stringify(profile.overlays || [])),
            buildingOutlines: JSON.parse(JSON.stringify(profile.buildingOutlines || [])),
            log: db.warehouseMap?.log || []
        };
        whLog(db, {
            action: "profile_load",
            profileId: profile.id,
            profileName: profile.name,
            userId: payload.userId || "system"
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            map: db.warehouseMap
        });
    }
    if (req.method === "POST" && pathname.startsWith("/api/warehouse/profiles/delete/")) {
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        const profileId = decodeURIComponent(pathname.replace("/api/warehouse/profiles/delete/", ""));
        const before = (db.warehouseProfiles || []).length;
        db.warehouseProfiles = (db.warehouseProfiles || []).filter(p => p.id !== profileId);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            deleted: before - db.warehouseProfiles.length
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/layouts/2026-09-01/apply") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        payload.userId = actor.id;
        const existingLocations = db.warehouseMap?.locations || [];
        const occupied = existingLocations.filter(location => (location.occupiedBy || []).length > 0);
        if (occupied.length > 0) return sendJson(res, 409, {
            error: `ยังมีสินค้าอยู่ ${occupied.length} ตำแหน่ง จึงยังใช้แปลนใหม่ไม่ได้`,
            occupiedLocations: occupied.map(location => location.code)
        });
        const existingLog = db.warehouseMap?.log || [];
        db.warehouseMap = warehouseLayoutPreset202609(existingLog);
        whLog(db, {
            action: "layout_apply",
            layoutVersion: "2026-09-01",
            layoutName: "WH3 Layout 1-9-26 · รวม WH ด้านหลัง",
            userId: payload.userId || "system"
        });
        writeDb(db);
        return sendJson(res, 200, { ok: true, map: db.warehouseMap });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/layouts/rear-2026-10-13/apply") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        if (!db.warehouseMap) db.warehouseMap = { zones: [], locations: [], overlays: [], buildingOutlines: [], log: [] };
        try {
            applyRearWarehouseLayout(db.warehouseMap);
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message || "ใช้แปลน WH ด้านหลังไม่ได้" });
        }
        whLog(db, {
            action: "rear_layout_apply",
            layoutVersion: "rear-2026-10-13",
            layoutName: "WH ด้านหลัง · 6 ประตู",
            userId: actor.id,
            requestedBy: payload.userId || actor.name || actor.id
        });
        writeDb(db);
        return sendJson(res, 200, { ok: true, map: db.warehouseMap });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/building/move") {
        const payload = await parseBody(req);
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการแปลนคลัง" });
        payload.userId = actor.id;
        const map = db.warehouseMap;
        if (!map) return sendJson(res, 404, { error: "No warehouse map found" });
        ensureWarehouseLayoutBuildingGroups(map);
        const building = (map.buildingOutlines || []).find(item => item.id === payload.buildingId);
        if (!building) return sendJson(res, 404, { error: "Building not found" });
        const deltaX = Math.round(Number(payload.deltaX) || 0);
        const deltaY = Math.round(Number(payload.deltaY) || 0);
        building.canvasX = Math.max(0, Number(building.canvasX || 0) + deltaX);
        building.canvasY = Math.max(0, Number(building.canvasY || 0) + deltaY);
        for (const zone of map.zones || []) if (zone.buildingId === building.id) {
            zone.canvasX = Math.max(0, Number(zone.canvasX || 0) + deltaX);
            zone.canvasY = Math.max(0, Number(zone.canvasY || 0) + deltaY);
        }
        for (const overlay of map.overlays || []) if (overlay.buildingId === building.id) {
            overlay.canvasX = Math.max(0, Number(overlay.canvasX || 0) + deltaX);
            overlay.canvasY = Math.max(0, Number(overlay.canvasY || 0) + deltaY);
        }
        whLog(db, { action: "building_move", buildingId: building.id, deltaX, deltaY, userId: payload.userId || "system" });
        writeDb(db);
        return sendJson(res, 200, { ok: true, map: map });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/warehouse/map") {
        const db = readDb();
        if (!db.warehouseMap) db.warehouseMap = {
            zones: [],
            locations: [],
            overlays: [],
            log: []
        };
        if (!db.warehouseMap.overlays) db.warehouseMap.overlays = [];
        if (!db.warehouseMap.log) db.warehouseMap.log = [];
        if (ensureWarehouseLayoutBuildingGroups(db.warehouseMap)) writeDb(db);
        const map = db.warehouseMap;
        const jobs = db.jobs || [];
        const inboundJobs = jobs.filter(j => [ "Inbound", "Stored", "ReadyForTerminal", "XRayPassed", "LoadingReady" ].includes(j.status));
        const jobStats = {
            inbound: jobs.filter(j => j.status === "Inbound").length,
            stored: jobs.filter(j => j.status === "Stored").length,
            readyTerminal: jobs.filter(j => j.status === "ReadyForTerminal").length,
            total: jobs.length
        };
        return sendJson(res, 200, {
            map: map,
            jobStats: jobStats,
            inboundJobs: inboundJobs.map(j => ({
                houseNumber: j.houseNumber,
                status: j.status,
                warehouseLocation: j.warehouseLocation || null,
                customerName: j.customerName || ""
            }))
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/zone/create") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการโซนคลัง" });
        payload.userId = actor.id;
        const {name: name, prefix: prefix, rows: rows, cols: cols, defaultLevels: defaultLevels, color: color, gridCol: gridCol, gridRow: gridRow, maxPallets: maxPallets, maxBoxes: maxBoxes} = payload;
        if (!name || !prefix || !rows || !cols) return sendJson(res, 400, {
            error: "name, prefix, rows, cols required"
        });
        if (!db.warehouseMap) db.warehouseMap = {
            zones: [],
            locations: []
        };
        const existing = db.warehouseMap.zones.find(z => z.prefix === prefix.toUpperCase());
        if (existing) return sendJson(res, 409, {
            error: `Prefix ${prefix.toUpperCase()} already used by zone "${existing.name}"`
        });
        const zoneId = `zone_${prefix.toUpperCase()}_${Date.now()}`;
        const zone = {
            id: zoneId,
            name: String(name).trim(),
            prefix: String(prefix).toUpperCase().trim(),
            rows: Number(rows),
            cols: Number(cols),
            defaultLevels: Number(defaultLevels) || 1,
            color: String(color || "#dbeafe"),
            gridCol: Number(gridCol) || 0,
            gridRow: Number(gridRow) || 0,
            maxPallets: Number(maxPallets) || 0,
            maxBoxes: Number(maxBoxes) || 0,
            createdAt: nowIso()
        };
        db.warehouseMap.zones.push(zone);
        const newLocs = [];
        for (let r = 0; r < zone.rows; r++) {
            for (let c = 0; c < zone.cols; c++) {
                const num = r * zone.cols + c + 1;
                const code = `${zone.prefix}-${String(num).padStart(2, "0")}`;
                newLocs.push({
                    id: `loc_${zoneId}_${num}`,
                    code: code,
                    zoneId: zoneId,
                    row: r,
                    col: c,
                    maxLevels: zone.defaultLevels,
                    occupiedBy: []
                });
            }
        }
        db.warehouseMap.locations.push(...newLocs);
        whLog(db, {
            action: "zone_create",
            zoneId: zoneId,
            zoneName: zone.name,
            prefix: zone.prefix,
            rows: zone.rows,
            cols: zone.cols,
            userId: payload.userId
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            zone: zone,
            locations: newLocs,
            map: db.warehouseMap
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/zone/delete") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการโซนคลัง" });
        const {zoneId: zoneId} = payload;
        if (!zoneId) return sendJson(res, 400, {
            error: "zoneId required"
        });
        if (!db.warehouseMap) return sendJson(res, 404, {
            error: "No map found"
        });
        const zone = db.warehouseMap.zones.find(z => z.id === zoneId);
        if (!zone) return sendJson(res, 404, {
            error: "Zone not found"
        });
        const occupied = db.warehouseMap.locations.filter(l => l.zoneId === zoneId && l.occupiedBy.length > 0);
        if (occupied.length > 0) return sendJson(res, 409, {
            error: `ยังมีสินค้าอยู่ใน ${occupied.length} location ในโซนนี้`
        });
        db.warehouseMap.zones = db.warehouseMap.zones.filter(z => z.id !== zoneId);
        db.warehouseMap.locations = db.warehouseMap.locations.filter(l => l.zoneId !== zoneId);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            map: db.warehouseMap
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/location/set-levels") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการโซนคลัง" });
        const {locationId: locationId, maxLevels: maxLevels} = payload;
        if (!locationId) return sendJson(res, 400, {
            error: "locationId required"
        });
        const loc = (db.warehouseMap?.locations || []).find(l => l.id === locationId);
        if (!loc) return sendJson(res, 404, {
            error: "ไม่พบ Location นี้"
        });
        loc.maxLevels = Math.max(1, Number(maxLevels) || 1);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            location: loc
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/location/assign") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดเก็บสินค้าเข้าคลัง" });
        payload.userId = actor.id;
        const {locationId: locationId, level: level, houseNumber: houseNumber, pallets: pallets, boxes: boxes, pieces: pieces, areaSqm: areaSqm, volumeCbm: volumeCbm} = payload;
        if (!locationId || !houseNumber) return sendJson(res, 400, {
            error: "locationId and houseNumber required"
        });
        const loc = (db.warehouseMap?.locations || []).find(l => l.id === locationId);
        if (!loc) return sendJson(res, 404, {
            error: "ไม่พบ Location นี้"
        });
        const zone = (db.warehouseMap?.zones || []).find(item => item.id === loc.zoneId);
        const isFlexible = zone?.storageMode === "Flexible" || loc.zoneLevel === true;
        if (loc.zoneLevel === true) {
            const job = (db.jobs || []).find(j => j.houseNumber === houseNumber);
            try { warehouseInbound.validateLocation(db, job || { houseNumber }, payload); }
            catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        }
        const lvl = Number(level) || 1;
        if (!isFlexible && lvl > loc.maxLevels) return sendJson(res, 400, {
            error: `ช่องนี้รองรับสูงสุด ${loc.maxLevels} ระดับ`
        });
        if (!isFlexible && loc.occupiedBy.some(o => o.level === lvl)) return sendJson(res, 409, {
            error: `ระดับ ${lvl} ของ ${loc.code} ถูกใช้แล้ว`
        });
        const allLocs = db.warehouseMap.locations;
        const existingLoc = allLocs.find(l => l.occupiedBy.some(o => o.houseNumber === houseNumber));
        if (existingLoc) {
            existingLoc.occupiedBy = existingLoc.occupiedBy.filter(o => o.houseNumber !== houseNumber);
        }
        const palletCount = Number(pallets) || 0;
        const boxCount = Number(boxes) || 0;
        const pieceCount = Number(pieces) || boxCount || 0;
        const areaCount = Math.max(0, Number(areaSqm) || 0);
        const volumeCount = Math.max(0, Number(volumeCbm) || 0);
        loc.occupiedBy.push({
            houseNumber: houseNumber,
            level: isFlexible ? null : lvl,
            since: nowIso(),
            pallets: palletCount,
            boxes: boxCount,
            pieces: pieceCount,
            areaSqm: areaCount,
            volumeCbm: volumeCount
        });
        const job = (db.jobs || []).find(j => j.houseNumber === houseNumber);
        if (job) {
            job.warehouseLocation = isFlexible ? loc.code : `${loc.code}-L${lvl}`;
            job.locationId = loc.code || loc.id;
            job.dimensionText = payload.dimensionText || job.dimensionText || "";
            job.warehouseZoneId = loc.zoneId;
            job.warehouseReservedZoneId = "";
            job.warehouseReservedPallets = 0;
            job.warehouseReservationStatus = "";
            job.warehousePallets = palletCount;
            job.warehouseBoxes = boxCount;
            job.warehousePieces = pieceCount;
            job.warehouseAreaSqm = areaCount;
            job.warehouseVolumeCbm = volumeCount;
            if (payload.moveScan) {
                job.previousLocationId = existingLoc ? existingLoc.code || existingLoc.id : job.previousLocationId;
                job.locationMovedAt = nowIso();
                job.lastMoveScan = { ...payload.moveScan, from: job.previousLocationId, to: job.locationId, userId: payload.userId, at: job.locationMovedAt };
            }
            job.updatedAt = nowIso();
        }
        logActivity(db, {
            houseNumber: houseNumber,
            activityType: "LocationAssigned",
            locationCode: loc.code,
            level: isFlexible ? null : lvl,
            pallets: palletCount,
            boxes: boxCount,
            pieces: pieceCount
            , areaSqm: areaCount, volumeCbm: volumeCount
        });
        whLog(db, {
            action: "assign",
            houseNumber: houseNumber,
            locationCode: loc.code,
            level: isFlexible ? null : lvl,
            pallets: palletCount,
            boxes: boxCount,
            pieces: pieceCount,
            areaSqm: areaCount,
            volumeCbm: volumeCount,
            storageMode: isFlexible ? "Flexible" : "Fixed",
            userId: payload.userId
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            location: loc,
            map: db.warehouseMap
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/location/release") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ปล่อยพื้นที่คลัง" });
        payload.userId = actor.id;
        const {houseNumber: houseNumber, userId: userId} = payload;
        if (!houseNumber) return sendJson(res, 400, {
            error: "กรุณาระบุเลข House"
        });
        const locs = db.warehouseMap?.locations || [];
        let releasedFrom = null;
        for (const loc of locs) {
            const before = loc.occupiedBy.length;
            loc.occupiedBy = loc.occupiedBy.filter(o => o.houseNumber !== houseNumber);
            if (loc.occupiedBy.length < before) releasedFrom = loc.code;
        }
        if (!releasedFrom) return sendJson(res, 404, {
            error: "House นี้ยังไม่อยู่ใน Location ใด"
        });
        const job = (db.jobs || []).find(j => j.houseNumber === houseNumber);
        if (job) {
            job.warehouseLocation = null;
            job.updatedAt = nowIso();
        }
        whLog(db, {
            action: "release",
            houseNumber: houseNumber,
            fromLocation: releasedFrom,
            userId: userId
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            map: db.warehouseMap
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/zone/update") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จัดการโซนคลัง" });
        payload.userId = actor.id;
        const {zoneId: zoneId, name: name, color: color, mapOrder: mapOrder, canvasX: canvasX, canvasY: canvasY, userId: userId, maxPallets: maxPallets, maxBoxes: maxBoxes, maxAreaSqm: maxAreaSqm, maxVolumeCbm: maxVolumeCbm, capacityUnit: capacityUnit, rows: rows, cols: cols} = payload;
        if (!zoneId) return sendJson(res, 400, {
            error: "zoneId required"
        });
        const zone = (db.warehouseMap?.zones || []).find(z => z.id === zoneId);
        if (!zone) return sendJson(res, 404, {
            error: "Zone not found"
        });
        const changes = {};
        if (name && name.trim()) {
            changes.name = name.trim();
            zone.name = name.trim();
        }
        if (color) {
            changes.color = color;
            zone.color = color;
        }
        if (mapOrder !== undefined) {
            changes.mapOrder = Number(mapOrder);
            zone.mapOrder = Number(mapOrder);
        }
        if (canvasX !== undefined) {
            zone.canvasX = Number(canvasX);
        }
        if (canvasY !== undefined) {
            zone.canvasY = Number(canvasY);
        }
        if (maxPallets !== undefined) {
            zone.maxPallets = Number(maxPallets) || 0;
        }
        if (maxBoxes !== undefined) {
            zone.maxBoxes = Number(maxBoxes) || 0;
        }
        if (maxAreaSqm !== undefined) zone.maxAreaSqm = Math.max(0, Number(maxAreaSqm) || 0);
        if (maxVolumeCbm !== undefined) zone.maxVolumeCbm = Math.max(0, Number(maxVolumeCbm) || 0);
        if ([ "Pallet", "Area", "Volume" ].includes(capacityUnit)) zone.capacityUnit = capacityUnit;
        if (rows !== undefined || cols !== undefined) {
            const nextRows = rows === undefined ? zone.rows : Math.max(1, Number(rows) || 1);
            const nextCols = cols === undefined ? zone.cols : Math.max(1, Number(cols) || 1);
            const zoneLocations = (db.warehouseMap.locations || []).filter(location => location.zoneId === zoneId);
            const removedLocations = zoneLocations.filter(location => location.row >= nextRows || location.col >= nextCols);
            const occupiedLocations = removedLocations.filter(location => (location.occupiedBy || []).length > 0);
            if (occupiedLocations.length) return sendJson(res, 409, {
                error: `ย่อโซนไม่ได้ เพราะมีสินค้าอยู่ใน ${occupiedLocations.map(location => location.code).join(", ")}`
            });
            const retained = zoneLocations.filter(location => location.row < nextRows && location.col < nextCols);
            const byPosition = new Set(retained.map(location => `${location.row}:${location.col}`));
            const usedNumbers = retained.map(location => Number(String(location.code || "").split("-").pop())).filter(Number.isFinite);
            let nextNumber = Math.max(0, ...usedNumbers) + 1;
            const additions = [];
            for (let row = 0; row < nextRows; row++) for (let col = 0; col < nextCols; col++) {
                if (byPosition.has(`${row}:${col}`)) continue;
                additions.push({
                    id: `loc_${zoneId}_${Date.now()}_${row}_${col}`,
                    code: `${zone.prefix}-${String(nextNumber++).padStart(2, "0")}`,
                    zoneId: zoneId,
                    row: row,
                    col: col,
                    maxLevels: zone.defaultLevels || 1,
                    occupiedBy: []
                });
            }
            db.warehouseMap.locations = (db.warehouseMap.locations || []).filter(location => location.zoneId !== zoneId).concat(retained, additions);
            if (nextRows !== zone.rows) changes.rows = nextRows;
            if (nextCols !== zone.cols) changes.cols = nextCols;
            zone.rows = nextRows;
            zone.cols = nextCols;
        }
        zone.updatedAt = nowIso();
        whLog(db, {
            action: "zone_update",
            zoneId: zoneId,
            changes: changes,
            userId: userId
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            zone: zone,
            map: db.warehouseMap
        });
    }
    if (req.method === "GET" && pathname === "/api/warehouse/config") {
        const db = readDb();
        const config = db.warehouseConfig || {
            palletToBoxRatio: 10
        };
        return sendJson(res, 200, {
            ok: true,
            config: config
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/config") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ตั้งค่าคลัง" });
        if (!db.warehouseConfig) db.warehouseConfig = {
            palletToBoxRatio: 10
        };
        if (payload.palletToBoxRatio !== undefined) {
            db.warehouseConfig.palletToBoxRatio = Math.max(1, Number(payload.palletToBoxRatio) || 10);
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            config: db.warehouseConfig
        });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/warehouse/free-slots") {
        // Free-slot picker for putaway (mobile + web inbound) and zone reservation.
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "Team_Transport", "QA_Inspector", "Tagging_Staff" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูช่องว่างในคลัง" });
        const payload = req.method === "POST" ? await parseBody(req) : {};
        const houseNumber = String(payload.houseNumber || new URL(req.url, "http://localhost").searchParams.get("houseNumber") || "").trim();
        return sendJson(res, 200, { ok: true, ...freeSlots.freeSlots(readDb(), houseNumber) });
    }
    if (req.method === "GET" && pathname === "/api/warehouse/reservations") {
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff" ]);
        if (!actor) return sendJson(res, 403, {error: "ไม่มีสิทธิ์ดูแผนจองพื้นที่คลัง"});
        await refreshDbIfSharedStateChanged();
        db = readDb();
        return sendJson(res, 200, {jobs: warehouseReservationList.selectableJobs(db.jobs).map(normalizeJob)});
    }
    if (req.method === "POST" && pathname === "/api/warehouse/reservations") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "WH_Staff", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์จองพื้นที่คลัง" });
        payload.userId = actor.id;
        const reservations = Array.isArray(payload.reservations) ? payload.reservations : [];
        if (!reservations.length) return sendJson(res, 400, { error: "reservations required" });
        const zones = db.warehouseMap?.zones || [];
        let saved = 0;
        for (const item of reservations) {
            const houseNumber = String(item.houseNumber || "").trim();
            const zoneId = String(item.zoneId || "").trim();
            const job = (db.jobs || []).find(row => row.houseNumber === houseNumber);
            const zone = zones.find(row => row.id === zoneId);
            if (!job || !zone) continue;
            job.warehouseReservedZoneId = zoneId;
            job.warehouseReservedPallets = Math.max(0, Number(item.reservedPallets) || 0);
            job.warehouseReservationStatus = "Reserved";
            job.warehouseReservedAt = nowIso();
            job.warehouseReservedBy = payload.userId || "Transport";
            job.updatedAt = nowIso();
            whLog(db, {
                action: "reserve",
                houseNumber,
                zoneId,
                zoneName: zone.name,
                reservedPallets: job.warehouseReservedPallets,
                userId: payload.userId
            });
            saved++;
        }
        writeDb(db);
        return sendJson(res, 200, { ok: true, saved });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/warehouse/zones") {
        // Zone picker for attendance check-in (mobile) and task groups (web).
        const zones = (readDb().warehouseMap?.zones || []).map(z => ({ id: z.id, name: z.name }));
        return sendJson(res, 200, { ok: true, zones });
    }
    if (req.method === "GET" && pathname === "/api/warehouse/zones/capacity") {
        const db = readDb();
        const zones = db.warehouseMap?.zones || [];
        const locations = db.warehouseMap?.locations || [];
        const jobs = db.jobs || [];
        const ACTIVE = new Set([ "Inbound", "Stored", "ReadyForTerminal", "Assigned" ]);
        const result = zones.map(zone => {
            const zoneJobs = jobs.filter(j => j.warehouseZoneId === zone.id && ACTIVE.has(j.status));
            const reservedJobs = jobs.filter(j => j.warehouseReservedZoneId === zone.id && !j.warehouseZoneId && j.warehouseReservationStatus === "Reserved");
            const usedPallets = zoneJobs.reduce((s, j) => s + (Number(j.warehousePallets) || 0), 0);
            const reservedPallets = reservedJobs.reduce((s, j) => s + (Number(j.warehouseReservedPallets) || 0), 0);
            const usedBoxes = zoneJobs.reduce((s, j) => s + (Number(j.warehouseBoxes) || 0), 0);
            const usedAreaSqm = zoneJobs.reduce((s, j) => s + (Number(j.warehouseAreaSqm) || 0), 0);
            const usedVolumeCbm = zoneJobs.reduce((s, j) => s + (Number(j.warehouseVolumeCbm) || 0), 0);
            const zoneLocs = locations.filter(l => l.zoneId === zone.id);
            const houseNumbersInLocations = new Set;
            zoneLocs.forEach(l => l.occupiedBy.forEach(o => houseNumbersInLocations.add(o.houseNumber)));
            let extraPallets = 0, extraBoxes = 0, extraAreaSqm = 0, extraVolumeCbm = 0;
            for (const hn of houseNumbersInLocations) {
                const j = jobs.find(jj => jj.houseNumber === hn && !jj.warehouseZoneId && ACTIVE.has(jj.status));
                if (j) {
                    const locEntry = zoneLocs.flatMap(l => l.occupiedBy).find(o => o.houseNumber === hn);
                    extraPallets += Number(locEntry?.pallets) || 0;
                    extraBoxes += Number(locEntry?.boxes) || 0;
                    extraAreaSqm += Number(locEntry?.areaSqm) || 0;
                    extraVolumeCbm += Number(locEntry?.volumeCbm) || 0;
                }
            }
            const totalPallets = usedPallets + extraPallets;
            const totalBoxes = usedBoxes + extraBoxes;
            const totalAreaSqm = usedAreaSqm + extraAreaSqm;
            const totalVolumeCbm = usedVolumeCbm + extraVolumeCbm;
            const maxPallets = zone.maxPallets || 0;
            const maxBoxes = zone.maxBoxes || 0;
            const maxAreaSqm = zone.maxAreaSqm || 0;
            const maxVolumeCbm = zone.maxVolumeCbm || 0;
            const capacityUnit = [ "Pallet", "Area", "Volume" ].includes(zone.capacityUnit) ? zone.capacityUnit : "Pallet";
            let fillPct = 0;
            if (capacityUnit === "Area" && maxAreaSqm > 0) {
                fillPct = Math.min(100, Math.round(totalAreaSqm / maxAreaSqm * 100));
            } else if (capacityUnit === "Volume" && maxVolumeCbm > 0) {
                fillPct = Math.min(100, Math.round(totalVolumeCbm / maxVolumeCbm * 100));
            } else if (maxPallets > 0) {
                // Cartons have no fixed pallet conversion. Capacity includes only
                // physically confirmed pallets and explicit pallet reservations.
                fillPct = Math.min(100, Math.round((totalPallets + reservedPallets) / maxPallets * 100));
            }
            const trafficLight = fillPct >= 90 ? "red" : fillPct >= 70 ? "yellow" : "green";
            const houses = zoneJobs.map(j => ({
                houseNumber: j.houseNumber,
                customerName: j.customerName || "",
                status: j.status,
                pallets: Number(j.warehousePallets) || 0,
                boxes: Number(j.warehouseBoxes) || 0,
                warehouseLocation: j.warehouseLocation || ""
            }));
            const reservedHouses = reservedJobs.map(j => ({
                houseNumber: j.houseNumber,
                customerName: j.customerName || "",
                reservedPallets: Number(j.warehouseReservedPallets) || 0,
                reservedAt: j.warehouseReservedAt || ""
            }));
            return {
                id: zone.id,
                name: zone.name,
                prefix: zone.prefix,
                color: zone.color,
                maxPallets: maxPallets,
                maxBoxes: maxBoxes,
                maxAreaSqm: maxAreaSqm,
                maxVolumeCbm: maxVolumeCbm,
                capacityUnit: capacityUnit,
                usedPallets: totalPallets,
                reservedPallets: reservedPallets,
                reservedHouseCount: reservedJobs.length,
                availablePallets: maxPallets > 0 ? Math.max(0, maxPallets - totalPallets - reservedPallets) : 0,
                usedBoxes: totalBoxes,
                usedAreaSqm: totalAreaSqm,
                usedVolumeCbm: totalVolumeCbm,
                fillPct: fillPct,
                trafficLight: trafficLight,
                houseCount: houseNumbersInLocations.size,
                houses: houses,
                reservedHouses: reservedHouses
            };
        });
        return sendJson(res, 200, {
            ok: true,
            zones: result
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/overlay/create") {
        const payload = await parseBody(req);
        if (!payload.label) return sendJson(res, 400, {
            error: "label required"
        });
        const db = readDb();
        const wh = db.warehouseMap;
        if (!wh) return sendJson(res, 500, {
            error: "warehouseMap not initialized"
        });
        if (!wh.overlays) wh.overlays = [];
        const id = "ov_" + Date.now();
        const OVERLAY_TYPES = {
            door: "ประตู",
            aisle: "ทางเดิน",
            office: "ออฟฟิศ",
            pillar: "เสา",
            wall: "กำแพง",
            label: "ป้ายกำกับ"
        };
        const typeIcons = {
            door: "log-in",
            aisle: "footprints",
            office: "building-2",
            pillar: "square",
            wall: "minus",
            label: "tag"
        };
        const overlay = {
            id: id,
            type: payload.type || "aisle",
            label: payload.label,
            sublabel: payload.sublabel || "",
            color: payload.color || "#f1f5f9",
            icon: typeIcons[payload.type] || "square",
            mapOrder: Number(payload.mapOrder) || (wh.overlays.length + wh.zones.length) * 2,
            spanCols: Number(payload.spanCols) || 1,
            spanRows: Number(payload.spanRows) || 1,
            ovW: Number(payload.ovW) || 0,
            ovH: Number(payload.ovH) || 0,
            createdAt: nowIso()
        };
        wh.overlays.push(overlay);
        whLog(db, {
            by: payload.by || "admin",
            action: "overlay_create",
            detail: `สร้าง Overlay: ${overlay.label} (${overlay.type})`
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            overlay: overlay
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/overlay/delete") {
        const payload = await parseBody(req);
        if (!payload.overlayId) return sendJson(res, 400, {
            error: "overlayId required"
        });
        const db = readDb();
        const wh = db.warehouseMap;
        if (!wh || !wh.overlays) return sendJson(res, 404, {
            error: "No overlays"
        });
        const idx = wh.overlays.findIndex(o => o.id === payload.overlayId);
        if (idx === -1) return sendJson(res, 404, {
            error: "Overlay not found"
        });
        const [removed] = wh.overlays.splice(idx, 1);
        whLog(db, {
            by: payload.by || "admin",
            action: "overlay_delete",
            detail: `ลบ Overlay: ${removed.label}`
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true
        });
    }
    if (req.method === "POST" && pathname === "/api/warehouse/overlay/update") {
        const payload = await parseBody(req);
        if (!payload.overlayId) return sendJson(res, 400, {
            error: "overlayId required"
        });
        const db = readDb();
        const wh = db.warehouseMap;
        const ov = wh?.overlays?.find(o => o.id === payload.overlayId);
        if (!ov) return sendJson(res, 404, {
            error: "Overlay not found"
        });
        if (payload.label !== undefined) ov.label = payload.label;
        if (payload.sublabel !== undefined) ov.sublabel = payload.sublabel;
        if (payload.color !== undefined) ov.color = payload.color;
        if (payload.mapOrder !== undefined) ov.mapOrder = Number(payload.mapOrder);
        if (payload.canvasX !== undefined) ov.canvasX = Number(payload.canvasX);
        if (payload.canvasY !== undefined) ov.canvasY = Number(payload.canvasY);
        if (payload.ovW !== undefined) ov.ovW = Number(payload.ovW);
        if (payload.ovH !== undefined) ov.ovH = Number(payload.ovH);
        if (payload.type !== undefined) ov.type = payload.type;
        if (payload.icon !== undefined) ov.icon = payload.icon;
        if (payload.spanCols !== undefined) ov.spanCols = Number(payload.spanCols);
        if (payload.spanRows !== undefined) ov.spanRows = Number(payload.spanRows);
        whLog(db, {
            by: payload.by || "admin",
            action: "overlay_update",
            detail: `แก้ไข Overlay: ${ov.label}`
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            overlay: ov
        });
    }
    if (pathname === "/api/warehouse/log") {
        const db = readDb();
        const log = (db.warehouseMap?.log || []).slice().reverse().slice(0, 100);
        return sendJson(res, 200, {
            log: log
        });
    }
    if (req.method === "POST" && pathname === "/api/loadplan/preview") {
        const payload = await parseBody(req);
        const {csvText: csvText} = payload;
        if (!csvText && !payload.fileBase64) return sendJson(res, 400, {
            error: "csvText required"
        });
        const db = readDb();
        let rows = null;
        if (payload.fileBase64) {
            try {
                const clean = String(payload.fileBase64).includes(",") ? String(payload.fileBase64).split(",").pop() : String(payload.fileBase64);
                rows = loadPlanRowsFromXlsx(parseXlsxRows(Buffer.from(clean, "base64")));
            } catch (err) {
                return sendJson(res, 422, {
                    error: "อ่านไฟล์ Excel ไม่ได้: " + err.message
                });
            }
            if (!rows.length) return sendJson(res, 400, {
                error: "ไม่พบเลข House ในไฟล์ Excel — รองรับ Consol Planning หรือไฟล์ที่มีคอลัมน์ House/HAWB"
            });
        }
        if (!rows) {
            const lines = csvText.trim().split(/\r?\n/).filter(l => l.trim());
            if (lines.length < 2) return sendJson(res, 400, {
                error: "CSV ต้องมีอย่างน้อย 2 แถว"
            });
            const headers = lines[0].split(",").map(h => h.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_"));
            const houseCol = headers.findIndex(h => /HOUSE|HAWB|AWB/.test(h));
            const flightCol = headers.findIndex(h => /FLIGHT/.test(h));
            const weightCol = headers.findIndex(h => /WEIGHT|WGT/.test(h));
            const pcsCol = headers.findIndex(h => /PCS|PIECES|PIECE/.test(h));
            const destCol = headers.findIndex(h => /DEST|DESTINATION/.test(h));
            const awbCol = headers.findIndex(h => /AWB_NO|AWBNO|MAWB|MASTER/.test(h));
            const etdCol = headers.findIndex(h => /ETD|FLIGHT_TIME|DEPARTURE/.test(h));
            const custCol = headers.findIndex(h => /CUSTOMER|SHIPPER|CONSIGN/.test(h));
            if (houseCol < 0) return sendJson(res, 400, {
                error: "ไม่พบคอลัมน์ House Number"
            });
            rows = lines.slice(1).map(l => {
                const cols = l.split(",").map(c => c.trim().replace(/^"|"$/g, ""));
                return {
                    houseNumber: cols[houseCol] || "",
                    flightNumber: flightCol >= 0 ? cols[flightCol] || "" : "",
                    weight: weightCol >= 0 ? parseFloat(cols[weightCol]) || 0 : 0,
                    pieces: pcsCol >= 0 ? parseInt(cols[pcsCol]) || 0 : 0,
                    destination: destCol >= 0 ? cols[destCol] || "" : "",
                    awbNumber: awbCol >= 0 ? cols[awbCol] || "" : "",
                    etdFromCsv: etdCol >= 0 ? cols[etdCol] || "" : "",
                    customerName: custCol >= 0 ? cols[custCol] || "" : ""
                };
            }).filter(r => r.houseNumber);
        }
        const previewAt = nowIso();
        const previewDate = payload.flightDate || bangkokDate(previewAt);
        const previewRound = normalizePlanRound(payload.planRound, previewAt);
        const prev = latestPlanForDate(db, previewDate);
        const prevMap = {};
        (prev?.rows || []).forEach(r => {
            prevMap[r.houseNumber] = r;
        });
        const prevHouses = new Set(Object.keys(prevMap));
        const currHouses = new Set(rows.map(r => r.houseNumber));
        const newRows = rows.filter(r => !prevHouses.has(r.houseNumber));
        const removedRows = (prev?.rows || []).filter(r => !currHouses.has(r.houseNumber));
        const changedRows = rows.filter(r => {
            const p = prevMap[r.houseNumber];
            if (!p) return false;
            return p.flightNumber !== r.flightNumber || p.destination !== r.destination || p.pieces !== r.pieces || p.weight !== r.weight;
        });
        const unchangedRows = rows.filter(r => {
            const p = prevMap[r.houseNumber];
            if (!p) return false;
            return p.flightNumber === r.flightNumber && p.destination === r.destination && p.pieces === r.pieces && p.weight === r.weight;
        });
        return sendJson(res, 200, {
            ok: true,
            totalRows: rows.length,
            newRows: newRows,
            removedRows: removedRows,
            changedRows: changedRows,
            unchangedRows: unchangedRows,
            hasPrev: !!prev,
            prevImportedAt: prev?.importedAt || null,
            prevTotalRows: prev?.totalRows || 0,
            flightDate: previewDate,
            planRound: previewRound
        });
    }
    if (req.method === "POST" && pathname === "/api/loadplan/import") {
        const payload = await parseBody(req);
        const {csvText: csvText, importedBy: importedBy} = payload;
        if (!csvText && !payload.fileBase64) return sendJson(res, 400, {
            error: "csvText required"
        });
        const db = readDb();
        if (!db.loadPlans) db.loadPlans = [];
        let rows = null;
        if (payload.fileBase64) {
            try {
                const clean = String(payload.fileBase64).includes(",") ? String(payload.fileBase64).split(",").pop() : String(payload.fileBase64);
                rows = loadPlanRowsFromXlsx(parseXlsxRows(Buffer.from(clean, "base64")));
            } catch (err) {
                return sendJson(res, 422, {
                    error: "อ่านไฟล์ Excel ไม่ได้: " + err.message
                });
            }
            if (!rows.length) return sendJson(res, 400, {
                error: "ไม่พบเลข House ในไฟล์ Excel — รองรับ Consol Planning หรือไฟล์ที่มีคอลัมน์ House/HAWB"
            });
        }
        if (!rows) {
            const lines = csvText.trim().split(/\r?\n/).filter(l => l.trim());
            if (lines.length < 2) return sendJson(res, 400, {
                error: "CSV ต้องมีอย่างน้อย 2 แถว (header + data)"
            });
            const headers = lines[0].split(",").map(h => h.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_"));
            const houseCol = headers.findIndex(h => /HOUSE|HAWB|AWB/.test(h));
            const flightCol = headers.findIndex(h => /FLIGHT/.test(h));
            const weightCol = headers.findIndex(h => /WEIGHT|WGT/.test(h));
            const pcsCol = headers.findIndex(h => /PCS|PIECES|PIECE/.test(h));
            const destCol = headers.findIndex(h => /DEST|DESTINATION/.test(h));
            const awbCol = headers.findIndex(h => /AWB_NO|AWBNO|MAWB|MASTER/.test(h));
            const etdCol = headers.findIndex(h => /ETD|FLIGHT_TIME|DEPARTURE/.test(h));
            if (houseCol < 0) return sendJson(res, 400, {
                error: "ไม่พบคอลัมน์ House Number (HOUSE/HAWB/AWB) ในไฟล์ CSV"
            });
            rows = lines.slice(1).map(l => {
                const cols = l.split(",").map(c => c.trim().replace(/^"|"$/g, ""));
                return {
                    houseNumber: cols[houseCol] || "",
                    flightNumber: flightCol >= 0 ? cols[flightCol] || "" : "",
                    weight: weightCol >= 0 ? parseFloat(cols[weightCol]) || 0 : 0,
                    pieces: pcsCol >= 0 ? parseInt(cols[pcsCol]) || 0 : 0,
                    destination: destCol >= 0 ? cols[destCol] || "" : "",
                    awbNumber: awbCol >= 0 ? cols[awbCol] || "" : "",
                    etdFromCsv: etdCol >= 0 ? cols[etdCol] || "" : ""
                };
            }).filter(r => r.houseNumber);
        }
        const importedAt = nowIso();
        const today = payload.flightDate || bangkokDate(importedAt);
        const planRound = normalizePlanRound(payload.planRound, importedAt);
        const matchedRows = rows.map(r => {
            const job = db.jobs.find(j => j.houseNumber === r.houseNumber);
            const loc = job ? (db.warehouseMap?.locations || []).find(l => l.occupiedBy?.some(o => o.houseNumber === r.houseNumber)) : null;
            return {
                ...r,
                matched: !!job,
                jobStatus: job?.status || null,
                customerName: job?.customerName || r.customerName || null,
                warehouseLocation: loc?.code || null,
                zoneId: loc?.zoneId || null,
                flightTime: r.etdFromCsv || job?.flightTime || null,
                destination: r.destination || job?.destination || job?.dest || null,
                awbNumber: r.awbNumber || job?.awbNumber || null,
                jobId: job?.id || null
            };
        });
        const prev = latestPlanForDate(db, today);
        const prevHouses = new Set((prev?.rows || []).map(r => r.houseNumber));
        const currHouses = new Set(matchedRows.map(r => r.houseNumber));
        const added = matchedRows.filter(r => !prevHouses.has(r.houseNumber));
        const removed = (prev?.rows || []).filter(r => !currHouses.has(r.houseNumber));
        const changed = prev ? added.length > 0 || removed.length > 0 : false;
        const plan = {
            id: `lp_${Date.now()}`,
            importedAt: importedAt,
            importedBy: importedBy || "admin",
            flightDate: today,
            planRound: planRound,
            cutoffRounds: LOAD_PLAN_ROUNDS,
            totalRows: matchedRows.length,
            matchedCount: matchedRows.filter(r => r.matched).length,
            rows: matchedRows,
            changes: {
                added: added,
                removed: removed,
                hasChanges: changed
            }
        };
        db.loadPlans.push(plan);
        if (db.loadPlans.length > 20) db.loadPlans = db.loadPlans.slice(-20);
        const planConfirmed = applyPlanConfirmation(db, plan, importedBy || "LoadPlan");
        if (changed && prev) {
            const alertMsg = `Load Plan เปลี่ยนแปลง: +${added.length} เพิ่ม, -${removed.length} ลบ`;
            if (!db.alerts) db.alerts = [];
            db.alerts.push({
                id: `alt_lp_${Date.now()}`,
                type: "warning",
                message: alertMsg,
                createdAt: nowIso(),
                read: false,
                source: "loadplan"
            });
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            plan: plan,
            changed: changed,
            added: added.length,
            removed: removed.length,
            planConfirmed: planConfirmed
        });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/loadplan/latest") {
        const db = readDb();
        const plans = db.loadPlans || [];
        const latest = plans[plans.length - 1] || null;
        const today = bangkokDate();
        const todayOutbound = (db.jobs || []).filter(j => {
            const inPlan = latest?.rows?.some(r => r.houseNumber === j.houseNumber);
            return inPlan && (j.pickupDate === today || (j.flightTime || "").slice(0, 10) === today);
        }).length;
        return sendJson(res, 200, {
            latest: latest,
            todayOutbound: todayOutbound,
            totalPlans: plans.length
        });
    }
    if ((req.method === "GET" || req.method === "POST") && pathname === "/api/loadplan/history") {
        const db = readDb();
        const plans = (db.loadPlans || []).map(p => ({
            id: p.id,
            importedAt: p.importedAt,
            importedBy: p.importedBy,
            flightDate: p.flightDate || p.workDate || "",
            planRound: p.planRound || "",
            versionLabel: planVersionLabel(p),
            totalRows: p.totalRows,
            matchedCount: p.matchedCount,
            hasChanges: p.changes?.hasChanges || false,
            added: p.changes?.added?.length || 0,
            removed: p.changes?.removed?.length || 0
        })).reverse();
        return sendJson(res, 200, {
            plans: plans
        });
    }
    // Customs Permit No (เลขที่ใบขนสินค้า) for the Export Weight Slip, saved per House.
    if (req.method === "POST" && pathname === "/api/jobs/customs-permit") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport", "CS" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์แก้ไขเลขที่ใบขน" });
        const houseNumbers = Array.isArray(payload.houseNumbers) ? [ ...new Set(payload.houseNumbers.map(h => String(h || "").trim()).filter(Boolean)) ] : [];
        const permit = String(payload.customsPermitNo ?? "").trim().replace(/\s+/g, " ");
        if (!houseNumbers.length) return sendJson(res, 400, { error: "กรุณาเลือก House อย่างน้อย 1 รายการ" });
        if (permit.length > 60) return sendJson(res, 422, { error: "เลขที่ใบขนยาวเกิน 60 ตัวอักษร" });
        const jobs = houseNumbers.map(h => (db.jobs || []).find(job => job.houseNumber === h));
        const missing = houseNumbers.filter((h, i) => !jobs[i]);
        if (missing.length) return sendJson(res, 404, { error: `ไม่พบ House: ${missing.slice(0, 3).join(", ")}` });
        const at = nowIso();
        const changed = jobs.filter(job => (job.customsPermitNo || "") !== permit);
        for (const job of changed) {
            Object.assign(job, { customsPermitNo: permit, customsPermitUpdatedAt: at, customsPermitUpdatedBy: actor.id, updatedAt: at });
            logActivity(db, { houseNumber: job.houseNumber, userId: actor.id, activityType: "CustomsPermitNoSet", note: permit || "(ลบ)" });
        }
        if (changed.length) writeDb(db);
        return sendJson(res, 200, { ok: true, updated: changed.length, jobs: jobs.map(normalizeJob) });
    }
    if (req.method === "POST" && pathname === "/api/loadplan/tag") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "WH3_TeamLeader", "Team_Transport" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์แก้ไข Load Plan" });
        payload.userId = actor.id;
        const {houseNumber: houseNumber, action: action} = payload;
        if (!houseNumber) return sendJson(res, 400, {
            error: "กรุณาระบุเลข House"
        });
        if (!db.loadPlans) db.loadPlans = [];
        let plan = db.loadPlans[db.loadPlans.length - 1];
        const today = payload.flightDate || bangkokDate();
        const planRound = normalizePlanRound(payload.planRound);
        if (!plan || plan.flightDate !== today) {
            plan = {
                id: `lp_${Date.now()}`,
                importedAt: nowIso(),
                importedBy: payload.userId || "admin",
                flightDate: today,
                planRound: planRound,
                cutoffRounds: LOAD_PLAN_ROUNDS,
                totalRows: 0,
                matchedCount: 0,
                rows: [],
                changes: {
                    added: [],
                    removed: [],
                    hasChanges: false
                }
            };
            db.loadPlans.push(plan);
        }
        const job = db.jobs.find(j => j.houseNumber === houseNumber);
        const loc = job ? (db.warehouseMap?.locations || []).find(l => l.occupiedBy?.some(o => o.houseNumber === houseNumber)) : null;
        const existsIdx = plan.rows.findIndex(r => r.houseNumber === houseNumber);
        if (action === "add") {
            if (existsIdx < 0) {
                const newRow = {
                    houseNumber: houseNumber,
                    flightNumber: job?.flightNumber || "",
                    weight: job?.weight || 0,
                    pieces: job?.pieces || 0,
                    matched: !!job,
                    jobStatus: job?.status || null,
                    customerName: job?.customerName || null,
                    warehouseLocation: loc?.code || null,
                    zoneId: loc?.zoneId || null,
                    manualTag: true
                };
                plan.rows.push(newRow);
                plan.changes.added.push(newRow);
                plan.changes.hasChanges = true;
            }
        } else if (action === "remove") {
            if (existsIdx >= 0) {
                const [removed] = plan.rows.splice(existsIdx, 1);
                plan.changes.removed.push(removed);
                plan.changes.hasChanges = true;
            }
        }
        plan.totalRows = plan.rows.length;
        plan.matchedCount = plan.rows.filter(r => r.matched).length;
        plan.importedAt = nowIso();
        if (action === "add") applyPlanConfirmation(db, plan, payload.userId || "LoadPlanManualTag");
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            plan: plan,
            inPlan: action === "add"
        });
    }
    if (req.method === "POST" && pathname === "/api/jobs/upload-doc") {
        const payload = await parseBody(req);
        const actor = sessionUser(db, req);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์อัปโหลดเอกสาร" });
        payload.userId = actor.id;
        if (!payload.houseNumber) return sendJson(res, 400, {
            error: "กรุณาระบุเลข House"
        });
        if (!payload.fileBase64) return sendJson(res, 400, {
            error: "fileBase64 required"
        });
        const job = findJob(db, payload.houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        const attachment = saveBase64File(db, {
            houseNumber: job.houseNumber,
            fileType: payload.fileType || "FieldDocument",
            base64: payload.fileBase64,
            mimeType: payload.mimeType || "image/jpeg"
        });
        logActivity(db, {
            houseNumber: job.houseNumber,
            activityType: "DocUpload",
            userId: payload.userId || "mobile"
        });
        job.updatedAt = nowIso();
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            attachment: attachment ? {
                fileId: attachment.fileId,
                fileType: attachment.fileType
            } : null
        });
    }
    // Small copy of one job photo for the gallery grid (made once, then served from disk).
    if (req.method === "GET" && pathname === "/api/jobs/photos/thumb") {
        const actor = requireSessionRole(db, req, jobPhotos.VIEW_ROLES);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูรูปของงาน" });
        const fileId = new URL(req.url, `http://${req.headers.host}`).searchParams.get("fileId") || "";
        const file = photoThumbs.safeId(fileId) && (db.attachments || []).find(item => item.fileId === fileId);
        if (!file) return sendJson(res, 404, { error: "ไม่พบไฟล์" });
        const thumb = await photoThumbs.getThumb(STORAGE_DIR, fileId, () => readJobFileBytes(file));
        if (!thumb) return sendJson(res, 415, { error: "ไฟล์นี้ย่อรูปไม่ได้" });
        res.writeHead(200, {
            "Content-Type": "image/jpeg",
            "Content-Length": thumb.length,
            // File ids never change content, so the browser can keep the copy.
            "Cache-Control": "private, max-age=31536000, immutable"
        });
        return res.end(thumb);
    }
    // All photos and files of one House by work stage; the ZIP holds the same files (optionally one stage).
    if (req.method === "GET" && (pathname === "/api/jobs/photos" || pathname === "/api/jobs/photos/zip")) {
        const actor = requireSessionRole(db, req, jobPhotos.VIEW_ROLES);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ดูรูปของงาน" });
        const urlObj = new URL(req.url, `http://${req.headers.host}`);
        const job = findJob(db, urlObj.searchParams.get("houseNumber") || "");
        if (!job) return sendJson(res, 404, { error: "ไม่พบงาน House นี้" });
        const photos = jobPhotos.list(db, job);
        if (pathname === "/api/jobs/photos") return sendJson(res, 200, { ok: true, ...photos });
        const stage = urlObj.searchParams.get("stage") || "";
        const picked = photos.groups.map((g, i) => ({ g, i })).filter(x => !stage || x.g.key === stage);
        const archive = new ZipArchive({ zlib: { level: 1 } });
        const chunks = [];
        const done = new Promise((resolve, reject) => {
            archive.on("data", chunk => chunks.push(Buffer.from(chunk)));
            archive.on("end", resolve);
            archive.on("error", reject);
        });
        let added = 0;
        const missing = [];
        for (const { g, i } of picked) for (const file of g.files) {
            const bytes = await readJobFileBytes(file);
            if (bytes) { archive.append(bytes, { name: jobPhotos.zipName(file, i) }); added += 1; }
            else missing.push(file.fileId);
        }
        if (missing.length) archive.append(Buffer.from("\uFEFFไฟล์ที่อ่านไม่ได้:\r\n" + missing.join("\r\n"), "utf8"), { name: "missing-files.txt" });
        if (!added && !missing.length) return sendJson(res, 404, { error: "ยังไม่มีรูปหรือไฟล์ในขั้นนี้" });
        archive.finalize();
        await done;
        const body = Buffer.concat(chunks);
        const name = `SCD-${String(job.houseNumber).replace(/[^A-Za-z0-9-]/g, "")}${stage ? "-" + stage.replace(/[^a-z]/g, "") : ""}-photos.zip`;
        res.writeHead(200, {
            "Content-Type": "application/zip",
            "Content-Length": body.length,
            "Content-Disposition": `attachment; filename="${name}"`,
            "Cache-Control": "private, no-store"
        });
        return res.end(body);
    }
    if (req.method === "GET" && pathname === "/api/jobs/timeline") {
        const urlObj = new URL(req.url, `http://${req.headers.host}`);
        const houseNumber = urlObj.searchParams.get("houseNumber") || "";
        const job = findJob(db, houseNumber);
        if (!job) return sendJson(res, 404, {
            error: "ไม่พบงาน House นี้"
        });
        const userName = id => (db.users.find(u => u.id === id) || {}).name || id || "";
        const activities = (db.activityLogs || []).filter(l => l.houseNumber === job.houseNumber).slice(-50).reverse().map(l => ({
            activityType: l.activityType,
            userId: l.userId,
            userName: userName(l.userId),
            createdAt: l.createdAt,
            timeLabel: formatBangkok(l.createdAt),
            startTime: l.startTime || "",
            endTime: l.endTime || "",
            location: l.locationId || l.location || ""
        }));
        const files = (db.attachments || []).filter(f => f.houseNumber === job.houseNumber).map(f => ({
            fileId: f.fileId,
            fileType: f.fileType,
            createdAt: f.createdAt
        }));
        return sendJson(res, 200, {
            ok: true,
            job: normalizeJob(job),
            activities: activities,
            files: files
        });
    }
    if (req.method === "POST" && pathname === "/api/jobs/cs-confirm") {
        let payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport", "CS" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ยืนยันงานแทน CS" });
        try { payload = csDispatch.validateApproval(db, payload); }
        catch (error) { return sendJson(res, error.statusCode || 422, {error:error.message}); }
        payload.confirmedBy = actor.name || actor.id;
        payload.userId = actor.id;
        const {houseNumbers: houseNumbers, invoiceNo: invoiceNo, confirmedBy: confirmedBy, evidenceChannel: evidenceChannel, evidenceNote: evidenceNote, evidenceFiles: evidenceFiles} = payload;
        if (!houseNumbers?.length) return sendJson(res, 400, {
            error: "กรุณาเลือก House อย่างน้อย 1 รายการ"
        });
        const now = nowIso();
        let confirmed = 0;
        (db.jobs || []).forEach(job => {
            if (houseNumbers.includes(job.houseNumber)) {
                job.csConfirmed = true;
                job.csRejected = false;
                job.csConfirmedBy = confirmedBy || "CS";
                job.csConfirmedAt = now;
                csDispatch.applyCsDetails(job, payload);
                if (payload.specialRelease && !job.csInvoiceNo) {
                    job.invoicePending = true;
                    job.specialRelease = { reason: payload.specialReleaseReason, by: job.csConfirmedBy, at: now };
                } else if (job.csInvoiceNo) {
                    if (job.invoicePending) job.invoiceFilledAt = now;
                    job.invoicePending = false;
                }
                const approvalStatus = job.manualExtra || job.afterFinalRound ? "ManualExtraApproved" : "CSApproved";
                job.approvalStatus = approvalStatus;
                job.csApprovalRequired = false;
                job.evidenceRequired = false;
                job.evidenceChannel = evidenceChannel || job.evidenceChannel || "";
                job.evidenceNote = evidenceNote || job.evidenceNote || "";
                if (Array.isArray(evidenceFiles) && evidenceFiles.length) {
                    saveBase64Files(db, {
                        houseNumber: job.houseNumber,
                        fileType: "CSApprovalEvidence",
                        files: evidenceFiles
                    });
                    job.csEvidenceAttachedAt = now;
                }
                job.approvalTrail ||= [];
                job.approvalTrail.push({
                    at: now,
                    type: approvalStatus,
                    by: job.csConfirmedBy,
                    from: "PendingCSApproval",
                    to: approvalStatus,
                    channel: job.evidenceChannel,
                    note: job.evidenceNote,
                    ...(job.invoicePending ? { specialRelease: true, specialReleaseReason: payload.specialReleaseReason } : {}),
                    invoiceNo: job.csInvoiceNo || "",
                    contactName: job.csContactName || "", contactPhone: job.csContactPhone || ""
                });
                job.updatedAt = now;
                confirmed++;
            }
        });
        logActivity(db, {
            activityType: "CSConfirm",
            houseNumbers: houseNumbers,
            invoiceNo: invoiceNo,
            confirmedBy: confirmedBy,
            count: confirmed
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            confirmed: confirmed,
            jobs: (db.jobs || []).filter(job => houseNumbers.includes(job.houseNumber)).map(normalizeJob)
        });
    }
    if (req.method === "GET" && pathname === "/api/jobs/cs-history") {
        const db2 = readDb();
        const jobs = (db2.jobs || []).filter(j => j.csConfirmed && j.csConfirmedAt)
            .sort((a, b) => String(b.csConfirmedAt).localeCompare(String(a.csConfirmedAt))).slice(0, 500)
            .map(j => ({...shippingPresentation.csHistory(j), timeLabel: formatBangkok(j.csConfirmedAt)}));
        return sendJson(res, 200, {
            ok: true,
            jobs: jobs
        });
    }
    if (req.method === "GET" && pathname === "/api/jobs/pending-cs") {
        const db = readDb();
        const pending = (db.jobs || []).filter(j => j.status !== "Cancelled" && (j.csConfirmed === false || j.approvalStatus === "PendingCSApproval"));
        return sendJson(res, 200, {
            jobs: pending.map(normalizeJob)
        });
    }
    if (req.method === "POST" && pathname === "/api/jobs/cs-reject") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = requireSessionRole(db, req, [ "Admin", "Executive", "Team_Transport", "CS" ]);
        if (!actor) return sendJson(res, 403, { error: "ไม่มีสิทธิ์ปฏิเสธงานแทน CS" });
        payload.rejectedBy = actor.name || actor.id;
        payload.userId = actor.id;
        const {houseNumbers: houseNumbers, reason: reason, rejectedBy: rejectedBy} = payload;
        if (!houseNumbers?.length) return sendJson(res, 400, {
            error: "กรุณาเลือก House อย่างน้อย 1 รายการ"
        });
        try { workflowIntegrity.rejectCs(db, payload, findJob); }
        catch (error) { return sendJson(res, error.statusCode || 409, { error: error.message }); }
        const now = nowIso();
        (db.jobs || []).forEach(job => {
            if (houseNumbers.includes(job.houseNumber)) {
                job.csConfirmed = false;
                job.csRejected = true;
                job.csRejectedReason = reason || "";
                job.csRejectedBy = rejectedBy || "CS";
                job.csRejectedAt = now;
                job.approvalStatus = "CSRejected";
                job.csApprovalRequired = true;
                job.evidenceRequired = true;
                // Reject approval without erasing physical progress or transport evidence.
                job.approvalTrail ||= [];
                job.approvalTrail.push({ at: now, type: "CSRejected", by: payload.userId, reason: reason, physicalStatus: job.status });
                logActivity(db, { houseNumber: job.houseNumber, userId: payload.userId, activityType: "CSRejected", reason: reason, physicalStatus: job.status });
                job.updatedAt = now;
            }
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true
        });
    }
    if (req.method === "GET" && pathname === "/api/hr/bootstrap") {
        const db = readDb();
        const viewer = sessionUser(db, req);
        const visibleEmployee = employeeId => hrSecurity.canView(db, viewer, employeeId);
        const visibleProfiles = Object.fromEntries(Object.entries(db.hr.employeeProfiles || {}).filter(([ employeeId ]) => visibleEmployee(employeeId)));
        const notifications = (db.notifications || []).filter(item => item.module === "HR" && hrSecurity.notificationVisible(item, viewer)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 30);
        return sendJson(res, 200, {
            leaveRequests: (db.hr.leaveRequests || []).filter(request => visibleEmployee(request.employeeId)),
            otRequests: (db.hr.otRequests || []).filter(request => visibleEmployee(request.employeeId)),
            settings: db.hr.settings,
            policy: hrWorkflows.policy(db),
            readiness: hrSecurity.manages(viewer) ? hrWorkflows.readiness(db) : null,
            auditLogs: hrSecurity.manages(viewer) ? (db.hr.auditLogs || []).slice(-50).reverse() : [],
            employeeProfiles: visibleProfiles,
            checkInLocations: db.hr.checkInLocations,
            workArea: hrSecurity.manages(viewer) ? workAreaGeofence.settings(db) : null,
            attendanceCorrections: (db.hr.attendanceCorrections || []).filter(request => visibleEmployee(request.employeeId)),
            payrollProfiles: viewer && [ "Admin", "Executive" ].includes(viewer.role) ? db.hr.payrollProfiles : {},
            payrollRuns: viewer && [ "Admin", "Executive" ].includes(viewer.role) ? db.hr.payrollRuns.slice(0, 24) : [],
            notifications
        });
    }
    if (req.method === "POST" && pathname === "/api/hr/bulk-import") {
        const payload = await parseBody(req);
        let result;
        try {
            result = await persistConfirmed(db => hrBulkImport.importRoster(db, {
                actor: sessionUser(db, req),
                records: payload.records,
                preview: payload.preview !== false,
                now: nowIso()
            }));
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === 'POST' && pathname === '/api/hr/policy') {
        const payload = await parseBody(req);
        const db = readDb();
        try { hrWorkflows.savePolicy(db, payload, sessionUser(db, req), nowIso()); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        hrWorkflows.audit(db, sessionUser(db, req), pathname, payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, settings: db.hr.settings, policy: hrWorkflows.policy(db) });
    }
    if (req.method === 'POST' && pathname === '/api/hr/leave-certificate') {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            sickCertificate.checkAttach(db, { actor, id: payload.id });
            const decoded = sickCertificate.decode(payload.fileBase64);
            const file = await saveMedicalCertificate(decoded);
            const request = sickCertificate.attach(db, { actor, id: payload.id, file, mimeType: decoded.mimeType, size: decoded.bytes.length, at: nowIso() });
            notifyCertificateAttached(db, request, actor);
            hrWorkflows.audit(db, actor, pathname, { id: payload.id }, nowIso());
            writeDb(db);
            return sendJson(res, 200, { ok: true, request, leaveRequests: hrSecurity.scoped(db, actor, db.hr.leaveRequests) });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/leave-certificate') {
        const db = readDb();
        try {
            const request = sickCertificate.checkView(db, { actor: sessionUser(db, req), id: new URL(req.url, 'http://localhost').searchParams.get('id') });
            const bytes = await readMedicalCertificate(request.medicalCertificate.file);
            if (!bytes) return sendJson(res, 404, { error: 'ไม่พบไฟล์ใบรับรองแพทย์' });
            res.writeHead(200, { 'Content-Type': request.medicalCertificate.mimeType || 'application/octet-stream', 'Content-Length': bytes.length, 'Cache-Control': 'private, no-store' });
            res.end(bytes);
            return;
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/leave-certificates/open') {
        const db = readDb();
        try { return sendJson(res, 200, { leaves: sickCertificate.openList(db, { actor: sessionUser(db, req) }) }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/my-profile') {
        const db = readDb();
        try { return sendJson(res, 200, myProfile.view(db, { actor: sessionUser(db, req), photoOf: peopleViewer.photoOf })); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'POST' && pathname === '/api/hr/my-profile/fill') {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            let photoUrl = '';
            if (payload.photoBase64) {
                const me = (db.users || []).find(u => u.id === actor?.id);
                if (!me) throw Object.assign(new Error('กรุณาเข้าสู่ระบบ'), { statusCode: 401 });
                if (peopleViewer.photoOf(db, me)) throw Object.assign(new Error('มีรูปในทะเบียนแล้ว ถ้าต้องการเปลี่ยนรูปให้ติดต่อ HR'), { statusCode: 409 });
                livePhoto.check(payload.photoMeta || {}, 'รูปโปรไฟล์', { payload, maxAgeMinutes: 10 });
                // Validate the text fields before the photo is stored.
                myProfile.fill(structuredClone(db), { actor, changes: payload, photoUrl: 'pending', at: nowIso() });
                photoUrl = await savePeopleDirectoryPhoto(payload.photoBase64, me.id);
            }
            const fields = myProfile.fill(db, { actor, changes: payload, photoUrl, at: nowIso() });
            writeDb(db);
            return sendJson(res, 200, { ok: true, fields, profile: myProfile.view(db, { actor, photoOf: peopleViewer.photoOf }) });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'POST' && pathname === '/api/hr/my-profile/report') {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            const item = myProfile.report(db, { actor, topic: payload.topic, message: payload.message, at: nowIso() });
            (db.users || []).filter(user => [ "Admin", "Executive" ].includes(user.role) && user.status !== "Inactive").forEach(user => createHrNotification(db, {
                recipientUserId: user.id, title: "พนักงานแจ้งเงินเดือนไม่ถูกต้อง",
                body: `${item.employeeCode} ${item.employeeName} แจ้งเรื่อง${myProfile.TOPICS[item.topic]}: ${item.message.slice(0, 120)}`,
                request: item, kind: "profile_report", actor
            }));
            writeDb(db);
            return sendJson(res, 200, { ok: true, report: item });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/profile-reports') {
        const db = readDb();
        const status = new URL(req.url, 'http://localhost').searchParams.get('status') || 'open';
        try { return sendJson(res, 200, { reports: myProfile.list(db, { actor: sessionUser(db, req), status }) }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'POST' && pathname === '/api/hr/profile-reports/resolve') {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            const item = myProfile.resolve(db, { actor, id: payload.id, note: payload.note, at: nowIso() });
            createHrNotification(db, { recipientUserId: item.employeeId, title: "HR ตรวจเรื่องที่คุณแจ้งแล้ว", body: item.resolutionNote || `เรื่อง${myProfile.TOPICS[item.topic]}ได้รับการแก้ไขแล้ว`, request: item, kind: "profile_report", actor });
            writeDb(db);
            return sendJson(res, 200, { ok: true, report: item });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/attendance-photos') {
        const db = readDb();
        const date = new URL(req.url, 'http://localhost').searchParams.get('date');
        try { return sendJson(res, 200, { date, records: attendanceSelfie.reviewList(db, { actor: sessionUser(db, req), date, photoOf: peopleViewer.photoOf }), requireSelfie: attendanceSelfie.required(db) }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === 'POST' && pathname === '/api/hr/attendance-photos/review') {
        const payload = await parseBody(req);
        const db = readDb();
        try {
            const faceReview = attendanceSelfie.review(db, { actor: sessionUser(db, req), attendanceId: payload.attendanceId, result: payload.result, note: payload.note, at: nowIso() });
            writeDb(db);
            return sendJson(res, 200, { ok: true, faceReview });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
    }
    if (req.method === "POST" && pathname === "/api/attendance/client-failure") {
        const payload = await parseBody(req);
        const failDb = readDb();
        try {
            if (attendanceFailures.recordClient(failDb, sessionUser(failDb, req), payload, nowIso())) writeDb(failDb);
            return sendJson(res, 200, { ok: true });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/attendance/failures") {
        const failDb = readDb();
        const query = new URL(req.url, "http://localhost").searchParams;
        const actor = sessionUser(failDb, req);
        if (!actor) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบ" });
        const rows = attendanceFailures.list(failDb, hrSecurity.scoped(failDb, actor, failDb.attendanceFailures || [], "userId"), { from: query.get("from"), to: query.get("to") });
        return sendJson(res, 200, { rows, reasons: attendanceFailures.REASONS, keepDays: attendanceFailures.KEEP_DAYS });
    }
    if (req.method === 'GET' && pathname === '/api/hr/attendance-dashboard') {
        const db = readDb();
        const date = new URL(req.url, 'http://localhost').searchParams.get('date');
        try { return sendJson(res, 200, attendanceDashboard.dayView(db, sessionUser(db, req), date, { canView: hrSecurity.canView, nowIso: nowIso() })); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === 'GET' && pathname === '/api/hr/attendance-history') {
        const db = readDb();
        const query = new URL(req.url, 'http://localhost').searchParams;
        const from = query.get('from'), to = query.get('to');
        try { hrWorkflows.calendarDays(from, to, db); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const records = hrSecurity.scoped(db, sessionUser(db, req), db.attendance, 'userId').filter(item => !item.isSimulation && item.date >= from && item.date <= to);
        return sendJson(res, 200, { records, from, to });
    }
    if (req.method === "POST" && pathname === "/api/hr/profile") {
        const payload = await parseBody(req);
        const db = readDb();
        try { hrWorkflows.validateProfile(db, payload); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const user = (db.users || []).find(item => item.id === payload.employeeId);
        if (!user) return sendJson(res, 404, { error: "Employee not found" });
        const profile = db.hr.employeeProfiles[user.id] || { employeeId: user.id, createdAt: nowIso() };
        const text = value => String(value || "").trim().slice(0, 500);
        Object.assign(profile, {
            employeeId: user.id,
            nickname: text(payload.nickname),
            email: text(payload.email),
            department: text(payload.department),
            position: text(payload.position),
            employeeLevel: text(payload.employeeLevel),
            supervisorId: text(payload.supervisorId),
            branch: text(payload.branch),
            startDate: text(payload.startDate).slice(0, 10),
            employmentType: text(payload.employmentType),
            // Keep values the employee filled in when the form does not send them.
            emergencyContactName: "emergencyContactName" in payload ? text(payload.emergencyContactName) : profile.emergencyContactName || "",
            emergencyContactPhone: "emergencyContactPhone" in payload ? text(payload.emergencyContactPhone) : profile.emergencyContactPhone || "",
            address: "address" in payload ? text(payload.address) : profile.address || "",
            assignedLocationIds: Array.isArray(payload.assignedLocationIds) ? payload.assignedLocationIds.map(String).slice(0, 20) : [],
            updatedAt: nowIso()
        });
        db.hr.employeeProfiles[user.id] = profile;
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, profile, employeeProfiles: hrSecurity.profiles(db, sessionUser(db, req)) });
    }
    if (req.method === "POST" && pathname === "/api/hr/checkin-location") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        const name = String(payload.name || "").trim().slice(0, 160);
        if ([payload.latitude, payload.longitude].some(value => !['number', 'string'].includes(typeof value) || String(value).trim() === '')) return sendJson(res, 400, { error: 'กรุณาระบุพิกัดจุดลงเวลาให้ครบ' });
        const latitude = Number(payload.latitude);
        const longitude = Number(payload.longitude);
        const radiusMeters = Number(payload.radiusMeters || db.hr.settings.attendance.defaultRadiusMeters || 200);
        if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || !Number.isFinite(radiusMeters) || radiusMeters < 20 || radiusMeters > 5000) return sendJson(res, 400, { error: "Invalid check-in location" });
        let location = payload.id ? db.hr.checkInLocations.find(item => item.id === payload.id) : null;
        // Personal site: the form sends employee codes; a toggle resends the stored ids; otherwise keep what is stored.
        let onlyEmployeeIds = Array.isArray(location?.onlyEmployeeIds) ? location.onlyEmployeeIds : [];
        if (payload.onlyEmployeeCodes !== undefined) {
            const codes = [...new Set((Array.isArray(payload.onlyEmployeeCodes) ? payload.onlyEmployeeCodes : String(payload.onlyEmployeeCodes || "").split(/[\s,]+/)).map(code => String(code || "").trim().toUpperCase()).filter(Boolean))];
            const found = codes.map(code => (db.users || []).find(user => String(user.code || "").toUpperCase() === code && user.status !== "Inactive"));
            const missing = codes.filter((code, index) => !found[index]);
            if (missing.length) return sendJson(res, 400, { error: `ไม่พบพนักงานรหัส ${missing.join(", ")}` });
            onlyEmployeeIds = found.map(user => user.id);
        } else if (Array.isArray(payload.onlyEmployeeIds)) {
            onlyEmployeeIds = payload.onlyEmployeeIds.filter(id => (db.users || []).some(user => user.id === id));
        }
        if (onlyEmployeeIds.length && payload.testOnly === true) return sendJson(res, 400, { error: "เลือกได้อย่างเดียว: เฉพาะบัญชีทดสอบ หรือ เฉพาะพนักงานที่ระบุ" });
        if (!location) {
            location = { id: `LOC-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, createdAt: nowIso() };
            db.hr.checkInLocations.push(location);
        }
        Object.assign(location, { name, latitude, longitude, radiusMeters, active: payload.active !== false, testOnly: payload.testOnly === true, onlyEmployeeIds, branch: String(payload.branch || "").trim().slice(0, 160), updatedAt: nowIso() });
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, location, checkInLocations: db.hr.checkInLocations });
    }
    if (req.method === "POST" && pathname === "/api/hr/attendance-settings") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        const defaultRadiusMeters = Number(payload.defaultRadiusMeters);
        if (!Number.isFinite(defaultRadiusMeters) || defaultRadiusMeters < 20 || defaultRadiusMeters > 5000) return sendJson(res, 400, { error: "รัศมีต้องอยู่ระหว่าง 20 ถึง 5,000 เมตร" });
        const enforceAssignedLocations = payload.enforceAssignedLocations === true;
        if (enforceAssignedLocations && !(db.hr.checkInLocations || []).some(location => hrSecurity.realSite(location))) return sendJson(res, 409, { error: "ต้องสร้างจุดเช็กอินอย่างน้อย 1 จุดก่อนเปิดบังคับ GPS" });
        const previousAttendance = db.hr.settings.attendance || {};
        const requireSelfie = typeof payload.requireSelfie === "boolean" ? payload.requireSelfie : previousAttendance.requireSelfie !== false;
        db.hr.settings.attendance = { ...previousAttendance, defaultRadiusMeters, enforceAssignedLocations, requireSelfie };
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, settings: db.hr.settings });
    }
    if (req.method === "POST" && pathname === "/api/hr/work-area") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        let workArea;
        try { workArea = workAreaGeofence.readSettings(db, payload); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        db.hr.settings.attendance = { ...(db.hr.settings.attendance || {}), workArea: { ...workArea, updatedAt: nowIso(), updatedBy: actor.id } };
        hrWorkflows.audit(db, actor, pathname, { action: `work-area:${workArea.enabled ? "on" : "off"}:${workArea.polygon.length}` }, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, settings: db.hr.settings, workArea: workAreaGeofence.settings(db) });
    }
    if (req.method === "POST" && pathname === "/api/hr/attendance-shifts") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        let shifts;
        try { shifts = attendanceShift.cleanShifts(payload.shifts, { newId: () => `SHIFT-${Date.now()}-${crypto.randomBytes(3).toString("hex")}` }); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        db.hr.settings.attendance = { ...(db.hr.settings.attendance || {}), shifts };
        hrWorkflows.audit(db, actor, pathname, { action: `shifts:${shifts.length}` }, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, settings: db.hr.settings });
    }
    if (req.method === "POST" && pathname === "/api/hr/attendance-cleanup") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || actor.role !== "Admin") return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบเท่านั้น" });
        const apply = payload.apply === true;
        let result;
        try { result = attendanceShift.cleanup(db, payload, { actor, at: nowIso(), apply }); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message }); }
        if (apply) {
            hrWorkflows.audit(db, actor, pathname, { action: `closed:${result.close.length} removed:${result.remove.length}` }, nowIso());
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, applied: apply, ...result });
    }
    if (req.method === "POST" && pathname === "/api/hr/payroll-profile") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        const employee = (db.users || []).find(user => user.id === payload.employeeId);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        if (!employee) return sendJson(res, 404, { error: "Employee not found" });
        const amount = value => { const number = Number(value || 0); return Number.isFinite(number) && number >= 0 ? number : null; };
        const baseSalary = amount(payload.baseSalary);
        if (baseSalary === null) return sendJson(res, 400, { error: "ฐานเงินเดือนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป" });
        db.hr.payrollProfiles[employee.id] = { employeeId: employee.id, baseSalary, fixedAllowance: amount(payload.fixedAllowance) || 0, fixedDeduction: amount(payload.fixedDeduction) || 0, bankName: String(payload.bankName || "").trim().slice(0, 120), bankAccountLast4: String(payload.bankAccountLast4 || "").replace(/\D/g, "").slice(-4), updatedAt: nowIso(), updatedBy: actor.id };
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, payrollProfiles: db.hr.payrollProfiles });
    }
    if (req.method === "POST" && pathname === "/api/hr/payroll-run") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor || ![ "Admin", "Executive" ].includes(actor.role)) return sendJson(res, 403, { error: "เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น" });
        const periodStart = String(payload.periodStart || "").slice(0, 10), periodEnd = String(payload.periodEnd || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd) || periodEnd < periodStart) return sendJson(res, 400, { error: "ระบุช่วงรอบจ่ายไม่ถูกต้อง" });
        let preview;
        try { preview = hrWorkflows.payrollPreview(db, periodStart, periodEnd); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const run = { id: `PAY-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, periodStart, periodEnd, status: "draft", ...preview, createdAt: nowIso(), createdBy: actor.id };
        db.hr.payrollRuns.unshift(run);
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 201, { ok: true, run, payrollRuns: db.hr.payrollRuns });
    }
    if (req.method === "GET" && pathname === "/api/hr/approvals") {
        const db = readDb();
        try { return sendJson(res, 200, { ...hrApprovals.inbox(db, sessionUser(db, req)), firstApprover: hrApprovals.firstApprover(db), firstApprovers: hrApprovals.firstApprovers(db) }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/hr/absences") {
        const db = readDb();
        try { return sendJson(res, 200, { absences: hrAbsence.list(db, sessionUser(db, req)), settings: hrAbsence.settings(db), roles: hrAbsence.DEFAULT_ROLES }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/hr/absence-action") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            const record = hrAbsence.act(db, actor, payload, nowIso());
            notifyAbsenceStep(db, record, payload.action, actor);
            hrWorkflows.audit(db, actor, pathname, payload, nowIso());
            writeDb(db);
            return sendJson(res, 200, { ok: true, record, absences: hrAbsence.list(db, actor) });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/hr/absence-settings") {
        const payload = await parseBody(req);
        const db = readDb();
        const actor = sessionUser(db, req);
        try {
            hrAbsence.saveSettings(db, actor, payload, nowIso());
            const created = payload.runNow === true ? runAbsenceScan(db) : [];
            hrWorkflows.audit(db, actor, pathname, payload, nowIso());
            writeDb(db);
            return sendJson(res, 200, { ok: true, settings: hrAbsence.settings(db), created: created.length, absences: hrAbsence.list(db, actor) });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/hr/first-approver") {
        const payload = await parseBody(req);
        const db = readDb();
        try {
            const firstApprover = hrApprovals.setFirstApprover(db, { actor: sessionUser(db, req), userId: payload.userId, userIds: payload.userIds, at: nowIso() });
            writeDb(db);
            return sendJson(res, 200, { ok: true, firstApprover, firstApprovers: hrApprovals.firstApprovers(db), settings: db.hr.settings });
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "POST" && pathname === "/api/hr/attendance-correction") {
        const payload = await parseBody(req);
        const db = readDb();
        const user = (db.users || []).find(item => item.id === payload.employeeId);
        if (!user) return sendJson(res, 404, { error: "Employee not found" });
        const permission = hrRequireSelfServiceActor(db, req, user.id);
        if (permission.error) return sendJson(res, 403, { error: permission.error });
        let checkedCorrection;
        try { hrWorkflows.correctionWindow(payload, nowIso()); checkedCorrection = hrWorkflows.checkCorrection(db, { ...payload, employeeId: user.id }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const targetDate = String(payload.targetDate || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || !String(payload.reason || "").trim()) return sendJson(res, 400, { error: "Target date and reason are required" });
        const missed = [ "checkIn", "checkOut", "both" ].includes(payload.missed) ? payload.missed : "";
        const request = { id: `ATC-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, employeeId: user.id, targetDate, requestedCheckIn: String(payload.requestedCheckIn || "").slice(0, 5), requestedCheckOut: String(payload.requestedCheckOut || "").slice(0, 5), missed, reason: String(payload.reason).trim().slice(0, 2e3), status: "pendingLead", createdAt: nowIso(), trail: [] };
        Object.assign(request, checkedCorrection);
        db.hr.attendanceCorrections.unshift(request);
        notifyHrApprover(db, request, "attendance");
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 201, { ok: true, request, attendanceCorrections: hrSecurity.scoped(db, sessionUser(db, req), db.hr.attendanceCorrections) });
    }
    if (req.method === "POST" && pathname === "/api/hr/leave") {
        const payload = await parseBody(req);
        const db = readDb();
        const user = (db.users || []).find(item => item.id === payload.employeeId);
        if (!user) return sendJson(res, 404, { error: "Employee not found" });
        const permission = hrRequireSelfServiceActor(db, req, user.id);
        if (permission.error) return sendJson(res, 403, { error: permission.error });
        // Older phone builds sent "morning"/"afternoon" and were saved as a full day.
        payload.part = { morning: "am", afternoon: "pm" }[payload.part] || payload.part;
        let checkedLeave;
        try { checkedLeave = hrWorkflows.checkLeave(db, { ...payload, endDate: payload.endDate || payload.startDate, part: payload.part || 'full' }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const startDate = String(payload.startDate || "").slice(0, 10);
        const endDate = String(payload.endDate || startDate).slice(0, 10);
        const part = [ "full", "am", "pm", "time" ].includes(payload.part) ? payload.part : "full";
        const allowedTypes = new Set([ "sick", "personal", "vacation", "other" ]);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) return sendJson(res, 400, { error: "Invalid leave dates" });
        const days = part === "full" ? Math.floor((new Date(`${endDate}T00:00:00Z`) - new Date(`${startDate}T00:00:00Z`)) / 864e5) + 1 : .5;
        const request = {
            id: `LV-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            employeeId: user.id,
            type: allowedTypes.has(payload.type) ? payload.type : "other",
            part,
            startDate,
            endDate,
            ...(part === "time" ? { startTime: String(payload.startTime || ""), endTime: String(payload.endTime || "") } : {}),
            days,
            reason: String(payload.reason || "-").trim().slice(0, 2e3) || "-",
            status: "pendingLead",
            zone: user.role === "Driver" ? "Pickup" : user.role === "WH_Staff" ? "WH3" : "Operations",
            createdAt: nowIso(),
            remainingQuotaAtSubmit: Number(payload.remainingQuotaAtSubmit || 0),
            trail: []
        };
        Object.assign(request, checkedLeave);
        if (request.type === "sick") {
            request.certificateRequired = true;
            request.medicalCertificate = null;
            if (payload.certificateBase64) {
                try {
                    const decoded = sickCertificate.decode(payload.certificateBase64);
                    const file = await saveMedicalCertificate(decoded);
                    request.medicalCertificate = { file, mimeType: decoded.mimeType, size: decoded.bytes.length, uploadedAt: nowIso(), uploadedBy: permission.actor.id };
                } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message, code: error.code }); }
            }
        }
        db.hr.leaveRequests.unshift(request);
        notifyHrApprover(db, request, "leave");
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 201, { ok: true, request, leaveRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.leaveRequests), otRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.otRequests), settings: db.hr.settings });
    }
    if (req.method === "POST" && pathname === "/api/hr/ot") {
        const payload = await parseBody(req);
        const db = readDb();
        const user = (db.users || []).find(item => item.id === payload.employeeId);
        if (!user) return sendJson(res, 404, { error: "Employee not found" });
        const permission = hrRequireSelfServiceActor(db, req, user.id);
        if (permission.error) return sendJson(res, 403, { error: permission.error });
        let checkedOt;
        try { checkedOt = hrWorkflows.checkOt(db, payload); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const date = String(payload.date || "").slice(0, 10);
        const startTime = String(payload.startTime || "");
        const endTime = String(payload.endTime || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) return sendJson(res, 400, { error: "Invalid OT date or time" });
        const [ sh, sm ] = startTime.split(":").map(Number);
        const [ eh, em ] = endTime.split(":").map(Number);
        const start = sh * 60 + sm;
        let end = eh * 60 + em;
        if (end < start) end += 1440;
        const requestedHours = Math.max(0, Math.round((end - start) / 6) / 10);
        if (!requestedHours) return sendJson(res, 400, { error: "OT hours must be greater than zero" });
        const request = {
            id: `OT-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            employeeId: user.id,
            date,
            startTime,
            endTime,
            requestedHours,
            workRef: String(payload.workRef || "งานปฏิบัติการ").trim().slice(0, 500),
            reason: String(payload.reason || "-").trim().slice(0, 2e3) || "-",
            status: "pendingLead",
            actualHours: 0,
            paidHours: 0,
            rate: Number(db.hr.settings.otRates.normal || 1.5),
            createdAt: nowIso(),
            trail: []
        };
        Object.assign(request, checkedOt);
        db.hr.otRequests.unshift(request);
        notifyHrApprover(db, request, "ot");
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 201, { ok: true, request, leaveRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.leaveRequests), otRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.otRequests), settings: db.hr.settings });
    }
    if (req.method === "POST" && pathname === "/api/hr/request-action") {
        const payload = await parseBody(req);
        const db = readDb();
        const kind = [ "leave", "ot", "attendance" ].includes(payload.kind) ? payload.kind : "leave";
        const list = kind === "ot" ? db.hr.otRequests : kind === "attendance" ? db.hr.attendanceCorrections : db.hr.leaveRequests;
        const request = list.find(item => item.id === payload.id);
        if (!request) return sendJson(res, 404, { error: "HR request not found" });
        const actor = sessionUser(db, req);
        if (!actor) return sendJson(res, 403, { error: "ไม่พบผู้ดำเนินการ HR" });
        const actorName = actor.name || "System";
        const action = String(payload.action || "");
        const canLead = hrSecurity.canLead(db, actor, request.employeeId);
        const canExecutive = [ "Admin", "Executive" ].includes(actor.role);
        const canCancel = actor.id === request.employeeId || canExecutive;
        if (action === "approve") {
            if (request.status === "pendingLead") {
                if (!canLead) return sendJson(res, 403, { error: "เฉพาะหัวหน้างานที่ได้รับมอบหมายเท่านั้นที่อนุมัติขั้นต้นได้" });
                request.status = "pendingExecutive";
                request.trail = [ ...(request.trail || []), { step: "lead", action: "approved", by: actorName, at: nowIso() } ];
                notifyHrExecutive(db, request, kind, actor);
            } else if (request.status === "pendingExecutive") {
                if (!canExecutive) return sendJson(res, 403, { error: "เฉพาะผู้บริหารหรือผู้ดูแลระบบเท่านั้นที่อนุมัติขั้นสุดท้ายได้" });
                try {
                    if (kind === 'leave') hrWorkflows.checkLeave(db, request, request.id);
                    if (kind === 'attendance') applyApprovedAttendanceCorrection(db, request);
                } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
                request.status = "approved";
                request.approvedAt = nowIso();
                request.trail = [ ...(request.trail || []), { step: "executive", action: "approved", by: actorName, at: nowIso() } ];
                notifyHrEmployee(db, request, kind, "คำขอได้รับอนุมัติ", "คำขอ HR ของคุณได้รับอนุมัติแล้ว");
            } else return sendJson(res, 409, { error: "Request is not awaiting approval" });
        } else if (action === "recordActual" && kind === "ot" && request.status === "approved") {
            let actual;
            try { actual = hrWorkflows.number(payload.actualHours, 'ชั่วโมง OT จริง', 24); }
            catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
            if (!Number.isFinite(actual) || actual < 0) return sendJson(res, 400, { error: "Invalid actual OT hours" });
            request.actualHours = actual;
            request.paidHours = Math.min(actual, Number(request.requestedHours || 0));
            request.status = "done";
            request.trail = [ ...(request.trail || []), { step: "actual", action: "recorded", by: actorName, at: nowIso() } ];
        } else if (action === "close" && kind === "ot" && request.status === "done") {
            request.status = "closed";
            request.closedAt = nowIso();
        } else if (action === "reject" && [ "pendingLead", "pendingExecutive" ].includes(request.status)) {
            if (request.status === "pendingLead" && !canLead || request.status === "pendingExecutive" && !canExecutive) return sendJson(res, 403, { error: "คุณไม่มีสิทธิ์ดำเนินการคำขอนี้" });
            const rejectionStep = request.status === "pendingExecutive" ? "executive" : "lead";
            request.status = "rejected";
            request.rejectionReason = String(payload.reason || "-").trim().slice(0, 2e3) || "-";
            request.trail = [ ...(request.trail || []), { step: rejectionStep, action: "rejected", by: actorName, at: nowIso(), reason: request.rejectionReason } ];
            notifyHrEmployee(db, request, kind, "คำขอไม่ผ่านการอนุมัติ", `เหตุผล: ${request.rejectionReason}`);
        } else if (action === "cancel" && [ "pendingLead", "pendingExecutive", "approved" ].includes(request.status)) {
            if (!canCancel) return sendJson(res, 403, { error: "ยกเลิกได้เฉพาะผู้ยื่นคำขอหรือผู้ดูแลระบบ" });
            request.status = "cancelled";
            request.cancelledAt = nowIso();
            request.trail = [ ...(request.trail || []), { action: "cancelled", by: actorName, at: nowIso() } ];
        } else return sendJson(res, 409, { error: "Invalid HR status transition" });
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, request, leaveRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.leaveRequests), otRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.otRequests), attendanceCorrections: hrSecurity.scoped(db, sessionUser(db, req), db.hr.attendanceCorrections), settings: db.hr.settings });
    }
    if (req.method === "POST" && pathname === "/api/hr/close-month") {
        const payload = await parseBody(req);
        const db = readDb();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(payload.month || ''))) return sendJson(res, 400, { error: 'กรุณาระบุเดือนที่จะปิดรอบ YYYY-MM' });
        let closed = 0;
        db.hr.otRequests.forEach(request => {
            if (request.status === "done" && String(request.date || '').startsWith(payload.month + '-') && request.employeeId !== sessionUser(db, req).id) {
                request.status = "closed";
                request.closedAt = nowIso();
                request.trail = [...(request.trail || []), { action: 'closed', by: sessionUser(db, req).name, at: nowIso() }];
                closed++;
            }
        });
        hrWorkflows.audit(db, sessionUser(db, req), pathname, typeof payload === 'undefined' ? {} : payload, nowIso());
        writeDb(db);
        return sendJson(res, 200, { ok: true, closed, leaveRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.leaveRequests), otRequests: hrSecurity.scoped(db, sessionUser(db, req), db.hr.otRequests), settings: db.hr.settings });
    }
    // Search a person by name or code, or read one person's history (check-in/out, work steps, leave, OT).
    if (req.method === "GET" && pathname === "/api/people/history") {
        const db = readDb();
        const actor = sessionUser(db, req);
        const query = new URL(req.url, "http://localhost").searchParams;
        try {
            if (!query.get("userId")) return sendJson(res, 200, { people: personHistory.search(db, actor, query.get("q") || "") });
            return sendJson(res, 200, personHistory.history(db, actor, query.get("userId"), { from: query.get("from"), to: query.get("to") }));
        } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/attendance/today") {
        const db = readDb();
        if (!db.attendance) db.attendance = [];
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        // Includes a night shift checked in yesterday that is still open.
        const records = attendanceShift.todayRecords(hrSecurity.scoped(db, sessionUser(db, req), db.attendance, 'userId'));
        const users = db.users || [];
        const enriched = records.map(r => {
            const u = users.find(u => u.id === r.userId);
            const profile = db.hr?.employeeProfiles?.[r.userId] || db.hr?.employeeProfiles?.[u?.employeeId] || {};
            const latest = r.latestLocation || (r.locationTrail || []).at(-1) || null;
            return {
                ...r,
                userName: u?.name || r.userName,
                userCode: u?.code || u?.employeeId || r.userId,
                userNickname: u?.nickname || profile.nickname || "",
                userPosition: profile.position || u?.role || r.role || "",
                photoUrl: profile.profilePhotoUrl || profile.photoUrl || u?.profilePhotoUrl || "",
                locationTrail: undefined,
                workArea: workAreaGeofence.mapStatus(db, u, r),
                liveLocation: latest ? {
                    at: latest.at,
                    latitude: latest.latitude,
                    longitude: latest.longitude,
                    accuracyMeters: latest.accuracyMeters,
                    source: latest.source
                } : null
            };
        });
        const viewer = sessionUser(db, req);
        return sendJson(res, 200, {
            records: enriched,
            date: today,
            myLast: viewer ? personHistory.lastAttendance(db, viewer.id) : null,
            myMissedCheckOut: viewer ? attendanceShift.missedCheckOuts(db.attendance, db.hr?.attendanceCorrections, viewer.id) : [],
            workArea: workAreaGeofence.publicSettings(db),
            shifts: attendanceShift.shiftsFor(db, sessionUser(db, req)).map(({ id, name, team, start, end, overnight }) => ({ id, name, team: team || '', start, end, overnight }))
        });
    }
    if (req.method === "GET" && pathname === "/api/attendance/location-status") {
        const db = readDb();
        const actor = sessionUser(db, req);
        const query = new URL(req.url, "http://localhost").searchParams;
        let locationResult;
        try {
            locationResult = hrSecurity.attendanceLocation(db, actor.id, query.get("latitude"), query.get("longitude"), { enforce: false });
        } catch (error) {
            return sendJson(res, error.statusCode || 400, { error: error.message });
        }
        const nearest = locationResult.nearestLocation;
        return sendJson(res, 200, {
            insideAllowedRadius: locationResult.insideAllowedRadius,
            enforcementEnabled: locationResult.enforcementEnabled,
            globalEnforcementEnabled: locationResult.globalEnforcementEnabled,
            geofenceExempt: locationResult.geofenceExempt,
            geofenceExemptionReason: locationResult.geofenceExemptionReason,
            canCheckIn: locationResult.geofenceExempt || !locationResult.enforcementEnabled || locationResult.insideAllowedRadius,
            location: nearest ? {
                id: nearest.id,
                name: nearest.name,
                radiusMeters: nearest.radiusMeters,
                distanceMeters: Math.round(nearest.distanceMeters)
            } : null
        });
    }
    if (req.method === "GET" && pathname === "/api/attendance/all") {
        const db = readDb();
        if (!db.attendance) db.attendance = [];
        const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        const records = hrSecurity.scoped(db, sessionUser(db, req), db.attendance, 'userId').filter(r => (r.date || "") >= cutoff);
        return sendJson(res, 200, {
            records: records
        });
    }
    if (req.method === "POST" && pathname === "/api/attendance/checkin") {
        const payload = await parseBody(req);
        if (payload.simulation !== true) res.scdAttendanceAttempt = { userId: String(payload.userId || ""), kind: "checkin" };
        const {userId: userId, photo: photo, gpsLat: gpsLat, gpsLon: gpsLon, accuracy: accuracy, zone: zone, jobType: jobType, simulation: simulation, testHouse: testHouse} = payload;
        if (!userId) return sendJson(res, 400, {
            error: "userId required"
        });
        const db = readDb();
        if (!db.attendance) db.attendance = [];
        const user = (db.users || []).find(u => u.id === userId);
        if (!user) return sendJson(res, 404, {
            error: "User not found"
        });
        const attendancePolicy = { requirePin: true, requireDeviceBinding: true, ...(db.operationalReadiness?.attendance || {}) };
        const attendanceSession=typeof requestAuthSession==='function'?requestAuthSession(db,req):null;
        if (db.operationalReadiness?.attendance?.enabled === true && simulation !== true && attendancePolicy.requireDeviceBinding) {
            try { attendanceDeviceAuth.verifySession(db,attendanceSession,userId,req.headers['x-scd-device-token']); }
            catch(error){return sendJson(res,Number(error.statusCode)||428,{error:error.message,code:error.code});}
        }
        let locationResult;
        try { locationResult = hrSecurity.attendanceLocation(db, userId, gpsLat, gpsLon); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const { latitude, longitude, nearestLocation, insideAllowedRadius, geofenceExempt, geofenceExemptionReason } = locationResult;
        const accuracyMeters = accuracy == null || accuracy === "" ? null : Number(accuracy);
        if (accuracyMeters !== null && (!Number.isFinite(accuracyMeters) || accuracyMeters < 0 || accuracyMeters > 5000)) {
            return sendJson(res, 400, { error: "ค่าความแม่นยำ GPS ไม่ถูกต้อง" });
        }
        const isSimulation = simulation === true;
        if (isSimulation) {
            const simulationJob = findJob(db, String(testHouse || "").trim());
            const isTestHouse = !!simulationJob && testEvidence.allowed(db, simulationJob.houseNumber);
            if (!isTestHouse || simulationJob.driverId !== userId) return sendJson(res, 403, {
                error: "เช็คอินจำลองใช้ได้เฉพาะงาน SIT ที่มอบหมายให้คนขับคนนี้"
            });
        }
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        // An overnight shift still open from yesterday also counts: the phone
        // must check it out, not start a second shift.
        let existing = db.attendance.find(r => r.userId === userId && r.date === today && (isSimulation ? r.isSimulation === true : r.isSimulation !== true))
            || attendanceShift.openShift(db.attendance, userId, { isSimulation });
        // A same-day record under 30 minutes long was a mis-tap: allow a new
        // check-in, and void that record once the new one passes every check.
        let shortRecordToVoid = null, voidedShortRecord = null;
        if (existing && existing.date === today && attendanceRecheckin.isShort(existing)) {
            shortRecordToVoid = existing;
            existing = db.attendance.find(r => r !== shortRecordToVoid && r.userId === userId && r.date === today && r.isSimulation !== true)
                || attendanceShift.openShift(db.attendance.filter(r => r !== shortRecordToVoid), userId, { isSimulation });
        }
        if (existing) return sendJson(res, 409, {
            error: existing.checkOutTime ? "ลงเวลาเข้างานสำหรับวันนี้ครบแล้ว" : "เช็คอินไปแล้ว กรุณาเช็คเอาต์ตามเวลา",
            code: existing.checkOutTime ? "ATTENDANCE_ALREADY_COMPLETED" : "ATTENDANCE_ALREADY_CHECKED_IN",
            record: existing
        });
        // Once Admin has set up shifts, every real check-in names one.
        let shiftFields;
        try { shiftFields = attendanceShift.shiftForCheckIn(db, payload.shiftId, nowIso(), { simulation: isSimulation, role: user.role }); }
        catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        let selfieBytes = null;
        if (!isSimulation) {
            try { selfieBytes = attendanceSelfie.accept(db, payload, "checkin"); }
            catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        }
        const recordId = "ATT-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
        const savedSelfie = await saveAttendancePhoto(selfieBytes, recordId, "checkInPhotoMeta");
        const photoUrl = savedSelfie.url;
        const checkInAt = nowIso();
        const initialTrackingPoint = isSimulation ? [] : [{
            at: checkInAt,
            latitude,
            longitude,
            accuracyMeters,
            source: "checkin"
        }];
        const record = {
            id: recordId,
            userId: userId,
            userName: user.name,
            role: user.role,
            date: today,
            checkInTime: checkInAt,
            checkInPhoto: photoUrl,
            checkInPhotoMeta: photoUrl ? { ...attendanceSelfie.meta(payload, checkInAt), ...attendancePhotoUpload.metaFields(savedSelfie, req) } : null,
            checkInDeviceVerifiedAt: attendanceSession?.deviceVerifiedAt||'',
            checkInDeviceBindingId: attendanceSession?.deviceBindingId||'',
            checkInEvidenceMode: [attendanceSession?.authenticationMethod==='PIN+DeviceBinding'?'pin_device_binding':'', photoUrl?'selfie':''].filter(Boolean).join('+'),
            checkInLat: latitude,
            checkInLon: longitude,
            checkInAccuracyMeters: accuracyMeters,
            checkInLocationId: nearestLocation?.id || null,
            checkInLocationName: nearestLocation?.name || "",
            checkInDistanceMeters: nearestLocation ? Math.round(nearestLocation.distanceMeters) : null,
            geofenceExempt,
            geofenceExemptionReason,
            attendanceStatus: geofenceExemptionReason === "driver" ? "driver_mobile" : nearestLocation ? (insideAllowedRadius ? "normal" : "outside_zone") : "location_not_configured",
            checkOutTime: null,
            checkOutPhoto: null,
            checkOutLat: null,
            checkOutLon: null,
            zone: zone || "",
            jobType: jobType || "",
            ...(shiftFields || {}),
            isSimulation: isSimulation,
            testHouse: isSimulation ? String(testHouse || "").trim() : "",
            status: "checkin",
            reallocations: []
        };
        record.locationTrail = initialTrackingPoint;
        record.latestLocation = initialTrackingPoint[0] || null;
        record.locationTrackingStartedAt = isSimulation ? null : checkInAt;
        record.locationTrackingStoppedAt = null;
        record.locationTrackingStopReason = "";
        record.spoofFlags = isSimulation ? [] : attendanceSpoof.forNewCheckIn(db, record);
        if (shortRecordToVoid) {
            voidedShortRecord = attendanceRecheckin.voidForRecheckin(db, shortRecordToVoid, { by: sessionUser(db, req)?.id || userId, at: checkInAt });
            if (voidedShortRecord) hrWorkflows.audit(db, sessionUser(db, req), "/api/attendance/checkin", { employeeId: userId, action: "voided_short_record", recordId: voidedShortRecord.id }, checkInAt);
        }
        db.attendance.push(record);
        if (!isSimulation) hrWorkflows.audit(db, sessionUser(db, req), "/api/attendance/location-tracking", { employeeId: userId, action: "started_checkin" }, checkInAt);
        writeDb(db);
        if (record.spoofFlags.some(flag => attendanceSpoof.HIGH.has(flag))) {
            // The phone never waits for Telegram.
            const alert = { kind: "Attendance-Suspicious", severity: "warning", title: "ลงเวลาด้วยพิกัดที่น่าสงสัย", message: attendanceSpoof.telegramText(user, record, record.spoofFlags) };
            try { telegramNotify.send(alert, telegramNotify.effectiveEnv(db)).catch(() => {}); } catch (_) { /* a saved check-in never fails on the alert */ }
        }
        return sendJson(res, 200, {
            ok: true,
            record: record,
            ...(voidedShortRecord ? { voidedRecordId: voidedShortRecord.id } : {})
        });
    }
    if (req.method === "POST" && pathname === "/api/attendance/location-ping") {
        const payload = await parseBody(req);
        const { userId, gpsLat, gpsLon, accuracy } = payload;
        const db = readDb();
        const actor = sessionUser(db, req);
        let locationResult;
        try { locationResult = hrSecurity.attendanceLocation(db, userId, gpsLat, gpsLon, { enforce: false }); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const accuracyMeters = accuracy == null || accuracy === "" ? null : Number(accuracy);
        if (accuracyMeters !== null && (!Number.isFinite(accuracyMeters) || accuracyMeters < 0 || accuracyMeters > 5000)) {
            return sendJson(res, 400, { error: "ค่าความแม่นยำ GPS ไม่ถูกต้อง" });
        }
        const record = (db.attendance || []).filter(item => item.userId === userId && attendanceShift.isOpen(item) && item.isSimulation !== true)
            .sort((a, b) => String(a.checkInTime || "").localeCompare(String(b.checkInTime || ""))).at(-1);
        if (!record) return sendJson(res, 409, { error: "ต้องเช็กอินก่อนเริ่มแชร์ตำแหน่ง", code: "ATTENDANCE_NOT_ACTIVE" });
        const receivedAt = nowIso();
        const shiftAgeMs = Date.parse(receivedAt) - Date.parse(record.checkInTime || receivedAt);
        if (!Number.isFinite(shiftAgeMs) || shiftAgeMs < 0 || shiftAgeMs >= LOCATION_TRACKING_MAX_MS) {
            if (!record.locationTrackingStoppedAt || record.locationTrackingStopReason !== "max_15_hours") {
                record.locationTrackingStoppedAt = receivedAt;
                record.locationTrackingStopReason = "max_15_hours";
                hrWorkflows.audit(db, actor, "/api/attendance/location-tracking", { employeeId: userId, action: "stopped_max_15_hours" }, receivedAt);
                writeDb(db);
            }
            return sendJson(res, 409, { error: "หยุดแชร์ตำแหน่งอัตโนมัติเมื่อครบ 15 ชั่วโมง", code: "TRACKING_WINDOW_EXPIRED", stopTracking: true });
        }
        const cutoff = Date.parse(receivedAt) - 30 * 864e5;
        record.locationTrail = (record.locationTrail || []).filter(point => Number.isFinite(Date.parse(point.at)) && Date.parse(point.at) >= cutoff);
        const previous = record.locationTrail.at(-1) || null;
        const radians = value => value * Math.PI / 180;
        const movedMeters = previous ? (() => {
            const lat1 = Number(previous.latitude), lon1 = Number(previous.longitude);
            const lat2 = locationResult.latitude, lon2 = locationResult.longitude;
            const h = Math.sin(radians(lat2 - lat1) / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
            return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
        })() : Infinity;
        const elapsedMs = previous ? Date.parse(receivedAt) - Date.parse(previous.at) : Infinity;
        const accepted = !previous || elapsedMs >= 5 * 60 * 1000 || movedMeters >= 50;
        if (accepted && (db.users || []).find(user => user.id === userId)?.role === "Driver") {
            try { srsAlerts.updateDriverEta(db, userId, `${locationResult.latitude},${locationResult.longitude}`, receivedAt); }
            catch (error) { console.warn("ETA update failed", error.message); }
        }
        if (accepted) {
            const restarting = !record.locationTrackingStartedAt || record.locationTrackingStoppedAt;
            const point = {
                at: receivedAt,
                latitude: locationResult.latitude,
                longitude: locationResult.longitude,
                accuracyMeters,
                source: "web_watch",
                insideAllowedRadius: locationResult.insideAllowedRadius,
                locationId: locationResult.nearestLocation?.id || null,
                distanceMeters: locationResult.nearestLocation ? Math.round(locationResult.nearestLocation.distanceMeters) : null
            };
            record.locationTrail.push(point);
            record.latestLocation = point;
            record.locationTrackingStartedAt ||= receivedAt;
            record.locationTrackingStoppedAt = null;
            record.locationTrackingStopReason = "";
            if (restarting) hrWorkflows.audit(db, actor, "/api/attendance/location-tracking", { employeeId: userId, action: "restarted" }, receivedAt);
            const pingUser = (db.users || []).find(user => user.id === userId);
            notifyWorkArea(db, pingUser, workAreaGeofence.onPing(db, pingUser, record, point, receivedAt));
            writeDb(db);
        }
        return sendJson(res, 200, {
            ok: true,
            accepted,
            movedMeters: Math.round(movedMeters === Infinity ? 0 : movedMeters),
            latestLocation: record.latestLocation || previous,
            trackingUntil: new Date(Date.parse(record.checkInTime) + LOCATION_TRACKING_MAX_MS).toISOString()
        });
    }
    // Before check-out: is the person past their shift end with no OT request covering it?
    if (req.method === "GET" && pathname === "/api/attendance/overtime-suggestion") {
        const db = readDb();
        const actor = sessionUser(db, req);
        if (!actor) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบ" });
        const record = attendanceShift.openShift(db.attendance || [], actor.id, { nowMs: Date.parse(nowIso()) });
        return sendJson(res, 200, { suggestion: attendanceOvertime.suggestion(db, record, Date.parse(nowIso())) });
    }
    if (req.method === "POST" && pathname === "/api/attendance/location-stop") {
        const payload = await parseBody(req);
        const { userId } = payload;
        const reason = ["logout", "manual", "max_15_hours"].includes(payload.reason) ? payload.reason : payload.reason === "max_12_hours" ? "max_15_hours" : "manual";
        const db = readDb();
        const actor = sessionUser(db, req);
        const record = (db.attendance || []).filter(item => item.userId === userId && attendanceShift.isOpen(item) && item.isSimulation !== true)
            .sort((a, b) => String(a.checkInTime || "").localeCompare(String(b.checkInTime || ""))).at(-1);
        if (!record) return sendJson(res, 200, { ok: true, stopped: false });
        const stoppedAt = nowIso();
        const changed = !record.locationTrackingStoppedAt || record.locationTrackingStopReason !== reason;
        record.locationTrackingStoppedAt = stoppedAt;
        record.locationTrackingStopReason = reason;
        if (changed) {
            hrWorkflows.audit(db, actor, "/api/attendance/location-tracking", { employeeId: userId, action: `stopped_${reason}` }, stoppedAt);
            writeDb(db);
        }
        return sendJson(res, 200, { ok: true, stopped: true, stoppedAt, reason });
    }
    if (req.method === "POST" && pathname === "/api/attendance/checkout") {
        const payload = await parseBody(req);
        res.scdAttendanceAttempt = { userId: String(payload.userId || ""), kind: "checkout" };
        const {userId: userId, photo: photo, gpsLat: gpsLat, gpsLon: gpsLon, accuracy: accuracy} = payload;
        if (!userId) return sendJson(res, 400, {
            error: "userId required"
        });
        const db = readDb();
        const attendancePolicy = { requirePin: true, requireDeviceBinding: true, ...(db.operationalReadiness?.attendance || {}) };
        const attendanceSession=typeof requestAuthSession==='function'?requestAuthSession(db,req):null;
        if (db.operationalReadiness?.attendance?.enabled === true && attendancePolicy.requireDeviceBinding) {
            try { attendanceDeviceAuth.verifySession(db,attendanceSession,userId,req.headers['x-scd-device-token']); }
            catch(error){return sendJson(res,Number(error.statusCode)||428,{error:error.message,code:error.code});}
        }
        let locationResult;
        try { locationResult = hrSecurity.attendanceLocation(db, userId, gpsLat, gpsLon); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
        const accuracyMeters = accuracy == null || accuracy === "" ? null : Number(accuracy);
        if (accuracyMeters !== null && (!Number.isFinite(accuracyMeters) || accuracyMeters < 0 || accuracyMeters > 5000)) {
            return sendJson(res, 400, { error: "ค่าความแม่นยำ GPS ไม่ถูกต้อง" });
        }
        if (!db.attendance) db.attendance = [];
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        // A night shift checked in before midnight is closed the next morning.
        const record = db.attendance.find(r => r.userId === userId && r.date === today && attendanceShift.isOpen(r))
            || attendanceShift.openShift(db.attendance, userId, { isSimulation: false })
            || attendanceShift.openShift(db.attendance, userId, { isSimulation: true });
        if (!record) {
            const last = personHistory.lastAttendance(db, userId);
            return sendJson(res, 404, {
                error: `ไม่พบการเช็คอินที่ยังไม่เช็คเอาต์ (${personHistory.lastAttendanceText(last)})`,
                code: "NO_OPEN_CHECKIN",
                last
            });
        }
        let selfieBytes = null;
        if (!record.isSimulation) {
            try { selfieBytes = attendanceSelfie.accept(db, payload, "checkout"); }
            catch (error) { return sendJson(res, error.statusCode || 422, { error: error.message, code: error.code }); }
        }
        const savedSelfie = await saveAttendancePhoto(selfieBytes, record.id, "checkOutPhotoMeta");
        const photoUrl = savedSelfie.url;
        record.checkOutTime = nowIso();
        record.checkOutPhoto = photoUrl;
        record.checkOutPhotoMeta = photoUrl ? { ...attendanceSelfie.meta(payload, record.checkOutTime), ...attendancePhotoUpload.metaFields(savedSelfie, req) } : null;
        record.checkOutLat = locationResult.latitude;
        record.checkOutLon = locationResult.longitude;
        record.checkOutAccuracyMeters = accuracyMeters;
        record.checkOutLocationId = locationResult.nearestLocation?.id || null;
        record.checkOutLocationName = locationResult.nearestLocation?.name || '';
        record.checkOutDistanceMeters = locationResult.nearestLocation ? Math.round(locationResult.nearestLocation.distanceMeters) : null;
        const checkOutPoint = {
            at: record.checkOutTime,
            latitude: locationResult.latitude,
            longitude: locationResult.longitude,
            accuracyMeters,
            source: "checkout",
            insideAllowedRadius: locationResult.insideAllowedRadius,
            locationId: locationResult.nearestLocation?.id || null,
            distanceMeters: locationResult.nearestLocation ? Math.round(locationResult.nearestLocation.distanceMeters) : null
        };
        const checkoutRetentionCutoff = Date.parse(record.checkOutTime) - 30 * 864e5;
        record.locationTrail = [ ...(record.locationTrail || []), checkOutPoint ].filter(point => Date.parse(point.at) >= checkoutRetentionCutoff);
        record.latestLocation = checkOutPoint;
        record.locationTrackingStoppedAt = record.checkOutTime;
        record.locationTrackingStopReason = "checkout";
        record.status = "checkout";
        const checkoutUser = (db.users || []).find(user => user.id === userId);
        notifyWorkArea(db, checkoutUser, workAreaGeofence.onCheckout(db, checkoutUser, record, checkOutPoint, record.checkOutTime));
        hrWorkflows.audit(db, sessionUser(db, req), "/api/attendance/location-tracking", { employeeId: userId, action: "stopped_checkout" }, record.checkOutTime);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            record: record
        });
    }
    if (req.method === "POST" && pathname === "/api/attendance/reallocate") {
        const payload = await parseBody(req);
        const {attendanceId: attendanceId, zone: zone, jobType: jobType, by: by} = payload;
        if (!attendanceId) return sendJson(res, 400, {
            error: "attendanceId required"
        });
        const db = readDb();
        if (!db.attendance) db.attendance = [];
        const record = db.attendance.find(r => r.id === attendanceId);
        if (!record) return sendJson(res, 404, {
            error: "ไม่พบ attendance record"
        });
        if (!Array.isArray(record.reallocations)) record.reallocations = [];
        record.reallocations.push({
            from: record.zone,
            to: zone || record.zone,
            fromJob: record.jobType,
            toJob: jobType || record.jobType,
            time: nowIso(),
            by: by || "Admin"
        });
        record.zone = zone || record.zone;
        record.jobType = jobType || record.jobType;
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            record: record
        });
    }
    if (req.method === "GET" && pathname === "/api/taskgroups/today") {
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        const groups = db.taskGroups.filter(g => g.date === today);
        return sendJson(res, 200, {
            groups: groups
        });
    }
    if (req.method === "POST" && pathname === "/api/taskgroups/create") {
        const payload = await parseBody(req);
        const {name: name, zone: zone, type: type, color: color, createdBy: createdBy} = payload;
        if (!name) return sendJson(res, 400, {
            error: "name required"
        });
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        const group = {
            id: "TG-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex"),
            name: name,
            zone: zone || "",
            type: type || "Other",
            color: color || "#2563eb",
            date: today,
            assignedUsers: [],
            status: "pending",
            createdBy: createdBy || "Admin",
            createdAt: nowIso(),
            completedAt: null
        };
        db.taskGroups.push(group);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            group: group
        });
    }
    if (req.method === "POST" && pathname === "/api/taskgroups/assign") {
        const payload = await parseBody(req);
        const {groupId: groupId, userId: userId} = payload;
        if (!groupId || !userId) return sendJson(res, 400, {
            error: "groupId and userId required"
        });
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        const group = db.taskGroups.find(g => g.id === groupId);
        if (!group) return sendJson(res, 404, {
            error: "Task group not found"
        });
        const user = (db.users || []).find(u => u.id === userId);
        if (!user) return sendJson(res, 404, {
            error: "User not found"
        });
        const today = group.date;
        db.taskGroups.filter(g => g.date === today && g.id !== groupId).forEach(g => {
            g.assignedUsers = g.assignedUsers.filter(u => u.userId !== userId);
        });
        if (!group.assignedUsers.find(u => u.userId === userId)) {
            group.assignedUsers.push({
                userId: userId,
                userName: user.name,
                role: user.role
            });
            if (group.status === "pending") group.status = "inprogress";
        }
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            group: group
        });
    }
    if (req.method === "POST" && pathname === "/api/taskgroups/unassign") {
        const payload = await parseBody(req);
        const {groupId: groupId, userId: userId} = payload;
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        const group = db.taskGroups.find(g => g.id === groupId);
        if (!group) return sendJson(res, 404, {
            error: "Task group not found"
        });
        group.assignedUsers = group.assignedUsers.filter(u => u.userId !== userId);
        if (!group.assignedUsers.length && group.status === "inprogress") group.status = "pending";
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            group: group
        });
    }
    if (req.method === "POST" && pathname === "/api/taskgroups/complete") {
        const payload = await parseBody(req);
        const {groupId: groupId, completedBy: completedBy} = payload;
        if (!groupId) return sendJson(res, 400, {
            error: "groupId required"
        });
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        if (!db.notifications) db.notifications = [];
        const group = db.taskGroups.find(g => g.id === groupId);
        if (!group) return sendJson(res, 404, {
            error: "Task group not found"
        });
        group.status = "done";
        group.completedAt = nowIso();
        group.completedBy = completedBy || "";
        const notif = {
            id: "NOTIF-" + Date.now() + "-" + crypto.randomBytes(2).toString("hex"),
            type: "task_complete",
            title: "งานเสร็จแล้ว ✅",
            body: '"' + group.name + '" เสร็จสิ้นแล้ว' + (completedBy ? " โดย " + completedBy : ""),
            groupId: group.id,
            groupName: group.name,
            targetRoles: [ "Admin", "WH3_TeamLeader", "Executive" ],
            createdAt: nowIso(),
            read: false
        };
        db.notifications.push(notif);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true,
            group: group,
            notification: notif
        });
    }
    if (req.method === "POST" && pathname === "/api/taskgroups/delete") {
        const payload = await parseBody(req);
        const {groupId: groupId} = payload;
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        db.taskGroups = db.taskGroups.filter(g => g.id !== groupId);
        writeDb(db);
        return sendJson(res, 200, {
            ok: true
        });
    }
    if (req.method === "GET" && pathname === "/api/notifications/poll") {
        const db = readDb();
        if (!db.notifications) db.notifications = [];
        const url2 = new URL(req.url, "http://localhost");
        const role = url2.searchParams.get("role") || "";
        const since = url2.searchParams.get("since") || "";
        let notifs = db.notifications.filter(n => !n.read && (n.module === 'HR' ? hrSecurity.notificationVisible(n, sessionUser(db, req)) : (!n.targetRoles || !n.targetRoles.length || n.targetRoles.includes(role))));
        if (since) notifs = notifs.filter(n => n.createdAt > since);
        return sendJson(res, 200, {
            notifications: notifs
        });
    }
    if (req.method === "POST" && pathname === "/api/notifications/mark-read") {
        const payload = await parseBody(req);
        const {ids: ids} = payload;
        const db = readDb();
        if (!db.notifications) db.notifications = [];
        (ids || []).forEach(id => {
            const n = db.notifications.find(n => n.id === id);
            if (n && (n.module !== 'HR' || hrSecurity.notificationVisible(n, sessionUser(db, req)))) n.read = true;
        });
        writeDb(db);
        return sendJson(res, 200, {
            ok: true
        });
    }
    if (req.method === "GET" && pathname === "/api/taskgroups/my") {
        const db = readDb();
        if (!db.taskGroups) db.taskGroups = [];
        const url2 = new URL(req.url, "http://localhost");
        const userId = url2.searchParams.get("userId") || "";
        const today = (new Date).toLocaleDateString("en-CA", {
            timeZone: TZ
        });
        const groups = db.taskGroups.filter(g => g.date === today && g.status !== "done" && g.assignedUsers.some(u => u.userId === userId));
        return sendJson(res, 200, {
            groups: groups
        });
    }
    return sendJson(res, 404, {
        error: "API route not found"
    });
}

function streamFile(res, fullPath) {
    fs.stat(fullPath, (err, stat) => {
        if (err || !stat.isFile()) {
            res.writeHead(404, {
                "Content-Type": "application/json"
            });
            res.end(JSON.stringify({
                error: "Not found"
            }));
            return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        const mimeMap = {
            ".html": "text/html; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".json": "application/json; charset=utf-8",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".gif": "image/gif",
            ".svg": "image/svg+xml",
            ".ico": "image/x-icon",
            ".woff2": "font/woff2",
            ".woff": "font/woff",
            ".ttf": "font/ttf",
            ".webmanifest": "application/manifest+json; charset=utf-8"
        };
        const mime = mimeMap[ext] || "application/octet-stream";
        res.writeHead(200, {
            "Content-Type": mime,
            "Content-Length": stat.size
        });
        fs.createReadStream(fullPath).pipe(res);
    });
}

function attachmentStorageObjectPath(attachment) {
    return attachmentStorageService.objectPath(attachment);
}

// Bytes of one job file for the photo ZIP: the disk copy first, then object storage.
async function readJobFileBytes(file) {
    try {
        const relative = decodeURIComponent(String(file.url || "").replace(/^\/storage\//, ""));
        const filePath = path.normalize(path.join(/* turbopackIgnore: true */ STORAGE_DIR, relative));
        if (objectStorage.withinDir(STORAGE_DIR, filePath) && fs.existsSync(filePath)) return fs.readFileSync(filePath);
    } catch { /* fall through to object storage */ }
    if (!objectStore.enabled) return null;
    const attachment = (readDb().attachments || []).find(item => item.fileId === file.fileId);
    if (!attachment) return null;
    const object = await objectStore.get(attachmentStorageObjectPath(attachment));
    return object.ok ? object.bytes : null;
}

async function streamSupabaseAttachment(res, pathname) {
    if (!objectStore.enabled) return false;
    const attachment = (readDb().attachments || []).find(item => item.url === pathname && item.fileId);
    if (!attachment) return false;
    const object = await objectStore.get(attachmentStorageObjectPath(attachment));
    if (!object.ok) return false;
    const body = object.bytes;
    res.writeHead(200, {
        "Content-Type": object.contentType || attachment.mimeType || "application/octet-stream",
        "Content-Length": body.length,
        "Cache-Control": "private, max-age=60"
    });
    res.end(body);
    return true;
}

async function streamSupabaseAttendancePhoto(res, pathname) {
    const filename = attendanceSelfie.filenameFromUrl(pathname);
    if (!objectStore.enabled || !filename) return false;
    const object = await objectStore.get(attendanceSelfie.objectPath(filename));
    if (!object.ok) return false;
    const body = object.bytes;
    res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": body.length, "Cache-Control": "private, max-age=300" });
    res.end(body);
    return true;
}

async function streamSupabasePeopleDirectoryPhoto(res, pathname) {
    if (!objectStore.enabled || !pathname.startsWith("/storage/profile/")) return false;
    const filename = path.basename(pathname);
    if (!/^PROFILE-[A-Fa-f0-9]{12}-\d+\.(jpg|png|webp)$/.test(filename)) return false;
    const object = await objectStore.get(peopleDirectoryPhotoObjectPath(filename));
    if (!object.ok) return false;
    const body = object.bytes;
    res.writeHead(200, {
        "Content-Type": object.contentType || "image/jpeg",
        "Content-Length": body.length,
        "Cache-Control": "private, max-age=300"
    });
    res.end(body);
    return true;
}

// Files under /storage need a signed-in session (Bearer header or the
// HttpOnly file cookie) and a role that may see that file.
function storageViewer(req) {
    const db = readDb();
    const token = storageAccess.bearerToken(req) || storageAccess.cookieToken(req);
    const user = token ? sessionUser(db, { headers: { authorization: `Bearer ${token}` } }) : null;
    return { db, user };
}

async function serveStatic(req, res, pathname) {
    if (pathname.startsWith("/storage/")) {
        if (SERVER_AUTH_REQUIRED) {
            const { db: accessDb, user } = storageViewer(req);
            if (!user) return sendJson(res, 401, { error: "กรุณาเข้าสู่ระบบเพื่อเปิดไฟล์" });
            if (!storageAccess.canRead(accessDb, user, pathname)) return sendJson(res, 403, { error: "ไม่มีสิทธิ์เปิดไฟล์นี้" });
        }
        const relative = decodeURIComponent(pathname.replace("/storage/", ""));
        const filePath = path.normalize(path.join(/* turbopackIgnore: true */ STORAGE_DIR, relative));
        if (!objectStorage.withinDir(STORAGE_DIR, filePath)) return sendJson(res, 403, {
            error: "Forbidden"
        });
        if (fs.existsSync(filePath)) return streamFile(res, filePath);
        const savedInvoice = invoiceDocument.savedHtml(readDb(), pathname);
        if (savedInvoice !== null) {
            const bytes = Buffer.from(savedInvoice, 'utf8');
            res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Content-Length':bytes.length,'Cache-Control':'private, no-store'});
            res.end(bytes); return;
        }
        if (await streamSupabasePeopleDirectoryPhoto(res, pathname)) return;
        if (await streamSupabaseAttendancePhoto(res, pathname)) return;
        if (await streamSupabaseAttachment(res, pathname)) return;
        return sendJson(res, 404, { error: "ไม่พบไฟล์" });
    }
    let file = pathname === "/" || pathname === "/index.html" ? "/index.html" : pathname === "/mobile" || pathname === "/mobile.html" ? "/mobile.html" : pathname === "/web" ? "/index.html" : pathname;
    const fullPath = path.join(__dirname, "public", file);
    if (!objectStorage.withinDir(path.join(__dirname, "public"), fullPath)) return sendJson(res, 403, {
        error: "Forbidden"
    });
    return streamFile(res, fullPath);
}

const requestHandler = async (req, res) => {
    try {
        const url = new URL(req.url, `http://localhost:${PORT}`);
        if (req.method === "OPTIONS") {
            res.writeHead(204, {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type, Authorization"
            });
            res.end();
            return;
        }
        if (url.pathname.startsWith("/api/")) {
            await handleApi(req, res, url.pathname);
        } else {
            await serveStatic(req, res, url.pathname);
        }
    } catch (err) {
        console.error("Unhandled server error:", err);
        if (!res.headersSent) {
            res.writeHead(500, {
                "Content-Type": "application/json; charset=utf-8"
            });
            res.end(JSON.stringify({
                error: "Internal server error"
            }));
        }
    }
};

let server;

let serverProto = "http";

if (ENABLE_HTTPS) {
    try {
        server = https.createServer({
            key: fs.readFileSync(/* turbopackIgnore: true */ HTTPS_KEY_FILE),
            cert: fs.readFileSync(/* turbopackIgnore: true */ HTTPS_CERT_FILE)
        }, requestHandler);
        serverProto = "https";
        console.log("[https] certificate พร้อม — รันแบบ HTTPS (เปิดกล้องบนมือถือได้) / serving HTTPS");
    } catch (err) {
        console.error(`[https] ไม่พบ certificate (${HTTPS_KEY_FILE} / ${HTTPS_CERT_FILE}) — รันแบบ HTTP แทน ใช้ generate-https-cert.ps1 สร้าง certificate (${err.message})`);
        server = http.createServer(requestHandler);
    }
} else {
    server = http.createServer(requestHandler);
}

async function startServer() {
    await loadDbFromSupabase();
    server.listen(PORT, HOST, () => {
        console.log(`S.C.D.TRANSPORT server running → ${serverProto}://localhost:${PORT} (host ${HOST})`);
        if (sharedStateEnabled()) {
            console.log(`[db] Shared data enabled via ${STATE_BACKEND_LABEL} table ${SUPABASE_STATE_TABLE}/${SUPABASE_STATE_ID}`);
        }
    });
}

if (require.main === module) {
    startServer().catch(err => {
        console.error("Failed to start server:", err);
        process.exit(1);
    });
}

// Scheduled import rounds (09:00 / 17:00 / 20:00 by default): run the files waiting
// in the inbox once a round is due. Called on desktop load and by a one-minute timer,
// so a round runs on time even when nobody has the system open.
async function runDueImportRound(current) {
    if (!(current.importInbox || []).length || importSchedule.config(current).mode === "immediate" || !importSchedule.isDue(current, nowIso())) return false;
    try { await processEmailAttachments(current, importSchedule.drain(current, nowIso()), { subject: "รอบดึงอีเมลตามเวลา" }); writeDb(current); return true; }
    catch (error) { console.warn("scheduled import round failed", error.message); return false; }
}
// The morning check for no-shows runs from the same minute timer as the import rounds.
function absenceTick(db) {
    if (!hrAbsence.settings(db).enabled) return;
    const before = hrAbsence.settings(db).checkedThrough;
    const created = runAbsenceScan(db);
    if (created.length || hrAbsence.settings(db).checkedThrough !== before) writeDb(db);
}
// Open shifts long past their end whose last point is outside the work area (or silent).
function workAreaTick(db, nowMs = Date.now()) {
    const alerts = workAreaGeofence.tick(db, nowMs);
    for (const alert of alerts) notifyWorkArea(db, alert.user, alert);
    if (alerts.length) writeDb(db);
}
let importRoundRunning = false;
async function importRoundTick() {
    if (importRoundRunning) return;
    importRoundRunning = true;
    try { await refreshDbIfSharedStateChanged(true, true); await runDueImportRound(readDb()); }
    catch (error) { console.warn("import round timer skipped", error.message); }
    try { absenceTick(readDb()); }
    catch (error) { console.warn("absence check skipped", error.message); }
    try { workAreaTick(readDb()); }
    catch (error) { console.warn("work-area check skipped", error.message); }
    finally { importRoundRunning = false; }
}
if (process.env.SCD_IMPORT_TIMER !== "off" && process.env.NODE_ENV !== "test" && !process.env.NODE_TEST_CONTEXT && !globalThis.__scdImportRoundTimer) {
    globalThis.__scdImportRoundTimer = setInterval(importRoundTick, 60000);
    globalThis.__scdImportRoundTimer.unref?.();
}

const independentPersonnelReader = personnelRead.createPersonnelReader({
    shared: sharedStateEnabled, request: stateRequest, stateId: SUPABASE_STATE_ID,
    readLocal: readDbFromFile, actorFor: sessionUser, directory: peopleViewer.directory,
    loginUsers, exportZip: exportPeopleDirectoryZip, sendJson,
});

module.exports = {
    handlesIndependentRead: independentPersonnelReader.handles,
    handlesSignIn,
    handleIndependentRead: independentPersonnelReader.handle,
    flushAttachmentStorage: () => durableAttachments.flush(),
    handleApi: handleApi,
    mirrorHealth: mirrorHealth,
    loadDbFromSupabase: loadDbFromSupabase,
    flushSupabasePersistence: flushSupabasePersistence,
    flushSharedStatePersistence: flushSharedStatePersistence,
    flushMutationPersistence: flushMutationPersistence,
    flushBookingPersistence: flushMutationPersistence,
    flushAuthSessionPersistence: flushAuthSessionPersistence,
    serveStatic: serveStatic
};
