// app/lib/ai/limits.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkLimit, limitFor, remainingNotice } from './limits';

afterEach(() => vi.unstubAllEnvs());

describe('limitFor', () => {
  it('기본값은 레시피 하루 10 한 달 100, 그림 하루 20 한 달 150, 사진 찾기 하루 20', () => {
    expect(limitFor('recipe')).toEqual({ day: 10, month: 100 });
    expect(limitFor('image')).toEqual({ day: 20, month: 150 });
    expect(limitFor('vision')).toEqual({ day: 20, month: null });
  });

  it('환경변수로 바꿀 수 있지만 하루 값은 20을 넘지 않는다', () => {
    vi.stubEnv('RECIPE_DAILY_LIMIT', '3');
    vi.stubEnv('RECIPE_MONTHLY_LIMIT', '300');
    vi.stubEnv('IMAGE_DAILY_LIMIT', '50');
    expect(limitFor('recipe')).toEqual({ day: 3, month: 300 });
    expect(limitFor('image').day).toBe(20);
  });

  it('숫자가 아니거나 음수면 기본값을 쓴다', () => {
    vi.stubEnv('RECIPE_DAILY_LIMIT', 'abc');
    vi.stubEnv('RECIPE_MONTHLY_LIMIT', '-5');
    expect(limitFor('recipe')).toEqual({ day: 10, month: 100 });
  });
});

describe('checkLimit', () => {
  const limit = { day: 10, month: 100 };
  it('하루와 한 달 중 먼저 찬 쪽을 알려 준다', () => {
    expect(checkLimit(limit, { day: 9, month: 50 })).toEqual({ allowed: true });
    expect(checkLimit(limit, { day: 10, month: 50 })).toEqual({
      allowed: false,
      period: 'day',
    });
    expect(checkLimit(limit, { day: 2, month: 100 })).toEqual({
      allowed: false,
      period: 'month',
    });
  });
});

describe('remainingNotice', () => {
  const limit = { day: 10, month: 100 };
  it('80% 전에는 알리지 않는다', () => {
    expect(remainingNotice(limit, { day: 7, month: 79 })).toBeNull();
  });
  it('80% 이상이면 덜 남은 쪽을 알린다', () => {
    expect(remainingNotice(limit, { day: 8, month: 20 })).toEqual({
      period: 'day',
      count: 2,
    });
    expect(remainingNotice(limit, { day: 8, month: 99 })).toEqual({
      period: 'month',
      count: 1,
    });
  });
});
