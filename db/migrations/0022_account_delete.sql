-- db/migrations/0022_account_delete.sql
-- 앱과 웹에서 직접 계정을 지우는 "계정 삭제"를 위한 변경 (2026-11-30, 구글 플레이 계정 삭제 정책)
-- 1) items.user_id: 사용자를 지우면 그 사람이 넣은 식재료까지 지워지던 것(0004, ON DELETE CASCADE)을
--    작성자만 비우도록(ON DELETE SET NULL) 바꾼다. 개인정보처리방침대로 함께 쓰는 냉장고에 넣은 식재료는
--    남은 가족이 계속 쓰고, 넣은 사람은 "탈퇴한 구성원"으로 보인다 (created_by는 0007부터 이미 SET NULL)
-- 2) 혼자 쓰는 냉장고는 계정과 함께 지우므로 앱 계정에 fridges 삭제 권한을 준다
--    (식재료, 메모, 초대 링크 등은 fridge_id의 ON DELETE CASCADE로 함께 지워진다)
--    지우기 전에 그 냉장고의 그림 없는 식재료 이름은 누가 넣었는지 없이 남긴다 (0021 food_name_misses)
-- 추가와 완화만 하는 변경이라 코드를 이전 커밋으로 되돌려도 그대로 동작한다
-- 실행: 관리자 계정(vultradmin)으로 greenbox DB에 직접 연결해서 실행한다. (풀 X)
-- 코드를 배포하기 전에 실행한다 (먼저 배포하면 계정 삭제가 권한 오류로 실패한다)

BEGIN;

ALTER TABLE items ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE items DROP CONSTRAINT items_user_id_fkey;
ALTER TABLE items ADD CONSTRAINT items_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

GRANT DELETE ON fridges TO greenbox_app;


COMMIT;

-- ==========================================
--   실행 후 확인 (기대값이어야 한다)
-- ==========================================
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'items_user_id_fkey';
--   -- FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
-- SELECT has_table_privilege('greenbox_app', 'fridges', 'DELETE');   -- t
