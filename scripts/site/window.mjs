/* The stained-glass window of the sign-in and registration pages (/auth-window.svg). */
const f = n => +n.toFixed(1), pt = (r, a, cx = 200, cy = 205) => `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
const N = 16, T = Math.PI * 2 / N, ring = (r1, r2, c, off = 0) => Array.from({ length: N }, (_, i) => {
  const a = i * T + off - Math.PI / 2, b = a + T;
  return `<path fill="${c[i % c.length]}" d="M${pt(r1, a)}L${pt(r2, a)}A${r2} ${r2} 0 0 1 ${pt(r2, b)}L${pt(r1, b)}A${r1} ${r1} 0 0 0 ${pt(r1, a)}Z"/>`;
}).join('');
const petals = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<path fill="${i % 2 ? '#D9A92E' : '#F0D58A'}" d="M${pt(34, a)}Q${pt(62, a - .42)} ${pt(88, a)}Q${pt(62, a + .42)} ${pt(34, a)}Z"/>`; }).join('');
const lancet = (x, w, top, c) => { const m = x + w / 2, s = top + w * .7, h = (540 - s) / c.length;
  return `<g><clipPath id="l${x}"><path d="M${x} 540V${s}Q${x} ${top + w * .2} ${m} ${top}Q${x + w} ${top + w * .2} ${x + w} ${s}V540Z"/></clipPath><g clip-path="url(#l${x})">${c.map((k, i) => `<path fill="${k}" d="M${x} ${f(i ? s + h * i - 14 : top)}L${m} ${f(i ? s + h * i + 14 : top)}L${x + w} ${f(i ? s + h * i - 14 : top)}V540H${x}Z"/>`).join('')}</g><path fill="none" d="M${x} 540V${s}Q${x} ${top + w * .2} ${m} ${top}Q${x + w} ${top + w * .2} ${x + w} ${s}V540M${m} ${top}V540"/></g>`; };
export const windowArt = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 540"><clipPath id="o"><path d="M8 540V214C8 98 98 26 200 8c102 18 192 90 192 206v326z"/></clipPath>
<g clip-path="url(#o)" stroke="#C9A227" stroke-width="2.500" stroke-linejoin="round"><path fill="#2B0710" d="M0 0h400v540H0z"/>
${ring(150, 420, ['#7E1D2E', '#5E1322', '#8F2A3B', '#23415C'])}${ring(98, 150, ['#A8394A', '#1F5A48', '#C9A227', '#23415C'], T / 2)}<circle cx="200" cy="205" r="98" fill="#6E1725"/>${petals}
${lancet(26, 104, 356, ['#8F2A3B', '#23415C', '#C9822B'])}${lancet(148, 104, 326, ['#D9A92E', '#A8394A', '#1F5A48'])}${lancet(270, 104, 356, ['#8F2A3B', '#23415C', '#C9822B'])}
<circle cx="200" cy="205" r="33" fill="#F7E9BD"/><path fill="none" stroke="#6E1725" stroke-width="6" stroke-linecap="round" d="M200 186v39M188 199h24"/></g>
<path fill="none" stroke="#C9A227" stroke-width="7" d="M8 540V214C8 98 98 26 200 8c102 18 192 90 192 206v326"/></svg>
`;
