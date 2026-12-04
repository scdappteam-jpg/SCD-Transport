// eslint-disable-next-line @typescript-eslint/no-require-imports -- server-only CommonJS compatibility service
const crypto = require("crypto");

const VIEWER_ROLE = "People_Viewer";
// Register editors (People_Viewer) and Admin may add, edit and review people in the register.
const canEditRegister = actor => Boolean(actor) && (actor.role === VIEWER_ROLE || actor.role === "Admin");
const VIEWER_CODE = /^VIEW\d{3,6}$/;
const TEST_VIEWER_CODE = "VIEW999";

function fail(message, statusCode = 400) {
    throw Object.assign(new Error(message), { statusCode });
}

function cleanText(value, max = 200) {
    return String(value || "").trim().replace(/\s+/g, " ").slice(0, max);
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const expected = crypto.scryptSync(password, salt, 64);
    return `scrypt$${salt.toString("base64")}$${expected.toString("base64")}`;
}

function provisionScdViewerAccess(db, { now = new Date().toISOString(), version = "scd-viewer-password-123456-v1" } = {}) {
    const targets = [
        { legacyCode: "VIEW001", nicknames: new Set(["\u0e01\u0e47\u0e2d\u0e15", "\u0e01\u0e4a\u0e2d\u0e15"]) },
        { legacyCode: "VIEW002", nicknames: new Set(["\u0e2b\u0e27\u0e32\u0e22"]) }
    ];
    const changed = [];
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    for (const target of targets) {
        const viewer = (db.users || []).find(user => user.role === VIEWER_ROLE && (
            cleanText(user.code, 32).toUpperCase() === target.legacyCode
            || (user.loginAliases || []).some(alias => cleanText(alias, 32).toUpperCase() === target.legacyCode)
            || target.nicknames.has(cleanText(user.nickname, 100))
        ));
        if (!viewer || !/^SCD\d{3,6}$/.test(cleanText(viewer.code, 32).toUpperCase()) || viewer.scdCredentialVersion === version) continue;
        viewer.loginAliases = (viewer.loginAliases || []).filter(alias => cleanText(alias, 32).toUpperCase() !== target.legacyCode);
        viewer.passwordHash = hashPassword("123456");
        viewer.mustChangePassword = true;
        viewer.credentialIssuedAt = now;
        viewer.scdCredentialVersion = version;
        viewer.updatedAt = now;
        changed.push({ id: viewer.id, code: viewer.code, retiredAlias: target.legacyCode });
    }
    if (changed.length) db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        action: "PersonnelViewerScdAccessProvisioned",
        actorId: "system_personnel_onboarding",
        at: now,
        detail: { version, accounts: changed }
    });
    if (changed.length && Array.isArray(db.authSessions)) {
        const changedIds = new Set(changed.map(account => account.id));
        db.authSessions = db.authSessions.filter(session => !changedIds.has(session.userId));
    }
    return { changed: changed.length, accounts: changed };
}

function validateRecords(records) {
    if (!Array.isArray(records) || records.length !== 2) fail("ต้องกำหนดบัญชีผู้ดูแลข้อมูลจำนวน 2 บัญชี");
    const codes = new Set();
    return records.map((record, index) => {
        const code = cleanText(record.code, 32).toUpperCase();
        const name = cleanText(record.name, 160);
        const password = String(record.temporaryPassword || "");
        if (!VIEWER_CODE.test(code)) fail(`บัญชี ${index + 1}: รหัสผู้ใช้ต้องเป็น VIEW ตามด้วยตัวเลข เช่น VIEW001`);
        if (!name) fail(`บัญชี ${index + 1}: กรุณาระบุชื่อบัญชี`);
        const nickname = cleanText(record.nickname, 100);
        if (password.length < 6) fail(`บัญชี ${index + 1}: รหัสผ่านชั่วคราวต้องมีอย่างน้อย 6 ตัวอักษร`);
        if (codes.has(code)) fail(`รหัสผู้ใช้ซ้ำ: ${code}`);
        codes.add(code);
        return { code, name, nickname, password };
    });
}

