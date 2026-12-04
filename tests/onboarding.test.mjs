/* PARISH YETU - station onboarding links, approvals, station websites, station members and family trees.
 * Worker + Security Rules against the Firebase emulators. Run with `npm test`. */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../r2-worker/src/index.js';
import { encodeFields, decodeFields } from '../r2-worker/src/firebase.js';
import { phoneAuthEmail } from '../r2-worker/src/phone.js';

const P = 'church-cms-4d735';
const ROOT = 'projects/' + P + '/databases/(default)/documents';
const FS = 'http://127.0.0.1:8180/v1/' + ROOT;
const AUTH = 'http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1';
const ENV = { FIREBASE_EMULATORS: 'true', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8180', AUTH_EMULATOR_HOST: '127.0.0.1:9199', ALLOWED_ORIGIN: 'https://parishyetu.church', R2_BUCKET: 't', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' };
const PA = 'st-annes';

const H = t => t === null ? { 'Content-Type': 'application/json' } : ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + (t || 'owner') });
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
const del = (path, token) => fetch(FS + '/' + path, { method: 'DELETE', headers: H(token) });
async function patch(path, data, token) {
  const mask = Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  return fetch(FS + '/' + path + '?' + mask + '&currentDocument.exists=true', { method: 'PATCH', headers: H(token), body: JSON.stringify({ fields: encodeFields(data) }) });
}
async function get(path, token) { const r = await fetch(FS + '/' + path, { headers: H(token) }); return { status: r.status, data: r.ok ? decodeFields((await r.json()).fields) : null }; }
/* An atomic client batch (as the browser's DB.flush does). w: [{path, data, mask?}] */
const batch = (w, token) => fetch(FS + ':commit', { method: 'POST', headers: H(token), body: JSON.stringify({ writes: w.map(x => ({ update: { name: ROOT + '/' + x.path, fields: encodeFields(x.data) }, ...(x.mask ? { updateMask: { fieldPaths: x.mask } } : {}), ...(x.stamps ? { updateTransforms: x.stamps.map(f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })) } : {}) })) }) });
async function call(path, body, token, origin) {
  const headers = { 'Content-Type': 'application/json', Origin: origin || 'https://parishyetu.church' };
  if (token !== null) headers.Authorization = 'Bearer ' + (token || 'owner');
  const r = await worker.fetch(new Request('https://api.test' + path, { method: 'POST', headers, body: JSON.stringify(body) }), ENV);
  return { status: r.status, body: await r.json(), cors: r.headers.get('Access-Control-Allow-Origin') };
}
const st = (action, body, token) => call('/api/stations', { action, ...body }, token);

let priest, member, other, link, posChair, posCma, head, applicant;

test.before(async () => {
  await fetch('http://127.0.0.1:8180/emulator/v1/projects/' + P + '/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9199/emulator/v1/projects/' + P + '/accounts', { method: 'DELETE' });
  [priest, member, other] = await Promise.all(['priest@anne.test', 'member@anne.test', 'other@anne.test'].map(signUp));
  await put('parishes/' + PA, { name: "St. Anne's Parish", status: 'active', dioceseId: 'd1', slug: PA });
  await put('churchDirectory/' + PA, { name: "St. Anne's Parish", status: 'active', dioceseId: 'd1', slug: PA });
  await put('users/' + priest.uid, { name: 'Fr Anne', email: priest.email, role: 'priest', status: 'active', parishId: PA });
  for (const u of [member, other]) {
    await put('users/' + u.uid, { name: 'Member ' + u.uid.slice(0, 4), email: u.email, role: 'parishioner', status: 'active', parishId: PA, personId: u.uid });
    await put('parishes/' + PA + '/parishioners/' + u.uid, { id: u.uid, accountUid: u.uid, name: 'Member', status: 'Active', familyId: '' });
  }
});

