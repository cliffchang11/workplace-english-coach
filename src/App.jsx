import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  Library,
  Settings,
  LogIn,
  LogOut,
  Cloud,
  HardDrive,
} from 'lucide-react';
import {
  isCloudConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from './services/firebaseClient';
import {
  DEFAULT_USER_STATE,
  loadUserState,
  saveUserState,
  getGeminiApiKey,
  saveGeminiApiKey,
} from './services/storageService';
import { getAllVocab } from './services/vocabService';
import {
  calculateNextSRS,
  buildStudyQueue,
  updateDailyStats,
  formatDateISO,
} from './services/srsService';
import Dashboard from './components/Dashboard';
import StudyLoop from './components/StudyLoop';
import VocabManager from './components/VocabManager';
import SettingsModal from './components/SettingsModal';

export default function App() {
  const [tab, setTab] = useState('dashboard'); // 'dashboard' | 'study' | 'vocab'
  const [user, setUser] = useState(null);
  const [cloudEnabled, setCloudEnabled] = useState(() => isCloudConfigured());
  const [syncMode, setSyncMode] = useState('local');
  const [userState, setUserState] = useState(() => structuredClone(DEFAULT_USER_STATE));
  const [studyQueue, setStudyQueue] = useState([]);
  const [geminiKey, setGeminiKey] = useState(() => getGeminiApiKey());
  const [showSettings, setShowSettings] = useState(false);
  const [authError, setAuthError] = useState('');

  const refreshAuthAndData = useCallback(() => {
    setCloudEnabled(isCloudConfigured());
    return subscribeAuth(async (firebaseUser) => {
      setUser(firebaseUser);
      const { state, mode } = await loadUserState(firebaseUser);
      setUserState(state);
      setSyncMode(mode);
    });
  }, []);

  useEffect(() => {
    const unsubscribe = refreshAuthAndData();
    return () => unsubscribe?.();
  }, [refreshAuthAndData]);

  const allVocab = useMemo(
    () => getAllVocab(userState.customWords),
    [userState.customWords]
  );

  const persistState = useCallback(
    async (updater) => {
      setUserState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveUserState(user, next).then(({ mode }) => setSyncMode(mode));
        return next;
      });
    },
    [user]
  );

  const handleChangeDailyLimit = (limit) => {
    persistState((prev) => ({
      ...prev,
      settings: { ...prev.settings, dailyNewLimit: limit },
    }));
  };

  const handleStartDailyLoop = () => {
    const q = buildStudyQueue(allVocab, userState.vocabProgress, {
      newLimit: userState.settings.dailyNewLimit || 5,
      mode: 'daily',
      todayStr: formatDateISO(),
    });
    setStudyQueue(q);
    setTab('study');
  };

  const handleStartReviewOnly = () => {
    const q = buildStudyQueue(allVocab, userState.vocabProgress, {
      mode: 'review-only',
      todayStr: formatDateISO(),
    });
    setStudyQueue(q);
    setTab('study');
  };

  const handleRecordRecall = (wordId, rating, isNew) => {
    const todayStr = formatDateISO();
    persistState((prev) => {
      const prevWordProgress = prev.vocabProgress[wordId];
      const nextWordProgress = calculateNextSRS(prevWordProgress, rating, todayStr);
      const nextStats = updateDailyStats(prev.stats, {
        newLearned: isNew ? 1 : 0,
        reviewed: isNew ? 0 : 1,
        todayStr,
      });
      return {
        ...prev,
        vocabProgress: {
          ...prev.vocabProgress,
          [wordId]: nextWordProgress,
        },
        stats: nextStats,
      };
    });
  };

  const handleRecordSpoken = () => {
    const todayStr = formatDateISO();
    persistState((prev) => ({
      ...prev,
      stats: updateDailyStats(prev.stats, { spoken: 1, todayStr }),
    }));
  };

  const handleAddCustomWords = (entries) => {
    persistState((prev) => ({
      ...prev,
      customWords: [...prev.customWords, ...entries],
    }));
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleLogout = async () => {
    await signOutUser();
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <BookOpen size={22} />
          <span>FluentDesk 職場英文教練</span>
        </div>

        <nav className="nav-tabs" aria-label="主導覽">
          <button
            type="button"
            className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            <LayoutDashboard size={16} />
            學習儀表板
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === 'vocab' ? 'active' : ''}`}
            onClick={() => setTab('vocab')}
          >
            <Library size={16} />
            字庫管理 ({allVocab.length})
          </button>
        </nav>

        <div className="auth-area">
          <span className={`badge ${syncMode === 'cloud' ? 'cloud' : 'local'}`}>
            {syncMode === 'cloud' ? <Cloud size={13} /> : <HardDrive size={13} />}
            {syncMode === 'cloud' ? 'Firebase 雲端同步' : '本機試用模式'}
          </span>

          {cloudEnabled &&
            (user ? (
              <button type="button" className="btn" onClick={handleLogout}>
                <LogOut size={15} />
                {user.displayName || '登出'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={handleGoogleLogin}>
                <LogIn size={15} />
                Google 登入
              </button>
            ))}

          <button
            type="button"
            className="btn"
            aria-label="開啟設定"
            onClick={() => setShowSettings(true)}
          >
            <Settings size={16} />
            設定
          </button>
        </div>
      </header>

      <main className="main-container">
        {authError && <div className="alert warning">{authError}</div>}

        {tab === 'dashboard' && (
          <Dashboard
            allVocab={allVocab}
            userState={userState}
            onChangeDailyLimit={handleChangeDailyLimit}
            onStartDailyLoop={handleStartDailyLoop}
            onStartReviewOnly={handleStartReviewOnly}
          />
        )}

        {tab === 'study' && (
          <StudyLoop
            queue={studyQueue}
            vocabProgress={userState.vocabProgress}
            geminiApiKey={geminiKey}
            onRecordRecall={handleRecordRecall}
            onRecordSpoken={handleRecordSpoken}
            onExit={() => setTab('dashboard')}
          />
        )}

        {tab === 'vocab' && (
          <VocabManager
            allVocab={allVocab}
            vocabProgress={userState.vocabProgress}
            onAddCustomWords={handleAddCustomWords}
          />
        )}
      </main>

      {showSettings && (
        <SettingsModal
          geminiKey={geminiKey}
          onSaveGeminiKey={(k) => {
            saveGeminiApiKey(k);
            setGeminiKey(k);
          }}
          onFirebaseConfigChanged={() => {
            refreshAuthAndData();
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