function provision(db, { actor, records, preview = true, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่สร้างบัญชีผู้ดูแลข้อมูลได้", 403);
    const normalized = validateRecords(records);
    const requestedCodes = new Set(normalized.map(record => record.code));
    const conflicts = (db.users || []).filter(user => requestedCodes.has(cleanText(user.code, 32).toUpperCase()) && user.role !== VIEWER_ROLE);
    if (conflicts.length) fail(`รหัสบัญชีชนกับผู้ใช้เดิม: ${conflicts.map(user => user.code).join(", ")}`, 409);
    const existing = normalized.filter(record => (db.users || []).some(user => cleanText(user.code, 32).toUpperCase() === record.code));
    const summary = {
        preview: Boolean(preview),
        createCount: normalized.length - existing.length,
        updateCount: existing.length,
        deactivateCount: 0,
        activeViewerCount: 2,
        codes: normalized.map(record => record.code)
    };
    if (preview) return summary;

    for (const record of normalized) {
        let user = (db.users || []).find(item => cleanText(item.code, 32).toUpperCase() === record.code);
        if (!user) {
            user = { id: `u_people_viewer_${record.code.toLowerCase()}`, createdAt: now };
            db.users.push(user);
        }
        Object.assign(user, {
            code: record.code,
            name: record.name,
            nickname: record.nickname,
            role: VIEWER_ROLE,
            status: "Active",
            vehiclePlate: "",
            phone: "",
            lineUserId: "",
            lineConnected: false,
            passwordHash: hashPassword(record.password),
            mustChangePassword: true,
            credentialIssuedAt: now,
            updatedAt: now
        });
    }
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}`, action: "PeopleViewersProvisioned", actorId: actor.id, at: now, detail: summary });
    return { ...summary, preview: false };
}

function provisionTest(db, { actor, record, preview = true, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่สร้างบัญชีทดสอบได้", 403);
    const code = TEST_VIEWER_CODE;
    const name = cleanText(record?.name, 160);
    const nickname = cleanText(record?.nickname, 100);
    const password = String(record?.temporaryPassword || "");
    if (!name) fail("กรุณาระบุชื่อบัญชีทดสอบ");
    if (password.length < 6) fail("รหัสผ่านชั่วคราวต้องมีอย่างน้อย 6 ตัวอักษร");
    const existing = (db.users || []).find(user => cleanText(user.code, 32).toUpperCase() === code);
    if (existing && existing.role !== VIEWER_ROLE) fail(`รหัสบัญชีชนกับผู้ใช้เดิม: ${code}`, 409);
    const summary = { preview: Boolean(preview), code, createCount: existing ? 0 : 1, updateCount: existing ? 1 : 0, deactivateCount: 0 };
    if (preview) return summary;
    const user = existing || { id: "u_people_viewer_view999", createdAt: now };
    if (!existing) db.users.push(user);
    Object.assign(user, {
        code,
        name,
        nickname,
        role: VIEWER_ROLE,
        status: "Active",
        vehiclePlate: "",
        phone: "",
        lineUserId: "",
        lineConnected: false,
        passwordHash: hashPassword(password),
        mustChangePassword: true,
        isTestAccount: true,
        credentialIssuedAt: now,
        updatedAt: now
    });
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}`, action: "PeopleViewerTestProvisioned", actorId: actor.id, accountCode: code, at: now, detail: summary });
    return { ...summary, preview: false, mustChangePassword: true };
}

