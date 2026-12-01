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
import { getDoc, commit, setW, deleteW, setClaims, createAuthUser, deleteAuthUser, updateAuthUser, verifyPassword } from './firebase.js';
import { ApiError, claimsFor } from './provision.js';
import { normalizePhone, phoneAuthEmail, isPhoneAuthEmail, localPhone, passwordProblem, tempPassword } from './phone.js';

/* Module catalogue: key -> actions that make sense for it. Mirrors STATION_MODULES in js/core.js and the
 * module checks in firestore.rules. 'manage' is expanded here into every action of the module. */
export const MODULES = {
  members: ['view', 'create', 'edit', 'export'],
  families: ['view', 'create', 'edit', 'export'],
  cwa: ['view', 'create', 'edit', 'delete', 'export'],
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

/* ---------- actions ---------- */
const A = {};

A['station.create'] = async (env, c, b) => {
  const f = stationFields(b, true);
  const sid = f.code.toLowerCase();
  const doc = { id: sid, ...f, parishId: c.pid, createdBy: c.me.name || '', createdByUid: c.uid, _c: Date.now() };
  const res = await commit(env, [setW(sPath(c.pid, sid), doc, { mustNotExist: true, stamps: ['createdAt', 'updatedAt'] }), audit(c.pid, c.me, 'Created station ' + f.name, f.code)]);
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
  await commit(env, [setW(sPath(c.pid, s.id), f, { merge: true, stamps: ['updatedAt'] }), audit(c.pid, c.me, 'Updated station ' + f.name, note || 'details', s.status)]);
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

export async function stationsApi(env, user, body) {
  const fn = A[String((body && body.action) || '')];
  if (!fn) bad('action', 'Unknown station action.');
  const c = await parishAdmin(env, user);
  c.uid = user.sub;
  return fn(env, c, body || {});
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
