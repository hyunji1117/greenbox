// @vitest-environment node
// app/lib/speech/understandItem.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { understandItem } from './understandItem';

const fetchMock = vi.fn();
const answer = (value: unknown, status = 200) =>
  new Response(
    JSON.stringify({
      output: [
        { type: 'reasoning' },
        {
          type: 'message',
          content: [{ type: 'output_text', text: JSON.stringify(value) }],
        },
      ],
    }),
    { status },
  );

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('OPENAI_API_KEY', 'test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('understandItem', () => {
  it('이름, 수량, 단위를 돌려주고, 저장하지 않게 보낸다', async () => {
    fetchMock.mockResolvedValue(
      answer({ name: '양파', said: '개', count: 300, unit: '개', per: 1 }),
    );
    expect(await understandItem('양파 대 삼백 개 추가해 줘.')).toEqual({
      name: '양파',
      quantity: 99,
      unit: '개',
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).store).toBe(false);
  });

  it.each([
    ['고등어 두 손', '고등어', 2, 2, '마리', 4, '마리'],
    ['소고기 두 근 반', '소고기', 2.5, 600, 'g', 1500, 'g'],
    ['두부 반 모', '두부', 0.5, 1, '모', 1, '모'],
    ['마늘 두 접', '마늘', 2, 100, '개', 2, '묶음'],
    ['쌀 20kg', '쌀', 20, 1000, 'g', 1, '봉'],
  ])(
    '"%s"의 수량을 계산하고, 너무 크면 덩어리로 센다',
    async (spoken, name, count, per, unit, quantity, saved) => {
      fetchMock.mockResolvedValue(answer({ name, said: '', count, unit, per }));
      expect(await understandItem(spoken)).toEqual({
        name,
        quantity,
        unit: saved,
      });
    },
  );

  it('저장할 수 있는 단위로 말했으면 답이 달라도 말한 단위를 쓴다', async () => {
    fetchMock.mockResolvedValue(
      answer({ name: '배추', said: '포기', count: 2, unit: '개', per: 1 }),
    );
    expect(await understandItem('대추 두 포기')).toEqual({
      name: '배추',
      quantity: 2,
      unit: '포기',
    });
  });

  it('이름만 말했으면 묻지 않는다', async () => {
    expect(await understandItem('양파.')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('실패하거나 답이 형식에 맞지 않으면 null이라 규칙으로 나눈다', async () => {
    fetchMock.mockResolvedValueOnce(answer({}, 500));
    expect(await understandItem('양파 두 개')).toBeNull();
    fetchMock.mockResolvedValueOnce(
      answer({ name: '양파', said: '개', count: 0, unit: '개', per: 1 }),
    );
    expect(await understandItem('양파 두 개')).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    expect(await understandItem('양파 두 개')).toBeNull();
  });
});
