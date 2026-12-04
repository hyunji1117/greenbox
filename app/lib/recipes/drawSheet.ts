// app/lib/recipes/drawSheet.ts
// 레시피 그림 한 장을 그려 잘라 저장한다 (서버 전용, 0016)
// 레시피를 만들자마자 뒤에서 그리기 시작하고(today POST), 상세의 그림 요청도 같은 작업을 함께 쓴다
// 레시피마다 한 번만 그린다: 같은 서버 안은 진행 중인 작업을 나누고, 여러 서버 사이는 DB 잠금이 막는다

import { checkLimit, limitFor } from '@/app/lib/ai/limits';
import {
  generateSheetImage,
  sheetPrompt,
} from '@/app/lib/recipes/generateImage';
import { cutSheet } from '@/app/lib/recipes/sheet';
import {
  countGenerations,
  countRecipeImages,
  getRecipeImage,
  recordGeneration,
  saveRecipeImages,
  type StoredRecipe,
  withRecipeImageLock,
} from '@/app/lib/recipes/store';

// 다른 요청이 그리는 중이면 저장된 조각을 이 간격으로 다시 본다 (그림 한 장은 보통 10초, 길면 수십 초)
const WAIT_INTERVAL_MS = 500;
const WAIT_LIMIT_MS = 40_000;

export type SheetOutcome =
  | 'done'
  | 'busy'
  | 'rate_limited'
  | 'unavailable'
  | 'failed';

// 같은 서버 안에서 같은 레시피를 동시에 그리지 않게 진행 중인 작업을 함께 쓴다
const inFlight = new Map<string, Promise<SheetOutcome>>();

async function drawSheet(
  recipe: StoredRecipe,
  userId: string,
): Promise<SheetOutcome> {
  const locked = await withRecipeImageLock(recipe.id, async () => {
    // 잠금을 기다리는 사이 다른 요청이 다 그렸을 수 있다
    if ((await countRecipeImages(recipe.id)) >= 1 + recipe.steps.length) {
      return 'done' as const;
    }
    const limit = checkLimit(
      limitFor('image'),
      await countGenerations(userId, 'image'),
    );
    // 한도에 걸리면 화면은 그림 자리를 조용히 숨긴다
    if (!limit.allowed) return 'rate_limited' as const;
    // 한 장을 그림 1장으로 센다
    await recordGeneration(userId, 'image');
    const result = await generateSheetImage(
      sheetPrompt(
        recipe.title,
        recipe.ingredients.map(i => i.name),
        recipe.steps.map(s => s.text),
      ),
    );
    if (result.status === 'failed') {
      await recordGeneration(userId, 'image_failed');
    }
    if (result.status !== 'ok') return result.status;
    const pieces = await cutSheet(result.content, recipe.steps.length);
    await saveRecipeImages(recipe.id, pieces);
    return 'done' as const;
  });
  return locked.locked ? locked.value : 'busy';
}

export function ensureSheet(
  recipe: StoredRecipe,
  userId: string,
): Promise<SheetOutcome> {
  const running = inFlight.get(recipe.id);
  if (running) return running;
  const work = drawSheet(recipe, userId).finally(() =>
    inFlight.delete(recipe.id),
  );
  inFlight.set(recipe.id, work);
  return work;
}

// 다른 서버가 그리는 중이면 조각이 저장될 때까지 기다린다
export async function waitForImage(id: string, slot: number) {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, WAIT_INTERVAL_MS));
    const image = await getRecipeImage(id, slot);
    if (image) return image;
  }
  return null;
}
