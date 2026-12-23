/* Content of the public pages. Edit here, then: npm run site */
import { paisley, paisleyHead, paisleyFoot, paisleyLd } from './paisley.mjs';
import { mark } from './brand.mjs';

/* Public contact address. While it is empty no address is shown anywhere. */
export const CONTACT_EMAIL = '';
const UPDATED = '23 December 2026';

const ICONS = {
  book: 'M4 5.500A2.500 2.500 0 0 1 6.500 3H20v15H6.500A2.500 2.500 0 0 0 4 20.500zM4 20.500A2.500 2.500 0 0 0 6.500 21H20', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', heart: 'M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.500a6.500 6.500 0 0 1 3.500 5.500', check: 'M4 12.500l5 5L20 6.500', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  church: 'M12 2v5M9.500 4.500h5M5 21V13l7-5 7 5v8zM10 21v-4a2 2 0 0 1 4 0v4', coins: 'M3 7h18v11H3zM3 11h18M7 15h3', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9z', bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15zM10 21h4', chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', pin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
const head = (title, text, cta = '') => `<section class="ph"><div class="in"><h1>${title}</h1><p class="txt">${text}</p>${cta ? `<div class="row">${cta}</div>` : ''}</div></section>`;
const LINES = '<path d="M50 125V74M50 74C32 67 17 50 17 26M50 74C68 67 83 50 83 26M17 125V52M83 125V52M50 0v26"/>';
const arch = (screen, tags) => `<div class="arch r" aria-hidden="true"><div class="pane"><svg viewBox="0 0 100 125" preserveAspectRatio="none">${LINES}</svg><div class="screen">${screen}</div></div>${tags}</div>`;
const tag = (cls, icon, t) => `<span class="tag ${cls} u">${ic(icon)}${t}</span>`;
const end = (h, p, cta) => `<section class="sec"><div class="in"><div class="end u"><svg viewBox="0 0 100 125" aria-hidden="true">${LINES}</svg><div><h2>${h}</h2><p>${p}</p></div><div class="row">${cta}</div></div></div></section>`;
const cols = items => `<div class="cols3">${items.map(([i, h, p]) => `<div class="u">${/^\d$/.test(i) ? `<span class="n">${i}</span>` : ic(i)}<h3>${h}</h3><p>${p}</p></div>`).join('')}</div>`;
const ticks = a => `<ul class="ticks">${a.map(t => `<li>${ic('check')}${t}</li>`).join('')}</ul>`;
const rows = a => `<ul class="rows">${a.map(([b, t]) => `<li><b>${b}</b><span>${t}</span></li>`).join('')}</ul>`;
const office = `<div class="win l" aria-hidden="true"><div><aside>${mark('py-o')}<span class="on">Overview</span><span>People</span><span>Sacraments</span><span>Masses</span><span>Reports</span></aside><section><h4>Parish overview</h4><dl><div><dt>Parishioners</dt><dd>1,240</dd></div><div><dt>Families</dt><dd>312</dd></div><div><dt>Communities</dt><dd>18</dd></div></dl><table><tr><td>Baptism certificate requested</td><td>Today</td></tr><tr><td>Mass intention received</td><td>Today</td></tr><tr><td>New family registered</td><td>Yesterday</td></tr><tr><td>Deanery report due</td><td>Friday</td></tr></table></section></div></div>`;

export const FAQ = [
  ['Joining', [
    ['What is Parish Yetu?', 'Parish Yetu means “our parish” in Swahili. It is an online home for Catholic parishes. Parishioners use it to follow the life of their church, and parish offices use it to look after their community and its records.'],
    ['How do I find my parish?', 'Open <a href="/find">Find a church</a> and search by the name of your parish, your town or your diocese. When you see it, choose <b>Join this church</b>.'],
    ['How do I join my church?', 'Find your church, then create your account with your name, email address, phone number and a password. You are a member as soon as you register, and your parish office is told that you have joined.'],
    ['My parish is not listed. What can I do?', 'If you help run the parish, you can <a href="/register-parish">register it</a>. If you are a parishioner, <a href="/register#request">tell us about your church</a> and we will look into adding it.'],
  ]],
  ['Using your account', [
    ['Can I see Mass times and parish events?', 'Yes. Once you have joined your church you can see its Mass schedule and upcoming events, and register for the ones you wish to attend. Some parishes also publish Mass times on their own parish website, which anyone can read.'],
    ['Can I get my baptism, confirmation or marriage certificate?', 'You can view your own sacramental records and request a certificate. Your parish office prepares and issues it.'],
    ['Are my prayer requests private?', 'Yes. Prayer requests go to your parish and are not shown to other parishioners.'],
    ['I forgot my password.', 'Open <a href="/login">Sign in</a> and choose <b>Forgot password?</b>. If you joined with a phone number instead of an email address, ask your parish office to help you.'],
    ['Do I need to install an app?', 'No. Parish Yetu opens in the browser on your phone, tablet or computer.'],
  ]],
  ['For parishes', [
    ['Who can register a parish?', 'Someone the parish has authorised, usually the parish priest or the parish secretary. New parishes are verified before their website is opened to the public.'],
    ['Does our parish get its own website?', 'Yes. Every registered parish has its own address, such as parishyetu.church/your-parish. You choose what to publish on it.'],
    ['Can parishes outside Kenya register?', 'Yes. Choose your country when you register. If your diocese is not listed yet, you can propose it in the same form.'],
    ['Can another parish see our records?', 'No. Each parish has its own separate records, and staff only see what their role allows.'],
  ]],
];
const plain = h => h.replace(/<[^>]+>/g, '');

const home = `<section class="hero"><div class="in split">
  <div class="l"><h1>Grow in Faith. <span>Stay close to your church.</span></h1>
    <p class="txt">Mass times, homilies, prayer and your own parish records, wherever you are. Start by finding your church.</p>
    <form class="find" id="find" role="search" action="/find" method="get">${ic('search')}<input name="q" type="search" placeholder="Parish, town or diocese" aria-label="Parish, town or diocese" autocomplete="off" enterkeyhint="search"><button class="pill s" type="submit">Find</button></form>
    <p class="note">Already a member? <a href="/login" data-signin>Sign in</a></p></div>
  ${arch('<b>This Sunday</b><small>Your parish</small><ul><li>First Mass<em>7:00</em></li><li>Family Mass<em>9:30</em></li><li>Youth Mass<em>11:30</em></li></ul>', tag('t1', 'book', 'New homily') + tag('t2 g', 'heart', 'Intention received'))}
</div></section>

<section class="sec tint"><div class="in split">
  ${office}
  <div class="r"><h2>For the parish office</h2><p class="txt">One calm place for the work that keeps a parish going. Find a record in seconds, prepare a certificate, plan the week.</p>
    ${ticks(['Members and families', 'Sacramental records', 'Masses and events', 'Collections and budgets', 'Reports for the diocese', 'Your own parish website'])}
    <a class="more" href="/platform">See it for your parish</a></div>
</div></section>

<section class="sec"><div class="in">
  <div class="split" style="align-items:end"><h2 class="l">For everyone in the pews</h2><p class="txt r" style="margin:0">Your parish does not end at the church door. Members keep it with them all week.</p></div>
  ${cols([['book', 'The homily, again', 'Read what your priest shared, with the Scripture passage.'], ['clock', 'When Mass is', 'The schedule of your parish and its outstations.'], ['heart', 'Prayer and intentions', 'Offer a Mass or ask for prayer, privately.'], ['file', 'Your sacraments', 'See your own records and request a certificate.'], ['people', 'Family and community', 'Your household, your Jumuiya and your ministries.'], ['bell', 'Parish news', 'Notices and events, and a place to sign up.']])}
  <a class="more u" href="/members">What members can do</a>
</div></section>

${end('Your parish family is waiting.', 'Join your church in a few minutes, or bring the whole parish.', '<a class="pill w" href="/register">Join your church</a><a class="pill" style="border-color:rgba(255,255,255,.4)" href="/register-parish">Register a parish</a>')}`;

const platform = `<section class="hero tint"><div class="in split">
  <div class="l"><h1>Run your parish <span>from one calm place.</span></h1><p class="txt">Parish Yetu gives your parish its own private office and its own public website. Records, worship, care and accounts, together.</p>
    <div class="row"><a class="pill" href="/register-parish">Register your parish</a><a class="pill o" href="/help">Read the questions</a></div></div>
  ${office.replace('win l', 'win r').replaceAll('py-o', 'py-o2')}
</div></section>

<section class="sec"><div class="in"><h2 class="l">What the office can do</h2>
  ${cols([['people', 'People', 'One register of parishioners, families and Small Christian Communities.'], ['file', 'Sacraments', 'Baptism, confirmation and marriage records, with certificates.'], ['clock', 'Masses and events', 'Schedules, intentions, celebrants and event registration.'], ['heart', 'Pastoral care', 'Visits and prayer requests, seen only by those who should.'], ['coins', 'Collections and accounts', 'Giving, funds, budgets and expenses, with approvals.'], ['bell', 'Announcements', 'News and notices for the whole parish or one group.'], ['pin', 'Outstations', 'Each station with its own leaders, members and reports.'], ['chart', 'Reports', 'Prepare parish reports and submit them to the diocese.'], ['church', 'Roles', 'Priest, secretary, finance, community leader. Each sees their own work.']])}
</div></section>

<section class="sec tint"><div class="in split flip">
  <div class="win site r" aria-hidden="true"><div class="bar" style="min-height:0">parishyetu.church/your-parish</div><div class="pg">${mark('py-w')}<strong>Welcome to our parish</strong><small>Mass times, stations, gallery and contacts</small><ul><li>Sunday 7:00</li><li>9:30</li><li>11:30</li></ul></div></div>
  <div class="l"><h2>A website your parish can be proud of</h2><p class="txt">It comes with your registration, at an address people can remember. You choose what to publish and change it yourself.</p>
    ${ticks(['Your name, logo and colour', 'Mass times and contacts', 'Photos and outstations', 'A link to join the parish'])}</div>
</div></section>

<section class="sec"><div class="in split" style="align-items:start">
  <div class="l"><h2>Five short steps</h2><p class="txt">You can start in one sitting. We verify each new parish before its website opens to the public.</p><div class="row"><a class="pill" href="/register-parish">Start now</a></div></div>
  <ol class="path r"><li><b>Parish identity</b>Name, place and telephone.</li><li><b>Church hierarchy</b>Your diocese and deanery.</li><li><b>Administrator</b>Who will look after the account.</li><li><b>Branding</b>Your logo and colour, if you have them ready.</li><li><b>Review</b>Check everything and submit.</li></ol>
</div></section>`;

const find = `${head('Find your church', 'Search by the name of the parish, the town or the diocese.')}
<section class="sec tint" style="padding-top:0"><div class="in">
  <form class="filters" id="findform" role="search"><input class="field" id="q" name="q" type="search" placeholder="Parish, town or diocese" aria-label="Parish, town or diocese" autocomplete="off" enterkeyhint="search"><select class="field" id="dio" aria-label="Diocese" disabled><option value="">All dioceses</option></select></form>
  <p class="count" id="cm" aria-live="polite">Loading churches…</p>
  <div class="dir" id="cg"></div>
  <button class="pill o s" id="more" type="button" hidden>Show more</button>
  <noscript><p>The directory needs JavaScript. You can still <a href="/register">create an account</a> and choose your parish there.</p></noscript>
</div></section>
<section class="sec"><div class="in split"><div class="l"><h2>Your church is not here?</h2><p class="txt">Parishes join one by one. Tell us about yours, or ask your parish office to register it.</p></div>
  <div class="r">${rows([['I am a parishioner', '<a href="/register#request">Tell us about your church</a>'], ['I help run the parish', '<a href="/register-parish">Register the parish</a>']])}</div></div></section>`;

const members = `<section class="hero tint"><div class="in split">
  <div class="l"><h1>Your parish, <span>all week long.</span></h1><p class="txt">When you join your church on Parish Yetu, its daily life comes with you: at home, at work or abroad.</p><div class="row"><a class="pill" href="/find">Find your church</a><a class="pill o" href="/register">Create an account</a></div></div>
  ${arch('<b>Sunday homily</b><small>From your parish priest</small><ul><li>Scripture passage</li><li>The reflection</li><li>Earlier homilies</li></ul>', tag('t2 g', 'clock', 'Mass at 9:30') + tag('t3', 'file', 'Certificate ready'))}
</div></section>
<section class="sec"><div class="in split" style="align-items:start"><div class="l"><h2>Word and worship</h2><p class="txt">Go back to what was preached, and know what is coming next.</p></div>
  <div class="r">${rows([['Homilies', 'Read what your priest has shared, with the Scripture passage for each.'], ['Mass schedule', 'See when your parish gathers, including its outstations.'], ['Mass intentions', 'Offer a Mass for someone you love.'], ['Events', 'See what is planned and register to attend.']])}</div></div></section>
<section class="sec tint"><div class="in split flip" style="align-items:start"><div class="r"><h2>Care when you need it</h2><p class="txt">Some things are hard to say after Mass with people waiting. Your request goes to your parish, not to other parishioners.</p></div>
  <div class="l">${rows([['Prayer requests', 'Ask your parish to pray with you, privately.'], ['Pastoral visits', 'Ask for a home visit, counselling or other help from your priest.']])}</div></div></section>
<section class="sec"><div class="in split" style="align-items:start"><div class="l"><h2>Your place in the parish</h2><p class="txt">Your family, your community and your sacraments, kept together by your parish.</p></div>
  <div class="r">${rows([['Sacramental records', 'View your own baptism, confirmation and marriage records and request a certificate.'], ['Family and community', 'See your family, your Small Christian Community (Jumuiya) and your ministries.'], ['Announcements', 'News, notices and reminders from the parish office.'], ['Your profile', 'Keep your details up to date so your parish can reach you.']])}</div></div></section>
${end('Find your church today.', 'Creating an account takes a few minutes.', '<a class="pill w" href="/find">Find your church</a>')}`;

const about = `${head('Our parish, our church', 'Parish Yetu means “our parish” in Swahili. We are building one online home for Catholic parishes, starting in Kenya and open to parishes everywhere.')}
<section class="sec"><div class="in split" style="align-items:start"><div class="l"><h2>Why it exists</h2><p class="txt">A parish holds people’s lives: baptisms, weddings, funerals, Sunday collections, the sick to visit. Much of it still sits in paper registers and in the memory of a few faithful people.</p><p class="txt">Parish Yetu keeps that care in one place, so a record is found in seconds and a parishioner who has moved away still belongs.</p><p class="txt"><em>Parokia yetu, kanisa letu.</em> Our parish, our church.</p></div>
  <div class="r"><h2>Built the way the Church is</h2><ol class="path" style="margin-top:22px"><li><b>Diocese</b>Archdiocese or diocese</li><li><b>Deanery</b>A group of parishes</li><li><b>Parish</b>With its outstations</li><li><b>Community</b>Small Christian Community, or Jumuiya</li><li><b>Family</b>And each person in it</li></ol></div></div></section>
<section class="sec tint"><div class="in split" style="align-items:start"><div class="l"><h2>What guides us</h2><p class="txt">These rules are built into the platform itself.</p></div>
  <div class="r">${rows([['Records belong to the parish', 'Each parish has its own separate space. One parish cannot open the records of another.'], ['People see what they should', 'What staff can open depends on their role. Members see their own records.'], ['Parishes are checked', 'A new parish is verified before its website opens to the public.'], ['It works on simple phones', 'Pages are kept light, so they open quickly on a mobile connection.']])}</div></div></section>
${end('Bring your parish online.', 'Five short steps to your own office and website.', '<a class="pill w" href="/register-parish">Register your parish</a>')}`;

const help = `${head('Questions and answers', 'For parishioners and parish offices.')}
<section class="sec"><div class="in">${FAQ.map(([t, qs]) => `<div class="qs"><h2 class="l">${t}</h2><div class="r">${qs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></div>`).join('\n')}</div></section>
${end('Still need help?', 'See who can answer your question.', '<a class="pill w" href="/contact">Contact</a>')}`;

const contact = `${head('Who to contact', 'Most questions are answered fastest by your own parish office.')}
<section class="sec"><div class="in" style="max-width:860px">${rows([
  ['My membership or records', 'Your parish office looks after your details, sacramental records and certificates. <a href="/find">Find your parish</a>'],
  ['My church is not listed', 'Tell us its name and where it is. The platform team reviews every request. <a href="/register#request">Tell us about your church</a>'],
  ['Registering a parish', 'Have the parish details, your diocese and the name of the administrator ready. <a href="/register-parish">Register a parish</a>'],
  ['I cannot sign in', 'Reset your password from the sign-in page. Parish staff can also ask their administrator. <a href="/login">Go to sign in</a>'],
  ...(CONTACT_EMAIL ? [['Something else', `Write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`]] : []),
])}</div></section>`;

const legal = (title, intro, parts) => `${head(title, intro)}
<section class="sec"><div class="in legal"><nav aria-label="On this page">${parts.map(([h], i) => `<a href="#s${i + 1}">${h}</a>`).join('')}</nav><article>${parts.map(([h, b], i) => `<h2 id="s${i + 1}">${h}</h2>${b}`).join('\n')}<p style="margin-top:40px">Last updated ${UPDATED}.</p></article></div></section>`;

const privacy = legal('Privacy', 'What Parish Yetu keeps about you, who can see it, and what you can ask for.', [
  ['Who is responsible', '<p>Your parish decides what it records about its parishioners and looks after those records. Parish Yetu provides the platform the parish uses to keep them.</p>'],
  ['What is kept', '<ul><li><b>Your account:</b> name, email address or phone number, and the church you joined. Your password is handled by the sign-in service and is never visible to your parish or to us.</li><li><b>Parish records:</b> what your parish office enters or you send to it, such as family, community, sacramental records, event registrations, giving, Mass intentions and pastoral requests.</li><li><b>Activity:</b> important changes made by parish staff are logged, so that mistakes can be traced.</li></ul><p>Some of this shows your religion, which many laws treat as sensitive. It is used only for the life and administration of your parish.</p>'],
  ['Who can see it', '<ul><li>You can see your own records.</li><li>Staff of your parish can see what their role allows.</li><li>Your diocese can see the reports your parish submits to it.</li><li>The platform team can help a parish that asks for support. Support sessions need a stated reason and are logged.</li></ul><p>Other parishes cannot see your records. We do not sell personal information, and there is no advertising on Parish Yetu.</p>'],
  ['Where it is stored', '<p>Accounts and records are stored with Google Firebase, files with Cloudflare, and the website is delivered by Vercel. These companies process the information for us and may do so outside your country.</p>'],
  ['On your device', '<p>Your browser keeps you signed in and remembers which portal to open. If you choose to sign in with Google, Google also uses its own cookies. We do not use advertising or tracking cookies.</p>'],
  ['Your choices', '<p>You can ask your parish office to show you, correct or remove information about you. The Church requires some sacramental records to be kept, so these may be corrected but not erased. You may also complain to the data protection authority in your country.</p>'],
  ['Children', '<p>Parishes may keep records of children, for example for baptism or catechism. These are entered by the parish or by a parent or guardian.</p>'],
  ['Questions', `<p>Start with your parish office. ${CONTACT_EMAIL ? `You can also write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.` : 'The <a href="/contact">contact page</a> shows where to go for everything else.'}</p>`],
]);
const terms = legal('Terms of use', 'The rules for using Parish Yetu, in plain words.', [
  ['Using Parish Yetu', '<p>By creating an account or registering a parish you agree to these terms. If you do not agree, please do not use the service.</p>'],
  ['Your account', '<ul><li>Give your real name and correct contact details.</li><li>Join the parish you belong to.</li><li>Keep your password to yourself, and tell your parish office if you think someone else has used your account.</li></ul>'],
  ['Registering a parish', '<ul><li>You must be authorised by the parish to register it.</li><li>We verify new parishes and may ask for more information, or decline or suspend a registration that appears to be false.</li><li>The parish is responsible for the people it gives access to, for what it publishes, and for having the right to keep the information it records.</li></ul>'],
  ['What is not allowed', '<ul><li>Pretending to be another person or parish.</li><li>Looking at, copying or sharing records you have no right to.</li><li>Publishing anything unlawful, abusive or misleading.</li><li>Trying to break or overload the service.</li></ul>'],
  ['Content', '<p>Parishes and members keep the rights to what they add. You allow us to store and show it as needed to run the service.</p>'],
  ['The service', '<p>We work to keep Parish Yetu available and correct, but it is provided as it is and may sometimes be interrupted. Parishes should keep their official registers as Church law requires. Parish Yetu does not replace them.</p>'],
  ['Changes', '<p>We may update these terms. The date below shows the latest version.</p>'],
]);

export const NAV = [['/', 'Home'], ['/find', 'Find a church'], ['/members', 'For members'], ['/platform', 'For parishes'], ['/about', 'About'], ['/help', 'Help']];
export const PAGES = [
  { path: '/', dir: 'home', title: 'Parish Yetu | Your Catholic parish, online', desc: 'Find your Catholic parish, follow Mass times and homilies, send prayer intentions and stay close to your church, wherever you are.', body: home, js: ['/js/home.js'] },
  { path: '/find', title: 'Find a Catholic church | Parish Yetu', desc: 'Search the Parish Yetu directory of Catholic churches by parish name, town or diocese, visit the parish website and join your church.', body: find, js: ['/js/firebase-config.js', '/js/public.js', '/js/find.js'], fs: true },
  { path: '/members', title: 'For parishioners | Parish Yetu', desc: 'Homilies, Mass schedule, prayer requests, Mass intentions, parish events and your own sacramental records in one place.', body: members },
  { path: '/platform', title: 'For parishes | Parish Yetu', desc: 'A private online office and a public website for your Catholic parish: members, sacraments, Masses, accounts, outstations and diocesan reports.', body: platform },
  { path: '/about', title: 'About Parish Yetu', desc: 'Parish Yetu means “our parish” in Swahili: one online home for Catholic parishes, built the way the Church is organised.', body: about },
  { path: '/help', title: 'Help and questions | Parish Yetu', desc: 'How to find your parish, join your church, request a certificate, reset your password or register a parish on Parish Yetu.', body: help, ld: { '@type': 'FAQPage', mainEntity: FAQ.flatMap(x => x[1]).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) } },
  { path: '/contact', title: 'Contact | Parish Yetu', desc: 'Who to contact about your membership, a church that is not listed, registering a parish or signing in.', body: contact },
  { path: '/paisley', title: 'Paisley Kreatives Agency | Builders of Parish Yetu', desc: 'The agency that designs, builds and maintains Parish Yetu. Websites and management systems for parishes, estates, schools, shops and more.', body: paisley, ld: paisleyLd, cls: 'pk', css: '/css/paisley.css', color: '#11281E', js: ['/js/paisley.js'], header: paisleyHead, footer: paisleyFoot },
  { path: '/privacy', title: 'Privacy | Parish Yetu', desc: 'What Parish Yetu keeps about you, who can see it, where it is stored and what you can ask for.', body: privacy },
  { path: '/terms', title: 'Terms of use | Parish Yetu', desc: 'The rules for using Parish Yetu, in plain words.', body: terms },
];
