// app/lib/speech/spokenItem.ts
// "배추 두 포기 추가해줘"에서 이름(배추), 수량(2), 단위(포기)를 나눈다 (2026-12-29)
// 갤럭시와 컴퓨터에서 쓰고, 아이폰은 서버의 GPT(understandItem.ts)가 답하지 못했을 때 쓴다
// 단위를 말하지 않으면("오이 하나") 단위를 비워 두고 지금처럼 이름으로 정한다 (app/lib/items/units.ts)

import type { SpokenItem } from '@/app/lib/schemas/transcribe';
import { isFoodWord } from '@/app/lib/items/foodVocabulary';
import { foodGroupOf } from '@/app/lib/shelves/recommend';
import {
  GRAM,
  quantityLimits,
  suggestedUnit,
  type Unit,
} from '@/app/lib/items/units';
import {
  dropObjectParticle,
  stripAddCommand,
} from '@/app/lib/speech/addCommand';

// "양파 대", "큰 양파", "양파 큰 거로"의 크기 말. 이름에 넣지 않는다
const SIZE_BEFORE = /^(?:아주\s+)?(?:큰|작은|중간)\s+/u;
const SIZE_AFTER =
  /\s+(?:(?:특대|왕|소|중|대)(?:자|짜)?|(?:큰|작은|중간)\s*(?:거|것|걸|크기|사이즈))(?:으?로)?$/u;
// "우유 1리터", "콜라 500ml"의 용량
const VOLUME = /\s*\d+(?:\.\d+)?\s*(?:리터|밀리리터|밀리|미리|ml|l)$/iu;
const dropSize = (text: string) =>
  text
    .replace(SIZE_BEFORE, '')
    .replace(VOLUME, '')
    .replace(SIZE_AFTER, '')
    .trim();

const ONES: Record<string, number> = {
  하나: 1,
  한: 1,
  둘: 2,
  두: 2,
  셋: 3,
  세: 3,
  석: 3,
  넷: 4,
  네: 4,
  넉: 4,
  다섯: 5,
  여섯: 6,
  일곱: 7,
  여덟: 8,
  아홉: 9,
};
const TENS: Record<string, number> = {
  열: 10,
  스물: 20,
  스무: 20,
  서른: 30,
  마흔: 40,
  쉰: 50,
  예순: 60,
  일흔: 70,
  여든: 80,
  아흔: 90,
};
const DIGITS: Record<string, number> = {
  일: 1,
  이: 2,
  삼: 3,
  사: 4,
  오: 5,
  육: 6,
  칠: 7,
  팔: 8,
  구: 9,
};
const PLACES: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };

// 말하는 단위 → 저장하는 단위. times: 저장할 때 곱하는 수 (계란 한 판은 30구, 1kg은 1000g)
const UNITS: Record<string, { unit?: Unit; times?: number }> = {
  개: { unit: '개' },
  구: { unit: '구' },
  모: { unit: '모' },
  단: { unit: '단' },
  봉지: { unit: '봉' },
  봉다리: { unit: '봉' },
  봉: { unit: '봉' },
  팩: { unit: '팩' },
  통: { unit: '통' },
  포기: { unit: '포기' },
  묶음: { unit: '묶음' },
  다발: { unit: '묶음' },
  마리: { unit: '마리' },
  캔: { unit: '캔' },
  병: { unit: '병' },
  송이: { unit: '송이' },
  장: { unit: '장' },
  킬로그램: { unit: GRAM, times: 1000 },
  킬로: { unit: GRAM, times: 1000 },
  키로: { unit: GRAM, times: 1000 },
  kg: { unit: GRAM, times: 1000 },
  그램: { unit: GRAM },
  그람: { unit: GRAM },
  g: { unit: GRAM },
  판: { unit: '구', times: 30 },
  근: { unit: GRAM, times: 600 },
  관: { unit: GRAM, times: 3750 },
  손: { unit: '마리', times: 2 },
  두름: { unit: '마리', times: 20 },
  축: { unit: '마리', times: 20 },
  쾌: { unit: '마리', times: 20 },
  꾸러미: { unit: '구', times: 10 },
  다스: { times: 12 },
  접: { unit: '묶음' },
  톳: { unit: '묶음' },
  박스: { unit: '묶음' },
  상자: { unit: '묶음' },
  망: { unit: '봉' },
  포대: { unit: '봉' },
  // 저장할 수 있는 단위에 없는 것. 수만 쓰고 단위는 이름으로 정한다
  알: {},
  자루: {},
  뿌리: {},
  줄기: {},
  줄: {},
  쪽: {},
  조각: {},
};

