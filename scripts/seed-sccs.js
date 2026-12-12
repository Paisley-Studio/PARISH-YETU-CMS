#!/usr/bin/env node
/* PARISH YETU - load the stations and SCCs of Holy Family Chepchoina into a parish.
 *
 *   node scripts/seed-sccs.js --parish holy-family-chepchoina-parish-kitale [--main-station holy-01] [--dry-run]
 *   node scripts/seed-sccs.js --parish st-annes-catholic-parish-thika [--dry-run]
 *
 * --main-station <id>  put the "Main Station" SCCs on that existing station; without it they go to the
 *                      parish HQ (Main Church, no stationId).
 * Safe to run again: a station whose code already exists is reused, and an SCC whose name already exists
 * at the same station is skipped. Nothing is ever deleted or renamed.
 * Credentials: GOOGLE_APPLICATION_CREDENTIALS, or ./parish-key.json when present.
 */
const fs = require('fs'), path = require('path');
const admin = require('firebase-admin');
const key = path.join(__dirname, '..', 'parish-key.json');
admin.initializeApp(!process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(key) ? { credential: admin.credential.cert(require(key)) } : undefined);
const db = admin.firestore(), TS = admin.firestore.FieldValue.serverTimestamp;

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
const DRY = args.includes('--dry-run');
const PID = opt('parish'), MAIN = opt('main-station') || '';
if (!PID) { console.error('Missing --parish <parishId>'); process.exit(1); }

const MAIN_SCCS = ['St. Augustine', 'St. Lawrence', 'St. Pio', 'St. Cecilia', 'St. Anthony', 'St. Monica', 'St. Theresa', 'St. Peter', 'St. Mary', 'St. Joseph', 'St. Thomas'];
const STATIONS = [
  { code: 'DOMINI-01', name: 'St. Dominic - Suam', location: 'Suam', sccs: ['St. Francis'] },
  { code: 'JOHN-01', name: 'St. John - Laini Moja', location: 'Laini Moja', sccs: ['St. Elizabeth', 'St. Charles Lwanga', 'St. Andrew'] },
  { code: 'PAUL-01', name: 'St. Paul - Maliki', location: 'Maliki', sccs: ['St. Mark', 'St. Lucy'] },
  { code: 'MARTIN-01', name: 'St. Martin - Njoro', location: 'Njoro', sccs: ['St. Theresa', 'St. John', 'St. Peter', 'St. Anthony', 'St. Monica'] },
  { code: 'MARY-01', name: 'St. Mary - Nai', location: 'Nai', sccs: ['St. Francis', 'St. Michael', 'St. Clare', 'St. Mary Magdalene', 'St. John the Baptist', 'St. Cecilia', 'St. Thomas', 'St. Felister', 'St. Gabriel'] },
  { code: 'CHARLE-01', name: 'St. Charles Lwanga - Mwamba', location: 'Mwamba', sccs: ['St. Mary', 'St. Joseph', 'St. Kizito', 'St. Rita', 'St. Anne', 'St. Ignatius', 'Christ the King', 'St. Peter'] },
  { code: 'THERES-01', name: 'St. Theresa - Nabeki', location: 'Nabeki', sccs: ['St. Mary', 'St. Paul', 'St. Luke', 'St. Peter', 'St. John of the Cross', 'St. Stephen', 'St. Monica'] },
  { code: 'MONICA-01', name: 'St. Monica - Cheberem', location: 'Cheberem', sccs: ['St. Monica'] },
  { code: 'GEORGE-01', name: 'St. George - Kiptogot', location: 'Kiptogot', sccs: ['St. Theresa', 'St. Agnes', 'St. Charles Lwanga', 'St. Peter', 'Our Lady of Sorrows', 'St. Elizabeth', 'St. Augustine', 'St. Anne', 'St. Monica'] },
];
// Every functionality on, like the stations already set up at Chepchoina.
const MODULES = ['members', 'families', 'cwa', 'scc', 'catechesis', 'ministries', 'events', 'attendance', 'collections', 'expenses', 'budgets', 'communications', 'assets', 'sacraments', 'reports'];
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = s => slug(s).replace(/^(st|saint)-/, '');

(async () => {
  const pref = db.doc('parishes/' + PID), ps = await pref.get();
  if (!ps.exists) { console.error('Parish not found:', PID); process.exit(1); }
  const parish = ps.data();
  console.log((DRY ? '[dry run] ' : '') + parish.name + ' (' + PID + ')');
  const [stSnap, sccSnap] = await Promise.all([pref.collection('stations').get(), pref.collection('sccs').get()]);
  const stations = new Map(stSnap.docs.map(d => [d.id, { ...d.data(), id: d.id }]));
  const existing = sccSnap.docs.map(d => d.data());
  if (MAIN && !stations.has(MAIN)) { console.error('No station', MAIN, 'in this parish'); process.exit(1); }

  const b = db.batch(); let nSt = 0, nScc = 0, skipped = 0, n = 0;
  const addScc = (name, st) => {
    const sid = st ? st.id : '';
    if (existing.some(x => (x.stationId || '') === sid && norm(x.name) === norm(name))) { skipped++; return; }
    const id = 'scc-' + (sid || 'hq') + '-' + slug(name);
    const doc = { id, name, leader: '', meetingDay: 'Sunday', venue: st ? st.name : 'Main Church', attendance: 0, lastMeeting: '', reports: [], activity: '', source: 'seed-sccs', _c: Date.now() + n++, createdAt: TS(), updatedAt: TS() };
    if (sid) doc.stationId = sid;
    b.set(pref.collection('sccs').doc(id), doc); nScc++;
    console.log('   + SCC', name);
  };

  const main = MAIN ? stations.get(MAIN) : null;
  console.log(' ' + (main ? main.name : 'Main Church (HQ)'));
  MAIN_SCCS.forEach(s => addScc(s, main));
  for (const t of STATIONS) {
    const id = t.code.toLowerCase();
    let st = stations.get(id);
    if (!st) {
      st = { id, code: t.code, name: t.name, location: t.location, phone: parish.phone || '', email: '', description: '', status: 'active', modules: Object.fromEntries(MODULES.map(k => [k, true])), parishId: PID, createdBy: 'Data import', createdByUid: '', _c: Date.now() + n++ };
      b.set(pref.collection('stations').doc(id), { ...st, createdAt: TS(), updatedAt: TS() });
      b.set(db.doc('churchDirectory/' + PID + '/stations/' + id), { id, parishId: PID, name: st.name, code: st.code, location: st.location, status: 'active', updatedAt: TS() }, { merge: true });
      nSt++;
      console.log(' ' + st.name + '  [new station ' + t.code + ']');
    } else console.log(' ' + st.name);
    t.sccs.forEach(s => addScc(s, st));
  }
  if (nSt || nScc) {
    const aid = 'st_seed_' + Date.now().toString(36);
    b.set(pref.collection('auditLogs').doc(aid), { id: aid, user: 'Data import', action: 'Imported stations and SCCs', module: 'Stations', date: new Date().toISOString().slice(0, 16).replace('T', ' '), device: 'Admin script', ip: '—', before: '—', after: nSt + ' stations, ' + nScc + ' SCCs', reason: '—', _c: Date.now(), createdAt: TS() });
  }
  console.log('\n' + nSt + ' new stations, ' + nScc + ' new SCCs, ' + skipped + ' SCCs already there.');
  if (DRY) { console.log('Dry run: nothing written.'); return; }
  if (nSt || nScc) await b.commit();
  console.log('Saved.');
})().catch(e => { console.error(e); process.exit(1); });
