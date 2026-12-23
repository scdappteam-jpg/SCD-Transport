'use strict';
/* eslint-disable @typescript-eslint/no-require-imports */
// Who may check in and out at any place: Transport drivers (they start wherever the truck is)
// and test accounts (training happens anywhere). GPS and the selfie are still recorded.
// WH drivers start and finish at WH3, so they check in at a site like other WH staff.
// A driver is the role "Driver", or an account whose HR position is driving a truck while its
// app role is still a general one. Forklift drivers work inside WH3 and are not included.
const { isTestAccount } = require('./test-accounts.cjs');
const { isWarehouseDriver } = require('./driver-group.cjs');
const DRIVING = /ขับรถ|ขับ\s*\d+\s*ล้อ|ขับเทร(?:ล)?เลอร์|^\s*driver\s*$/i;
const WAREHOUSE = /คลังสินค้า|^\s*WH/i;

function reason(db, user) {
    if (!user) return '';
    const test = isTestAccount(user);
    if (user.role === 'Driver') return test || !isWarehouseDriver(user) ? 'driver' : '';
    if (test) return 'test';
    const profile = db?.hr?.employeeProfiles?.[user.id] || {};
    return DRIVING.test(String(profile.position || '')) && !WAREHOUSE.test(String(profile.department || '')) ? 'driver-job' : '';
}

module.exports = { reason };
