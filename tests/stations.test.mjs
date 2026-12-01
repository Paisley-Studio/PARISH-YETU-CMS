/* PARISH YETU - optional Station Management: Worker + Security Rules against the Firebase emulators.
 * Run with `npm test` (runs after platform.test.mjs; each file resets the emulators first). */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../r2-worker/src/index.js';
import { encodeFields, decodeFields } from '../r2-worker/src/firebase.js';
import { normalizePhone, phoneAuthEmail, passwordProblem } from '../r2-worker/src/phone.js';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const P = 'church-cms-4d735';
const FS = 'http://127.0.0.1:8180/v1/projects/' + P + '/databases/(default)/documents';
const AUTH = 'http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1';
const ENV = { FIREBASE_EMULATORS: 'true', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8180', AUTH_EMULATOR_HOST: '127.0.0.1:9199', ALLOWED_ORIGIN: 'http://localhost:5000', R2_BUCKET: 't', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' };
const PA = 'st-marys', PB = 'holy-family';

const H = t => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + (t || 'owner') });
async function signIn(email, password) {
  const r = await fetch(AUTH + '/accounts:signInWithPassword?key=fake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const j = await r.json(); return r.ok ? { uid: j.localId, token: j.idToken, email } : { error: j.error && j.error.message };
}
async function signUp(email) {
  const r = await fetch(AUTH + '/accounts:signUp?key=fake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Passw0rd!long', returnSecureToken: true }) });
  const j = await r.json(); assert.ok(j.idToken, JSON.stringify(j)); return { uid: j.localId, token: j.idToken, email };
}
const put = (path, data, token) => fetch(FS + '/' + path, { method: 'PATCH', headers: H(token), body: JSON.stringify({ fields: encodeFields(data) }) });
const create = (path, data, token) => fetch(FS + '/' + path + '?currentDocument.exists=false', { method: 'PATCH', headers: H(token), body: JSON.stringify({ fields: encodeFields(data) }) });
async function patch(path, data, token) {
  const mask = Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  return fetch(FS + '/' + path + '?' + mask + '&currentDocument.exists=true', { method: 'PATCH', headers: H(token), body: JSON.stringify({ fields: encodeFields(data) }) });
}
async function get(path, token) { const r = await fetch(FS + '/' + path, { headers: H(token) }); return { status: r.status, data: r.ok ? decodeFields((await r.json()).fields) : null }; }
async function list(parent, coll, field, value, token) { // a client query: where(field == value)
  const r = await fetch(FS + (parent ? '/' + parent : '') + ':runQuery', { method: 'POST', headers: H(token), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: encodeFields({ v: value }).v } } } }) });
  return r.status;
}
async function api(path, body, token) {
  const r = await worker.fetch(new Request('https://api.test' + path, { method: 'POST', headers: { ...H(token), Origin: 'http://localhost:5000' }, body: JSON.stringify(body) }), ENV);
  return { status: r.status, body: await r.json() };
}
const st = (action, body, token) => api('/api/stations', { action, ...body }, token);
const rec = (id, o) => ({ id, _c: Date.now(), ...o });

let priestA, adminA, secA, priestB, member, mary, peter, john, posCwa, posTreas, posB;

test.before(async () => {
  await fetch('http://127.0.0.1:8180/emulator/v1/projects/' + P + '/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9199/emulator/v1/projects/' + P + '/accounts', { method: 'DELETE' });
  [priestA, adminA, secA, priestB, member] = await Promise.all(['priest@a.test', 'admin@a.test', 'sec@a.test', 'priest@b.test', 'member@a.test'].map(signUp));
  await put('parishes/' + PA, { name: "St. Mary's Parish", status: 'active', dioceseId: 'd1', deanery: 'X' });
  await put('parishes/' + PB, { name: 'Holy Family Parish', status: 'active', dioceseId: 'd1' });
  await put('users/' + priestA.uid, { name: 'Fr A', email: priestA.email, role: 'priest', status: 'active', parishId: PA });
  await put('users/' + adminA.uid, { name: 'Admin A', email: adminA.email, role: 'admin', status: 'active', parishId: PA });
  await put('users/' + secA.uid, { name: 'Sec A', email: secA.email, role: 'secretary', status: 'active', parishId: PA });
  await put('users/' + priestB.uid, { name: 'Fr B', email: priestB.email, role: 'priest', status: 'active', parishId: PB });
  await put('users/' + member.uid, { name: 'Member', email: member.email, role: 'parishioner', status: 'active', parishId: PA, personId: member.uid });
  await put('parishes/' + PA + '/parishioners/hq1', { id: 'hq1', name: 'HQ Person', status: 'Active' });
  await put('parishes/' + PA + '/transactions/hqt', { id: 'hqt', amount: 5000, date: '2026-11-01' });
});

