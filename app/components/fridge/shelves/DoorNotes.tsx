'use client';
// app/components/fridge/shelves/DoorNotes.tsx
// 가족 게시판: 닫힌 냉장실 문에 붙은 작은 화이트보드 (선반 보기 베타)
// - 문 위의 보드(냉장실 문 중상단, 손잡이 오른쪽)에는 실제로 쓴 글을 아주 작게 두 칸에 적어 둔다 (읽기는 크게 펼쳐서)
// - 보드를 누르면 화면 가운데에 큰 화이트보드가 뜨고 뒤는 어둡게 가린다. 보드 안에서 스크롤로 모든 기록을 본다
// - 체크리스트 대신 글과 댓글 (2026-11-30). 50대 가족이 다른 글에 답하려고 새 글을 쓰고 체크하는 것을 보고 바꿨다
//   글마다 댓글을 달고, "⋯"에서 고치기(쓴 사람만)와 지우기(가족 누구나, 한 번 더 눌러야)를 한다
// - 새 글과 댓글은 다른 가족에게 알림이 간다 (서버가 알림 설정과 5분 간격을 지킨다)

import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BellIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  XIcon,
} from 'lucide-react';
import { track } from '@/app/lib/analytics/gtag';
import {
  useAddComment,
  useCreateNote,
  useDeleteComment,
  useDeleteNote,
  useEditComment,
  useEditNote,
  useNotes,
} from '@/app/lib/notes/useNotes';
import { useCurrentFridge } from '@/app/lib/fridges/useCurrentFridge';
import {
  COMMENT_TEXT_MAX,
  NOTE_TEXT_MAX,
  type Note,
  type NoteComment,
} from '@/app/lib/schemas/notes';

// 문 위 보드에 작은 글씨로 적어 두는 메모 수. 보드 높이는 144px로 늘 같아
// 두 칸이 차는 만큼 넉넉히 두고, 넘치는 줄은 보드가 잘라 낸다
export const PREVIEW_ON_BOARD = 30;
export const BOARD_TITLE = '알림장';
// 쓰기 전 보드에 그리는 자리 표시 줄 폭(%). 왼쪽 칸, 오른쪽 칸
const SKELETON_WIDTHS = [
  [70, 50, 62, 45, 66, 54, 40],
  [56, 68, 42, 60, 48, 72, 52],
] as const;
// 쓰기 칸 예시. 냉장고 앞에서 가족끼리 실제로 주고받는 말(찜하기, 부탁, 알림)을 번갈아 보여 준다
// 좁은 화면에서도 잘리지 않게 10자 안팎으로
export const NOTE_EXAMPLES = [
  '내 케익 건들지 마라',
  '아빠 우유 하나만 사다줘',
  '찌개 데워 먹어요',
  '만두는 아빠 거',
] as const;
const EXAMPLE_INTERVAL_MS = 3000;

