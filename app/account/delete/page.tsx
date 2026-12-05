// app/account/delete/page.tsx
// 계정 삭제 (2026-11-30, 구글 플레이 계정 삭제 정책)
// - 로그인 없이도 열리는 공개 페이지다. 플레이 콘솔의 "계정 삭제 URL"로 쓴다
// - 앱의 마이 > 계정 > 계정 삭제도 이 페이지로 온다. 로그인했으면 바로 지울 수 있다
// - 순서는 시안(01 삭제 안내 → 02 아래 시트로 최종 확인)을 따르고, 모양은 로그인 화면과 같은 톤으로 둔다
//   (가운데 로고와 앱 이름, 흰 카드와 아이콘 칩, 둥근 버튼). 돌아가기 대신 오른쪽 위 X로 닫는다
// - 무엇이 지워지고 무엇이 남는지는 개인정보처리방침(2026-12-06)과 같게 적는다

import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ChevronDownIcon,
  KeyRoundIcon,
  Trash2Icon,
  UsersRoundIcon,
} from 'lucide-react';
import { auth } from '@/auth';
import BrandLogo from '@/app/components/common/BrandLogo';
import { startDeleteAccountLogin } from '@/app/auth/actions';
import { APP_NAME } from '@/app/lib/brand';
import { OPERATOR } from '@/app/lib/consent/operator';
import AccountDeleteForm, { DeleteCloseButton } from './AccountDeleteForm';

export const metadata: Metadata = {
  title: '계정 삭제',
};

export const dynamic = 'force-dynamic';

// 로그인 화면의 카드와 같은 모양
const CARD =
  'rounded-2xl bg-white shadow-[0_4px_20px_rgba(75,47,140,0.07)] ring-1 ring-black/5';
const ROUND_BUTTON =
  'flex h-12 w-full items-center justify-center rounded-full border border-gray-300 bg-white text-base font-semibold text-gray-800 shadow-md transition-colors hover:bg-gray-50';

const SUMMARY = [
  {
    icon: Trash2Icon,
    title: '삭제돼요',
    lines: [
      '계정, 구글 로그인 연결, 이용 기록',
      '나만 쓰는 냉장고와 그 안의 기록',
      '가족 냉장고에 남긴 댓글과 게시판 글',
    ],
    note: '내 글에 달린 가족 댓글도 함께 지워져요.',
  },
  {
    icon: UsersRoundIcon,
    title: '가족 냉장고에 남아요',
    lines: ['내가 넣은 식재료'],
    note: "넣은 사람은 '탈퇴한 구성원'으로 표시돼요.",
  },
  {
    icon: KeyRoundIcon,
    title: '가족 냉장고를 이어받아요',
    lines: ['내가 만든 가족 냉장고는 가장 먼저 합류한 가족이 이어받아요.'],
    note: null,
  },
] as const;

// 자세히 보기: 방침과 같은 범위로 하나하나 적는다
const DELETED_DETAIL = [
  '계정과 구글 로그인 연결',
  '동의 기록, 알림 설정과 푸시 구독',
  '보낸 의견, 레시피를 만든 횟수',
  '나만 쓰는 냉장고와 그 안의 식재료, 댓글, 게시판 메모',
  '가족 냉장고에 남긴 댓글, 게시판 글과 댓글 (내 글에 달린 가족 댓글도 함께)',
];
const KEPT_DETAIL = [
  '가족 냉장고에 넣은 식재료 (넣은 사람은 "탈퇴한 구성원")',
  '내가 넣은 식재료 중 아직 그림이 없는 것의 이름 (새 그림을 만들려고 이름만 모아요. 누가 넣었는지는 남지 않아요)',
];

interface PageProps {
  searchParams: Promise<{ done?: string | string[] }>;
}

