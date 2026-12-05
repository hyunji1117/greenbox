'use client';
// app/lib/notes/useNotes.ts
// 가족 게시판(알림장) 조회와 글, 댓글 쓰기, 고치기, 지우기 (화면용)
// 가족이 쓴 글이 바로 보이도록 화면에 돌아올 때마다 다시 읽는다 (기본 동작)
// 함께 쓰는 냉장고는 화면을 보는 동안에도 품목처럼 15초마다 다시 읽는다. 가족이 쓰고 지운 글,
// 탈퇴해 지워진 글과 댓글이 새로고침 없이 반영되게 한다 (2026-12-05)
// 댓글을 달고 고치고 지우면 서버가 바뀐 글 전체를 돌려주어 그 글만 바꿔 끼운다

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiFetch } from '@/app/lib/api/apiFetch';
import { track } from '@/app/lib/analytics/gtag';
import { useCurrentFridge } from '@/app/lib/fridges/useCurrentFridge';
import { noteKeys } from '@/app/lib/query/keys';
import { NoteListSchema, NoteSchema, type Note } from '@/app/lib/schemas/notes';

const notesUrl = (fridgeId: string) => `/api/fridges/${fridgeId}/notes`;
export const NOTES_SHARED_REFRESH_MS = 15_000;
const NoContent = z.null();

export function useNotes(enabled: boolean) {
  const fridge = useCurrentFridge().data;
  const fridgeId = fridge?.id;
  return useQuery({
    queryKey: noteKeys.list(fridgeId ?? ''),
    queryFn: () => apiFetch(notesUrl(fridgeId!), NoteListSchema),
    enabled: enabled && Boolean(fridgeId),
    staleTime: 30 * 1000,
    // 탭이 뒤에 있으면 멈추고 돌아오면 다시 읽는다 (react-query 기본)
    refetchInterval:
      (fridge?.members.length ?? 1) > 1 ? NOTES_SHARED_REFRESH_MS : false,
  });
}

// 새 글부터 (서버와 같은 순서)
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
}

function useNotesCache() {
  const queryClient = useQueryClient();
  const fridgeId = useCurrentFridge().data?.id ?? '';
  const update = (change: (notes: Note[]) => Note[]) =>
    queryClient.setQueryData<Note[]>(noteKeys.list(fridgeId), notes =>
      sortNotes(change(notes ?? [])),
    );
  const replace = (note: Note) =>
    update(notes => notes.map(n => (n.id === note.id ? note : n)));
  return { fridgeId, update, replace };
}

export function useCreateNote() {
  const { fridgeId, update } = useNotesCache();
  return useMutation({
    mutationFn: (text: string) =>
      apiFetch(notesUrl(fridgeId), NoteSchema, {
        method: 'POST',
        body: { text },
      }),
    onSuccess: note => {
      update(notes => [note, ...notes]);
      track('board_note_created', { length: note.text.length });
    },
  });
}

export function useEditNote() {
  const { fridgeId, replace } = useNotesCache();
  return useMutation({
    mutationFn: (input: { id: string; text: string }) =>
      apiFetch(`${notesUrl(fridgeId)}/${input.id}`, NoteSchema, {
        method: 'PATCH',
        body: { text: input.text },
      }),
    onSuccess: note => {
      replace(note);
      track('board_note_edited');
    },
  });
}

export function useDeleteNote() {
  const { fridgeId, update } = useNotesCache();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`${notesUrl(fridgeId)}/${id}`, NoContent, {
        method: 'DELETE',
      }),
    onSuccess: (_, id) => {
      update(notes => notes.filter(n => n.id !== id));
      track('board_note_deleted');
    },
  });
}

export function useAddComment() {
  const { fridgeId, replace } = useNotesCache();
  return useMutation({
    mutationFn: (input: { noteId: string; text: string }) =>
      apiFetch(`${notesUrl(fridgeId)}/${input.noteId}/comments`, NoteSchema, {
        method: 'POST',
        body: { text: input.text },
      }),
    onSuccess: note => {
      replace(note);
      track('board_comment_created');
    },
  });
}

export function useEditComment() {
  const { fridgeId, replace } = useNotesCache();
  return useMutation({
    mutationFn: (input: { noteId: string; commentId: string; text: string }) =>
      apiFetch(
        `${notesUrl(fridgeId)}/${input.noteId}/comments/${input.commentId}`,
        NoteSchema,
        { method: 'PATCH', body: { text: input.text } },
      ),
    onSuccess: note => {
      replace(note);
      track('board_comment_edited');
    },
  });
}

export function useDeleteComment() {
  const { fridgeId, replace } = useNotesCache();
  return useMutation({
    mutationFn: (input: { noteId: string; commentId: string }) =>
      apiFetch(
        `${notesUrl(fridgeId)}/${input.noteId}/comments/${input.commentId}`,
        NoteSchema,
        { method: 'DELETE' },
      ),
    onSuccess: note => {
      replace(note);
      track('board_comment_deleted');
    },
  });
}
