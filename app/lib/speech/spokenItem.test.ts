// app/lib/speech/spokenItem.test.ts

import { describe, expect, it } from 'vitest';
import { mockItems } from '@/app/data/mockItems';
import { parseSpokenItem } from './spokenItem';

describe('parseSpokenItem', () => {
  it.each([
    ['오이 하나 추가해줘', '오이', 1, undefined],
    ['당근 2개 추가해줘', '당근', 2, '개'],
    ['배추 두 포기 추가해줘', '배추', 2, '포기'],
    ['배추 두포기', '배추', 2, '포기'],
    ['당근을 세 개만 넣어 줘', '당근', 3, '개'],
    ['오이 하나 더 추가해줘', '오이', 1, undefined],
    ['당근 추가해줘 두 개', '당근', 2, '개'],
    ['계란 삼십 구 추가', '계란', 30, '구'],
    ['양파 대 세 개 추가해줘', '양파', 3, '개'],
    ['양파 중자로 두 개', '양파', 2, '개'],
    ['큰 양파 두 개 추가해줘', '양파', 2, '개'],
    ['양파 두 개 큰 거로 추가해줘', '양파', 2, '개'],
    ['양파 소 추가해줘', '양파', 1, undefined],
    ['계란 39 추가해 줘', '계란', 30, '구'],
    ['당근 39개', '당근', 39, '개'],
    ['계란 한 판 추가해줘', '계란', 30, '구'],
    ['두부 한 모', '두부', 1, '모'],
    ['대파 열두 단', '대파', 12, '단'],
    ['콩나물 두 봉지 담아줘', '콩나물', 2, '봉'],
    ['삼겹살 육백 그램 추가해줘', '삼겹살', 600, 'g'],
    ['돼지고기 1.5kg', '돼지고기', 1500, 'g'],
    ['삼겹살 한 근', '삼겹살', 600, 'g'],
    ['고등어 두 마리 넣어 주세요', '고등어', 2, '마리'],
    ['우유 두 팩 사야 돼', '우유', 2, '팩'],
    ['양파 한 망 추가해줘', '양파', 1, '봉'],
    ['고등어 한 손 추가해줘', '고등어', 2, '마리'],
    ['바나나 한 손', '바나나', 1, '송이'],
    ['귤 한 박스 추가해줘', '귤', 1, '묶음'],
    ['감자 두 소쿠리 추가해줘', '감자', 2, undefined],
    ['당근 3바구니', '당근', 3, undefined],
    ['우유 1리터 두 개 추가해줘', '우유', 2, '개'],
    ['당근 백오십 개', '당근', 99, '개'],
    ['포도 두 송이', '포도', 2, '송이'],
    ['당근 추가해줘', '당근', 1, undefined],
  ])('"%s"', (spoken, name, quantity, unit) => {
    expect(parseSpokenItem(spoken)).toEqual(
      unit ? { name, quantity, unit } : { name, quantity },
    );
  });

  it('이름만 말했으면 이름을 건드리지 않고 한 개로 본다', () => {
    for (const { name } of mockItems) {
      expect(parseSpokenItem(name)).toEqual({ name, quantity: 1 });
    }
    expect(parseSpokenItem('두 개')).toEqual({ name: '두 개', quantity: 1 });
    expect(parseSpokenItem('우유 2리터')).toEqual({
      name: '우유',
      quantity: 1,
    });
  });
});
