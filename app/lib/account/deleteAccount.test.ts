// app/lib/account/deleteAccount.test.ts
// 계정 삭제 순서: 함께 쓰는 냉장고에 쓴 글을 지운 뒤 사용자 행을 지운다 (2026-12-05)

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queries: [] as { sql: string; params?: unknown[] }[],
  fridges: [] as { fridge_id: string; role: string; others: number }[],
}));

vi.mock('@/app/lib/db', () => ({
  getPool: () => ({
    connect: async () => ({
      query: async (sql: string, params?: unknown[]) => {
        mocks.queries.push({ sql, params });
        if (sql.includes('FROM fridge_members m'))
          return { rows: mocks.fridges };
        if (sql.includes('SELECT DISTINCT name')) return { rows: [] };
        if (sql.startsWith('DELETE FROM users'))
          return { rowCount: 1, rows: [] };
        return { rows: [], rowCount: 0 };
      },
      release: () => {},
    }),
  }),
}));

vi.mock('@/app/lib/foods/misses', () => ({ recordFoodNames: vi.fn() }));

import { deleteAccount, WRITTEN_BY_USER } from './deleteAccount';

const sqls = () => mocks.queries.map(q => q.sql.trim());

beforeEach(() => {
  mocks.queries = [];
  mocks.fridges = [{ fridge_id: '7', role: 'member', others: 2 }];
});

describe('deleteAccount', () => {
  it('함께 쓰는 냉장고에 쓴 품목 댓글, 게시판 댓글과 글을 사용자보다 먼저 지운다', async () => {
    const result = await deleteAccount('42');
    expect(result.deleted).toBe(true);

    const order = sqls();
    const userAt = order.findIndex(s => s.startsWith('DELETE FROM users'));
    for (const sql of WRITTEN_BY_USER) {
      const at = order.indexOf(sql);
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(userAt);
      expect(mocks.queries[at].params).toEqual([42]);
    }
    expect(order.at(-1)).toBe('COMMIT');
  });

  it('품목은 지우지 않는다 (넣은 사람만 비워 가족 냉장고에 남긴다)', async () => {
    await deleteAccount('42');
    expect(sqls().some(s => s.startsWith('DELETE FROM items'))).toBe(false);
  });
});
