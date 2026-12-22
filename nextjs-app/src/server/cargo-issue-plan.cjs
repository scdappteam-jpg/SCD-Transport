// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash } = require("node:crypto");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { refuseCancelled } = require("./admin-cancel.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const splitLegs = require("./split-legs.cjs");

// A truck round still out on the road: same batch, nothing has reached WH3 yet.
const ROUND_CLOSED_STATUSES = new Set(["ArrivedWH3", "AwaitingReleaseDocument", "WaitingForDock", "ReceivedAtWH3", "Stored", "Completed", "Billed"]);
function roundIsOpen(jobs) {
    const live = jobs.filter(job => job.status !== "Cancelled");
    if (!live.length || !live.some(job => job.cargoIssuedAt)) return false;
    return !live.some(job => job.arrivedWh3At || job.wh3UnloadCompletedAt || ROUND_CLOSED_STATUSES.has(job.status) || ["ArrivedWH3", "ReleasedForDock"].includes(job.driverRouteStatus));
}

// The truck is free again once every House of the round is off it: unloaded at WH3,
// or approved to stay on the truck (partial unload). A fully cancelled round is free too.
const UNLOADED_STATUSES = new Set(["ReceivedAtWH3", "Stored", "Completed", "Billed"]);
function roundUnloaded(jobs) {
    const live = jobs.filter(job => job.status !== "Cancelled");
    return !live.length || live.every(job => job.wh3UnloadCompletedAt || job.heldOnTruck || UNLOADED_STATUSES.has(job.status));
}

function roundsOf(db, driverId) {
    const byBatch = new Map();
    for (const job of db.jobs || []) {
        if (!job.batchId || job.driverId !== driverId || splitLegs.isSplit(job)) continue;
        if (!byBatch.has(job.batchId)) byBatch.set(job.batchId, []);
        byBatch.get(job.batchId).push(job);
    }
    return [...byBatch];
}
// A round that is itself a next trip still waiting for the round before it (no House started):
// returns the batch it waits for, else "". Houses joining it must wait for the same round.
function waitingAfterOf(jobs) {
    const live = jobs.filter(job => job.status !== "Cancelled");
    if (!live.length || live.some(job => job.routeStartedAt || !job.nextTripAfter?.batchId)) return "";
    const ids = new Set(live.map(job => job.nextTripAfter.batchId));
    return ids.size === 1 ? [...ids][0] : "";
}
const roundRow = (batchId, driverId, jobs) => {
    const waitingAfter = waitingAfterOf(jobs);
    return { batchId, driverId, vehiclePlate: jobs[0].vehiclePlate || "", houses: jobs.filter(job => job.status !== "Cancelled").map(job => job.houseNumber), ...(waitingAfter ? { waitingAfter } : {}) };
};

// Rounds still on the road (nothing at WH3 yet): Houses can join them.
function openRoundsFor(db, driverId) {
    return roundsOf(db, driverId).filter(([, jobs]) => roundIsOpen(jobs)).map(([batchId, jobs]) => roundRow(batchId, driverId, jobs));
}

// Rounds the truck has not finished unloading: a next trip can follow them.
// onRoad tells the CS page which of them can still take a joining House.
function unfinishedRoundsFor(db, driverId) {
    return roundsOf(db, driverId)
        .filter(([, jobs]) => jobs.some(job => job.cargoIssuedAt && job.status !== "Cancelled") && !roundUnloaded(jobs))
        .map(([batchId, jobs]) => ({ ...roundRow(batchId, driverId, jobs), onRoad: roundIsOpen(jobs) }));
}

// A "next trip": the same truck goes on to these Houses only after the round it follows
// is unloaded at WH3 (or cancelled). Arriving at WH3 is not enough: the goods are still on the truck.
function nextTripWaiting(db, job) {
    const after = job && job.nextTripAfter;
    if (!after || !after.batchId || job.routeStartedAt) return false;
    const round = (db.jobs || []).filter(item => item.batchId === after.batchId && item.driverId === job.driverId && !splitLegs.isSplit(item));
    return !roundUnloaded(round);
}

