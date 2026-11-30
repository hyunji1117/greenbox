// @vitest-environment node
// app/lib/foods/misses.test.ts

import { describe, expect, it } from 'vitest';
import { namesWithoutIcon, normalizeFoodName } from './misses';

describe('그림 없는 식재료 이름 고르기', () => {
  it('공백을 맞추고, 그림이 있는 이름은 빼고, 같은 이름은 한 번만 남긴다', () => {
    expect(normalizeFoodName('  모링가   가루 ')).toBe('모링가 가루');
    expect(
      namesWithoutIcon([
        '당근',
        '모링가 가루',
        ' 모링가  가루',
        '청양고추',
        '',
      ]),
    ).toEqual(['모링가 가루']);
  });
});