test('phone numbers: Kenyan formats normalise to E.164; weak passwords refused', () => {
  for (const f of ['0712345678', '+254712345678', '254712345678', '712 345 678', '0712-345-678']) assert.equal(normalizePhone(f), '+254712345678');
  assert.equal(normalizePhone('0112345678'), '+254112345678');
  for (const f of ['12345', '0812345678', '+15551234567', 'abc']) assert.equal(normalizePhone(f), '');
  assert.equal(phoneAuthEmail('+254712345678'), '254712345678@phone.parishyetu.invalid');
  assert.ok(passwordProblem('0712345678', '+254712345678'));
  assert.ok(passwordProblem('abc712345678', '+254712345678'), 'phone number inside the password');
  assert.ok(passwordProblem('short1'));
  assert.equal(passwordProblem('Gloria2026x', '+254712345678'), '');
  const ctx = {}; vm.createContext(ctx); // browser copy agrees with the Worker
  vm.runInContext(readFileSync(new URL('../js/core.js', import.meta.url), 'utf8').match(/const Phone=\{[\s\S]*?\n\};/)[0] + ';this.Phone=Phone', ctx);
  for (const f of ['0712345678', '254112345678', '0812']) assert.equal(ctx.Phone.norm(f), normalizePhone(f));
});

test('A. a parish without stations works exactly as before', async () => {
  assert.equal((await get('parishes/' + PA + '/parishioners/hq1', priestA.token)).status, 200);
  assert.equal((await get('parishes/' + PA + '/transactions/hqt', priestA.token)).status, 200);
  assert.equal(await list('parishes/' + PA, 'stations', 'status', 'active', priestA.token), 200, 'empty station list is readable');
  assert.equal((await get('parishes/' + PA, member.token)).status, 200, 'members unaffected');
});

test('B. only the priest / administrator create stations, always in their own parish', async () => {
  const a = await st('station.create', { parishId: PB, name: "St. Peter's Station", code: 'PETER-01', location: 'Kamuthi', phone: '0711000000', modules: { cwa: true, collections: true, members: true, reports: true } }, priestA.token);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.ok((await get('parishes/' + PA + '/stations/peter-01')).data, 'created under the caller\'s parish');
  assert.equal((await get('parishes/' + PB + '/stations/peter-01')).data, null, 'request parishId ignored');
  const b = await st('station.create', { name: "St. Joseph's Station", code: 'JOS-01', location: 'Gatitu', phone: '0711000001', modules: { cwa: false, members: true } }, adminA.token);
  assert.equal(b.status, 200);
  assert.equal((await st('station.create', { name: 'Duplicate', code: 'PETER-01', location: 'x', phone: '0711' }, priestA.token)).status, 400, 'codes are unique');
  assert.equal((await st('station.create', { name: 'Nope', code: 'NOPE-01', location: 'x' }, secA.token)).status, 403, 'secretary cannot');
  assert.equal((await st('station.update', { stationId: 'peter-01', status: 'suspended' }, priestB.token)).status, 404, 'other parish cannot see it');
  assert.equal((await create('parishes/' + PA + '/stations/hack', { name: 'x', status: 'active' }, priestA.token)).status, 403, 'no direct writes');
  assert.equal((await get('parishes/' + PA + '/parishioners/hq1', priestA.token)).status, 200, 'HQ unchanged');
});

