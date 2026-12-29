export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeechRecognitionSupported() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function speakEnglish(text, { rate = 0.95 } = {}) {
  if (!isSpeechSynthesisSupported() || !text) {
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function startEnglishRecognition({ onResult, onError, onEnd } = {}) {
  if (!isSpeechRecognitionSupported()) {
    onError?.('此瀏覽器不支援語音辨識（建議使用 Chrome / Edge），你仍可使用下方文字輸入模擬口說測試。');
    return null;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += ` ${piece}`;
      } else {
        interim += piece;
      }
    }
    const combined = `${finalTranscript} ${interim}`.trim();
    onResult?.(combined, Boolean(finalTranscript.trim()));
  };

  recognition.onerror = (event) => {
    onError?.(event.error === 'not-allowed' ? '未取得麥克風權限，請允許瀏覽器存取麥克風。' : `語音辨識中斷：${event.error}`);
  };

  recognition.onend = () => {
    onEnd?.(finalTranscript.trim());
  };

  recognition.start();
  return recognition;
}

/**
 * 檢查口說轉錄文字是否成功使用目標單字或搭配關鍵詞，並檢核句子完整度
 */
export function evaluateSpokenResponse(transcript, targetWord) {
  const clean = (transcript || '').trim();
  if (!clean) {
    return {
      passed: false,
      matchedKeyword: null,
      wordCount: 0,
      feedback: '尚未偵測到英文句子，請再試一次或輸入你的句子。',
    };
  }

  const normalized = clean.toLowerCase();
  const words = normalized.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const candidates = Array.from(
    new Set(
      [targetWord.term, ...(targetWord.keywords || [])]
        .map((k) => (k || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );

  let matchedKeyword = null;
  for (const kw of candidates) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(normalized)) {
      matchedKeyword = kw;
      break;
    }
  }

  if (!matchedKeyword) {
    return {
      passed: false,
      matchedKeyword: null,
      wordCount,
      feedback: `系統已辨識你的句子，但還沒聽到目標單字「${targetWord.term}」，請試著把它放進句子裡再說一次！`,
    };
  }

  if (wordCount < 3) {
    return {
      passed: false,
      matchedKeyword,
      wordCount,
      feedback: `有唸出「${matchedKeyword}」，但句子太短了（僅 ${wordCount} 個字），請試著講出完整一點的職場句子（至少 3 個字）。`,
    };
  }

  return {
    passed: true,
    matchedKeyword,
    wordCount,
    feedback: `太棒了！你成功在完整句子中使用了「${matchedKeyword}」（共 ${wordCount} 字）。`,
  };
}

