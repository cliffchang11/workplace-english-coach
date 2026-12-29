import React, { useState, useRef } from 'react';
import {
  Volume2,
  Eye,
  Mic,
  MicOff,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import {
  speakEnglish,
  startEnglishRecognition,
  evaluateSpokenResponse,
  isSpeechRecognitionSupported,
} from '../services/speechService';
import { requestGeminiSpeakingFeedback } from '../services/geminiService';

export default function StudyLoop({
  queue,
  vocabProgress,
  geminiApiKey,
  onRecordRecall,
  onRecordSpoken,
  onExit,
}) {
  const [phase, setPhase] = useState('recall'); // 'recall' | 'speaking-warmup' | 'speaking-prompt' | 'completed'
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [evalResult, setEvalResult] = useState(null);
  const [aiFeedback, setAiFeedback] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [spokenCount, setSpokenCount] = useState(0);

  const recognitionRef = useRef(null);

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

  const currentWord = queue[index];

  const handleRate = (rating) => {
    const isNew = !vocabProgress[currentWord.id];
    onRecordRecall(currentWord.id, rating, isNew);
    setRevealed(false);

    if (index + 1 < queue.length) {
      setIndex(index + 1);
    } else {
      setIndex(0);
      setPhase('speaking-warmup');
    }
  };

  const resetSpeakingState = () => {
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
  };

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

    if (res.passed && geminiApiKey) {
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
  };

  const handleNextSpeaking = () => {
    if (evalResult?.passed) {
      onRecordSpoken();
      setSpokenCount((c) => c + 1);
    }
    resetSpeakingState();

    if (index + 1 < queue.length) {
      setIndex(index + 1);
      setPhase('speaking-warmup');
    } else {
      setPhase('completed');
    }
  };

  if (phase === 'completed') {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2.2rem 1.5rem' }}>
        <CheckCircle2 size={48} color="#15803d" />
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
      <div className="row-between" style={{ marginBottom: '0.75rem' }}>
        <button type="button" className="btn" onClick={onExit}>
          <ArrowLeft size={16} />
          結束本次練習
        </button>
        <span className="badge">
          {phase === 'recall'
            ? `階段 1/2：主動回憶 (${index + 1} / ${queue.length})`
            : `階段 2/2：職場口說閉環 (${index + 1} / ${queue.length})`}
        </span>
      </div>

      {phase === 'recall' && (
        <div className="card">
          <div className="row-between">
            <span className="badge">
              {currentWord.source === '7000-L4-6'
                ? '7000 單精選'
                : currentWord.source === 'workplace-core'
                  ? '職場核心'
                  : '自訂單字'}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => speakEnglish(currentWord.term)}
            >
              <Volume2 size={16} />
              聽發音
            </button>
          </div>

          <h2 className="term-title">{currentWord.term}</h2>
          <div style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
            {currentWord.pos} {currentWord.phonetic}
          </div>

          {!revealed ? (
            <div>
              <div className="alert info">
                先在腦中回想這個單字的<strong>中文意思</strong>與<strong>職場用法</strong> 3 秒鐘，再點擊顯示答案。
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setRevealed(true)}
              >
                <Eye size={16} />
                顯示答案與搭配詞
              </button>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                {currentWord.meaning}
              </div>

              {currentWord.collocations?.length > 0 && (
                <div className="collocation-list">
                  {currentWord.collocations.map((c, idx) => (
                    <span key={idx} className="collocation-chip">
                      {c}
                    </span>
                  ))}
                </div>
              )}

              <div
                style={{
                  background: 'var(--surface-muted)',
                  padding: '0.85rem 1rem',
                  borderRadius: 8,
                  marginTop: '0.8rem',
                }}
              >
                <div className="row-between">
                  <strong>{currentWord.example}</strong>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '0.25rem 0.6rem' }}
                    onClick={() => speakEnglish(currentWord.example)}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
                {currentWord.exampleZh && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 4 }}>
                    {currentWord.exampleZh}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '1.2rem' }}>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  剛才有想起來嗎？選擇複習排程評分：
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
        </div>
      )}

      {phase === 'speaking-warmup' && (
        <div className="card">
          <span className="badge">口說步驟 1/2：跟讀暖身 (Shadowing)</span>
          <h2 className="term-title" style={{ marginTop: '0.5rem' }}>
            {currentWord.term}
          </h2>
          <p style={{ color: 'var(--text-muted)' }}>
            先聽一次標準職場例句並大聲跟著唸出來，建立口腔肌肉記憶。
          </p>

          <div
            style={{
              background: 'var(--surface-muted)',
              padding: '1rem',
              borderRadius: 8,
              margin: '1rem 0',
            }}
          >
            <div style={{ fontSize: '1.1rem', fontWeight: 600 }}>{currentWord.example}</div>
            {currentWord.exampleZh && (
              <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>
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
                className="btn"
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
        <div className="card">
          <span className="badge">口說步驟 2/2：職場情境造句／回答</span>
          <h2 style={{ margin: '0.6rem 0 0.3rem' }}>
            請用「{currentWord.term}」開口造句
          </h2>
          <div className="alert info">{currentWord.speakingPrompt}</div>

          {currentWord.collocations?.length > 0 && (
            <div style={{ marginBottom: '0.8rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>可用搭配詞參考：</span>
              <div className="collocation-list">
                {currentWord.collocations.map((c, idx) => (
                  <span key={idx} className="collocation-chip">
                    {c}
                  </span>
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
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              {isListening ? '停止錄音辨識' : '開始麥克風口說'}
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

