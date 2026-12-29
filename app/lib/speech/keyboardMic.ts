// app/lib/speech/keyboardMic.ts
// 아이폰과 아이패드에서는 브라우저 음성 인식 대신 키보드의 마이크(받아쓰기)로 말하게 한다 (2026-12-29)
// 이 환경의 웹 음성 인식은 한 번 쓰고 나면 다음부터 아무 신호 없이 듣지 못할 때가 있다 (WebKit 버그 321436)
// 키보드의 마이크는 웹에서 대신 눌러 줄 수 없어, 입력창을 열어 키보드를 띄우고 어디를 누를지 알려 준다

'use client';

import { useEffect, useState, type RefObject } from 'react';

// 안내를 읽고 마이크를 찾을 만큼만 보여 준다.
// 키보드의 마이크를 눌렀다는 신호는 웹에 오지 않아, 누른 뒤에도 팝업이 남지 않게 시간으로 닫는다
export const HINT_MS = 3000;

// 아이폰의 크롬 등 다른 브라우저도 속은 Safari와 같은 엔진이라 똑같이 듣지 못한다 (2026-12-29 아이폰 크롬에서 확인)
export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // 아이패드는 맥으로 표시되므로 터치가 되는지로 구분한다
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

export function useKeyboardMic(
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
) {
  const [isHinting, setIsHinting] = useState(false);
  useEffect(() => {
    if (!isHinting) return;
    const timer = setTimeout(() => setIsHinting(false), HINT_MS);
    return () => clearTimeout(timer);
  }, [isHinting]);
  return {
    isHinting,
    // iOS는 누른 그 순간에 포커스를 줘야 키보드를 띄운다
    open: () => {
      inputRef.current?.focus();
      setIsHinting(true);
    },
    close: () => setIsHinting(false),
  };
}
