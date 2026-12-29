// app/api/speech/transcribe/route.ts
// 녹음한 말을 글자로 바꾼다. 로그인하고 방침에 동의한 사용자만 쓸 수 있고, 소리는 저장하지 않는다

import { NextResponse } from 'next/server';
import { invalidRequest, requireUser } from '@/app/api/items/guard';
import { createDailyCounter } from '@/app/lib/ai/dailyCounter';
import { isVoiceRecordingOpen } from '@/app/lib/consent/policies';
import { TranscribeRequestSchema } from '@/app/lib/schemas/transcribe';
import { transcribe } from '@/app/lib/speech/transcribe';
import { understandItem } from '@/app/lib/speech/understandItem';

const isRateLimited = createDailyCounter('voice');

export async function POST(request: Request) {
  const { userId, response } = await requireUser();
  if (response) return response;
  if (!isVoiceRecordingOpen()) {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }

  const parsed = TranscribeRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);

  if (isRateLimited(userId)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const { audio, mediaType, kind } = parsed.data;
  const result = await transcribe(audio, mediaType, kind);
  if (result.status !== 'ok') {
    return result.status === 'unavailable'
      ? NextResponse.json({ error: 'unavailable' }, { status: 503 })
      : NextResponse.json({ error: 'transcribe_failed' }, { status: 502 });
  }
  const item = kind === 'food' ? await understandItem(result.text) : null;
  return NextResponse.json(
    { text: result.text, ...(item ? { item } : {}) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
