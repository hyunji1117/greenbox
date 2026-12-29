'use client';
// app/components/fridge/FridgeItemSearch.tsx
// 냉장고 품목 찾기. 품목이 많으면 손으로 내리며 찾기 오래 걸려, 말하면 그 카드로 바로 옮겨 간다
// - 음성 인식을 지원하면 누르면 바로 듣는 음성 바를, 지원하지 않는 브라우저에서는 글자 입력창을 보인다
// - 냉장고에 없으면 장볼 리스트에 담을지 묻는다
// - 다른 칸(냉동실, 상온)에 있으면 그 칸으로 바꾼 뒤 옮겨 간다
// - 말하는 동안 결과가 바뀌어 화면이 흔들리지 않게, 말이나 입력이 잠깐 멈춘 뒤에 옮겨 간다

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MicIcon, SearchIcon, ShoppingBasket, XIcon } from 'lucide-react';
import VoiceSearchBar from '@/app/components/fridge/VoiceSearchBar';
import { findByName } from '@/app/lib/items/nameMatch';
import { SPEECH_ERROR_TEXT } from '@/app/lib/speech/useSpeechInput';
import { ITEM_NAME_MAX, type Category } from '@/app/lib/schemas/item';
import VoicePanel from '@/app/components/common/VoicePanel';
import KeyboardMicHint from '@/app/components/common/KeyboardMicHint';
import { typingTime } from '@/app/lib/speech/useTypedWord';
import { useKeyboardMic } from '@/app/lib/speech/keyboardMic';
import { toSearchText, useSpeechInput } from '@/app/lib/speech/useSpeechInput';

export interface SearchableItem {
  id: string;
  name: string;
  category: Category;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  fridge: '냉장실',
  freezer: '냉동실',
  pantry: '상온',
};

