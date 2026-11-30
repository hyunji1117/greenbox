// app/api/fridges/[id]/notes/route.ts
// 가족 게시판(알림장): 글 목록과 새 글. 구성원만 쓸 수 있고, 선반 보기 베타가 켜진 냉장고에서만 연다
// 새 글은 다른 가족에게 알린다 (알림을 끈 사람 빼고, 같은 냉장고에서 5분 안에 이어 쓴 글과 댓글은 한 번만)

import { NextResponse } from 'next/server';
import { invalidRequest } from '@/app/api/items/guard';
import { createNote, listNotes } from '@/app/lib/notes/store';
import { CreateNoteSchema } from '@/app/lib/schemas/notes';
import { boardGuard } from './guard';
import { notifyBoard } from './notify';

const NO_STORE = { 'Cache-Control': 'private, no-store' };
type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { response, fridgeId } = await boardGuard(params);
  if (response) return response;
  return NextResponse.json(await listNotes(fridgeId), { headers: NO_STORE });
}

export async function POST(request: Request, { params }: Params) {
  const { response, userId, fridgeId } = await boardGuard(params);
  if (response) return response;
  const parsed = CreateNoteSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return invalidRequest(parsed.error);

  const note = await createNote(fridgeId, userId, parsed.data.text);
  if (note === 'full') {
    return NextResponse.json({ error: 'board_full' }, { status: 409 });
  }
  await notifyBoard(fridgeId, userId, name => `${name}: ${note.text}`);
  return NextResponse.json(note, { status: 201, headers: NO_STORE });
}
