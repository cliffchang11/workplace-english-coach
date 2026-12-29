import React, { useState } from 'react';
import { X, Save, Trash2, Key, Cloud } from 'lucide-react';
import {
  getActiveFirebaseConfig,
  saveFirebaseConfig,
  clearSavedFirebaseConfig,
  resetFirebaseServices,
} from '../services/firebaseClient';

export default function SettingsModal({
  geminiKey,
  onSaveGeminiKey,
  onFirebaseConfigChanged,
  onClose,
}) {
  const existingFb = getActiveFirebaseConfig() || {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  };

  const [apiKeyInput, setApiKeyInput] = useState(geminiKey || '');
  const [fbConfig, setFbConfig] = useState(existingFb);
  const [msg, setMsg] = useState('');

  const handleSaveAll = async (e) => {
    e.preventDefault();
    onSaveGeminiKey(apiKeyInput);

    if (fbConfig.apiKey.trim() && fbConfig.projectId.trim()) {
      saveFirebaseConfig({
        apiKey: fbConfig.apiKey.trim(),
        authDomain: fbConfig.authDomain.trim(),
        projectId: fbConfig.projectId.trim(),
        storageBucket: fbConfig.storageBucket.trim(),
        messagingSenderId: fbConfig.messagingSenderId.trim(),
        appId: fbConfig.appId.trim(),
      });
      await resetFirebaseServices();
      onFirebaseConfigChanged();
      setMsg('設定已儲存！Firebase 連線與 Gemini 設定已更新。');
    } else {
      setMsg('Gemini 設定已儲存！（未填完整 Firebase 專案欄位，維持目前本機試用模式）');
    }
  };

  const handleClearFirebase = async () => {
    clearSavedFirebaseConfig();
    await resetFirebaseServices();
    setFbConfig({
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    });
    onFirebaseConfigChanged();
    setMsg('已清除本機儲存的 Firebase 設定，恢復為本機試用模式。');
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

        <form onSubmit={handleSaveAll}>
          <div style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.4rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Key size={17} /> 選配：Google Gemini API Key（AI 口說批改）
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: 0 }}>
              不填寫完全不影響單字複習與語音檢查；填入後可在口說練習獲得文法修正與職場道地說法建議（僅存於本機瀏覽器）。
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

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
            <h3 style={{ margin: '0 0 0.4rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cloud size={17} /> Firebase 專案設定（Google 登入與跨裝置同步）
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: 0 }}>
              可直接填入你的 Firebase Web App 設定，或透過專案根目錄 <code>.env</code> 設定。
            </p>

            <div style={{ display: 'grid', gap: '0.5rem' }}>
              <input
                className="input"
                placeholder="apiKey"
                value={fbConfig.apiKey}
                onChange={(e) => setFbConfig({ ...fbConfig, apiKey: e.target.value })}
              />
              <input
                className="input"
                placeholder="authDomain (例如 xxx.firebaseapp.com)"
                value={fbConfig.authDomain}
                onChange={(e) => setFbConfig({ ...fbConfig, authDomain: e.target.value })}
              />
              <input
                className="input"
                placeholder="projectId"
                value={fbConfig.projectId}
                onChange={(e) => setFbConfig({ ...fbConfig, projectId: e.target.value })}
              />
              <input
                className="input"
                placeholder="appId (選填)"
                value={fbConfig.appId}
                onChange={(e) => setFbConfig({ ...fbConfig, appId: e.target.value })}
              />
            </div>
          </div>

          {msg && <div className="alert success">{msg}</div>}

          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="btn" onClick={handleClearFirebase}>
              <Trash2 size={15} />
              清除 Firebase 設定
            </button>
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

