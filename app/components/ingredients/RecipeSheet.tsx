'use client';
// app/components/ingredients/RecipeSheet.tsx
// 초간단 레시피 보기: 완성 사진, 재료(있음 / 살 것), 단계, 주의
// 완성 사진과 단계 그림은 서버가 한 장에 그려 잘라 둔다 (0016). 단계 그림은 버튼 없이 단계 글 아래에 바로 보인다

/* eslint-disable @next/next/no-img-element -- 로그인한 사용자만 받는 그림이라 이미지 최적화 서버를 거치지 않는다 */

import React, { useState } from 'react';
import { Check, Clock, Loader2Icon, ShoppingBasket } from 'lucide-react';
import BottomSheet from '@/app/components/common/BottomSheet';
import { SURFACE } from '@/app/components/common/SegmentedTabs';
import { track } from '@/app/lib/analytics/gtag';
import { useUpdateItem } from '@/app/lib/items/useItems';
import {
  recipeImageUrl,
  useRefreshAfterCooking,
} from '@/app/lib/recipes/useTodayRecipe';
import type { Recipe } from '@/app/lib/schemas/recipe';
import shoppingListStorage from '@/app/lib/storage/ShoppingListStorage';

// 그림을 만드는 동안과 실패를 함께 보여 주는 그림 칸
// AI 기본법(31조): 실제 사진과 헷갈릴 수 있는 생성 그림이라 그림 위에 "AI 그림"을 늘 보이게 표시한다
// 화면 읽기 프로그램에는 그리는 중, 실패를 상태로 알린다 (aria-live)
// 실측(2026-11-15): 글은 약 5초, 완성 그림은 그 뒤 약 9초. 그동안 정사각형 빈 칸이 첫 화면을 차지해
// 이미 온 글과 재료가 아래로 밀려 "덜 됐다"처럼 보였다. 그리는 동안은 얇은 띠로 두고, 다 그려지면 펼친다
// 그림을 만들지 못하면 오류 문구 없이 그 자리를 숨긴다 (글만 보고도 따라 할 수 있다)
const RecipeImage: React.FC<{
  src: string;
  alt: string;
  hint?: string;
  lazy?: boolean;
}> = ({ src, alt, hint, lazy = false }) => {
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading');
  // 예전 그림은 정사각형, 한 장에서 잘라 낸 그림은 가로나 세로로 길다. 그림 비율 그대로 보여 준다
  const [ratio, setRatio] = useState<number | null>(null);
  if (state === 'error') return null;
  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl bg-[#F4F4F8]"
      style={state === 'done' ? { aspectRatio: ratio ?? 1 } : undefined}
    >
      {/* 그리는 동안에도 받아 오도록 이미지는 그려 두고 보이지만 않게 한다 */}
      <img
        src={src}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        onLoad={e => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
          if (w > 0 && h > 0) setRatio(w / h);
          setState('done');
        }}
        onError={() => setState('error')}
        className={
          state === 'done'
            ? 'motion-safe:animate-tab-fade h-full w-full object-cover'
            : 'absolute h-px w-px opacity-0'
        }
      />
      {state === 'done' && (
        <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
          AI 그림
        </span>
      )}
      {state === 'loading' && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 text-sm text-gray-600"
        >
          <Loader2Icon
            size={18}
            aria-hidden
            className="shrink-0 text-[#6B46C1] motion-safe:animate-spin"
          />
          <span>
            AI가 그림을 그리고 있어요 (보통 10초쯤)
            {hint && (
              <span className="block text-xs text-gray-500">{hint}</span>
            )}
          </span>
        </div>
      )}
    </div>
  );
};

interface RecipeSheetProps {
  recipe: Recipe | null;
  onClose: () => void;
}

