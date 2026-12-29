'use client';
// app/components/common/VoiceCheckNotice.tsx
// 말로 식재료 넣기의 큰 창: 듣는 중 → 들은 이름 확인 → "추가하기". 못 들었을 때의 안내는 입력창 밑에 남긴다
// 냉장고 등록과 장보기 담기에서 같이 쓴다

import React from 'react';
import VoicePanel from '@/app/components/common/VoicePanel';
import {
  SPEECH_ERROR_TEXT,
  type SpeechError,
} from '@/app/lib/speech/useSpeechInput';
import type { FoodNameCheck } from '@/app/lib/items/foodVocabulary';

interface VoiceCheckNoticeProps {
  isListening: boolean;
  isTranscribing: boolean;
  heard: string;
  check: FoodNameCheck | null;
  error: SpeechError | null;
  // 넣는 중인지, 넣지 못했을 때의 안내
  isAdding?: boolean;
  addError?: string;
  onStop: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onAccept: () => void;
  // 듣는 중 안내 문구 (예: "등록할 식재료 이름을 말해 주세요")
  listeningHint: string;
}

const RESULT_TITLE: Record<FoodNameCheck['status'], string> = {
  known: '추가할 식재료가 맞나요?',
  corrected: '추가할 식재료가 맞나요?',
  unknown: '식재료가 아닌 것 같아요',
};
const PRIMARY = 'bg-[#6B46C1] text-white active:bg-[#553C9A]';
const SECONDARY = 'bg-[#F1EDFA] text-[#553C9A] active:bg-[#E6DFF7]';

const VoiceCheckNotice: React.FC<VoiceCheckNoticeProps> = ({
  isListening,
  isTranscribing,
  heard,
  check,
  error,
  isAdding = false,
  addError,
  onStop,
  onCancel,
  onRetry,
  onAccept,
  listeningHint,
}) => {
  if (isListening || check) {
    const isUnknown = check?.status === 'unknown';
    return (
      <VoicePanel
        isOpen
        isTranscribing={isTranscribing}
        heard={heard}
        hint={listeningHint}
        onDone={onStop}
        onCancel={onCancel}
        result={
          check && !isListening
            ? {
                title: RESULT_TITLE[check.status],
                word: check.status === 'unknown' ? check.heard : check.name,
                actions: (
                  <div className="w-full">
                    {addError && (
                      <p
                        role="alert"
                        className="mb-3 text-lg leading-snug font-bold break-keep text-red-600"
                      >
                        {addError}
                      </p>
                    )}
                    {/* 모르는 말이면 다시 말하기를, 아는 이름이면 추가하기를 진하게 둔다 */}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={onRetry}
                        disabled={isAdding}
                        className={`h-16 flex-1 rounded-2xl text-xl font-bold disabled:opacity-60 ${isUnknown ? PRIMARY : SECONDARY}`}
                      >
                        다시 말하기
                      </button>
                      <button
                        type="button"
                        onClick={onAccept}
                        disabled={isAdding}
                        className={`h-16 flex-1 rounded-2xl text-xl font-bold disabled:opacity-60 ${isUnknown ? SECONDARY : PRIMARY}`}
                      >
                        {isAdding ? '넣는 중' : '추가하기'}
                      </button>
                    </div>
                  </div>
                ),
              }
            : undefined
        }
      />
    );
  }
  if (error) {
    return (
      <p
        role="alert"
        className="mt-3 px-1 text-lg leading-snug font-bold break-keep text-red-600"
      >
        {SPEECH_ERROR_TEXT[error]}
      </p>
    );
  }
  return null;
};

export default VoiceCheckNotice;
