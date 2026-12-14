import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const hr = require('../src/server/hr-security.cjs');

const db = {
    users: [
        { id: 'hr', role: 'HR_Manager' }, { id: 'lead', role: 'WH3_TeamLeader' }, { id: 'e1', role: 'Employee' }, { id: 'e2', role: 'Driver' }
    ],
    hr: { employeeProfiles: { e1: { supervisorId: 'lead' }, e2: {} }, settings: {} }
};
const actor = (id: string) => db.users.find(u => u.id === id);

test('HR manager sees every employee, record and profile', () => {
    for (const id of ['e1', 'e2', 'lead', 'hr']) assert.equal(hr.canView(db, actor('hr'), id), true, id);
    const rows = [{ employeeId: 'e1' }, { employeeId: 'e2' }, { employeeId: 'lead' }];
    assert.equal(hr.scoped(db, actor('hr'), rows).length, 3);
    assert.deepEqual(Object.keys(hr.profiles(db, actor('hr'))).sort(), ['e1', 'e2']);
});

test('other roles keep their old scope', () => {
    assert.equal(hr.canView(db, actor('lead'), 'e1'), true);
    assert.equal(hr.canView(db, actor('lead'), 'e2'), false);
    assert.equal(hr.canView(db, actor('e1'), 'e2'), false);
    assert.equal(hr.canView(db, actor('e1'), 'e1'), true);
    assert.equal(hr.canView(db, null, 'e1'), false);
});

test('seeing everyone does not make HR an approver', () => {
    assert.equal(hr.canLead(db, actor('hr'), 'e1'), false);
    assert.equal(hr.manages(actor('hr')), false);
    assert.equal(hr.viewsEveryone(actor('hr')), true);
});
