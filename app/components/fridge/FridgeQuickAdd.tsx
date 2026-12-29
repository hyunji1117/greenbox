// app/components/fridge/FridgeQuickAdd.tsx
// 집에 이미 있는 품목을 이름만으로 등록한다. 유통기한과 수량은 추가한 뒤 카드에서 정한다
// 새로 사는 품목은 구매 기록이 남도록 냉장고에 바로 넣지 않고 장보기 리스트로 보낸다
// 카메라로 찍으면 사진 속 식재료를 찾아 골라서 한 번에 등록한다
// 입력창 오른쪽 + 를 누르면 카메라와 음성이 펼쳐진다 (장보기에서 말로 찾는 습관이 들어 등록에서도 찾게 됨)
// 말한 이름은 입력창에 넣고, 확인한 뒤 + 로 등록한다 (잘못 알아들은 이름이 바로 들어가지 않게)
// 선반 보기에서 자리가 정해지지 않은 곳(선반 없는 목록 등)에서 넣으면, 저장하기 전에 "오이! 어디에 넣을까요?"를 묻는다

import React, { useRef, useState } from 'react';
import { PlusIcon, ShoppingBasket } from 'lucide-react';
import InputAddActions from '@/app/components/common/InputAddActions';
import PhotoAddSheet from '@/app/components/fridge/PhotoAddSheet';
import { usePhotoConsent } from '@/app/components/fridge/PhotoConsentSheet';
import KeyboardMicHint from '@/app/components/common/KeyboardMicHint';
import type { SpokenItem } from '@/app/lib/schemas/transcribe';
import { useKeyboardMic } from '@/app/lib/speech/keyboardMic';
import { toSearchText } from '@/app/lib/speech/useSpeechInput';
import { useVoiceFoodName } from '@/app/lib/speech/useVoiceFoodName';
import VoiceCheckNotice from '@/app/components/common/VoiceCheckNotice';
import PlaceSheet from '@/app/components/fridge/shelves/PlaceSheet';
import type { ShelfCounts } from '@/app/lib/shelves/rules';
import { shelfPlaceName } from '@/app/lib/shelves/recommend';
import { useCreateItem, useUpdateItem } from '@/app/lib/items/useItems';
import { withObjectParticle } from '@/app/lib/user/displayName';
import { shelfTourItemAdded } from '@/app/lib/shelves/shelfTour';
import { ApiError } from '@/app/lib/api/apiFetch';
import {
  addedPlaceMessage,
  categoryToShow,
  placeLabel,
} from '@/app/lib/items/addedPlace';
import {
  getHomeSuggestions,
  getRebuySuggestions,
} from '@/app/lib/items/suggestions';
import {
  ITEM_NAME_MAX,
  type Category,
  type Item,
} from '@/app/lib/schemas/item';

interface FridgeQuickAddProps {
  category: Category;
  items: Item[];
  // 빈 칸에서는 누르기 전에도 추천을 보여 준다
  alwaysShowSuggestions?: boolean;
  onAdded?: (itemId: string) => void;
  onRebuy?: (name: string) => void;
  // 넣은 곳을 알릴 때 쓰는 지금 냉장고 이름 ("기흥 냉장고 냉동실에 넣었어요")
  fridgeName?: string;
  // 사진으로 넣은 품목이 모두 다른 칸에 들어가면 그 칸을 보여 주고 문구를 띄운다
  // (칸이 바뀌면 이 입력 영역이 다시 그려지므로 문구는 보드가 띄운다)
  onShowCategory?: (category: Category, message: string) => void;
  // 선반 보기 베타에서 선반을 열고 넣으면 그 선반에 바로 놓는다
  shelf?: number;
  // 선반 보기에서 선반을 정하지 않고 넣을 때 자리를 묻기 위한 칸별 선반 수. 없으면 묻지 않는다 (목록 보기)
  placeCounts?: ShelfCounts;
}

// 눌러도 입력창의 포커스를 유지해서 모바일 키보드가 닫히지 않게 한다
const keepInputFocus = (e: React.MouseEvent) => e.preventDefault();

