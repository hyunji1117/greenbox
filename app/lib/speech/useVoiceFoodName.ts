// app/lib/speech/useVoiceFoodName.ts
// 말로 식재료 이름 넣기. 말하는 동안 들리는 글자는 보여 주기만 하고, 다 듣고 난 뒤 식재료 이름인지 확인해서 넣는다
// (말하는 도중의 "오"가 "오이"보다 먼저 등록되거나, 잘못 들은 말이 품목으로 들어가지 않게)

'use client';

import { useEffect, useRef, useState } from 'react';
import {
  checkFoodName,
  type FoodNameCheck,
} from '@/app/lib/items/foodVocabulary';
import { ITEM_NAME_MAX } from '@/app/lib/schemas/item';
import type { SpokenItem } from '@/app/lib/schemas/transcribe';
import { parseSpokenItem } from '@/app/lib/speech/spokenItem';
import { useSpeechInput } from '@/app/lib/speech/useSpeechInput';

interface Options {
  // 집마다 쓰는 이름 (이 냉장고에 넣은 적 있는 이름 등)
  knownNames?: readonly string[];
  // 넣기로 한 이름과 말한 수량, 단위. 다 넣었으면 close로 큰 창을 닫는다 (실패하면 창이 남아 다시 누를 수 있다)
  onAccept: (item: SpokenItem, close: () => void) => void;
  // 아는 식재료 이름이면 "추가하기"를 기다리지 않고 바로 넘긴다 (다음 화면이 이름을 다시 보여 줄 때)
  acceptsKnown?: boolean;
}

export function useVoiceFoodName({
  knownNames = [],
  onAccept,
  acceptsKnown = false,
}: Options) {
  // 지금 들리는 글자 (확인 전)
  const [heard, setHeard] = useState('');
  // 다 들은 뒤 확인 결과. 큰 창에 보여 주고 "추가하기"를 기다린다
  const [check, setCheck] = useState<FoodNameCheck | null>(null);
  const heardRef = useRef('');
  // 말한 수량과 단위. 창에는 이름만 보여 주고, 넣을 때 함께 넘긴다
  const amountRef = useRef<Omit<SpokenItem, 'name'>>({ quantity: 1 });
  const speech = useSpeechInput(
    (text, item) => {
      // "양파 대 두 개 추가해줘"라고 말해도 이름만 보여 준다
      const { name, ...amount } = item ?? parseSpokenItem(text);
      const next = name.slice(0, ITEM_NAME_MAX);
      amountRef.current = amount;
      heardRef.current = next;
      setHeard(next);
    },
    { kind: 'food' },
  );
  const latest = useRef({ knownNames, onAccept, acceptsKnown });
  useEffect(() => {
    latest.current = { knownNames, onAccept, acceptsKnown };
  }, [knownNames, onAccept, acceptsKnown]);

  // 듣기가 끝나면 한 번 확인한다
  const wasListening = useRef(false);
  useEffect(() => {
    if (speech.isListening) {
      wasListening.current = true;
      return;
    }
    if (!wasListening.current) return;
    wasListening.current = false;
    const spoken = heardRef.current.trim();
    heardRef.current = '';
    setHeard('');
    if (!spoken) return;
    const result = checkFoodName(spoken, latest.current.knownNames);
    if (latest.current.acceptsKnown && result.status !== 'unknown') {
      latest.current.onAccept(
        { name: result.name, ...amountRef.current },
        () => {},
      );
      return;
    }
    // 상태 변화(듣기 끝)에 맞춰 한 번만 확인 결과를 남긴다
    setCheck(result);
  }, [speech.isListening]);

  const start = () => {
    setCheck(null);
    heardRef.current = '';
    setHeard('');
    speech.start();
  };

  // 취소하면 이미 들린 글자도 버린다
  const cancel = () => {
    heardRef.current = '';
    setHeard('');
    setCheck(null);
    speech.cancel();
  };

  return {
    speech: { ...speech, start, cancel },
    heard,
    check,
    // 큰 창의 "추가하기". 모르는 이름이어도 들은 그대로 넣는다
    accept: () => {
      if (!check) return;
      const name = check.status === 'unknown' ? check.heard : check.name;
      onAccept({ name, ...amountRef.current }, () => setCheck(null));
    },
  };
}
