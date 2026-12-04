/* PARISH YETU Worker - optional Station Management (POST /api/stations, POST /api/account/change-password).
 *
 * A parish (the HQ) may optionally create stations: operational units under it. Station records,
 * positions and station-leader accounts are only ever written here, by trusted code:
 *
 *   parishes/{pid}/stations/{sid}                    station profile + enabled modules
 *   parishes/{pid}/stations/{sid}/positions/{posId}  a position: title, permissions, current holder
 *   users/{uid}  role 'station'                      the leader's profile: stationId, positionIds and
 *                                                    the effective permissions (perms) of their positions
 *
 * The caller's parish ALWAYS comes from their own live profile; a parishId in the request is ignored,
 * so nobody can create a station or an account under another parish. Writes use the service account
 * (bypassing Security Rules), so every check is explicit. Passwords are never stored or logged: an
 * initial / reset password is returned to the administrator once, in the response.
 */
import { getDoc, commit, setW, deleteW, setClaims, createAuthUser, deleteAuthUser, updateAuthUser, verifyPassword, queryEq, listDocs } from './firebase.js';
import { ApiError, claimsFor } from './provision.js';
import { normalizePhone, phoneAuthEmail, isPhoneAuthEmail, localPhone, passwordProblem, tempPassword } from './phone.js';

/* Module catalogue: key -> actions that make sense for it. Mirrors STATION_MODULES in js/core.js and the
 * module checks in firestore.rules. 'manage' is expanded here into every action of the module. */
export const MODULES = {
  members: ['view', 'create', 'edit', 'export'],
  families: ['view', 'create', 'edit', 'export'],
  cwa: ['view', 'create', 'edit', 'delete', 'export'],
  cma: ['view', 'create', 'edit', 'delete', 'export'],
  scc: ['view', 'create', 'edit', 'export'],
  catechesis: ['view', 'create', 'edit', 'delete', 'export'],
  ministries: ['view', 'create', 'edit', 'delete', 'export'],
  events: ['view', 'create', 'edit', 'delete', 'export'],
  attendance: ['view', 'create', 'edit', 'delete', 'export'],
  collections: ['view', 'create', 'edit', 'export'],
  expenses: ['view', 'create', 'edit', 'approve', 'export'],
  budgets: ['view', 'create', 'edit', 'export'],
  communications: ['view', 'create', 'edit', 'delete'],
  assets: ['view', 'create', 'edit', 'delete', 'export'],
  sacraments: ['view', 'create', 'edit'],
  reports: ['view', 'create', 'edit'],
  team: ['view', 'approve'],     // onboarding applications: see them, approve / reject / give positions
  website: ['view', 'edit'],     // the station's own public website
};
const STATION_STATUS = ['active', 'inactive', 'suspended'];
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const CODE = /^[A-Z0-9][A-Z0-9-]{1,11}$/;
const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;