// For boards: why a next trip has not moved yet. null when it is not waiting.
// vehiclePlate: the truck; atWh3: round 1 has reached WH3; bay: the bay it is unloading at, if any.
function nextTripWait(db, job) {
    if (!nextTripWaiting(db, job)) return null;
    const round = (db.jobs || []).filter(item => item.batchId === job.nextTripAfter.batchId && item.driverId === job.driverId && !splitLegs.isSplit(item) && item.status !== "Cancelled");
    const atBay = round.find(item => item.dockBayId && !item.wh3UnloadCompletedAt);
    return {
        vehiclePlate: job.vehiclePlate || round[0]?.vehiclePlate || "",
        atWh3: round.some(item => item.arrivedWh3At),
        bay: atBay ? String(atBay.dockBayName || atBay.dockBayId) : ""
    };
}

// Houses waiting as the next trip of any of these rounds (not started, not cancelled).
function nextTripJobsFor(db, batchIds) {
    const ids = new Set([...batchIds].filter(Boolean));
    if (!ids.size) return [];
    return (db.jobs || []).filter(job => job.nextTripAfter && ids.has(job.nextTripAfter.batchId) && !job.routeStartedAt && job.status !== "Cancelled");
}

function apply(db, payload, actorId, { preview = false, now = new Date().toISOString() } = {}) {
    const fail = message => { throw new Error(message); };
    const requestId = String(payload.requestId || "");
    if (!/^[a-zA-Z0-9-]{8,100}$/.test(requestId)) fail("คำขอออกใบไม่ถูกต้อง");
    const pages = payload.pages;
    if (!Array.isArray(pages) || !pages.length || pages.length > 300) fail("กรุณาตรวจจำนวนหน้า Preview");
    const cargoHeader = payload.cargoHeader === undefined ? undefined : {};
    if (cargoHeader) {
        if (!payload.cargoHeader || typeof payload.cargoHeader !== "object" || Array.isArray(payload.cargoHeader)) fail("ข้อมูลหัวใบ Cargo ไม่ถูกต้อง");
        for (const key of ["contact", "tel", "pickupDate", "pickupTime"]) {
            if (!Object.hasOwn(payload.cargoHeader, key)) continue;
            const value = payload.cargoHeader[key];
            if (typeof value !== "string" || value.length > 200) fail("ข้อมูลหัวใบ Cargo ไม่ถูกต้อง");
            cargoHeader[key] = value.trim();
        }
        if (cargoHeader.pickupDate !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(cargoHeader.pickupDate) || !Number.isFinite(Date.parse(cargoHeader.pickupDate)) || new Date(cargoHeader.pickupDate).toISOString().slice(0, 10) !== cargoHeader.pickupDate)) fail("วันที่รับสินค้าไม่ถูกต้อง");
        if (cargoHeader.pickupTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cargoHeader.pickupTime)) fail("เวลารับสินค้าไม่ถูกต้อง");
    }
    const fingerprint = createHash("sha256").update(JSON.stringify({ actorId, pages, cargoHeader })).digest("hex");
    const seen = new Map(), assignments = [], plateDriver = new Map(), driverPlate = new Map();
    const activeFleetPlates = new Set((db.fleetVehicles || []).filter(v => v && v.status !== "Inactive" && v.plate).map(v => String(v.plate)));
    for (const page of pages) {
        const driver = (db.users || []).find(user => user.id === page.driverId && ["Driver", "WH_Staff", "Admin"].includes(user.role) && user.status !== "Inactive");
        if (!driver) fail("ไม่พบคนขับในแผน กรุณาเลือกใหม่");
        if (driver.role === "Driver" && driver.driverGroup === "Warehouse") fail("คนขับ Warehouse ทำงานขาออกเท่านั้น งานรับสินค้าเลือกคนขับ Transport");
        if (page.driverName !== (driver.name || "")) fail("ข้อมูลคนขับหรือทะเบียนเปลี่ยน กรุณาตรวจ Preview ใหม่");
        // The plate is the driver's own vehicle, or any active company fleet vehicle chosen for this lane.
        const plate = typeof page.vehiclePlate === "string" ? page.vehiclePlate : "";
        if (plate !== (driver.vehiclePlate || "") && !activeFleetPlates.has(plate)) fail("ข้อมูลคนขับหรือทะเบียนเปลี่ยน กรุณาตรวจ Preview ใหม่");
        if (plate && plateDriver.has(plate) && plateDriver.get(plate) !== driver.id) fail(`ทะเบียน ${plate} ถูกเลือกให้คนขับมากกว่า 1 คน`);
        if (driverPlate.has(driver.id) && driverPlate.get(driver.id) !== plate) fail(`คนขับ ${driver.name || driver.id} ถูกเลือกรถมากกว่า 1 คันในแผนเดียว`);
        if (plate) plateDriver.set(plate, driver.id);
        driverPlate.set(driver.id, plate);
        if (!Array.isArray(page.jobs) || !page.jobs.length || page.jobs.length > 5) fail("ใบ Cargo ขาเข้าต้องมี 1 ถึง 5 House");
        // Join a round already on the road: the new Houses take its batch so the driver sees them in the same truck round.
        let batchId = `BATCH-${requestId}-${driver.id}`;
        // A short note from CS to the driver, shown on the job card.
        let driverNote = "";
        if (page.driverNote !== undefined) {
            if (typeof page.driverNote !== "string" || page.driverNote.length > 300) fail("หมายเหตุถึงคนขับยาวเกิน 300 ตัวอักษร");
            driverNote = page.driverNote.trim();
        }
        let after = null;
        if (page.afterBatchId !== undefined && page.afterBatchId !== "") {
            if (page.joinBatchId) fail("เลือกได้อย่างเดียว: เพิ่มเข้ารอบที่วิ่งอยู่ หรือ เที่ยวถัดไป");
            if (typeof page.afterBatchId !== "string" || page.afterBatchId.length > 200) fail("รอบรถที่เลือกไม่ถูกต้อง");
            const round = unfinishedRoundsFor(db, driver.id).find(item => item.batchId === page.afterBatchId);
            if (!round) fail("รอบรถที่เลือกขนลง WH3 เสร็จแล้วหรือไม่ใช่ของคนขับคนนี้ กรุณาโหลดข้อมูลใหม่");
            if (round.vehiclePlate !== plate) fail(`รอบรถที่เลือกใช้ทะเบียน ${round.vehiclePlate || "-"} ไม่ตรงกับใบนี้`);
            after = round.batchId;
        }
        if (page.joinBatchId !== undefined && page.joinBatchId !== "") {
            if (typeof page.joinBatchId !== "string" || page.joinBatchId.length > 200) fail("รอบรถที่เลือกไม่ถูกต้อง");
            const round = openRoundsFor(db, driver.id).find(item => item.batchId === page.joinBatchId);
            if (!round) fail("รอบรถที่เลือกถึง WH3 แล้วหรือไม่ใช่ของคนขับคนนี้ กรุณาโหลดข้อมูลใหม่");
            if (round.vehiclePlate !== plate) fail(`รอบรถที่เลือกใช้ทะเบียน ${round.vehiclePlate || "-"} ไม่ตรงกับใบนี้`);
            batchId = round.batchId;
            // Joining a next trip that has not started: the new Houses wait for the same round.
            if (round.waitingAfter) after = round.waitingAfter;
        }
        const onPage = new Set();
        for (const expected of page.jobs) {
            const house = String(expected.houseNumber || "");
            if (onPage.has(house)) fail("พบ House ซ้ำในแผน");
            onPage.add(house);
            const job = (db.jobs || []).find(item => item.houseNumber === house);
            if (!job) fail(`ไม่พบ House ${house}`);
            const pieces = expected.splitPieces === undefined ? null : Number(expected.splitPieces);
            if (pieces !== null && (!Number.isSafeInteger(pieces) || pieces <= 0)) fail(`จำนวนกล่องที่แบ่งของ House ${house} ต้องเป็นจำนวนเต็มมากกว่า 0`);
            assignments.push({ job, expected, driver, plate, pieces, batchId, joined: batchId !== `BATCH-${requestId}-${driver.id}`, after, driverNote });
            if (!seen.has(house)) seen.set(house, []);
            seen.get(house).push(assignments[assignments.length - 1]);
        }
    }
    // One House on several trucks: every share names its cartons, the shares add
    // up to the House plan, and each truck has a different driver.
    for (const [house, shares] of seen) {
        if (shares.length === 1) {
            if (shares[0].pieces !== null) fail(`House ${house} ระบุจำนวนแบ่งแต่มีรถคันเดียว`);
            continue;
        }
        if (shares.some(share => share.pieces === null)) fail("พบ House ซ้ำในแผน");
        if (shares.some(share => share.joined)) fail(`House ${house} แบ่งหลายคันจึงเพิ่มเข้ารอบรถเดิมไม่ได้`);
        if (shares.some(share => share.after)) fail(`House ${house} แบ่งหลายคันจึงตั้งเป็นเที่ยวถัดไปไม่ได้`);
        if (shares.length > 10) fail(`House ${house} แบ่งได้ไม่เกิน 10 คัน`);
        if (new Set(shares.map(share => share.driver.id)).size !== shares.length) fail(`House ${house} แบ่งให้คนขับคนเดียวกันซ้ำ`);
        const total = Number(shares[0].job.pieceCount);
        const sum = shares.reduce((acc, share) => acc + share.pieces, 0);
        if (!Number.isFinite(total) || total <= 0) fail(`House ${house} ไม่มีจำนวนกล่องตามแผน จึงแบ่งหลายคันไม่ได้`);
        if (sum !== total) fail(`House ${house} แบ่งรวม ${sum} กล่อง ไม่เท่าแผน ${total} กล่อง`);
    }
    const prior = (db.jobs || []).filter(job => job.cargoIssueRequestId === requestId);
    if (prior.length) {
        const sameTruck = ({ job, driver, plate }) => splitLegs.isSplit(job)
            ? job.splitLegs.some(leg => leg.driverId === driver.id && (leg.vehiclePlate || "") === plate)
            : (job.vehiclePlate || "") === plate && job.driverId === driver.id;
        if (prior.length !== seen.size || assignments.some(item => !sameTruck(item) || item.job.cargoIssueRequestId !== requestId || item.job.cargoIssueFingerprint !== fingerprint || !item.job.cargoIssuedAt)) fail("คำขอเดิมเปลี่ยนแปลงแล้ว กรุณาโหลดข้อมูลใหม่");
        return { jobs: [...seen.values()].map(shares => shares[0].job), pageCount: pages.length, replayed: true, preview, persisted: !preview };
    }
    // Validate every House before changing any of them.
    refuseCancelled([...new Set(assignments.map(item => item.job))]);
    for (const { job, expected } of assignments) {
        if (!job.csConfirmed) fail(`House ${job.houseNumber} ยังรอ CS ยืนยัน Invoice`);
        if (job.cargoIssuedAt) fail(`House ${job.houseNumber} ออกใบแล้ว กรุณาโหลดข้อมูลใหม่`);
        if (String(job.updatedAt || "") !== String(expected.updatedAt || "")) fail(`House ${job.houseNumber} มีข้อมูลใหม่ กรุณาตรวจ Preview อีกครั้ง`);
    }
    const jobs = [...seen.values()].map(shares => {
        const { job, driver, plate, batchId, joined, after, driverNote } = shares[0];
        const target = preview ? structuredClone(job) : job;
        Object.assign(target, {
            driverId: driver.id, driverName: driver.name || "", vehiclePlate: plate,
            batchId, cargoIssuedAt: now, updatedAt: now,
            cargoIssueRequestId: requestId, cargoIssueFingerprint: fingerprint
        });
        if (cargoHeader) {
            target.cargoPickupHeader = { ...cargoHeader };
            for (const [key, field] of Object.entries({contact:"contactPerson",tel:"pickupPhone",pickupDate:"pickupDate",pickupTime:"pickupTime"})) {
                if (Object.hasOwn(cargoHeader, key)) target[field] = cargoHeader[key];
            }
        }
        if (joined) target.roundJoin = { requestId, batchId, joinedAt: now, joinedBy: actorId };
        if (after) target.nextTripAfter = { requestId, batchId: after, setAt: now, setBy: actorId };
        else delete target.nextTripAfter;
        if (driverNote) target.driverNote = driverNote;
        else delete target.driverNote;
        if (shares.length > 1) {
            target.splitLegs = splitLegs.buildLegs(target, shares.map(share => ({ driver: share.driver, plate: share.plate, pieces: share.pieces, batchId: share.batchId })), now);
            splitLegs.syncHouse(target);
        }
        target.cargoIssueHistory = [...Array.isArray(target.cargoIssueHistory) ? target.cargoIssueHistory : [], { requestId, driverId: driver.id, vehiclePlate: plate, issuedAt: now, issuedBy: actorId, batchId: target.batchId, ...(cargoHeader ? { cargoHeader: { ...cargoHeader } } : {}), ...(shares.length > 1 ? { splitLegs: target.splitLegs.map(leg => ({ legId: leg.legId, driverId: leg.driverId, vehiclePlate: leg.vehiclePlate, pieceCount: leg.pieceCount, batchId: leg.batchId })) } : {}) }];
        return target;
    });
    return { jobs, pageCount: pages.length, replayed: false, preview, persisted: !preview };
}

module.exports = { apply, waitingAfterOf, nextTripWait, openRoundsFor, unfinishedRoundsFor, roundIsOpen, roundUnloaded, nextTripWaiting, nextTripJobsFor };
