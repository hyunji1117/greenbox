// app/api/recipes/[id]/image/[slot]/route.ts
// 레시피 그림. slot 0은 완성 사진, 1부터 단계 그림
// 저장된 그림이 있으면 바로 돌려준다. 없으면 완성 사진과 단계 그림을 한 장에 그려 잘라 모두 저장한다 (0016)
// 보통은 레시피를 만들 때 이미 그리기 시작했다(today POST). 상세를 열면 모든 칸이 한꺼번에 요청되고, 그리는 중이면 기다린다

import { NextResponse } from 'next/server';
import { notFound, requireUser } from '@/app/api/items/guard';
import { ensureSheet, waitForImage } from '@/app/lib/recipes/drawSheet';
import { getRecipe, getRecipeImage } from '@/app/lib/recipes/store';
import { isRecipeAvailable } from '@/app/lib/recipes/today';
import { RecipeImageSlotSchema } from '@/app/lib/schemas/recipe';

const ID = /^\d{1,18}$/;

function imageResponse(mime: string, content: Buffer) {
  return new NextResponse(new Uint8Array(content), {
    headers: {
      'Content-Type': mime,
      // 같은 레시피 그림은 바뀌지 않는다. 로그인 사용자 화면이라 공용 캐시에는 두지 않는다
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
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