const bad = (field, msg) => { throw new ApiError(400, 'invalid-argument', msg, field); };
const deny = msg => { throw new ApiError(403, 'permission-denied', msg); };
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const longText = (v, max) => String(v == null ? '' : v).replace(/\r\n/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const sPath = (pid, sid) => 'parishes/' + pid + '/stations/' + sid;
const pPath = (pid, sid, id) => sPath(pid, sid) + '/positions/' + id;

function audit(pid, me, action, after, before) {
  const id = 'st_' + Date.now().toString(36) + rnd(4);
  return setW('parishes/' + pid + '/auditLogs/' + id, { id, user: me.name || '', action, module: 'Stations', date: stamp(), device: 'Station management', ip: '—', before: String(before || '—').slice(0, 300), after: String(after || '—').slice(0, 600), reason: '—', _c: Date.now() }, { stamps: ['createdAt'] });
}

/* ---------- validation ---------- */
function modulesOf(m) {
  const out = {};
  Object.keys(MODULES).forEach(k => { out[k] = !!(m && m[k] === true); });
  return out;
}
export function permissionsOf(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  Object.keys(p).forEach(k => {
    if (!MODULES[k] || !Array.isArray(p[k])) return;
    const acts = p[k].includes('manage') ? MODULES[k].slice() : MODULES[k].filter(a => p[k].includes(a));
    if (acts.length && !acts.includes('view')) acts.unshift('view'); // every action needs to see the records
    if (acts.length) out[k] = acts;
  });
  return out;
}
function stationFields(b, creating) {
  const o = {
    name: clean(b.name, 120), location: clean(b.location, 200), description: longText(b.description, 1000),
    phone: clean(b.phone, 24), email: clean(b.email, 160).toLowerCase(),
    status: STATION_STATUS.includes(b.status) ? b.status : 'active', modules: modulesOf(b.modules),
  };
  if (o.name.length < 3) bad('name', 'Enter the station name.');
  if (o.phone && !normalizePhone(o.phone) && !/^\+?[0-9 ()-]{7,20}$/.test(o.phone)) bad('phone', 'Enter a valid contact telephone.');
  if (o.email && !EMAIL.test(o.email)) bad('email', 'Enter a valid contact email or leave it empty.');
  if (creating) {
    o.code = clean(b.code, 12).toUpperCase();
    if (!CODE.test(o.code)) bad('code', 'The station code must be 2-12 letters, digits or dashes (e.g. STP-01).');
  }
  return o;
}

/* ---------- caller ---------- */
async function parishAdmin(env, user) {
  if (user.impersonatedBy) deny('Station accounts cannot be managed during a support session.');
  const me = await getDoc(env, 'users/' + user.sub);
  if (!me || me.status !== 'active' || !['priest', 'admin'].includes(me.role)) deny('Only the parish priest or parish administrator can manage stations.');
  const pid = String(me.parishId || '');
  if (!ID.test(pid)) deny('No parish is assigned to your account.');
  const parish = await getDoc(env, 'parishes/' + pid);
  if (!parish || (parish.status || 'active') !== 'active') deny('This parish is not active.');
  return { me, pid, parish };
}
async function loadStation(env, pid, sid) {
  if (!ID.test(String(sid || ''))) bad('stationId', 'Choose a station.');
  const s = await getDoc(env, sPath(pid, sid));
  if (!s) throw new ApiError(404, 'not-found', 'That station does not exist in your parish.');
  return { ...s, id: sid };
}
async function loadLeader(env, pid, uid) {
  if (!ID.test(String(uid || ''))) bad('uid', 'Choose a station leader.');
  const u = await getDoc(env, 'users/' + uid);
  if (!u || u.role !== 'station' || u.parishId !== pid) throw new ApiError(404, 'not-found', 'That station leader does not belong to your parish.');
  return { ...u, id: uid };
}
async function loadPositions(env, pid, sid, ids) {
  const out = [];
  for (const id of ids) {
    if (!ID.test(String(id))) bad('positionIds', 'Unknown position.');
    const p = await getDoc(env, pPath(pid, sid, id));
    if (!p) bad('positionIds', 'A selected position does not exist at this station.');
    out.push({ ...p, id });
  }
  return out;
}

/* Effective permissions = union of the ACTIVE positions this person holds at their station. */
function effective(positions, uid) {
  const perms = {};
  positions.filter(p => p.holderUid === uid && (p.status || 'active') === 'active').forEach(p => {
    Object.entries(permissionsOf(p.permissions)).forEach(([k, acts]) => { perms[k] = [...new Set([...(perms[k] || []), ...acts])]; });
  });
  return perms;
}
/* Profile patch for a leader after their positions changed. `positions` are the final states. */
function leaderPatch(uid, positions) {
  const mine = positions.filter(p => p.holderUid === uid);
  return {
    positionIds: mine.map(p => p.id),
    title: mine.filter(p => (p.status || 'active') === 'active').map(p => p.title).join(', ').slice(0, 160) || 'Station Leader (no active position)',
    perms: effective(mine, uid),
  };
}
async function positionsOfLeader(env, pid, leader) {
  return leader.stationId ? (await Promise.all((leader.positionIds || []).map(id => getDoc(env, pPath(pid, leader.stationId, id)).then(p => p && { ...p, id })))).filter(Boolean) : [];
}

function initialPassword(b, e164) {
  const mode = ['phone', 'custom', 'generate'].includes(b.passwordMode) ? b.passwordMode : 'phone';
  if (mode === 'phone') return localPhone(e164);
  if (mode === 'generate') return tempPassword();
  const pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 128) bad('password', 'A temporary password must be 8-128 characters.');
  return pw;
}

/* Public station directory (churchDirectory/{pid}/stations/{sid}): only what a visitor or a new member
 * needs to pick their station and open its website. Never contacts, leaders or the onboarding key. */
function dirW(pid, s) {
  return setW('churchDirectory/' + pid + '/stations/' + s.id, { id: s.id, parishId: pid, name: s.name || '', code: s.code || '', location: s.location || '', status: s.status || 'active' }, { merge: true, stamps: ['updatedAt'] });
}

/* ---------- actions ---------- */
const A = {};

/* Re-publishes the public directory entry of every station (stations created before it existed). */
A['station.syncDirectory'] = async (env, c) => {
  const list = await queryStations(env, c.pid);
  if (list.length) await commit(env, list.map(s => dirW(c.pid, s)));
  return { ok: true, count: list.length };
};
async function queryStations(env, pid) {
  const out = [];
  let token = '';
  for (let i = 0; i < 10; i++) {
    const r = await listDocs(env, sPath(pid, '').replace(/\/$/, ''), token);
    out.push(...r.docs);
    if (!r.next) break;
    token = r.next;
  }
  return out;
}

