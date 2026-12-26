// The papers a driver carries from WH3 to the Terminal: the Cargo form (Airway Bill), the Permit, and the
// Lithium declaration when the goods need one. Everything else is handled in the Terminal's own system.
// The Cargo form is not ticked at WH3: loading is refused until it has been issued (shipping-guards.cjs).
"use strict";
const LABELS = { cargo_transfer: "ใบ Cargo (Airway Bill)", permit: "ใบ Permit", lithium_document: "ใบ Lithium", lithium_doc: "ใบ Lithium" };

function needsLithium(job = {}) {
    return Boolean(job.requiresLithiumDocs || /lithium|battery/i.test(String(job.productType || job.pickupCase || "")));
}
const wh3Required = job => ["permit", ...(needsLithium(job) ? ["lithium_document"] : [])];
const terminalRequired = job => ["cargo_transfer", "permit", ...(needsLithium(job) ? ["lithium_doc"] : [])];

// What is still unticked at the Terminal, in words; "" when complete.
function terminalMissing(job, checked) {
    return terminalRequired(job).filter(key => !(checked || []).includes(key)).map(key => LABELS[key]).join(", ");
}

module.exports = { LABELS, needsLithium, wh3Required, terminalRequired, terminalMissing };
