import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Upload, Volume2, Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { VOCAB_CATEGORIES } from '../data/builtinVocab';
import {
  createCustomWordEntry,
  parseBatchImportText,
  filterVocab,
} from '../services/vocabService';
import { speakEnglish } from '../services/speechService';

const PAGE_SIZE = 50;

export default function VocabManager({
  allVocab,
  vocabProgress,
  onAddCustomWords,
  onStartCategoryLoop,
  onStartLevelUnitLoop,
}) {
  const [query, setQuery] = useState('');
  const [libraryMode, setLibraryMode] = useState('workplace'); // 'workplace' | '7000'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('4');
  const [unitFilter, setUnitFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [pos, setPos] = useState('v./n.');
  const [example, setExample] = useState('');
  const [formMsg, setFormMsg] = useState(null);

  const [batchText, setBatchText] = useState('');
  const [batchResult, setBatchResult] = useState(null);

  const categoryCounts = useMemo(() => {
    const counts = {};
    VOCAB_CATEGORIES.forEach((c) => {
      counts[c.id] = 0;
    });
    allVocab.forEach((w) => {
      const cid = w.category || 'custom';
      if (counts[cid] !== undefined) counts[cid] += 1;
    });
    return counts;
  }, [allVocab]);

  const availableUnits = useMemo(() => {
    const lv = Number(levelFilter);
    const units = new Set();
    allVocab.forEach((w) => {
      if (w.level === lv && w.unit) units.add(w.unit);
    });
    return Array.from(units).sort((a, b) => a - b);
  }, [allVocab, levelFilter]);

  const filtered = useMemo(() => {
    if (libraryMode === 'workplace') {
      const workplaceOnly = allVocab.filter((w) => !w.level);
      return filterVocab(workplaceOnly, { query, category: categoryFilter });
    }
    const levelOnly = allVocab.filter((w) => Boolean(w.level));
    return filterVocab(levelOnly, {
      query,
      level: levelFilter,
      unit: unitFilter,
    });
  }, [allVocab, libraryMode, query, categoryFilter, levelFilter, unitFilter]);

  useEffect(() => {
    setPage(1);
  }, [libraryMode, query, categoryFilter, levelFilter, unitFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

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

  const total7000Count = useMemo(
    () => allVocab.filter((w) => Boolean(w.level)).length,
    [allVocab]
  );

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>字庫與學習單元管理（共 {allVocab.length} 字）</h2>
            <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              已收錄職場 6 大情境精選，與打散字母順序、每 25 字切分單元的台灣 7000 單分級字庫。
            </p>
          </div>
          <div className="pill-group" role="tablist" aria-label="字庫模式切換">
            <button
              type="button"
              className={`pill-btn ${libraryMode === 'workplace' ? 'active' : ''}`}
              onClick={() => setLibraryMode('workplace')}
            >
              職場 6 大單元
            </button>
            <button
              type="button"
              className={`pill-btn ${libraryMode === '7000' ? 'active' : ''}`}
              onClick={() => setLibraryMode('7000')}
            >
              7000 單分級挑戰 ({total7000Count})
            </button>
          </div>
        </div>

        {libraryMode === 'workplace' ? (
          <div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`pill-btn ${categoryFilter === 'all' ? 'active' : ''}`}
                style={{ border: '1px solid var(--border)' }}
                onClick={() => setCategoryFilter('all')}
              >
                全部職場單元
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
            {categoryFilter !== 'all' && filtered.length > 0 && (
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onStartCategoryLoop?.(categoryFilter)}
                >
                  <Play size={15} />
                  專攻此單元開始練習
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="pill-group" role="group" aria-label="7000單分級">
                {[1, 2, 3, 4, 5, 6, 7].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    className={`pill-btn ${Number(levelFilter) === lv ? 'active' : ''}`}
                    onClick={() => {
                      setLevelFilter(String(lv));
                      setUnitFilter('all');
                    }}
                  >
                    {lv === 7 ? '進階補充' : `Level ${lv}`}
                  </button>
                ))}
              </div>

              <select
                aria-label="選擇單元 Unit"
                className="select"
                style={{ width: 190 }}
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
              >
                <option value="all">全部單元（共 {availableUnits.length} 個）</option>
                {availableUnits.map((u) => (
                  <option key={u} value={String(u)}>
                    Unit {u}（25 字）
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn btn-primary"
                disabled={filtered.length === 0}
                onClick={() =>
                  onStartLevelUnitLoop?.(
                    Number(levelFilter),
                    unitFilter === 'all' ? null : Number(unitFilter)
                  )
                }
              >
                <Play size={15} />
                {unitFilter === 'all'
                  ? `開始學習 Level ${levelFilter}`
                  : `專攻 Level ${levelFilter} - Unit ${unitFilter}`}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>
            字庫列表（符合 {filtered.length} 字，第 {page} / {totalPages} 頁）
          </h3>
          <input
            aria-label="搜尋單字"
            className="input"
            style={{ width: 220 }}
            placeholder="搜尋單字或中文..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div>
          {pagedItems.map((word) => {
            const p = vocabProgress[word.id];
            const tagLabel = word.level
              ? `${word.level === 7 ? '進階補充' : `Level ${word.level}`} · Unit ${word.unit}`
              : VOCAB_CATEGORIES.find((c) => c.id === word.category)?.label || '自訂';
            return (
              <div key={word.id} className="vocab-item">
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '1.08rem' }}>{word.term}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {word.pos} {word.phonetic}
                    </span>{' '}
                    <span className="badge">{tagLabel}</span>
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
                {word.exampleZh && (
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    {word.example}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {totalPages > 1 && (
          <div className="row-between" style={{ marginTop: '1rem', paddingTop: '0.8rem', borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} />
              上一頁
            </button>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              第 {page} / {totalPages} 頁
            </span>
            <button
              type="button"
              className="btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一頁
              <ChevronRight size={15} />
            </button>
          </div>
        )}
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
