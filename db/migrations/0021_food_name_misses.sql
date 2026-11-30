-- db/migrations/0021_food_name_misses.sql
-- 그림이 없는 식재료 이름을 모아 매일 밤 운영자에게 보내는 순환 구조 (2026-11-30)
-- - 세상의 식재료 그림을 미리 다 만들 수 없다. 가족들이 실제로 넣은 이름 중 그림이 없는 것을 매일 모아
--   운영자가 3D 그림을 더하면, 그 이름을 넣는 모든 가족에게 그림이 보인다 (쓸수록 그림이 넓어진다)
-- - 누가, 어느 냉장고에 넣었는지는 남기지 않는다. 그래서 넣은 사람이 계정을 지워도 이름은 남아 그림 추가를 놓치지 않는다
-- - 그림을 더한 이름은 따로 지우지 않아도 메일에서 빠진다 (보낼 때 그림이 있는지 코드가 다시 본다)
-- 추가만 하는 변경이라 코드를 이전 커밋으로 되돌려도 그대로 동작한다
-- 실행: 관리자 계정(vultradmin)으로 greenbox DB에 직접 연결해서 실행한다. (풀 X)

BEGIN;

-- 이름은 앞뒤 공백을 지우고 가운데 공백을 하나로 맞춘 값 (같은 이름을 한 줄로 센다)
CREATE TABLE food_name_misses (
  name          VARCHAR(50) PRIMARY KEY CHECK (char_length(name) >= 1),
  -- 이 이름으로 식재료를 넣은 횟수 (넣을 때마다 1씩, 점검에서 처음 찾은 이름은 1)
  seen_count    INTEGER NOT NULL DEFAULT 1 CHECK (seen_count >= 1),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 밤 메일을 하루 한 번만 보내기 위한 기록 (한국 날짜)
CREATE TABLE food_miss_digest_sends (
  sent_on DATE PRIMARY KEY,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON food_name_misses TO greenbox_app;
GRANT SELECT, INSERT ON food_miss_digest_sends TO greenbox_app;

COMMIT;

-- ==========================================
--   실행 후 확인 (기대값이어야 한다)
-- ==========================================
-- SELECT has_table_privilege('greenbox_app', 'food_name_misses', 'INSERT');        -- t
-- SELECT has_table_privilege('greenbox_app', 'food_miss_digest_sends', 'INSERT');  -- t