const longestFirst = (words: string[]) =>
  words.sort((a, b) => b.length - a.length).join('|');
const UNIT = longestFirst(Object.keys(UNITS));
const ONE = longestFirst(Object.keys(ONES));
const TEN = longestFirst(Object.keys(TENS));
const NATIVE = `(?:${TEN})(?:${ONE})?|${ONE}`;
const NUMBER = '\\d+(?:\\.\\d+)?';
// "삼십 구", "육백 그램". "이", "오" 같은 글자는 이름에도 흔해서 단위가 뒤에 올 때만 수로 본다
const SINO = '[일이삼사오육칠팔구십백천]+';
const TAIL = '(?:\\s*(?:정도|쯤|씩|만|를|을|더))*';
const AMOUNT = new RegExp(
  `(?:\\s+|(?=\\d)|(?=하나))(?:(${NUMBER}|${NATIVE}|${SINO})\\s*(${UNIT})|(${NUMBER}|${NATIVE}))${TAIL}$`,
  'iu',
);

// 위 표에 없는 단위 ("감자 두 소쿠리"). 앞이 아는 식재료일 때만 단위로 보고 이름에서 뗀다
const OTHER_AMOUNT = new RegExp(
  `^(.+?)\\s+(?:(${NATIVE})\\s+|(${NUMBER})\\s*)[가-힣]{1,5}$`,
  'u',
);

function otherAmount(text: string): SpokenItem | null {
  const match = OTHER_AMOUNT.exec(text);
  const name = match && dropSize(match[1]);
  if (!match || !name || !isFoodWord(name)) return null;
  const quantity = Math.round(toNumber(match[2] ?? match[3]));
  return {
    name,
    quantity: Math.min(quantityLimits('').max, Math.max(1, quantity)),
  };
}

function toNumber(word: string): number {
  if (/^\d/.test(word)) return Number(word);
  if (word in ONES) return ONES[word];
  const ten = Object.keys(TENS).find(key => word.startsWith(key));
  if (ten) return TENS[ten] + (ONES[word.slice(ten.length)] ?? 0);
  let total = 0;
  let digit = 0;
  for (const char of word) {
    if (char in DIGITS) digit = DIGITS[char];
    else {
      total += (digit || 1) * PLACES[char];
      digit = 0;
    }
  }
  return total + digit;
}

export function parseSpokenItem(spoken: string): SpokenItem {
  const heard = spoken.trim();
  const request = stripAddCommand(heard);
  const asked = dropSize(request);
  // "당근 추가해줘 두 개"처럼 개수를 나중에 말하기도 한다
  const start = heard.indexOf(request);
  const later = heard.slice(start + request.length);
  const inName = AMOUNT.exec(asked);
  const match = inName ?? AMOUNT.exec(later);
  if (!match || (inName && match.index === 0)) {
    return otherAmount(asked) ?? { name: asked, quantity: 1 };
  }
  const name = dropSize(
    dropObjectParticle((inName ? asked.slice(0, match.index) : asked).trim()),
  );
  // "계란 삼십 구"는 "계란 39"로 적혀 온다. 계란은 10, 20, 30구로 파니 끝의 9를 단위로 본다 (2026-12-29 시험)
  const bare = /^[1-9]9$/.test(match[3] ?? '') && suggestedUnit(name) === '구';
  const said: { unit?: Unit; times?: number } = bare
    ? { unit: '구' }
    : match[2] === '손' && name === '바나나'
      ? { unit: '송이' }
      : match[2]
        ? UNITS[match[2].toLowerCase()]
        : {};
  // 고기 한 근은 600g, 채소와 과일 한 근은 400g
  const times =
    match[2] === '근' && foodGroupOf(name) !== 'meat' ? 400 : (said.times ?? 1);
  const quantity = Math.round(
    (toNumber(match[1] ?? match[3]) - (bare ? 9 : 0)) * times,
  );
  const { max } = quantityLimits(said.unit ?? '');
  return {
    name,
    quantity: Math.min(max, Math.max(1, quantity)),
    ...(said.unit ? { unit: said.unit } : {}),
  };
}
