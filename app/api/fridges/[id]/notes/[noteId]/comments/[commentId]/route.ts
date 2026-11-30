// app/api/fridges/[id]/notes/[noteId]/comments/[commentId]/route.ts
// 알림장 댓글 하나: 고치기(쓴 사람만)와 지우기(가족 누구나). 바뀐 뒤의 글 전체를 돌려준다

import { NextResponse } from 'next/server';
import { invalidRequest, notFound } from '@/app/api/items/guard';
import { deleteComment, updateCommentText } from '@/app/lib/notes/store';
import { UpdateCommentSchema } from '@/app/lib/schemas/notes';
import { boardGuard, idOf } from '../../../guard';

type Params = {
  params: Promise<{ id: string; noteId: string; commentId: string }>;
};

const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function PATCH(request: Request, { params }: Params) {
  const { response, userId, fridgeId } = await boardGuard(params);
  if (response) return response;
  const { noteId: rawNote, commentId: rawComment } = await params;
  const noteId = idOf(rawNote);
  const commentId = idOf(rawComment);
  if (!noteId || !commentId) return notFound();
  const parsed = UpdateCommentSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);
  const result = await updateCommentText(
    fridgeId,
    noteId,
    commentId,
    userId,
    parsed.data.text,
  );
  if (result === 'not_found') return notFound();
  if (result === 'not_author') {
    return NextResponse.json({ error: 'not_author' }, { status: 403 });
  }
  return NextResponse.json(result, { headers: NO_STORE });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { response, fridgeId } = await boardGuard(params);
  if (response) return response;
  const { noteId: rawNote, commentId: rawComment } = await params;
  const noteId = idOf(rawNote);
  const commentId = idOf(rawComment);
  if (!noteId || !commentId) return notFound();
  const note = await deleteComment(fridgeId, noteId, commentId);
  return note ? NextResponse.json(note, { headers: NO_STORE }) : notFound();
}
