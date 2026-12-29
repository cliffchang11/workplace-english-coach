import { BUILTIN_VOCAB } from '../data/builtinVocab';

export function getAllVocab(customWords = []) {
  const customWithDefaults = (customWords || []).map((w) => ({
    ...w,
    source: w.source || 'custom',
    category: w.category || 'custom',
    collocations: Array.isArray(w.collocations) ? w.collocations : [],
    keywords:
      Array.isArray(w.keywords) && w.keywords.length > 0
        ? w.keywords
        : [w.term.toLowerCase()],
    speakingPrompt:
      w.speakingPrompt ||
      `請在職場溝通情境中，用「${w.term}」口說造出一個完整句子。`,
  }));
  return [...BUILTIN_VOCAB, ...customWithDefaults];
}

export function createCustomWordEntry({
  term,
  meaning,
  pos = 'v./n.',
  example = '',
  collocations = [],
  speakingPrompt = '',
}) {
  const cleanTerm = (term || '').trim();
  const cleanMeaning = (meaning || '').trim();
  if (!cleanTerm || !cleanMeaning) {
    throw new Error('單字與中文釋義為必填欄位');
  }

  const slug = cleanTerm.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = `custom-${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    term: cleanTerm,
    phonetic: '',
    pos: (pos || 'phrase').trim(),
    meaning: cleanMeaning,
    source: 'custom',
    collocations: Array.isArray(collocations)
      ? collocations.filter(Boolean)
      : String(collocations || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    example:
      (example || '').trim() ||
      `We should consider "${cleanTerm}" in our upcoming project discussion.`,
    exampleZh: '',
    speakingPrompt:
      (speakingPrompt || '').trim() ||
      `請試著在職場對話中，使用「${cleanTerm}（${cleanMeaning}）」造出一個句子。`,
    keywords: [cleanTerm.toLowerCase()],
  };
}

/**
 * 支援批次匯入格式：
 * 1) JSON 陣列：[{"term": "...", "meaning": "...", "example": "..."}]
 * 2) 純文字多行（以 | 或 Tab 或半形逗號分隔）：
 *    term | meaning | example(選填) | pos(選填)
 */
export function parseBatchImportText(rawText) {
  const text = (rawText || '').trim();
  if (!text) {
    return { entries: [], errors: ['請輸入要匯入的內容'] };
  }

  if (text.startsWith('[')) {
    try {
      const arr = JSON.parse(text);
      if (!Array.isArray(arr)) {
        return { entries: [], errors: ['JSON 格式必須為陣列 [...]'] };
      }
      const entries = [];
      const errors = [];
      arr.forEach((item, idx) => {
        try {
          entries.push(
            createCustomWordEntry({
              term: item.term,
              meaning: item.meaning,
              pos: item.pos,
              example: item.example,
              collocations: item.collocations,
              speakingPrompt: item.speakingPrompt,
            })
          );
        } catch (err) {
          errors.push(`第 ${idx + 1} 筆資料錯誤：${err.message}`);
        }
      });
      return { entries, errors };
    } catch {
      return { entries: [], errors: ['JSON 解析失敗，請確認格式正確'] };
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries = [];
  const errors = [];

  lines.forEach((line, idx) => {
    const delimiter = line.includes('|')
      ? '|'
      : line.includes('\t')
        ? '\t'
        : ',';
    const parts = line.split(delimiter).map((p) => p.trim());
    const [term, meaning, example, pos] = parts;
    if (!term || !meaning) {
      errors.push(`第 ${idx + 1} 行格式不完整（至少需包含「單字」與「中文釋義」）：${line}`);
      return;
    }
    try {
      entries.push(
        createCustomWordEntry({
          term,
          meaning,
          example: example || '',
          pos: pos || 'v./n.',
        })
      );
    } catch (err) {
      errors.push(`第 ${idx + 1} 行錯誤：${err.message}`);
    }
  });

  return { entries, errors };
}

export function filterVocab(words, { query = '', source = 'all', category = 'all' } = {}) {
  const q = query.trim().toLowerCase();
  return words.filter((w) => {
    if (source !== 'all' && w.source !== source) return false;
    if (category !== 'all' && (w.category || 'custom') !== category) return false;
    if (!q) return true;
    return (
      w.term.toLowerCase().includes(q) ||
      w.meaning.toLowerCase().includes(q) ||
      (w.example || '').toLowerCase().includes(q)
    );
  });
}

