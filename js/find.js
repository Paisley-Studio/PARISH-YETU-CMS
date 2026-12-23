/* PARISH YETU - the church directory on /find. */
(async function () {
  'use strict';
  var $ = function (s) { return document.getElementById(s); }, q = $('q'), dio = $('dio'), grid = $('cg'), msg = $('cm'), more = $('more'), esc = Pub.esc, PAGE = 24, limit = PAGE, list = [];
  $('findform').addEventListener('submit', function (e) { e.preventDefault(); });
  q.value = new URLSearchParams(location.search).get('q') || '';
  try { list = await Pub.churches(); }
  catch (e) { msg.textContent = 'The church directory could not be loaded. Check your connection and refresh the page.'; return; }
  var names = Array.from(new Set(list.map(function (c) { return c.dioceseName; }).filter(Boolean))).sort();
  dio.insertAdjacentHTML('beforeend', names.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('')); dio.disabled = !names.length;

  /* Each diocese keeps one of four church colours, so its parishes are recognised at a glance. */
  var ARCH = '<svg viewBox="0 0 100 125" aria-hidden="true"><path d="M50 125V74M50 74C32 67 17 50 17 26M50 74C68 67 83 50 83 26M4 125V52C4 22 24 4 50 0c26 4 46 22 46 52v73"/></svg>';
  function initials(n) {
    var w = n.replace(/\b(the|of|our|and|parish|catholic|church|cathedral|basilica|st|saint)\b\.?/gi, ' ').match(/[A-Za-z\u00C0-\u024F]+/g) || n.match(/\S+/g) || ['P'];
    return w.slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join('');
  }
  function card(c) {
    var where = [c.town, c.county, c.country].filter(Boolean).join(', '), site = c.slug && c.websitePublished, tone = Math.max(0, names.indexOf(c.dioceseName)) % 4;
    return '<article class="t' + tone + '"><div class="top">' + ARCH + '<span>' + esc(c.dioceseName || 'Catholic parish') + '</span></div><i class="mono" aria-hidden="true">' + esc(initials(c.name || '')) + '</i>' +
      '<h3>' + esc(c.name) + '</h3><p>' + esc(where) + '</p>' + (c.deanery ? '<p>' + esc(c.deanery) + (/deanery/i.test(c.deanery) ? '' : ' deanery') + '</p>' : '') + (c.phone ? '<p>' + esc(c.phone) + '</p>' : '') +
      '<div class="go"><a class="join" href="/register?church=' + encodeURIComponent(c.id) + '" aria-label="Join ' + esc(c.name) + '">Join this church</a>' + (site ? '<a href="/' + encodeURIComponent(c.slug) + '" aria-label="Visit the website of ' + esc(c.name) + '">Website</a>' : '') + '</div></article>';
  }
  function draw() {
    var r = Pub.search(list, q.value).filter(function (c) { return !dio.value || c.dioceseName === dio.value; });
    grid.innerHTML = r.slice(0, limit).map(card).join('');
    more.hidden = r.length <= limit;
    msg.textContent = !list.length ? 'No churches have been registered yet.' : !r.length ? 'No church matches. Try the town or the diocese, or tell us about your church below.' : r.length + (r.length === 1 ? ' church' : ' churches');
  }
  function changed() {
    limit = PAGE; draw();
    var t = q.value.trim(); history.replaceState(null, '', t ? '?q=' + encodeURIComponent(t) : location.pathname);
  }
  q.addEventListener('input', changed); dio.addEventListener('change', changed);
  more.addEventListener('click', function () { limit += PAGE; draw(); });
  draw();
})();
