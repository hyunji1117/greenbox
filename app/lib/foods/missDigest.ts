// app/lib/foods/missDigest.ts
// 그림이 없는 식재료 메일. 매일 밤 10시대에 하루 한 번 운영자에게 보낸다 (2026-11-30)
// - 가족들이 실제로 넣은 이름 중 그림이 없는 것을 모아(misses.ts) 보내면, 운영자가 다음 날 아침 3D 그림을 더한다
//   그림을 더하면 그 이름을 넣는 모든 냉장고에 그림이 보이고, 다음 메일부터 목록에서 빠진다 (쓸수록 그림이 넓어지는 구조)
// - 오늘 새로 들어온 이름이 없으면 보내지 않는다 (밀린 목록만으로는 매일 같은 메일이 되므로)
// - 사용자가 그림을 올리지는 않는다. 그림은 정해진 규격으로 운영자가 만든다 (아래 FOOD_IMAGE_SPEC)
//   다음 단계: 이 목록으로 이미지 생성 API를 불러 같은 규격의 3D 그림을 자동으로 만드는 것 (ADR 0014)

import { APP_NAME } from '@/app/lib/brand';
import { sendDigestEmail, type DigestEmail } from '@/app/lib/feedback/digest';
import {
  hasFoodMissDigestSent,
  listFoodMisses,
  listNewFoodMisses,
  recordFoodMissDigestSent,
  scanFoodNames,
  type FoodMiss,
} from '@/app/lib/foods/misses';
import { isDueHour, koreaClock } from '@/app/lib/notifications/schedule';

export const FOOD_MISS_DIGEST_HOUR = 22;

// 그림 규격 (지금 public/foods의 그림과 같게)
export const FOOD_IMAGE_SPEC = [
  'public/foods/영문이름.png (소문자와 밑줄, 예: coriander.png)',
  '128x128 PNG, 투명 배경, 기존 그림과 같은 3D 스타일(정면에서 조금 위, 부드러운 빛)',
  "app/lib/shelves/foodIcons.ts의 FOOD_ICON에 '한글이름': '영문이름' 추가 (품목 이름 안에 든 가장 긴 이름으로 찾는다)",
  '배포하면 그 이름을 넣은 모든 냉장고에 바로 보이고, 다음 메일부터 목록에서 빠진다',
] as const;

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function missList(rows: FoodMiss[]): string {
  const items = rows
    .map(
      row =>
        `<li>${escapeHtml(row.name)} <span style="color:#666">(${row.seenCount}번, 처음 ${row.firstSeenAt})</span></li>`,
    )
    .join('');
  return `<ul>${items}</ul>`;
}

export function buildFoodMissDigestHtml(
  fresh: FoodMiss[],
  backlog: FoodMiss[],
): string {
  const spec = FOOD_IMAGE_SPEC.map(line => `<li>${escapeHtml(line)}</li>`).join(
    '',
  );
  return `<h3>오늘 새로 들어온 그림 없는 식재료 (${fresh.length}개)</h3>${missList(fresh)}
<h3>아직 그림이 없는 식재료 (많이 넣은 순, ${backlog.length}개까지)</h3>${missList(backlog)}
<h3>그림 넣는 방법</h3><ol>${spec}</ol>
<p style="color:#666;font-size:12px">누가, 어느 냉장고에 넣었는지는 남기지 않습니다.</p>`;
}

export type FoodMissDigestResult =
  | { status: 'not_due' | 'already_sent'; koreaHour: number }
  | { status: 'no_new'; backlog: number }
  | { status: 'sent'; fresh: number; backlog: number };

export async function runFoodMissDigest(
  now: Date = new Date(),
  send: (email: DigestEmail) => Promise<void> = sendDigestEmail,
  { sendNow = false }: { sendNow?: boolean } = {},
): Promise<FoodMissDigestResult> {
  const clock = koreaClock(now);
  if (!sendNow && !isDueHour(FOOD_MISS_DIGEST_HOUR, clock.hour)) {
    return { status: 'not_due', koreaHour: clock.hour };
  }
  if (await hasFoodMissDigestSent(clock.date)) {
    return { status: 'already_sent', koreaHour: clock.hour };
  }

  // 이 기능 전에 넣은 식재료 이름도 빠짐없이 모은 뒤 목록을 만든다
  await scanFoodNames();
  const fresh = await listNewFoodMisses(24);
  const backlog = await listFoodMisses();
  // 같은 날 두 번 점검하지 않도록 먼저 기록한다 (새 이름이 없어도 오늘 점검은 끝)
  if (!(await recordFoodMissDigestSent(clock.date))) {
    return { status: 'already_sent', koreaHour: clock.hour };
  }
  if (fresh.length === 0) return { status: 'no_new', backlog: backlog.length };

  await send({
    subject: `[${APP_NAME}] 그림 없는 식재료 ${fresh.length}개 (${clock.date})`,
    html: buildFoodMissDigestHtml(fresh, backlog),
  });
  return { status: 'sent', fresh: fresh.length, backlog: backlog.length };
}
