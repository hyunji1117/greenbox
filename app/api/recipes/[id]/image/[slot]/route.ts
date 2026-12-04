// app/api/recipes/[id]/image/[slot]/route.ts
// 레시피 그림. slot 0은 완성 사진, 1부터 단계 그림
// 저장된 그림이 있으면 바로 돌려준다. 없으면 완성 사진과 단계 그림을 한 장에 그려 잘라 모두 저장한다 (0016)
// 단계 그림은 화면에서 스크롤로 닿을 때 한꺼번에 요청되므로, 레시피마다 한 번만 만들고 나머지는 기다린다

import { NextResponse } from 'next/server';
import { notFound, requireUser } from '@/app/api/items/guard';
import { checkLimit, limitFor } from '@/app/lib/ai/limits';
import {
  generateSheetImage,
  sheetPrompt,
} from '@/app/lib/recipes/generateImage';
import { cutSheet } from '@/app/lib/recipes/sheet';
import {
  countGenerations,
  countRecipeImages,
  getRecipe,
  getRecipeImage,
  recordGeneration,
  saveRecipeImages,
  type StoredRecipe,
  withRecipeImageLock,
} from '@/app/lib/recipes/store';
import { isRecipeAvailable } from '@/app/lib/recipes/today';
import { RecipeImageSlotSchema } from '@/app/lib/schemas/recipe';

const ID = /^\d{1,18}$/;

// 다른 요청이 그리는 중이면 저장된 조각을 이 간격으로 다시 본다 (그림 한 장은 보통 10초, 길면 수십 초)
const WAIT_INTERVAL_MS = 1_500;
const WAIT_LIMIT_MS = 40_000;

type SheetOutcome = 'done' | 'busy' | 'rate_limited' | 'unavailable' | 'failed';

// 같은 서버 안에서 같은 레시피를 동시에 그리지 않게 진행 중인 작업을 함께 쓴다
// (서버가 여러 대면 DB 잠금이 막는다)
const inFlight = new Map<string, Promise<SheetOutcome>>();

function imageResponse(mime: string, content: Buffer) {
  return new NextResponse(new Uint8Array(content), {
    headers: {
      'Content-Type': mime,
      // 같은 레시피 그림은 바뀌지 않는다. 로그인 사용자 화면이라 공용 캐시에는 두지 않는다
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}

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

function ensureSheet(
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
async function waitForImage(id: string, slot: number) {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, WAIT_INTERVAL_MS));
    const image = await getRecipeImage(id, slot);
    if (image) return image;
  }
  return null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; slot: string }> },
) {
  // <img>로 불러와 버전을 붙일 수 없어 버전은 확인하지 않는다
  const { userId, response } = await requireUser({ allowAnyVersion: true });
  if (response) return response;
  const { id, slot: rawSlot } = await params;
  const slot = RecipeImageSlotSchema.safeParse(rawSlot);
  if (!ID.test(id) || !slot.success) return notFound();

  const existing = await getRecipeImage(id, slot.data);
  if (existing) return imageResponse(existing.mime, existing.content);

  if (!isRecipeAvailable(userId)) return notFound();
  const recipe = await getRecipe(id);
  if (!recipe) return notFound();
  if (slot.data > recipe.steps.length) return notFound();

  const outcome = await ensureSheet(recipe, userId);
  if (outcome === 'rate_limited') {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  if (outcome === 'unavailable') {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
  if (outcome === 'failed') {
    return NextResponse.json({ error: 'image_failed' }, { status: 502 });
  }
  const image =
    outcome === 'busy'
      ? await waitForImage(id, slot.data)
      : await getRecipeImage(id, slot.data);
  if (!image) {
    return NextResponse.json({ error: 'image_pending' }, { status: 503 });
  }
  return imageResponse(image.mime, image.content);
}