test('D. positions with explicit permissions, and leader accounts with phone sign-in', async () => {
  let r = await st('position.save', { stationId: 'peter-01', title: 'CWA Moderator', permissions: { cwa: ['create', 'edit'], reports: ['manage'], banks: ['view'] } }, priestA.token);
  assert.equal(r.status, 200); posCwa = r.body.positionId;
  const p = (await get('parishes/' + PA + '/stations/peter-01/positions/' + posCwa)).data;
  assert.deepEqual(p.permissions.cwa, ['view', 'create', 'edit'], 'view implied');
  assert.deepEqual(p.permissions.reports, ['view', 'create', 'edit'], 'manage expanded');
  assert.equal(p.permissions.banks, undefined, 'unknown modules dropped');
  posTreas = (await st('position.save', { stationId: 'peter-01', title: 'Station Treasurer', permissions: { collections: ['view', 'create', 'edit'] } }, priestA.token)).body.positionId;
  posB = (await st('position.save', { stationId: 'jos-01', title: 'CWA Moderator', permissions: { cwa: ['manage'], members: ['view'] } }, priestA.token)).body.positionId;

  r = await st('leader.create', { stationId: 'peter-01', name: 'Mary Wanjiku', phone: '0712345678', positionIds: [posCwa], passwordMode: 'phone' }, priestA.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.loginId, '0712345678'); assert.equal(r.body.password, '0712345678'); assert.equal(r.body.mustChangePassword, true);
  const prof = (await get('users/' + r.body.uid)).data;
  assert.equal(prof.phone, '+254712345678'); assert.equal(prof.role, 'station'); assert.equal(prof.stationId, 'peter-01'); assert.equal(prof.email, '');
  assert.deepEqual(prof.perms.cwa, ['view', 'create', 'edit']); assert.equal(prof.password, undefined, 'no password stored');
  assert.equal((await st('leader.create', { stationId: 'peter-01', name: 'Someone Else', phone: '+254712345678' }, priestA.token)).status, 409, 'phone is unique');
  assert.equal((await st('leader.create', { stationId: 'peter-01', name: 'Another', phone: '0700111222', positionIds: [posCwa] }, priestA.token)).status, 400, 'position already held');
  assert.equal((await st('leader.create', { stationId: 'peter-01', name: 'Bad Phone', phone: '12345' }, priestA.token)).status, 400);

  mary = await signIn(phoneAuthEmail('+254712345678'), '0712345678');
  assert.ok(mary.token, 'phone + initial password signs in');
  const t = await st('leader.create', { stationId: 'peter-01', name: 'Peter Kamau', phone: '+254 722 000 111', positionIds: [posTreas], passwordMode: 'custom', password: 'TempPass11' }, adminA.token);
  assert.equal(t.status, 200);
  const j = await st('leader.create', { stationId: 'jos-01', name: 'John Mutua', phone: '0733000222', positionIds: [posB], passwordMode: 'generate' }, priestA.token);
  assert.match(j.body.password, /^[a-z2-9]{4}-[a-z2-9]{5}$/);
  peter = await signIn(phoneAuthEmail('+254722000111'), 'TempPass11');
  john = await signIn(phoneAuthEmail('+254733000222'), j.body.password);
});

test('E. the initial password must be changed before any station data is reachable', async () => {
  const cwa = rec('c1', { stationId: 'peter-01', module: 'cwa', kind: 'member', name: 'Alice' });
  assert.equal((await create('parishes/' + PA + '/stationRecords/c1', cwa, mary.token)).status, 403, 'blocked until password changed');
  assert.equal((await get('users/' + mary.uid, mary.token)).status, 200, 'own profile still readable');
  assert.equal((await api('/api/account/change-password', { currentPassword: '0712345678', newPassword: '0712345678x' }, mary.token)).status, 400, 'phone in password');
  assert.equal((await api('/api/account/change-password', { currentPassword: 'wrong', newPassword: 'Gloria2026x' }, mary.token)).status, 403, 'current password checked');
  const ok = await api('/api/account/change-password', { currentPassword: '0712345678', newPassword: 'Gloria2026x' }, mary.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await get('users/' + mary.uid)).data.mustChangePassword, false);
  assert.ok((await signIn(phoneAuthEmail('+254712345678'), '0712345678')).error, 'old password no longer works');
  mary = await signIn(phoneAuthEmail('+254712345678'), 'Gloria2026x');
  assert.ok(mary.token, 'new password works');
  for (const u of [['peter', '+254722000111', 'TempPass11'], ['john', '+254733000222', null]]) {
    const x = u[0] === 'peter' ? peter : john;
    const cur = u[2] || (await st('leader.resetPassword', { uid: x.uid, passwordMode: 'custom', password: 'Reset12345' }, priestA.token)).body.password;
    const s = cur === 'Reset12345' ? await signIn(phoneAuthEmail(u[1]), cur) : x;
    assert.equal((await api('/api/account/change-password', { currentPassword: cur, newPassword: 'Faith2026' + u[0] }, s.token)).status, 200);
    const n = await signIn(phoneAuthEmail(u[1]), 'Faith2026' + u[0]);
    if (u[0] === 'peter') peter = n; else john = n;
  }
});

