'use strict';
/* eslint-disable @typescript-eslint/no-require-imports */
// Who may check in and out at any place: drivers (they start wherever the truck is) and test
// accounts (training happens anywhere). GPS and the selfie are still recorded.
// A driver is the role "Driver", or an account whose HR position is driving a truck while its
// app role is still a general one. Forklift drivers work inside WH3 and are not included.
const { isTestAccount } = require('./test-accounts.cjs');
const DRIVING = /ขับรถ|ขับ\s*\d+\s*ล้อ|ขับเทร(?:ล)?เลอร์|^\s*driver\s*$/i;

function reason(db, user) {
    if (!user) return '';
    if (user.role === 'Driver') return 'driver';
    if (isTestAccount(user)) return 'test';
    return DRIVING.test(String(db?.hr?.employeeProfiles?.[user.id]?.position || '')) ? 'driver-job' : '';
}

module.exports = { reason };
