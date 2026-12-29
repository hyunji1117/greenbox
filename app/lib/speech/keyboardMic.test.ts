// app/lib/speech/keyboardMic.test.ts

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HINT_MS, isAppleMobile, useKeyboardMic } from './keyboardMic';

const check = (userAgent: string, maxTouchPoints = 5) => {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
  return isAppleMobile();
};

afterEach(() => vi.unstubAllGlobals());

describe('isAppleMobile', () => {
  it('아이폰과 아이패드는 브라우저와 상관없이 고른다', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)';
    expect(check(`${iphone} Version/27.0 Safari/604.1`)).toBe(true);
    expect(check(`${iphone} CriOS/143.0 Safari/604.1`)).toBe(true);
    expect(check('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true);
  });

  it('맥과 갤럭시는 뺀다', () => {
    expect(check('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(
      false,
    );
    expect(check('Mozilla/5.0 (Linux; Android 14; SM-A346N)')).toBe(false);
  });
});

describe('useKeyboardMic', () => {
  it('누르면 입력창을 열고 안내를 보여 준 뒤, 말하지 않아도 저절로 닫고 포커스는 둔다', () => {
    vi.useFakeTimers();
    const input = document.body.appendChild(document.createElement('input'));
    const { result } = renderHook(() => useKeyboardMic({ current: input }));

    act(() => result.current.open());
    expect(result.current.isHinting).toBe(true);
    act(() => vi.advanceTimersByTime(HINT_MS));
    expect(result.current.isHinting).toBe(false);
    expect(document.activeElement).toBe(input);

    // 다시 누르면 또 보여 준다
    act(() => result.current.open());
    expect(result.current.isHinting).toBe(true);
    input.remove();
    vi.useRealTimers();
  });
});
