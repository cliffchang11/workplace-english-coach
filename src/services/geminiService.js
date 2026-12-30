const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

export async function requestGeminiSpeakingFeedback({
  apiKey,
  targetWord,
  userSentence,
}) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    return null;
  }

  const prompt = [
    '你是一位專業的職場英文口說教練，請用繁體中文具體指出錯在哪裡並給出改寫建議。',
    `目標單字/片語：${targetWord.term}（${targetWord.meaning}）`,
    `情境題目：${targetWord.speakingPrompt}`,
    `學習者口說出的句子：「${userSentence}」`,
    '請回傳純 JSON，格式：{"feedback":"具體指出文法/冠詞/搭配詞哪裡有誤與原因（若完全正確也請肯定說明）","suggestion":"一句更道地自然的職場英文改寫示範"}',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1000,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API 呼叫失敗 (${response.status})：${errText.slice(0, 120)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API 未回傳有效批改內容');
  }
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.feedback || parsed.suggestion) {
        return [
          parsed.feedback ? `原因說明：${parsed.feedback}` : '',
          parsed.suggestion ? `道地建議：${parsed.suggestion}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
    }
  } catch {
    // Fallback to plain text if non-JSON
  }
  return text.replace(/\*\*/g, '').trim();
}

export async function requestGeminiWordEnrichment({ apiKey, word }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) return null;

  const prompt = [
    `請為英文單字「${word.term}」（詞性：${word.pos || '不限'}，中文：${word.meaning}）產生職場學習資料。`,
    '請回傳純 JSON，格式：{"collocations":["搭配詞1","搭配詞2"],"example":"一句自然的英文職場例句","exampleZh":"繁體中文翻譯"}',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 600,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini 生成例句失敗 (${response.status})`);
  }

  const data = await response.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('AI 回傳格式無法解析');
  }
  return JSON.parse(jsonMatch[0]);
}

export async function requestGeminiMicroStory({ apiKey, words = [] }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey || words.length === 0) return null;

  const wordList = words
    .slice(0, 10)
    .map((w) => `${w.term} (${w.meaning})`)
    .join(', ');

  const prompt = [
    `請用以下英文單字串成一篇約 70 到 100 字的自然職場／生活英文短文（英文文法必須自然道地，可使用正常縮寫如 today's），讓學習者在閱讀中復現這些單字：${wordList}`,
    '請回傳純 JSON，格式：{"title":"短文標題","story":"英文短文內容","translation":"繁體中文翻譯"}',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 1200,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini 微閱讀生成失敗 (${response.status})`);
  }

  const data = await response.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('AI 微閱讀回傳格式無法解析');
  }
  return JSON.parse(jsonMatch[0]);
}

export async function requestGeminiWordLookup({ apiKey, term }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey || !term) return null;

  const prompt = `請查詢英文單字「${term}」在職場／通用英文中的詞性與繁體中文釋義，回傳純 JSON：{"term":"${term}","pos":"詞性","meaning":"繁體中文釋義","example":"一句簡短英文例句"}`;

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 400,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`查詞失敗 (${response.status})`);
  }

  const data = await response.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('查詞回傳格式無法解析');
  }
  return JSON.parse(jsonMatch[0]);
}
