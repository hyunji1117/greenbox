// app/lib/recipes/store.ts
// 레시피와 레시피 그림 저장, 하루 만들기 횟수 (서버 전용)
// 레시피는 재료 조합으로만 찾고 누가 만들었는지는 저장하지 않는다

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

export type GenerationKind = 'recipe' | 'image';

// 최근 24시간 동안 새로 만든 횟수
export async function countRecentGenerations(
  userId: string,
  kind: GenerationKind,
): Promise<number> {
  const { rows } = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM recipe_generations
     WHERE user_id = $1 AND kind = $2 AND created_at > now() - interval '24 hours'`,
    [Number(userId), kind],
  );
  return rows[0].n;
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