test('C/F. module + permission + station isolation is enforced by the rules', async () => {
  const P_ = 'parishes/' + PA + '/';
  assert.equal((await create(P_ + 'stationRecords/c1', rec('c1', { stationId: 'peter-01', module: 'cwa', kind: 'member', name: 'Alice' }), mary.token)).status, 200, 'CWA moderator registers a CWA member');
  assert.equal((await create(P_ + 'stationRecords/c2', rec('c2', { stationId: 'jos-01', module: 'cwa', kind: 'member', name: 'X' }), mary.token)).status, 403, 'not into another station');
  assert.equal((await create(P_ + 'transactions/t1', rec('t1', { stationId: 'peter-01', amount: 100, date: '2026-11-02' }), mary.token)).status, 403, 'no finance permission');
  assert.equal((await get(P_ + 'parishioners/hq1', mary.token)).status, 403, 'no HQ records');
  assert.equal((await get(P_ + 'transactions/hqt', peter.token)).status, 403, 'treasurer has no HQ finance');
  assert.equal((await create(P_ + 'transactions/t1', rec('t1', { stationId: 'peter-01', amount: 100, date: '2026-11-02' }), peter.token)).status, 200, 'treasurer records a collection');
  assert.equal((await get(P_ + 'stationRecords/c1', peter.token)).status, 403, 'treasurer cannot see CWA');
  assert.equal(await list(P_.slice(0, -1), 'transactions', 'stationId', 'peter-01', peter.token), 200, 'station-scoped query allowed');
  assert.equal(await list(P_.slice(0, -1), 'transactions', 'stationId', 'jos-01', peter.token), 403, 'other station query refused');
  assert.equal((await get(P_ + 'stationRecords/c1', john.token)).status, 403, 'station B cannot read station A');
  assert.equal((await get('parishes/' + PB, mary.token)).status, 403, 'no other parish');
  assert.equal((await get('parishes/' + PB + '/stations/peter-01', mary.token)).status, 403);
  // CWA is disabled at Joseph's: John's CWA permission alone is not enough
  const jc = rec('j1', { stationId: 'jos-01', module: 'cwa', kind: 'member', name: 'Beth' });
  assert.equal((await create(P_ + 'stationRecords/j1', jc, john.token)).status, 403, 'module disabled at station B');
  assert.equal((await st('station.update', { stationId: 'jos-01', modules: { cwa: true, members: true } }, priestA.token)).status, 200);
  assert.equal((await create(P_ + 'stationRecords/j1', jc, john.token)).status, 200, 'enabled later: works');
  await st('station.update', { stationId: 'jos-01', modules: { cwa: false, members: true } }, priestA.token);
  assert.equal((await get(P_ + 'stationRecords/j1', john.token)).status, 403, 'disabled again: hidden');
  assert.equal((await get(P_ + 'stationRecords/j1', priestA.token)).data.name, 'Beth', 'history kept');
  // consolidated HQ visibility
  assert.equal((await get(P_ + 'transactions/t1', priestA.token)).status, 200);
  assert.equal((await get(P_ + 'stationRecords/c1', member.token)).status, 403, 'parishioners do not see station records');
});

test('F. station leaders cannot escalate or touch accounts', async () => {
  assert.equal((await patch('users/' + mary.uid, { perms: { collections: ['view', 'create'] } }, mary.token)).status, 403);
  assert.equal((await patch('users/' + mary.uid, { role: 'admin' }, mary.token)).status, 403);
  assert.equal((await patch('users/' + mary.uid, { stationId: 'jos-01' }, mary.token)).status, 403);
  assert.equal((await patch('users/' + mary.uid, { phone: '+254700000000' }, mary.token)).status, 403, 'login phone is fixed');
  assert.equal((await st('station.create', { name: 'Mine', code: 'MINE-01', location: 'x' }, mary.token)).status, 403);
  assert.equal((await st('leader.resetPassword', { uid: peter.uid }, mary.token)).status, 403);
  assert.equal(await list('', 'users', 'parishId', PA, mary.token), 403);
  assert.equal((await patch('users/' + mary.uid, { role: 'admin' }, priestA.token)).status, 403, 'HQ cannot turn a station account into staff from the browser');
});

