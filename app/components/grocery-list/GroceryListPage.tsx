// app/components/grocery-list/GroceryListPage.tsx
// 장보기 리스트 페이지 컴포넌트. 직접 적거나 자주 사는 식재료 사진을 눌러 담는다

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ShoppingBasket, Star, Trash2, XIcon } from 'lucide-react';
import ActionToast from '@/app/components/common/ActionToast';
import ScrollTopButton from '@/app/components/common/ScrollTopButton';
import FrequentItemsPicker from '@/app/components/grocery-list/FrequentItemsPicker';
import SegmentedTabs, { SURFACE } from '@/app/components/common/SegmentedTabs';
import QuantityStepper from '@/app/components/common/QuantityStepper';
import { track } from '@/app/lib/analytics/gtag';
import { useAddPurchasedItems, useItems } from '@/app/lib/items/useItems';
import { useShelfSettings } from '@/app/lib/shelves/useShelves';
import PhotoAddSheet from '@/app/components/fridge/PhotoAddSheet';
import { quantityLimits, unitFor, type Unit } from '@/app/lib/items/units';
import { QUANTITY_MAX } from '@/app/lib/schemas/item';
import purchaseStorage from '@/app/lib/storage/PurchaseDataStorage';
import shoppingListStorage from '@/app/lib/storage/ShoppingListStorage';
import {
  toPurchaseCounts,
  usePurchaseHistory,
} from '@/app/lib/storage/usePurchaseHistory';

interface ShoppingListItem {
  id: number;
  name: string;
  quantity: number;
  // 말로 담을 때 말한 단위. 없으면 이름으로 정한다
  unit?: Unit;
  completed: boolean;
}

interface FavoriteItem {
  id: number;
  name: string;
  items: Array<{ id: number; name: string; quantity: number; unit?: Unit }>;
}

const VIEW_TABS = [
  { id: 'list', label: '장볼 리스트', Icon: ShoppingBasket },
  { id: 'favorites', label: '즐겨찾기', Icon: Star },
] as const;

const TOAST_MS = 2200;
const UNDO_TOAST_MS = 5000;

function addAmount(
  item: ShoppingListItem,
  quantity: number,
  unit?: Unit,
): ShoppingListItem {
  if (unit && unitFor(item.name, item.unit) !== unit) {
    return { ...item, quantity, unit };
  }
  const { max, step } = quantityLimits(item.unit ?? '');
  // g으로 담아 둔 것에 단위 없이 하나 더 담으면 1g이 아니라 100g을 더한다
  const added = unit ? quantity : quantity * step;
  return { ...item, quantity: Math.min(max, item.quantity + added) };
}

