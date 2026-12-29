import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateNextSRS,
  buildStudyQueue,
  updateDailyStats,
} from '../services/srsService';
import {
  getAllVocab,
  parseBatchImportText,
  createCustomWordEntry,
} from '../services/vocabService';
import { evaluateSpokenResponse } from '../services/speechService';
import {
  loadLocalState,
  saveLocalState,
  DEFAULT_USER_STATE,
} from '../services/storageService';

describe('SRS 排程與學習佇列行為測試', () => {
  it('依照主動回憶評分計算下次複習間隔與掌握狀態', () => {
    const today = '2026-12-29';
    const firstGood = calculateNextSRS(null, 'good', today);
    expect(firstGood.intervalDays).toBe(1);
    expect(firstGood.dueDate).toBe('2026-12-30');
    expect(firstGood.status).toBe('learning');

    const secondGood = calculateNextSRS(firstGood, 'good', '2026-12-30');
    expect(secondGood.intervalDays).toBe(3);
    expect(secondGood.dueDate).toBe('2027-01-02');

    const thirdEasy = calculateNextSRS(secondGood, 'easy', '2027-01-02');
    expect(thirdEasy.repetitions).toBe(3);
    expect(thirdEasy.status).toBe('mastered');

    const lapsed = calculateNextSRS(thirdEasy, 'again', '2027-01-10');
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.status).toBe('learning');
  });

  it('每日佇列優先排入到期複習字，再補上指定數量新字', () => {
    const all = getAllVocab([]);
    const progress = {
      [all[0].id]: { dueDate: '2026-12-28', status: 'learning' }, // 已到期
      [all[1].id]: { dueDate: '2027-01-05', status: 'learning' }, // 未到期
    };
    const queue = buildStudyQueue(all, progress, {
      newLimit: 3,
      mode: 'daily',
      todayStr: '2026-12-29',
    });
    expect(queue.length).toBe(4);
    expect(queue[0].id).toBe(all[0].id);
    expect(queue.some((w) => w.id === all[1].id)).toBe(false);
  });

  it('連續學習天數 (streak) 在跨日學習時正確累加', () => {
    const day1 = updateDailyStats(DEFAULT_USER_STATE.stats, {
      newLearned: 5,
      todayStr: '2026-12-28',
    });
    expect(day1.streak).toBe(1);

    const day2 = updateDailyStats(day1, {
      reviewed: 2,
      spoken: 3,
      todayStr: '2026-12-29',
    });
    expect(day2.streak).toBe(2);
    expect(day2.todaySpokenCount).toBe(3);
  });
});

describe('字庫與批次匯入測試', () => {
  it('支援混合內建字庫（7000 單精選與職場核心）並可批次匯入', () => {
    const all = getAllVocab([]);
    expect(all.some((w) => w.source === '7000-L4-6')).toBe(true);
    expect(all.some((w) => w.source === 'workplace-core')).toBe(true);

    const { entries, errors } = parseBatchImportText(
      'synergy | 綜效 | Good teamwork creates synergy.\nincomplete-line'
    );
    expect(entries.length).toBe(1);
    expect(entries[0].term).toBe('synergy');
    expect(errors.length).toBe(1);

    const single = createCustomWordEntry({
      term: 'roadmap',
      meaning: '產品藍圖',
    });
    expect(single.source).toBe('custom');
  });
});

describe('口說檢核與本機隔離儲存測試', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('正確辨識目標單字與詞形變化，並阻擋過短或漏字回答', () => {
    const target = {
      term: 'align',
      keywords: ['align', 'aligned', 'aligning'],
    };

    const emptyRes = evaluateSpokenResponse('', target);
    expect(emptyRes.passed).toBe(false);

    const missingRes = evaluateSpokenResponse('We need to finish this report today.', target);
    expect(missingRes.passed).toBe(false);

    const shortRes = evaluateSpokenResponse('aligned it', target);
    expect(shortRes.passed).toBe(false);

    const passRes = evaluateSpokenResponse(
      'We have aligned on the project timeline already.',
      target
    );
    expect(passRes.passed).toBe(true);
    expect(passRes.matchedKeyword).toBe('aligned');
  });

  it('不同使用者本機資料互相隔離', () => {
    const stateA = { ...DEFAULT_USER_STATE, settings: { dailyNewLimit: 10 } };
    const stateB = { ...DEFAULT_USER_STATE, settings: { dailyNewLimit: 3 } };
    saveLocalState('user-a', stateA);
    saveLocalState('user-b', stateB);

    expect(loadLocalState('user-a').settings.dailyNewLimit).toBe(10);
    expect(loadLocalState('user-b').settings.dailyNewLimit).toBe(3);
  });
});

