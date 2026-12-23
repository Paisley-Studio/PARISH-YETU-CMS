/* PARISH YETU - Cloudflare Worker: the platform's trusted backend.
 *
 *   POST /api/register-parish   self-service church registration and provisioning   (provision.js)
 *   POST /api/setup-parish      one-time parish setup: admin/priest adds the parish officials (setup.js)
 *   POST /api/stations          optional stations: stations, positions, leader accounts (stations.js)
 *   POST /api/account/change-password   any signed-in user changes their own password (stations.js)
 *   POST /api/account/keep-password     keep the initial password; it can be changed later (stations.js)
 *   POST /api/platform/*        super admin: approve / reject / request info / suspend / restore, support sessions (platform.js)
 *   POST /api/join/info, /api/join/apply   PUBLIC station onboarding link (no sign-in; the link key is the credential)
 *   POST /presign-upload        parish documents -> R2 (existing)
 *   POST /presign-download      parish documents <- R2 (existing)
 *   POST /presign-media         parish logo / banner -> R2 (priest / administrator)
 *   GET  /media/{key}           public parish branding images (only parishes/{id}/public/...)
 *   GET  /sitemap.xml           pages for search engines, including every published parish website
 *
 * Identity: Firebase ID tokens. Authorisation: the caller's live /users profile and parish status in
 * Firestore (custom claims are informational only and can be stale).
 */
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { verifyIdToken, getDoc, queryEq } from './firebase.js';
import { registerParish, ApiError } from './provision.js';
import { parishAction, impersonate } from './platform.js';
import { setupParish } from './setup.js';
import { stationsApi, changePassword, keepPassword, joinInfo, joinApply, websiteUploadScope } from './stations.js';

/* ---------- CORS: ALLOWED_ORIGIN may list several origins, comma separated ---------- */
/* Besides the listed origins, the platform's own hosting addresses (Firebase *.web.app / *.firebaseapp.com
 * preview channels, Vercel *.vercel.app deployments, *.parishyetu.church) and local development are allowed.
 * Every API call is authorised by a Firebase ID token in the Authorization header (never by cookies), so
 * CORS is not what protects the API; a too-narrow list only made the app fail with "Cannot reach". */
const SAFE_ORIGIN = /^(https:\/\/([a-z0-9-]+\.)*(parishyetu\.church|web\.app|firebaseapp\.com|vercel\.app)|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/i;
function allowedOrigin(env, request) {
  const list = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  const o = request.headers.get('Origin') || '';
  if (list.includes('*') && o) return o;
  return list.includes(o) || SAFE_ORIGIN.test(o) ? o : (list[0] || '');
}
function cors(env, request) {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(env, request),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}
function json(env, request, status, body) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(env, request), 'Content-Type': 'application/json' } });
}

const PUBLIC_KEY = /^parishes\/[a-z0-9][a-z0-9-]{0,79}\/public\/[A-Za-z0-9._-]{1,120}$/;
const PID = /^[A-Za-z0-9_-]{1,80}$/;
const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

function s3For(env) {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
}

export default {
  /* Any unexpected failure still answers with JSON and CORS headers. Without them the browser reports a
   * network error ("Cannot reach the PARISH YETU service") instead of the real problem. */
  async fetch(request, env, ctx) {
    try { return await handle(request, env, ctx); }
    catch (e) {
      console.error('Unhandled', request.method, new URL(request.url).pathname, e && (e.stack || e.message || String(e)));
      return json(env, request, 500, { error: 'The PARISH YETU service hit an unexpected problem. If you do not see a success message, nothing was changed; refresh and check.' });
    }
  },
};

