(function (root) {
    function identity(job) {
        const explicit = job.transportRoundId || job.pickupBatchId || job.batchId;
        if (explicit) return {id: explicit, source: 'explicit'};
        if (job.driverId && job.vehiclePlate && job.routeStartedAt && Number.isFinite(Date.parse(job.routeStartedAt))) {
            return {id: JSON.stringify(['driver-start', job.driverId, job.vehiclePlate, new Date(job.routeStartedAt).toISOString()]), source: 'driver-start'};
        }
        return {id: '', source: ''};
    }
    function billingKey(job) {
        const round = identity(job).id || job.billingTripId;
        return round ? `${job.workDate || job.pickupDate || ''}|${round}` : null;
    }
    // One billing total for the batch, used by the Billing Preview, the invoice API and Operations Control:
    // a truck round is charged once (its highest House price); a House with no round code is not folded
    // into anyone's round, so it counts at its own price (never 0). `records` are truck records (split legs).
    function batchAmount(records) {
        const rounds = new Map(), loose = new Map();
        (records || []).forEach(job => {
            const value = Number(job.amount || 0), key = billingKey(job);
            if (key) rounds.set(key, Math.max(rounds.get(key) || 0, value));
            else loose.set(job.houseNumber, Math.max(loose.get(job.houseNumber) || 0, value));
        });
        let sum = 0;
        rounds.forEach(v => { sum += v; });
        loose.forEach(v => { sum += v; });
        return Math.round(sum * 100) / 100;
    }
    const api = {identity, billingKey, batchAmount};
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.TransportRounds = api;
})(typeof window !== 'undefined' ? window : globalThis);