export function noteTime(date: Date, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}시간 전`;
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// 최근 하루 안에 가족이 쓴 글과 댓글 수 (내가 쓴 것은 빼고)
export function recentActivity(
  notes: Note[],
  myUserId?: string,
  now = Date.now(),
): number {
  const isRecent = (at: Date, authorId: string | null) =>
    now - at.getTime() < DAY_MS && authorId !== myUserId;
  return notes.reduce(
    (sum, note) =>
      sum +
      Number(isRecent(note.createdAt, note.author.id)) +
      note.comments.filter(c => isRecent(c.createdAt, c.author.id)).length,
    0,
  );
}

// 고치기 입력칸. 저장하면 닫히고, 취소나 Esc로 그만둔다
const EditText: React.FC<{
  initial: string;
  max: number;
  label: string;
  isPending: boolean;
  onSave: (text: string) => void;
  onCancel: () => void;
}> = ({ initial, max, label, isPending, onSave, onCancel }) => {
  const [text, setText] = useState(initial);
  const trimmed = text.trim();
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        if (trimmed && !isPending) onSave(trimmed);
      }}
      className="flex gap-2"
    >
      <input
        // 고치기를 누른 직후 바로 고치게 한다
        autoFocus
        value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onCancel();
          }
        }}
        maxLength={max}
        aria-label={label}
        className="h-11 min-w-0 flex-1 rounded-xl bg-[#F4F4F8] px-3 text-[17px] text-gray-800 focus:ring-2 focus:ring-[#A794D6] focus:outline-none"
      />
      <button
        type="submit"
        disabled={!trimmed || isPending}
        className="h-11 shrink-0 rounded-xl bg-[#6B46C1] px-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        저장
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-11 shrink-0 px-2 text-sm text-gray-500"
      >
        취소
      </button>
    </form>
  );
};

// ⋯ 메뉴는 보드 전체에서 하나만 열린다. 다른 ⋯를 누르거나 메뉴 밖 빈 곳을 누르면 닫힌다 (2026-11-30)
type MenuState = { id: string; confirming: boolean } | null;
const MenuContext = createContext<{
  menu: MenuState;
  setMenu: (menu: MenuState) => void;
}>({ menu: null, setMenu: () => {} });

// ⋯ 메뉴: 고치기(쓴 사람만), 지우기(가족 누구나). 지우기는 한 번 더 눌러야 지워진다 (실수로 가족 글을 지우지 않게)
const RowMenu: React.FC<{
  id: string;
  label: string;
  canEdit: boolean;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ id, label, canEdit, isDeleting, onEdit, onDelete }) => {
  const { menu, setMenu } = useContext(MenuContext);
  const open = menu?.id === id;
  const confirming = open && menu.confirming;
  // 닫힌 쪽은 폭이 0으로 접히고 투명해진다. 닫힌 동안은 누를 수 없게 inert
  const swap = (shown: boolean) =>
    `grid transition-[grid-template-columns,opacity] duration-200 ease-out motion-reduce:transition-none ${
      shown ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
    }`;
  return (
    // ⋯를 누르면 그 자리에서 "고치기 / 지우기"가 옆으로 펼쳐지고 ⋯는 사라진다. 닫히면 다시 ⋯가 나타난다 (2026-11-30)
    // 이 안을 누르면 보드가 메뉴를 닫지 않는다 (밖을 누를 때만 닫는다)
    <div data-row-menu className="flex h-9 shrink-0 items-center">
      <div aria-hidden={!open} inert={!open} className={swap(open)}>
        <div className="min-w-0 overflow-hidden">
          {/* 테두리(ring)가 잘리지 않게 안쪽에 1px 여백을 둔다 */}
          <div className="flex gap-1.5 p-px whitespace-nowrap">
            {canEdit && !confirming && (
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  onEdit();
                }}
                className="h-8 rounded-lg bg-white px-3 text-sm font-semibold text-gray-700 ring-1 ring-black/10"
              >
                고치기
              </button>
            )}
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                if (!confirming) {
                  setMenu({ id, confirming: true });
                  return;
                }
                setMenu(null);
                onDelete();
              }}
              className="h-8 rounded-lg bg-white px-3 text-sm font-semibold text-red-600 ring-1 ring-black/10 disabled:opacity-50"
            >
              {confirming ? '정말 지우기' : '지우기'}
            </button>
          </div>
        </div>
      </div>
      <div aria-hidden={open} inert={open} className={swap(!open)}>
        <div className="min-w-0 overflow-hidden">
          <button
            type="button"
            aria-label={`${label} 더 보기`}
            aria-expanded={open}
            onClick={() => setMenu({ id, confirming: false })}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 active:bg-black/5"
          >
            <MoreHorizontalIcon size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

const CommentRow: React.FC<{
  note: Note;
  comment: NoteComment;
  myUserId?: string;
}> = ({ note, comment, myUserId }) => {
  const edit = useEditComment();
  const remove = useDeleteComment();
  const [editing, setEditing] = useState(false);
  return (
    <li className="flex items-start gap-1 py-1.5">
      <div className="min-w-0 flex-1">
        {editing ? (
          <EditText
            initial={comment.text}
            max={COMMENT_TEXT_MAX}
            label="댓글 고치기"
            isPending={edit.isPending}
            onCancel={() => setEditing(false)}
            onSave={text =>
              edit.mutate(
                { noteId: note.id, commentId: comment.id, text },
                { onSuccess: () => setEditing(false) },
              )
            }
          />
        ) : (
          <p className="text-sm break-words text-gray-800">
            <span className="mr-1.5 font-semibold text-gray-900">
              {comment.author.name ?? '탈퇴한 구성원'}
            </span>
            {comment.text}
          </p>
        )}
        <p className="mt-0.5 text-xs text-gray-400">
          {noteTime(comment.createdAt)}
          {comment.editedAt && ' (고침)'}
        </p>
      </div>
      {!editing && (
        <RowMenu
          id={`comment-${comment.id}`}
          label="댓글"
          canEdit={Boolean(myUserId) && comment.author.id === myUserId}
          isDeleting={remove.isPending}
          onEdit={() => setEditing(true)}
          onDelete={() =>
            remove.mutate({ noteId: note.id, commentId: comment.id })
          }
        />
      )}
    </li>
  );
};

// 글 하나: 글, 쓴 사람과 시각, 댓글, 댓글 달기 (2026-11-30, 체크리스트 대신)
// 답할 곳이 없어 새 글로 답하던 것을 글 아래 댓글로 모은다
const NoteRow: React.FC<{ note: Note; myUserId?: string }> = ({
  note,
  myUserId,
}) => {
  const edit = useEditNote();
  const remove = useDeleteNote();
  const addComment = useAddComment();
  const [editing, setEditing] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [comment, setComment] = useState('');
  const submitComment = () => {
    const trimmed = comment.trim();
    if (!trimmed || addComment.isPending) return;
    addComment.mutate(
      { noteId: note.id, text: trimmed },
      {
        onSuccess: () => {
          setComment('');
          setCommenting(false);
        },
      },
    );
  };
  return (
    <li className="border-b border-dashed border-gray-200 py-2.5 last:border-b-0">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          {editing ? (
            <EditText
              initial={note.text}
              max={NOTE_TEXT_MAX}
              label="글 고치기"
              isPending={edit.isPending}
              onCancel={() => setEditing(false)}
              onSave={text =>
                edit.mutate(
                  { id: note.id, text },
                  { onSuccess: () => setEditing(false) },
                )
              }
            />
          ) : (
            <p className="text-[15px] break-words text-gray-900">{note.text}</p>
          )}
          <p className="mt-0.5 text-xs text-gray-500">
            {note.author.name ?? '탈퇴한 구성원'}, {noteTime(note.createdAt)}
            {note.editedAt && ' (고침)'}
          </p>
        </div>
        {!editing && (
          <RowMenu
            id={`note-${note.id}`}
            label="글"
            canEdit={Boolean(myUserId) && note.author.id === myUserId}
            isDeleting={remove.isPending}
            onEdit={() => setEditing(true)}
            onDelete={() => remove.mutate(note.id)}
          />
        )}
      </div>

      {note.comments.length > 0 && (
        <ul
          aria-label="댓글"
          className="mt-1.5 ml-1 border-l-2 border-[#ECEAF3] pl-3"
        >
          {note.comments.map(item => (
            <CommentRow
              key={item.id}
              note={note}
              comment={item}
              myUserId={myUserId}
            />
          ))}
        </ul>
      )}

      {commenting ? (
        <form
          onSubmit={event => {
            event.preventDefault();
            submitComment();
          }}
          className="mt-2 ml-1 flex gap-2 pl-3"
        >
          <input
            // 댓글 달기를 누른 직후 바로 쓰게 한다
            autoFocus
            value={comment}
            onChange={event => setComment(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                setCommenting(false);
              }
            }}
            maxLength={COMMENT_TEXT_MAX}
            aria-label="댓글 내용"
            placeholder="댓글 달기"
            className="h-11 min-w-0 flex-1 rounded-xl bg-[#F4F4F8] px-3 text-[17px] text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-[#A794D6] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!comment.trim() || addComment.isPending}
            className="h-11 shrink-0 rounded-xl bg-[#6B46C1] px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            등록
          </button>
        </form>
      ) : (
        !editing && (
          <button
            type="button"
            onClick={() => setCommenting(true)}
            className="mt-1 flex h-9 items-center gap-1 rounded-lg px-1 text-sm font-medium text-[#6B46C1] active:bg-[#F1EDFA]"
          >
            <MessageCircleIcon size={15} aria-hidden />
            댓글 달기
          </button>
        )
      )}
      {addComment.isError && (
        <p role="alert" className="mt-1 text-xs text-red-500">
          댓글을 달지 못했어요. 잠시 뒤 다시 해 주세요.
        </p>
      )}
    </li>
  );
};

// 크게 펼친 화이트보드. 뒤는 어둡게 가리고, 바깥을 누르거나 Esc, 닫기 버튼으로 닫는다
const NotesBoard: React.FC<{
  isOpen: boolean;
  notes: Note[];
  myUserId?: string;
  onClose: () => void;
}> = ({ isOpen, notes, myUserId, onClose }) => {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState('');
  const [menu, setMenu] = useState<MenuState>(null);
  const create = useCreateNote();
  // 비어 있는 동안 예시 문구를 번갈아 보여 준다. 움직임 줄이기 설정이면 첫 예시만
  const [exampleIndex, setExampleIndex] = useState(0);
  useEffect(() => {
    if (!isOpen || text) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(
      () => setExampleIndex(index => (index + 1) % NOTE_EXAMPLES.length),
      EXAMPLE_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, [isOpen, text]);
  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || create.isPending) return;
    create.mutate(trimmed, { onSuccess: () => setText('') });
  };

  // 닫기 함수는 화면이 다시 그려질 때마다 새로 오므로 ref로 들고, 열릴 때 한 번만 닫기 버튼에 초점을 둔다
  // (글을 쓰는 동안 다시 그려져도 초점이 입력창에서 닫기 버튼으로 옮겨 가지 않게)
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        aria-hidden
        className="animate-backdrop-in absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => {
          event.stopPropagation();
          // 열린 ⋯ 메뉴 밖을 누르면 메뉴를 닫는다
          if (!(event.target as HTMLElement).closest('[data-row-menu]')) {
            setMenu(null);
          }
        }}
        className="animate-dialog-in relative flex h-[min(80vh,640px)] w-full max-w-md flex-col rounded-md border-[6px] border-[#C3C9D4] bg-white shadow-[0_20px_60px_rgba(0,0,0,0.35)]"
      >
        {/* 제목은 가운데, 닫기는 오른쪽. 왼쪽에 같은 폭의 빈 칸을 두어 제목이 정확히 가운데에 온다 */}
        <div className="grid grid-cols-[44px_1fr_44px] items-center border-b border-gray-100 px-1 py-2">
          <span aria-hidden />
          <h2
            id={titleId}
            className="text-center text-lg font-bold text-[#2F3A56]"
          >
            {BOARD_TITLE}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={`${BOARD_TITLE} 닫기`}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 active:bg-gray-100"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div className="px-4 pt-3">
          <form
            onSubmit={event => {
              event.preventDefault();
              submit();
            }}
            className="flex gap-2"
          >
            {/* iOS Safari는 16px 미만 입력창을 누르면 화면을 확대하므로 17px로 쓴다 */}
            <input
              value={text}
              onChange={event => setText(event.target.value)}
              maxLength={NOTE_TEXT_MAX}
              aria-label="글 내용"
              placeholder={`예: ${NOTE_EXAMPLES[exampleIndex]}`}
              className="h-12 min-w-0 flex-1 rounded-xl bg-[#F4F4F8] px-3 text-[17px] text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-[#A794D6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || create.isPending}
              className="h-12 shrink-0 rounded-xl bg-[#6B46C1] px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              붙이기
            </button>
          </form>
          {create.isError && (
            <p role="alert" className="mt-1 px-1 text-xs text-red-500">
              붙이지 못했어요. 오래된 글을 지우거나 잠시 뒤 다시 해 주세요.
            </p>
          )}
        </div>
        {notes.length === 0 ? (
          <p className="flex flex-1 items-center justify-center text-sm text-gray-400">
            아직 글이 없어요
          </p>
        ) : (
          <ul
            aria-label="게시판 기록"
            className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3"
          >
            <MenuContext.Provider value={{ menu, setMenu }}>
              {notes.map(note => (
                <NoteRow key={note.id} note={note} myUserId={myUserId} />
              ))}
            </MenuContext.Provider>
          </ul>
        )}
      </div>
    </div>,
    document.body,
  );
};

// 닫힌 냉장실 문에 붙은 화이트보드. 냉장고 길이와 상관없이 늘 같은 자리와 크기로 붙인다 (2026-11-22)
// - 위는 표지판 바로 아래(80px), 높이는 손잡이와 같은 144px, 폭은 손잡이(왼쪽 12px, 폭 6px) 오른쪽부터 문 끝 12px 안쪽까지
// - 예전에는 표지판 아래부터 손잡이 위까지라 선반 3칸이면 한 줄만 보였고, 손잡이 옆 가운데에 두면 긴 냉장고에서 문 한가운데로 내려갔다
// - 선반이 1~2칸인 아주 짧은 냉장고에서는 문 아래를 넘지 않게 높이를 줄인다
// 실제 메모를 아주 작게(7px) 적어 무엇이 붙어 있는지만 보이게 하고, 누르면 큰 보드가 열린다
// 냉장고를 여는 버튼보다 위에 놓아 보드를 눌러도 문이 열리지 않는다
const DoorNotes: React.FC = () => {
  const notes = useNotes(true).data ?? [];
  const myUserId = useCurrentFridge().data?.myUserId;
  const [isOpen, setIsOpen] = useState(false);
  // 최근 하루 안에 가족이 새로 쓴 글과 댓글 수 (내가 쓴 것은 빼고). 제목 줄 종 옆에 둔다
  const recent = recentActivity(notes, myUserId);
  // 새 글부터, 실제로 쓴 글을 아주 작게 적는다
  const lines = notes.slice(0, PREVIEW_ON_BOARD);
  const open = () => {
    setIsOpen(true);
    track('board_opened', { count: notes.length, recent });
  };
  return (
    <>
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-[calc(50%-2px)]">
        <button
          type="button"
          onClick={open}
          // 업데이트 안내(ShelfUpdateGuide)가 이 보드를 비출 때 찾는 표시
          data-guide-target="door-notes"
          aria-label={
            recent > 0
              ? `${BOARD_TITLE} 열기, 새 글과 댓글 ${recent}개`
              : `${BOARD_TITLE} 열기`
          }
          className="pointer-events-auto absolute top-20 right-3 left-[26px] flex h-36 max-h-[calc(100%-96px)] flex-col rounded-sm border-2 border-[#C9CED8] bg-white px-1.5 pt-0.5 pb-1 text-left shadow-[0_1px_3px_rgba(31,26,46,0.12)] active:bg-gray-50"
        >
          {/* 제목은 맨 위 가운데에 붙인다 */}
          <span
            aria-hidden
            className="relative block border-b border-gray-200 pb-0.5 text-center text-[9px] leading-[12px] font-bold text-[#56607A]"
          >
            {BOARD_TITLE}
            {/* 가족이 새로 쓴 글이나 댓글이 있으면 제목 줄 오른쪽에 작은 알림 종과 수를 둔다 (제목 줄 높이에 맞춰 세로 가운데) */}
            {recent > 0 && (
              <span className="absolute top-0 right-0.5 flex h-3 items-center">
                <BellIcon
                  size={10}
                  className="text-[#6B46C1]"
                  fill="currentColor"
                  fillOpacity={0.15}
                />
                <span className="absolute -top-px -right-0.5 flex h-[7px] min-w-[7px] origin-center scale-90 items-center justify-center rounded-full bg-[#E5484D] px-[1.5px] text-[5px] leading-none font-bold text-white">
                  {recent}
                </span>
              </span>
            )}
          </span>
          {/* 글 목록을 왼쪽 위부터 채우고, 왼쪽 칸이 차면 가운데 구분선 너머 오른쪽 칸으로 넘어간다
              폭 320px 이하 휴대폰에서는 보드가 좁아 구분선 없이 한 칸으로, 줄마다 가운데 정렬한다 (2026-11-22) */}
          <span
            aria-hidden
            className={`relative mt-1 block min-h-0 flex-1 overflow-hidden ${
              lines.length === 0
                ? ''
                : 'columns-2 gap-x-2 [column-fill:auto] max-[320px]:columns-1'
            }`}
          >
            {/* 가운데 구분선은 메모가 한 칸만 차도 늘 보이게 따로 그린다 */}
            <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gray-200 max-[320px]:hidden" />
            {lines.length === 0 ? (
              // 쓰기 전 자리 표시: 두 칸 모두 줄을 채워 알림장처럼 보이게 한다 (전에는 한 칸에 세 줄뿐이었다)
              <span className="grid grid-cols-2 gap-x-2 max-[320px]:grid-cols-1">
                {SKELETON_WIDTHS.map((column, index) => (
                  <span
                    key={index}
                    className={`flex flex-col gap-[6px] pt-0.5 max-[320px]:items-center ${
                      index > 0 ? 'max-[320px]:hidden' : ''
                    }`}
                  >
                    {column.map((width, row) => (
                      <span
                        key={row}
                        className="block h-[3px] rounded-full bg-gray-200"
                        style={{ width: `${width}%` }}
                      />
                    ))}
                  </span>
                ))}
              </span>
            ) : (
              lines.map(note => (
                <span
                  key={note.id}
                  className="flex break-inside-avoid items-center gap-[3px] max-[320px]:justify-center"
                >
                  <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-gray-500" />
                  <span className="min-w-0 truncate text-[7px] leading-[10px] text-gray-700">
                    {note.text}
                  </span>
                  {/* 댓글이 달린 글은 옆에 작은 수를 붙인다 */}
                  {note.comments.length > 0 && (
                    <span className="shrink-0 text-[6px] leading-[10px] font-semibold text-[#6B46C1]">
                      +{note.comments.length}
                    </span>
                  )}
                </span>
              ))
            )}
          </span>
        </button>
      </div>
      <NotesBoard
        isOpen={isOpen}
        notes={notes}
        myUserId={myUserId}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
};

export default DoorNotes;
