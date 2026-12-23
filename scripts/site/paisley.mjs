/* /paisley: the agency that builds and maintains Parish Yetu. Its own header, footer and colours (css/paisley.css),
   so it reads as the agency's page, not the Church's. No prices, no numbers that cannot be shown. */
const EMAIL = 'info@paisleystudio.online', PHONES = [['+254 720 274 530', '+254720274530'], ['0115 721 877', '+254115721877']];
const mail = `mailto:${EMAIL}?subject=${encodeURIComponent('A new website or system')}`;
const P = {
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6', phone: 'M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z', check: 'M4 12.500l5 5L20 6.500',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
  cart: 'M3 4h2l2.500 11h10L20 7H6M9 20h.01M16 20h.01', pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', life: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5.600 5.600l4 4M14.400 14.400l4 4M18.400 5.600l-4 4M9.600 14.400l-4 4',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
/* The mark is a paisley: the curled drop the agency is named after. */
const DROP = 'M33 4C14 8 5 22 5 37c0 13 9 22 21 22s21-9 21-20c0-10-7-17-16-17-7 0-12 5-12 11 0 5 4 9 9 9 4 0 7-3 7-6';
const drop = (cls, w) => `<svg class="${cls}" viewBox="0 0 52 64" aria-hidden="true"><path d="${DROP}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const brand = `<a class="pk-logo" href="/paisley" aria-label="Paisley Kreatives Agency">${drop('', 7)}<span>Paisley Kreatives<small>Agency</small></span></a>`;

/* What the preview turns into. js/paisley.js reads the same list from the buttons. */
const KINDS = [
  ['Parishes', 'yourparish.church', 'Welcome to our parish', 'Mass times, notices and a place for everyone.', 'Join the parish', ['Members', 'Masses', 'Certificates']],
  ['Estates', 'yourestate.co.ke', 'Home, looked after', 'Levies, visitors and notices in one place.', 'Open my portal', ['Levies', 'Gate passes', 'Notices']],
  ['Schools', 'yourschool.ac.ke', 'Learn without limits', 'Admissions, classes and news for parents.', 'Apply now', ['Admissions', 'Timetable', 'Parents']],
  ['Travel', 'yourjourneys.com', 'Go somewhere new', 'Trips people can see, choose and book.', 'Book a trip', ['Tours', 'Bookings', 'Payments']],
  ['Shops', 'yourshop.com', 'Made to be wanted', 'Products, orders and delivery, sorted.', 'Shop now', ['Products', 'Orders', 'Delivery']],
  ['Clinics', 'yourclinic.com', 'Care, right on time', 'Visits, reminders and records kept safely.', 'Book a visit', ['Visits', 'Records', 'Reminders']],
];
const k0 = KINDS[0];
const made = a => `<ul class="ticks">${a.map(t => `<li>${ic('check')}${t}</li>`).join('')}</ul>`;

export const paisleyHead = `<header class="head"><div class="in">${brand}<div class="pk-nav"><a class="in-link" href="/">Back to Parish Yetu</a><a class="pill s" href="#contact">Talk to us</a></div></div></header>`;
export const paisleyFoot = `<footer class="pk-foot"><div class="in">${brand}<nav aria-label="Contact"><a href="${mail}">${EMAIL}</a><a href="tel:${PHONES[0][1]}">${PHONES[0][0]}</a><a href="/">Parish Yetu</a></nav></div></footer>`;
export const paisley = `<section class="in pk-hero">
  <div class="pk-copy l"><h1>We build the systems <span>people run on.</span></h1>
    <p class="txt">Paisley Kreatives Agency designs, builds and looks after websites and management systems. Parish Yetu is one of them.</p>
    <div class="row"><a class="pill" href="#contact">Start a project</a><a class="pill o" href="#work">See our work</a></div>
    <i class="pk-o" aria-hidden="true"></i><i class="pk-r" aria-hidden="true"></i></div>
  <div class="pk-side r">
    <div class="pk-kinds" role="group" aria-label="Preview a website for">${KINDS.map((k, i) => `<button type="button" aria-pressed="${!i}" data-k="${k.map(x => Array.isArray(x) ? x.join(',') : x).join('|')}">${k[0]}</button>`).join('')}</div>
    <div class="pk-win" id="mock" aria-live="polite"><div class="bar" data-m="1">${k0[1]}</div><div class="pk-view">${drop('pk-art', 5)}<b data-m="2">${k0[2]}</b><p data-m="3">${k0[3]}</p><em data-m="4">${k0[4]}</em></div><ul data-m="5">${k0[5].map(t => `<li>${t}</li>`).join('')}</ul></div>
  </div>
</section>

<section class="sec"><div class="in"><h2 class="l">What we make</h2>
  <div class="cols3">${[['globe', 'Websites', 'Quick to open, easy to find and clear on any phone.'], ['grid', 'Management systems', 'Records, roles, accounts and reports for organisations that run on people.'], ['cart', 'Shops and bookings', 'Products, tickets, trips and appointments people can order online.'], ['pen', 'Brand and design', 'Logos, colours and pages that look like you and nobody else.'], ['shield', 'Security', 'Private records, a role for every person and a log of what was done.'], ['life', 'Care after launch', 'Hosting, updates, fixes and improvements. We stay with what we build.']].map(([i, h, p]) => `<div class="u">${ic(i)}<h3>${h}</h3><p>${p}</p></div>`).join('')}</div>
</div></section>

<section class="sec tint" id="work"><div class="in"><h2 class="l">Work you can open</h2>
  <div class="pk-work">
    <article class="l"><h3>Parish Yetu</h3><p>An online home for Catholic parishes: a public directory, a website for every parish and a private office behind it.</p>${made(['Parish and outstation records', 'Certificates and Mass schedules', 'A role for every office', 'Reports up to the diocese'])}<a class="more" href="/platform">See what parishes get</a></article>
    <article class="dark r"><h3>Vigilance Homes</h3><p>An estate management system: residents, levies, security at the gate and an office for every leader.</p>${made(['Residents’ portals', 'Payments checked against the bank', 'Visitor passes', 'Statements and reports'])}<a class="more" href="https://www.vhr.estate" target="_blank" rel="noopener">Visit vhr.estate</a></article>
  </div>
</div></section>

<section class="sec"><div class="in split" style="align-items:start">
  <div class="l"><h2>How we work</h2><p class="txt">One team from the first call to the years after launch. You always know who to ring.</p></div>
  <ol class="path r"><li><b>We talk</b>What you do, who you serve and what slows you down.</li><li><b>You see it early</b>We design around your people and refine it with you.</li><li><b>We build it</b>Tested on real phones, with your records moved in.</li><li><b>We look after it</b>Updates, support and new ideas as you grow.</li></ol>
</div></section>

<section class="in pk-end" id="contact"><div class="l"><h2>Tell us what you need built.</h2><p>One message is enough to begin: a website, a system, or something you have not named yet.</p></div>
  <ul class="r"><li><a href="${mail}">${ic('mail')}<span><small>Email</small>${EMAIL}</span></a></li>${PHONES.map(([t, n]) => `<li><a href="tel:${n}">${ic('phone')}<span><small>Call</small>${t}</span></a></li>`).join('')}</ul>
</section>`;
export const paisleyLd = { '@type': 'Organization', name: 'Paisley Kreatives Agency', email: EMAIL, telephone: PHONES[0][1], url: 'https://www.parishyetu.church/paisley', description: 'Designs, builds and maintains websites and management systems.' };
