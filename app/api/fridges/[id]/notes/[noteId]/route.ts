// app/api/fridges/[id]/notes/[noteId]/route.ts
// 알림장 글 하나: 고치기(쓴 사람만)와 지우기(가족 누구나). 지우면 댓글도 함께 지워진다 (2026-11-30)

import { NextResponse } from 'next/server';
import { invalidRequest, notFound } from '@/app/api/items/guard';
import { deleteNote, updateNoteText } from '@/app/lib/notes/store';
import { UpdateNoteSchema } from '@/app/lib/schemas/notes';
import { boardGuard, idOf } from '../guard';

type Params = { params: Promise<{ id: string; noteId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { response, userId, fridgeId } = await boardGuard(params);
  if (response) return response;
  const noteId = idOf((await params).noteId);
  if (!noteId) return notFound();
  const parsed = UpdateNoteSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);
  const result = await updateNoteText(
    fridgeId,
    noteId,
    userId,
    parsed.data.text,
  );
  if (result === 'not_found') return notFound();
  if (result === 'not_author') {
    return NextResponse.json({ error: 'not_author' }, { status: 403 });
  }
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { response, fridgeId } = await boardGuard(params);
  if (response) return response;
  const noteId = idOf((await params).noteId);
  if (!noteId) return notFound();
  return (await deleteNote(fridgeId, noteId))
    ? new NextResponse(null, { status: 204 })
    : notFound();
}
