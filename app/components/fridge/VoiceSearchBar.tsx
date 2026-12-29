'use client';
// app/components/fridge/VoiceSearchBar.tsx
// 음성으로 품목 찾기 바. 바 전체가 버튼이라 어디를 눌러도 말로 찾기가 시작된다
// - 멀리서도 버튼으로 보이게 진한 바탕에 큰 글자로 둔다. 뒤에는 그라데이션 빛이 천천히 흐른다 (2026-12-29)
// - 듣는 동안은 큰 창(VoicePanel)이 뜨고, 찾은 뒤에는 찾은 이름을 보여 준다
// - 긴 이름은 말줄임표 대신 전광판처럼 흘린다 (MarqueeText)

import React from 'react';
import { MicIcon, XIcon } from 'lucide-react';
import MarqueeText from '@/app/components/common/MarqueeText';

// 보라, 분홍, 하늘색을 이어 붙여 끝과 처음이 자연스럽게 이어지게 한다
const AI_GRADIENT =
  'bg-[linear-gradient(90deg,#a78bfa,#f0abfc,#93c5fd,#c4b5fd,#a78bfa)] bg-[length:300%_100%]';

interface VoiceSearchBarProps {
  // 찾고 있는 이름
  text: string;
  onStart: () => void;
  onClear: () => void;
}

const VoiceSearchBar: React.FC<VoiceSearchBarProps> = ({
  text,
  onStart,
  onClear,
}) => (
  <div className="relative">
    {/* 바 뒤로 번지는 빛 */}
    <span
      aria-hidden
      className={`motion-safe:animate-ai-flow pointer-events-none absolute -inset-1 rounded-full opacity-50 blur-lg ${AI_GRADIENT}`}
    />
    <button
      type="button"
      aria-label="눌러서 말로 찾기"
      onClick={onStart}
      className={`relative flex h-16 w-full items-center justify-center gap-2 rounded-full bg-[#6B46C1] text-white active:bg-[#553C9A] ${
        text ? 'px-14' : 'px-5'
      }`}
    >
      <MicIcon size={28} aria-hidden className="shrink-0" />
      <span aria-live="polite" className="min-w-0">
        <MarqueeText
          text={text ? `‘${text}’` : '눌러서 말로 찾기'}
          className="text-xl font-bold"
        />
      </span>
    </button>
    {text && (
      <button
        type="button"
        aria-label="찾기 지우기"
        onClick={onClear}
        className="absolute top-1/2 right-2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full text-white active:bg-white/20"
      >
        <XIcon size={24} />
      </button>
    )}
  </div>
);

export default VoiceSearchBar;