function provisionAdditional(db, { actor, record, preview = true, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่สร้างบัญชีผู้ดูแลข้อมูลได้", 403);
    const requestedCode = cleanText(record?.code, 32).toUpperCase();
    const code = !requestedCode || requestedCode === "AUTO"
        ? nextEmployeeCode(db)
        : requestedCode;
    if ((db.hr?.settings?.reservedEmployeeCodes || []).includes(code)) fail(`รหัส ${code} ถูกสำรองไว้สำหรับกู้ข้อมูลเดิม`, 409);
    const name = cleanText(record?.name, 160);
    const nickname = cleanText(record?.nickname, 100);
    const password = String(record?.temporaryPassword || "");
    const position = cleanText(record?.position, 120);
    const department = cleanText(record?.department, 120);
    if ((!VIEWER_CODE.test(code) && !/^SCD\d{3,6}$/.test(code)) || code === TEST_VIEWER_CODE) {
        fail("รหัสผู้ใช้ต้องเป็น AUTO, SCD หรือ VIEW ตามด้วยตัวเลข");
    }
    if (!name) fail("กรุณาระบุชื่อบัญชี");
    if (password.length < 6) fail("รหัสผ่านชั่วคราวต้องมีอย่างน้อย 6 ตัวอักษร");
    if (!position || !department) fail("กรุณาระบุตำแหน่งและแผนก");
    const existing = (db.users || []).find(user => cleanText(user.code, 32).toUpperCase() === code);
    if (existing) fail(`รหัสบัญชีมีอยู่แล้ว: ${code}`, 409);
    const summary = { preview: Boolean(preview), code, name, nickname, position, department, createCount: 1, deactivateCount: 0 };
    if (preview) return summary;
    const user = {
        id: `u_people_viewer_${code.toLowerCase()}`,
        code,
        name,
        nickname,
        role: VIEWER_ROLE,
        status: "Active",
        vehiclePlate: "",
        phone: "",
        lineUserId: "",
        lineConnected: false,
        passwordHash: hashPassword(password),
        mustChangePassword: true,
        credentialIssuedAt: now,
        createdAt: now,
        updatedAt: now
    };
    db.users ||= [];
    db.users.push(user);
    db.hr ||= {};
    db.hr.employeeProfiles ||= {};
    db.hr.employeeProfiles[user.id] = { employeeId: user.id, nickname, position, department, updatedAt: now };
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}`, action: "PeopleViewerAdditionalProvisioned", actorId: actor.id, accountCode: code, at: now, detail: summary });
    return { ...summary, preview: false, mustChangePassword: true };
}

function splitName(fullName) {
    const parts = cleanText(fullName, 200).split(" ").filter(Boolean);
    if (parts.length < 2) return { firstName: parts[0] || "-", lastName: "" };
    return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1) };
}

function directoryKey(user) {
    if (user?.role === VIEWER_ROLE) return cleanText(user?.code || user?.id || user?.employeeId, 120);
    return cleanText(user?.id || user?.employeeId || user?.code, 120);
}

function findByDirectoryKey(db, key) {
    const users = db.users || [];
    const expected = cleanText(key, 120);
    return users.find(user => directoryKey(user) === expected)
        || users.find(user => cleanText(user?.code, 120) === expected)
        || users.find(user => matchesDirectoryKey(user, expected));
}

function matchesDirectoryKey(user, key) {
    const expected = cleanText(key, 120);
    return [user?.id, user?.employeeId, user?.code, ...(user?.loginAliases || [])].some(value => cleanText(value, 120) === expected);
}

function profileKeyFor(db, user, fallback) {
    const profiles = db.hr?.employeeProfiles || {};
    return [user?.id, user?.employeeId, fallback].find(key => key && Object.prototype.hasOwnProperty.call(profiles, key)) || fallback;
}

function nextEmployeeCode(db) {
    const active = (db.users || []).filter(user => user?.status !== "Inactive");
    const highest = active.reduce((max, user) => {
        const match = cleanText(user?.code, 32).toUpperCase().match(/^SCD(\d+)$/);
        return match ? Math.max(max, Number(match[1]) || 0) : max;
    }, 0);
    let sequence = highest + 1;
    let code = `SCD${String(sequence).padStart(3, "0")}`;
    const used = new Set(active.flatMap(user => [user?.id, user?.employeeId, user?.code, ...(user?.loginAliases || [])]).map(value => cleanText(value, 120).toUpperCase()).filter(Boolean));
    for (const reserved of db.hr?.settings?.reservedEmployeeCodes || []) used.add(cleanText(reserved, 32).toUpperCase());
    while (used.has(code)) {
        sequence += 1;
        code = `SCD${String(sequence).padStart(3, "0")}`;
    }
    return code;
}

function createPerson(db, { actor, changes, photoUrl = "", preview = false, now = new Date().toISOString() }) {
    if (!canEditRegister(actor)) fail("เฉพาะผู้ดูแลทะเบียนบุคลากรหรือ Admin เท่านั้นที่เพิ่มพนักงานได้", 403);
    const firstName = cleanText(changes?.firstName, 120);
    const lastName = cleanText(changes?.lastName, 120);
    const phone = cleanText(changes?.phone, 80);
    const nickname = cleanText(changes?.nickname, 100);
    const position = cleanText(changes?.position, 120);
    const department = cleanText(changes?.department, 120);
    if (!firstName) fail("กรุณาระบุชื่อ");
    if (!position || !department) fail("กรุณาระบุตำแหน่งและแผนก");
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    const normalizedName = fullName.toLocaleLowerCase("th-TH");
    const normalizedPhone = phone.replace(/\D/g, "") || phone.toLocaleLowerCase("th-TH");
    const normalizedNickname = nickname.toLocaleLowerCase("th-TH");
    const duplicate = (db.users || []).find(user => {
        if (user.status === "Inactive") return false;
        const sameName = cleanText(user.name, 240).toLocaleLowerCase("th-TH") === normalizedName;
        const userPhone = cleanText(user.phone, 80);
        const samePhone = normalizedPhone && (userPhone.replace(/\D/g, "") || userPhone.toLocaleLowerCase("th-TH")) === normalizedPhone;
        const sameNickname = normalizedNickname && cleanText(user.nickname, 100).toLocaleLowerCase("th-TH") === normalizedNickname;
        return sameName && (samePhone || (!normalizedPhone && sameNickname));
    });
    if (duplicate) fail(`พบรายชื่อพนักงานซ้ำ: ${fullName}`, 409);
    const code = nextEmployeeCode(db);
    const result = { id: code, firstName, lastName, phone, nickname, photoUrl: cleanText(photoUrl, 1000), position, department };
    if (preview) return result;
    db.users ||= [];
    db.users.push({
        id: code,
        employeeId: code,
        code,
        name: fullName,
        phone,
        nickname,
        role: "Employee",
        status: "Active",
        directoryOnly: true,
        vehiclePlate: "",
        createdAt: now,
        updatedAt: now
    });
    db.hr ||= {};
    db.hr.employeeProfiles ||= {};
    db.hr.employeeProfiles[code] = {
        employeeId: code,
        nickname,
        position,
        department,
        ...(photoUrl ? { profilePhotoUrl: photoUrl } : {}),
        createdAt: now,
        updatedAt: now
    };
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        action: "PeopleDirectoryProfileCreated",
        actorId: actor.id,
        employeeId: code,
        fields: ["name", "phone", "nickname", "position", "department", ...(photoUrl ? ["photo"] : [])],
        at: now
    });
    return directory(db).find(item => item.id === code);
}

function directory(db, { includeInactive = false } = {}) {
    return (db.users || [])
        .filter(user => directoryKey(user) && (includeInactive || user.status !== "Inactive") && user.role !== "Admin" && !(user.role === VIEWER_ROLE && user.isTestAccount === true))
        .map(user => {
            const key = directoryKey(user);
            const profile = db.hr?.employeeProfiles?.[user.id] || db.hr?.employeeProfiles?.[user.employeeId] || db.hr?.employeeProfiles?.[key] || {};
            const names = user.recoveryPendingDetails && !cleanText(user.name, 200) ? {firstName: '', lastName: ''} : splitName(user.name);
            const identifiers = new Set([user.id, user.employeeId, user.code, key, ...(user.loginAliases || [])].map(value => cleanText(value, 120)).filter(Boolean));
            const edits = (db.hr?.auditLogs || [])
                .filter(log => log.action === "PeopleDirectoryProfileUpdated" && identifiers.has(cleanText(log.employeeId, 120)))
                .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
            return {
                id: key,
                employeeCode: cleanText(user.code || key, 32),
                firstName: names.firstName,
                lastName: names.lastName,
                phone: cleanText(user.phone, 80),
                nickname: cleanText(user.nickname || profile.nickname, 100),
                photoUrl: cleanText(profile.profilePhotoUrl || profile.photoUrl || user.profilePhotoUrl, 1000),
                position: cleanText(profile.position || (user.recoveryPendingDetails ? '' : user.role), 120),
                department: cleanText(profile.department || (user.recoveryPendingDetails ? '' : "ไม่ระบุแผนก"), 120),
                recoveryPendingDetails: user.recoveryPendingDetails === true,
                active: user.status !== "Inactive",
                isRegisterEditor: user.role === VIEWER_ROLE,
                hasBeenEdited: edits.length > 0,
                lastEditedAt: cleanText(edits[0]?.at, 80),
                isReviewed: Boolean(profile.directoryReviewedAt),
                reviewedAt: cleanText(profile.directoryReviewedAt, 80),
                reviewedBy: cleanText(profile.directoryReviewedBy, 120),
                reviewerName: cleanText(profile.directoryReviewerName, 160)
            };
        })
        .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "th"));
}

function departmentPriority(value) {
    const department = cleanText(value, 120).toLocaleLowerCase("th-TH");
    if (/บริหาร|management|executive/.test(department)) return 0;
    if (/ธุรการ|administration|admin/.test(department)) return 1;
    if (/บัญชี|billing|finance/.test(department)) return 2;
    if (/terminal/.test(department)) return 3;
    if (/คลัง|warehouse|wh3/.test(department)) return 4;
    if (/ขนส่ง|transport|driver/.test(department)) return 5;
    return 6;
}

function assignScdCodes(db, { actor, preview = true, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่กำหนดรหัสพนักงาน SCD ได้", 403);
    const users = (db.users || []).filter(user => directoryKey(user) && user.status !== "Inactive" && user.role !== "Admin" && !(user.role === VIEWER_ROLE && user.isTestAccount === true));
    const rows = users.map(user => {
        const key = directoryKey(user);
        const profile = db.hr?.employeeProfiles?.[user.id] || db.hr?.employeeProfiles?.[user.employeeId] || db.hr?.employeeProfiles?.[key] || {};
        return { user, key, department: cleanText(profile.department || "ไม่ระบุแผนก", 120) };
    }).sort((a, b) => departmentPriority(a.department) - departmentPriority(b.department)
        || a.department.localeCompare(b.department, "th")
        || cleanText(a.user.name, 200).localeCompare(cleanText(b.user.name, 200), "th")
        || a.key.localeCompare(b.key));
    const targetUsers = new Set(users);
    const reserved = new Set((db.users || []).filter(user => !targetUsers.has(user)).map(user => cleanText(user.code, 32).toUpperCase()).filter(Boolean));
    for (const code of db.hr?.settings?.reservedEmployeeCodes || []) reserved.add(cleanText(code, 32).toUpperCase());
    const mappings = rows.map((row, index) => {
        const newCode = `SCD${String(index + 1).padStart(3, "0")}`;
        if (reserved.has(newCode)) fail(`รหัส ${newCode} ถูกใช้โดยบัญชีนอกทะเบียนแล้ว`, 409);
        return { key: row.key, name: cleanText(row.user.name, 200), department: row.department, oldCode: cleanText(row.user.code, 32), newCode };
    });
    const result = { preview: Boolean(preview), total: mappings.length, changed: mappings.filter(item => item.oldCode !== item.newCode).length, first: mappings.slice(0, 5), lastCode: mappings.at(-1)?.newCode || "" };
    if (preview) return result;
    for (let index = 0; index < mappings.length; index += 1) {
        const mapping = mappings[index];
        const user = rows[index].user;
        const aliases = new Set((user.loginAliases || []).map(value => cleanText(value, 32).toUpperCase()).filter(Boolean));
        if (mapping.oldCode && mapping.oldCode !== mapping.newCode) aliases.add(mapping.oldCode.toUpperCase());
        aliases.delete(mapping.newCode);
        user.loginAliases = [...aliases];
        user.code = mapping.newCode;
        user.updatedAt = now;
    }
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({ id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, action: "EmployeeCodesStandardized", actorId: actor.id, at: now, detail: { total: result.total, changed: result.changed, firstCode: mappings[0]?.newCode || "", lastCode: result.lastCode } });
    return { ...result, preview: false, items: directory(db) };
}

function isTestPerson(db, user) {
    const profile = db.hr?.employeeProfiles?.[user.id] || db.hr?.employeeProfiles?.[directoryKey(user)] || {};
    return user.isTestAccount === true || /^SIT/i.test(cleanText(user.code, 32)) || /^SIT\s/i.test(cleanText(user.name, 200)) || /^sit[-_]/i.test(cleanText(user.id, 120))
        || cleanText(profile.department, 120) === "SIT ทดสอบ";
}

function photoOf(db, user) {
    const key = directoryKey(user);
    const profile = db.hr?.employeeProfiles?.[user.id] || db.hr?.employeeProfiles?.[user.employeeId] || db.hr?.employeeProfiles?.[key] || {};
    return cleanText(profile.profilePhotoUrl || profile.photoUrl || user.profilePhotoUrl, 1000);
}

// Admin clean-up: close people without a photo (except keepKeys), put firstPersonName at SCD001 and
// renumber everyone else by department. Test accounts are left untouched. Writes an undo snapshot.
function cleanupAndRenumber(db, { actor, keepKeys = [], fixedKeys = [], firstPersonName = "", preview = true, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่จัดทะเบียนบุคลากรได้", 403);
    const keep = new Set((keepKeys || []).map(value => cleanText(value, 120)).filter(Boolean));
    const firstName = cleanText(firstPersonName, 200);
    const inDirectory = (db.users || []).filter(user => directoryKey(user) && user.status !== "Inactive" && user.role !== "Admin" && !(user.role === VIEWER_ROLE && user.isTestAccount === true));
    const fixed = new Set((fixedKeys || []).map(value => cleanText(value, 120)).filter(Boolean));
    for (const key of fixed) if (!inDirectory.some(user => directoryKey(user) === key)) fail(`ไม่พบพนักงานที่ให้คงรหัสเดิม (ID: ${key})`, 404);
    // Fixed people keep their account and code exactly as they are; their codes stay reserved.
    const people = inDirectory.filter(user => !isTestPerson(db, user) && !fixed.has(directoryKey(user)));
    for (const key of keep) if (!people.some(user => directoryKey(user) === key)) fail(`ไม่พบพนักงานที่ต้องเก็บไว้ (ID: ${key})`, 404);
    const existingFirst = firstName ? people.find(user => cleanText(user.name, 200) === firstName) : null;
    const close = people.filter(user => user !== existingFirst && !keep.has(directoryKey(user)) && !photoOf(db, user));
    const closing = new Set(close);
    const remain = people.filter(user => !closing.has(user) && user !== existingFirst);
    const department = user => {
        const profile = db.hr?.employeeProfiles?.[user.id] || db.hr?.employeeProfiles?.[user.employeeId] || db.hr?.employeeProfiles?.[directoryKey(user)] || {};
        return cleanText(profile.department || "ไม่ระบุแผนก", 120);
    };
    remain.sort((a, b) => departmentPriority(department(a)) - departmentPriority(department(b))
        || department(a).localeCompare(department(b), "th")
        || cleanText(a.name, 200).localeCompare(cleanText(b.name, 200), "th")
        || directoryKey(a).localeCompare(directoryKey(b)));
    const ordered = [...(firstName ? [existingFirst || null] : []), ...remain];
    const codeOf = index => `SCD${String(index + 1).padStart(3, "0")}`;
    const newCodes = new Set(ordered.map((_, index) => codeOf(index)));
    const renumbered = new Set(ordered.filter(Boolean));
    const reserved = new Set((db.hr?.settings?.reservedEmployeeCodes || []).map(code => cleanText(code, 32).toUpperCase()));
    for (const user of db.users || []) if (user.status !== "Inactive" && !closing.has(user) && !renumbered.has(user)) reserved.add(cleanText(user.code, 32).toUpperCase());
    for (const code of newCodes) if (reserved.has(code)) fail(`รหัส ${code} ถูกใช้โดยบัญชีอื่นหรือสำรองไว้แล้ว`, 409);
    const summary = {
        preview: Boolean(preview),
        closeCount: close.length,
        keepCount: ordered.length,
        createFirst: Boolean(firstName && !existingFirst),
        firstCode: ordered.length ? codeOf(0) : "",
        lastCode: ordered.length ? codeOf(ordered.length - 1) : "",
        testUntouched: inDirectory.length - people.length - fixed.size,
        fixed: inDirectory.filter(user => fixed.has(directoryKey(user))).map(user => ({ id: directoryKey(user), code: cleanText(user.code, 32), name: cleanText(user.name, 200) })),
        close: close.map(user => ({ id: directoryKey(user), code: cleanText(user.code, 32), name: cleanText(user.name, 200), nickname: cleanText(user.nickname, 100), role: user.role, department: department(user) })),
        mapping: ordered.map((user, index) => ({ id: user ? directoryKey(user) : "(ใหม่)", name: user ? cleanText(user.name, 200) : firstName, department: user ? department(user) : "ไม่ระบุแผนก", oldCode: user ? cleanText(user.code, 32) : "", newCode: codeOf(index) }))
    };
    if (preview) return summary;
    const undo = [];
    const snap = user => undo.push({ id: user.id, status: user.status, code: user.code, loginAliases: [...(user.loginAliases || [])], deactivatedAt: user.deactivatedAt, deactivatedReason: user.deactivatedReason });
    for (const user of close) {
        snap(user);
        user.status = "Inactive";
        user.deactivatedAt = now;
        user.deactivatedBy = actor.id;
        user.deactivatedReason = "ไม่มีรูปในทะเบียนบุคลากร (จัดทะเบียนใหม่)";
        user.updatedAt = now;
    }
    let createdId = "";
    if (firstName && !existingFirst) {
        createdId = `u_employee_${Date.now()}`;
        const created = { id: createdId, code: codeOf(0), name: firstName, thaiName: firstName, role: "Employee", status: "Active", createdAt: now, updatedAt: now };
        db.users.push(created);
        db.hr ||= {};
        db.hr.employeeProfiles ||= {};
        db.hr.employeeProfiles[createdId] = { employeeId: createdId, department: "ไม่ระบุแผนก", position: "", updatedAt: now };
        ordered[0] = created;
    }
    ordered.forEach((user, index) => {
        if (user.id === createdId) return;
        snap(user);
        const code = codeOf(index);
        const aliases = new Set((user.loginAliases || []).map(value => cleanText(value, 32).toUpperCase()).filter(Boolean));
        const old = cleanText(user.code, 32).toUpperCase();
        if (old && old !== code) aliases.add(old);
        user.loginAliases = [...aliases];
        user.code = code;
        user.updatedAt = now;
    });
    // An old code kept for login must never equal someone's new code.
    for (const user of db.users || []) if (user.loginAliases?.length) user.loginAliases = user.loginAliases.filter(alias => !newCodes.has(cleanText(alias, 32).toUpperCase()) || cleanText(user.code, 32).toUpperCase() === cleanText(alias, 32).toUpperCase());
    db.hr ||= {};
    db.hr.auditLogs ||= [];
    const auditId = `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.hr.auditLogs.push({ id: auditId, action: "PeopleDirectoryCleanup", actorId: actor.id, at: now, detail: { closed: close.length, renumbered: ordered.length, createdId, firstCode: summary.firstCode, lastCode: summary.lastCode }, undo });
    return { ...summary, preview: false, auditId, createdId };
}

