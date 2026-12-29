# FluentDesk — 職場單字與口說閉環教練

一個結合 **間隔重複（SRS）主動回憶** 與 **雙階段職場口說練習** 的互動英文學習工具，專為中級～中高級（多益 550–750）職場溝通需求設計。

## 核心特色

- **學完即說閉環**：先透過 SRS 主動回憶複習／學習單字與搭配詞（Chunk），接著立刻進入「標準例句跟讀暖身」與「職場情境造句」。
- **混合職場字庫 ＋ 自訂匯入**：內建結合 **7000 單 Level 4–6 精選** 與 **職場高頻片語／詞彙**，並支援單筆新增與多行／JSON 批次匯入。
- **免 API Key 即用，選配 AI 批改**：預設採用瀏覽器內建語音合成（TTS）與語音辨識（STT）檢查目標單字使用；若於設定頁填入 Google Gemini API Key，可額外解鎖文法修正與更道地的職場改寫建議。
- **雙模資料保存（Firebase + 本機降級）**：支援 Google 帳號登入與 Firestore 個人隔離同步；尚未設定 Firebase 專案時可直接使用本機試用模式。

## 快速開始

```bash
npm install
npm run dev
```

## 執行自動化測試與建置

```bash
npm test
npm run build
```

## Firebase 雲端同步設定（選用）

1. 在 Firebase Console 建立專案，啟用 **Authentication（Google 登入）** 與 **Cloud Firestore**。
2. 複製 `.env.example` 為 `.env`（或直接在網頁右上角「設定」填入 Firebase 設定），填入你的專案資訊。
3. 建議於 Firestore 設定以下安全規則，確保資料嚴格個人隔離：

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

