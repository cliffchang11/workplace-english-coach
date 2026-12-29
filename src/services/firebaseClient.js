import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const CONFIG_STORAGE_KEY = 'fluentdesk_firebase_config';

export function getEnvFirebaseConfig() {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  };
}

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveFirebaseConfig(config) {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export function clearSavedFirebaseConfig() {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
}

export function getActiveFirebaseConfig() {
  const saved = getSavedFirebaseConfig();
  if (saved && saved.apiKey && saved.projectId) {
    return saved;
  }
  const envCfg = getEnvFirebaseConfig();
  if (envCfg.apiKey && envCfg.projectId) {
    return envCfg;
  }
  return null;
}

export function isCloudConfigured() {
  const cfg = getActiveFirebaseConfig();
  return Boolean(cfg && cfg.apiKey && cfg.projectId);
}

let cachedApp = null;
let cachedAuth = null;
let cachedDb = null;

export function getFirebaseServices() {
  const cfg = getActiveFirebaseConfig();
  if (!cfg) {
    return { app: null, auth: null, db: null, enabled: false };
  }

  if (cachedApp && cachedAuth && cachedDb) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb, enabled: true };
  }

  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(cfg);
  cachedAuth = getAuth(cachedApp);
  cachedDb = getFirestore(cachedApp);

  return { app: cachedApp, auth: cachedAuth, db: cachedDb, enabled: true };
}

export async function resetFirebaseServices() {
  if (cachedApp) {
    await deleteApp(cachedApp).catch(() => {});
  }
  cachedApp = null;
  cachedAuth = null;
  cachedDb = null;
}

const REDIRECT_PENDING_KEY = 'fluentdesk_redirect_pending';

export async function signInWithGoogle({ useRedirect = false } = {}) {
  const { auth, enabled } = getFirebaseServices();
  if (!enabled || !auth) {
    throw new Error('尚未設定 Firebase 專案連線資訊，目前處於本機試用模式。');
  }
  const provider = new GoogleAuthProvider();
  if (useRedirect) {
    sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    await signInWithRedirect(auth, provider);
    return null;
  }
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser() {
  const { auth, enabled } = getFirebaseServices();
  if (enabled && auth) {
    await firebaseSignOut(auth);
  }
}

export function subscribeAuth(callback, onError) {
  const { auth, enabled } = getFirebaseServices();
  if (!enabled || !auth) {
    callback(null);
    return () => {};
  }

  getRedirectResult(auth)
    .then((res) => {
      const wasPending = sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      if (wasPending && !res?.user && !auth.currentUser) {
        onError?.(
          '跳轉登入回來後未取得 Google 帳號（常見原因：瀏覽器封鎖了跨網域第三方 Cookie）。請在網址列允許彈出式視窗後，直接點擊右上角「Google 登入」。'
        );
      }
    })
    .catch((err) => {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      onError?.(`Google 跳轉登入失敗：${err?.message || err}`);
    });

  return onAuthStateChanged(auth, callback);
}

