// app/lib/notes/store.ts
// 가족 게시판(알림장) 저장 (서버 전용). 구성원 확인은 호출하는 쪽(boardGuard)이 먼저 한다
// - 체크리스트 대신 글과 댓글 (2026-11-30, 0023). 50대 가족이 다른 글에 답하려고 새 글을 쓰고 체크하는 것을 보고 바꿨다
// - 글과 댓글은 쓴 사람만 고친다. 지우기는 가족 누구나 (냉장고 문에 함께 붙여 두는 메모라서, 나간 가족의 글도 정리할 수 있게)
// - 예전 확인 기록(checked_by, checked_at)은 읽지도 쓰지도 않는다 (0023에서 칸은 남겨 둠)
// - 선반 보기 베타가 켜진 냉장고에서만 쓴다 (닫힌 문 위에 붙는 기능이라서. 방침은 2026-11-15 버전에 반영)

import { getPool } from '@/app/lib/db';
import { displayNameSql } from '@/app/lib/fridges/store';
import type { Note, NoteComment } from '@/app/lib/schemas/notes';
import { SHELF_VIEW_EXPERIMENT } from '@/app/lib/shelves/rules';

// 냉장고 문에 붙여 두는 글 수의 위. 넘치면 오래된 글을 지워 달라고 안내한다
export const MAX_NOTES_PER_FRIDGE = 50;
// 글 하나에 다는 댓글 수의 위
export const MAX_COMMENTS_PER_NOTE = 30;
// 같은 냉장고에서 이 시간 안에 이어 쓴 글과 댓글은 한 번만 알린다
export const NOTE_PUSH_GAP_MINUTES = 5;

interface PersonJson {
  id: string | null;
  name: string | null;
}
interface CommentJson {
  id: string;
  text: string;
  author: PersonJson;
  createdAt: string;
  editedAt: string | null;
}
interface NoteRow {
  id: string;
  text: string;
  author_id: number | null;
  author_name: string | null;
  created_at: Date;
  edited_at: Date | null;
  comments: CommentJson[];
}

// 글마다 댓글을 먼저 단 것부터 함께 읽는다
const SELECT_NOTE = `
  SELECT n.id::text, n.text, n.author_id, n.created_at, n.edited_at,
    (SELECT ${displayNameSql('a')} FROM users a WHERE a.id = n.author_id) AS author_name,
    COALESCE((
      SELECT json_agg(json_build_object(
        'id', c.id::text, 'text', c.text,
        'author', json_build_object(
          'id', c.author_id::text,
          'name', (SELECT ${displayNameSql('u')} FROM users u WHERE u.id = c.author_id)
        ),
        'createdAt', c.created_at, 'editedAt', c.edited_at
      ) ORDER BY c.created_at, c.id)
      FROM fridge_note_comments c WHERE c.note_id = n.id
    ), '[]'::json) AS comments
  FROM fridge_notes n`;

function toComment(json: CommentJson): NoteComment {
  return {
    id: json.id,
    text: json.text,
    author: json.author,
    createdAt: new Date(json.createdAt),
    editedAt: json.editedAt === null ? null : new Date(json.editedAt),
  };
}

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    text: row.text,
    author: {
      id: row.author_id === null ? null : String(row.author_id),
      name: row.author_name,
    },
    createdAt: row.created_at,
    editedAt: row.edited_at,
    comments: row.comments.map(toComment),
  };
}

export async function isBoardEnabled(fridgeId: string): Promise<boolean> {
  const { rows } = await getPool().query<{ enabled: boolean }>(
    `SELECT enabled FROM fridge_features WHERE fridge_id = $1 AND feature = $2`,
    [fridgeId, SHELF_VIEW_EXPERIMENT],
  );
  return rows[0]?.enabled ?? false;
}

async function findNote(
  fridgeId: string,
  noteId: string,
): Promise<Note | null> {
  const { rows } = await getPool().query<NoteRow>(
    `${SELECT_NOTE} WHERE n.id = $2 AND n.fridge_id = $1`,
    [fridgeId, noteId],
  );
  return rows[0] ? toNote(rows[0]) : null;
}

// 새 글부터
export async function listNotes(fridgeId: string): Promise<Note[]> {
  const { rows } = await getPool().query<NoteRow>(
    `${SELECT_NOTE}
     WHERE n.fridge_id = $1
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT ${MAX_NOTES_PER_FRIDGE}`,
    [fridgeId],
  );
  return rows.map(toNote);
}