const RecipeSheet: React.FC<RecipeSheetProps> = ({ recipe, onClose }) => {
  const [isAdded, setIsAdded] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const updateItem = useUpdateItem();
  const refresh = useRefreshAfterCooking();

  const missing = recipe?.ingredients.filter(i => !i.have) ?? [];

  const addMissing = () => {
    for (const ingredient of missing) {
      shoppingListStorage.addToShoppingList(ingredient.name);
    }
    track('recipe_missing_added', { count: missing.length });
    setIsAdded(true);
  };

  const finishCooking = async () => {
    if (!recipe || isFinishing) return;
    setIsFinishing(true);
    const results = await Promise.allSettled(
      recipe.usedItemIds.map(id =>
        updateItem.mutateAsync({ id, updates: { finished: true } }),
      ),
    );
    track('recipe_cooked', {
      finished: results.filter(r => r.status === 'fulfilled').length,
    });
    await refresh();
    setIsFinishing(false);
    onClose();
  };

  return (
    <BottomSheet
      isOpen={recipe !== null}
      title={recipe?.title ?? '초간단 레시피'}
      onClose={onClose}
    >
      {recipe && (
        <div className="space-y-4">
          <RecipeImage
            src={recipeImageUrl(recipe.id, 0)}
            alt={`AI가 그린 ${recipe.title} 완성 그림`}
            hint="그동안 아래 재료와 순서를 먼저 읽어 보세요"
          />
          <p className="flex items-center gap-1.5 px-1 text-sm text-gray-600">
            <Clock size={16} aria-hidden />약 {recipe.minutes}분
            <span className="ml-auto rounded-full bg-[#F1EDFA] px-2 py-0.5 text-xs font-semibold text-[#553C9A]">
              AI가 만든 레시피
            </span>
          </p>

          <section className={`p-4 ${SURFACE}`}>
            <h3 className="mb-2 text-sm font-semibold text-gray-800">재료</h3>
            <ul className="space-y-1.5">
              {recipe.ingredients.map(i => (
                <li
                  key={i.name}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="min-w-0 truncate text-gray-800">
                    {i.name} <span className="text-gray-500">{i.amount}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      i.have
                        ? 'bg-[#F1EDFA] text-[#553C9A]'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {i.have ? '있음' : '살 것'}
                  </span>
                </li>
              ))}
            </ul>
            {missing.length > 0 && (
              <button
                type="button"
                onClick={addMissing}
                disabled={isAdded}
                className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#F1EDFA] text-sm font-semibold text-[#553C9A] disabled:opacity-70"
              >
                {isAdded ? (
                  <>
                    <Check size={16} /> 리스트에 담았어요
                  </>
                ) : (
                  <>
                    <ShoppingBasket size={16} /> 살 것 {missing.length}개
                    리스트에 담기
                  </>
                )}
              </button>
            )}
          </section>

          <section>
            <h3 className="mb-2 px-1 text-sm font-semibold text-gray-800">
              만드는 순서
            </h3>
            <ol className="space-y-2">
              {recipe.steps.map((step, index) => (
                <li key={index} className={`p-3 ${SURFACE}`}>
                  <div className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6B46C1] text-sm font-bold text-white">
                      {index + 1}
                    </span>
                    <p className="min-w-0 flex-1 pt-0.5 text-[15px] leading-relaxed text-gray-800">
                      {step.text}
                    </p>
                  </div>
                  {/* 스크롤로 닿을 때 불러온다. 완성 사진과 한 장에 그려져 보통 함께 준비된다 */}
                  <div className="mt-2">
                    <RecipeImage
                      src={recipeImageUrl(recipe.id, index + 1)}
                      alt={`AI가 그린 ${index + 1}단계 그림: ${step.text}`}
                      lazy
                    />
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {recipe.caution && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {recipe.caution}
            </p>
          )}
          <p className="px-1 text-sm text-gray-600">
            AI가 만든 레시피라 틀릴 수 있어요. 재료 상태를 확인하고, 고기와
            해산물은 속까지 익혀 주세요.
          </p>

          {recipe.usedItemIds.length > 0 && (
            <button
              type="button"
              onClick={finishCooking}
              disabled={isFinishing}
              className="h-12 w-full rounded-2xl bg-[#6B46C1] text-sm font-semibold text-white transition-colors hover:bg-[#603fad] disabled:opacity-60"
            >
              {isFinishing
                ? '정리하는 중...'
                : `다 만들었어요 (쓴 재료 ${recipe.usedItemIds.length}개 다 먹음)`}
            </button>
          )}
        </div>
      )}
    </BottomSheet>
  );
};

export default RecipeSheet;
