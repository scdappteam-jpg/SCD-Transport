/* eslint-disable @typescript-eslint/no-require-imports -- shared server-only CommonJS domain service */
const timestamp = value => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : Infinity;
const groups = require('./dock-vehicle-group.cjs');
const flightRisk = require('./flight-risk.cjs');
const {ready} = require('./dock-readiness.cjs');
const layout = require('./dock-layout.cjs');
const cargoIssuePlan = require('./cargo-issue-plan.cjs');
// Hours a truck needs after unloading to drive out, pick up its next trip and be back at WH3.
const NEXT_TRIP_BUFFER_HOURS = 3;
function nextTripBufferMs(db) {
    const hours = Number(db.dock?.nextTripBufferHours);
    return (Number.isFinite(hours) && hours >= 0 && hours <= 12 ? hours : NEXT_TRIP_BUFFER_HOURS) * 3600000;
}
// The next trip waiting on this truck: Houses issued to follow any round now on it.
function nextTrip(db, truckJobs) {
    const jobs = cargoIssuePlan.nextTripJobsFor(db, truckJobs.map(job => job.batchId));
    if (!jobs.length) return null;
    const dues = jobs.map(job => timestamp(flightRisk.derive(job).effectiveAirportDueAt)).filter(Number.isFinite);
    const due = dues.length ? Math.min(...dues) : Infinity;
    return { houses: jobs.map(job => job.houseNumber), flightNo: jobs.find(job => job.flightNo)?.flightNo || '', dueAt: Number.isFinite(due) ? new Date(due).toISOString() : '', unloadByAt: Number.isFinite(due) ? new Date(due - nextTripBufferMs(db)).toISOString() : '' };
}
// Marks round 1 jobs (in place) with the next trip their truck goes on to, while that trip waits.
// Only the same driver's jobs in the round count; jobs must already carry nextTripWait.
function markRoundNextTrips(db, jobs) {
    const waitingAfter = new Map();
    for (const job of jobs) if (job.nextTripWait && job.nextTripAfter) waitingAfter.set(job.nextTripAfter.batchId, job.driverId);
    const trips = new Map();
    for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i];
        if (!job.batchId || !waitingAfter.has(job.batchId) || waitingAfter.get(job.batchId) !== job.driverId || job.status === 'Cancelled') continue;
        if (!trips.has(job.batchId)) trips.set(job.batchId, nextTrip(db, [job]));
        const trip = trips.get(job.batchId);
        if (trip) jobs[i] = { ...job, nextTrip: { houses: trip.houses, flightNo: trip.flightNo, unloadByAt: trip.unloadByAt } };
    }
    return jobs;
}
const fail = message => {throw Object.assign(new Error(message),{statusCode:409});};
function kind(job,entry={}) {return entry.queueType==='Outbound'?'Outbound':job?.shipmentSource==='CustomerDirect'?'External':'Inbound';}
const bayKind = layout.bayKind;
function isActive(job,entry={}) {
    if(!job)return true; // Preserve unmatched legacy entries for staff review.
    if(['Cancelled','Completed','Rejected','Billed','InvoiceSent'].includes(job.status))return false;
    if(kind(job,entry)!=='Outbound' && ['TerminalArrived','WeightDimensionRecorded','XRayPassed','PackingConsolidation','ReadyForBilling','BillingReviewed','InvoiceDrafted'].includes(job.status))return false;
    return true;
}
function queue(db) {
    const jobs=new Map((db.jobs||[]).map(j=>[j.houseNumber,j]));
    const entryJobs=e=>groups.houses(e).map(house=>jobs.get(house)).filter(Boolean);
    const entries=(db.dock?.queue||[]).filter(e=>{const list=entryJobs(e);return list.length?list.some(job=>isActive(job,e)):isActive(null,e);}).map(e=>({...e,queueType:kind(jobs.get(e.houseNumber),e)}));
    entries.sort((a,b)=>{
        if (a.queueType!==b.queueType) return a.queueType.localeCompare(b.queueType);
        // Emergency bypass (with a recorded reason) goes ahead of flight order.
        if (Boolean(a.emergency)!==Boolean(b.emergency)) return a.emergency?-1:1;
        if (a.emergency&&b.emergency) return timestamp(a.emergencyAt)-timestamp(b.emergencyAt);
        if (a.queueType===b.queueType && a.queueType!=='External') {
            // Inbound priority uses the exact same WH3 deadline as flight SLA.
            // Outbound retains its terminal cutoff; WH3 receipt is already done.
            // A truck with a next trip must also be unloaded in time to go and fetch it.
            const deadline=e=>Math.min(...entryJobs(e).map(job=>timestamp(e.queueType==='Inbound'
                ? flightRisk.derive(job).effectiveAirportDueAt
                : job.cargoCutoffAt||job.flightTime)),e.queueType==='Inbound'?timestamp(nextTrip(db,entryJobs(e))?.unloadByAt):Infinity,Infinity);
            const delta=deadline(a)-deadline(b);
            if (!Number.isNaN(delta)&&delta!==0) return delta;
        }
        return timestamp(a.arrivedAt||a.createdAt)-timestamp(b.arrivedAt||b.createdAt)||String(a.id).localeCompare(String(b.id));
    });
    const seen={};
    const minutes=Number(db.meetingSafety?.queueMinutes)||15;
    return entries.map(e=>{const ahead=seen[e.queueType]||0;seen[e.queueType]=ahead+1;return {...e,position:ahead+1,queueAhead:ahead,estimatedWaitMinutes:ahead*minutes};});
}
function suggest(db,job,entry={}) {return (db.dock?.bays||[]).find(b=>b.status==='Available'&&!b.houseNumber&&!layout.isRetired(b)&&layout.accepts(b,kind(job,entry))) || null;}
function assignment(db,job,entry,bay) {
    entry=groups.entryForHouse(db.dock?.queue,job?.houseNumber)||entry;
    if (!layout.accepts(bay,kind(job,entry))) fail('ช่อง Dock ไม่ตรงประเภท: ขาออก D1–D5 · ขาเข้าและลูกค้านำส่ง D6–D8');
    if (layout.isRetired(bay)) fail('ท่านี้ปิดใช้งานแล้ว ใช้ D1–D8');
    const type=kind(job,entry);
    if(type!=='Outbound'&&!ready(db,entry))fail('รอบรถยังไม่พร้อมเข้าท่า: ตรวจใบตรวจปล่อยทุก House คนขับ ทะเบียน และการพักคิว');
    const eligible=queue(db).filter(e=>e.queueType===type&&(type==='Outbound'||ready(db,e)));
    if (eligible.length && !groups.contains(eligible[0],job?.houseNumber)) fail('ต้องเรียกคิวที่มี Flight ด่วนที่สุดในประเภทนี้ก่อน');
}
module.exports={kind,bayKind,queue,suggest,assignment,isActive,nextTrip,markRoundNextTrips,NEXT_TRIP_BUFFER_HOURS};
