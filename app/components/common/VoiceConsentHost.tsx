'use client';
// app/components/common/VoiceConsentHost.tsx
// 말로 넣기를 처음 쓸 때, 녹음하기 전에 목소리를 해외 AI(OpenAI)로 보낸다고 알리고 동의를 받는다 (아이폰과 아이패드)
// 음성 버튼이 여러 화면에 있어 시트는 여기 한 곳에서만 그린다. 거절하면 키보드의 마이크로 말하게 한다

import React, { useEffect, useState } from 'react';
import BottomSheet from '@/app/components/common/BottomSheet';
import PolicyLink from '@/app/components/common/PolicyLink';
import {
  registerVoiceConsent,
  saveVoiceConsent,
  type VoiceConsentRequest,
} from '@/app/lib/speech/voiceConsent';

const VoiceConsentHost: React.FC = () => {
  const [request, setRequest] = useState<VoiceConsentRequest | null>(null);
  useEffect(() => registerVoiceConsent(next => setRequest(next)), []);

  const decline = () => {
    setRequest(null);
    request?.onDecline();
  };
  const agree = () => {
    saveVoiceConsent();
    setRequest(null);
    request?.onAgree();
  };

  return (
    <BottomSheet
      isOpen={request !== null}
      title="목소리를 글자로 바꿔요"
      onClose={decline}
    >
      <p className="text-base leading-relaxed text-gray-700">
        말한 내용을 알아들으려고 목소리를 OpenAI(미국)의 AI로 보내요. 우리
        서버에는 목소리를 저장하지 않고, OpenAI에는 확인용 기록이 최대 30일 남을
        수 있어요. 동의하지 않으면 키보드로 입력할 수 있어요.
      </p>
      <div className="mt-4 flex items-center gap-2">
        <PolicyLink
          href="/privacy"
          className="flex h-11 items-center px-1 text-sm text-gray-500 underline underline-offset-2"
        >
          개인정보처리방침
        </PolicyLink>
        <button
          type="button"
          onClick={decline}
          className="ml-auto h-11 rounded-xl px-3 text-sm font-medium text-gray-600 active:bg-gray-100"
        >
          다음에
        </button>
        <button
          type="button"
          onClick={agree}
          className="h-11 rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold text-white active:bg-[#553C9A]"
        >
          동의하고 말하기
        </button>
      </div>
    </BottomSheet>
  );
};

export default VoiceConsentHost;