const GroceryListPage: React.FC = () => {
  const addPurchasedItems = useAddPurchasedItems();
  // 선반 보기면 산 식재료를 넣기 전에 줄마다 자리를 정한다 (추천 자리를 미리 채운 시트)
  const shelfSettings = useShelfSettings().data;
  const isShelfMode = shelfSettings?.enabled ?? false;
  const { data: fridgeItems = [] } = useItems();
  const [placing, setPlacing] = useState<
    { id: string; name: string; quantity: number; unit?: Unit }[] | null
  >(null);
  const [activeView, setActiveView] = useState<'list' | 'favorites'>('list');
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(() =>
    shoppingListStorage.loadShoppingList(),
  );
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() =>
    shoppingListStorage.loadFavorites(),
  );

  const completedCount = shoppingList.filter(i => i.completed).length;
  // 아래 식재료 사진까지 내려가면 맨 위로 버튼을 띄우는 기준
  const headerRef = useRef<HTMLDivElement>(null);
  const purchaseHistory = usePurchaseHistory();
  const purchaseCounts = toPurchaseCounts(purchaseHistory.history);
  const listQuantities = new Map(shoppingList.map(i => [i.name, i.quantity]));

  // 같은 이름이 있으면 수량만 늘린다. 다른 단위로 말했으면(당근 2개 → 당근 1봉) 더할 수 없어 나중에 말한 것으로 바꾼다
  const addToList = (name: string, quantity = 1, unit?: Unit) => {
    track('grocery_item_added');
    setShoppingList(prev => {
      const existing = prev.find(i => i.name === name);
      if (existing) {
        return prev.map(i =>
          i === existing ? addAmount(i, quantity, unit) : i,
        );
      }
      return [
        ...prev,
        { id: Date.now(), name, quantity, unit, completed: false },
      ];
    });
  };

  // 사진에서 찾아 고른 식재료를 한 번에 담는다. 이미 있는 이름은 수량을 더한다
  const addManyToList = (picked: { name: string; quantity: number }[]) => {
    setShoppingList(prev => {
      let next = prev;
      picked.forEach(({ name, quantity }, index) => {
        const existing = next.find(i => i.name === name);
        next = existing
          ? next.map(i =>
              i === existing
                ? {
                    ...i,
                    quantity: Math.min(QUANTITY_MAX, i.quantity + quantity),
                  }
                : i,
            )
          : [
              ...next,
              { id: Date.now() + index, name, quantity, completed: false },
            ];
      });
      return next;
    });
    track('grocery_item_added');
    toast(`${picked.length}개를 리스트에 담았어요`);
  };

  // 식재료 담기에서 담은 카드를 다시 누르면 리스트에서 뺀다
  const removeFromList = (name: string) => {
    setShoppingList(prev => prev.filter(i => i.name !== name));
  };

  const [toastMessage, setToastMessage] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [undoAction, setUndoAction] = useState<(() => void) | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const toast = (msg: string, onUndo?: () => void) => {
    clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    setUndoAction(onUndo ? () => onUndo : null);
    setShowToast(true);
    toastTimerRef.current = setTimeout(
      () => setShowToast(false),
      onUndo ? UNDO_TOAST_MS : TOAST_MS,
    );
  };
  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  useEffect(() => {
    shoppingListStorage.saveShoppingList(shoppingList);
  }, [shoppingList]);

  useEffect(() => {
    shoppingListStorage.saveFavorites(favorites);
  }, [favorites]);

  const onToggleCompletion = (id: number) => {
    setShoppingList(prev =>
      prev.map(i => (i.id === id ? { ...i, completed: !i.completed } : i)),
    );
  };
  // 수량 칸에서 직접 적거나 빼기, 더하기로 바꾼 값 (QuantityStepper가 범위를 맞춰 준다)
  const onSetQuantity = (id: number, quantity: number) => {
    setShoppingList(prev =>
      prev.map(i => (i.id === id ? { ...i, quantity } : i)),
    );
  };
  const onDeleteItem = (id: number) => {
    const previous = shoppingList;
    const item = previous.find(i => i.id === id);
    setShoppingList(prev => prev.filter(i => i.id !== id));
    if (item) {
      toast(`${item.name} 지웠어요`, () => setShoppingList(previous));
    }
  };
  const onClearAll = () => {
    if (shoppingList.length === 0) return toast('삭제할 항목이 없습니다');
    const previous = shoppingList;
    setShoppingList([]);
    toast('리스트를 비웠어요', () => setShoppingList(previous));
  };
  // 냉장고에 넣은 장보기 항목을 리스트에서 빼고 구매 기록을 남긴다
  const finishPurchase = async (
    purchased: ShoppingListItem[],
    total: number,
  ) => {
    const purchasedIds = new Set(purchased.map(i => i.id));
    setShoppingList(prev => prev.filter(i => !purchasedIds.has(i.id)));
    try {
      await purchaseStorage.recordPurchase(
        purchased.map(i => ({ name: i.name, quantity: i.quantity })),
      );
    } catch (e) {
      console.error(e);
      return toast('냉장고에 넣었지만 구매 기록은 저장하지 못했어요');
    }
    void purchaseHistory.reload();
    toast(
      purchased.length === total
        ? `${purchased.length}개 항목을 냉장고에 넣었어요`
        : `${purchased.length}개만 냉장고에 넣었어요. 나머지는 다시 시도해 주세요`,
    );
  };

  const onClearCompleted = async () => {
    const completed = shoppingList.filter(i => i.completed);
    // 버튼 이름이 "구매 완료"라 체크 없이 누르면 무엇을 해야 하는지 알려 준다
    if (completed.length === 0) return toast('산 식재료를 먼저 체크해 주세요');
    if (addPurchasedItems.isPending) return;
    if (isShelfMode) {
      setPlacing(
        completed.map(i => ({
          id: String(i.id),
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
        })),
      );
      return;
    }

    // 구매한 품목은 냉장실로 넣는다. 다른 곳에 둘 품목은 나중에 옮기는 기능이 필요하다
    let saved: boolean[];
    try {
      saved = await addPurchasedItems.mutateAsync(
        completed.map(i => ({
          name: i.name,
          category: 'fridge' as const,
          quantity: Math.min(i.quantity, quantityLimits(i.unit ?? '').max),
          unit: i.unit,
        })),
      );
    } catch (e) {
      console.error(e);
      return toast('냉장고에 넣지 못했어요. 다시 시도해 주세요');
    }

    // 저장된 품목만 리스트에서 빼서, 실패한 품목은 다시 시도할 수 있게 둔다
    const purchased = completed.filter((_, index) => saved[index]);
    if (purchased.length === 0) {
      return toast('냉장고에 넣지 못했어요. 다시 시도해 주세요');
    }
    await finishPurchase(purchased, completed.length);
  };
  const onLoadFavorite = (favoriteId: number) => {
    const fav = favorites.find(f => f.id === favoriteId);
    if (!fav) return;
    track('grocery_favorite_loaded', { count: fav.items.length });
    setShoppingList(fav.items.map(i => ({ ...i, completed: false })));
    setActiveView('list');
    toast(`'${fav.name}' 목록을 불러왔어요`);
  };
  // 즐겨찾기 추가
  const onShowFavoriteInput = () => {
    if (shoppingList.length === 0) return toast('저장할 항목이 없습니다');
    const name = window.prompt('즐겨찾기 이름을 입력하세요', '주간 장보기');
    if (!name || !name.trim()) return;

    // 즐겨찾기 이름증복 검사
    const trimmedName = name.trim();
    if (favorites.some(fav => fav.name === trimmedName)) {
      return toast('존재하는 즐겨찾기 이름입니다.');
    }

    const fav: FavoriteItem = {
      id: Date.now(),
      name: name.trim(),
      items: shoppingList.map(({ id, name, quantity, unit }) => ({
        id,
        name,
        quantity,
        unit,
      })),
    };
    track('grocery_favorite_saved', { count: fav.items.length });
    setFavorites(prev => [...prev, fav]);
    toast(`'${fav.name}' 즐겨찾기를 저장했어요`);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#F2F2F6] p-4 pb-24 sm:p-6 sm:pb-24">
      <div ref={headerRef} className="mb-4">
        <h1 className="text-xl font-semibold">장보기 리스트</h1>
        <p className="mt-1 text-sm text-balance text-gray-500">
          구매를 완료하고 냉장고에서 바로 관리해 보세요
        </p>
      </div>

      <SegmentedTabs
        tabs={VIEW_TABS}
        activeId={activeView}
        onChange={setActiveView}
        className="mb-4"
      />

      <div key={activeView} className="motion-safe:animate-tab-fade">
        {activeView === 'list' ? (
          <>
            {shoppingList.length === 0 ? (
              <div className="px-1 pt-4 text-center">
                <p className="text-base font-semibold text-gray-800">
                  장볼 식재료가 없어요
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  아래에서 찾아 담아 보세요
                </p>
              </div>
            ) : (
              <>
                <ul className="space-y-2">
                  {shoppingList.map(item => (
                    <li
                      key={item.id}
                      className={`flex items-center gap-1 p-2 transition-colors ${SURFACE}`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCompletion(item.id)}
                        aria-pressed={item.completed}
                        aria-label={`${item.name} 구매 표시`}
                        className="flex h-11 w-9 shrink-0 items-center justify-center"
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                            item.completed
                              ? 'bg-[#6B46C1] text-white'
                              : 'bg-white ring-1 ring-gray-300'
                          }`}
                        >
                          {item.completed && <Check size={14} />}
                        </span>
                      </button>
                      <span
                        className={`min-w-0 flex-1 text-sm font-medium transition-colors ${
                          item.completed
                            ? 'text-gray-400 line-through'
                            : 'text-gray-800'
                        }`}
                      >
                        {item.name}
                      </span>
                      <QuantityStepper
                        value={item.quantity}
                        onChange={quantity => onSetQuantity(item.id, quantity)}
                        label={`${item.name} 수량`}
                        {...quantityLimits(item.unit ?? '')}
                        unit={item.unit}
                        size="sm"
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`${item.name} 지우기`}
                        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                      >
                        <XIcon size={16} />
                      </button>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={onClearCompleted}
                  disabled={addPurchasedItems.isPending}
                  className="mt-4 h-12 w-full rounded-2xl bg-[#6B46C1] text-sm font-semibold text-white transition-colors hover:bg-[#603fad] disabled:opacity-60"
                >
                  {addPurchasedItems.isPending
                    ? '냉장고에 넣는 중...'
                    : completedCount > 0
                      ? `구매 완료 ${completedCount}개 냉장고에 넣기`
                      : '구매 완료'}
                </button>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-medium text-gray-600">
                  <button
                    type="button"
                    onClick={onShowFavoriteInput}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl transition-colors hover:bg-white"
                  >
                    <Star size={16} />
                    즐겨찾기로 저장
                  </button>
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl transition-colors hover:bg-white"
                  >
                    <Trash2 size={16} />
                    전체 지우기
                  </button>
                </div>
              </>
            )}
            <FrequentItemsPicker
              onPick={addToList}
              onUnpick={removeFromList}
              onPickMany={addManyToList}
              quantities={listQuantities}
              purchaseCounts={purchaseCounts}
            />
          </>
        ) : favorites.length === 0 ? (
          <div className="px-1 pt-10 text-center">
            <p className="text-base font-semibold text-gray-800">
              저장한 즐겨찾기가 없어요
            </p>
            <p className="mt-1 text-sm text-balance text-gray-500">
              자주 사는 묶음을 저장하면 한 번에 불러올 수 있어요
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {favorites.map(favorite => (
              <li
                key={favorite.id}
                className={`flex items-center gap-1 p-2 ${SURFACE}`}
              >
                <button
                  type="button"
                  onClick={() => onLoadFavorite(favorite.id)}
                  className="min-h-11 min-w-0 flex-1 rounded-xl px-2 py-1 text-left transition-colors hover:bg-[#F4F4F8]"
                >
                  <span className="block text-sm font-semibold text-gray-800">
                    {favorite.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    {favorite.items.length}개 항목
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFavorites(prev =>
                      prev.filter(fav => fav.id !== favorite.id),
                    );
                    toast(`'${favorite.name}' 즐겨찾기를 지웠어요`);
                  }}
                  aria-label={`${favorite.name} 즐겨찾기 지우기`}
                  className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                >
                  <XIcon size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ScrollTopButton target={headerRef} />
      {/* 선반 보기: 산 식재료마다 자리를 정해 넣는다. 넣은 것만 리스트에서 뺀다 */}
      {shelfSettings && (
        <PhotoAddSheet
          file={null}
          initial={placing}
          placeCounts={shelfSettings.counts}
          items={fridgeItems}
          onClose={() => setPlacing(null)}
          onAdded={(_count, _categories, savedIds = []) => {
            const saved = new Set(savedIds);
            const purchased = shoppingList.filter(i => saved.has(String(i.id)));
            if (purchased.length > 0) {
              void finishPurchase(purchased, purchased.length);
            }
            // 다 넣었으면 닫고, 남은 것이 있으면 시트에서 다시 시도하게 둔다
            setPlacing(prev =>
              prev && prev.some(p => !saved.has(p.id)) ? prev : null,
            );
          }}
        />
      )}
      <ActionToast
        isVisible={showToast}
        message={toastMessage}
        actionLabel={undoAction ? '되돌리기' : undefined}
        onAction={() => {
          undoAction?.();
          clearTimeout(toastTimerRef.current);
          setShowToast(false);
        }}
      />
    </div>
  );
};

export default GroceryListPage;
