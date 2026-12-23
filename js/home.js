/* PARISH YETU homepage. */
/* Old one-page links (/home#faq, /home?q=thika) open the page that now holds that content */
(function(){
  var q = new URLSearchParams(location.search).get('q'), to = { '#services': '/members', '#join': '/members', '#about': '/about', '#parishes': '/platform', '#faq': '/help' }[location.hash];
  if(q) location.replace('/find?q=' + encodeURIComponent(q)); else if(to) location.replace(to);
})();