test('CORS: platform hosts are allowed, unknown sites are not; failures still carry CORS', async () => {
  for (const o of ['https://parishyetu.church', 'https://www.parishyetu.church', 'https://parish-yetu.vercel.app', 'https://church-cms-4d735.web.app', 'http://localhost:5000']) {
    assert.equal((await call('/api/stations', { action: 'nope' }, 'bad-token', o)).cors, o, o);
  }
  assert.equal((await call('/api/stations', {}, 'bad-token', 'https://evil.example')).cors, 'https://parishyetu.church');
  const r = await call('/api/join/info', { p: 'x', s: 'y', k: 'z' }, null, 'https://parish-yetu.vercel.app');
  assert.equal(r.status, 404); assert.equal(r.cors, 'https://parish-yetu.vercel.app'); assert.ok(r.body.error);
});

test('stations: CMA module, public station directory, station-head position', async () => {
  const r = await st('station.create', { name: "St. Paul's Station", code: 'PAUL-01', location: 'Gakoe', phone: '0711000000', modules: { cwa: true, cma: true, members: true, families: true, team: true, website: true, reports: true } }, priest.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.station.modules.cma, true);
  const dir = await get('churchDirectory/' + PA + '/stations/paul-01', null);
  assert.equal(dir.status, 200, 'public directory readable without sign-in');
  assert.equal(dir.data.name, "St. Paul's Station"); assert.equal(dir.data.joinKey, undefined);
  assert.equal((await create('churchDirectory/' + PA + '/stations/hack', { name: 'x' }, member.token)).status, 403);
  posChair = (await st('position.save', { stationId: 'paul-01', title: 'Station Chairperson', permissions: { team: ['view', 'approve'], website: ['view', 'edit'], members: ['view'], cma: ['view'] } }, priest.token)).body.positionId;
  posCma = (await st('position.save', { stationId: 'paul-01', title: 'CMA Chairman', permissions: { cma: ['manage'] } }, priest.token)).body.positionId;
  assert.ok(posChair && posCma);
  const h = await st('leader.create', { stationId: 'paul-01', name: 'Joseph Head', phone: '0722111222', positionIds: [posChair], passwordMode: 'custom', password: 'TempHead11' }, priest.token);
  assert.equal(h.status, 200);
  head = await signIn(phoneAuthEmail('+254722111222'), 'TempHead11');
  assert.equal((await call('/api/account/keep-password', {}, head.token)).status, 200);
  // CMA records are a valid station module
  const rec = { id: 'cma1', stationId: 'paul-01', module: 'cma', kind: 'member', name: 'John', _c: 1 };
  assert.equal((await create('parishes/' + PA + '/stationRecords/cma1', rec, priest.token)).status, 200, 'parish office records CMA');
  assert.equal((await create('parishes/' + PA + '/stationRecords/x1', { ...rec, id: 'x1', module: 'bogus' }, priest.token)).status, 403);
});

test('onboarding link: station specific, public sign-up stays pending', async () => {
  assert.equal((await st('station.joinLink', { stationId: 'paul-01' }, member.token)).status, 403, 'members cannot get links');
  const l = await st('station.joinLink', { stationId: 'paul-01' }, priest.token);
  assert.equal(l.status, 200); link = { p: PA, s: 'paul-01', k: l.body.key };
  const again = await st('station.joinLink', {}, head.token);
  assert.equal(again.status, 200, JSON.stringify(again.body)); assert.equal(again.body.key, link.k, 'station head shares the same link');

  assert.equal((await call('/api/join/info', { ...link, k: 'a'.repeat(24) }, null)).status, 404, 'wrong key');
  assert.equal((await call('/api/join/info', { ...link, s: 'other' }, null)).status, 404, 'key is per station');
  const info = await call('/api/join/info', link, null);
  assert.equal(info.status, 200); assert.equal(info.body.station.name, "St. Paul's Station");
  assert.ok(info.body.positions.some(p => p.id === posCma && p.vacant));

  const base = { ...link, firstName: 'Peter', lastName: 'Otieno', phone: '0733444555', password: 'Mungu2026x', positionId: posCma };
  assert.equal((await call('/api/join/apply', { ...base, firstName: '' }, null)).status, 400, 'first name required');
  assert.equal((await call('/api/join/apply', { ...base, password: '0733444555' }, null)).status, 400, 'phone as password refused');
  assert.equal((await call('/api/join/apply', { ...base, email: 'not-an-email' }, null)).status, 400);
  const ok = await call('/api/join/apply', base, null); // email optional
  assert.equal(ok.status, 200, JSON.stringify(ok.body)); assert.equal(ok.body.loginId, '0733444555');
  assert.equal((await call('/api/join/apply', base, null)).status, 409, 'one account per phone');

  applicant = await signIn(phoneAuthEmail('+254733444555'), 'Mungu2026x');
  assert.ok(applicant.token, 'can authenticate');
  const prof = (await get('users/' + applicant.uid)).data;
  assert.equal(prof.status, 'pending'); assert.equal(prof.stationId, 'paul-01'); assert.equal(prof.name, 'Peter Otieno');
  assert.equal(prof.requestedPositionId, posCma); assert.deepEqual(prof.perms, {}); assert.equal(prof.email, '');
  assert.equal((await get('parishes/' + PA + '/stations/paul-01', applicant.token)).status, 403, 'pending: no station access');
  assert.equal((await get('parishes/' + PA + '/notifications/join_' + applicant.uid)).data.type, 'station-join');
});

