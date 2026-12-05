'use client';
// app/account/delete/AccountDeleteForm.tsx
// 계정 삭제 2단계 (시안 2026-11-30): "계정 삭제 계속" → 아래에서 올라오는 시트로 최종 확인 → 삭제
// 버튼 모양은 로그인 화면의 "Google로 계속하기"와 같게 둔다
// 되돌릴 수 없어서 안내를 먼저 읽게 하고, 시트에서 한 번 더 묻는다. 서버에는 확인 문구를 함께 보낸다
// 지우면 서버가 로그인 쿠키도 지우고, 이 페이지의 "지웠어요" 화면으로 옮긴다

import React, { useState } from 'react';
import { XIcon } from 'lucide-react';
import BottomSheet from '@/app/components/common/BottomSheet';
import { DELETE_CONFIRM_TEXT } from '@/app/lib/account/confirm';
import { track } from '@/app/lib/analytics/gtag';

// 닫기: 앱(마이 > 계정)에서 왔으면 보던 화면으로, 바깥에서 바로 열었으면 첫 화면으로 (앱의 다른 화면처럼 오른쪽 위 X)
export const DeleteCloseButton: React.FC = () => (
  <button
    type="button"
    aria-label="닫기"
    onClick={() => {
      const fromApp =
        window.history.length > 1 &&
        document.referrer.startsWith(window.location.origin);
      if (fromApp) window.history.back();
      else window.location.assign('/');
    }}
    className="flex h-11 w-11 items-center justify-center rounded-full bg-black/5 text-gray-700 active:bg-black/10"
  >
    <XIcon size={20} />
  </button>
);

const AccountDeleteForm: React.FC<{ email?: string | null }> = ({ email }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'deleting' | 'error'>('idle');

  const remove = async () => {
    if (state === 'deleting') return;
    setState('deleting');
    try {
      const res = await fetch('/api/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: DELETE_CONFIRM_TEXT }),
      });
      if (!res.ok) throw new Error(String(res.status));
      track('account_deleted');
      window.location.replace('/account/delete?done=1');
    } catch {
      setState('error');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setState('idle');
          setIsOpen(true);
        }}
        className="flex h-12 w-full items-center justify-center rounded-full border border-gray-300 bg-white text-base font-semibold text-gray-800 shadow-md transition-colors hover:bg-gray-50"
      >
        계정 삭제 계속
      </button>
      <BottomSheet
        isOpen={isOpen}
        title="계정을 삭제할까요?"
        centerTitle
        onClose={() => setIsOpen(false)}
      >
        <div className="text-center">
          {email && <p className="text-sm text-gray-700">{email}</p>}
          <p className="mt-3 text-sm leading-relaxed text-gray-600">
            삭제한 계정은 복구할 수 없어요.
            <br />
            가족 냉장고에 넣은 식재료만 남아요.
          </p>
          {state === 'error' && (
            <p role="alert" className="mt-2 text-xs text-red-600">
              지우지 못했어요. 잠시 뒤 다시 시도해 주세요
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="h-12 flex-1 rounded-xl bg-white text-sm font-semibold text-gray-700 ring-1 ring-black/10"
            >
              취소
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={state === 'deleting'}
              className="h-12 flex-1 rounded-xl bg-red-600 text-sm font-semibold text-white disabled:opacity-50"
            >
              {state === 'deleting' ? '지우는 중' : '계정 삭제'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </>
  );
};

export default AccountDeleteForm;
