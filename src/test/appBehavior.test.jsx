import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';

describe('FluentDesk 實質行為級端到端模擬測試', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('完整模擬：調整每日字數 -> 主動回憶 SRS -> 跟讀暖身 -> 情境口說檢查 -> 完成閉環', async () => {
    render(<App />);

    // 1. 預設為本機試用模式，可自由調整為 3 字
    expect(screen.getByText('本機試用模式')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '3 字' }));

    // 2. 進入學習閉環
    fireEvent.click(screen.getByRole('button', { name: /開始本輪閉環學習/i }));
    expect(screen.getByText(/階段 1\/2：主動回憶 \(1 \/ 3\)/)).toBeInTheDocument();

    // 驗證單字可左右切換與「未評分題目不會因先評後面而消失」
    const term1 = screen.getByRole('heading', { level: 2 }).textContent;
    fireEvent.click(screen.getByRole('button', { name: /下一個/i }));
    expect(screen.getByText(/階段 1\/2：主動回憶 \(2 \/ 3\)/)).toBeInTheDocument();
    const term2 = screen.getByRole('heading', { level: 2 }).textContent;
    expect(term2).not.toBe(term1);
    fireEvent.click(screen.getByRole('button', { name: /上一個/i }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(term1);

    // 故意跳到第 3 題先評分，系統應自動帶回未評分的第 1 題，而不是直接結束回憶階段
    fireEvent.click(screen.getByRole('button', { name: /跳至第 3 個單字/i }));
    expect(screen.getByText(/階段 1\/2：主動回憶 \(3 \/ 3\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /顯示答案與搭配詞/i }));
    fireEvent.click(screen.getByRole('button', { name: /想起來了/i }));
    expect(screen.getByText(/階段 1\/2：主動回憶 \(1 \/ 3\)/)).toBeInTheDocument();

    // 完成剩下 2 個單字的主動回憶，評分後不應自動跳轉階段，應點擊「進入口說閉環階段」
    for (let i = 0; i < 2; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /顯示答案與搭配詞/i }));
      fireEvent.click(screen.getByRole('button', { name: /想起來了/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /進入口說閉環階段/i }));

    // 4. 進入階段 2：口說閉環（步驟 1 跟讀暖身 -> 步驟 2 情境造句）
    expect(screen.getByText(/階段 2\/2：職場口說閉環 \(1 \/ 3\)/)).toBeInTheDocument();
    expect(screen.getByText(/口說步驟 1\/2：跟讀暖身/)).toBeInTheDocument();

    // 取得當前第一個單字名稱（align）
    const firstTerm = screen.getByRole('heading', { level: 2 }).textContent;
    fireEvent.click(screen.getByRole('button', { name: /我已跟讀暖身完成/i }));

    expect(screen.getByText(/口說步驟 2\/2：職場情境造句/)).toBeInTheDocument();

    // 先輸入不包含目標單字的句子 -> 應該提示尚未聽到目標單字
    const textarea = screen.getByLabelText(/辨識結果 \/ 口說句子/);
    fireEvent.change(textarea, { target: { value: 'Let us start the meeting now.' } });
    fireEvent.click(screen.getByRole('button', { name: '檢查口說表現' }));
    expect(screen.getByText(/還沒聽到目標單字/)).toBeInTheDocument();

    // 改輸入包含目標單字的完整句子 -> 應該通過
    fireEvent.change(textarea, {
      target: { value: `We should ${firstTerm} with the team before Friday.` },
    });
    fireEvent.click(screen.getByRole('button', { name: '檢查口說表現' }));
    expect(screen.getByText(/太棒了！你成功在完整句子中使用了/)).toBeInTheDocument();

    // 完成第 1 題並快速走完第 2、3 題
    fireEvent.click(screen.getByRole('button', { name: '下一題' }));
    fireEvent.click(screen.getByRole('button', { name: /我已跟讀暖身完成/i }));
    fireEvent.click(screen.getByRole('button', { name: '下一題' }));
    fireEvent.click(screen.getByRole('button', { name: /我已跟讀暖身完成/i }));
    fireEvent.click(screen.getByRole('button', { name: '完成本輪學習' }));

    expect(screen.getByText(/本輪「單字＋口說」閉環完成！/)).toBeInTheDocument();

    // 返回儀表板確認統計更新
    fireEvent.click(screen.getByRole('button', { name: '返回儀表板' }));
    expect(screen.getByText('1 天')).toBeInTheDocument();
    expect(screen.getByText('1 句')).toBeInTheDocument();
  });

  it('模擬字庫管理新增單字與批次匯入，以及選配 Gemini API 批改行為', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: '1. 文法正確自然。\n2. 更道地說法：Let us align on the timeline.' }],
            },
          },
        ],
      }),
    });

    render(<App />);

    // 1. 字庫管理：切換單元分類篩選並新增單筆單字
    fireEvent.click(screen.getByRole('button', { name: /字庫管理/i }));
    fireEvent.click(screen.getByRole('button', { name: /會議、簡報與專案管理/i }));
    expect(screen.getByRole('button', { name: /專攻此單元開始練習/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('單字 / 片語 *'), {
      target: { value: 'leverage' },
    });
    fireEvent.change(screen.getByLabelText('中文釋義 *'), {
      target: { value: '善用、發揮槓桿效益' },
    });
    fireEvent.click(screen.getByRole('button', { name: '加入字庫' }));
    expect(screen.getByText(/已新增「leverage」/)).toBeInTheDocument();

    // 2. 設定頁填入 Gemini API Key
    fireEvent.click(screen.getByRole('button', { name: '開啟設定' }));
    fireEvent.change(screen.getByLabelText('Gemini API Key'), {
      target: { value: 'fake-gemini-key-for-test' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存設定' }));
    fireEvent.click(screen.getByRole('button', { name: '關閉設定' }));

    // 3. 回到儀表板並開始練習，驗證填入 Key 後口說通過會觸發 Gemini AI 批改
    fireEvent.click(screen.getByRole('button', { name: /學習儀表板/i }));
    fireEvent.click(screen.getByRole('button', { name: '3 字' }));
    fireEvent.click(screen.getByRole('button', { name: /開始本輪閉環學習/i }));

    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /顯示答案與搭配詞/i }));
      fireEvent.click(screen.getByRole('button', { name: /想起來了/i }));
    }

    // 全部評分完畢後點擊「進入微閱讀階段」，測試生成短文與點擊生字加入 SRS 複習
    fireEvent.click(screen.getByRole('button', { name: /進入微閱讀階段/i }));
    expect(screen.getByText('語境加值：本輪單字微閱讀')).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Team Sync',
                    story: 'It is crucial to align on our priorities.',
                    translation: '對齊優先順序至關重要。',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: /生成本輪單字微閱讀短文/i }));
    await waitFor(() => {
      expect(screen.getByText('Team Sync')).toBeInTheDocument();
    });

    // 點擊短文中的非目標生字 crucial（模擬 AI 查詞並一鍵加入 SRS 複習）
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    term: 'crucial',
                    pos: 'adj.',
                    meaning: '至關重要的',
                    example: 'Time management is crucial.',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    fireEvent.click(screen.getByText('crucial'));
    await waitFor(() => {
      expect(screen.getByText('至關重要的')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /加入我的 SRS 複習/i }));
    expect(screen.getByRole('button', { name: /已加入複習排程/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /讀完了，進入階段 3/i }));

    fireEvent.click(screen.getByRole('button', { name: /我已跟讀暖身完成/i }));
    const textarea = screen.getByLabelText(/辨識結果 \/ 口說句子/);
    fireEvent.change(textarea, {
      target: { value: 'We need to align on the project timeline.' },
    });
    fireEvent.click(screen.getByRole('button', { name: '檢查口說表現' }));

    await waitFor(() => {
      expect(screen.getByText(/Gemini AI 職場口說建議/)).toBeInTheDocument();
      expect(screen.getByText(/文法正確自然/)).toBeInTheDocument();
    });
    const geminiCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('generativelanguage.googleapis.com')
    );
    expect(geminiCalls).toHaveLength(3);
  });

  it('模擬今日進度扣減與中斷後接續上次未完成進度', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '3 字' }));
    fireEvent.click(screen.getByRole('button', { name: /開始本輪閉環學習/i }));

    // 學完 2 個字後中斷離開
    for (let i = 0; i < 2; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /顯示答案與搭配詞/i }));
      fireEvent.click(screen.getByRole('button', { name: /想起來了/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /結束本次練習/i }));

    // 儀表板應顯示今日已學 2 / 3 字，且開新一輪仍以完整 3 字為單位，同時出現「繼續上次未完成進度」按鈕
    expect(screen.getByText(/2 \/ 3 字/)).toBeInTheDocument();
    expect(screen.getByText(/還差 1 個新字達標/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /開始本輪閉環學習（3 字）/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /繼續上次未完成進度/i })).toBeInTheDocument();

    // 點擊繼續應回到第 3 題
    fireEvent.click(screen.getByRole('button', { name: /繼續上次未完成進度/i }));
    expect(screen.getByText(/階段 1\/2：主動回憶 \(3 \/ 3\)/)).toBeInTheDocument();

    // 測試設定頁的「重設今日學習進度」功能
    fireEvent.click(screen.getByRole('button', { name: '開啟設定' }));
    fireEvent.click(screen.getByRole('button', { name: /重設今日學習進度/i }));
    fireEvent.click(screen.getByRole('button', { name: '關閉設定' }));
    expect(screen.getByText(/0 \/ 3 字/)).toBeInTheDocument();
  });
});

