// app/components/fridge/shelves/DoorNotes.test.tsx

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Note } from '@/app/lib/schemas/notes';

const m = vi.hoisted(() => ({
  create: vi.fn(),
  editNote: vi.fn(),
  removeNote: vi.fn(),
  addComment: vi.fn(),
  editComment: vi.fn(),
  removeComment: vi.fn(),
  notes: { list: [] as Note[] },
}));

vi.mock('@/app/lib/analytics/gtag', () => ({ track: vi.fn() }));
vi.mock('@/app/lib/fridges/useCurrentFridge', () => ({
  useCurrentFridge: () => ({ data: { myUserId: '7' } }),
}));
vi.mock('@/app/lib/notes/useNotes', () => {
  const hook = (mutate: unknown) => () => ({
    mutate,
    isPending: false,
    isError: false,
  });
  return {
    useNotes: () => ({ data: m.notes.list }),
    useCreateNote: hook(m.create),
    useEditNote: hook(m.editNote),
    useDeleteNote: hook(m.removeNote),
    useAddComment: hook(m.addComment),
    useEditComment: hook(m.editComment),
    useDeleteComment: hook(m.removeComment),
  };
});

import DoorNotes, { noteTime, recentActivity } from './DoorNotes';

const note = (
  id: string,
  authorId = '7',
  comments: Note['comments'] = [],
): Note => ({
  id,
  text: `글 ${id}`,
  author: { id: authorId, name: authorId === '7' ? '현지' : '엄마' },
  createdAt: new Date(),
  editedAt: null,
  comments,
});

const reply = (id: string, authorId: string, text: string) => ({
  id,
  text,
  author: { id: authorId, name: authorId === '7' ? '현지' : '엄마' },
  createdAt: new Date(),
  editedAt: null,
});

