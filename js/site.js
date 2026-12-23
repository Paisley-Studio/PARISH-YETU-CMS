/* PARISH YETU - behaviour shared by every public page: menu, scroll-up button, reveal on scroll, portal link. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Signed-in visitors (remembered by js/core.js) go straight to their portal; the portal re-checks the session. */
  var landing = ''; try { landing = localStorage.getItem('parishos.landing') || ''; } catch (e) {}
  if (/^\/[a-z]/.test(landing)) all('[data-signin]').forEach(function (a) { a.href = landing; a.textContent = 'Open my portal'; });

  /* Menu on small screens */
  var head = $('.head'), burger = $('.burger');
  if (burger) {
    var set = function (open) { head.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); };
    burger.addEventListener('click', function () { set(!head.classList.contains('open')); });
    $('.menu').addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && head.classList.contains('open')) { set(false); burger.focus(); } });
    document.addEventListener('click', function (e) { if (!head.contains(e.target)) set(false); });
  }

  /* Scroll-up button: appears after one screen; its line shows how far the page has been read */
  var top = $('.totop'), queued = false;
  if (top) {
    var update = function () {
      queued = false;
      var y = scrollY; head.classList.toggle('on', y > 8);
      var max = document.documentElement.scrollHeight - innerHeight;
      top.classList.toggle('on', y > innerHeight * .8);
      top.style.setProperty('--read', max > 0 ? Math.min(1, y / max).toFixed(3) : 0);
    };
    addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    top.addEventListener('click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
    update();
  }

  /* Pieces slide in as they enter the screen and back out as they leave. Without the observer everything is visible. */
  if (!('IntersectionObserver' in window) || reduce) return;
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('in-view', e.isIntersecting); }); }, { threshold: .08, rootMargin: '0px 0px -30px 0px' });
  document.documentElement.classList.add('js');
  all('.l,.r,.u').forEach(function (e) { io.observe(e); });
})();