/* The station onboarding link: /join-station?p={parish}&s={station}&k={key}. The key lives only on the
 * station document (staff and that station's leaders can read it). Rotating it disables old links. */
A['station.joinLink'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId || c.stationOnly);
  if (c.stationOnly && s.id !== c.stationOnly) deny('You can only share the link of your own station.');
  let key = String(s.joinKey || '');
  if (!key || b.rotate === true) {
    key = rnd(24);
    await commit(env, [setW(sPath(c.pid, s.id), { joinKey: key, joinOpen: true }, { merge: true, stamps: ['updatedAt'] }), audit(c.pid, c.me, (s.joinKey ? 'Renewed' : 'Created') + ' the onboarding link of ' + s.name, s.joinKey ? 'old link disabled' : '')]);
  }
  return { ok: true, key, parishId: c.pid, stationId: s.id };
};

/* Pending applications (role station, status pending) of one station or of the whole parish. */
A['join.list'] = async (env, c, b) => {
  const sid = c.stationOnly || String(b.stationId || '');
  const all = await queryEq(env, 'users', 'parishId', c.pid, 1000);
  // Station heads cannot read other people's positions through the rules; give them their station's list.
  const positions = sid ? (await listDocs(env, sPath(c.pid, sid) + '/positions', '')).docs.map(p => ({ id: p.id, title: p.title || '', status: p.status || 'active', holderUid: p.holderUid || '', holderName: p.holderName || '' })) : [];
  return { ok: true, positions, applicants: all.filter(u => u.role === 'station' && ['pending', 'rejected'].includes(u.status) && (!sid || u.stationId === sid))
    .map(u => ({ id: u.id, name: u.name, firstName: u.firstName || '', lastName: u.lastName || '', loginPhone: u.loginPhone || '', email: u.email || '', stationId: u.stationId, stationName: u.stationName || '', status: u.status, requestedPositionId: u.requestedPositionId || '', requestedPositionTitle: u.requestedPositionTitle || '', appliedAt: u.appliedAt || '', rejectReason: u.rejectReason || '' })) };
};

/* Approve an application: activate the account and (optionally) give it positions at its station. */
A['join.approve'] = async (env, c, b) => {
  const L = await loadLeader(env, c.pid, b.uid);
  if (!['pending', 'rejected'].includes(L.status)) bad('uid', L.name + ' is not waiting for approval.');
  if (c.stationOnly && L.stationId !== c.stationOnly) deny('This applicant belongs to another station.');
  const s = await loadStation(env, c.pid, L.stationId);
  const ids = [...new Set((Array.isArray(b.positionIds) ? b.positionIds : []).map(String))];
  const wanted = await loadPositions(env, c.pid, s.id, ids);
  const taken = wanted.find(p => p.holderUid && p.holderUid !== L.id);
  if (taken) bad('positionIds', taken.title + ' is held by ' + (taken.holderName || 'someone else') + '. Vacate it first or choose another position.');
  const final = wanted.map(p => ({ ...p, holderUid: L.id, holderName: L.name }));
  const writes = final.map(p => setW(pPath(c.pid, s.id, p.id), { holderUid: L.id, holderName: L.name }, { merge: true, stamps: ['updatedAt'] }));
  writes.push(setW('users/' + L.id, { status: 'active', rejectReason: '', approvedBy: c.uid, approvedByName: c.me.name || '', ...leaderPatch(L.id, final) }, { merge: true, stamps: ['updatedAt', 'approvedAt'] }));
  writes.push(audit(c.pid, c.me, 'Approved ' + L.name + ' at ' + s.name, final.map(p => p.title).join(', ') || 'no position yet', L.status));
  await commit(env, writes);
  await updateAuthUser(env, L.id, { disableUser: false }).catch(() => {});
  await setClaims(env, L.id, { ...claimsFor({ ...L, status: 'active' }), stationId: s.id }).catch(() => {});
  return { ok: true };
};

A['join.reject'] = async (env, c, b) => {
  const L = await loadLeader(env, c.pid, b.uid);
  if (L.status !== 'pending') bad('uid', L.name + ' is not waiting for approval.');
  if (c.stationOnly && L.stationId !== c.stationOnly) deny('This applicant belongs to another station.');
  const reason = clean(b.reason, 300);
  await commit(env, [setW('users/' + L.id, { status: 'rejected', rejectReason: reason }, { merge: true, stamps: ['updatedAt'] }), audit(c.pid, c.me, 'Declined the application of ' + L.name, reason || '—', 'pending')]);
  await updateAuthUser(env, L.id, { disableUser: true, validSince: Math.floor(Date.now() / 1000) }).catch(() => {});
  return { ok: true };
};

