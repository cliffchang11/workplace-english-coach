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
    '你是一位專業的職場英文口說教練，請用繁體中文簡潔回覆（不超過 120 字）。',
    `目標單字/片語：${targetWord.term}（${targetWord.meaning}）`,
    `情境題目：${targetWord.speakingPrompt}`,
    `學習者口說出的句子：「${userSentence}」`,
    '請提供：',
    '1. 文法與用字自然度簡評（若有錯請直接指出）',
    '2. 一句更道地自然的職場改寫示範（英文）',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 280,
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
  return text.trim();
}

export async function requestGeminiWordEnrichment({ apiKey, word }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) return null;

  const prompt = [
    `請為英文單字「${word.term}」（詞性：${word.pos || '不限'}，中文：${word.meaning}）產生職場學習資料。`,
    '請只回傳純 JSON（不要加 Markdown 標記），格式如下：',
    '{"collocations":["搭配詞1","搭配詞2"],"example":"一句自然的英文職場例句（使用標準半形撇號）","exampleZh":"例句的繁體中文翻譯"}',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 250 },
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
    `請用以下英文單字串成一篇約 70 到 100 字的自然職場／生活英文短文，讓學習者在閱讀中復現這些單字：${wordList}`,
    '請只回傳純 JSON（不要加 Markdown 標記），使用標準半形撇號，格式如下：',
    '{"title":"短文標題","story":"英文短文內容","translation":"繁體中文翻譯"}',
  ].join('\n');

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5, maxOutputTokens: 420 },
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

