// app/lib/schemas/notes.ts
// 가족 게시판(알림장) API 계약 (app/api/fridges/[id]/notes)
// 2026-11-30: 체크리스트 대신 글과 댓글. 글과 댓글은 쓴 사람이 고치고, 지우기는 가족 누구나 (0023)

import { z } from 'zod';

export const NOTE_TEXT_MAX = 60;
export const COMMENT_TEXT_MAX = 100;

const PersonSchema = z.object({
  id: z.string().nullable(),
  name: z.string().nullable(),
});

export const NoteCommentSchema = z.object({
  id: z.string(),
  text: z.string(),
  author: PersonSchema,
  createdAt: z.coerce.date(),
  // 고친 시각. 고친 적 없으면 null
  editedAt: z.coerce.date().nullable(),
});

export const NoteSchema = z.object({
  id: z.string(),
  text: z.string(),
  author: PersonSchema,
  createdAt: z.coerce.date(),
  editedAt: z.coerce.date().nullable(),
  // 먼저 단 댓글부터
  comments: z.array(NoteCommentSchema),
});

export const NoteListSchema = z.array(NoteSchema);

export const CreateNoteSchema = z.object({
  text: z.string().trim().min(1).max(NOTE_TEXT_MAX),
});
export const UpdateNoteSchema = CreateNoteSchema;

export const CreateCommentSchema = z.object({
  text: z.string().trim().min(1).max(COMMENT_TEXT_MAX),
});
export const UpdateCommentSchema = CreateCommentSchema;

export type Note = z.infer<typeof NoteSchema>;
export type NoteComment = z.infer<typeof NoteCommentSchema>;
