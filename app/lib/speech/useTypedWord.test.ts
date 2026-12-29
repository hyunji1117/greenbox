// app/lib/speech/useTypedWord.test.ts

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typingTime, useTypedWord } from './useTypedWord';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useTypedWord', () => {
  it('첫소리부터 한 글자씩 써지고, 말이 바뀌면 같은 앞부분에서 이어 쓴다', () => {
    const { result, rerender } = renderHook(({ word }) => useTypedWord(word), {
      initialProps: { word: '오' },
    });
    const seen: string[] = [];
    const run = (times: number) => {
      for (let i = 0; i < times; i += 1) {
        act(() => vi.advanceTimersByTime(120));
        seen.push(result.current);
      }
    };
    run(1);
    // 아직 "ㅇ"까지만 썼는데 말이 늘어나도 지우지 않고 잇는다
    rerender({ word: '오이' });
    expect(result.current).toBe('ㅇ');
    run(3);
    rerender({ word: '오리' });
    expect(result.current).toBe('오');
    run(2);
    expect(seen).toEqual(['ㅇ', '오', '오ㅇ', '오이', '오ㄹ', '오리']);
  });

  it('긴 말은 기다리지 않고 바로 보여 준다', () => {
    const long = '유통기한 알림이 너무 일찍 와요';
    const { result } = renderHook(() => useTypedWord(long));
    expect(result.current).toBe(long);
    expect(typingTime(long)).toBe(0);
  });
});