const openBoard = () =>
  fireEvent.click(screen.getByRole('button', { name: /알림장 열기/ }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DoorNotes (글과 댓글)', () => {
  it('문 위 보드에는 체크박스 없이 글과 댓글 수를 작게 적고, 누르면 큰 보드가 뜬다', () => {
    m.notes.list = [
      note('1', '8', [reply('11', '8', '먹었다')]),
      ...Array.from({ length: 5 }, (_, i) => note(String(i + 2))),
    ];
    render(<DoorNotes />);
    // 엄마(다른 가족)가 쓴 글 1개와 댓글 1개가 새로 들어왔다
    const board = screen.getByRole('button', {
      name: '알림장 열기, 새 글과 댓글 2개',
    });
    expect(board.textContent).toContain('글 1');
    expect(board.textContent).toContain('+1');
    expect(board.querySelector('[aria-pressed]')).toBeNull();

    fireEvent.click(board);
    const list = screen.getByRole('list', { name: '게시판 기록' });
    expect(list.querySelectorAll(':scope > li')).toHaveLength(6);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: '알림장 닫기' }),
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('글마다 댓글을 달 수 있다 (새 글 대신 답하기)', () => {
    m.notes.list = [note('1', '8')];
    render(<DoorNotes />);
    openBoard();
    fireEvent.click(screen.getByRole('button', { name: '댓글 달기' }));
    fireEvent.change(screen.getByLabelText('댓글 내용'), {
      target: { value: '  먹었다 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: '등록' }));
    expect(m.addComment).toHaveBeenCalledWith(
      { noteId: '1', text: '먹었다' },
      expect.anything(),
    );
  });

  it('고치기는 내가 쓴 글에만 있고, 지우기는 가족 누구나 한 번 더 눌러야 지워진다', () => {
    m.notes.list = [note('1', '7'), note('2', '8')];
    render(<DoorNotes />);
    openBoard();
    const [mine, theirs] = screen.getAllByRole('button', {
      name: '글 더 보기',
    });

    fireEvent.click(theirs);
    expect(screen.queryByRole('button', { name: '고치기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '지우기' }));
    expect(m.removeNote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '정말 지우기' }));
    expect(m.removeNote).toHaveBeenCalledWith('2');

    fireEvent.click(mine);
    fireEvent.click(screen.getByRole('button', { name: '고치기' }));
    fireEvent.change(screen.getByLabelText('글 고치기'), {
      target: { value: '미트볼 냉동실에 있어요' },
    });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(m.editNote).toHaveBeenCalledWith(
      { id: '1', text: '미트볼 냉동실에 있어요' },
      expect.anything(),
    );
  });

  it('댓글도 내가 쓴 것만 고치고, 지우기는 가족 누구나 할 수 있다', () => {
    m.notes.list = [
      note('1', '8', [
        reply('11', '7', '내 댓글'),
        reply('12', '8', '엄마 댓글'),
      ]),
    ];
    render(<DoorNotes />);
    openBoard();
    const [mine, theirs] = screen.getAllByRole('button', {
      name: '댓글 더 보기',
    });
    fireEvent.click(theirs);
    expect(screen.queryByRole('button', { name: '고치기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '지우기' }));
    fireEvent.click(screen.getByRole('button', { name: '정말 지우기' }));
    expect(m.removeComment).toHaveBeenCalledWith({
      noteId: '1',
      commentId: '12',
    });
    fireEvent.click(mine);
    expect(screen.getByRole('button', { name: '고치기' })).toBeTruthy();
  });

  it('⋯ 메뉴는 하나만 열리고, 메뉴 밖 빈 곳을 누르면 닫힌다', () => {
    m.notes.list = [note('1', '7'), note('2', '8')];
    render(<DoorNotes />);
    openBoard();
    const [first, second] = screen.getAllByRole('button', {
      name: '글 더 보기',
    });
    fireEvent.click(first);
    expect(screen.getAllByRole('button', { name: '지우기' })).toHaveLength(1);
    // 다른 ⋯를 누르면 앞의 메뉴는 닫히고 새 메뉴만 열린다
    fireEvent.click(second);
    expect(screen.getAllByRole('button', { name: '지우기' })).toHaveLength(1);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    // 빈 곳(글 목록)을 누르면 닫힌다
    fireEvent.click(screen.getByRole('list', { name: '게시판 기록' }));
    expect(screen.queryByRole('button', { name: '지우기' })).toBeNull();
  });

  it('붙이기는 앞뒤 공백을 빼고 보낸다', () => {
    m.notes.list = [];
    render(<DoorNotes />);
    openBoard();
    fireEvent.change(screen.getByLabelText('글 내용'), {
      target: { value: '  우유 사 왔어요 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: '붙이기' }));
    expect(m.create).toHaveBeenCalledWith('우유 사 왔어요', expect.anything());
  });
});

describe('recentActivity', () => {
  it('최근 하루 안에 다른 가족이 쓴 글과 댓글만 센다', () => {
    const now = Date.now();
    const old = new Date(now - 2 * 24 * 60 * 60 * 1000);
    const notes: Note[] = [
      { ...note('1', '8'), comments: [reply('11', '7', '내 댓글')] },
      { ...note('2', '8'), createdAt: old },
      note('3', '7'),
    ];
    expect(recentActivity(notes, '7', now)).toBe(1);
  });
});

describe('noteTime', () => {
  it('최근은 몇 분, 몇 시간 전으로, 하루가 지나면 날짜로 보여 준다', () => {
    const now = new Date(2026, 10, 15, 12, 0);
    expect(noteTime(new Date(2026, 10, 15, 11, 59, 30), now)).toBe('방금');
    expect(noteTime(new Date(2026, 10, 15, 11, 30), now)).toBe('30분 전');
    expect(noteTime(new Date(2026, 10, 15, 9, 0), now)).toBe('3시간 전');
    expect(noteTime(new Date(2026, 10, 13, 9, 0), now)).toBe('11월 13일');
  });
});
