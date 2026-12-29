import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSignInWithPopup = vi.fn();
const mockSignInWithRedirect = vi.fn();
const mockGetRedirectResult = vi.fn().mockResolvedValue(null);

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({ name: 'mock-app' })),
  getApps: vi.fn(() => []),
  deleteApp: vi.fn(() => Promise.resolve()),
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({ currentUser: null })),
  GoogleAuthProvider: vi.fn(() => ({})),
  signInWithPopup: (...args) => mockSignInWithPopup(...args),
  signInWithRedirect: (...args) => mockSignInWithRedirect(...args),
  getRedirectResult: (...args) => mockGetRedirectResult(...args),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(() => () => {}),
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
}));

import {
  saveFirebaseConfig,
  resetFirebaseServices,
  signInWithGoogle,
  subscribeAuth,
} from '../services/firebaseClient';

describe('Firebase Google 登入模式與錯誤回饋測試', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    mockSignInWithPopup.mockReset();
    mockSignInWithRedirect.mockReset();
    mockGetRedirectResult.mockReset();
    mockGetRedirectResult.mockResolvedValue(null);
    await resetFirebaseServices();
    saveFirebaseConfig({ apiKey: 'test-key', projectId: 'test-project' });
  });

  it('預設使用 signInWithPopup，遇到 popup-blocked 時拋出錯誤讓 UI 明確引導', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });

    await expect(signInWithGoogle()).rejects.toEqual({
      code: 'auth/popup-blocked',
    });
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });

  it('指定 useRedirect=true 時呼叫 signInWithRedirect 並標記 pending', async () => {
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);

    await signInWithGoogle({ useRedirect: true });
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('fluentdesk_redirect_pending')).toBe('1');
  });

  it('跳轉回來若因跨站 Cookie 封鎖導致未取得帳號時，透過 onError 回報清楚訊息', async () => {
    sessionStorage.setItem('fluentdesk_redirect_pending', '1');
    mockGetRedirectResult.mockResolvedValueOnce(null);

    const onError = vi.fn();
    subscribeAuth(vi.fn(), onError);

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
    });
    expect(onError.mock.calls[0][0]).toContain('第三方 Cookie');
  });
});
