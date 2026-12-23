/* PARISH YETU - /paisley: the preview becomes a website for the kind of organisation chosen. */
(function () {
  'use strict';
  var box = document.getElementById('mock'), all = Array.prototype.slice.call(document.querySelectorAll('.pk-kinds button'));
  function show(b) {
    all.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    b.dataset.k.split('|').forEach(function (t, i) {
      var el = box.querySelector('[data-m="' + i + '"]'); if (!el) return;
      if (i === 5) el.replaceChildren.apply(el, t.split(',').map(function (x) { var li = document.createElement('li'); li.textContent = x; return li; }));
      else el.textContent = t;
    });
    box.classList.remove('turn'); void box.offsetWidth; box.classList.add('turn');
  }
  all.forEach(function (b) { b.addEventListener('click', function () { show(b); }); });
})();