export async function createNote(
  fridgeId: string,
  userId: string,
  text: string,
): Promise<Note | 'full'> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO fridge_notes (fridge_id, author_id, text)
     SELECT $1, $2, $3
     WHERE (SELECT count(*) FROM fridge_notes WHERE fridge_id = $1) < ${MAX_NOTES_PER_FRIDGE}
     RETURNING id::text`,
    [fridgeId, Number(userId), text],
  );
  if (!rows[0]) return 'full';
  return (await findNote(fridgeId, rows[0].id)) as Note;
}

export type EditResult = Note | 'not_found' | 'not_author';

// 쓴 사람만 고친다
export async function updateNoteText(
  fridgeId: string,
  noteId: string,
  userId: string,
  text: string,
): Promise<EditResult> {
  const { rows } = await getPool().query<{ author_id: number | null }>(
    `UPDATE fridge_notes n SET text = $4, edited_at = now()
     FROM (SELECT id, author_id FROM fridge_notes WHERE id = $2 AND fridge_id = $1) before
     WHERE n.id = before.id AND before.author_id = $3
     RETURNING before.author_id`,
    [fridgeId, noteId, Number(userId), text],
  );
  if (rows[0]) return (await findNote(fridgeId, noteId)) as Note;
  return (await findNote(fridgeId, noteId)) ? 'not_author' : 'not_found';
}

// 가족 누구나 지운다 (댓글도 함께 지워진다)
export async function deleteNote(
  fridgeId: string,
  noteId: string,
): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `DELETE FROM fridge_notes WHERE id = $2 AND fridge_id = $1`,
    [fridgeId, noteId],
  );
  return (rowCount ?? 0) > 0;
}

export type CommentResult = Note | 'not_found' | 'full';

export async function addComment(
  fridgeId: string,
  noteId: string,
  userId: string,
  text: string,
): Promise<CommentResult> {
  const { rowCount } = await getPool().query(
    `INSERT INTO fridge_note_comments (note_id, author_id, text)
     SELECT n.id, $3, $4 FROM fridge_notes n
     WHERE n.id = $2 AND n.fridge_id = $1
       AND (SELECT count(*) FROM fridge_note_comments c WHERE c.note_id = n.id) < ${MAX_COMMENTS_PER_NOTE}`,
    [fridgeId, noteId, Number(userId), text],
  );
  const note = await findNote(fridgeId, noteId);
  if (!note) return 'not_found';
  return rowCount ? note : 'full';
}

// 쓴 사람만 고친다
export async function updateCommentText(
  fridgeId: string,
  noteId: string,
  commentId: string,
  userId: string,
  text: string,
): Promise<EditResult> {
  const { rows } = await getPool().query<{ author_id: number | null }>(
    `SELECT c.author_id FROM fridge_note_comments c
     JOIN fridge_notes n ON n.id = c.note_id
     WHERE c.id = $3 AND c.note_id = $2 AND n.fridge_id = $1`,
    [fridgeId, noteId, commentId],
  );
  if (!rows[0]) return 'not_found';
  if (rows[0].author_id !== Number(userId)) return 'not_author';
  await getPool().query(
    `UPDATE fridge_note_comments SET text = $2, edited_at = now() WHERE id = $1`,
    [commentId, text],
  );
  return (await findNote(fridgeId, noteId)) as Note;
}

// 가족 누구나 지운다. 지운 뒤의 글을 돌려준다
export async function deleteComment(
  fridgeId: string,
  noteId: string,
  commentId: string,
): Promise<Note | null> {
  const { rowCount } = await getPool().query(
    `DELETE FROM fridge_note_comments c USING fridge_notes n
     WHERE c.id = $3 AND c.note_id = $2 AND n.id = c.note_id AND n.fridge_id = $1`,
    [fridgeId, noteId, commentId],
  );
  if (!rowCount) return null;
  return findNote(fridgeId, noteId);
}

// 새 글과 새 댓글을 알릴 가족: 쓴 사람을 뺀 구성원 중 알림을 끄지 않았고(사람별), 이 냉장고 알림을 "받지 않음"으로 두지 않았고,
// 최근 5분 안에 이 냉장고 게시판 알림을 받지 않은 사람. 고르면서 보낸 시각을 바로 적어 겹쳐 보내지 않는다
export async function claimNoteRecipients(
  fridgeId: string,
  authorId: string,
): Promise<string[]> {
  const { rows } = await getPool().query<{ user_id: number }>(
    `WITH candidates AS (
       SELECT m.user_id FROM fridge_members m
       LEFT JOIN notification_settings s ON s.user_id = m.user_id
       WHERE m.fridge_id = $1 AND m.user_id <> $2
         AND COALESCE(s.enabled, true)
         AND m.notify_level IS DISTINCT FROM 'none'
     )
     INSERT INTO fridge_note_pushes (fridge_id, user_id, sent_at)
     SELECT $1, c.user_id, now() FROM candidates c
     ON CONFLICT (fridge_id, user_id) DO UPDATE SET sent_at = EXCLUDED.sent_at
       WHERE fridge_note_pushes.sent_at < now() - interval '${NOTE_PUSH_GAP_MINUTES} minutes'
     RETURNING user_id`,
    [fridgeId, Number(authorId)],
  );
  return rows.map(row => String(row.user_id));
}
