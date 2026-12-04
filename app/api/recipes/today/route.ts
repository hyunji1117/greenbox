// app/api/recipes/today/route.ts
// 홈 카드의 오늘의 초간단 레시피
// GET: 곧 먹어야 할 재료와 저장된 레시피만 알려 준다 (새로 만들지 않음, 비용 없음)
// POST: 저장된 레시피가 없으면 새로 만든다 (사람마다 하루, 한 달 횟수 제한)
// 레시피를 돌려준 뒤 그림을 뒤에서 그리기 시작해, 상세를 열 때 그림이 준비되어 있게 한다 (0016)
// 새로 만들 수 없으면(한도, AI 회사 장애) "한도 초과" 같은 말 없이, 곧 먹어야 할 재료가 겹치는 저장된 레시피를 보여 준다 (0017)

import { after, NextResponse } from 'next/server';
import {
  invalidRequest,
  notFound,
  requireFridgeMember,
  requireUser,
} from '@/app/api/items/guard';
import { checkLimit, limitFor, remainingNotice } from '@/app/lib/ai/limits';
import type { ItemJson } from '@/app/lib/items/store';
import { listItems } from '@/app/lib/items/store';
import { ensureSheet } from '@/app/lib/recipes/drawSheet';
import { generateRecipe } from '@/app/lib/recipes/generateRecipe';
import {
  countGenerations,
  findRecipeByKey,
  findRecipeSharingIngredient,
  recordGeneration,
  saveRecipe,
  type StoredRecipe,
} from '@/app/lib/recipes/store';
import {
  CACHE_VERSION,
  isRecipeAvailable,
  pickIngredients,
  recipeCacheKey,
  toRecipeJson,
} from '@/app/lib/recipes/today';
import {
  TodayRecipeQuerySchema,
  TodayRecipeRequestSchema,
} from '@/app/lib/schemas/recipe';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

// 응답을 보낸 뒤 그림을 그린다. 이미 다 그렸으면 아무것도 하지 않고, 그림 한도와 잠금은 그림 요청과 같다
function drawSheetLater(recipe: StoredRecipe, userId: string) {
  after(() =>
    ensureSheet(recipe, userId).catch(error => {
      console.error('[recipes] 레시피 그림을 미리 그리지 못함', error);
    }),
  );
}

async function load(userId: string, fridgeId: string) {
  const items = await listItems(fridgeId, userId);
  const { soon, otherNames } = pickIngredients(items);
  const fridgeNames = items.filter(i => !i.finished).map(i => i.name);
  return { soon, otherNames, fridgeNames };
}

// 새로 만들 수 없을 때: 재료가 겹치는 저장된 레시피, 없으면 화면이 부드러운 안내를 보이게 이유만 돌려준다
// 429(한도)는 하루인지 한 달인지, 503은 AI 회사 장애나 결제 한도
async function fallback(
  reason: 'day' | 'month' | 'paused',
  soon: ItemJson[],
  fridgeNames: string[],
) {
  const similar = await findRecipeSharingIngredient(
    CACHE_VERSION,
    soon.map(i => i.name),
  );
  if (similar) {
    return NextResponse.json(toRecipeJson(similar, fridgeNames, soon), {
      headers: NO_STORE,
    });
  }
  return reason === 'paused'
    ? NextResponse.json({ error: 'paused' }, { status: 503 })
    : NextResponse.json({ error: 'limited', period: reason }, { status: 429 });
}

export async function GET(request: Request) {
  const { userId, response } = await requireUser();
  if (response) return response;
  const parsed = TodayRecipeQuerySchema.safeParse({
    fridgeId: new URL(request.url).searchParams.get('fridgeId'),
  });
  if (!parsed.success) return notFound();
  const member = await requireFridgeMember(userId, parsed.data.fridgeId);
  if (member.response) return member.response;

  if (!isRecipeAvailable(userId)) {
    return NextResponse.json({ available: false }, { headers: NO_STORE });
  }
  const { soon, fridgeNames } = await load(userId, parsed.data.fridgeId);
  const soonNames = soon.map(i => i.name);
  const stored =
    soonNames.length > 0
      ? await findRecipeByKey(recipeCacheKey(soonNames))
      : null;
  const usage = await countGenerations(userId, 'recipe');
  return NextResponse.json(
    {
      available: true,
      soonNames,
      recipe: stored ? toRecipeJson(stored, fridgeNames, soon) : null,
      remaining: remainingNotice(limitFor('recipe'), usage),
    },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const { userId, response } = await requireUser();
  if (response) return response;
  const parsed = TodayRecipeRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);
  const member = await requireFridgeMember(userId, parsed.data.fridgeId);
  if (member.response) return member.response;
  if (!isRecipeAvailable(userId)) return notFound();

  const { soon, otherNames, fridgeNames } = await load(
    userId,
    parsed.data.fridgeId,
  );
  const soonNames = soon.map(i => i.name);
  if (soonNames.length === 0) {
    return NextResponse.json({ error: 'nothing_soon' }, { status: 409 });
  }
  const key = recipeCacheKey(soonNames);
  const stored = await findRecipeByKey(key);
  if (stored) {
    drawSheetLater(stored, userId);
    return NextResponse.json(toRecipeJson(stored, fridgeNames, soon), {
      headers: NO_STORE,
    });
  }

  const limit = checkLimit(
    limitFor('recipe'),
    await countGenerations(userId, 'recipe'),
  );
  if (!limit.allowed) return fallback(limit.period, soon, fridgeNames);
  await recordGeneration(userId, 'recipe');
  const result = await generateRecipe(soonNames, otherNames);
  if (result.status !== 'ok') {
    // 키가 없어 꺼져 있는 것(unavailable)은 실패로 세지 않는다
    if (result.status === 'failed') {
      await recordGeneration(userId, 'recipe_failed');
    }
    return fallback('paused', soon, fridgeNames);
  }
  const saved = await saveRecipe(key, result.recipe);
  drawSheetLater(saved, userId);
  return NextResponse.json(toRecipeJson(saved, fridgeNames, soon), {
    status: 201,
    headers: NO_STORE,
  });
}
