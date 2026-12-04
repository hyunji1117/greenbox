// app/lib/recipes/store.ts
// 레시피와 레시피 그림 저장, 하루 만들기 횟수 (서버 전용)
// 레시피는 재료 조합으로만 찾고 누가 만들었는지는 저장하지 않는다

import { limitFor, NOTICE_SHARE, type Usage } from '@/app/lib/ai/limits';
import { getPool } from '@/app/lib/db';
import type { GeneratedRecipe } from '@/app/lib/recipes/generateRecipe';

export interface StoredRecipe extends GeneratedRecipe {
  id: string;
}

interface RecipeRow {
  id: string;
  title: string;
  minutes: number;
  ingredients: GeneratedRecipe['ingredients'];
  steps: GeneratedRecipe['steps'];
  caution: string | null;
}

const toStored = (row: RecipeRow): StoredRecipe => ({
  id: String(row.id),
  title: row.title,
  minutes: row.minutes,
  ingredients: row.ingredients,
  steps: row.steps,
  caution: row.caution,
});

const SELECT = `SELECT id::text, title, minutes, ingredients, steps, caution FROM recipes`;

export async function findRecipeByKey(
  cacheKey: string,
): Promise<StoredRecipe | null> {
  const { rows } = await getPool().query<RecipeRow>(
    `${SELECT} WHERE cache_key = $1`,
    [cacheKey],
  );
  return rows[0] ? toStored(rows[0]) : null;
}

// 새로 만들 수 없을 때(한도, AI 회사 장애) 곧 먹어야 할 재료가 하나라도 같은 저장된 레시피를 고른다
// 겹치는 재료가 많은 것, 같으면 최근 것. cacheKey는 '버전:재료|재료' 꼴이다 (today.recipeCacheKey)
export async function findRecipeSharingIngredient(
  version: string,
  names: string[],
): Promise<StoredRecipe | null> {
  if (names.length === 0) return null;
  const { rows } = await getPool().query<RecipeRow>(
    `${SELECT}
     WHERE starts_with(cache_key, $1 || ':')
       AND string_to_array(substr(cache_key, length($1) + 2), '|') && $2::text[]
     ORDER BY cardinality(ARRAY(
                SELECT unnest(string_to_array(substr(cache_key, length($1) + 2), '|'))
                INTERSECT SELECT unnest($2::text[]))) DESC,
              id DESC
     LIMIT 1`,
    [version, names],
  );
  return rows[0] ? toStored(rows[0]) : null;
}

export async function getRecipe(id: string): Promise<StoredRecipe | null> {
  const { rows } = await getPool().query<RecipeRow>(`${SELECT} WHERE id = $1`, [
    id,
  ]);
  return rows[0] ? toStored(rows[0]) : null;
}

// 같은 조합을 두 사람이 동시에 만들면 먼저 저장된 것을 쓴다
export async function saveRecipe(
  cacheKey: string,
  recipe: GeneratedRecipe,
): Promise<StoredRecipe> {
  const { rows } = await getPool().query<RecipeRow>(
    `INSERT INTO recipes (cache_key, title, minutes, ingredients, steps, caution)
     VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)
     ON CONFLICT (cache_key) DO NOTHING
     RETURNING id::text, title, minutes, ingredients, steps, caution`,
    [
      cacheKey,
      recipe.title,
      recipe.minutes,
      JSON.stringify(recipe.ingredients),
      JSON.stringify(recipe.steps),
      recipe.caution,
    ],
  );
  if (rows[0]) return toStored(rows[0]);
  const existing = await findRecipeByKey(cacheKey);
  if (!existing) throw new Error('저장한 레시피를 찾지 못했습니다');
  return existing;
}

export async function getRecipeImage(
  recipeId: string,
  slot: number,
): Promise<{ mime: string; content: Buffer } | null> {
  const { rows } = await getPool().query<{ mime: string; content: Buffer }>(
    `SELECT mime, content FROM recipe_images WHERE recipe_id = $1 AND slot = $2`,
    [recipeId, slot],
  );
  return rows[0] ?? null;
}

// 한 장에서 잘라 낸 조각을 한 번에 저장한다. 이미 있는 칸은 그대로 둔다
// (앱 DB 계정은 INSERT만 있어 덮어쓰지 않는다. 예전 레시피의 정사각형 완성 사진도 그대로 남는다)
export async function saveRecipeImages(
  recipeId: string,
  pieces: { slot: number; mime: string; content: Buffer }[],
): Promise<void> {
  if (pieces.length === 0) return;
  const values = pieces
    .map((_, i) => `($1, $${i * 3 + 2}, $${i * 3 + 3}, $${i * 3 + 4})`)
    .join(', ');
  await getPool().query(
    `INSERT INTO recipe_images (recipe_id, slot, mime, content)
     VALUES ${values} ON CONFLICT DO NOTHING`,
    [recipeId, ...pieces.flatMap(p => [p.slot, p.mime, p.content])],
  );
}

