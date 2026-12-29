'use client';
// app/components/ingredients/RecipeCard.tsx
// 홈 추천 카드: 곧 먹어야 할 재료로 만드는 초간단 레시피
// 이미 만든 레시피가 있으면 바로 열고, 없으면 버튼을 눌렀을 때만 새로 만든다 (만들 때마다 비용이 든다)
// 처음 만들거나 열 때 한 번, 품목 이름을 Anthropic, OpenAI(미국)로 보내는 것에 동의를 받는다 (방침 2026-11-09)

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import PolicyLink from '@/app/components/common/PolicyLink';
import { ChefHat, ChevronRightIcon, Loader2Icon } from 'lucide-react';
import { SURFACE } from '@/app/components/common/SegmentedTabs';
import RecipeSheet from '@/app/components/ingredients/RecipeSheet';
import { ApiError } from '@/app/lib/api/apiFetch';
import { track } from '@/app/lib/analytics/gtag';
import { RECIPE_POLICY_VERSION } from '@/app/lib/consent/policies';
import {
  useMakeRecipe,
  useTodayRecipe,
} from '@/app/lib/recipes/useTodayRecipe';

// "두부로", "연근으로": 받침이 없거나 ㄹ 받침이면 로, 그 밖의 받침이면 으로
export function withDirectionParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}로`;
  const batchim = code % 28;
  return batchim === 0 || batchim === 8 ? `${word}로` : `${word}으로`;
}

// "두부를", "계란을": 받침이 없으면 를, 있으면 을
export function withObjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}를`;
  return code % 28 === 0 ? `${word}를` : `${word}을`;
}

// 새로 만들 수 없을 때(한도, AI 회사 장애)는 "한도 초과" 같은 말 없이 부드럽게 알린다 (0017)
// 서버가 재료가 겹치는 저장된 레시피를 먼저 찾아 주고, 그것도 없을 때만 이 안내가 보인다
function restText(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 429) {
    const period = (error.body as { period?: string } | null)?.period;
    return period === 'month'
      ? '이번 달은 여기까지 만들었어요. 며칠 뒤 새로 만들어 드릴게요'
      : '오늘은 여기까지 만들었어요. 내일 새로 만들어 드릴게요';
  }
  if (error.status === 503 || error.status === 502) {
    return '지금은 새 레시피를 잠시 쉬어요. 조금 뒤 다시 만들어 드릴게요';
  }
  return null;
}

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return '곧 먹어야 할 재료가 없어요';
  }
  return '레시피를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요';
}

// 동의한 방침 버전을 이 기기에 기억한다. 방침에서 레시피 내용이 바뀌면 버전을 올려 다시 묻는다
export const RECIPE_AGREED_KEY = 'greenbox_recipe_agreed';
const subscribe = () => () => {};
function readAgreed(): boolean {
  try {
    return localStorage.getItem(RECIPE_AGREED_KEY) === RECIPE_POLICY_VERSION;
  } catch {
    return false;
  }
}

// 실측(2026-11-15) 글이 보이기까지 약 5초. 역카운트는 실제 시간이 들쭉날쭉해 0초가 지나도 안 끝나면 신뢰가 깨지므로,
// 보통 걸리는 시간과 그동안 할 수 있는 일을 알려 주고, 그 시간을 넘기면 "거의 다 됐어요"로 바꾼다
const USUAL_RECIPE_SECONDS = 5;

function useIsOverdue(isRunning: boolean, seconds: number): boolean {
  const [isOverdue, setIsOverdue] = useState(false);
  useEffect(() => {
    if (!isRunning) return;
    const timer = setTimeout(() => setIsOverdue(true), seconds * 1000);
    return () => {
      clearTimeout(timer);
      setIsOverdue(false);
    };
  }, [isRunning, seconds]);
  return isOverdue;
}

