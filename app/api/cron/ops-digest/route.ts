// app/api/cron/ops-digest/route.ts
// 운영 지표 메일. GitHub Actions가 매시간 호출하고, 오전 9시대에 하루 한 번만 보낸다
// 같은 호출에서 밤 10시대에는 그림 없는 식재료 메일도 하루 한 번 보낸다 (예약 작업을 따로 늘리지 않으려고)
// CRON_SECRET을 Authorization 헤더로 보내야 한다. ?now=1이면 시각과 상관없이 지금 보낸다 (하루 한 번은 그대로)

import { NextResponse } from 'next/server';
import { runFoodMissDigest } from '@/app/lib/foods/missDigest';
import { runOpsDigest } from '@/app/lib/telemetry/digest';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (
    !cronSecret ||
    request.headers.get('authorization') !== `Bearer ${cronSecret}`
  ) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const sendNow = new URL(request.url).searchParams.get('now') === '1';
  const result = await runOpsDigest(undefined, undefined, { sendNow });
  console.info('[ops-digest]', JSON.stringify(result));
  // 식재료 메일이 실패해도 운영 지표 결과는 그대로 돌려준다 (?now=1은 운영 지표에만 쓴다)
  const foodMisses = await runFoodMissDigest().catch(error => {
    console.error('[food-miss-digest]', error);
    return { status: 'error' as const };
  });
  console.info('[food-miss-digest]', JSON.stringify(foodMisses));
  return NextResponse.json(
    { ...result, foodMisses },
    {
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
