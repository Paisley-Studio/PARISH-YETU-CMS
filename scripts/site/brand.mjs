/* The Parish Yetu logo, drawn once and used everywhere (npm run site writes it into the pages and icon files).
 * The mark is a stained-glass church window whose stone tracery forms the Y of "Yetu".
 * The lettering is drawn to match: the A is a church arch, the Y repeats the tracery. */
const ARCH = 'M4 68V31C4 17 17 7 30 2C43 7 56 17 56 31V68Z';
const TRACERY = 'M30 68V41M30 41C19 37 9.500 28 9.500 14M30 41C41 37 50.500 28 50.500 14';

/* id keeps clip paths apart when a page shows the mark more than once */
export function mark(id, { lead = '#C9A227', cross = '#6E1725' } = {}) {
  return `<svg class="py-mark" viewBox="0 0 60 70" aria-hidden="true" focusable="false"><clipPath id="${id}"><path d="${ARCH}"/></clipPath>` +
    `<g clip-path="url(#${id})"><path fill="#F3E2AE" d="M0 0H60V41H0z"/>` +
    '<path fill="#8A2434" d="M0 10L9.500 14C9.500 28 19 37 30 41V54H0z"/><path fill="#5A111D" d="M0 27H11.500C15 33.500 21.500 38 30 41V46L0 58z"/><path fill="#A8394A" d="M0 58L30 46V70H0z"/>' +
    '<path fill="#6E1725" d="M60 10L50.500 14C50.500 28 41 37 30 41V54H60z"/><path fill="#8A2434" d="M60 27H48.500C45 33.500 38.500 38 30 41V46L60 58z"/><path fill="#6E1725" d="M60 58L30 46V70H60z"/></g>' +
    `<path d="${TRACERY}" fill="none" stroke="${lead}" stroke-width="3.600" clip-path="url(#${id})"/><path d="${ARCH}" fill="none" stroke="${lead}" stroke-width="3.600" stroke-linejoin="round"/>` +
    `<path d="M30 10.500V29M23.500 17H36.500" stroke="${cross}" stroke-width="3.600" stroke-linecap="round"/></svg>`;
}

/* One stroke per letter: [advance width, path]; capitals are 40 units high */
const L = {
  P: [23, 'M0 40V0H11A11.500 11.500 0 0 1 11 23H0'],
  A: [27, 'M0 40V21C0 10 7 4 13.500 0C20 4 27 10 27 21V40M0 27H27'],
  R: [24, 'M0 40V0H11A11.500 11.500 0 0 1 11 23H0M11 23L23.500 40'],
  I: [0, 'M0 0V40'],
  S: [22, 'M20.500 6.500C18.500 2.500 15 0 11 0C5 0 .8 4 .8 9.600C.8 21 22 17.500 22 30C22 36 17.500 40 11.200 40C5.500 40 1.500 37 0 32.500'],
  H: [25, 'M0 0V40M25 0V40M0 21H25'],
  Y: [28, 'M14 40V22M14 22C5 18.500 0 11 0 0M14 22C23 18.500 28 11 28 0'],
  E: [19, 'M19 0H0V40H19M0 20H15.500'],
  T: [26, 'M0 0H26M13 0V40'],
  U: [26, 'M0 0V27A13 13 0 0 0 26 27V0'],
};
const GAP = 11, WORD = 25;
function word(w, x) {
  let d = '';
  for (const c of w) { d += `<path d="${L[c][1]}" transform="translate(${x} 0)"/>`; x += L[c][0] + GAP; }
  return [d, x - GAP];
}
/* a = colour of PARISH, b = colour of YETU */
export function wordmark(a = 'currentColor', b = '#A98A1B', weight = 5.4) {
  const [p, end] = word('PARISH', 0), [y, w] = word('YETU', end + WORD), m = weight / 2 + .3;
  return `<svg class="py-word" viewBox="${-m} ${-m} ${w + 2 * m} ${40 + 2 * m}" aria-hidden="true" focusable="false" fill="none" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"><g stroke="${a}">${p}</g><g stroke="${b}">${y}</g></svg>`;
}
export const logo = (id, a, b) => mark(id) + wordmark(a, b);
export const appIcon = (inner = mark('i')) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#FBF6EA"/><svg x="21" y="11" width="86" height="106" viewBox="0 0 60 70">${inner.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</svg></svg>`;
