// app/lib/account/deleteAccount.ts
// 계정 삭제 (2026-11-30, 구글 플레이 계정 삭제 정책, 0021). 한 트랜잭션으로 처리한다
// 1) 혼자 쓰는 냉장고는 지운다 (식재료, 메모, 초대 링크가 함께 지워진다)
//    지우기 전에 그 냉장고의 그림 없는 식재료 이름은 누가 넣었는지 없이 따로 남긴다 (food_name_misses)
// 2) 함께 쓰는 냉장고에서 내가 주인이면 가장 먼저 들어온 구성원에게 넘긴다 (냉장고 나가기와 같은 규칙)
// 3) 함께 쓰는 냉장고에 쓴 품목 댓글, 게시판 글과 댓글을 지운다. 내 글에 달린 가족 댓글도 함께 지워진다
//    (2026-12-05, 애플 계정 삭제 안내: 다른 사람에게 공유한 사용자 작성 콘텐츠도 지운다)
// 4) 사용자 행을 지운다. 로그인 정보, 동의 기록, 구성원 자격, 푸시 구독, 알림 설정, 의견, 레시피 기록은 함께 지워지고
//    함께 쓰는 냉장고의 식재료는 가족이 함께 쓰는 재고라 남기되 넣은 사람만 비운다 ("탈퇴한 구성원")

import { getPool } from '@/app/lib/db';
import { recordFoodNames } from '@/app/lib/foods/misses';

export interface DeleteAccountResult {
  deleted: boolean;
  // 함께 지운 혼자 쓰던 냉장고 수, 주인을 넘긴 냉장고 수 (기록용)
  removedFridges: number;
  handedOver: number;
}

// 함께 쓰는 냉장고에 내가 쓴 글 (혼자 쓰는 냉장고의 글은 냉장고와 함께 이미 지워졌다)
export const WRITTEN_BY_USER = [
  `DELETE FROM item_comments WHERE author_id = $1`,
  `DELETE FROM fridge_note_comments WHERE author_id = $1`,
  `DELETE FROM fridge_notes WHERE author_id = $1`,
] as const;

export async function deleteAccount(
  userId: string,
): Promise<DeleteAccountResult> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // 같은 냉장고의 다른 가족이 동시에 나가 아무도 남지 않는 경우를 막도록 내 냉장고 행을 잠근다
    const { rows: fridges } = await client.query<{
      fridge_id: string;
      role: 'owner' | 'member';
      others: number;
    }>(
      `SELECT m.fridge_id, m.role,
              (SELECT count(*) FROM fridge_members o
               WHERE o.fridge_id = m.fridge_id AND o.user_id <> m.user_id)::int AS others
       FROM fridge_members m JOIN fridges f ON f.id = m.fridge_id
       WHERE m.user_id = $1
       ORDER BY m.fridge_id
       FOR UPDATE OF f`,
      [Number(userId)],
    );
    const alone = fridges.filter(f => f.others === 0).map(f => f.fridge_id);
    const owned = fridges.filter(f => f.others > 0 && f.role === 'owner');

    if (alone.length > 0) {
      const { rows: names } = await client.query<{ name: string }>(
        `SELECT DISTINCT name FROM items WHERE fridge_id = ANY($1::bigint[])`,
        [alone],
      );
      await recordFoodNames(
        names.map(row => row.name),
        { counted: false, db: client },
      );
      await client.query(`DELETE FROM fridges WHERE id = ANY($1::bigint[])`, [
        alone,
      ]);
    }
    for (const fridge of owned) {
      await client.query(
        `UPDATE fridge_members SET role = 'owner'
         WHERE fridge_id = $1 AND user_id = (
           SELECT user_id FROM fridge_members
           WHERE fridge_id = $1 AND user_id <> $2
           ORDER BY joined_at, user_id LIMIT 1
         )`,
        [fridge.fridge_id, Number(userId)],
      );
    }
    // 댓글부터 지운다. 글을 지우면 그 글의 댓글은 ON DELETE CASCADE로 함께 지워진다
    for (const sql of WRITTEN_BY_USER) {
      await client.query(sql, [Number(userId)]);
    }
    const { rowCount } = await client.query(`DELETE FROM users WHERE id = $1`, [
      Number(userId),
    ]);
    await client.query('COMMIT');
    return {
      deleted: Boolean(rowCount),
      removedFridges: alone.length,
      handedOver: owned.length,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
