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
} from '../services/firebaseClient';

describe('Firebase Google 登入彈窗封鎖降級測試', () => {
  beforeEach(async () => {
    localStorage.clear();
    mockSignInWithPopup.mockReset();
    mockSignInWithRedirect.mockReset();
    await resetFirebaseServices();
    saveFirebaseConfig({ apiKey: 'test-key', projectId: 'test-project' });
  });

  it('當 signInWithPopup 遇到 auth/popup-blocked 時自動改用 signInWithRedirect', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);

    const res = await signInWithGoogle();
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
    expect(res).toBeNull();
  });

  it('當遭遇其他非彈窗錯誤時正常拋出錯誤', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/network-request-failed' });

    await expect(signInWithGoogle()).rejects.toEqual({
      code: 'auth/network-request-failed',
    });
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });
});