export default async function AccountDeletePage({ searchParams }: PageProps) {
  const { done } = await searchParams;
  const isDone = done === '1';
  const session = await auth();
  const signedIn = Boolean(session?.registered);

  return (
    <main className="relative flex min-h-dvh flex-col bg-[#F0F0F4] px-6 pt-[calc(3.5rem+env(safe-area-inset-top,0px))] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
      {!isDone && (
        <div className="absolute top-[calc(0.75rem+env(safe-area-inset-top,0px))] right-4">
          <DeleteCloseButton />
        </div>
      )}
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
        {/* 로그인 화면처럼 가운데에 로고, 앱 이름(플레이 정책상 스토어의 앱 이름), 제목 */}
        <header className="flex flex-col items-center space-y-6 text-center">
          <BrandLogo priority />
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[#6B46C1]">{APP_NAME}</p>
            <h1 className="text-2xl leading-snug font-bold text-gray-900">
              {isDone ? '계정을 지웠어요' : '계정 삭제'}
            </h1>
          </div>
        </header>

        {isDone ? (
          <div className="mt-8 space-y-6">
            <p className={`p-4 text-center text-base text-gray-700 ${CARD}`}>
              그동안 써 주셔서 고마워요.
              <br />
              다시 쓰고 싶으면 언제든 새로 가입할 수 있어요.
            </p>
            <Link href="/login" className={ROUND_BUTTON}>
              처음 화면으로
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-8 space-y-3">
              {signedIn && (
                <div
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 ${CARD}`}
                >
                  <span className="shrink-0 text-sm text-gray-600">
                    삭제할 계정
                  </span>
                  <span className="min-w-0 truncate text-sm font-semibold text-gray-900">
                    {session?.user?.email}
                  </span>
                </div>
              )}
              <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                삭제한 계정과 데이터는 복구할 수 없어요.
              </p>
              <ul className="space-y-3">
                {SUMMARY.map(({ icon: Icon, title, lines, note }) => (
                  <li key={title} className={`flex gap-4 p-4 ${CARD}`}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1EDFA] text-[#6B46C1]">
                      <Icon size={22} aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-gray-900">
                        {title}
                      </p>
                      {lines.map(line => (
                        <p key={line} className="mt-0.5 text-sm text-gray-600">
                          {line}
                        </p>
                      ))}
                      {note && (
                        <p className="mt-0.5 text-sm text-gray-400">{note}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <details className={`group ${CARD}`}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-sm font-semibold text-[#6B46C1] [&::-webkit-details-marker]:hidden">
                  삭제 및 보관 항목 자세히 보기
                  <ChevronDownIcon
                    size={18}
                    aria-hidden
                    className="transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="space-y-3 px-4 pb-4 text-sm text-gray-700">
                  <div>
                    <p className="font-semibold text-gray-900">삭제되는 항목</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {DELETED_DETAIL.map(line => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">남는 항목</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {KEPT_DETAIL.map(line => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </details>
              {!signedIn && (
                <div className={`p-4 ${CARD}`}>
                  <p className="text-base font-semibold text-gray-900">
                    삭제하는 방법
                  </p>
                  {session?.user && (
                    <p className="mt-1 text-sm text-amber-700">
                      지금 로그인한 구글 계정으로는 가입한 기록이 없어요.
                    </p>
                  )}
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gray-600">
                    <li>앱에서: 마이 &gt; 계정 &gt; 계정 삭제</li>
                    <li>
                      웹에서: 가입한 구글 계정으로 로그인하면 바로 삭제할 수
                      있어요
                    </li>
                    <li>
                      로그인할 수 없으면 {OPERATOR.email}로 &quot;계정 삭제
                      요청&quot;과 가입한 구글 이메일을 보내 주세요. 받는 대로
                      삭제하고 답장해 드려요.
                    </li>
                  </ol>
                </div>
              )}
            </div>

            {/* 로그인 화면처럼 버튼은 아래쪽, 엄지가 편한 자리에 둔다 */}
            <div className="mt-auto space-y-3 pt-10">
              {signedIn ? (
                <AccountDeleteForm email={session?.user?.email} />
              ) : (
                <form action={startDeleteAccountLogin}>
                  <button type="submit" className={ROUND_BUTTON}>
                    구글로 로그인하고 계속
                  </button>
                </form>
              )}
              <p className="text-center">
                <Link
                  href="/privacy"
                  className="inline-flex h-10 items-center text-xs text-[#7b6d99] underline-offset-4 hover:underline"
                >
                  개인정보처리방침
                </Link>
                <span className="ml-2 text-xs text-[#7b6d99]">
                  운영: {OPERATOR.name} (개인 운영)
                </span>
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
