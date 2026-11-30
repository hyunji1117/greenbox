// app/api/cron/food-misses/route.ts
// 그림 없는 식재료 메일을 바로 보내 볼 때 쓰는 호출 (평소에는 ops-digest 호출이 밤 10시대에 보낸다)
// CRON_SECRET을 Authorization 헤더로 보내야 한다. ?now=1이면 시각과 상관없이 지금 보낸다 (하루 한 번은 그대로)

import { NextResponse } from 'next/server';
import { runFoodMissDigest } from '@/app/lib/foods/missDigest';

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
  const result = await runFoodMissDigest(undefined, undefined, { sendNow });
  console.info('[food-miss-digest]', JSON.stringify(result));
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
