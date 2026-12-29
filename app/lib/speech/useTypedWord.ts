// app/lib/speech/useTypedWord.ts
// 들은 말이 타이핑하듯 써지는 모습 ("ㅇ → 오 → 오ㅇ → 오이"). 움직임 줄이기 설정이면 바로 보여 준다
// 말하는 도중에 글자가 늘어나면("오" → "오이") 같은 앞부분은 두고 이어서 쓴다

'use client';

import { useEffect, useRef, useState } from 'react';
import { typingFrames } from '@/app/lib/speech/placeAnswer';

const TYPING_MS = 120;
// 긴 말(의견 보내기)은 쓰는 모습을 기다리지 않게 바로 보여 준다
const TYPED_MAX = 12;

// 다 써질 때까지 걸리는 시간
export function typingTime(word: string): number {
  return word.length > TYPED_MAX ? 0 : typingFrames(word).length * TYPING_MS;
}

export function useTypedWord(word: string): string {
  const [typed, setTyped] = useState('');
  const typedRef = useRef('');
  useEffect(() => {
    const show = (text: string) => {
      typedRef.current = text;
      setTyped(text);
    };
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (reduce || word.length > TYPED_MAX) {
      show(word);
      return;
    }
    const before = typedRef.current;
    const all = typingFrames(word);
    // 쓰던 중이면 그 자리에서 잇고, 다른 말로 바뀌었으면 같은 앞부분까지만 남긴다
    let next = all.indexOf(before) + 1;
    if (next === 0) {
      let same = 0;
      while (same < before.length && before[same] === word[same]) same += 1;
      show(word.slice(0, same));
      next = same === 0 ? 0 : all.indexOf(word.slice(0, same)) + 1;
    }
    const frames = all.slice(next);
    if (frames.length === 0) return;
    let index = 0;
    const timer = window.setInterval(() => {
      show(frames[index]);
      index += 1;
      if (index >= frames.length) window.clearInterval(timer);
    }, TYPING_MS);
    return () => window.clearInterval(timer);
  }, [word]);
  return typed;
}
