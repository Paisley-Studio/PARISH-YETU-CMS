/* ===== PARISH YETU · Family tree =====
 * A member (parish or station) builds their own family tree: father, mother, spouse, children, siblings,
 * grandparents, aunts, uncles, cousins, in-laws ... Relatives are ordinary member records in the member's
 * family (parishes/{pid}/parishioners, familyId = the member's family, accountUid = '', addedBy = the member),
 * so the parish office sees the same family in Families. Security Rules: a member creates relatives only in
 * their own family and edits / removes only the relatives they added.
 *
 * FamilyTree.mount(host, { me, editable })   me = the member's own parishioner record
 */
(function () {
  'use strict';
  /* relation -> generation (relative to the member), default gender, side ordering weight */
  const REL = {
    'Grandfather': [-2, 'M'], 'Grandmother': [-2, 'F'],
    'Father': [-1, 'M'], 'Mother': [-1, 'F'], 'Stepfather': [-1, 'M'], 'Stepmother': [-1, 'F'],
    'Uncle': [-1, 'M'], 'Aunt': [-1, 'F'], 'Father-in-law': [-1, 'M'], 'Mother-in-law': [-1, 'F'], 'Guardian': [-1, ''], 'Godparent': [-1, ''],
    'Husband': [0, 'M'], 'Wife': [0, 'F'], 'Brother': [0, 'M'], 'Sister': [0, 'F'], 'Half-brother': [0, 'M'], 'Half-sister': [0, 'F'],
    'Cousin': [0, ''], 'Brother-in-law': [0, 'M'], 'Sister-in-law': [0, 'F'],
    'Son': [1, 'M'], 'Daughter': [1, 'F'], 'Stepson': [1, 'M'], 'Stepdaughter': [1, 'F'], 'Adopted son': [1, 'M'], 'Adopted daughter': [1, 'F'],
    'Nephew': [1, 'M'], 'Niece': [1, 'F'], 'Son-in-law': [1, 'M'], 'Daughter-in-law': [1, 'F'], 'Godchild': [1, ''],
    'Grandson': [2, 'M'], 'Granddaughter': [2, 'F'], 'Great-grandchild': [3, ''],
    'Other relative': [0, ''],
  };
  const GROUPS = [
    ['Grandparents', ['Grandfather', 'Grandmother']],
    ['Parents and elders', ['Father', 'Mother', 'Stepfather', 'Stepmother', 'Uncle', 'Aunt', 'Father-in-law', 'Mother-in-law', 'Guardian', 'Godparent']],
    ['Spouse, brothers and sisters', ['Husband', 'Wife', 'Brother', 'Sister', 'Half-brother', 'Half-sister', 'Cousin', 'Brother-in-law', 'Sister-in-law']],
    ['Children', ['Son', 'Daughter', 'Stepson', 'Stepdaughter', 'Adopted son', 'Adopted daughter', 'Nephew', 'Niece', 'Son-in-law', 'Daughter-in-law', 'Godchild']],
    ['Grandchildren', ['Grandson', 'Granddaughter', 'Great-grandchild']],
    ['Other', ['Other relative']],
  ];
  const GEN_LABEL = { '-2': 'Grandparents', '-1': 'Parents & elders', '0': 'My generation', '1': 'Children', '2': 'Grandchildren', '3': 'Great-grandchildren' };
  const SIDED = ['Grandfather', 'Grandmother', 'Uncle', 'Aunt', 'Cousin'];
  /* left-to-right order inside a generation: paternal side, the core family, maternal side */
  const ORDER = r => {
    const side = r.side === 'Paternal' ? 0 : r.side === 'Maternal' ? 4 : 2;
    const core = { Father: 1, Husband: 1, Mother: 3, Wife: 3, Brother: 1, Sister: 1, Son: 2, Daughter: 2 }[r.relation];
    return (core != null ? 2 : side) * 10 + (core || 0);
  };
  const ROLE_GEN = { Head: 0, Spouse: 0, Child: 1, Parent: -1, Grandparent: -2, Grandchild: 2, Sibling: 0, Dependant: 1, Dependent: 1 };
  const genOf = r => REL[r.relation] ? REL[r.relation][0] : (ROLE_GEN[r.role] != null ? ROLE_GEN[r.role] : 0);
  const years = r => { const y = String(r.dob || '').slice(0, 4); const d = String(r.dod || '').slice(0, 4); return r.living === false ? (y ? y + ' – ' : '') + (d || '†') : (y ? 'b. ' + y : ''); };

  if (!document.getElementById('py-ft-css')) {
    const st = document.createElement('style'); st.id = 'py-ft-css';
    st.textContent = `
.ft{position:relative;padding:8px 0 4px;overflow-x:auto}
.ft-gen{position:relative;display:flex;flex-direction:column;align-items:center;padding:0 8px}
.ft-gen+.ft-gen{margin-top:34px}
.ft-gen+.ft-gen::before{content:"";position:absolute;top:-34px;left:50%;height:34px;border-left:2px solid #d9cfc0}
.ft-lbl{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--grey,#8B8A84);margin-bottom:10px;background:var(--ivory,#F7F3E8);padding:2px 10px;border-radius:99px;position:relative;z-index:1}
.ft-row{display:flex;justify-content:center;flex-wrap:wrap;position:relative}
/* classic tree connectors: each cell draws its part of the sibling line, trimmed at both ends */
.ft-c{position:relative;padding:14px 7px 0}
.ft-c::before{content:"";position:absolute;top:0;left:0;right:0;border-top:2px solid #d9cfc0}
.ft-c:first-child::before{left:50%}.ft-c:last-child::before{right:50%}.ft-c:only-child::before{display:none}
.ft-p{position:relative;width:178px;background:#fff;border:1px solid var(--line,#E8E5DD);border-radius:14px;padding:12px 12px 10px;box-shadow:0 1px 2px rgba(17,19,21,.05),0 6px 18px rgba(17,19,21,.05);text-align:center;transition:transform .15s,box-shadow .15s}
.ft-p::before{content:"";position:absolute;top:-15px;left:50%;height:14px;border-left:2px solid #d9cfc0}
.ft-p.can{cursor:pointer}.ft-p.can:hover{transform:translateY(-2px);box-shadow:0 10px 26px rgba(17,19,21,.12)}
.ft-p.me{border:2px solid var(--bur,#6E1725);background:linear-gradient(180deg,#fff,#FBF5F6)}
.ft-p.dead{background:#F6F5F1}.ft-p.dead .ft-n{color:#6b6a66}
.ft-av{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;margin:0 auto 8px;font-weight:800;color:#fff;background:#8B8A84;font-size:15px;letter-spacing:.02em}
.ft-av.M{background:#182A3A}.ft-av.F{background:#6E1725}.ft-p.me .ft-av{background:#C9A227;color:#111315}.ft-p.dead .ft-av{filter:grayscale(1);opacity:.75}
.ft-n{font-weight:800;color:var(--obs,#111315);font-size:14px;line-height:1.25;word-break:break-word}
.ft-r{display:inline-block;margin-top:5px;font-size:11.5px;font-weight:800;color:var(--bur,#6E1725);background:var(--bur-t,#F3E6E8);border-radius:99px;padding:2px 9px}
.ft-y{font-size:12px;color:var(--grey,#8B8A84);font-weight:700;margin-top:4px;min-height:16px}
.ft-tag{position:absolute;top:8px;right:8px;font-size:10px;font-weight:800;color:#1E6B4F;background:#E1EFE9;border-radius:99px;padding:1px 7px}
.ft-side{position:absolute;top:8px;left:8px;font-size:10px;font-weight:800;color:#5d6065;background:#EFEDE6;border-radius:99px;padding:1px 7px}
.ft-stats{display:flex;gap:10px;flex-wrap:wrap}
.ft-stats span{background:#fff;border:1px solid var(--line,#E8E5DD);border-radius:99px;padding:5px 12px;font-weight:800;font-size:12.5px}
.ft-empty{text-align:center;padding:30px 16px;color:var(--grey,#8B8A84)}
@media print{body *{visibility:hidden}.ft-print,.ft-print *{visibility:visible}.ft-print{position:absolute;inset:0;padding:20px}.ft-p{break-inside:avoid;box-shadow:none}.ft-noprint{display:none!important}}
@media (max-width:640px){.ft-p{width:148px}.ft-c{padding-left:4px;padding-right:4px}}`;
    document.head.appendChild(st);
  }

  const relOptions = () => GROUPS.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(r => `<option>${esc(r)}</option>`).join('')}</optgroup>`).join('');

  function personForm(r, onSave) {
    r = r || { relation: 'Son', living: true, status: 'Relative', side: '' };
    const body = document.createElement('div');
    body.innerHTML = `<div class="fg">
      <div class="f"><label for="ft_rel">Relationship to you *</label><select class="sel" id="ft_rel">${relOptions()}</select></div>
      <div class="f" id="ft_sidew"><label for="ft_side">Side of the family</label><select class="sel" id="ft_side"><option value="">—</option><option>Paternal</option><option>Maternal</option></select><span class="mini">Father's side (paternal) or mother's side (maternal).</span></div>
      <div class="f"><label for="ft_fn">First name *</label><input class="inp" id="ft_fn" maxlength="60"></div>
      <div class="f"><label for="ft_ln">Last name *</label><input class="inp" id="ft_ln" maxlength="60"></div>
      <div class="f"><label for="ft_g">Gender</label><select class="sel" id="ft_g"><option value="">—</option><option value="M">Male</option><option value="F">Female</option></select></div>
      <div class="f"><label for="ft_dob">Date of birth</label><input class="inp" id="ft_dob" type="date"></div>
      <div class="f"><label for="ft_ph">Phone (optional)</label><input class="inp" id="ft_ph" type="tel" maxlength="24"></div>
      <div class="f"><label for="ft_dod">Date of death (if deceased)</label><input class="inp" id="ft_dod" type="date"></div>
      <div class="f w"><label class="chk"><input type="checkbox" id="ft_dead"> Deceased (may they rest in peace)</label></div>
      <div class="f w"><label class="chk"><input type="checkbox" id="ft_mem"> Also a member of this parish / station</label><span class="mini">Leave unticked for relatives who live elsewhere. They stay in your family tree without counting as parish members.</span></div>
      <div class="f w"><label for="ft_nt">Notes (optional)</label><textarea class="ta" id="ft_nt" maxlength="400" placeholder="e.g. lives in Nairobi, catechist at St. Joseph's"></textarea></div></div>`;
    const $b = s => body.querySelector(s);
    const parts = String(r.name || '').trim().split(/\s+/);
    $b('#ft_rel').value = r.relation || 'Son'; $b('#ft_side').value = r.side || '';
    $b('#ft_fn').value = r.firstName || (parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] || '');
    $b('#ft_ln').value = r.lastName || (parts.length > 1 ? parts[parts.length - 1] : '');
    $b('#ft_g').value = r.gender || ''; $b('#ft_dob').value = r.dob || ''; $b('#ft_ph').value = r.phone || ''; $b('#ft_dod').value = r.dod || '';
    $b('#ft_dead').checked = r.living === false; $b('#ft_mem').checked = r.status === 'Active'; $b('#ft_nt').value = r.notes || '';
    const sync = () => { const rel = $b('#ft_rel').value; $b('#ft_sidew').style.display = SIDED.includes(rel) ? '' : 'none'; const g = (REL[rel] || [])[1]; if (g) $b('#ft_g').value = g; };
    $b('#ft_rel').onchange = sync; sync();
    UI.modal({
      title: r.id ? 'Edit ' + r.name : 'Add a family member', size: 'lg', body, buttons: [{ label: 'Cancel' }, {
        label: r.id ? 'Save changes' : 'Add to family tree', cls: 'p', fn: () => {
          const fn = $b('#ft_fn').value.trim(), ln = $b('#ft_ln').value.trim();
          if (fn.length < 1 || ln.length < 1) { UI.toast('Enter the first and last name', 'err'); return false; }
          const rel = $b('#ft_rel').value, dead = $b('#ft_dead').checked;
          return onSave({
            relation: rel, side: SIDED.includes(rel) ? $b('#ft_side').value : '', firstName: fn, lastName: ln, name: (fn + ' ' + ln).slice(0, 120),
            gender: $b('#ft_g').value, dob: $b('#ft_dob').value, dod: dead ? $b('#ft_dod').value : '', living: !dead, phone: $b('#ft_ph').value.trim(),
            status: $b('#ft_mem').checked && !dead ? 'Active' : 'Relative', notes: $b('#ft_nt').value.trim().slice(0, 400),
          });
        },
      }],
    });
  }

  function card(r, o) {
    const g = r.gender === 'M' || r.gender === 'F' ? r.gender : ((REL[r.relation] || [])[1] || '');
    return `<div class="ft-p ${o.me ? 'me' : ''} ${r.living === false ? 'dead' : ''} ${o.can ? 'can' : ''}" ${o.can ? `data-ft="${esc(r.id)}" tabindex="0" role="button" aria-label="Edit ${esc(r.name)}"` : ''}>
      ${r.status === 'Active' && !o.me ? '<span class="ft-tag">Member</span>' : ''}${r.side ? `<span class="ft-side">${r.side === 'Paternal' ? 'Paternal' : 'Maternal'}</span>` : ''}
      <div class="ft-av ${g}">${esc(initials(r.name))}</div><div class="ft-n">${esc(r.name)}</div>
      <span class="ft-r">${esc(o.me ? 'Me' : r.relation || r.role || 'Family member')}</span><div class="ft-y">${esc(years(r))}</div></div>`;
  }

  const FamilyTree = {
    REL,
    mount(host, o) {
      const me = o.me, uid = Auth.user().id;
      const fam = () => DB.get('families', me.familyId);
      const kin = () => DB.c('parishioners').filter(p => me.familyId && p.familyId === me.familyId && p.id !== me.id);
      const mine = r => o.editable && r.addedBy === uid && !r.accountUid;

      const start = () => UI.formModal({
        title: 'Start your family tree', size: 'sm', submit: 'Create my family',
        fields: [{ k: 'name', label: 'Family name', req: true, placeholder: 'e.g. Mwangi Family' }, { k: 'address', label: 'Home / village (optional)' }],
        values: { name: (String(me.name || '').trim().split(/\s+/).pop() || 'My') + ' Family' },
        onSave: v => {
          const id = 'fam_' + uid;
          DB.add('families', { id, name: String(v.name).slice(0, 120), address: String(v.address || '').slice(0, 200), headUid: uid, headId: me.id, sccId: me.sccId || '', outstation: me.outstation || '', ...(me.stationId ? { stationId: me.stationId } : {}), status: 'Active', source: 'member', lastActivity: TODAY() });
          DB.upd('parishioners', me.id, { familyId: id });
          return DB.flush().then(() => { if (!DB._failed) { UI.toast('Your family tree is ready. Add your family members.'); draw(); } });
        },
      });

      const add = () => personForm(null, v => {
        DB.add('parishioners', { ...v, familyId: me.familyId, addedBy: uid, accountUid: '', memberNo: (me.memberNo || 'FAM').split('-')[0] + '-R' + Math.random().toString(36).slice(2, 7).toUpperCase(), outstation: me.outstation || '', ...(me.stationId ? { stationId: me.stationId } : {}), role: v.relation, source: 'family-tree', registeredOn: TODAY(), lastActivity: TODAY(), sccId: '', ministries: [], history: [{ date: TODAY(), action: 'Added to family tree', by: me.name }] });
        return DB.flush().then(() => { if (!DB._failed) { UI.toast(v.name + ' added to your family tree'); draw(); } });
      });
      const edit = r => personForm(r, v => {
        DB.upd('parishioners', r.id, { ...v, role: v.relation });
        return DB.flush().then(() => { if (!DB._failed) { UI.toast('Saved'); draw(); } });
      });
      const remove = r => UI.confirm({ title: 'Remove ' + r.name, msg: 'Remove ' + r.name + ' from your family tree? This cannot be undone.', ok: 'Remove', danger: true }, () => {
        DB.del('parishioners', r.id);
        return DB.flush().then(() => { if (!DB._failed) { UI.toast(r.name + ' removed'); draw(); } });
      });

      function draw() {
        if (!me.familyId) {
          host.innerHTML = `<div class="card"><div class="cb ft-empty"><div style="width:58px;height:58px;border-radius:50%;background:var(--bur-t);display:grid;place-items:center;margin:0 auto 10px;color:var(--bur)">${ic('people')}</div><h3 style="color:var(--obs);margin-bottom:6px">Build your family tree</h3><p style="max-width:520px;margin:0 auto 14px">Record your father, mother, spouse, children, brothers and sisters, grandparents, aunts, uncles and cousins. Your parish keeps your family together in one record.</p>${o.editable ? '<button class="btn p" id="ft-start">Start my family tree</button>' : '<p class="mini">No family record yet.</p>'}</div></div>`;
          const b = host.querySelector('#ft-start'); if (b) b.onclick = start; return;
        }
        const f = fam(), all = kin(), self = { ...me, relation: 'Me' };
        const gens = {}; [self, ...all].forEach(r => { const g = r === self ? 0 : genOf(r); (gens[g] = gens[g] || []).push(r); });
        const keys = Object.keys(gens).map(Number).sort((a, b) => a - b);
        const living = all.filter(r => r.living !== false).length, members = all.filter(r => r.status === 'Active').length;
        host.innerHTML = `<div class="card ft-print"><div class="ch"><div><h3>${esc(f ? f.name : 'My family')}</h3><small>${esc((f && f.address) || '')}${f && f.address ? ' · ' : ''}Family tree</small></div><div class="flex wrap ft-noprint" style="gap:8px">${o.editable ? `<button class="btn p" id="ft-add">${ic('plus')}Add family member</button>` : ''}<button class="btn" id="ft-print">${ic('doc')}Print</button></div></div>
          <div class="cb"><div class="ft-stats ft-noprint" style="margin-bottom:16px"><span>${all.length + 1} people</span><span>${keys.length} generation${keys.length > 1 ? 's' : ''}</span><span>${living + 1} living</span><span>${members + 1} parish member${members ? 's' : ''}</span></div>
          <div class="ft">${keys.map(g => { const row = gens[g].sort((a, b) => (a === self ? 25 : ORDER(a)) - (b === self ? 25 : ORDER(b))); return `<div class="ft-gen"><span class="ft-lbl">${esc(GEN_LABEL[g] || 'Family')}</span><div class="ft-row ${row.length === 1 ? 'one' : ''}">${row.map(r => '<div class="ft-c">' + card(r, { me: r === self, can: r !== self && mine(r) }) + '</div>').join('')}</div></div>`; }).join('')}</div>
          ${all.length ? '' : `<div class="ft-empty ft-noprint" style="padding-top:18px">Your tree has only you so far. ${o.editable ? 'Add your parents, spouse and children to begin.' : ''}</div>`}
          ${o.editable ? '<p class="mini ft-noprint" style="margin-top:14px">Tap a person you added to edit or remove them. Family members who have their own account manage their own details.</p>' : ''}</div></div>`;
        const ab = host.querySelector('#ft-add'); if (ab) ab.onclick = add;
        host.querySelector('#ft-print').onclick = () => window.print();
        host.querySelectorAll('[data-ft]').forEach(el => {
          const open = () => { const r = DB.get('parishioners', el.dataset.ft); if (!r) return; UI.menu(el, [{ label: 'Edit ' + r.name, fn: () => edit(r) }, '-', { label: 'Remove from family tree', danger: true, fn: () => remove(r) }]); };
          el.onclick = e => { e.stopPropagation(); open(); }; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
        });
      }
      draw();
      return { refresh: draw };
    },
  };
  window.FamilyTree = FamilyTree;
})();
