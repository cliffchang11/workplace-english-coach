import { BUILTIN_VOCAB } from '../data/builtinVocab';

let cached7000 = null;

export function expand7000Entry(raw) {
  const term = raw.t;
  const meaning = raw.m;
  return {
    id: raw.id,
    term,
    phonetic: '',
    pos: raw.p || '',
    meaning,
    source: `7000-L${raw.l}`,
    category: `level-${raw.l}`,
    level: raw.l,
    unit: raw.u,
    collocations: [],
    example: `Try using "${term}" (${meaning}) naturally in a workplace sentence.`,
    exampleZh: '',
    speakingPrompt: `請在職場或日常溝通情境中，用「${term}（${meaning}）」口說造出一個完整句子。`,
    keywords: [term.toLowerCase()],
  };
}

export async function loadVocab7000() {
  if (cached7000) return cached7000;
  try {
    const res = await fetch('/data/vocab7000.json');
    if (!res.ok) return [];
    const arr = await res.json();
    if (!Array.isArray(arr)) return [];
    cached7000 = arr.map(expand7000Entry);
    return cached7000;
  } catch {
    return [];
  }
}

export function getAllVocab(customWords = [], vocab7000 = []) {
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

  const curatedTerms = new Set(BUILTIN_VOCAB.map((w) => w.term.toLowerCase()));
  const deduped7000 = (vocab7000 || []).filter(
    (w) => !curatedTerms.has(w.term.toLowerCase())
  );

  return [...BUILTIN_VOCAB, ...deduped7000, ...customWithDefaults];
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
    category: 'custom',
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

export function findWordInVocab(allVocab, rawTerm) {
  const clean = (rawTerm || '').trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, '');
  if (!clean || !Array.isArray(allVocab)) return null;

  const byTerm = new Map();
  for (const w of allVocab) {
    const key = (w.term || '').toLowerCase();
    if (!byTerm.has(key)) byTerm.set(key, w);
  }

  if (byTerm.has(clean)) return byTerm.get(clean);

  const candidates = [];
  if (clean.endsWith('ies')) candidates.push(`${clean.slice(0, -3)}y`);
  if (clean.endsWith('es')) candidates.push(clean.slice(0, -2), clean.slice(0, -1));
  if (clean.endsWith('s')) candidates.push(clean.slice(0, -1));
  if (clean.endsWith('ied')) candidates.push(`${clean.slice(0, -3)}y`);
  if (clean.endsWith('ed')) candidates.push(clean.slice(0, -2), clean.slice(0, -1));
  if (clean.endsWith('ing')) {
    const base = clean.slice(0, -3);
    candidates.push(base, `${base}e`);
  }
  if (clean.endsWith('ly')) candidates.push(clean.slice(0, -2));

  for (const c of candidates) {
    if (byTerm.has(c)) return byTerm.get(c);
  }
  return null;
}

export function filterVocab(
  words,
  { query = '', source = 'all', category = 'all', level = 'all', unit = 'all' } = {}
) {
  const q = query.trim().toLowerCase();
  return words.filter((w) => {
    if (source !== 'all' && w.source !== source) return false;
    if (category !== 'all' && (w.category || 'custom') !== category) return false;
    if (level !== 'all' && w.level !== Number(level)) return false;
    if (unit !== 'all' && w.unit !== Number(unit)) return false;
    if (!q) return true;
    return (
      w.term.toLowerCase().includes(q) ||
      w.meaning.toLowerCase().includes(q) ||
      (w.example || '').toLowerCase().includes(q)
    );
  });
}
