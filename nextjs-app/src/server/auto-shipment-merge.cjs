/* eslint-disable @typescript-eslint/no-require-imports -- Loaded by the CommonJS API adapter. */
'use strict';
// After every import, a Pickup job (ONHAND F84…) and the Consol job for the same HAWB (484…) become one job.
// Only pairs the reviewed merge rules call safe are joined: both still Pending, no CS approval conflict, no
// driver, vehicle, cargo issue, billing or document attached to the Pickup job, and the Pickup piece count
// matches a package count in the Consol file. Anything else is left as two jobs for a person to check.
// Each merge keeps an archive, so it can be undone with /api/admin/shipment-merges/restore.
const { planShipmentMerges, applyShipmentMerges } = require('./shipment-merge.cjs');
const { sourceLinks } = require('./shipping-presentation.cjs');

function autoMergeAfterImport(db, actorId) {
    const evidence = sourceLinks(db, null);
    if (!evidence.length) return { merged: 0, held: 0, heldReasons: {} };
    const plan = planShipmentMerges(db, evidence);
    const selection = plan.filter(row => row.eligible).map(row => ({ onhand: row.onhand, fingerprint: row.fingerprint }));
    const merged = selection.length ? applyShipmentMerges(db, evidence, selection, actorId || 'system') : [];
    const ids = new Set(merged.map(row => row.archiveId));
    for (const archive of db.shipmentMergeArchive || []) if (ids.has(archive.id)) archive.automatic = true;
    const heldReasons = {};
    for (const row of plan) if (!row.eligible) for (const reason of row.reasons) heldReasons[reason] = (heldReasons[reason] || 0) + 1;
    return { merged: merged.length, held: plan.length - selection.length, heldReasons, pairs: merged };
}

module.exports = { autoMergeAfterImport };
