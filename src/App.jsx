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
import {
  getAllVocab,
  loadVocab7000,
  createCustomWordEntry,
} from './services/vocabService';
import {
  calculateNextSRS,
  buildStudyQueue,
  getRemainingDailyNewCount,
  updateDailyStats,
  formatDateISO,
  addDaysISO,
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
  const [resumeSessionData, setResumeSessionData] = useState(null);
  const [vocab7000, setVocab7000] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');

  const refreshAuthAndData = useCallback(() => {
    setCloudEnabled(isCloudConfigured());
    return subscribeAuth(
      async (firebaseUser) => {
        setUser(firebaseUser);
        if (firebaseUser) {
          setAuthError('');
        }
        const { state, mode, error } = await loadUserState(firebaseUser);
        setUserState(state);
        setSyncMode(mode);
        setSyncError(
          mode === 'local-fallback'
            ? `已登入 Google，但 Firestore 雲端同步失敗（${error || '請確認已在 Firebase Console 建立 Firestore Database 並發布安全規則'}），目前暫存於本機。`
            : ''
        );
      },
      (errMsg) => {
        setAuthError(errMsg);
      }
    );
  }, []);

  useEffect(() => {
    const unsubscribe = refreshAuthAndData();
    loadVocab7000().then((list) => setVocab7000(list));
    return () => unsubscribe?.();
  }, [refreshAuthAndData]);

  const geminiKey = getGeminiApiKey(userState);

  const allVocab = useMemo(
    () => getAllVocab(userState.customWords, vocab7000),
    [userState.customWords, vocab7000]
  );

  const persistState = useCallback(
    async (updater) => {
      setUserState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveUserState(user, next).then(({ mode, error }) => {
          setSyncMode(mode);
          if (mode === 'local-fallback') {
            setSyncError(
              `Firestore 寫入失敗（${error || '權限不足或資料庫未建立'}），已先暫存於本機。`
            );
          } else if (mode === 'cloud') {
            setSyncError('');
          }
        });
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

  const handleStartDailyLoop = (category = 'all') => {
    const todayStr = formatDateISO();
    if (category !== 'all') {
      const targetVocab = allVocab.filter((w) => (w.category || 'custom') === category);
      const q = buildStudyQueue(targetVocab, userState.vocabProgress, {
        newLimit: userState.settings.dailyNewLimit || 5,
        mode: 'daily',
        todayStr,
      });
      setResumeSessionData(null);
      setStudyQueue(q);
      setTab('study');
      return;
    }

    const dailyLimit = userState.settings.dailyNewLimit || 5;
    const byId = new Map(allVocab.map((w) => [w.id, w]));

    // 1. 保留今日既有的 cohort 與今天已評分過的單字
    const existingIds =
      userState.todayCohort?.date === todayStr && Array.isArray(userState.todayCohort.wordIds)
        ? userState.todayCohort.wordIds.filter((id) => byId.has(id))
        : [];
    const learnedTodayIds = allVocab
      .filter((w) => userState.vocabProgress[w.id]?.lastReviewed === todayStr)
      .map((w) => w.id);

    const cohortIdSet = new Set([...existingIds, ...learnedTodayIds]);
    let cohortWords = Array.from(cohortIdSet)
      .map((id) => byId.get(id))
      .filter(Boolean)
      .slice(0, dailyLimit);

    // 2. 若不足每日設定數量，只補全新單字至 dailyLimit（複習字由「獨立複習入口」處理，不混入今日新字組）
    if (cohortWords.length < dailyLimit) {
      const candidates = buildStudyQueue(
        allVocab.filter((w) => !cohortIdSet.has(w.id)),
        userState.vocabProgress,
        {
          newLimit: dailyLimit - cohortWords.length,
          mode: 'daily',
          todayStr,
          includeDue: false,
        }
      );
      for (const w of candidates) {
        if (cohortWords.length >= dailyLimit) break;
        if (!cohortIdSet.has(w.id)) {
          cohortIdSet.add(w.id);
          cohortWords.push(w);
        }
      }
    }

    const nextCohortIds = cohortWords.map((w) => w.id);
    persistState((prev) => ({
      ...prev,
      todayCohort: { date: todayStr, wordIds: nextCohortIds },
    }));

    // 3. 前面今日已學過的字標記為已評分（圓點顯示打勾，可隨時點回去看），游標自動停在第一個未評分單字
    const ratedMap = {};
    const revealedMap = {};
    cohortWords.forEach((w) => {
      if (userState.vocabProgress[w.id]?.lastReviewed === todayStr) {
        ratedMap[w.id] = 'done';
        revealedMap[w.id] = true;
      }
    });
    const firstUnratedIdx = cohortWords.findIndex((w) => !ratedMap[w.id]);

    setResumeSessionData({
      date: todayStr,
      queueIds: nextCohortIds,
      phase: 'recall',
      index: firstUnratedIdx === -1 ? 0 : firstUnratedIdx,
      ratedMap,
      revealedMap,
      spokenDoneMap: {},
    });
    setStudyQueue(cohortWords);
    setTab('study');
  };

  const handleStartExtraLoop = () => {
    const q = buildStudyQueue(allVocab, userState.vocabProgress, {
      newLimit: 5,
      mode: 'daily',
      todayStr: formatDateISO(),
    });
    setResumeSessionData(null);
    setStudyQueue(q);
    setTab('study');
  };

  const handleResumeSession = () => {
    const session = userState.activeSession;
    if (!session || !Array.isArray(session.queueIds)) return;
    const todayStr = formatDateISO();
    const dailyLimit = userState.settings.dailyNewLimit || 5;
    const byId = new Map(allVocab.map((w) => [w.id, w]));

    const sessionIds = session.queueIds.filter((id) => byId.has(id));
    const learnedTodayIds = allVocab
      .filter((w) => userState.vocabProgress[w.id]?.lastReviewed === todayStr)
      .map((w) => w.id);

    // 若舊的 activeSession 少於今日設定單位，自動併入今日已學單字並補齊至 dailyLimit
    const mergedSet = new Set([...learnedTodayIds, ...sessionIds]);
    const restoredQueue = Array.from(mergedSet)
      .map((id) => byId.get(id))
      .filter(Boolean);

    if (restoredQueue.length < dailyLimit) {
      const extra = buildStudyQueue(
        allVocab.filter((w) => !mergedSet.has(w.id)),
        userState.vocabProgress,
        { newLimit: dailyLimit - restoredQueue.length, mode: 'daily', todayStr }
      );
      for (const w of extra) {
        if (restoredQueue.length >= dailyLimit) break;
        if (!mergedSet.has(w.id)) {
          mergedSet.add(w.id);
          restoredQueue.push(w);
        }
      }
    }

    if (restoredQueue.length === 0) return;

    const mergedRated = { ...(session.ratedMap || {}) };
    const mergedRevealed = { ...(session.revealedMap || {}) };
    learnedTodayIds.forEach((id) => {
      if (!mergedRated[id]) mergedRated[id] = 'done';
      mergedRevealed[id] = true;
    });

    setResumeSessionData({
      ...session,
      queueIds: restoredQueue.map((w) => w.id),
      ratedMap: mergedRated,
      revealedMap: mergedRevealed,
    });
    setStudyQueue(restoredQueue);
    setTab('study');
  };

  const handleStartLevelUnitLoop = (level, unit = null) => {
    const targetVocab = allVocab.filter(
      (w) => w.level === level && (unit === null || w.unit === unit)
    );
    const q = buildStudyQueue(targetVocab, userState.vocabProgress, {
      newLimit: unit ? 25 : userState.settings.dailyNewLimit || 5,
      mode: 'daily',
      todayStr: formatDateISO(),
    });
    setResumeSessionData(null);
    setStudyQueue(q);
    setTab('study');
  };

  const handleStartReviewMode = (reviewMode) => {
    const q = buildStudyQueue(allVocab, userState.vocabProgress, {
      mode: reviewMode,
      todayStr: formatDateISO(),
    });
    setResumeSessionData(null);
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

  const handleAddWordToReview = (wordInfo) => {
    const todayStr = formatDateISO();
    persistState((prev) => {
      if (wordInfo.id && prev.vocabProgress[wordInfo.id]) {
        return prev;
      }
      if (wordInfo.id) {
        return {
          ...prev,
          vocabProgress: {
            ...prev.vocabProgress,
            [wordInfo.id]: calculateNextSRS(null, 'again', todayStr),
          },
        };
      }
      const entry = createCustomWordEntry({
        term: wordInfo.term,
        meaning: wordInfo.meaning,
        pos: wordInfo.pos || 'v./n.',
        example: wordInfo.example || '',
      });
      return {
        ...prev,
        customWords: [...prev.customWords, entry],
        vocabProgress: {
          ...prev.vocabProgress,
          [entry.id]: calculateNextSRS(null, 'again', todayStr),
        },
      };
    });
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      if (err?.code === 'auth/popup-blocked') {
        setAuthError(
          '瀏覽器封鎖了 Google 登入彈出視窗！請點擊網址列右側的「封鎖彈出式視窗」圖示並選擇「永遠允許」，再點一次「Google 登入」即可。'
        );
      } else {
        setAuthError(err?.message || 'Google 登入失敗，請稍後再試。');
      }
    }
  };

  const handleLogout = async () => {
    await signOutUser();
  };

  const handleResetTodayProgress = () => {
    const todayStr = formatDateISO();
    const yesterdayStr = addDaysISO(todayStr, -1);
    persistState((prev) => {
      const nextProgress = {};
      for (const [id, p] of Object.entries(prev.vocabProgress || {})) {
        if (p?.lastReviewed === todayStr) {
          // 若是今天才初次學習的字（repetitions <= 1 且 lapses === 0 或無昨日歷史），移出今日進度變回新字
          if ((p.repetitions || 0) <= 1 && (p.lapses || 0) === 0) {
            continue;
          }
          nextProgress[id] = {
            ...p,
            lastReviewed: yesterdayStr,
            dueDate: todayStr,
          };
        } else {
          nextProgress[id] = p;
        }
      }
      return {
        ...prev,
        vocabProgress: nextProgress,
        todayCohort: null,
        activeSession: null,
        stats: {
          ...prev.stats,
          lastStudyDate:
            prev.stats.lastStudyDate === todayStr ? yesterdayStr : prev.stats.lastStudyDate,
          todayDate: null,
          todayNewCount: 0,
          todayReviewCount: 0,
          todaySpokenCount: 0,
        },
      };
    });
    setResumeSessionData(null);
    setStudyQueue([]);
    setTab('dashboard');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img
            src="/favicon.svg"
            alt="FluentDesk Logo"
            width={28}
            height={28}
            style={{ borderRadius: 7 }}
          />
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
        {syncError && <div className="alert danger">{syncError}</div>}

        {tab === 'dashboard' && (
          <Dashboard
            allVocab={allVocab}
            userState={userState}
            onChangeDailyLimit={handleChangeDailyLimit}
            onStartDailyLoop={() => handleStartDailyLoop('all')}
            onResumeSession={handleResumeSession}
            onStartDueReview={() => handleStartReviewMode('due-only')}
            onStartAllLearnedReview={() => handleStartReviewMode('all-learned')}
          />
        )}

        {tab === 'study' && (
          <StudyLoop
            queue={studyQueue}
            allVocab={allVocab}
            vocabProgress={userState.vocabProgress}
            geminiApiKey={geminiKey}
            initialSession={resumeSessionData}
            onSessionChange={(sessionPayload) => {
              persistState((prev) => ({
                ...prev,
                activeSession: {
                  ...sessionPayload,
                  date: formatDateISO(),
                },
              }));
            }}
            onSessionComplete={() => {
              setResumeSessionData(null);
              persistState((prev) => ({
                ...prev,
                activeSession: null,
              }));
            }}
            onRecordRecall={handleRecordRecall}
            onRecordSpoken={handleRecordSpoken}
            onAddWordToReview={handleAddWordToReview}
            onExit={() => setTab('dashboard')}
          />
        )}

        {tab === 'vocab' && (
          <VocabManager
            allVocab={allVocab}
            vocabProgress={userState.vocabProgress}
            onAddCustomWords={handleAddCustomWords}
            onStartCategoryLoop={(catId) => handleStartDailyLoop(catId)}
            onStartLevelUnitLoop={handleStartLevelUnitLoop}
          />
        )}
      </main>

      {showSettings && (
        <SettingsModal
          geminiKey={geminiKey}
          onSaveGeminiKey={(k) => {
            const clean = saveGeminiApiKey(k);
            persistState((prev) => ({
              ...prev,
              settings: { ...prev.settings, geminiApiKey: clean },
            }));
          }}
          onResetToday={handleResetTodayProgress}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

