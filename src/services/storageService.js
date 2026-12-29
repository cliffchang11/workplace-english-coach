import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirebaseServices } from './firebaseClient';

const LOCAL_DATA_PREFIX = 'fluentdesk_user_data_';
const GEMINI_KEY_STORAGE = 'fluentdesk_gemini_api_key';

export const DEFAULT_USER_STATE = {
  vocabProgress: {},
  customWords: [],
  stats: {
    streak: 0,
    lastStudyDate: null,
    todayDate: null,
    todayNewCount: 0,
    todayReviewCount: 0,
    todaySpokenCount: 0,
    totalSpokenSessions: 0,
  },
  settings: {
    dailyNewLimit: 5,
    geminiApiKey: '',
  },
  activeSession: null,
  todayCohort: null,
};

function getLocalKey(uid) {
  return `${LOCAL_DATA_PREFIX}${uid || 'local_trial'}`;
}

export function loadLocalState(uid) {
  try {
    const raw = localStorage.getItem(getLocalKey(uid));
    if (!raw) return structuredClone(DEFAULT_USER_STATE);
    const parsed = JSON.parse(raw);
    return {
      vocabProgress: parsed.vocabProgress || {},
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
      stats: { ...DEFAULT_USER_STATE.stats, ...(parsed.stats || {}) },
      settings: { ...DEFAULT_USER_STATE.settings, ...(parsed.settings || {}) },
      activeSession: parsed.activeSession || null,
      todayCohort: parsed.todayCohort || null,
    };
  } catch {
    return structuredClone(DEFAULT_USER_STATE);
  }
}

export function saveLocalState(uid, state) {
  localStorage.setItem(getLocalKey(uid), JSON.stringify(state));
}

export async function loadUserState(user) {
  const uid = user?.uid || null;
  const { db, enabled } = getFirebaseServices();

  if (!enabled || !db || !uid) {
    return { state: loadLocalState(uid), mode: 'local' };
  }

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initial = structuredClone(DEFAULT_USER_STATE);
      await setDoc(ref, initial);
      return { state: initial, mode: 'cloud' };
    }
    const data = snap.data();
    return {
      state: {
        vocabProgress: data.vocabProgress || {},
        customWords: Array.isArray(data.customWords) ? data.customWords : [],
        stats: { ...DEFAULT_USER_STATE.stats, ...(data.stats || {}) },
        settings: { ...DEFAULT_USER_STATE.settings, ...(data.settings || {}) },
        activeSession: data.activeSession || null,
        todayCohort: data.todayCohort || null,
      },
      mode: 'cloud',
    };
  } catch (err) {
    console.warn('Firestore load failed, falling back to local cache:', err);
    return {
      state: loadLocalState(uid),
      mode: 'local-fallback',
      error: err?.code || err?.message || 'Firestore 連線失敗',
    };
  }
}

export async function saveUserState(user, nextState) {
  const uid = user?.uid || null;
  // Always keep a local mirror for resilience
  saveLocalState(uid, nextState);

  const { db, enabled } = getFirebaseServices();
  if (!enabled || !db || !uid) {
    return { mode: 'local' };
  }

  try {
    const ref = doc(db, 'users', uid);
    await setDoc(ref, nextState, { merge: true });
    return { mode: 'cloud' };
  } catch (err) {
    console.warn('Firestore save failed, saved locally:', err);
    return {
      mode: 'local-fallback',
      error: err?.code || err?.message || 'Firestore 寫入失敗',
    };
  }
}

export function getGeminiApiKey(userState) {
  return userState?.settings?.geminiApiKey || localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

export function saveGeminiApiKey(key) {
  const trimmed = (key || '').trim();
  if (!trimmed) {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  } else {
    localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
  }
  return trimmed;
}

