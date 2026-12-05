-- db/migrations/0025_account_delete_posts.sql
-- 계정 삭제 때 함께 쓰는 냉장고에 쓴 글도 지우기 위한 권한 (2026-12-05, 0013 개정)
-- - 애플은 계정 삭제 때 다른 사람에게 공유한 사용자 작성 콘텐츠도 지우라고 안내한다
-- - 품목 댓글(item_comments), 게시판 글(fridge_notes)과 댓글(fridge_note_comments)을 계정과 함께 지운다
-- - 게시판 글과 댓글은 이미 DELETE 권한이 있고(0017, 0023), 품목 댓글만 없어서 더한다
-- 권한을 더하기만 하는 변경이라 코드를 이전 커밋으로 되돌려도 그대로 동작한다
-- 코드를 배포하기 전에 운영 DB에 먼저 적용한다 (먼저 배포하면 계정 삭제가 권한 오류로 실패한다)
-- 실행: 관리자 계정(vultradmin)으로 greenbox DB에 직접 연결해서 실행한다. (풀 X)

BEGIN;

GRANT DELETE ON item_comments TO greenbox_app;

COMMIT;

-- ==========================================
--   실행 후 확인 (기대값이어야 한다)
-- ==========================================
-- SELECT has_table_privilege('greenbox_app', 'item_comments', 'DELETE');   -- t