const RecipeCard: React.FC = () => {
  const today = useTodayRecipe();
  const make = useMakeRecipe();
  const [isOpen, setIsOpen] = useState(false);
  const storedAgreed = useSyncExternalStore(subscribe, readAgreed, () => false);
  const [agreedNow, setAgreedNow] = useState(false);
  const isAgreed = storedAgreed || agreedNow;
  const [isAsking, setIsAsking] = useState(false);
  const isOverdue = useIsOverdue(make.isPending, USUAL_RECIPE_SECONDS + 2);

  const data = today.data;
  if (!data || !data.available || data.soonNames.length === 0) return null;
  const recipe = data.recipe;
  const names = data.soonNames.join(', ');
  // 80% 이상 썼을 때만 서버가 알려 준다
  const remaining = data.remaining;
  const rest = make.isError ? restText(make.error) : null;

  const open = async () => {
    if (!isAgreed) {
      setIsAsking(true);
      return;
    }
    if (recipe) {
      track('recipe_opened');
      setIsOpen(true);
      return;
    }
    const made = await make.mutateAsync().catch(() => null);
    if (made) setIsOpen(true);
  };

  return (
    <section className={`mb-4 p-4 ${SURFACE}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EDFA] text-[#6B46C1]">
          <ChefHat size={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          {/* AI 기본법(31조): 생성형 AI가 만든 추천임을 카드에서부터 알린다 */}
          <div className="flex items-center gap-1.5">
            <h2 className="min-w-0 truncate text-base font-semibold text-gray-900">
              {recipe ? recipe.title : '초간단 레시피 어때요?'}
            </h2>
            <span className="shrink-0 rounded-full bg-[#F1EDFA] px-2 py-0.5 text-xs font-semibold text-[#553C9A]">
              AI 추천
            </span>
          </div>
          <p className="mt-0.5 text-sm text-gray-600">
            곧 먹어야 할 {withDirectionParticle(names)}{' '}
            {recipe ? `약 ${recipe.minutes}분이면 돼요` : '금방 만들 수 있어요'}
          </p>
        </div>
      </div>
      {isAsking && !isAgreed ? (
        <div className="mt-3 rounded-xl bg-[#F8F6FD] p-3">
          <p className="text-xs leading-relaxed text-gray-700">
            생성형 AI가 레시피 글(Anthropic Claude)과 그림(OpenAI)을 만들어요.
            그래서 냉장고 품목 이름을 Anthropic(미국)에, 요리와 재료 이름을
            OpenAI(미국)에 보내요. 누가 만들었는지는 보내지 않아요.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <PolicyLink
              href="/privacy"
              className="flex h-[42px] items-center px-1 text-xs text-gray-500 underline underline-offset-2"
            >
              개인정보처리방침
            </PolicyLink>
            <button
              type="button"
              onClick={() => setIsAsking(false)}
              className="ml-auto h-[42px] rounded-xl px-3 text-sm font-medium text-gray-600 active:bg-gray-100"
            >
              다음에
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(
                    RECIPE_AGREED_KEY,
                    RECIPE_POLICY_VERSION,
                  );
                } catch {
                  // 저장하지 못해도 이번에는 동의한 것으로 진행한다
                }
                setAgreedNow(true);
                setIsAsking(false);
                track('recipe_consent_agreed');
              }}
              className="h-[42px] rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold text-white active:bg-[#553C9A]"
            >
              동의하고 계속
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={open}
          disabled={make.isPending}
          className="mt-3 flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-[#6B46C1] text-sm font-semibold text-white transition-colors hover:bg-[#603fad] disabled:opacity-70"
        >
          {make.isPending ? (
            <>
              <Loader2Icon
                size={16}
                aria-hidden
                className="motion-safe:animate-spin"
              />
              AI가 레시피를 만들고 있어요
            </>
          ) : (
            <>
              {recipe ? '레시피 보기' : '레시피 만들기'}
              <ChevronRightIcon size={16} />
            </>
          )}
        </button>
      )}
      {/* 버튼 글자만 바뀌면 무엇이 진행 중인지 알기 어려워, 기다리는 동안 할 일을 함께 보여 주고 화면 읽기 프로그램에도 알린다 */}
      <p
        role="status"
        className={
          make.isPending ? 'mt-2 text-center text-sm text-gray-600' : 'sr-only'
        }
      >
        {make.isPending &&
          (isOverdue
            ? '거의 다 됐어요. 조금만 기다려 주세요'
            : `보통 ${USUAL_RECIPE_SECONDS}초쯤 걸려요. 그동안 ${withObjectParticle(names)} 꺼내 두면 바로 시작할 수 있어요`)}
      </p>
      {!recipe &&
        !make.isPending &&
        !make.isError &&
        remaining &&
        remaining.count > 0 && (
          <p className="mt-1.5 text-center text-xs text-gray-500">
            {remaining.period === 'day' ? '오늘' : '이번 달'} {remaining.count}
            번 남았어요
          </p>
        )}
      {make.isError &&
        (rest ? (
          <p role="status" className="mt-2 text-center text-sm text-gray-600">
            {rest}
          </p>
        ) : (
          <p role="alert" className="mt-2 text-center text-xs text-red-500">
            {errorText(make.error)}
          </p>
        ))}
      <RecipeSheet
        recipe={isOpen ? (recipe ?? make.data ?? null) : null}
        onClose={() => setIsOpen(false)}
      />
    </section>
  );
};

export default RecipeCard;