function undoCleanup(db, { actor, auditId, now = new Date().toISOString() }) {
    if (!actor || actor.role !== "Admin") fail("เฉพาะ Admin เท่านั้นที่ย้อนการจัดทะเบียนได้", 403);
    const log = (db.hr?.auditLogs || []).find(item => item.id === auditId && item.action === "PeopleDirectoryCleanup");
    if (!log) fail("ไม่พบรายการจัดทะเบียนที่จะย้อน", 404);
    if (log.undoneAt) fail("รายการนี้ย้อนไปแล้ว", 409);
    for (const item of log.undo || []) {
        const user = (db.users || []).find(candidate => candidate.id === item.id);
        if (!user) continue;
        Object.assign(user, { status: item.status, code: item.code, loginAliases: item.loginAliases, deactivatedAt: item.deactivatedAt, deactivatedReason: item.deactivatedReason, updatedAt: now });
    }
    const created = log.detail?.createdId && (db.users || []).find(user => user.id === log.detail.createdId);
    if (created) Object.assign(created, { status: "Inactive", code: "", updatedAt: now });
    log.undoneAt = now;
    log.undoneBy = actor.id;
    return { ok: true, restored: (log.undo || []).length };
}

function changePassword(user, password, now = new Date().toISOString()) {
    if (!user || user.role !== VIEWER_ROLE) fail("บัญชีนี้ไม่มีสิทธิ์เปลี่ยนรหัสผ่านทะเบียนบุคลากร", 403);
    const nextPassword = String(password || "");
    if (nextPassword.length < 6) fail("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
    user.passwordHash = hashPassword(nextPassword);
    user.mustChangePassword = false;
    user.passwordChangedAt = now;
    user.updatedAt = now;
    return { ok: true, mustChangePassword: false };
}

function updatePerson(db, { actor, employeeId, changes, photoUrl = "", now = new Date().toISOString() }) {
    if (!canEditRegister(actor)) fail("เฉพาะผู้ดูแลทะเบียนบุคลากรหรือ Admin เท่านั้นที่แก้ไขข้อมูลได้", 403);
    const key = cleanText(employeeId, 120);
    const user = findByDirectoryKey(db, key);
    if (!user || user.role === "Admin" || (user.role === VIEWER_ROLE && user.isTestAccount === true)) fail(`ไม่พบพนักงานที่แก้ไขได้ (ID: ${key || "ไม่ระบุ"})`, 404);
    const wantActive = typeof changes?.active === "boolean" ? changes.active : user.status !== "Inactive";
    const statusChanged = wantActive !== (user.status !== "Inactive");
    if (statusChanged && user.role === VIEWER_ROLE) fail("ไม่สามารถเปิด/ปิดบัญชีผู้ดูแลทะเบียนจากหน้านี้ได้", 403);
    const firstName = cleanText(changes?.firstName, 120);
    const lastName = cleanText(changes?.lastName, 120);
    if (!firstName) fail("กรุณาระบุชื่อ");
    const userKey = directoryKey(user);
    const profileKey = profileKeyFor(db, user, userKey);
    const profile = db.hr?.employeeProfiles?.[profileKey] || {};
    const protectedSnapshot = {
        code: user.code,
        role: user.role,
        vehiclePlate: user.vehiclePlate,
        salary: profile.salary,
        baseSalary: profile.baseSalary,
        payroll: profile.payroll
    };
    user.name = [firstName, lastName].filter(Boolean).join(" ");
    user.phone = cleanText(changes?.phone, 80);
    user.nickname = cleanText(changes?.nickname, 100);
    user.updatedAt = now;
    if (user.recoveryPendingDetails) user.recoveryPendingDetails = !(firstName && cleanText(changes?.position, 120) && cleanText(changes?.department, 120));
    db.hr ||= {};
    db.hr.employeeProfiles ||= {};
    db.hr.employeeProfiles[profileKey] = {
        ...profile,
        employeeId: userKey,
        nickname: user.nickname,
        position: cleanText(changes?.position, 120),
        department: cleanText(changes?.department, 120),
        ...(photoUrl ? { profilePhotoUrl: photoUrl } : {}),
        directoryReviewedAt: "",
        directoryReviewedBy: "",
        directoryReviewerName: "",
        updatedAt: now
    };
    Object.assign(user, { code: protectedSnapshot.code, role: protectedSnapshot.role, vehiclePlate: protectedSnapshot.vehiclePlate });
    let reassignedCode = "";
    if (statusChanged && !wantActive) {
        Object.assign(user, { status: "Inactive", deactivatedAt: now, deactivatedBy: actor.id, deactivatedReason: "ปิดใช้งานจากทะเบียนบุคลากร" });
    } else if (statusChanged && wantActive) {
        // A code handed to someone else while this person was closed gets replaced by the next free one.
        const code = cleanText(user.code, 32).toUpperCase();
        const taken = code && (db.users || []).some(other => other !== user && other.status !== "Inactive" && [other.code, ...(other.loginAliases || [])].some(value => cleanText(value, 32).toUpperCase() === code));
        if (!code || taken) { reassignedCode = nextEmployeeCode(db); user.code = reassignedCode; }
        user.loginAliases = (user.loginAliases || []).filter(alias => !(db.users || []).some(other => other !== user && other.status !== "Inactive" && cleanText(other.code, 32).toUpperCase() === cleanText(alias, 32).toUpperCase()));
        Object.assign(user, { status: "Active", reactivatedAt: now, reactivatedBy: actor.id });
    }
    Object.assign(db.hr.employeeProfiles[profileKey], {
        salary: protectedSnapshot.salary,
        baseSalary: protectedSnapshot.baseSalary,
        payroll: protectedSnapshot.payroll
    });
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        action: "PeopleDirectoryProfileUpdated",
        actorId: actor.id,
        employeeId: userKey,
        fields: ["name", "phone", "nickname", "position", "department", ...(photoUrl ? ["photo"] : []), ...(statusChanged ? ["status"] : [])],
        ...(statusChanged ? { status: wantActive ? "Active" : "Inactive", ...(reassignedCode ? { newCode: reassignedCode } : {}) } : {}),
        at: now
    });
    return directory(db, { includeInactive: true }).find(item => item.id === userKey);
}