test('approval: the station head approves and assigns the role; rejection disables', async () => {
  const ls = await st('join.list', {}, head.token);
  assert.equal(ls.status, 200, JSON.stringify(ls.body));
  assert.ok(ls.body.applicants.some(a => a.id === applicant.uid)); assert.ok(ls.body.positions.length >= 2);
  const ap = await st('join.approve', { uid: applicant.uid, positionIds: [posCma] }, head.token);
  assert.equal(ap.status, 200, JSON.stringify(ap.body));
  const prof = (await get('users/' + applicant.uid)).data;
  assert.equal(prof.status, 'active'); assert.deepEqual(prof.positionIds, [posCma]); assert.ok(prof.perms.cma.includes('create'));
  assert.equal((await get('parishes/' + PA + '/stations/paul-01/positions/' + posCma)).data.holderUid, applicant.uid);
  assert.equal((await st('join.approve', { uid: applicant.uid }, head.token)).status, 400, 'not pending any more');
  // the new CMA chairman cannot approve others (no team permission)
  const me2 = await signIn(phoneAuthEmail('+254733444555'), 'Mungu2026x');
  assert.equal((await st('join.list', {}, me2.token)).status, 403);
  // decline
  const r2 = await call('/api/join/apply', { ...link, firstName: 'Ann', lastName: 'Kim', phone: '0744000111', password: 'Mungu2026y' }, null);
  assert.equal(r2.status, 200);
  const ann = (await st('join.list', {}, priest.token)).body.applicants.find(a => a.name === 'Ann Kim');
  assert.equal((await st('join.reject', { uid: ann.id, reason: 'Unknown' }, priest.token)).status, 200);
  assert.equal((await get('users/' + ann.id)).data.status, 'rejected');
  assert.ok((await signIn(phoneAuthEmail('+254744000111'), 'Mungu2026y')).error, 'declined account is disabled');
});

test('station website: the website editor and the parish office write it; public sees it only when published', async () => {
  const site = { displayName: "St. Paul's Station", stationName: "St. Paul's Station", parishName: "St. Anne's Parish", published: false, accent: 'green', gallery: [{ url: 'https://x.test/a.jpg', caption: 'Choir' }] };
  assert.equal((await put('parishes/' + PA + '/stations/paul-01/public/draft', site, head.token)).status, 200, 'station head edits draft');
  assert.equal((await put('parishes/' + PA + '/stations/paul-01/public/draft', site, applicant.token)).status, 403, 'no website permission');
  assert.equal((await put('parishes/' + PA + '/stations/paul-01/public/draft', { ...site, hacked: true }, head.token)).status, 403, 'field list enforced');
  assert.equal((await put('parishes/' + PA + '/stations/paul-01/public/site', { ...site, published: true }, head.token)).status, 200);
  assert.equal((await get('parishes/' + PA + '/stations/paul-01/public/site', null)).status, 200, 'public can read published site');
  assert.equal((await get('parishes/' + PA + '/stations/paul-01/public/draft', null)).status, 403, 'draft stays private');
  assert.equal((await patch('churchDirectory/' + PA + '/stations/paul-01', { websitePublished: true }, head.token)).status, 200);
  assert.equal((await patch('churchDirectory/' + PA + '/stations/paul-01', { name: 'Renamed' }, head.token)).status, 403);
  // parish site accepts a gallery
  assert.equal((await put('parishes/' + PA + '/public/draft', { displayName: 'x', gallery: [{ url: 'https://x.test/b.jpg', caption: '' }] }, priest.token)).status, 200);
});

