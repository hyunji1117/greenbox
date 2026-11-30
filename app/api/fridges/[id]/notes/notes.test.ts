// @vitest-environment node
// app/api/fridges/[id]/notes/notes.test.ts
// 알림장 글과 댓글 API: 고치기는 쓴 사람만(403), 지우기는 가족 누구나, 새 댓글은 가족에게 알린다

import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  guard: vi.fn(),
  updateNoteText: vi.fn(),
  deleteNote: vi.fn(),
  addComment: vi.fn(),
  notifyBoard: vi.fn(),
}));
vi.mock('./guard', () => ({
  boardGuard: m.guard,
  idOf: (value: string) => (/^\d{1,18}$/.test(value) ? value : null),
}));
vi.mock('@/app/api/items/guard', async () => {
  const { NextResponse } = await import('next/server');
  return {
    notFound: () => NextResponse.json({ error: 'not_found' }, { status: 404 }),
    invalidRequest: () =>
      NextResponse.json({ error: 'invalid' }, { status: 400 }),
  };
});
vi.mock('./notify', () => ({ notifyBoard: m.notifyBoard }));
vi.mock('@/app/lib/notes/store', () => ({
  updateNoteText: m.updateNoteText,
  deleteNote: m.deleteNote,
  addComment: m.addComment,
}));

import { DELETE, PATCH } from './[noteId]/route';
import { POST as POST_COMMENT } from './[noteId]/comments/route';

const params = (noteId: string) => ({
  params: Promise.resolve({ id: '5', noteId }),
});
const json = (method: string, body: unknown) =>
  new Request('http://localhost/x', { method, body: JSON.stringify(body) });
const savedNote = {
  id: '1',
  text: '미트볼',
  author: { id: '7', name: '현지' },
  createdAt: new Date(),
  editedAt: null,
  comments: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  m.guard.mockResolvedValue({ userId: '8', fridgeId: '5' });
});

describe('알림장 API', () => {
  it('쓴 사람이 아니면 글을 고칠 수 없다 (403)', async () => {
    m.updateNoteText.mockResolvedValue('not_author');
    const res = await PATCH(json('PATCH', { text: '바꿈' }), params('1'));
    expect(res.status).toBe(403);
  });

  it('글은 가족 누구나 지운다', async () => {
    m.deleteNote.mockResolvedValue(true);
    const res = await DELETE(new Request('http://localhost/x'), params('1'));
    expect(res.status).toBe(204);
    expect(m.deleteNote).toHaveBeenCalledWith('5', '1');
  });

  it('댓글을 달면 바뀐 글을 돌려주고 가족에게 알린다', async () => {
    m.addComment.mockResolvedValue(savedNote);
    const res = await POST_COMMENT(
      json('POST', { text: ' 먹었다 ' }),
      params('1'),
    );
    expect(res.status).toBe(201);
    expect(m.addComment).toHaveBeenCalledWith('5', '1', '8', '먹었다');
    expect(m.notifyBoard).toHaveBeenCalledWith('5', '8', expect.any(Function));
    const body = m.notifyBoard.mock.calls[0][2]('엄마');
    expect(body).toBe('엄마 댓글: 먹었다 (미트볼)');
  });
});