test('D. permission edits, reassignment and revocation apply immediately', async () => {
  const P_ = 'parishes/' + PA + '/';
  await st('position.save', { stationId: 'peter-01', positionId: posCwa, title: 'CWA Moderator', permissions: { cwa: ['view'], reports: ['manage'] } }, priestA.token);
  assert.deepEqual((await get('users/' + mary.uid)).data.perms.cwa, ['view']);
  assert.equal((await create(P_ + 'stationRecords/c3', rec('c3', { stationId: 'peter-01', module: 'cwa', kind: 'member', name: 'Z' }), mary.token)).status, 403, 'create removed');
  assert.equal((await get(P_ + 'stationRecords/c1', mary.token)).status, 200, 'view kept');
  // reassign the treasurer position from Peter to Mary
  assert.equal((await st('position.assign', { stationId: 'peter-01', positionId: posTreas, uid: mary.uid }, priestA.token)).status, 200);
  assert.deepEqual((await get('users/' + peter.uid)).data.perms, {});
  assert.ok((await get('users/' + mary.uid)).data.perms.collections);
  assert.equal((await get(P_ + 'transactions/t1', peter.token)).status, 403, 'previous holder lost access');
  assert.equal((await get(P_ + 'transactions/t1', mary.token)).status, 200, 'new holder gained access');
  assert.equal((await st('position.assign', { stationId: 'peter-01', positionId: posTreas, uid: john.uid }, priestA.token)).status, 400, 'leader of another station');
  // suspension
  assert.equal((await st('leader.status', { uid: mary.uid, status: 'suspended' }, priestA.token)).status, 200);
  assert.equal((await get(P_ + 'stationRecords/c1', mary.token)).status, 403, 'old token refused at once');
  assert.ok((await signIn(phoneAuthEmail('+254712345678'), 'Gloria2026x')).error, 'cannot sign in');
  await st('leader.status', { uid: mary.uid, status: 'active' }, priestA.token);
  mary = await signIn(phoneAuthEmail('+254712345678'), 'Gloria2026x');
  assert.ok(mary.token, 'reactivated');
  // administrator-assisted reset
  const rs = await st('leader.resetPassword', { uid: mary.uid }, priestA.token);
  assert.equal(rs.status, 200); assert.ok(rs.body.password);
  assert.equal((await get('users/' + mary.uid)).data.mustChangePassword, true);
  assert.equal((await st('leader.resetPassword', { uid: mary.uid }, priestB.token)).status, 404, 'other parish cannot reset');
  mary = await signIn(phoneAuthEmail('+254712345678'), rs.body.password);
  assert.equal((await api('/api/account/change-password', { currentPassword: rs.body.password, newPassword: 'Gloria2027y' }, mary.token)).status, 200);
  mary = await signIn(phoneAuthEmail('+254712345678'), 'Gloria2027y');
  // keeping the issued password instead of changing it: access opens, the password stays the same
  const rk = await st('leader.resetPassword', { uid: mary.uid }, priestA.token);
  mary = await signIn(phoneAuthEmail('+254712345678'), rk.body.password);
  assert.equal((await get('parishes/' + PA + '/stationRecords/c1', mary.token)).status, 403, 'blocked while change pending');
  assert.equal((await api('/api/account/keep-password', {}, mary.token)).status, 200);
  assert.equal((await get('users/' + mary.uid)).data.mustChangePassword, false);
  assert.equal((await get('parishes/' + PA + '/stationRecords/c1', mary.token)).status, 200, 'access opens after keeping');
  mary = await signIn(phoneAuthEmail('+254712345678'), rk.body.password);
  assert.ok(mary.token, 'kept password still works');
  assert.equal((await api('/api/account/change-password', { currentPassword: rk.body.password, newPassword: 'Gloria2027y' }, mary.token)).status, 200, 'can still change later');
  mary = await signIn(phoneAuthEmail('+254712345678'), 'Gloria2027y');
});

test('12. station reports: submit, review, return, approve', async () => {
  const P_ = 'parishes/' + PA + '/stationReports/r1';
  const r = rec('r1', { stationId: 'peter-01', stationName: "St. Peter's", title: 'November report', module: 'cwa', period: 'Nov 2026', summary: 'Good month', status: 'Draft', submittedBy: mary.uid, history: [] });
  assert.equal((await create(P_, { ...r, status: 'Approved' }, mary.token)).status, 403, 'cannot self-approve');
  assert.equal((await create(P_, r, mary.token)).status, 200);
  assert.equal((await patch(P_, { status: 'Submitted' }, mary.token)).status, 200);
  assert.equal((await patch(P_, { summary: 'changed after submit' }, mary.token)).status, 403, 'locked once submitted');
  assert.equal((await patch(P_, { status: 'Returned', comment: 'Add attendance' }, priestA.token)).status, 200);
  assert.equal((await patch(P_, { summary: 'Good month, 40 attended', status: 'Submitted' }, mary.token)).status, 200, 'corrected and resubmitted');
  assert.equal((await patch(P_, { status: 'Approved' }, mary.token)).status, 403);
  assert.equal((await patch(P_, { status: 'Approved', comment: 'Thank you' }, priestA.token)).status, 200);
  assert.equal((await get(P_, john.token)).status, 403, 'other station cannot read');
  const audit = await fetch(FS + '/parishes/' + PA + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'auditLogs' }], where: { fieldFilter: { field: { fieldPath: 'module' }, op: 'EQUAL', value: { stringValue: 'Stations' } } } } }) }).then(r => r.json());
  assert.ok(audit.filter(x => x.document).length >= 10, 'privileged actions are audited');
});
