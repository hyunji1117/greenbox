'use client';
// app/components/SettingsPage.tsx
// 사용자 설정 페이지 컴포넌트

import React, { useState, useTransition } from 'react';
import { User, LogOut } from 'lucide-react';
import { useFridge } from '@/app/context/FridgeContext';
import Image from 'next/image';
import SegmentedTabs, { SURFACE } from '@/app/components/common/SegmentedTabs';
import PushNotificationCard from '@/app/components/settings/PushNotificationCard';
import NotificationSettingsCard from '@/app/components/settings/NotificationSettingsCard';
import FeedbackCard from '@/app/components/settings/FeedbackCard';
import AppVersionCard from '@/app/components/settings/AppVersionCard';
import FaqCard from '@/app/components/settings/FaqCard';
import MembersEntryCard from '@/app/components/settings/MembersEntryCard';
import ShelfBetaCard from '@/app/components/settings/ShelfBetaCard';
import { isTestAccount } from '@/app/lib/testing/testAccount';
import { logout, updateFamilyNickname } from '@/app/auth/actions';
import { FAMILY_NICKNAME_MAX, toDisplayName } from '@/app/lib/user/displayName';
import { useQueryClient } from '@tanstack/react-query';
import { fridgeKeys, itemKeys } from '@/app/lib/query/keys';
import { track } from '@/app/lib/analytics/gtag';

interface SettingsPageProps {
  isOpen: boolean;
  onClose: () => void;
}

// --------------------------------------
// 타입 정의
// --------------------------------------
// 계정: 나와 내가 함께 쓰는 사람 / 설정: 알림, 보기 방식, 앱 정보 / 도움: 자주 묻는 질문, 의견 보내기
// ("알림과 앱"에 선반 보기와 의견 보내기가 함께 들어가 이름과 맞지 않아 2026-11-18 세 탭으로 나눔)
type SettingsSection = 'account' | 'settings' | 'help';

const SECTION_TABS = [
  { id: 'account', label: '계정' },
  { id: 'settings', label: '설정' },
  { id: 'help', label: '도움' },
] as const;

// iOS Safari는 16px 미만 입력창을 누르면 화면을 확대하므로 text-base를 쓴다
const FIELD =
  'h-11 w-full rounded-xl bg-[#F4F4F8] px-3 text-base text-gray-700 focus:ring-1 focus:ring-[#A794D6] focus:outline-none disabled:opacity-60';
const FIELD_LABEL = 'mb-1 block text-xs font-medium text-gray-500';
const DANGER_BUTTON =
  'flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50';

