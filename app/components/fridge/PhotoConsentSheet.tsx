'use client';
// app/components/fridge/PhotoConsentSheet.tsx
// 사진으로 등록을 처음 쓸 때, 카메라를 열기 전에 사진을 해외 AI(Anthropic)로 보낸다고 알리고 동의를 받는다
// Google Play 사용자 데이터 정책: 예상하기 어려운 전송은 앱 안에서 먼저 알리고, 사용자가 직접 눌러 동의해야 한다 (2026-12-14)
// 동의한 방침 버전을 이 기기에 기억해 한 번만 묻는다. 취소하면 카메라를 열지 않고 이름으로 넣기는 그대로 쓴다

import React, { useState, useSyncExternalStore } from 'react';
import BottomSheet from '@/app/components/common/BottomSheet';
import PolicyLink from '@/app/components/common/PolicyLink';
import { track } from '@/app/lib/analytics/gtag';
import { PHOTO_POLICY_VERSION } from '@/app/lib/consent/policies';

export const PHOTO_AGREED_KEY = 'greenbox_photo_agreed';
const subscribe = () => () => {};
function readAgreed(): boolean {
  try {
    return localStorage.getItem(PHOTO_AGREED_KEY) === PHOTO_POLICY_VERSION;
  } catch {
    return false;
  }
}

// 카메라를 여는 함수를 감싼다. 동의했으면 바로 열고, 아니면 안내 시트를 띄운다
// 시트의 "동의하고 계속"을 누른 그 순간에 카메라를 열어야 브라우저가 파일 선택을 막지 않는다
export function usePhotoConsent(openCamera: () => void) {
  const storedAgreed = useSyncExternalStore(subscribe, readAgreed, () => false);
  const [agreedNow, setAgreedNow] = useState(false);
  const [isAsking, setIsAsking] = useState(false);

  const request = () => {
    if (storedAgreed || agreedNow) {
      openCamera();
      return;
    }
    setIsAsking(true);
  };

  const agree = () => {
    try {
      localStorage.setItem(PHOTO_AGREED_KEY, PHOTO_POLICY_VERSION);
    } catch {
      // 저장하지 못해도 이번에는 동의한 것으로 진행한다
    }
    setAgreedNow(true);
    setIsAsking(false);
    track('photo_consent_agreed');
    openCamera();
  };

  const sheet = (
    <PhotoConsentSheet
      isOpen={isAsking}
      onAgree={agree}
      onCancel={() => setIsAsking(false)}
    />
  );
  return { request, sheet };
}

interface PhotoConsentSheetProps {
  isOpen: boolean;
  onAgree: () => void;
  onCancel: () => void;
}

const PhotoConsentSheet: React.FC<PhotoConsentSheetProps> = ({
  isOpen,
  onAgree,
  onCancel,
}) => (
  <BottomSheet isOpen={isOpen} title="사진은 AI가 살펴봐요" onClose={onCancel}>
    <p className="text-base leading-relaxed text-gray-700">
      사진 속 식재료를 찾으려고 사진을 Anthropic(미국)의 AI로 보내요. 식재료를
      찾은 뒤 사진은 저장하지 않아요.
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
        onClick={onCancel}
        className="ml-auto h-11 rounded-xl px-3 text-sm font-medium text-gray-600 active:bg-gray-100"
      >
        다음에
      </button>
      <button
        type="button"
        onClick={onAgree}
        className="h-11 rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold text-white active:bg-[#553C9A]"
      >
        동의하고 계속
      </button>
    </div>
  </BottomSheet>
);

export default PhotoConsentSheet;
