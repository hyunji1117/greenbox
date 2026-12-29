// app/lib/ai/dailyCounter.ts
// 한 사람이 하루에 너무 많이 보내 사용료가 새지 않게 막는다 (한도는 limits.ts)
// 서버 인스턴스마다 따로 세는 가벼운 제한이라, 여러 인스턴스에 걸친 정확한 제한은 아니다
// 사람별 횟수를 DB에 남기는 것은 개인정보처리방침에 넣은 뒤로 미룬다 (0017)

import { limitFor, type LimitedKind } from '@/app/lib/ai/limits';

const WINDOW_MS = 24 * 60 * 60 * 1000;

// 한도를 넘었으면 true. 넘지 않았으면 이번 요청을 센다
export function createDailyCounter(kind: LimitedKind) {
  const recent = new Map<string, number[]>();
  return (userId: string, now = Date.now()): boolean => {
    const times = (recent.get(userId) ?? []).filter(t => now - t < WINDOW_MS);
    const isOver = times.length >= limitFor(kind).day;
    if (!isOver) times.push(now);
    recent.set(userId, times);
    return isOver;
  };
}
