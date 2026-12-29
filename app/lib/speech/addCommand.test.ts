// app/lib/speech/addCommand.test.ts

import { describe, expect, it } from 'vitest';
import { mockItems } from '@/app/data/mockItems';
import { stripAddCommand } from './addCommand';

describe('stripAddCommand', () => {
  it.each([
    ['당근 추가해줘', '당근'],
    ['오이 추가해 줘', '오이'],
    ['당근추가해줘', '당근'],
    ['당근을 추가해 주세요', '당근'],
    ['오이를 좀 넣어 줘', '오이'],
    ['당근 좀 추가해줄래', '당근'],
    ['냉장고에 우유 넣어줘', '우유'],
    ['장볼 리스트에 두부 담아 줘', '두부'],
    ['방울토마토 등록할게요', '방울토마토'],
    ['우유 사야 돼', '우유'],
    ['유기농 우유 추가', '유기농 우유'],
    ['포도 추가해줘', '포도'],
    ['마늘 추가해줘', '마늘'],
  ])('"%s"에서 "%s"만 남긴다', (spoken, name) => {
    expect(stripAddCommand(spoken)).toBe(name);
  });

  it('이름만 말했으면 바꾸지 않고, 이름 없이 부탁만 하면 들은 그대로 둔다', () => {
    for (const { name } of mockItems) expect(stripAddCommand(name)).toBe(name);
    expect(stripAddCommand('추가해줘')).toBe('추가해줘');
  });
});
