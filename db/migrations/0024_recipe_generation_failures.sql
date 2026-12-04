-- db/migrations/0024_recipe_generation_failures.sql
-- AI 사용량 관찰: 레시피 글과 그림을 만들지 못한 것도 한 줄 남긴다 (2026-12-04, 0017)
-- - 매일 아침 운영 메일의 "AI 사용량" 칸에 실패 수를 보여 주려고, kind에 'recipe_failed', 'image_failed'를 더한다
-- - 앱 계정은 INSERT만 있어 만들기 시작 때 남긴 줄을 고치지 않고, 실패하면 한 줄을 더 남긴다
-- - 한도 계산에는 'recipe', 'image'만 센다. 실패 줄은 세지 않는다
-- - 개인정보처리방침의 "레시피를 만든 횟수와 시각" 기록과 같은 테이블, 같은 보관 방식이다
-- 허용 값을 넓히기만 하는 변경이라 코드를 이전 커밋으로 되돌려도 그대로 동작한다
-- 코드를 배포하기 전에 운영 DB에 먼저 적용한다 (먼저 배포하면 실패 기록 INSERT가 CHECK에 걸린다)
-- 실행: 관리자 계정(vultradmin)으로 greenbox DB에 직접 연결해서 실행한다. (풀 X)

BEGIN;

ALTER TABLE recipe_generations DROP CONSTRAINT recipe_generations_kind_check;
ALTER TABLE recipe_generations ADD CONSTRAINT recipe_generations_kind_check
  CHECK (kind IN ('recipe', 'image', 'recipe_failed', 'image_failed'));

COMMIT;

-- ==========================================
--   실행 후 확인 (기대값이어야 한다)
-- ==========================================
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'recipe_generations_kind_check';
--   -- CHECK ((kind = ANY (ARRAY['recipe'::text, 'image'::text, 'recipe_failed'::text, 'image_failed'::text])))
