/* PARISH YETU - public, signed-out reads (church directory, parish websites) over the Firestore REST API.
 * Visitors get the page without downloading the 150 KB Firebase SDK. Security Rules apply exactly as they do to
 * the SDK. Only for data everyone may read; signed-in pages use js/core.js. */
(function () {
  'use strict';
  var cfg = window.PARISHOS_FIREBASE_CONFIG || {}, host = 'https://firestore.googleapis.com';
  /* Same ?emulators switch as js/firebase-init.js (localhost only). */
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) try {
    var m = location.search.match(/[?&]emulators(?:=([\d,]+))?/);
    if (m) sessionStorage.setItem('parishyetu.emulators', m[1] || '1');
    var e = sessionStorage.getItem('parishyetu.emulators');
    if (e) host = 'http://127.0.0.1:' + (+e.split(',')[0] > 1 ? e.split(',')[0] : 8080);
  } catch (x) {}
  var base = host + '/v1/projects/' + cfg.projectId + '/databases/(default)/documents';

  function dec(v) {
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return +v.integerValue;
    if ('doubleValue' in v) return +v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('mapValue' in v) return fields(v.mapValue.fields);
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
    return null;
  }
  function fields(f) { var o = {}; Object.keys(f || {}).forEach(function (k) { o[k] = dec(f[k]); }); return o; }
  function snap(d) { return { exists: true, id: d.name.split('/').pop(), data: function () { return fields(d.fields); } }; }
  function fail(r) { return Object.assign(new Error('Request failed (' + r.status + ')'), { code: r.status === 403 ? 'permission-denied' : 'unavailable' }); }
  var enc = function (p) { return p.split('/').map(encodeURIComponent).join('/'); };

  var Pub = window.Pub = {
    /* Like FB.db.doc(path).get() */
    get: async function (path) {
      var r = await fetch(base + '/' + enc(path));
      if (r.status === 404) return { exists: false, id: path.split('/').pop(), data: function () {} };
      if (!r.ok) throw fail(r);
      return snap(await r.json());
    },
    /* Records of parent/coll whose field equals value. text/plain avoids a CORS preflight round trip. */
    where: async function (parent, coll, field, value, limit, only) {
      var r = await fetch(base + (parent ? '/' + enc(parent) : '') + ':runQuery', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }, limit: limit, select: only && { fields: only.map(function (f) { return { fieldPath: f }; }) } } }) });
      if (!r.ok) throw fail(r);
      return (await r.json()).filter(function (x) { return x.document; }).map(function (x) { return snap(x.document); });
    },
    churches: async function () {
      return (await Pub.where('', 'churchDirectory', 'status', 'active', 1000, ['name', 'town', 'county', 'dioceseName', 'deanery', 'address', 'phone', 'slug', 'websitePublished', 'country'])).map(function (d) { return Object.assign(d.data(), { id: d.id }); })
        .sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    },
    search: function (list, q) {
      var t = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (!t.length) return list;
      return list.filter(function (c) { var h = [c.name, c.town, c.county, c.dioceseName, c.deanery, c.address].join(' ').toLowerCase(); return t.every(function (x) { return h.includes(x); }); });
    },
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  };
})();
