export function formatDateISO(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

/**
 * SM-2 變體演算法：根據主動回憶評分計算下次複習日期與熟練狀態
 * rating: 'again' | 'hard' | 'good' | 'easy'
 */
export function calculateNextSRS(prevProgress = null, rating = 'good', todayStr = formatDateISO()) {
  const prev = prevProgress || {
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    lapses: 0,
  };

  let repetitions = prev.repetitions || 0;
  let intervalDays = prev.intervalDays || 0;
  let easeFactor = prev.easeFactor || 2.5;
  let lapses = prev.lapses || 0;

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    lapses += 1;
  } else if (rating === 'hard') {
    intervalDays = repetitions === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    repetitions += 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.1).toFixed(2)));
  } else if (rating === 'good') {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  } else if (rating === 'easy') {
    if (repetitions === 0) {
      intervalDays = 3;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * 1.3));
    }
    repetitions += 1;
    easeFactor = Number((easeFactor + 0.15).toFixed(2));
  }

  const dueDate = addDaysISO(todayStr, intervalDays);
  const status =
    rating !== 'again' && (intervalDays >= 14 || repetitions >= 3)
      ? 'mastered'
      : 'learning';

  return {
    repetitions,
    intervalDays,
    easeFactor,
    lapses,
    dueDate,
    lastReviewed: todayStr,
    status,
  };
}

export function getDueWords(allVocab, vocabProgress = {}, todayStr = formatDateISO()) {
  return allVocab.filter((word) => {
    const p = vocabProgress[word.id];
    if (!p) return false;
    return !p.dueDate || p.dueDate <= todayStr;
  });
}

export function getNewWords(allVocab, vocabProgress = {}) {
  return allVocab.filter((word) => !vocabProgress[word.id]);
}

export function getRemainingDailyNewCount(
  stats = {},
  dailyLimit = 5,
  todayStr = formatDateISO()
) {
  const learnedToday = stats.todayDate === todayStr ? stats.todayNewCount || 0 : 0;
  return Math.max(0, dailyLimit - learnedToday);
}

export function buildStudyQueue(
  allVocab,
  vocabProgress = {},
  { newLimit = 5, mode = 'daily', todayStr = formatDateISO(), capTotal = false } = {}
) {
  const due = getDueWords(allVocab, vocabProgress, todayStr);
  if (mode === 'review-only') {
    if (due.length > 0) return due;
    // 若無今日到期字，允許使用者複習已學過的字
    return allVocab.filter((w) => Boolean(vocabProgress[w.id]));
  }

  if (capTotal && newLimit > 0) {
    const maxDue = Math.min(due.length, Math.floor(newLimit / 2));
    const selectedDue = due.slice(0, maxDue);
    const freshSlots = Math.max(0, newLimit - selectedDue.length);
    const fresh = getNewWords(allVocab, vocabProgress).slice(0, freshSlots);
    return [...selectedDue, ...fresh];
  }

  const fresh = getNewWords(allVocab, vocabProgress).slice(0, Math.max(0, newLimit));
  return [...due, ...fresh];
}

export function updateDailyStats(
  prevStats,
  { newLearned = 0, reviewed = 0, spoken = 0, todayStr = formatDateISO() } = {}
) {
  const stats = { ...prevStats };
  const isSameDay = stats.todayDate === todayStr;

  const baseNew = isSameDay ? stats.todayNewCount || 0 : 0;
  const baseReview = isSameDay ? stats.todayReviewCount || 0 : 0;
  const baseSpoken = isSameDay ? stats.todaySpokenCount || 0 : 0;

  let nextStreak = stats.streak || 0;
  const yesterdayStr = addDaysISO(todayStr, -1);

  if (newLearned > 0 || reviewed > 0 || spoken > 0) {
    if (stats.lastStudyDate === todayStr) {
      nextStreak = Math.max(1, nextStreak);
    } else if (stats.lastStudyDate === yesterdayStr) {
      nextStreak = nextStreak + 1;
    } else {
      nextStreak = 1;
    }
    stats.lastStudyDate = todayStr;
  }

  return {
    ...stats,
    streak: nextStreak,
    todayDate: todayStr,
    todayNewCount: baseNew + newLearned,
    todayReviewCount: baseReview + reviewed,
    todaySpokenCount: baseSpoken + spoken,
    totalSpokenSessions: (stats.totalSpokenSessions || 0) + (spoken > 0 ? 1 : 0),
  };
}