A['station.create'] = async (env, c, b) => {
  const f = stationFields(b, true);
  const sid = f.code.toLowerCase();
  const doc = { id: sid, ...f, parishId: c.pid, createdBy: c.me.name || '', createdByUid: c.uid, _c: Date.now() };
  const res = await commit(env, [setW(sPath(c.pid, sid), doc, { mustNotExist: true, stamps: ['createdAt', 'updatedAt'] }), dirW(c.pid, doc), audit(c.pid, c.me, 'Created station ' + f.name, f.code)]);
  if (!res.ok) bad('code', 'The station code ' + f.code + ' is already used in your parish. Choose another.');
  return { ok: true, station: doc };
};

A['station.update'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId);
  const f = stationFields({ ...s, ...b, modules: b.modules || s.modules }, false);
  const off = Object.keys(f.modules).filter(k => s.modules && s.modules[k] && !f.modules[k]);
  const on = Object.keys(f.modules).filter(k => f.modules[k] && !(s.modules && s.modules[k]));
  const note = [on.length ? 'enabled ' + on.join(', ') : '', off.length ? 'disabled ' + off.join(', ') : '', s.status !== f.status ? 'status ' + f.status : ''].filter(Boolean).join('; ');
  // Disabling a module only hides it: historical records stay where they are.
  await commit(env, [setW(sPath(c.pid, s.id), f, { merge: true, stamps: ['updatedAt'] }), dirW(c.pid, { ...s, ...f }), audit(c.pid, c.me, 'Updated station ' + f.name, note || 'details', s.status)]);
  return { ok: true, station: { ...s, ...f } };
};

A['position.save'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId);
  const title = clean(b.title, 80);
  if (title.length < 2) bad('title', 'Give the position a title.');
  const fields = { title, template: clean(b.template, 60), description: longText(b.description, 1000), permissions: permissionsOf(b.permissions), status: b.status === 'inactive' ? 'inactive' : 'active' };
  let id = String(b.positionId || ''), prev = null;
  if (id) { prev = (await loadPositions(env, c.pid, s.id, [id]))[0]; }
  else id = 'pos_' + Date.now().toString(36) + rnd(4);
  const writes = [setW(pPath(c.pid, s.id, id), prev ? fields : { id, stationId: s.id, ...fields, holderUid: '', holderName: '', _c: Date.now() }, { merge: !!prev, stamps: prev ? ['updatedAt'] : ['createdAt', 'updatedAt'] })];
  if (prev && prev.holderUid) {
    const leader = await loadLeader(env, c.pid, prev.holderUid).catch(() => null);
    if (leader) {
      const mine = (await positionsOfLeader(env, c.pid, leader)).map(p => p.id === id ? { ...p, ...fields } : p);
      writes.push(setW('users/' + leader.id, leaderPatch(leader.id, mine), { merge: true, stamps: ['updatedAt'] }));
    }
  }
  writes.push(audit(c.pid, c.me, (prev ? 'Updated' : 'Created') + ' position ' + title + ' at ' + s.name, Object.entries(fields.permissions).map(([k, v]) => k + ':' + v.join('/')).join(' ') || 'no permissions', prev ? Object.keys(prev.permissions || {}).join(',') : ''));
  await commit(env, writes);
  return { ok: true, positionId: id };
};

A['position.delete'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId);
  const p = (await loadPositions(env, c.pid, s.id, [String(b.positionId || '')]))[0];
  const writes = [deleteW(pPath(c.pid, s.id, p.id)), audit(c.pid, c.me, 'Deleted position ' + p.title + ' at ' + s.name, '—', p.holderName || 'vacant')];
  if (p.holderUid) {
    const leader = await loadLeader(env, c.pid, p.holderUid).catch(() => null);
    if (leader) writes.push(setW('users/' + leader.id, leaderPatch(leader.id, (await positionsOfLeader(env, c.pid, leader)).filter(x => x.id !== p.id)), { merge: true, stamps: ['updatedAt'] }));
  }
  await commit(env, writes);
  return { ok: true };
}

/* ---------- any signed-in user: keep the current (temporary / phone-number) password ----------
 * Clears mustChangePassword without touching the password, so a station leader can start working
 * straight away and change the password later from My Account. The caller is already signed in
 * with that password (the ID token proves it), so nothing else needs checking. */
export async function keepPassword(env, user) {
  if (user.impersonatedBy) deny('This cannot be done during a support session.');
  const me = await getDoc(env, 'users/' + user.sub);
  if (!me || me.status !== 'active') deny('This account is not active.');
  if (me.mustChangePassword !== true) return { ok: true };
  const writes = [setW('users/' + user.sub, { mustChangePassword: false }, { merge: true, stamps: ['updatedAt'] })];
  if (me.parishId && ID.test(me.parishId)) writes.push(audit(me.parishId, me, 'Kept the initial password', 'can be changed later in My Account'));
  await commit(env, writes);
  return { ok: true };
};

