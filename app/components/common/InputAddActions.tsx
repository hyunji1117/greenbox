'use client';
// app/components/common/InputAddActions.tsx
// 입력창 오른쪽의 카메라, 음성, 넣기 버튼. 냉장고 등록과 장보기 식재료 담기에서 같은 모양과 동작으로 쓴다
// - 비어 있으면 카메라와 음성을 처음부터 보여 준다 (+ 안에 숨겨 두었더니 가족들이 기능이 있는 줄 몰랐다)
// - 글자를 적으면 두 버튼 자리에 "추가"가 나온다 (+ 그림보다 무엇을 하는 버튼인지 바로 알 수 있게, 2026-12-29)
// - 음성은 그림만 두면 버튼인 줄 몰라서 진한 바탕에 "말하기"라고 적는다. 듣는 동안은 큰 창(VoicePanel)이 뜬다 (2026-12-29)
// - 버튼 터치 영역은 42x42로 맞추고, 버튼 사이는 4px 띄운다

import React from 'react';
import { CameraIcon, Loader2Icon, MicIcon } from 'lucide-react';

interface SpeechControls {
  isSupported: boolean;
  // 아이폰과 아이패드: 음성 버튼이 입력창을 열고 키보드의 마이크를 안내한다
  usesKeyboard: boolean;
  isListening: boolean;
  start: () => void;
}

interface InputAddActionsProps {
  // 적은 글자가 있어 바로 넣을 수 있는지
  canSubmit: boolean;
  isSubmitting?: boolean;
  // 넣기 버튼의 읽기 이름 (예: "식재료 추가")
  submitLabel: string;
  onCamera: () => void;
  speech: SpeechControls;
  onKeyboardMic: () => void;
  // 눌러도 입력창의 포커스를 유지해서 모바일 키보드가 닫히지 않게 한다
  keepFocus?: (event: React.MouseEvent) => void;
}

const TRAY_BUTTON =
  'flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#F1EDFA] text-[#6B46C1] transition-colors active:bg-[#E6DFF7]';

const InputAddActions: React.FC<InputAddActionsProps> = ({
  canSubmit,
  isSubmitting = false,
  submitLabel,
  onCamera,
  speech,
  onKeyboardMic,
  keepFocus,
}) => {
  const showsTools = speech.isListening || !canSubmit;

  return (
    // 선반 둘러보기가 사진과 음성 버튼을 한 상자로 함께 비출 때 찾는 표시 (ShelfTour)
    <div data-tour="add-tools" className="flex shrink-0 items-center gap-1">
      {showsTools && (
        <>
          <button
            type="button"
            aria-label="사진으로 찾기"
            onClick={onCamera}
            className={TRAY_BUTTON}
          >
            <CameraIcon size={20} />
          </button>
          {(speech.isSupported || speech.usesKeyboard) && (
            <button
              type="button"
              onClick={speech.usesKeyboard ? onKeyboardMic : speech.start}
              className="flex h-[42px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#6B46C1] pr-3 pl-2.5 text-base font-bold whitespace-nowrap text-white transition-colors active:bg-[#553C9A]"
            >
              <MicIcon size={20} aria-hidden />
              말하기
            </button>
          )}
        </>
      )}
      {canSubmit && (
        <button
          type="submit"
          aria-label={isSubmitting ? '넣는 중' : submitLabel}
          onMouseDown={keepFocus}
          disabled={isSubmitting}
          className="flex h-[42px] min-w-[56px] shrink-0 items-center justify-center rounded-xl bg-[#6B46C1] px-3 text-sm font-semibold text-white transition-colors active:bg-[#553C9A] disabled:opacity-60"
        >
          {isSubmitting ? (
            <Loader2Icon size={20} className="motion-safe:animate-spin" />
          ) : (
            '추가'
          )}
        </button>
      )}
    </div>
  );
};

export default InputAddActions;