// 이름 뒤 조사(이/가)를 고르기 위한 받침 확인. 한글이 아니면 받침 없음으로 본다
const hasFinalConsonant = (name: string) => {
  const code = name.charCodeAt(name.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
};

// 같은 재료의 다른 이름(계란과 달걀)과 한 글자 틀린 인식도 찾는다 (app/lib/items/nameMatch.ts)
export function findItems<T extends SearchableItem>(items: T[], query: string) {
  return findByName(items, query);
}

export const JUMP_DELAY_MS = 400;
// 음성은 들은 말이 다 써지고 읽을 수 있을 때까지 두었다가 옮겨 간다
const voiceJumpDelay = (word: string) => typingTime(word) + 700;

interface FridgeItemSearchProps<T extends SearchableItem> {
  items: T[];
  // 칸을 바꾸면 아래 내용을 새로 그리므로, 찾는 글자는 바깥에서 들고 있는다
  query: string;
  onQueryChange: (query: string) => void;
  onJump: (item: T) => void;
  // 이미 옮겨 간 품목. 칸을 바꿔 다시 그려질 때 같은 품목으로 또 옮겨 가지 않게 한다
  jumpedId: string | null;
  // 냉장고에 없는 이름을 장볼 리스트에 담는다
  onAddToList?: (name: string) => void;
  // 여러 개를 찾으면 옮겨 가지 않고 찾은 품목만 모아 보여 준다
  onShowMany?: (items: T[], query: string) => void;
}

function FridgeItemSearch<T extends SearchableItem>({
  items,
  query,
  onQueryChange: setQuery,
  onJump,
  jumpedId,
  onAddToList,
  onShowMany,
}: FridgeItemSearchProps<T>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const speech = useSpeechInput(text => setQuery(text.slice(0, ITEM_NAME_MAX)));
  const keyboardMic = useKeyboardMic(inputRef);
  // 키보드 받아쓰기는 끝에 마침표를 붙이기도 해서 떼고 찾는다 (입력창 글자는 말하는 도중이라 그대로 둔다)
  const keyword = speech.usesKeyboard ? toSearchText(query) : query.trim();
  const matches = useMemo(() => findItems(items, keyword), [items, keyword]);
  const handlersRef = useRef({ onJump, onShowMany });
  useEffect(() => {
    handlersRef.current = { onJump, onShowMany };
  }, [onJump, onShowMany]);

  // 음성으로 찾은 결과. 찾거나 한 번 듣고 끝나면 음성 바는 처음 상태로 돌리고, 결과(여러 개, 없음)는 아래에 남긴다
  const isVoice = speech.isSupported;
  const [result, setResult] = useState('');
  const finishVoice = (spoken: string) => {
    speech.stop();
    setResult(spoken);
    setQuery('');
  };

  // 하나면 그 카드로 옮겨 가고, 여러 개면 찾은 품목만 모아 보여 준다 (계란과 달걀처럼 다른 이름도 같은 재료로 찾는다)
  const matchKey = matches.map(item => item.id).join(',');
  useEffect(() => {
    if (!matchKey) return;
    if (matches.length === 1 && matches[0].id === jumpedId) return;
    const timer = setTimeout(
      () => {
        const spoken = query.trim();
        if (matches.length === 1) handlersRef.current.onJump(matches[0]);
        else handlersRef.current.onShowMany?.(matches, spoken);
        // 찾았으면 음성을 바로 끈다
        if (isVoice) finishVoice(spoken);
      },
      isVoice ? voiceJumpDelay(query) : JUMP_DELAY_MS,
    );
    return () => clearTimeout(timer);
    // 찾은 품목이 바뀔 때만 옮겨 가거나 모아 보여 준다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchKey]);

  // 한 번 듣고 끝났는데 옮겨 갈 품목이 없으면, 들은 말을 잠깐 보여 준 뒤 처음 상태로 돌리고 없다는 안내만 남긴다
  // (찾았으면 위에서 옮겨 가며 정리한다)
  const wasListening = useRef(false);
  const endTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (speech.isListening) {
      wasListening.current = true;
      return;
    }
    if (!wasListening.current) return;
    wasListening.current = false;
    const willMove =
      matches.length > 1 ||
      (matches.length === 1 && matches[0].id !== jumpedId);
    if (!keyword || willMove) return;
    endTimer.current = setTimeout(
      () => finishVoice(keyword),
      voiceJumpDelay(keyword),
    );
    return () => clearTimeout(endTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.isListening]);
  // 듣기가 끝났고, 들은 말을 보여 주는 동안
  const isShowingHeard = isVoice && !speech.isListening && Boolean(query);

  // 음성은 결과를, 글자 입력은 적은 글자를 기준으로 안내한다
  const shownQuery = isVoice ? result : keyword;
  const shownMatches = useMemo(
    () => (isVoice ? findItems(items, result) : matches),
    [isVoice, items, result, matches],
  );

  return (
    <div className="mt-3">
      {speech.isSupported ? (
        // 음성으로 찾는 것이 기본이라 입력창 대신 누르면 바로 듣는 음성 바를 둔다
        <VoiceSearchBar
          text=""
          onStart={() => {
            setResult('');
            setQuery('');
            speech.start();
          }}
          onClear={() => {
            setResult('');
            setQuery('');
          }}
        />
      ) : (
        <form
          role="search"
          onSubmit={event => {
            event.preventDefault();
            if (matches[0]) onJump(matches[0]);
            inputRef.current?.blur();
          }}
          className="flex h-11 items-center gap-1 rounded-2xl bg-white pr-1 pl-3.5 ring-1 ring-black/5 focus-within:ring-[#A794D6]"
        >
          <SearchIcon
            size={16}
            className="shrink-0 text-gray-400"
            aria-hidden
          />
          {/* iOS Safari는 16px 미만 입력창을 누르면 화면을 확대하므로 text-base를 유지한다 */}
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              keyboardMic.close();
            }}
            onBlur={keyboardMic.close}
            aria-label="냉장고에서 품목 찾기"
            placeholder="품목 찾기 (말로 찾아도 돼요)"
            maxLength={ITEM_NAME_MAX}
            enterKeyHint="search"
            className="h-full min-w-0 flex-1 bg-transparent pl-1.5 text-base text-gray-800 placeholder:text-gray-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {speech.usesKeyboard && !query && (
            <button
              type="button"
              onClick={keyboardMic.open}
              className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#6B46C1] pr-3 pl-2.5 text-base font-bold whitespace-nowrap text-white active:bg-[#553C9A]"
            >
              <MicIcon size={18} aria-hidden />
              말하기
            </button>
          )}
          {speech.isSupported && (
            <button
              type="button"
              aria-label={
                speech.isListening ? '음성 찾기 멈추기' : '말로 품목 찾기'
              }
              aria-pressed={speech.isListening}
              onClick={speech.isListening ? speech.stop : speech.start}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                speech.isListening
                  ? 'bg-[#F1EDFA] text-[#6B46C1]'
                  : 'text-[#6B46C1] active:bg-[#F1EDFA]'
              }`}
            >
              {/* 듣는 동안 빨간 녹음 불이 깜빡인다 */}
              {speech.isListening && (
                <span
                  aria-hidden
                  className="motion-safe:animate-rec-blink absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.8)]"
                />
              )}
              <MicIcon size={18} />
            </button>
          )}
          {query && !speech.isListening && (
            <button
              type="button"
              aria-label="찾기 지우기"
              onClick={() => setQuery('')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-gray-400 hover:bg-gray-100"
            >
              <XIcon size={16} />
            </button>
          )}
        </form>
      )}
      <VoicePanel
        isOpen={speech.isListening || isShowingHeard}
        isTranscribing={speech.isTranscribing}
        heard={query}
        hint="찾을 재료를 말해 주세요"
        onDone={speech.stop}
        result={
          isShowingHeard ? { title: '이렇게 들었어요', word: query } : undefined
        }
        onCancel={() => {
          clearTimeout(endTimer.current);
          setQuery('');
          speech.cancel();
        }}
      />
      <KeyboardMicHint
        isShown={keyboardMic.isHinting}
        onClose={keyboardMic.close}
      />
      <div
        aria-live="polite"
        className="px-1 text-lg leading-snug font-bold break-keep empty:hidden"
      >
        {/* 듣는 중이라는 것은 큰 창이 보여 주므로 여기서는 오류만 알린다 */}
        {speech.error && !speech.isListening ? (
          <p className="mt-3 text-red-600">{SPEECH_ERROR_TEXT[speech.error]}</p>
        ) : null}
      </div>
      {/* 냉장고에 없으면 다음에 할 일(장볼 리스트에 담기)을 바로 고를 수 있게 한다 */}
      {shownQuery &&
        shownMatches.length === 0 &&
        !speech.isListening &&
        !isShowingHeard && (
          <div
            role="status"
            className="mt-3 flex flex-col items-center gap-2 rounded-2xl bg-white px-4 py-3 text-center ring-1 ring-black/5"
          >
            <p className="text-sm text-gray-700">
              냉장고에 ‘{shownQuery}’
              {hasFinalConsonant(shownQuery) ? '이' : '가'} 없어요. 장볼
              리스트에 담을까요?
            </p>
            {onAddToList && (
              <button
                type="button"
                onClick={() => {
                  onAddToList(shownQuery);
                  setResult('');
                  setQuery('');
                }}
                className="flex h-[42px] items-center gap-1.5 rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold text-white active:bg-[#553C9A]"
              >
                <ShoppingBasket size={16} />
                장볼 리스트에 담기
              </button>
            )}
          </div>
        )}
    </div>
  );
}

export default FridgeItemSearch;
