import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Volume2,
  Eye,
  Mic,
  MicOff,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  MessageSquare,
} from 'lucide-react';
import {
  speakEnglish,
  startEnglishRecognition,
  evaluateSpokenResponse,
  isSpeechRecognitionSupported,
} from '../services/speechService';
import {
  requestGeminiSpeakingFeedback,
  requestGeminiWordEnrichment,
  requestGeminiMicroStory,
  requestGeminiWordLookup,
} from '../services/geminiService';
import { findWordInVocab } from '../services/vocabService';

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildClozeSentence(example, word) {
  if (!example || !word) return example;
  const candidates = [word.term, ...(word.keywords || [])].filter(Boolean);
  for (const kw of candidates) {
    const regex = new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'gi');
    if (regex.test(example)) {
      return example.replace(regex, '______');
    }
  }
  return example;
}

function HighlightedExample({ example, word }) {
  if (!example || !word) return <span>{example}</span>;
  const candidates = Array.from(
    new Set([word.term, ...(word.keywords || [])].filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  if (candidates.length === 0) return <span>{example}</span>;

  const pattern = new RegExp(
    `(\\b(?:${candidates.map(escapeRegExp).join('|')})\\b)`,
    'gi'
  );
  const parts = example.split(pattern);

  return (
    <span>
      {parts.map((part, idx) => {
        const isMatch = candidates.some(
          (kw) => kw.toLowerCase() === part.toLowerCase()
        );
        return isMatch ? (
          <mark key={idx} className="highlight-term">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </span>
  );
}

function HighlightedStory({ text, words, onWordClick }) {
  if (!text) return null;
  const candidates = Array.from(
    new Set(
      (words || [])
        .flatMap((w) => [w.term, ...(w.keywords || [])])
        .filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length);

  const pattern =
    candidates.length > 0
      ? new RegExp(
          `(\\b(?:${candidates.map(escapeRegExp).join('|')})\\b|[A-Za-z]+(?:'[A-Za-z]+)?)`,
          'gi'
        )
      : /([A-Za-z]+(?:'[A-Za-z]+)?)/g;
  const parts = text.split(pattern);

  return (
    <span>
      {parts.map((part, idx) => {
        if (!part) return null;
        const isTarget = candidates.some(
          (kw) => kw.toLowerCase() === part.toLowerCase()
        );
        if (isTarget) {
          return (
            <mark
              key={idx}
              className="highlight-term clickable-word"
              onClick={() => onWordClick?.(part)}
            >
              {part}
            </mark>
          );
        }
        if (/^[A-Za-z]+(?:'[A-Za-z]+)?$/.test(part)) {
          return (
            <span
              key={idx}
              className="clickable-word"
              title="點擊查詢單字並可加入複習"
              onClick={() => onWordClick?.(part)}
            >
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}

export default function StudyLoop({
  queue,
  allVocab = [],
  vocabProgress,
  geminiApiKey,
  initialSession,
  onSessionChange,
  onSessionComplete,
  onRecordRecall,
  onRecordSpoken,
  onAddWordToReview,
  onExit,
}) {
  const [phase, setPhase] = useState(initialSession?.phase || 'recall'); // 'recall' | 'micro-reading' | 'speaking-warmup' | 'speaking-prompt' | 'completed'
  const [index, setIndex] = useState(initialSession?.index || 0);
  const [revealedMap, setRevealedMap] = useState(initialSession?.revealedMap || {});
  const [ratedMap, setRatedMap] = useState(initialSession?.ratedMap || {});

  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [evalResult, setEvalResult] = useState(null);
  const [aiFeedback, setAiFeedback] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [spokenDoneMap, setSpokenDoneMap] = useState(initialSession?.spokenDoneMap || {});
  const [enrichedMap, setEnrichedMap] = useState({});
  const [enrichLoading, setEnrichLoading] = useState(false);
  const [microStory, setMicroStory] = useState(null);
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyError, setStoryError] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupAddedMap, setLookupAddedMap] = useState({});

  const recognitionRef = useRef(null);

  const rawWord = queue?.[index];
  const currentWord =
    rawWord && enrichedMap[rawWord.id]
      ? { ...rawWord, ...enrichedMap[rawWord.id] }
      : rawWord;
  const isRevealed = currentWord ? Boolean(revealedMap[currentWord.id]) : false;

  const handleEnrichWord = async () => {
    if (!currentWord || !geminiApiKey) return;
    setEnrichLoading(true);
    try {
      const enriched = await requestGeminiWordEnrichment({
        apiKey: geminiApiKey,
        word: currentWord,
      });
      if (enriched) {
        setEnrichedMap((prev) => ({ ...prev, [currentWord.id]: enriched }));
      }
    } catch (err) {
      setAiError(err.message);
    } finally {
      setEnrichLoading(false);
    }
  };

  const resetSpeakingState = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop?.();
      recognitionRef.current = null;
    }
    setIsListening(false);
    setTranscript('');
    setSpeechError('');
    setEvalResult(null);
    setAiFeedback('');
    setAiError('');
  }, []);

  const handleGoToIndex = useCallback(
    (nextIdx) => {
      if (!queue || nextIdx < 0 || nextIdx >= queue.length) return;
      if (phase !== 'recall') {
        resetSpeakingState();
        setPhase('speaking-warmup');
      }
      setIndex(nextIdx);
    },
    [queue, phase, resetSpeakingState]
  );

  const handleRate = useCallback(
    (rating) => {
      if (!currentWord) return;
      const isNew = !vocabProgress[currentWord.id];
      onRecordRecall(currentWord.id, rating, isNew);

      const nextRated = { ...ratedMap, [currentWord.id]: rating };
      setRatedMap(nextRated);

      // 優先往後找尚未評分的單字，若後面都評過再從頭找前面跳過的未評分單字
      let nextUnratedIdx = -1;
      for (let i = index + 1; i < queue.length; i += 1) {
        if (!nextRated[queue[i].id]) {
          nextUnratedIdx = i;
          break;
        }
      }
      if (nextUnratedIdx === -1) {
        for (let i = 0; i < index; i += 1) {
          if (!nextRated[queue[i].id]) {
            nextUnratedIdx = i;
            break;
          }
        }
      }

      if (nextUnratedIdx !== -1) {
        setIndex(nextUnratedIdx);
      }
      // 所有單字評分完畢後停留在當前卡片，不自動跳轉階段，由使用者主動點擊「進入下一階段」按鈕
    },
    [currentWord, vocabProgress, onRecordRecall, ratedMap, index, queue]
  );

  useEffect(() => {
    if (!queue || queue.length === 0) return;
    if (phase === 'completed') return;
    onSessionChange?.({
      queueIds: queue.map((w) => w.id),
      phase,
      index,
      revealedMap,
      ratedMap,
      spokenDoneMap,
    });
  }, [queue, phase, index, revealedMap, ratedMap, spokenDoneMap]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleGoToIndex(index - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleGoToIndex(index + 1);
      } else if (phase === 'recall' && currentWord) {
        if (e.code === 'Space' && !isRevealed) {
          e.preventDefault();
          setRevealedMap((prev) => ({ ...prev, [currentWord.id]: true }));
        } else if (isRevealed) {
          if (e.key === '1') handleRate('again');
          else if (e.key === '2') handleRate('hard');
          else if (e.key === '3') handleRate('good');
          else if (e.key === '4') handleRate('easy');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, index, currentWord, isRevealed, handleGoToIndex, handleRate]);

  if (!queue || queue.length === 0) {
    return (
      <div className="card">
        <h2>目前沒有待學習或待複習的單字</h2>
        <p style={{ color: 'var(--text-muted)' }}>
          你可以到「字庫管理」新增自己的單字，或明天再回來複習。
        </p>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          返回儀表板
        </button>
      </div>
    );
  }

  const handleToggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop?.();
      setIsListening(false);
      return;
    }
    setSpeechError('');
    setIsListening(true);
    recognitionRef.current = startEnglishRecognition({
      onResult: (text) => {
        setTranscript(text);
      },
      onError: (msg) => {
        setSpeechError(msg);
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  const handleCheckSpeaking = async () => {
    const res = evaluateSpokenResponse(transcript, currentWord);
    setEvalResult(res);

    if (res.passed) {
      if (!spokenDoneMap[currentWord.id]) {
        onRecordSpoken();
        setSpokenDoneMap((prev) => ({ ...prev, [currentWord.id]: true }));
      }
      if (geminiApiKey) {
        setAiLoading(true);
        setAiError('');
        try {
          const fb = await requestGeminiSpeakingFeedback({
            apiKey: geminiApiKey,
            targetWord: currentWord,
            userSentence: transcript,
          });
          setAiFeedback(fb || '');
        } catch (err) {
          setAiError(err.message);
        } finally {
          setAiLoading(false);
        }
      }
    }
  };

  const handleNextSpeaking = () => {
    resetSpeakingState();
    if (index + 1 < queue.length) {
      setIndex(index + 1);
      setPhase('speaking-warmup');
    } else {
      setPhase('completed');
      onSessionComplete?.();
    }
  };

  const handleGenerateMicroStory = async () => {
    if (!geminiApiKey || !queue?.length) return;
    setStoryLoading(true);
    setStoryError('');
    setLookupResult(null);
    try {
      const story = await requestGeminiMicroStory({
        apiKey: geminiApiKey,
        words: queue,
      });
      setMicroStory(story);
    } catch (err) {
      setStoryError(err.message);
    } finally {
      setStoryLoading(false);
    }
  };

  const handleLookupStoryWord = async (rawToken) => {
    const clean = (rawToken || '').trim();
    if (!clean) return;
    speakEnglish(clean);

    const localMatch = findWordInVocab(allVocab, clean);
    if (localMatch) {
      setLookupResult(localMatch);
      return;
    }

    if (!geminiApiKey) {
      setLookupResult({
        term: clean,
        pos: '',
        meaning: '內建字庫未收錄此詞形（填入 Gemini API Key 可即時查詢）',
      });
      return;
    }

    setLookupLoading(true);
    setLookupResult({ term: clean, pos: '', meaning: '正在查詢...' });
    try {
      const aiRes = await requestGeminiWordLookup({
        apiKey: geminiApiKey,
        term: clean,
      });
      if (aiRes) setLookupResult(aiRes);
    } catch (err) {
      setLookupResult({ term: clean, pos: '', meaning: err.message });
    } finally {
      setLookupLoading(false);
    }
  };

  const allRated = queue.every((w) => Boolean(ratedMap[w.id]));
  const hasMicroReading = Boolean(geminiApiKey);
  const totalStageCount = hasMicroReading ? 3 : 2;

  const totalSteps = queue.length * 2;
  const completedSteps =
    phase === 'recall'
      ? Object.keys(ratedMap).length
      : phase === 'micro-reading'
        ? queue.length
        : phase === 'completed'
          ? totalSteps
          : queue.length + index + (phase === 'speaking-prompt' ? 0.5 : 0);
  const progressPct = Math.min(100, Math.round((completedSteps / totalSteps) * 100));

  if (phase === 'completed') {
    const spokenCount = Object.keys(spokenDoneMap).length;
    return (
      <div className="card study-card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
        <CheckCircle2 size={52} color="#15803d" />
        <h2 style={{ marginBottom: '0.4rem' }}>本輪「單字＋口說」閉環完成！</h2>
        <p style={{ color: 'var(--text-muted)' }}>
          你完成了 <strong>{queue.length}</strong> 個單字的主動回憶，並通過了{' '}
          <strong>{spokenCount}</strong> 句職場情境口說練習。
        </p>
        <div className="row-actions" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={onExit}>
            返回儀表板
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="row-between" style={{ marginBottom: '0.6rem' }}>
        <button type="button" className="btn" onClick={onExit}>
          <ArrowLeft size={16} />
          結束本次練習
        </button>

        {phase !== 'micro-reading' ? (
          <div className="dot-nav" aria-label="單字進度導覽">
            {queue.map((w, i) => {
              const isDone =
                phase === 'recall' ? Boolean(ratedMap[w.id]) : Boolean(spokenDoneMap[w.id]);
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`dot-btn ${i === index ? 'current' : ''} ${isDone ? 'done' : ''}`}
                  title={`${w.term}`}
                  aria-label={`跳至第 ${i + 1} 個單字 ${w.term}`}
                  onClick={() => handleGoToIndex(i)}
                >
                  {isDone && i !== index ? <Check size={13} /> : i + 1}
                </button>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => setPhase('recall')}
          >
            <ChevronLeft size={16} />
            返回單字回憶
          </button>
        )}

        <span className="badge">
          {phase === 'recall'
            ? `階段 1/${totalStageCount}：主動回憶 (${index + 1} / ${queue.length})`
            : phase === 'micro-reading'
              ? `階段 2/${totalStageCount}：本輪單字微閱讀`
              : `階段 ${totalStageCount}/${totalStageCount}：職場口說閉環 (${index + 1} / ${queue.length})`}
        </span>
      </div>

      <div className="progress-track" aria-label="整體學習進度">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {phase === 'micro-reading' && (
        <div className="card study-card">
          <span className="badge">語境加值：本輪單字微閱讀</span>
          <h2 style={{ margin: '0.6rem 0 0.3rem' }}>
            把剛才的 {queue.length} 個單字放進同一篇短文裡複習
          </h2>
          <p style={{ color: 'var(--text-muted)', marginTop: 0 }}>
            在真實短文中再看一次並聽一次發音，能大幅提升語感與長期記憶。
          </p>

          {!microStory ? (
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={storyLoading}
                onClick={handleGenerateMicroStory}
              >
                <Sparkles size={16} />
                {storyLoading ? '正在生成本輪專屬短文...' : '生成本輪單字微閱讀短文'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setPhase('speaking-warmup')}
              >
                略過，直接進入口說練習
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div>
              <div className="example-box">
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <strong style={{ fontSize: '1.08rem' }}>{microStory.title}</strong>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => speakEnglish(microStory.story, { rate: 0.92 })}
                  >
                    <Volume2 size={15} />
                    朗讀整篇短文
                  </button>
                </div>
                <p style={{ margin: '0.4rem 0', fontSize: '1.03rem', lineHeight: 1.7 }}>
                  <HighlightedStory
                    text={microStory.story}
                    words={queue}
                    onWordClick={handleLookupStoryWord}
                  />
                </p>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                  提示：點擊短文中任何不會的單字，可立即聽發音、查意思並加入複習！
                </div>
                {microStory.translation && (
                  <p style={{ margin: '0.5rem 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                    {microStory.translation}
                  </p>
                )}
              </div>

              {lookupResult && (
                <div className="lookup-card">
                  <div className="row-between">
                    <div>
                      <strong style={{ fontSize: '1.1rem' }}>{lookupResult.term}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                        {lookupResult.pos}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '0.3rem 0.6rem' }}
                        onClick={() => speakEnglish(lookupResult.term)}
                      >
                        <Volume2 size={14} />
                        發音
                      </button>
                      {!lookupLoading &&
                        lookupResult.meaning &&
                        !lookupResult.meaning.includes('未收錄') && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '0.3rem 0.7rem' }}
                            disabled={
                              Boolean(lookupAddedMap[lookupResult.term.toLowerCase()]) ||
                              Boolean(lookupResult.id && vocabProgress[lookupResult.id])
                            }
                            onClick={() => {
                              onAddWordToReview?.(lookupResult);
                              setLookupAddedMap((prev) => ({
                                ...prev,
                                [lookupResult.term.toLowerCase()]: true,
                              }));
                            }}
                          >
                            {lookupAddedMap[lookupResult.term.toLowerCase()] ||
                            (lookupResult.id && vocabProgress[lookupResult.id])
                              ? '已加入複習排程'
                              : '＋ 加入我的 SRS 複習'}
                          </button>
                        )}
                    </div>
                  </div>
                  <div style={{ marginTop: 4, fontWeight: 600 }}>{lookupResult.meaning}</div>
                </div>
              )}
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setIndex(0);
                    setPhase('speaking-warmup');
                  }}
                >
                  讀完了，進入階段 3：職場口說閉環
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={storyLoading}
                  onClick={handleGenerateMicroStory}
                >
                  <Sparkles size={15} />
                  {storyLoading ? '重新生成中...' : '換一篇短文'}
                </button>
              </div>
            </div>
          )}

          {storyError && <div className="alert danger">{storyError}</div>}
        </div>
      )}

      {phase === 'recall' && (
        <div className="card study-card">
          {allRated && (
            <div className="alert success row-between" style={{ marginTop: 0, marginBottom: '1rem' }}>
              <span>
                本輪 {queue.length} 個單字皆已完成記憶評分！你可以繼續回顧卡片，或直接進入下一階段。
              </span>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => {
                  setIndex(0);
                  setPhase(hasMicroReading ? 'micro-reading' : 'speaking-warmup');
                }}
              >
                {hasMicroReading ? '進入微閱讀階段' : '進入口說閉環階段'}
                <ArrowRight size={16} />
              </button>
            </div>
          )}
          <div className="term-hero">
            <div>
              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="badge">
                  {currentWord.level
                    ? `7000 單 Level ${currentWord.level} · Unit ${currentWord.unit}`
                    : currentWord.source === 'workplace-core'
                      ? '職場核心'
                      : currentWord.source === '7000-L4-6'
                        ? '7000 單精選'
                        : '自訂單字'}
                </span>
                {ratedMap[currentWord.id] && (
                  <span className="badge cloud">本輪已評分</span>
                )}
              </div>
              <h2 className="term-title">{currentWord.term}</h2>
              <div className="term-meta">
                <span>{currentWord.pos}</span>
                {currentWord.phonetic && <span>{currentWord.phonetic}</span>}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() => speakEnglish(currentWord.term, { rate: 0.85 })}
              >
                <Volume2 size={16} />
                慢速
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => speakEnglish(currentWord.term, { rate: 1.0 })}
              >
                <Volume2 size={16} />
                聽發音
              </button>
            </div>
          </div>

          {!isRevealed ? (
            <div>
              <div className="cloze-box">
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                  語境線索（先從職場句子回想詞意）：
                </div>
                <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>
                  {buildClozeSentence(currentWord.example, currentWord)}
                </div>
              </div>
              <div className="row-between">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    setRevealedMap((prev) => ({ ...prev, [currentWord.id]: true }))
                  }
                >
                  <Eye size={16} />
                  顯示答案與搭配詞
                </button>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={index === 0}
                    onClick={() => handleGoToIndex(index - 1)}
                  >
                    <ChevronLeft size={16} />
                    上一個
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={index === queue.length - 1}
                    onClick={() => handleGoToIndex(index + 1)}
                  >
                    下一個
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="meaning-banner">{currentWord.meaning}</div>

              {currentWord.collocations?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    高頻搭配詞（點擊直接聽發音）：
                  </div>
                  <div className="collocation-list">
                    {currentWord.collocations.map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="collocation-btn"
                        onClick={() => speakEnglish(c)}
                      >
                        <Volume2 size={13} />
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {geminiApiKey && currentWord.collocations?.length === 0 && (
                <div style={{ margin: '0.5rem 0' }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={enrichLoading}
                    onClick={handleEnrichWord}
                  >
                    <Sparkles size={15} />
                    {enrichLoading ? 'AI 生成中...' : 'AI 生成職場例句與搭配詞'}
                  </button>
                </div>
              )}

              <div className="example-box">
                <div className="row-between">
                  <strong style={{ fontSize: '1.05rem' }}>
                    <HighlightedExample example={currentWord.example} word={currentWord} />
                  </strong>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '0.3rem 0.65rem' }}
                    aria-label="播放例句發音"
                    onClick={() => speakEnglish(currentWord.example)}
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                {currentWord.exampleZh && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginTop: 6 }}>
                    {currentWord.exampleZh}
                  </div>
                )}
              </div>

              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.6rem' }}>
                <MessageSquare size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                口說預告：{currentWord.speakingPrompt}
              </div>

              <div style={{ marginTop: '1.25rem' }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    剛才有想起來嗎？選擇複習排程評分：
                  </span>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={index === 0}
                      onClick={() => handleGoToIndex(index - 1)}
                    >
                      <ChevronLeft size={16} />
                      上一個
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={index === queue.length - 1}
                      onClick={() => handleGoToIndex(index + 1)}
                    >
                      下一個
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
                <div className="row-actions" style={{ marginTop: 0 }}>
                  <button type="button" className="btn btn-danger" onClick={() => handleRate('again')}>
                    忘記了 (1天)
                  </button>
                  <button type="button" className="btn btn-warning" onClick={() => handleRate('hard')}>
                    模糊
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => handleRate('good')}>
                    想起來了
                  </button>
                  <button type="button" className="btn btn-success" onClick={() => handleRate('easy')}>
                    超熟練
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="shortcut-hint">
            <span>
              <span className="kbd">←</span> <span className="kbd">→</span> 切換單字
            </span>
            <span>
              <span className="kbd">Space</span> 顯示答案
            </span>
            <span>
              <span className="kbd">1</span>–<span className="kbd">4</span> 快速評分
            </span>
          </div>
        </div>
      )}

      {phase === 'speaking-warmup' && (
        <div className="card study-card">
          <div className="row-between">
            <span className="badge">口說步驟 1/2：跟讀暖身 (Shadowing)</span>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="btn"
                disabled={index === 0}
                onClick={() => handleGoToIndex(index - 1)}
              >
                <ChevronLeft size={16} />
                上一個
              </button>
              <button
                type="button"
                className="btn"
                disabled={index === queue.length - 1}
                onClick={() => handleGoToIndex(index + 1)}
              >
                下一個
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <h2 className="term-title" style={{ marginTop: '0.6rem' }}>
            {currentWord.term}
          </h2>
          <p style={{ color: 'var(--text-muted)' }}>
            先聽一次標準職場例句並大聲跟著唸 2 次，建立口腔肌肉記憶。
          </p>

          <div className="example-box">
            <div style={{ fontSize: '1.12rem', fontWeight: 600 }}>
              <HighlightedExample example={currentWord.example} word={currentWord} />
            </div>
            {currentWord.exampleZh && (
              <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>
                {currentWord.exampleZh}
              </div>
            )}
            <div className="row-actions">
              <button
                type="button"
                className="btn"
                onClick={() => speakEnglish(currentWord.example, { rate: 0.85 })}
              >
                <Volume2 size={16} />
                慢速聆聽 (0.85x)
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => speakEnglish(currentWord.example, { rate: 1.0 })}
              >
                <Volume2 size={16} />
                正常語速
              </button>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              resetSpeakingState();
              setPhase('speaking-prompt');
            }}
          >
            我已跟讀暖身完成，進入情境造句
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {phase === 'speaking-prompt' && (
        <div className="card study-card">
          <div className="row-between">
            <span className="badge">口說步驟 2/2：職場情境造句／回答</span>
            <button
              type="button"
              className="btn"
              onClick={() => {
                resetSpeakingState();
                setPhase('speaking-warmup');
              }}
            >
              <ChevronLeft size={16} />
              回到跟讀暖身
            </button>
          </div>

          <h2 style={{ margin: '0.7rem 0 0.3rem' }}>
            請用「{currentWord.term}」開口造句
          </h2>
          <div className="alert info">{currentWord.speakingPrompt}</div>

          {currentWord.collocations?.length > 0 && (
            <div style={{ marginBottom: '0.8rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                可用搭配詞參考（點擊可聽發音）：
              </span>
              <div className="collocation-list">
                {currentWord.collocations.map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="collocation-btn"
                    onClick={() => speakEnglish(c)}
                  >
                    <Volume2 size={13} />
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="row-actions" style={{ marginBottom: '0.75rem' }}>
            <button
              type="button"
              className={`btn ${isListening ? 'btn-danger' : 'btn-primary'}`}
              onClick={handleToggleMic}
            >
              {isListening ? <span className="recording-dot" /> : <Mic size={16} />}
              {isListening ? '錄音辨識中…點擊停止' : '開始麥克風口說'}
            </button>
            {!isSpeechRecognitionSupported() && (
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                （當前環境不支援即時語音辨識，可直接於下方輸入測試）
              </span>
            )}
          </div>

          {speechError && <div className="alert warning">{speechError}</div>}

          <label htmlFor="spoken-transcript" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
            辨識結果 / 口說句子（可手動微調或輸入）：
          </label>
          <textarea
            id="spoken-transcript"
            className="textarea"
            placeholder={`試著說出包含 "${currentWord.term}" 的英文句子...`}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
          />

          <div className="row-actions">
            <button type="button" className="btn btn-primary" onClick={handleCheckSpeaking}>
              檢查口說表現
            </button>
            <button type="button" className="btn" onClick={handleNextSpeaking}>
              {index + 1 < queue.length ? '下一題' : '完成本輪學習'}
              <ArrowRight size={16} />
            </button>
          </div>

          {evalResult && (
            <div className={`alert ${evalResult.passed ? 'success' : 'warning'}`}>
              {evalResult.feedback}
            </div>
          )}

          {aiLoading && (
            <div className="alert info">
              <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Gemini AI 職場教練正在批改你的句子...
            </div>
          )}

          {aiError && <div className="alert danger">{aiError}</div>}

          {aiFeedback && (
            <div className="alert info" style={{ whiteSpace: 'pre-line' }}>
              <strong>
                <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Gemini AI 職場口說建議：
              </strong>
              <div style={{ marginTop: 6 }}>{aiFeedback}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
