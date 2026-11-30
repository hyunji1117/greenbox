// app/lib/foods/misses.ts
// 그림이 없는 식재료 이름을 모은다 (food_name_misses, 0021)
// - 매일 밤 10시 메일(missDigest.ts)로 받아 3D 그림(app/lib/shelves/foodIcons.ts)을 더하면 그 이름을 넣는 모든 가족에게 그림이 보인다
// - 누가 넣었는지, 어느 냉장고인지는 남기지 않는다. 그래서 넣은 사람이 계정을 지워도 이름은 남는다
// - 그림을 더한 이름은 따로 지우지 않아도 목록에서 빠진다 (보낼 때 그림이 있는지 다시 본다)

import type { PoolClient } from 'pg';
import { getPool } from '@/app/lib/db';
import { foodIconFor } from '@/app/lib/shelves/foodIcons';

type Db = Pick<PoolClient, 'query'>;

// 메일에 보여 줄 최대 줄 수
export const FOOD_MISSES_SHOWN = 30;
const NAME_MAX = 50;

// 같은 이름을 한 줄로 세도록 앞뒤 공백을 지우고 가운데 공백을 하나로 맞춘다
export function normalizeFoodName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

// 그림이 없는 이름만 골라 겹치지 않게 돌려준다
export function namesWithoutIcon(names: string[]): string[] {
  const picked = new Set<string>();
  for (const raw of names) {
    const name = normalizeFoodName(raw);
    if (name.length === 0 || name.length > NAME_MAX) continue;
    if (foodIconFor(name) === null) picked.add(name);
  }
  return [...picked];
}

// counted: 식재료를 넣을 때는 넣은 횟수를 1 올린다. 매일 점검이나 계정 삭제 전 보관은 처음 보는 이름만 더한다
export async function recordFoodNames(
  names: string[],
  { counted = true, db = getPool() }: { counted?: boolean; db?: Db } = {},
): Promise<number> {
  const missing = namesWithoutIcon(names);
  if (missing.length === 0) return 0;
  await db.query(
    `INSERT INTO food_name_misses (name)
     SELECT unnest($1::text[])
     ON CONFLICT (name) DO UPDATE SET
       seen_count = food_name_misses.seen_count + CASE WHEN $2 THEN 1 ELSE 0 END,
       last_seen_at = CASE WHEN $2 THEN now() ELSE food_name_misses.last_seen_at END`,
    [missing, counted],
  );
  return missing.length;
}

// 지금 냉장고에 있는 이름 중 아직 모으지 않은 것을 더한다 (이 기능 전에 넣은 식재료까지 빠짐없이)
export async function scanFoodNames(): Promise<number> {
  const { rows } = await getPool().query<{ name: string }>(
    `SELECT DISTINCT name FROM items`,
  );
  return recordFoodNames(
    rows.map(row => row.name),
    { counted: false },
  );
}

export interface FoodMiss {
  name: string;
  seenCount: number;
  firstSeenAt: string;
}

// 아직 그림이 없는 이름을 많이 넣은 순서로
export async function listFoodMisses(
  limit = FOOD_MISSES_SHOWN,
): Promise<FoodMiss[]> {
  const { rows } = await getPool().query<{
    name: string;
    seen_count: number;
    first_seen_at: Date;
  }>(
    `SELECT name, seen_count, first_seen_at FROM food_name_misses
     ORDER BY seen_count DESC, first_seen_at
     LIMIT 500`,
  );
  return rows
    .filter(row => foodIconFor(row.name) === null)
    .slice(0, limit)
    .map(row => ({
      name: row.name,
      seenCount: row.seen_count,
      firstSeenAt: row.first_seen_at.toISOString().slice(0, 10),
    }));
}

// 최근 hours시간 안에 처음 모은 이름 중 아직 그림이 없는 것 (밤 메일의 "새로 들어온" 칸)
export async function listNewFoodMisses(hours = 24): Promise<FoodMiss[]> {
  const { rows } = await getPool().query<{
    name: string;
    seen_count: number;
    first_seen_at: Date;
  }>(
    `SELECT name, seen_count, first_seen_at FROM food_name_misses
     WHERE first_seen_at > now() - make_interval(hours => $1)
     ORDER BY seen_count DESC, first_seen_at`,
    [hours],
  );
  return rows
    .filter(row => foodIconFor(row.name) === null)
    .map(row => ({
      name: row.name,
      seenCount: row.seen_count,
      firstSeenAt: row.first_seen_at.toISOString().slice(0, 10),
    }));
}

export async function hasFoodMissDigestSent(date: string): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `SELECT 1 FROM food_miss_digest_sends WHERE sent_on = $1::date`,
    [date],
  );
  return (rowCount ?? 0) > 0;
}

// 처음 기록했으면 true (매시간 실행이 겹쳐도 하루 한 번)
export async function recordFoodMissDigestSent(date: string): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `INSERT INTO food_miss_digest_sends (sent_on) VALUES ($1::date) ON CONFLICT DO NOTHING`,
    [date],
  );
  return rowCount === 1;
}
