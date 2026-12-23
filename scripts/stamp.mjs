/* Adds ?v=<content hash> to every /js and /css address used by the pages, so browsers can keep those files for a
 * year and still get a new one the moment it changes.   After editing js/ or css/:  npm run stamp
 *   node scripts/stamp.mjs --check   fails when a page is out of date (part of npm test) */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), check = process.argv.includes('--check');
const SKIP = new Set(['node_modules', 'r2-worker', 'docs', 'scripts', 'tests', 'PAMELA-WEB-APP']);
const pages = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (SKIP.has(e.name) || e.name.startsWith('.') ? [] : pages(join(dir, e.name))) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
const seen = {}, stale = [];
const hash = p => {
  if (!existsSync(join(root, p))) throw new Error('Page refers to a missing file: ' + p);
  /* Line endings differ between Windows and git checkouts; the hash must not. */
  return seen[p] ||= createHash('sha256').update(readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 10);
};
for (const f of pages(root)) {
  const s = readFileSync(f, 'utf8');
  const out = s.replace(/(["'])(\/(?:js|css)\/[\w./-]+\.(?:js|css))(?:\?v=\w+)?\1/g, (m, q, p) => q + p + '?v=' + hash(p) + q);
  if (out !== s) { stale.push(f); if (!check) writeFileSync(f, out); }
}
if (check && stale.length) { console.error('Out of date, run "npm run stamp":\n' + stale.join('\n')); process.exit(1); }
console.log(check ? 'Page versions are up to date.' : stale.length + ' page(s) stamped.');