// 유통기한을 넣지 않고 등록하면 서버가 권장 보관 기간으로 채운다 (app/lib/items/storageGuide.ts)
export const EXPIRY_FILLED_NOTICE =
  '유통기한은 권장 기간으로 채웠어요. 다르면 바꿔 주세요';

type Amount = Omit<SpokenItem, 'name'>;

const FridgeQuickAdd: React.FC<FridgeQuickAddProps> = ({
  category,
  items,
  alwaysShowSuggestions = false,
  onAdded,
  onRebuy,
  fridgeName,
  onShowCategory,
  shelf,
  placeCounts,
}) => {
  const createItem = useCreateItem('fridge_quick_add');
  // 같은 이름이 이미 있어 "그 ○○이에요"를 골랐을 때 (앱이 넣어 둔 것이면 그 자리로 확정)
  const confirmExisting = useUpdateItem();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [notice, setNotice] = useState('');
  // 말한 이름은 다 들은 뒤 식재료 이름인지 확인하고 넣는다 (말하는 도중 글자나 잘못 들은 말이 등록되지 않게)
  // 자리를 묻는 중인 식재료. 시트를 닫으면 아무것도 저장하지 않는다
  const [placing, setPlacing] = useState<{
    name: string;
    // 말로 넣을 때 말한 수량과 단위
    amount?: Amount;
    onSuccess?: () => void;
    // 말로 넣는 중이면 시트도 말로 묻는다
    voice?: boolean;
  } | null>(null);
  // 선반 보기에서 자리가 정해지지 않았으면, 말한 이름은 입력창을 거치지 않고 바로 자리를 말로 묻는다
  const voice = useVoiceFoodName({
    knownNames: items.map(item => item.name),
    acceptsKnown: Boolean(placeCounts) && shelf === undefined,
    onAccept: ({ name: spoken, ...amount }, close) => {
      if (placeCounts && shelf === undefined) {
        createItem.reset();
        setPlacing({ name: spoken, amount, voice: true });
        close();
        return;
      }
      // 입력창을 거치지 않고 큰 창에서 바로 넣는다
      create(spoken, shelf, close, amount);
    },
  });
  const speech = voice.speech;
  const keyboardMic = useKeyboardMic(inputRef);
  const cameraRef = useRef<HTMLInputElement>(null);
  // 처음 한 번은 사진을 AI로 보낸다고 알리고 동의를 받은 뒤 카메라를 연다 (다시 찍기도 같은 길)
  const photoConsent = usePhotoConsent(() => {
    setNotice('');
    cameraRef.current?.click();
  });
  const openCamera = photoConsent.request;
  // 키보드 받아쓰기는 끝에 마침표를 붙이기도 해서 떼고 넣는다
  const trimmedName = speech.usesKeyboard ? toSearchText(name) : name.trim();
  const homeSuggestions = getHomeSuggestions(items, category, name);
  const rebuySuggestions = getRebuySuggestions(items, category, name);
  const isExpanded =
    (alwaysShowSuggestions || isFocused) &&
    homeSuggestions.length + rebuySuggestions.length > 0;

  const create = (
    itemName: string,
    targetShelf: number | undefined,
    onSuccess?: () => void,
    amount: Amount = { quantity: 1 },
  ) => {
    if (createItem.isPending) return;
    createItem.mutate(
      { name: itemName, category, ...amount, shelf: targetShelf },
      {
        onSuccess: item => {
          onSuccess?.();
          onAdded?.(item.id);
          setPlacing(null);
          // 선반 둘러보기 2장("식재료 추가해요")에서 기다리던 중이면 다음 장으로
          shelfTourItemAdded();
          const where =
            targetShelf && placeCounts
              ? shelfPlaceName(category, targetShelf, placeCounts[category])
              : `${placeLabel(fridgeName, category)}${targetShelf ? ` ${targetShelf}번 선반` : ''}`;
          // 넣은 곳과, 서버가 권장 보관 기간으로 유통기한을 채웠다는 것을 함께 알린다 (참고값이라 고칠 수 있다고 안내)
          setNotice(`${where}에 넣었어요. ${EXPIRY_FILLED_NOTICE}`);
        },
      },
    );
  };

  const add = (itemName: string, onSuccess?: () => void) => {
    if (createItem.isPending) return;
    if (placeCounts && shelf === undefined) {
      createItem.reset();
      setPlacing({ name: itemName, onSuccess });
      return;
    }
    create(itemName, shelf, onSuccess);
  };
  const createErrorText =
    createItem.error instanceof ApiError &&
    (createItem.error.body as { error?: string } | null)?.error === 'shelf_full'
      ? '이 선반은 더 넣을 자리가 없어요. 다른 선반에 넣어 주세요.'
      : createItem.error instanceof ApiError &&
          (createItem.error.body as { error?: string } | null)?.error ===
            'shelf_required'
        ? // 가족이 방금 선반 보기를 켜서 서버가 자리를 요구할 때
          '선반 보기로 바뀌었어요. 새로고침한 뒤 자리를 골라 넣어 주세요.'
        : '추가하지 못했어요. 다시 시도해 주세요.';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // 실패하면 입력한 내용을 지우지 않아 다시 보낼 수 있다
    if (trimmedName) {
      add(trimmedName, () => {
        setName('');
        inputRef.current?.focus();
      });
    }
  };

  return (
    <div
      onFocus={() => setIsFocused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsFocused(false);
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex h-12 items-center gap-1 rounded-2xl bg-white pr-1 pl-4 shadow-[0_4px_20px_rgba(75,47,140,0.07)] ring-1 ring-black/5 transition-shadow duration-200 focus-within:shadow-[0_0_0_4px_rgba(107,70,193,0.12)] focus-within:ring-[#A794D6]"
      >
        {/* iOS Safari는 16px 미만 입력창을 누르면 화면을 확대하므로 text-base를 유지한다 */}
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={e => {
            setName(e.target.value);
            keyboardMic.close();
          }}
          onBlur={keyboardMic.close}
          aria-label="추가할 식재료 이름"
          placeholder="식재료 직접 추가"
          maxLength={ITEM_NAME_MAX}
          enterKeyHint="done"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-gray-800 placeholder:text-gray-400 focus:outline-none"
        />
        <InputAddActions
          // 말하는 동안에는 추가가 등록이 되지 않게 한다
          canSubmit={Boolean(trimmedName) && !speech.isListening}
          isSubmitting={createItem.isPending}
          submitLabel="식재료 추가"
          onCamera={openCamera}
          speech={{
            ...speech,
            start: () => {
              createItem.reset();
              speech.start();
            },
          }}
          onKeyboardMic={keyboardMic.open}
          keepFocus={keepInputFocus}
        />
      </form>
      {/* 휴대폰에서는 뒤쪽 카메라를 바로 열고, PC에서는 사진 파일을 고른다 */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={e => {
          const file = e.target.files?.[0] ?? null;
          // 같은 사진을 다시 골라도 변경으로 잡히도록 비운다
          e.target.value = '';
          if (file) setPhoto(file);
        }}
      />
      <KeyboardMicHint
        isShown={keyboardMic.isHinting}
        onClose={keyboardMic.close}
      />
      <VoiceCheckNotice
        isListening={speech.isListening}
        isTranscribing={speech.isTranscribing}
        heard={voice.heard}
        check={voice.check}
        error={speech.error}
        onStop={speech.stop}
        onCancel={() => {
          // 넣기에 실패한 뒤 닫으면 그 오류를 입력창 아래에 다시 띄우지 않는다
          if (createItem.isError) createItem.reset();
          speech.cancel();
        }}
        onRetry={() => {
          createItem.reset();
          speech.start();
        }}
        isAdding={createItem.isPending}
        addError={createItem.isError ? createErrorText : undefined}
        onAccept={voice.accept}
        listeningHint="등록할 식재료 이름을 말해 주세요"
      />
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
          isExpanded
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden" inert={!isExpanded}>
          {homeSuggestions.length > 0 && (
            <div className="pt-3">
              <p className="mb-1.5 text-xs font-medium text-gray-500">
                집에 있다면 눌러서 등록
              </p>
              <div className="flex flex-wrap gap-2">
                {homeSuggestions.map(suggestion => (
                  <button
                    key={suggestion}
                    type="button"
                    onMouseDown={keepInputFocus}
                    onClick={() => add(suggestion, () => setName(''))}
                    disabled={createItem.isPending}
                    className="flex h-10 items-center gap-1 rounded-full bg-[#F1EDFA] px-3 text-sm font-medium text-[#553C9A] transition-colors hover:bg-[#E6DFF7] disabled:opacity-50"
                  >
                    <PlusIcon size={14} />
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          {rebuySuggestions.length > 0 && (
            <div className="pt-3">
              <p className="mb-1.5 text-xs font-medium text-gray-500">
                다시 살까요? 리스트에 담아요
              </p>
              <div className="flex flex-wrap gap-2">
                {rebuySuggestions.map(suggestion => (
                  <button
                    key={suggestion}
                    type="button"
                    onMouseDown={keepInputFocus}
                    onClick={() => {
                      onRebuy?.(suggestion);
                      setName('');
                    }}
                    className="flex h-10 items-center gap-1 rounded-full bg-white px-3 text-sm font-medium text-gray-700 ring-1 ring-black/10 transition-colors hover:bg-[#F4F4F8]"
                  >
                    <ShoppingBasket size={14} />
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {photoConsent.sheet}
      <PhotoAddSheet
        file={photo}
        onClose={() => setPhoto(null)}
        onRetake={openCamera}
        // 선반 보기면 줄마다 추천 자리를 채우고 바꿀 수 있게 한다
        placeCounts={placeCounts}
        items={items}
        onAdded={(count, categories = []) => {
          setPhoto(null);
          // 사진은 AI가 품목마다 칸을 정하므로 지금 보는 칸과 다를 수 있다. 넣은 곳을 알리고, 모두 다른 칸이면 그 칸을 보여 준다
          const message = `${
            categories.length > 0
              ? addedPlaceMessage(fridgeName, categories)
              : `사진에서 찾은 식재료 ${count}개를 넣었어요`
          }. ${EXPIRY_FILLED_NOTICE}`;
          const target = categoryToShow(category, categories);
          if (target && onShowCategory) {
            onShowCategory(target, message);
            return;
          }
          setNotice(message);
        }}
      />
      {notice && (
        <p role="status" className="mt-2 text-center text-xs text-[#553C9A]">
          {notice}
        </p>
      )}
      {createItem.isError && placing === null && !voice.check && (
        <p role="alert" className="mt-2 text-center text-xs text-red-500">
          {createErrorText}
        </p>
      )}
      {placeCounts && (
        <PlaceSheet
          name={placing?.name ?? null}
          category={category}
          counts={placeCounts}
          items={items}
          isPending={createItem.isPending}
          error={createItem.isError ? createErrorText : undefined}
          onPlace={target =>
            create(
              placing?.name ?? '',
              target,
              placing?.onSuccess,
              placing?.amount,
            )
          }
          onClose={() => {
            // 시트 안에서 넣기에 실패한 뒤 닫으면 그 오류를 입력창 아래에 다시 띄우지 않는다 (사용자가 넣기를 그만둔 것)
            createItem.reset();
            setPlacing(null);
          }}
          voice={placing?.voice}
          onUseExisting={existing => {
            const finishUse = () => {
              placing?.onSuccess?.();
              setPlacing(null);
              const where =
                existing.shelf !== null && placeCounts
                  ? ` (${shelfPlaceName(existing.category, existing.shelf, placeCounts[existing.category])})`
                  : '';
              setNotice(
                `냉장고에 있던 ${withObjectParticle(existing.name)} 확인했어요${where}`,
              );
            };
            if (existing.autoPlaced && existing.shelf !== null) {
              const shelfOfExisting = existing.shelf;
              confirmExisting
                .mutateAsync({
                  id: existing.id,
                  updates: { shelf: shelfOfExisting },
                })
                .then(finishUse)
                .catch(() => {});
              return;
            }
            finishUse();
          }}
        />
      )}
    </div>
  );
};

export default FridgeQuickAdd;
