'use strict';
// Two driver teams that work apart. Both keep the role code "Driver".
// Transport: inbound pickup (customer -> WH3). Warehouse: outbound (WH3 -> Terminal).
// Accounts saved before the group existed are Transport.
const GROUPS = ['Transport', 'Warehouse'];
const groupOf = user => (user && user.role === 'Driver' ? (user.driverGroup === 'Warehouse' ? 'Warehouse' : 'Transport') : '');
const normalize = value => (value === 'Warehouse' ? 'Warehouse' : 'Transport');
const isWarehouseDriver = user => groupOf(user) === 'Warehouse';
const isTransportDriver = user => groupOf(user) === 'Transport';
module.exports = { GROUPS, groupOf, normalize, isWarehouseDriver, isTransportDriver };
