import React, { useState } from 'react';
import { X, Save, Key, RotateCcw } from 'lucide-react';

export default function SettingsModal({
  geminiKey,
  onSaveGeminiKey,
  onResetToday,
  onClose,
}) {
  const [apiKeyInput, setApiKeyInput] = useState(geminiKey || '');
  const [msg, setMsg] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    onSaveGeminiKey(apiKeyInput);
    setMsg('設定已儲存！');
  };

  const handleReset = () => {
    onResetToday?.();
    setMsg('已重設今日學習進度（保留昨日以前已學紀錄），請關閉視窗開始今天的新單字！');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="系統設定">
      <div className="modal-box">
        <div className="row-between" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>系統設定</h2>
          <button type="button" className="btn" onClick={onClose} aria-label="關閉設定">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: '0 0 0.4rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Key size={17} /> 選配：Google Gemini API Key（AI 口說批改）
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: 0 }}>
              不填寫完全不影響單字複習與語音檢查；填入後可在口說練習獲得文法修正與職場道地說法建議（僅存於本機與你的專屬帳號）。
            </p>
            <input
              aria-label="Gemini API Key"
              type="password"
              className="input"
              placeholder="貼上你的 Gemini API Key（選填）"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem', marginTop: '1rem' }}>
            <h3 style={{ margin: '0 0 0.4rem' }}>進度管理</h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: 0 }}>
              若今天測試過程中產生過多暫存進度，可一鍵清除「今日」紀錄，完整保留昨天以前的已學單字。
            </p>
            <button type="button" className="btn btn-warning" onClick={handleReset}>
              <RotateCcw size={15} />
              重設今日學習進度（保留昨日以前紀錄）
            </button>
          </div>

          {msg && <div className="alert success">{msg}</div>}

          <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              <Save size={15} />
              儲存設定
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
