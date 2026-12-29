'use client';
// app/components/common/KeyboardMicHint.tsx
// 마이크 버튼을 눌러 키보드가 올라올 때, 키보드의 마이크를 누르라고 알리는 팝업 (아이폰과 아이패드)
// - 마이크나 키보드 그림을 넣으면 그 그림을 누르는 사람이 있어 글자와 화살표만 둔다 (2026-12-29 테스트)
// - 3초가 지나거나 아무 데나 누르거나 글자가 들어오거나 키보드를 내리면 사라진다
// - 시트(z-[60]) 안에서도 쓰므로 그보다 위에 둔다

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownIcon } from 'lucide-react';

interface KeyboardMicHintProps {
  isShown: boolean;
  onClose: () => void;
}

// 키보드에 가려지지 않고 보이는 화면의 아래 끝
function visibleBottom(): number {
  const viewport = window.visualViewport;
  return viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
}

const Popup: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [bottom, setBottom] = useState(visibleBottom);
  // 키보드가 올라오는 동안 보이는 화면이 줄어드는 것을 따라간다
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setBottom(visibleBottom());
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[70]"
      // 눌러도 입력창의 포커스를 유지해 키보드가 내려가지 않게 한다
      onMouseDown={event => event.preventDefault()}
      onClick={event => {
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        aria-hidden
        className="animate-backdrop-in absolute inset-0 bg-black/50"
      />
      <div
        style={{ top: bottom - 8 }}
        className="absolute inset-x-5 -translate-y-full transition-[top] duration-200 motion-reduce:transition-none"
      >
        <div className="mx-auto max-w-sm">
          <p
            role="status"
            className="text-center text-2xl leading-snug font-bold text-white"
          >
            아래 키보드의 마이크를
            <br />
            눌러 주세요
          </p>
          {/* 아래에 올라온 진짜 키보드의 마이크(오른쪽 아래)를 가리킨다 */}
          <ArrowDownIcon
            size={72}
            strokeWidth={3}
            aria-hidden
            className="mt-3 ml-auto text-white motion-safe:animate-bounce"
          />
        </div>
      </div>
    </div>
  );
};

const KeyboardMicHint: React.FC<KeyboardMicHintProps> = ({
  isShown,
  onClose,
}) =>
  isShown ? createPortal(<Popup onClose={onClose} />, document.body) : null;

export default KeyboardMicHint;
