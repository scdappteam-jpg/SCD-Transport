/* eslint-disable @typescript-eslint/no-require-imports */
// A short fingerprint of the pickup jobs a driver can see. The phone gets it with its job list
// and again with its 30-second check, and loads the full list only when the two differ: a job
// was assigned, taken away or cancelled, or a next trip opened.
const crypto = require('node:crypto');
const splitLegs = require('./split-legs.cjs');
const cargoIssuePlan = require('./cargo-issue-plan.cjs');

function signature(db, driverId) {
    const keys = splitLegs.workItems(db.jobs)
        .filter(job => driverId && job.driverId === driverId && job.csConfirmed && job.cargoIssuedAt)
        .map(job => [job.houseNumber, job.status === 'Cancelled', Boolean(job.nextTripAfter && cargoIssuePlan.nextTripWaiting(db, job))].join('|'))
        .sort();
    return crypto.createHash('sha1').update(JSON.stringify(keys)).digest('hex').slice(0, 16);
}

module.exports = { signature };
