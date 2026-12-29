// app/lib/schemas/transcribe.ts
// 녹음한 말을 글자로 바꾸는 API 계약 (아이폰과 아이패드)

import { z } from 'zod';
import { ITEM_NAME_MAX, UnitSchema } from '@/app/lib/schemas/item';

// 30초(의견 보내기)까지 넉넉히 들어가고 서버 요청 한도(4.5MB)보다 작은 크기
export const MAX_AUDIO_BASE64_LENGTH = 2_000_000;

// food: 넣을 식재료. 글자로 바꾼 뒤 이름, 수량, 단위까지 알아낸다
// place: 선반 고르기 답("맨 아래", "3번"). 짧은 답을 더 잘 알아듣게 힌트를 준다
export const SpeechKindSchema = z.enum(['general', 'food', 'place']);
export type SpeechKind = z.infer<typeof SpeechKindSchema>;

export const TranscribeRequestSchema = z.object({
  // data: 접두어 없는 base64 본문
  audio: z
    .string()
    .min(1)
    .max(MAX_AUDIO_BASE64_LENGTH)
    .regex(/^[A-Za-z0-9+/]+=*$/),
  mediaType: z.enum(['audio/mp4', 'audio/webm']),
  kind: SpeechKindSchema,
  // 목소리를 보내기 전에 받는 동의 (VoiceConsentHost). true가 아니면 보내지 않는다
  agreed: z.literal(true),
});

export const SpokenItemSchema = z.object({
  name: z.string().trim().min(1).max(ITEM_NAME_MAX),
  quantity: z.number().int().min(1),
  // 말하지 않았으면 비워 두고 이름으로 정한다 (app/lib/items/units.ts)
  unit: UnitSchema.optional(),
});
export type SpokenItem = z.infer<typeof SpokenItemSchema>;

export const TranscribeResponseSchema = z.object({
  text: z.string(),
  // kind가 food이고 알아냈을 때만 온다
  item: SpokenItemSchema.optional(),
});
