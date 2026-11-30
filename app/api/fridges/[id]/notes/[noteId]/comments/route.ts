// app/api/fridges/[id]/notes/[noteId]/comments/route.ts
// 알림장 댓글 달기 (2026-11-30). 가족 누구나 달고, 쓴 사람을 뺀 가족에게 알린다
// 답할 곳이 없어 새 글로 답하던 것을 글 아래 댓글로 모은다. 달고 난 글 전체를 돌려준다

import { NextResponse } from 'next/server';
import { invalidRequest, notFound } from '@/app/api/items/guard';
import { addComment } from '@/app/lib/notes/store';
import { CreateCommentSchema } from '@/app/lib/schemas/notes';
import { boardGuard, idOf } from '../../guard';
import { notifyBoard } from '../../notify';

type Params = { params: Promise<{ id: string; noteId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { response, userId, fridgeId } = await boardGuard(params);
  if (response) return response;
  const noteId = idOf((await params).noteId);
  if (!noteId) return notFound();
  const parsed = CreateCommentSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);

  const result = await addComment(fridgeId, noteId, userId, parsed.data.text);
  if (result === 'not_found') return notFound();
  if (result === 'full') {
    return NextResponse.json({ error: 'comments_full' }, { status: 409 });
  }
  await notifyBoard(
    fridgeId,
    userId,
    name => `${name} 댓글: ${parsed.data.text} (${result.text})`,
  );
  return NextResponse.json(result, {
    status: 201,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
