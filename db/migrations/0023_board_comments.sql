-- db/migrations/0023_board_comments.sql
-- 알림장: 체크리스트 대신 글과 댓글, 고치기와 지우기 (2026-11-30)
-- - 50대 가족이 다른 가족의 글("이케아에서 미트볼 산거 제가 넣었어요")에 답하려고 "먹었다"를 새 글로 쓰고 체크했다.
--   답할 곳이 없어 새 글로 답한 것이라, 확인(줄 긋기)보다 답하기, 고치기, 지우기가 필요했다
-- - 글마다 댓글을 단다. 글과 댓글은 쓴 사람이 고치고 지우며, 냉장고 주인은 나간 가족의 글도 정리할 수 있다 (서버가 지킨다)
-- - 확인 기록(checked_by, checked_at)은 지우지 않고 쓰지만 않는다. 코드를 이전 커밋으로 되돌려도 그대로 동작하게
-- 추가만 하는 변경이라 코드를 이전 커밋으로 되돌려도 그대로 동작한다
-- 실행: 관리자 계정(vultradmin)으로 greenbox DB에 직접 연결해서 실행한다. (풀 X)

BEGIN;

-- 글을 고친 시각. 비어 있으면 고친 적 없음 (화면에 "고침"을 붙인다)
ALTER TABLE fridge_notes ADD COLUMN edited_at TIMESTAMPTZ;

CREATE TABLE fridge_note_comments (
  id         BIGSERIAL PRIMARY KEY,
  note_id    BIGINT NOT NULL REFERENCES fridge_notes(id) ON DELETE CASCADE,
  -- 탈퇴하면 쓴 사람은 비우고 댓글은 남긴다 (가족이 함께 보는 글이라서)
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  text       VARCHAR(100) NOT NULL CHECK (length(btrim(text)) >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at  TIMESTAMPTZ
);

CREATE INDEX fridge_note_comments_note_idx ON fridge_note_comments (note_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON fridge_note_comments TO greenbox_app;
GRANT USAGE ON SEQUENCE fridge_note_comments_id_seq TO greenbox_app;

COMMIT;

-- ==========================================
--   실행 후 확인 (기대값이어야 한다)
-- ==========================================
-- SELECT has_table_privilege('greenbox_app', 'fridge_note_comments', 'INSERT');  -- t
-- SELECT column_name FROM information_schema.columns
--   WHERE table_name = 'fridge_notes' AND column_name = 'edited_at';             -- 1행
