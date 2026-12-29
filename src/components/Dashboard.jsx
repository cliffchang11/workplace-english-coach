import React from 'react';
import { Flame, BookOpen, Mic, RotateCcw, Play } from 'lucide-react';
import { getDueWords, getNewWords, formatDateISO } from '../services/srsService';

export default function Dashboard({
  allVocab,
  userState,
  onChangeDailyLimit,
  onStartDailyLoop,
  onStartReviewOnly,
}) {
  const todayStr = formatDateISO();
  const { vocabProgress, stats, settings } = userState;

  const dueWords = getDueWords(allVocab, vocabProgress, todayStr);
  const newWords = getNewWords(allVocab, vocabProgress);
  const masteredCount = Object.values(vocabProgress).filter(
    (p) => p.status === 'mastered'
  ).length;
  const learnedCount = Object.keys(vocabProgress).length;
  const isTodayStats = stats.todayDate === todayStr;

  const dailyLimit = settings.dailyNewLimit || 5;
  const plannedNew = Math.min(dailyLimit, newWords.length);

  return (
    <div>
      <div className="grid-4">
        <div className="stat-box">
          <div className="stat-label">連續學習天數</div>
          <div className="stat-value" style={{ color: '#ea580c' }}>
            <Flame size={22} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {stats.streak || 0} 天
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">今日到期複習</div>
          <div className="stat-value" style={{ color: '#1d4ed8' }}>
            {dueWords.length} 字
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">已掌握 / 已學過</div>
          <div className="stat-value" style={{ color: '#15803d' }}>
            {masteredCount} / {learnedCount}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">今日口說完成</div>
          <div className="stat-value">
            {isTodayStats ? stats.todaySpokenCount || 0 : 0} 句
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row-between">
          <div>
            <h2 style={{ margin: '0 0 0.25rem' }}>今日學習閉環（單字回憶 ＋ 職場口說）</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              先透過主動回憶記住搭配詞，再立刻透過跟讀暖身與情境造句開口說出來。
            </p>
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 4 }}>
              每次新單字量
            </div>
            <div className="pill-group" role="group" aria-label="每次新單字量">
              {[3, 5, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`pill-btn ${dailyLimit === num ? 'active' : ''}`}
                  onClick={() => onChangeDailyLimit(num)}
                >
                  {num} 字
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="alert info" style={{ marginTop: '1rem' }}>
          本次預計練習：<strong>{dueWords.length}</strong> 個到期複習字 ＋{' '}
          <strong>{plannedNew}</strong> 個新單字（共{' '}
          <strong>{dueWords.length + plannedNew}</strong> 個單字進入學完即說閉環）。
        </div>

        <div className="row-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={dueWords.length + plannedNew === 0}
            onClick={onStartDailyLoop}
          >
            <Play size={16} />
            開始今日閉環學習
          </button>

          <button
            type="button"
            className="btn"
            disabled={learnedCount === 0}
            onClick={onStartReviewOnly}
          >
            <RotateCcw size={16} />
            獨立複習入口（{dueWords.length > 0 ? `${dueWords.length} 字到期` : `複習已學 ${learnedCount} 字`}）
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>科學背單字 4 步驟提醒</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.8rem' }}>
          <div>
            <strong>1. 主動回憶</strong>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              翻卡前先逼自己想 3 秒意思與讀音。
            </div>
          </div>
          <div>
            <strong>2. 記搭配詞 (Chunk)</strong>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              背整組常用詞塊，口說才不會卡在介系詞。
            </div>
          </div>
          <div>
            <strong>3. 間隔重複 (SRS)</strong>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              在快忘記的邊緣複習，留存率最高。
            </div>
          </div>
          <div>
            <strong>4. 立刻開口造句</strong>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              <Mic size={14} style={{ verticalAlign: 'middle' }} />{' '}
              把單字放進職場情境說出口，轉為主動詞彙。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