function reviewPerson(db, { actor, employeeId, now = new Date().toISOString() }) {
    if (!canEditRegister(actor)) fail("เฉพาะผู้ดูแลทะเบียนบุคลากรหรือ Admin เท่านั้นที่ยืนยันการตรวจได้", 403);
    const key = cleanText(employeeId, 120);
    const user = findByDirectoryKey(db, key);
    if (!user || user.status === "Inactive" || user.role === "Admin" || (user.role === VIEWER_ROLE && user.isTestAccount === true)) fail(`ไม่พบพนักงานที่ตรวจได้ (ID: ${key || "ไม่ระบุ"})`, 404);
    if (user.recoveryPendingDetails) fail('กรุณาเติมชื่อ ตำแหน่ง และแผนกก่อนยืนยันการตรวจ', 409);
    const userKey = directoryKey(user);
    db.hr ||= {};
    db.hr.employeeProfiles ||= {};
    const profileKey = profileKeyFor(db, user, userKey);
    const profile = db.hr.employeeProfiles[profileKey] || {};
    db.hr.employeeProfiles[profileKey] = {
        ...profile,
        employeeId: userKey,
        directoryReviewedAt: now,
        directoryReviewedBy: actor.id,
        directoryReviewerName: cleanText(actor.name || actor.nickname || actor.code, 160),
        updatedAt: now
    };
    db.hr.auditLogs ||= [];
    db.hr.auditLogs.push({
        id: `HRAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        action: "PeopleDirectoryProfileReviewed",
        actorId: actor.id,
        employeeId: userKey,
        at: now
    });
    return directory(db).find(item => item.id === userKey);
}

module.exports = { VIEWER_ROLE, canEditRegister, TEST_VIEWER_CODE, validateRecords, provision, provisionTest, provisionAdditional, provisionScdViewerAccess, directory, assignScdCodes, cleanupAndRenumber, undoCleanup, changePassword, createPerson, updatePerson, reviewPerson, photoOf };