/* Give a position to a leader of the same station, or vacate it (uid ''). The previous holder loses it. */
A['position.assign'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId);
  const p = (await loadPositions(env, c.pid, s.id, [String(b.positionId || '')]))[0];
  const uid = String(b.uid || '');
  const writes = [];
  const next = uid ? await loadLeader(env, c.pid, uid) : null;
  if (next && next.stationId !== s.id) bad('uid', next.name + ' belongs to another station. Change their station first.');
  if (p.holderUid && p.holderUid !== uid) {
    const old = await loadLeader(env, c.pid, p.holderUid).catch(() => null);
    if (old) writes.push(setW('users/' + old.id, leaderPatch(old.id, (await positionsOfLeader(env, c.pid, old)).filter(x => x.id !== p.id)), { merge: true, stamps: ['updatedAt'] }));
  }
  writes.push(setW(pPath(c.pid, s.id, p.id), { holderUid: uid, holderName: next ? next.name : '' }, { merge: true, stamps: ['updatedAt'] }));
  if (next) {
    const mine = (await positionsOfLeader(env, c.pid, next)).filter(x => x.id !== p.id).concat([{ ...p, holderUid: uid }]);
    writes.push(setW('users/' + next.id, leaderPatch(next.id, mine), { merge: true, stamps: ['updatedAt'] }));
  }
  writes.push(audit(c.pid, c.me, (next ? 'Assigned position ' : 'Vacated position ') + p.title + ' at ' + s.name, next ? next.name : 'vacant', p.holderName || 'vacant'));
  await commit(env, writes);
  return { ok: true };
};

/* Create a station leader's login account (phone identifier) and give them positions. */
A['leader.create'] = async (env, c, b) => {
  const s = await loadStation(env, c.pid, b.stationId);
  const name = clean(b.name, 120);
  if (name.length < 3) bad('name', 'Enter the full name.');
  const phone = normalizePhone(b.phone);
  if (!phone) bad('phone', 'Enter a valid Kenyan mobile number, e.g. 0712345678 or +254712345678.');
  const email = clean(b.email, 160).toLowerCase();
  if (email && !EMAIL.test(email)) bad('email', 'Enter a valid email address or leave it empty.');
  const ids = [...new Set((Array.isArray(b.positionIds) ? b.positionIds : []).map(String))];
  const positions = await loadPositions(env, c.pid, s.id, ids);
  const held = positions.find(p => p.holderUid);
  if (held) bad('positionIds', held.title + ' is already held by ' + (held.holderName || 'someone') + '. Vacate or reassign it first.');
  const status = b.status === 'suspended' ? 'suspended' : 'active';
  const password = initialPassword(b, phone);

  let uid;
  try { uid = await createAuthUser(env, { email: phoneAuthEmail(phone), password, displayName: name }); }
  catch (e) {
    if (e.authCode === 'EMAIL_EXISTS') throw new ApiError(409, 'already-exists', 'The phone number ' + localPhone(phone) + ' already has a PARISH YETU account.', 'phone');
    if (/WEAK_PASSWORD/.test(e.authCode || '')) bad('password', 'That password is too weak.');
    throw e;
  }
  try {
    const passwordSetAt = await updateAuthUser(env, uid, { disableUser: status !== 'active' });
    const final = positions.map(p => ({ ...p, holderUid: uid, holderName: name }));
    const profile = {
      name, email, phone, loginPhone: localPhone(phone), role: 'station', status, parishId: c.pid, dioceseId: c.parish.dioceseId || '', deanery: c.parish.deanery || '',
      organization: c.parish.name || '', stationId: s.id, stationName: s.name, personId: uid, sccId: '', mustChangePassword: true, passwordSetAt,
      createdBy: c.uid, ...leaderPatch(uid, final),
    };
    const writes = [setW('users/' + uid, profile, { mustNotExist: true, stamps: ['createdAt', 'updatedAt'] })];
    final.forEach(p => writes.push(setW(pPath(c.pid, s.id, p.id), { holderUid: uid, holderName: name }, { merge: true, stamps: ['updatedAt'] })));
    writes.push(audit(c.pid, c.me, 'Created station leader account for ' + name + ' at ' + s.name, profile.title));
    const res = await commit(env, writes);
    if (!res.ok) throw new Error('The account could not be saved.');
  } catch (e) {
    await deleteAuthUser(env, uid);
    throw e;
  }
  await setClaims(env, uid, { ...claimsFor({ role: 'station', status, parishId: c.pid, dioceseId: c.parish.dioceseId || '', organization: c.parish.name || '' }), stationId: s.id }).catch(() => {});
  return { ok: true, uid, loginId: localPhone(phone), password, mustChangePassword: true };
};

