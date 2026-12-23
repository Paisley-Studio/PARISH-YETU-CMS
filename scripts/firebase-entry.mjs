/* Source of js/vendor/firebase-<version>.js (built by scripts/build-vendor.mjs).
 * Same compat API as the three gstatic.com files it replaces, in one same-origin file, with one difference:
 * Auth is initialised WITHOUT a popup/redirect resolver. With it, phones and Safari wait for a hidden Google
 * sign-in iframe to load on every page before the SDK reports who is signed in. The compat layer still passes the
 * resolver explicitly to signInWithPopup / signInWithRedirect / getRedirectResult, so Google sign-in is unchanged. */
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  browserPopupRedirectResolver, debugErrorMap, _getInstance } from '@firebase/auth/internal';

self.firebase = firebase;
self.FirebaseBoot = {
  auth(app) {
    const all = [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence];
    let saved = '';
    try { saved = sessionStorage.getItem('firebase:persistence:' + app.options.apiKey + ':' + app.name) || ''; } catch (e) {}
    const persistence = saved.includes('SESSION') || saved.includes('session') ? [browserSessionPersistence, ...all.slice(0, 2)] : all;
    initializeAuth(app._delegate, { persistence, errorMap: debugErrorMap });
    return firebase.auth();
  },
  /* Pages with a Google button call this after start-up, so the popup opens inside the click (Safari blocks it otherwise). */
  warmPopup(auth) { return _getInstance(browserPopupRedirectResolver)._initialize(auth._delegate).catch(() => {}); },
  /* True only when this tab is coming back from a Google redirect. */
  redirectPending() { try { return Object.keys(sessionStorage).some(k => k.indexOf('firebase:pendingRedirect') === 0); } catch (e) { return true; } }
};
