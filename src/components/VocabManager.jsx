import React, { useState, useMemo } from 'react';
import { Plus, Upload, Volume2, Play } from 'lucide-react';
import { VOCAB_CATEGORIES } from '../data/builtinVocab';
import {
  createCustomWordEntry,
  parseBatchImportText,
  filterVocab,
} from '../services/vocabService';
import { speakEnglish } from '../services/speechService';

export default function VocabManager({
  allVocab,
  vocabProgress,
  onAddCustomWords,
  onStartCategoryLoop,
}) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [pos, setPos] = useState('v./n.');
  const [example, setExample] = useState('');
  const [formMsg, setFormMsg] = useState(null);

  const [batchText, setBatchText] = useState('');
  const [batchResult, setBatchResult] = useState(null);

  const categoryCounts = useMemo(() => {
    const counts = { all: allVocab.length };
    VOCAB_CATEGORIES.forEach((c) => {
      counts[c.id] = 0;
    });
    allVocab.forEach((w) => {
      const cid = w.category || 'custom';
      counts[cid] = (counts[cid] || 0) + 1;
    });
    return counts;
  }, [allVocab]);

  const filtered = useMemo(
    () => filterVocab(allVocab, { query, source: sourceFilter, category: categoryFilter }),
    [allVocab, query, sourceFilter, categoryFilter]
  );

  const handleAddSingle = (e) => {
    e.preventDefault();
    try {
      const entry = createCustomWordEntry({ term, meaning, pos, example });
      onAddCustomWords([entry]);
      setTerm('');
      setMeaning('');
      setExample('');
      setFormMsg({ type: 'success', text: `已新增「${entry.term}」至你的個人字庫！` });
    } catch (err) {
      setFormMsg({ type: 'danger', text: err.message });
    }
  };

  const handleBatchImport = () => {
    const { entries, errors } = parseBatchImportText(batchText);
    if (entries.length > 0) {
      onAddCustomWords(entries);
      setBatchText('');
    }
    setBatchResult({
      added: entries.length,
      errors,
    });
  };

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: '0.6rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>職場核心單字單元（Oxford 3000 B2 ＋ 7000 單精選）</h2>
            <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              依真實職場情境分組記憶，避免 A–Z 字母排序造成的字形干擾。
            </p>
          </div>
          {categoryFilter !== 'all' && filtered.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onStartCategoryLoop?.(categoryFilter)}
            >
              <Play size={15} />
              專攻此單元開始練習
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.8rem' }}>
          <button
            type="button"
            className={`pill-btn ${categoryFilter === 'all' ? 'active' : ''}`}
            style={{ border: '1px solid var(--border)' }}
            onClick={() => setCategoryFilter('all')}
          >
            全部單元 ({categoryCounts.all})
          </button>
          {VOCAB_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pill-btn ${categoryFilter === cat.id ? 'active' : ''}`}
              style={{ border: '1px solid var(--border)' }}
              onClick={() => setCategoryFilter(cat.id)}
            >
              {cat.label} ({categoryCounts[cat.id] || 0})
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>字庫列表（{filtered.length} / {allVocab.length}）</h3>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              aria-label="搜尋單字"
              className="input"
              style={{ width: 210 }}
              placeholder="搜尋單字或中文..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="字庫來源篩選"
              className="select"
              style={{ width: 170 }}
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">全部來源</option>
              <option value="7000-L4-6">7000 單中高級精選</option>
              <option value="workplace-core">職場高頻片語/詞彙</option>
              <option value="custom">我的自訂單字</option>
            </select>
          </div>
        </div>

        <div>
          {filtered.map((word) => {
            const p = vocabProgress[word.id];
            const catLabel =
              VOCAB_CATEGORIES.find((c) => c.id === word.category)?.label || '自訂';
            return (
              <div key={word.id} className="vocab-item">
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '1.08rem' }}>{word.term}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {word.pos} {word.phonetic}
                    </span>{' '}
                    <span className="badge">{catLabel}</span>{' '}
                    <span className="badge">
                      {word.source === '7000-L4-6'
                        ? '7000單'
                        : word.source === 'workplace-core'
                          ? '職場核心'
                          : '自訂'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="badge">
                      {!p
                        ? '新字'
                        : p.status === 'mastered'
                          ? `已掌握 (下次 ${p.dueDate})`
                          : `學習中 (下次 ${p.dueDate})`}
                    </span>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '0.3rem 0.55rem' }}
                      aria-label={`播放 ${word.term} 發音`}
                      onClick={() => speakEnglish(word.term)}
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                </div>
                <div style={{ marginTop: '0.25rem', fontWeight: 600 }}>{word.meaning}</div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  {word.example}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>新增自訂單字</h3>
        <form onSubmit={handleAddSingle}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label htmlFor="single-term">單字 / 片語 *</label>
              <input
                id="single-term"
                className="input"
                placeholder="例如：leverage"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="single-meaning">中文釋義 *</label>
              <input
                id="single-meaning"
                className="input"
                placeholder="例如：善用、發揮槓桿效益"
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="single-pos">詞性</label>
              <input
                id="single-pos"
                className="input"
                value={pos}
                onChange={(e) => setPos(e.target.value)}
              />
            </div>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <label htmlFor="single-example">職場例句（選填）</label>
            <input
              id="single-example"
              className="input"
              placeholder="例如：We can leverage existing tools to speed up delivery."
              value={example}
              onChange={(e) => setExample(e.target.value)}
            />
          </div>
          {formMsg && <div className={`alert ${formMsg.type}`}>{formMsg.text}</div>}
          <div className="row-actions">
            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              加入字庫
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>批次匯入單字（文字或 JSON）</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          每行一筆，格式：<code>單字 | 中文釋義 | 例句(選填)</code>，或貼上 JSON 陣列。
        </p>
        <textarea
          aria-label="批次匯入內容"
          className="textarea"
          placeholder={'delegate | 委派任務 | I will delegate this task to Alex.\nfeasibility | 可行性'}
          value={batchText}
          onChange={(e) => setBatchText(e.target.value)}
        />
        {batchResult && (
          <div className={`alert ${batchResult.added > 0 ? 'success' : 'warning'}`}>
            已匯入 <strong>{batchResult.added}</strong> 筆單字。
            {batchResult.errors.length > 0 && (
              <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
                {batchResult.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="row-actions">
          <button type="button" className="btn" onClick={handleBatchImport}>
            <Upload size={16} />
            執行批次匯入
          </button>
        </div>
      </div>
    </div>
  );
}
