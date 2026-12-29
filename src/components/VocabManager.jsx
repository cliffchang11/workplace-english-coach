import React, { useState, useMemo } from 'react';
import { Plus, Upload, Volume2, Search } from 'lucide-react';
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
}) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');

  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [pos, setPos] = useState('v./n.');
  const [example, setExample] = useState('');
  const [formMsg, setFormMsg] = useState(null);

  const [batchText, setBatchText] = useState('');
  const [batchResult, setBatchResult] = useState(null);

  const filtered = useMemo(
    () => filterVocab(allVocab, { query, source: sourceFilter }),
    [allVocab, query, sourceFilter]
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
        <h2 style={{ marginTop: 0 }}>新增自訂單字</h2>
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

      <div className="card">
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>字庫總覽（{filtered.length} / {allVocab.length}）</h3>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <input
                aria-label="搜尋單字"
                className="input"
                style={{ width: 210 }}
                placeholder="搜尋單字或中文..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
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
            return (
              <div key={word.id} className="vocab-item">
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{word.term}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {word.pos} {word.phonetic}
                    </span>{' '}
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
                <div style={{ marginTop: '0.25rem' }}>{word.meaning}</div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                  {word.example}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