/* Change a leader's name / contact email / station / positions. */
A['leader.update'] = async (env, c, b) => {
  const L = await loadLeader(env, c.pid, b.uid);
  const name = b.name != null ? clean(b.name, 120) : L.name;
  if (name.length < 3) bad('name', 'Enter the full name.');
  const email = b.email != null ? clean(b.email, 160).toLowerCase() : (L.email || '');
  if (email && !EMAIL.test(email)) bad('email', 'Enter a valid email address or leave it empty.');
  const s = await loadStation(env, c.pid, b.stationId || L.stationId);
  const moved = s.id !== L.stationId;
  const ids = [...new Set((Array.isArray(b.positionIds) ? b.positionIds : (moved ? [] : L.positionIds || [])).map(String))];
  const wanted = await loadPositions(env, c.pid, s.id, ids);
  const taken = wanted.find(p => p.holderUid && p.holderUid !== L.id);
  if (taken) bad('positionIds', taken.title + ' is held by ' + (taken.holderName || 'someone else') + '. Vacate or reassign it first.');
  const writes = [];
  for (const p of await positionsOfLeader(env, c.pid, L)) {
    if (moved || !ids.includes(p.id)) writes.push(setW(pPath(c.pid, L.stationId, p.id), { holderUid: '', holderName: '' }, { merge: true, stamps: ['updatedAt'] }));
  }
  const final = wanted.map(p => ({ ...p, holderUid: L.id, holderName: name }));
  final.forEach(p => writes.push(setW(pPath(c.pid, s.id, p.id), { holderUid: L.id, holderName: name }, { merge: true, stamps: ['updatedAt'] })));
  writes.push(setW('users/' + L.id, { name, email, stationId: s.id, stationName: s.name, ...leaderPatch(L.id, final) }, { merge: true, stamps: ['updatedAt'] }));
  writes.push(audit(c.pid, c.me, 'Updated station leader ' + name, s.name + ': ' + (final.map(p => p.title).join(', ') || 'no positions'), (L.stationName || L.stationId) + ': ' + (L.title || '')));
  await commit(env, writes);
  if (name !== L.name) await updateAuthUser(env, L.id, { displayName: name }).catch(() => {});
  if (moved) await setClaims(env, L.id, { ...claimsFor({ ...L, status: L.status }), stationId: s.id }).catch(() => {});
  return { ok: true };
};

/* Suspend (revokes every session at once) or reactivate a leader. */
A['leader.status'] = async (env, c, b) => {
  const L = await loadLeader(env, c.pid, b.uid);
  const status = b.status === 'active' ? 'active' : 'suspended';
  await commit(env, [setW('users/' + L.id, { status }, { merge: true, stamps: ['updatedAt'] }), audit(c.pid, c.me, (status === 'active' ? 'Reactivated' : 'Suspended') + ' station leader ' + L.name, status, L.status)]);
  await updateAuthUser(env, L.id, { disableUser: status !== 'active', ...(status !== 'active' ? { validSince: Math.floor(Date.now() / 1000) } : {}) });
  await setClaims(env, L.id, { ...claimsFor({ ...L, status }), stationId: L.stationId }).catch(() => {});
  return { ok: true, status };
};

/* Administrator-assisted reset: a new temporary password, shown once; must be changed at next sign-in. */
A['leader.resetPassword'] = async (env, c, b) => {
  const L = await loadLeader(env, c.pid, b.uid);
  const password = initialPassword({ passwordMode: b.passwordMode || 'generate', password: b.password }, L.phone);
  const passwordSetAt = await updateAuthUser(env, L.id, { password, validSince: Math.floor(Date.now() / 1000) });
  await commit(env, [setW('users/' + L.id, { mustChangePassword: true, passwordSetAt }, { merge: true, stamps: ['updatedAt'] }), audit(c.pid, c.me, 'Reset the password of station leader ' + L.name, 'temporary password issued')]);
  return { ok: true, loginId: L.loginPhone || localPhone(L.phone), password, mustChangePassword: true };
};

const TEAM_ACTIONS = ['join.list', 'join.approve', 'join.reject', 'station.joinLink'];
/* A station leader whose positions grant "Station team & onboarding: approve" at an active station. */
async function stationHead(env, user) {
  if (user.impersonatedBy) deny('Not available during a support session.');
  const me = await getDoc(env, 'users/' + user.sub);
  if (!me || me.status !== 'active' || me.role !== 'station' || me.mustChangePassword === true) return null;
  const pid = String(me.parishId || ''), sid = String(me.stationId || '');
  if (!ID.test(pid) || !ID.test(sid)) return null;
  const [parish, st] = await Promise.all([getDoc(env, 'parishes/' + pid), getDoc(env, sPath(pid, sid))]);
  if (!parish || (parish.status || 'active') !== 'active' || !st || st.status !== 'active' || !(st.modules && st.modules.team)) return null;
  if (!((me.perms || {}).team || []).includes('approve')) return null;
  return { me, pid, parish, stationOnly: sid };
}

