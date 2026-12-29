// app/lib/speech/transcribe.ts
// 녹음한 말을 OpenAI로 글자로 바꾼다 (서버 전용). 소리는 저장하지 않고, 누구의 말인지도 보내지 않는다

import type { SpeechKind } from '@/app/lib/schemas/transcribe';

const MODEL = 'gpt-transcribe';

// 말하는 순서만 알려 준다. 없으면 "양파 대 세 개"를 "양파 대세계"로 적었다 (2026-12-29 시험)
const FOOD_PROMPT =
  '냉장고에 넣을 식재료를 말한 녹음. 식재료 이름, 크기(소, 중, 대), 수량과 단위 순서로 말한다. 예: 감자 중 네 개 추가해줘, 계란 30구, 두부 한 모.';

// 식재료 이름 목록은 힌트로 주지 않는다. 목록 52개를 주었더니 "우유"를 "오이"로 바꿔 들었다 (2026-12-29 시험)
const PLACE_KEYWORDS = [
  '추천대로',
  '맨 위',
  '맨 아래',
  '가운데',
  '1번',
  '2번',
  '3번',
  '4번',
  '5번',
];

export type TranscribeResult =
  | { status: 'ok'; text: string }
  | { status: 'unavailable' }
  | { status: 'failed' };

export async function transcribe(
  audio: string,
  mediaType: 'audio/mp4' | 'audio/webm',
  kind: SpeechKind,
): Promise<TranscribeResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { status: 'unavailable' };
  const form = new FormData();
  form.append('model', MODEL);
  form.append('languages[]', 'ko');
  if (kind === 'food') form.append('prompt', FOOD_PROMPT);
  if (kind === 'place') {
    form.append('prompt', '냉장고의 몇 번째 선반에 넣을지 짧게 답한 녹음');
    for (const word of PLACE_KEYWORDS) form.append('keywords[]', word);
  }
  form.append(
    'file',
    new Blob([Buffer.from(audio, 'base64')], { type: mediaType }),
    mediaType === 'audio/mp4' ? 'speech.mp4' : 'speech.webm',
  );
  try {
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      // 응답 본문에 말한 내용이 섞일 수 있어 상태만 남긴다
      console.error('음성 글자 변환 실패:', res.status);
      return { status: 'failed' };
    }
    const json = (await res.json()) as { text?: unknown };
    return typeof json.text === 'string'
      ? { status: 'ok', text: json.text.trim() }
      : { status: 'failed' };
  } catch (error) {
    console.error('음성 글자 변환 실패:', (error as Error).name);
    return { status: 'failed' };
  }
}
