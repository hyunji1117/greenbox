// app/components/ingredients/RecipeSheet.test.tsx

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Recipe } from '@/app/lib/schemas/recipe';

vi.mock('@/app/components/common/BottomSheet', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock('@/app/lib/items/useItems', () => ({
  useUpdateItem: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/app/lib/recipes/useTodayRecipe', () => ({
  recipeImageUrl: (id: string, slot: number) =>
    `/api/recipes/${id}/image/${slot}`,
  useRefreshAfterCooking: () => vi.fn(),
}));

import RecipeSheet from './RecipeSheet';

const recipe: Recipe = {
  id: '9',
  title: '두부 부침',
  minutes: 10,
  caution: null,
  ingredients: [{ name: '두부', amount: '1모', have: true }],
  steps: [{ text: '두부를 썬다' }, { text: '두부를 굽는다' }],
  usedItemIds: [],
};

afterEach(cleanup);

describe('RecipeSheet', () => {
  it('단계 그림은 버튼 없이 단계 글 아래에 바로 있고, 완성 사진과 함께 바로 불러온다', () => {
    render(<RecipeSheet recipe={recipe} onClose={() => {}} />);
    expect(screen.queryByRole('button', { name: /그림 보기/ })).toBeNull();
    const step2 = screen.getByAltText('AI가 그린 2단계 그림: 두부를 굽는다');
    expect(step2.getAttribute('src')).toBe('/api/recipes/9/image/2');
    // 스크롤을 기다리지 않고 모든 칸을 한꺼번에 불러온다
    expect(step2.getAttribute('loading')).toBeNull();
    expect(
      screen
        .getByAltText('AI가 그린 두부 부침 완성 그림')
        .getAttribute('loading'),
    ).toBeNull();
  });

  it('그림 비율 그대로 보여 주고, 만들지 못하면 그 자리를 숨긴다', () => {
    render(<RecipeSheet recipe={recipe} onClose={() => {}} />);
    const hero = screen.getByAltText('AI가 그린 두부 부침 완성 그림');
    Object.defineProperty(hero, 'naturalWidth', { value: 1024 });
    Object.defineProperty(hero, 'naturalHeight', { value: 659 });
    fireEvent.load(hero);
    expect((hero.parentElement as HTMLElement).style.aspectRatio).toBe(
      `${1024 / 659} / 1`,
    );

    fireEvent.error(screen.getByAltText('AI가 그린 1단계 그림: 두부를 썬다'));
    expect(
      screen.queryByAltText('AI가 그린 1단계 그림: 두부를 썬다'),
    ).toBeNull();
    expect(screen.queryByText(/그림을 만들지 못했어요/)).toBeNull();
    expect(screen.getByText('두부를 썬다')).toBeTruthy();
  });
});