export async function stationsApi(env, user, body) {
  const action = String((body && body.action) || '');
  const fn = A[action];
  if (!fn) bad('action', 'Unknown station action.');
  let c = null;
  if (TEAM_ACTIONS.includes(action)) {
    const me = await getDoc(env, 'users/' + user.sub);
    if (me && me.role === 'station') {
      c = await stationHead(env, user);
      if (!c) deny('Only the parish office or a station head with the "Station team & onboarding" permission can do this.');
    }
  }
  if (!c) c = await parishAdmin(env, user);
  c.uid = user.sub;
  return fn(env, c, body || {});
}

/* ---------- PUBLIC: the station onboarding link ---------- */
async function joinTarget(env, b) {
  const pid = String(b.p || ''), sid = String(b.s || ''), key = String(b.k || '');
  if (!ID.test(pid) || !ID.test(sid) || !/^[a-z0-9]{16,40}$/.test(key)) throw new ApiError(404, 'bad-link', 'This onboarding link is not valid. Ask your station head or parish office for a new one.');
  const [parish, st] = await Promise.all([getDoc(env, 'parishes/' + pid), getDoc(env, sPath(pid, sid))]);
  if (!parish || !st || !st.joinKey || st.joinKey !== key || st.joinOpen === false) throw new ApiError(404, 'bad-link', 'This onboarding link is no longer valid. Ask your station head or parish office for the current link.');
  if ((parish.status || 'active') !== 'active') throw new ApiError(403, 'closed', 'This parish is not accepting new accounts at the moment.');
  if (st.status !== 'active') throw new ApiError(403, 'closed', st.name + ' is not accepting new accounts at the moment.');
  return { pid, sid, parish, st };
}
async function stationPositions(env, pid, sid) {
  const r = await listDocs(env, sPath(pid, sid) + '/positions', '');
  return r.docs.filter(p => (p.status || 'active') === 'active');
}
export async function joinInfo(env, b) {
  const t = await joinTarget(env, b || {});
  const pos = await stationPositions(env, t.pid, t.sid);
  return { ok: true, parish: { name: t.parish.name || '', diocese: t.parish.dioceseName || t.parish.diocese || '' },
    station: { name: t.st.name || '', location: t.st.location || '', code: t.st.code || '' },
    positions: pos.map(p => ({ id: p.id, title: p.title || '', description: String(p.description || '').slice(0, 200), vacant: !p.holderUid })).sort((a, b2) => a.title.localeCompare(b2.title)) };
}
const NAME = /^[\p{L}][\p{L}' .-]{0,59}$/u;
export async function joinApply(env, b) {
  b = b || {};
  const t = await joinTarget(env, b);
  const first = clean(b.firstName, 60), last = clean(b.lastName, 60);
  if (!NAME.test(first)) bad('firstName', 'Enter your first name (letters only).');
  if (!NAME.test(last)) bad('lastName', 'Enter your last name (letters only).');
  const name = first + ' ' + last;
  const phone = normalizePhone(b.phone);
  if (!phone) bad('phone', 'Enter a valid Kenyan mobile number, e.g. 0712345678 or +254712345678.');
  const email = clean(b.email, 160).toLowerCase();
  if (email && !EMAIL.test(email)) bad('email', 'Enter a valid email address or leave it empty.');
  const password = String(b.password || '');
  const problem = passwordProblem(password, phone);
  if (problem) bad('password', problem);
  let pos = null;
  if (b.positionId) {
    pos = (await stationPositions(env, t.pid, t.sid)).find(p => p.id === String(b.positionId));
    if (!pos) bad('positionId', 'That role is no longer available. Choose another or leave it for the station head to assign.');
  }
  let uid;
  try { uid = await createAuthUser(env, { email: phoneAuthEmail(phone), password, displayName: name }); }
  catch (e) {
    if (e.authCode === 'EMAIL_EXISTS') throw new ApiError(409, 'already-exists', 'The phone number ' + localPhone(phone) + ' already has a PARISH YETU account or an application waiting for approval. Sign in with it, or ask your station head.', 'phone');
    if (/WEAK_PASSWORD/.test(e.authCode || '')) bad('password', 'That password is too weak.');
    throw e;
  }
  try {
    const profile = {
      name, firstName: first, lastName: last, email, phone, loginPhone: localPhone(phone), role: 'station', status: 'pending',
      parishId: t.pid, dioceseId: t.parish.dioceseId || '', deanery: t.parish.deanery || '', organization: t.parish.name || '',
      stationId: t.sid, stationName: t.st.name || '', personId: uid, sccId: '', mustChangePassword: false,
      positionIds: [], perms: {}, title: 'Applicant' + (pos ? ' · ' + pos.title : ''),
      requestedPositionId: pos ? pos.id : '', requestedPositionTitle: pos ? pos.title : '', source: 'onboarding-link',
    };
    const nid = 'join_' + uid;
    const res = await commit(env, [
      setW('users/' + uid, profile, { mustNotExist: true, stamps: ['createdAt', 'updatedAt', 'appliedAt'] }),
      setW('parishes/' + t.pid + '/notifications/' + nid, { id: nid, type: 'station-join', audience: 'admins', read: false, date: new Date().toISOString().slice(0, 10), text: name + ' applied to join ' + (t.st.name || 'a station') + (pos ? ' as ' + pos.title : ''), link: '/stations#Station Leadership', _c: Date.now() }, { stamps: ['createdAt'] }),
      audit(t.pid, { name }, 'Onboarding application for ' + (t.st.name || t.sid), (pos ? pos.title : 'no role chosen') + ' · ' + localPhone(phone)),
    ]);
    if (!res.ok) throw new Error('The application could not be saved.');
  } catch (e) { await deleteAuthUser(env, uid); throw e; }
  return { ok: true, loginId: localPhone(phone), name, station: t.st.name || '', parish: t.parish.name || '' };
}

/* Who may upload website images, and where: the parish office for the parish site and any station site;
 * a station leader with "Station website: edit" only for their own station. */
export async function websiteUploadScope(env, user, body) {
  const me = await getDoc(env, 'users/' + user.sub);
  if (!me || me.status !== 'active') deny('Account not active.');
  const wantStation = String((body && body.stationId) || '');
  if (wantStation && !ID.test(wantStation)) bad('stationId', 'Unknown station.');
  if (me.role === 'super') {
    const pid = String((body && body.parishId) || '');
    if (!ID.test(pid)) bad('parishId', 'Choose a parish.');
    return { parishId: pid, stationId: wantStation };
  }
  const pid = String(me.parishId || '');
  if (!ID.test(pid)) deny('No parish assigned.');
  const parish = await getDoc(env, 'parishes/' + pid);
  if (!parish || (parish.status || 'active') !== 'active') deny('This parish is not active.');
  if (['priest', 'admin'].includes(me.role)) {
    if (wantStation && !(await getDoc(env, sPath(pid, wantStation)))) bad('stationId', 'That station does not exist in your parish.');
    return { parishId: pid, stationId: wantStation };
  }
  if (me.role === 'station' && me.mustChangePassword !== true) {
    const sid = String(me.stationId || '');
    const st = ID.test(sid) ? await getDoc(env, sPath(pid, sid)) : null;
    if (st && st.status === 'active' && st.modules && st.modules.website && ((me.perms || {}).website || []).includes('edit')) return { parishId: pid, stationId: sid };
  }
  deny('Only the parish priest, the parish administrator or a station website editor can upload website images.');
}

/* ---------- any signed-in user: change own password ----------
 * Requires the current password (checked with Firebase), enforces the password policy server-side,
 * revokes the person's other sessions and clears mustChangePassword. The browser then signs in again. */
export async function changePassword(env, user, body) {
  if (user.impersonatedBy) deny('Passwords cannot be changed during a support session.');
  const me = await getDoc(env, 'users/' + user.sub);
  if (!me || me.status !== 'active') deny('This account is not active.');
  const email = String(user.email || '');
  if (!email) bad('currentPassword', 'This account does not use a password.');
  const current = String((body && body.currentPassword) || ''), next = String((body && body.newPassword) || '');
  if (!current) bad('currentPassword', 'Enter your current password.');
  const problem = passwordProblem(next, me.role === 'station' || isPhoneAuthEmail(email) ? me.phone : '');
  if (problem) bad('newPassword', problem);
  if (next === current) bad('newPassword', 'Choose a password different from the current one.');
  if (!(await verifyPassword(env, email, current))) throw new ApiError(403, 'wrong-password', 'Your current password is not correct.', 'currentPassword');
  const passwordSetAt = await updateAuthUser(env, user.sub, { password: next, validSince: Math.floor(Date.now() / 1000) });
  const writes = [setW('users/' + user.sub, { mustChangePassword: false, passwordSetAt }, { merge: true, stamps: ['updatedAt'] })];
  if (me.parishId && ID.test(me.parishId)) writes.push(audit(me.parishId, me, 'Changed own password', '—'));
  await commit(env, writes);
  return { ok: true };
}
