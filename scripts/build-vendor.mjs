/* Rebuilds js/vendor/firebase-<version>.js. Only needed when upgrading Firebase:
 *   npm install --no-save firebase@10.14.1 esbuild && node scripts/build-vendor.mjs && node scripts/stamp.mjs */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
const v = JSON.parse(readFileSync(new URL('../node_modules/firebase/package.json', import.meta.url))).version;
await build({ entryPoints: ['scripts/firebase-entry.mjs'], bundle: true, minify: true, format: 'iife', target: 'es2019', platform: 'browser',
  mainFields: ['browser', 'module', 'main'], conditions: ['browser'], legalComments: 'none', outfile: 'js/vendor/firebase-' + v + '.js' });
console.log('js/vendor/firebase-' + v + '.js built');