/* Served as https://www.parishyetu.church/sitemap.xml through a rewrite in vercel.json. */
async function sitemap(env) {
  const site = 'https://www.parishyetu.church';
  const churches = (await queryEq(env, 'churchDirectory', 'status', 'active', 1000)).filter(c => c.slug && c.websitePublished === true);
  const urls = ['/', '/find', '/members', '/platform', '/about', '/help', '/contact', '/paisley', '/privacy', '/terms', '/register', '/register-parish', ...churches.map(c => '/' + encodeURIComponent(c.slug)).sort()];
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => '  <url><loc>' + site + u + '</loc></url>\n').join('') + '</urlset>\n',
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

async function handle(request, env, ctx) {
  {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, request) });
    const url = new URL(request.url);

    /* Public parish branding (logo / banner). Only keys under parishes/{id}/public/ are ever served. */
    if (request.method === 'GET' && url.pathname.startsWith('/media/')) {
      let key = '';
      try { key = decodeURIComponent(url.pathname.slice('/media/'.length)); } catch (e) { key = ''; }
      if (!PUBLIC_KEY.test(key) || key.includes('..')) return new Response('Not found', { status: 404 });
      /* Every upload gets a new key, so an image never changes: browsers and Cloudflare may keep it for good. */
      const cache = typeof caches !== 'undefined' && caches.default, cacheKey = new Request(url.origin + url.pathname);
      const hit = cache && await cache.match(cacheKey);
      if (hit) return hit;
      const signed = await getSignedUrl(s3For(env), new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key }), { expiresIn: 300 });
      const obj = await fetch(signed);
      if (!obj.ok) return new Response('Not found', { status: obj.status === 404 ? 404 : 502 });
      const headers = { 'Content-Type': obj.headers.get('Content-Type') || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' };
      if (obj.headers.get('Content-Length')) headers['Content-Length'] = obj.headers.get('Content-Length');
      const res = new Response(obj.body, { headers });
      if (cache && ctx) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }

    if (request.method === 'GET' && url.pathname === '/sitemap.xml') return sitemap(env);

    if (request.method !== 'POST') return json(env, request, 405, { error: 'Method not allowed' });

    /* ---------- public: station onboarding link (no account yet) ---------- */
    const PUBLIC = { '/api/join/info': joinInfo, '/api/join/apply': joinApply };
    if (PUBLIC[url.pathname]) {
      let body = {};
      try { body = await request.json(); } catch (e) { body = {}; }
      try { return json(env, request, 200, await PUBLIC[url.pathname](env, body)); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code, field: e.field || '' });
        console.error(url.pathname, e && e.message);
        return json(env, request, 500, { error: 'The onboarding service is temporarily unavailable. Please try again in a moment.' });
      }
    }

    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return json(env, request, 401, { error: 'Missing token' });
    const idToken = auth.slice(7);
    let user;
    try { user = await verifyIdToken(idToken, env); }
    catch (e) {
      console.error('verifyIdToken failed:', e && (e.message || String(e)));
      return json(env, request, 401, { error: 'Invalid token' });
    }
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }

    /* ---------- trusted API ---------- */
    if (url.pathname === '/api/register-parish') {
      try { return json(env, request, 200, await registerParish(env, user, body)); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code, field: e.field || '' });
        console.error('register-parish', e && e.message);
        return json(env, request, 500, { error: 'The registration service is temporarily unavailable. Please try again.' });
      }
    }

    if (url.pathname === '/api/setup-parish') {
      try { return json(env, request, 200, await setupParish(env, user, body)); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code, field: e.field || '' });
        console.error('setup-parish', e && e.message);
        return json(env, request, 500, { error: 'The setup service is temporarily unavailable. Nothing was saved; please try again.' });
      }
    }

    const TRUSTED = { '/api/stations': stationsApi, '/api/account/change-password': changePassword, '/api/account/keep-password': keepPassword };
    if (TRUSTED[url.pathname]) {
      try { return json(env, request, 200, await TRUSTED[url.pathname](env, user, body)); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code, field: e.field || '' });
        console.error(url.pathname, e && e.message);
        return json(env, request, 500, { error: 'The service is temporarily unavailable. If you do not see a success message, nothing was changed; refresh and check.' });
      }
    }

    /* ---------- platform owner (superAdmin claim) ---------- */
    const PLATFORM = { '/api/platform/parish-action': parishAction, '/api/platform/impersonate': impersonate };
    if (PLATFORM[url.pathname]) {
      try { return json(env, request, 200, await PLATFORM[url.pathname](env, user, body)); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code, field: e.field || '' });
        console.error(url.pathname, e && e.message);
        return json(env, request, 500, { error: 'The platform service is temporarily unavailable. Nothing was changed if you see this before a success message; refresh and check.' });
      }
    }

    /* ---------- parish / station website images (logo, banner, gallery) ---------- */
    if (url.pathname === '/presign-media') {
      let scope;
      try { scope = await websiteUploadScope(env, user, body); }
      catch (e) {
        if (e instanceof ApiError) return json(env, request, e.status, { error: e.message, code: e.code });
        return json(env, request, 503, { error: 'Could not verify your account. Try again.' });
      }
      const kind = ['banner', 'gallery'].includes(body.kind) ? body.kind : 'logo';
      const type = String(body.contentType || '');
      const ext = IMAGE_TYPES[type];
      const size = Number(body.size || 0);
      if (!ext) return json(env, request, 400, { error: 'Use a PNG, JPEG or WebP image.' });
      if (!(size > 0 && size <= 5 * 1024 * 1024)) return json(env, request, 400, { error: 'Images must be smaller than 5 MB.' });
      const key = 'parishes/' + scope.parishId + '/public/' + (scope.stationId ? 'st-' + scope.stationId + '-' : '') + kind + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.' + ext;
      const signed = await getSignedUrl(s3For(env), new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, ContentType: type, ContentLength: size }), { expiresIn: 600 });
      return json(env, request, 200, { url: signed, key, publicUrl: url.origin + '/media/' + key });
    }

    /* ---------- R2 file services: role, status and parish come from the live profile ---------- */
    let profile;
    try { profile = await getDoc(env, 'users/' + user.sub, idToken); }
    catch (e) { return json(env, request, 503, { error: 'Could not verify your account. Try again.' }); }
    if (!profile || profile.status !== 'active') return json(env, request, 403, { error: 'Account not active.' });
    const role = profile.role || '';
    if (!['super', 'priest', 'admin', 'secretary', 'finance'].includes(role)) return json(env, request, 403, { error: 'Not allowed' });
    // Parish staff are always confined to their own parish. Only the platform admin may name one.
    const parishId = role === 'super' ? String(body.parishId || '') : String(profile.parishId || '');
    if (!PID.test(parishId)) return json(env, request, 403, { error: 'No parish assigned' });
    let parish;
    try { parish = await getDoc(env, 'parishes/' + parishId, idToken); }
    catch (e) { return json(env, request, 503, { error: 'Could not verify the parish. Try again.' }); }
    if (!parish || (parish.status || 'active') !== 'active') return json(env, request, 403, { error: 'This parish is not active.' });

    const s3 = s3For(env);
    const prefix = 'parishes/' + parishId + '/documents/';

    if (url.pathname === '/presign-upload') {
      const key = String(body.key || '').slice(0, 400);
      const contentType = String(body.contentType || 'application/octet-stream').slice(0, 120);
      if (!key.startsWith(prefix) || key.includes('..')) return json(env, request, 400, { error: 'Bad key' });
      const signed = await getSignedUrl(s3, new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 600 });
      return json(env, request, 200, { url: signed, key });
    }

    if (url.pathname === '/presign-download') {
      const key = String(body.key || '');
      if (!key.startsWith(prefix) || key.includes('..')) return json(env, request, 400, { error: 'Bad key' });
      const signed = await getSignedUrl(s3, new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key }), { expiresIn: 3600 });
      return json(env, request, 200, { url: signed });
    }

    return json(env, request, 404, { error: 'Not found' });
  }
}
