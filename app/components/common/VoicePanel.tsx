'use client';
// app/components/common/VoicePanel.tsx
// 말하는 동안 화면 아래에 올라오는 큰 창. 멀리서도, 작은 글씨가 안 보여도 지금 듣고 있는지 알 수 있게 한다
// - 입력창 밑의 작은 글자로만 알렸더니 바뀌는 것을 알아채지 못했다 (2026-12-29 테스트)
// - 들은 말을 크게 보여 주고, 넣는 화면에서는 여기서 바로 "추가하기"를 누른다 (입력창은 그대로 둔다)
// - 큰 마이크를 누르면 여기까지 들은 말을 쓰고, 바깥이나 "취소"를 누르면 버린다
// - 시트(z-[60]) 안에서도 쓰므로 그보다 위에 둔다

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2Icon, MicIcon } from 'lucide-react';
import { useTypedWord } from '@/app/lib/speech/useTypedWord';

const WAVE_DELAYS = ['0ms', '-150ms', '-300ms', '-450ms', '-600ms'];

interface VoicePanelProps {
  // 다 듣고 글자로 바꾸는 중
  isTranscribing: boolean;
  // 지금까지 들린 말 (아이폰은 다 들은 뒤에 한 번에 온다)
  heard: string;
  // 무엇을 말하면 되는지 (예: "식재료 이름을 말해 주세요")
  hint: string;
  onDone: () => void;
  onCancel: () => void;
  // 다 들은 뒤 보여 줄 결과. actions가 있으면 고를 때까지 창을 열어 둔다
  result?: { title: string; word: string; actions?: React.ReactNode };
}

const Panel: React.FC<VoicePanelProps> = ({
  isTranscribing,
  heard,
  hint,
  onDone,
  onCancel,
  result,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  // 입력창에 있던 포커스를 옮겨 와 키보드가 이 창을 가리지 않게 한다. 닫히면 누른 버튼으로 돌려준다
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLButtonElement) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);
  useEffect(() => {
    // 뒤에 열린 시트까지 같이 닫히지 않게 먼저 받는다
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      cancelRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const word = result?.word ?? (isTranscribing ? '' : heard);
  const typed = useTypedWord(word);
  const title = result
    ? result.title
    : isTranscribing
      ? '알아듣고 있어요'
      : '듣고 있어요';
  const showsHint = !word && !isTranscribing;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center"
      onClick={event => {
        event.stopPropagation();
        onCancel();
      }}
    >
      <div
        aria-hidden
        className="animate-backdrop-in absolute inset-0 bg-black/50"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="말하기"
        tabIndex={-1}
        onClick={event => event.stopPropagation()}
        className="animate-sheet-up motion-reduce:animate-backdrop-in relative flex w-full flex-col items-center rounded-t-3xl bg-white px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-center focus:outline-none md:max-w-md"
      >
        {/* 써지는 도중의 글자는 읽지 않고, 다 들은 말을 한 번에 읽어 준다 */}
        <p aria-live="polite" className="sr-only">
          {`${title}. ${word || (showsHint ? hint : '')}`}
        </p>
        {/* 듣는 중에서 결과로 바뀌어도 창 높이와 제목 자리가 그대로라, 같은 화면에 글자가 써지는 것처럼 보인다 */}
        <div className="flex min-h-[300px] w-full flex-col items-center">
          <p
            aria-hidden
            className="text-[28px] leading-tight font-bold break-keep text-[#4B2F8C]"
          >
            {title}
          </p>
          {showsHint && (
            <p
              aria-hidden
              className="mt-3 flex min-h-16 items-center text-xl leading-snug font-bold break-keep text-gray-900"
            >
              {hint}
            </p>
          )}
          {/* 들은 말은 멀리서도 읽히게 가장 크게 둔다. 긴 말(의견)은 조금 작게 하고 안에서 넘긴다
              결과에서는 제목과 버튼 사이 한가운데에 둔다 */}
          {word && (
            <p
              aria-hidden
              className={`${result ? 'my-auto py-2' : 'mt-3 min-h-16'} max-h-40 overflow-y-auto leading-tight font-bold break-keep text-gray-900 ${
                word.length > 12
                  ? 'text-2xl'
                  : word.length > 6
                    ? 'text-[36px]'
                    : 'text-[48px]'
              }`}
            >
              <span>{typed}</span>
              {/* 글자가 써지는 자리를 알리는 커서 */}
              <span className="ml-1 inline-block h-[0.9em] w-[3px] bg-[#6B46C1] align-[-0.1em] motion-safe:animate-pulse" />
            </p>
          )}
          {!result && (
            <>
              {isTranscribing ? (
                <span className="my-auto flex h-28 w-28 items-center justify-center rounded-full bg-[#F1EDFA] text-[#6B46C1]">
                  <Loader2Icon
                    size={52}
                    aria-hidden
                    className="motion-safe:animate-spin"
                  />
                </span>
              ) : (
                <button
                  type="button"
                  aria-label="다 말했어요"
                  onClick={onDone}
                  className="relative mt-4 flex h-28 w-28 items-center justify-center rounded-full bg-[#6B46C1] text-white active:bg-[#553C9A]"
                >
                  <span
                    aria-hidden
                    className="absolute inset-0 rounded-full bg-[#6B46C1]/35 motion-safe:animate-ping"
                  />
                  <MicIcon size={52} aria-hidden className="relative" />
                </button>
              )}
              {/* 듣는 동안 움직이는 음파 */}
              {!isTranscribing && (
                <span
                  aria-hidden
                  className="mt-6 flex h-8 items-center gap-1.5"
                >
                  {WAVE_DELAYS.map(delay => (
                    <span
                      key={delay}
                      style={{ animationDelay: delay }}
                      className="motion-safe:animate-ai-wave h-8 w-1.5 rounded-full bg-[#6B46C1]"
                    />
                  ))}
                </span>
              )}
            </>
          )}
          {result?.actions && <div className="w-full">{result.actions}</div>}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 h-14 w-full rounded-2xl bg-gray-100 text-lg font-bold text-gray-700 active:bg-gray-200"
        >
          취소
        </button>
      </div>
    </div>
  );
};

const VoicePanel: React.FC<VoicePanelProps & { isOpen: boolean }> = ({
  isOpen,
  ...props
}) => (isOpen ? createPortal(<Panel {...props} />, document.body) : null);

export default VoicePanel;
