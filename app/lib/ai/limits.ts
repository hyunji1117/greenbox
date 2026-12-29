// app/lib/ai/limits.ts
// AI 기능 사용 한도 (사람마다). 넉넉하게 열고, 지켜보며 줄인다 (0017)
// 값은 Vercel 환경변수로 배포 없이 바꿀 수 있다. 아래 숫자는 기본값이다
// 하루 값은 어떤 기능도 20을 넘지 않게 코드에서 자른다

export type LimitedKind = 'recipe' | 'image' | 'vision' | 'voice';

export interface Limit {
  day: number;
  // 한 달(최근 30일). 사진 찾기와 말로 넣기는 서버 메모리로만 세어 한 달 한도가 없다
  month: number | null;
}

export const DAILY_CAP = 20;

const DEFAULTS: Record<LimitedKind, Limit> = {
  recipe: { day: 10, month: 100 },
  image: { day: 20, month: 150 },
  vision: { day: 20, month: null },
  voice: { day: 20, month: null },
};

const ENV: Record<LimitedKind, { day: string; month?: string }> = {
  recipe: { day: 'RECIPE_DAILY_LIMIT', month: 'RECIPE_MONTHLY_LIMIT' },
  image: { day: 'IMAGE_DAILY_LIMIT', month: 'IMAGE_MONTHLY_LIMIT' },
  vision: { day: 'VISION_DAILY_LIMIT' },
  voice: { day: 'VOICE_DAILY_LIMIT' },
};

// 0 이상의 정수만 받는다. 잘못된 값이면 기본값
function readCount(name: string | undefined, fallback: number): number {
  const raw = name ? process.env[name]?.trim() : undefined;
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  return Number(raw);
}

export function limitFor(kind: LimitedKind): Limit {
  const env = ENV[kind];
  const base = DEFAULTS[kind];
  return {
    day: Math.min(readCount(env.day, base.day), DAILY_CAP),
    month: base.month === null ? null : readCount(env.month, base.month),
  };
}

export interface Usage {
  day: number;
  month: number;
}

export type LimitCheck =
  | { allowed: true }
  | { allowed: false; period: 'day' | 'month' };

export function checkLimit(limit: Limit, usage: Usage): LimitCheck {
  if (usage.day >= limit.day) return { allowed: false, period: 'day' };
  if (limit.month !== null && usage.month >= limit.month) {
    return { allowed: false, period: 'month' };
  }
  return { allowed: true };
}

// 80% 이상 썼을 때만 남은 횟수를 알려 준다. 하루와 한 달 중 덜 남은 쪽
export const NOTICE_SHARE = 0.8;

export interface Remaining {
  period: 'day' | 'month';
  count: number;
}

export function remainingNotice(limit: Limit, usage: Usage): Remaining | null {
  const candidates: Remaining[] = [];
  if (usage.day >= limit.day * NOTICE_SHARE) {
    candidates.push({
      period: 'day',
      count: Math.max(0, limit.day - usage.day),
    });
  }
  if (limit.month !== null && usage.month >= limit.month * NOTICE_SHARE) {
    candidates.push({
      period: 'month',
      count: Math.max(0, limit.month - usage.month),
    });
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((a, b) => (b.count < a.count ? b : a));
}