// 저장된 그림 칸 수
export async function countRecipeImages(recipeId: string): Promise<number> {
  const { rows } = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM recipe_images WHERE recipe_id = $1`,
    [recipeId],
  );
  return rows[0].n;
}

// 레시피마다 그림을 한 번만 만들도록 잠근다. 다른 요청이 이미 잡고 있으면 바로 { locked: false }
// DB 앞의 커넥션 풀(PgBouncer)이 transaction 모드라 세션 잠금(pg_try_advisory_lock)은 다른 연결로 새어 나간다.
// 그래서 트랜잭션 잠금을 쓰고, 그림을 만드는 동안 트랜잭션을 열어 둔다 (끝나면 저절로 풀린다)
export async function withRecipeImageLock<T>(
  recipeId: string,
  work: () => Promise<T>,
): Promise<{ locked: true; value: T } | { locked: false }> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ locked: boolean }>(
      `SELECT pg_try_advisory_xact_lock(hashtextextended('recipe_image:' || $1, 0)) AS locked`,
      [recipeId],
    );
    if (!rows[0].locked) {
      await client.query('ROLLBACK');
      return { locked: false };
    }
    try {
      const value = await work();
      await client.query('COMMIT');
      return { locked: true, value };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    client.release();
  }
}

// 실패도 한 줄 더 남긴다 (운영 메일의 실패 수). 한도에는 만들기를 시작한 횟수만 센다
export type GenerationKind =
  | 'recipe'
  | 'image'
  | 'recipe_failed'
  | 'image_failed';

// 최근 24시간과 최근 30일 동안 새로 만든 횟수
export async function countGenerations(
  userId: string,
  kind: 'recipe' | 'image',
): Promise<Usage> {
  const { rows } = await getPool().query<Usage>(
    `SELECT count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS day,
            count(*)::int AS month
     FROM recipe_generations
     WHERE user_id = $1 AND kind = $2 AND created_at > now() - interval '30 days'`,
    [Number(userId), kind],
  );
  return rows[0];
}

export async function recordGeneration(
  userId: string,
  kind: GenerationKind,
): Promise<void> {
  await getPool().query(
    `INSERT INTO recipe_generations (user_id, kind) VALUES ($1, $2)`,
    [Number(userId), kind],
  );
}

export interface AiUsageSummary {
  recipe: number;
  image: number;
  recipeFailed: number;
  imageFailed: number;
  // 레시피나 그림의 하루 또는 한 달 한도를 80% 넘게 쓴 사람 수
  nearLimitUsers: number;
}

// 운영 메일용 최근 24시간 AI 사용량. 누가 썼는지는 내보내지 않고 수만 센다
export async function summarizeAiUsage(): Promise<AiUsageSummary> {
  const pool = getPool();
  const { rows } = await pool.query<{ kind: string; n: number }>(
    `SELECT kind, count(*)::int AS n FROM recipe_generations
     WHERE created_at > now() - interval '24 hours' GROUP BY kind`,
  );
  const count = (kind: string) => rows.find(r => r.kind === kind)?.n ?? 0;
  const recipe = limitFor('recipe');
  const image = limitFor('image');
  const near = (n: number | null) =>
    n === null ? 2_147_483_647 : Math.ceil(n * NOTICE_SHARE);
  const { rows: users } = await pool.query<{ n: number }>(
    `WITH usage AS (
       SELECT user_id, kind,
              count(*) FILTER (WHERE created_at > now() - interval '24 hours') AS day,
              count(*) AS month
       FROM recipe_generations
       WHERE created_at > now() - interval '30 days' AND kind IN ('recipe', 'image')
       GROUP BY user_id, kind)
     SELECT count(DISTINCT user_id)::int AS n FROM usage
     WHERE (kind = 'recipe' AND (day >= $1 OR month >= $2))
        OR (kind = 'image' AND (day >= $3 OR month >= $4))`,
    [near(recipe.day), near(recipe.month), near(image.day), near(image.month)],
  );
  return {
    recipe: count('recipe'),
    image: count('image'),
    recipeFailed: count('recipe_failed'),
    imageFailed: count('image_failed'),
    nearLimitUsers: users[0].n,
  };
}