test('members: join a station at registration; build a family tree', async () => {
  const u = await signUp('newmember@anne.test');
  const prof = { name: 'Grace Njeri', email: u.email, phone: '0700', role: 'parishioner', status: 'active', parishId: PA, dioceseId: 'd1', deanery: '', organization: "St. Anne's Parish", title: 'Parishioner', personId: u.uid };
  const person = { id: u.uid, accountUid: u.uid, memberNo: 'PAUL-1', status: 'Active', name: 'Grace Njeri', email: u.email, phone: '0700', gender: '', dob: '', familyId: '', sccId: '', outstation: "St. Paul's Station", role: 'Member', ministries: [], occupation: '', lastActivity: '2026-12-04', registeredOn: '2026-12-04', source: 'self-registration', history: [], _c: 1 };
  const bad = await batch([{ path: 'users/' + u.uid, data: prof, stamps: ['createdAt'] }, { path: 'parishes/' + PA + '/parishioners/' + u.uid, data: { ...person, stationId: 'no-such-station' } }], u.token);
  assert.equal(bad.status, 403, 'unknown station refused');
  const ok = await batch([{ path: 'users/' + u.uid, data: prof, stamps: ['createdAt'] }, { path: 'parishes/' + PA + '/parishioners/' + u.uid, data: { ...person, stationId: 'paul-01' } }], u.token);
  assert.equal(ok.status, 200, await ok.text());

  // start a family: create the family and link yourself in one batch
  const fid = 'fam_' + u.uid;
  const fam = await batch([{ path: 'parishes/' + PA + '/families/' + fid, data: { id: fid, name: 'Njeri Family', headUid: u.uid, status: 'Active', stationId: 'paul-01' } }, { path: 'parishes/' + PA + '/parishioners/' + u.uid, data: { familyId: fid }, mask: ['familyId'] }], u.token);
  assert.equal(fam.status, 200, await fam.text());
  const rel = { id: 'r1', name: 'Joseph Njeri', relation: 'Father', familyId: fid, addedBy: u.uid, accountUid: '', status: 'Relative', living: true, stationId: 'paul-01' };
  assert.equal((await create('parishes/' + PA + '/parishioners/r1', rel, u.token)).status, 200, 'adds a relative');
  assert.equal((await create('parishes/' + PA + '/parishioners/r2', { ...rel, id: 'r2', accountUid: member.uid }, u.token)).status, 403, 'cannot attach someone else\'s account');
  assert.equal((await create('parishes/' + PA + '/parishioners/r3', { ...rel, id: 'r3', familyId: 'fam_other' }, u.token)).status, 403, 'only into own family');
  assert.equal((await create('parishes/' + PA + '/parishioners/r4', { ...rel, id: 'r4', addedBy: other.uid }, u.token)).status, 403, 'addedBy is the author');
  assert.equal((await patch('parishes/' + PA + '/parishioners/r1', { dob: '1960-01-01', living: false }, u.token)).status, 200, 'edits own relative');
  assert.equal((await patch('parishes/' + PA + '/parishioners/r1', { accountUid: other.uid }, u.token)).status, 403, 'cannot attach an account');
  assert.equal((await get('parishes/' + PA + '/parishioners/r1', other.token)).status, 403, 'other members cannot see it');
  assert.equal((await patch('parishes/' + PA + '/parishioners/r1', { name: 'Hacked' }, other.token)).status, 403);
  assert.equal((await get('parishes/' + PA + '/parishioners/r1', head.token)).status, 200, 'the station head (Members: view) sees the station\'s families');
  assert.equal((await del('parishes/' + PA + '/parishioners/r1', other.token)).status, 403);
  assert.equal((await del('parishes/' + PA + '/parishioners/r1', u.token)).status, 200, 'removes own relative');
  assert.equal((await del('parishes/' + PA + '/parishioners/' + u.uid, u.token)).status, 403, 'cannot delete own member record');
});