const SettingsPage: React.FC<SettingsPageProps> = ({ isOpen, onClose }) => {
  const { myProfile, setMyProfile } = useFridge();
  const queryClient = useQueryClient();
  const [nicknameDraft, setNicknameDraft] = useState<string | null>(null);
  const [nicknameMessage, setNicknameMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [isLoggingOut, startLoggingOut] = useTransition();
  const [activeSection, setActiveSection] =
    useState<SettingsSection>('account');

  // 입력 중이 아니면 저장된 호칭을 보여준다
  const nicknameValue = nicknameDraft ?? myProfile?.familyNickname ?? '';
  const isNicknameChanged =
    nicknameDraft !== null &&
    nicknameDraft.trim() !== (myProfile?.familyNickname ?? '');

  const saveNickname = () => {
    if (!myProfile || !isNicknameChanged || isSaving) return;
    setNicknameMessage(null);
    startSaving(async () => {
      const result = await updateFamilyNickname(nicknameValue);
      if ('error' in result) {
        setNicknameMessage({ type: 'error', text: result.error });
        return;
      }
      track('nickname_saved');
      setMyProfile({ ...myProfile, familyNickname: result.familyNickname });
      // 품목과 댓글, 구성원 목록의 내 이름도 서버가 만들어 보내므로 새로 불러온다
      void queryClient.invalidateQueries({ queryKey: itemKeys.all });
      void queryClient.invalidateQueries({ queryKey: fridgeKeys.all });
      setNicknameDraft(null);
      setNicknameMessage({ type: 'success', text: '호칭을 저장했어요' });
    });
  };

  const handleLogout = () => {
    track('logged_out');
    startLoggingOut(async () => {
      await logout();
    });
  };
  if (isOpen) return null;

  return (
    // 다른 탭처럼 본문 스크롤 영역(PageClient) 안에 그대로 그린다.
    // 예전 서랍 디자인의 화면 전체 고정 상자(fixed inset-0) 안에서 따로 스크롤하던 구조가
    // iOS 홈 화면 웹앱에서 마이만 아예 스크롤되지 않던 원인으로 보여 걷어냈다 (2026-11-15)
    <div className="min-h-full bg-[#F2F2F6] p-4 pb-24 md:mx-auto md:w-2/4 lg:w-1/3">
      <h1 className="mb-4 text-xl font-semibold">마이</h1>
      <SegmentedTabs
        tabs={SECTION_TABS}
        activeId={activeSection}
        onChange={setActiveSection}
        className="mb-4"
      />
      <div
        key={activeSection}
        className="motion-safe:animate-tab-fade space-y-3"
      >
        {activeSection === 'account' && (
          <>
            <div className={`flex items-center gap-3 p-4 ${SURFACE}`}>
              {myProfile?.image ? (
                <Image
                  src={myProfile.image}
                  alt="프로필 사진"
                  width={48}
                  height={48}
                  className="h-12 w-12 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F1EDFA] text-[#6B46C1]">
                  <User size={22} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-gray-900">
                  {toDisplayName(myProfile) ?? '불러오는 중...'}
                </div>
                <div className="truncate text-xs text-gray-500">
                  {myProfile?.familyNickname && myProfile.name
                    ? `${myProfile.name} / `
                    : ''}
                  {myProfile?.email ?? ''}
                </div>
              </div>
            </div>
            <div className={`space-y-4 p-4 ${SURFACE}`}>
              <div>
                <label htmlFor="family-nickname" className={FIELD_LABEL}>
                  가족 내 호칭
                </label>
                <div className="flex gap-2">
                  <input
                    id="family-nickname"
                    type="text"
                    maxLength={FAMILY_NICKNAME_MAX}
                    value={nicknameValue}
                    placeholder={myProfile?.name ?? '예: 엄마, 첫째'}
                    disabled={!myProfile || isSaving}
                    onChange={e => {
                      setNicknameDraft(e.target.value);
                      setNicknameMessage(null);
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') saveNickname();
                    }}
                    className={`${FIELD} min-w-0`}
                  />
                  <button
                    type="button"
                    onClick={saveNickname}
                    disabled={!isNicknameChanged || isSaving}
                    className="h-11 shrink-0 rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#603fad] disabled:bg-[#F1EDFA] disabled:text-[#A794D6]"
                  >
                    {isSaving ? '저장 중' : '저장'}
                  </button>
                </div>
                {nicknameMessage ? (
                  <p
                    className={`mt-1 text-xs ${nicknameMessage.type === 'error' ? 'text-red-500' : 'text-green-600'}`}
                  >
                    {nicknameMessage.text}
                  </p>
                ) : (
                  <p className="mt-1 flex justify-between gap-2 text-xs text-gray-400">
                    <span>
                      구글 이름 대신 호칭으로 보이고, 함께 보는 가족에게는 내
                      냉장고가 &quot;호칭 냉장고&quot;로 보여요
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {nicknameValue.length}/{FAMILY_NICKNAME_MAX}
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="account-email" className={FIELD_LABEL}>
                  이메일
                </label>
                <input
                  id="account-email"
                  type="email"
                  className={FIELD}
                  value={myProfile?.email ?? ''}
                  readOnly
                />
                <p className="mt-1 text-xs text-gray-400">
                  구글 계정 이메일이라 여기서 바꿀 수 없어요
                </p>
              </div>
            </div>
            <MembersEntryCard />
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className={`${DANGER_BUTTON} w-full`}
            >
              <LogOut size={16} />
              {isLoggingOut ? '로그아웃 중...' : '로그아웃'}
            </button>
            {/* 구글 플레이 계정 삭제 정책: 앱 안에서 지우는 길. 앱과 웹이 같은 페이지를 쓴다 (2026-11-30) */}
            <a
              href="/account/delete"
              className="mx-auto block w-fit px-3 py-2 text-sm text-gray-500 underline-offset-2 hover:underline"
            >
              계정 삭제
            </a>
          </>
        )}
        {activeSection === 'settings' && (
          <>
            <PushNotificationCard />
            <NotificationSettingsCard />
            <ShelfBetaCard />
            <AppVersionCard
              isTestAccount={
                myProfile ? isTestAccount(myProfile.email) : undefined
              }
            />
          </>
        )}
        {activeSection === 'help' && (
          <>
            <FaqCard />
            <FeedbackCard />
          </>
        )}
      </div>
    </div>
  );
};

export default SettingsPage;
