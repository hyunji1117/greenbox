// @vitest-environment node
// app/lib/foods/missDigest.test.ts

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  hasFoodMissDigestSent: vi.fn(),
  recordFoodMissDigestSent: vi.fn(),
  scanFoodNames: vi.fn(),
  listNewFoodMisses: vi.fn(),
  listFoodMisses: vi.fn(),
}));
vi.mock('@/app/lib/foods/misses', () => mocks);

import { buildFoodMissDigestHtml, runFoodMissDigest } from './missDigest';

// 2026-11-30(월) 22:10 KST, 오전 9:10 KST
const TEN_PM = new Date('2026-11-30T13:10:00Z');
const NINE_AM = new Date('2026-11-30T00:10:00Z');

const coriander = { name: '모링가', seenCount: 3, firstSeenAt: '2026-11-30' };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.hasFoodMissDigestSent.mockResolvedValue(false);
  mocks.recordFoodMissDigestSent.mockResolvedValue(true);
  mocks.scanFoodNames.mockResolvedValue(0);
  mocks.listNewFoodMisses.mockResolvedValue([coriander]);
  mocks.listFoodMisses.mockResolvedValue([coriander]);
});

describe('runFoodMissDigest', () => {
  it('밤 10시대에 오늘 새로 들어온 그림 없는 식재료를 하루 한 번 보낸다', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const result = await runFoodMissDigest(TEN_PM, send);
    expect(result).toEqual({ status: 'sent', fresh: 1, backlog: 1 });
    expect(mocks.scanFoodNames).toHaveBeenCalled();
    expect(mocks.recordFoodMissDigestSent).toHaveBeenCalledWith('2026-11-30');
    expect(send.mock.calls[0][0].subject).toContain('그림 없는 식재료 1개');
  });

  it('밤 10시대가 아니면 보내지 않는다', async () => {
    const send = vi.fn();
    expect((await runFoodMissDigest(NINE_AM, send)).status).toBe('not_due');
    expect(send).not.toHaveBeenCalled();
  });

  it('오늘 새로 들어온 이름이 없으면 보내지 않고 오늘 점검은 끝낸다', async () => {
    mocks.listNewFoodMisses.mockResolvedValue([]);
    const send = vi.fn();
    const result = await runFoodMissDigest(TEN_PM, send);
    expect(result.status).toBe('no_new');
    expect(send).not.toHaveBeenCalled();
    expect(mocks.recordFoodMissDigestSent).toHaveBeenCalled();
  });

  it('이미 보낸 날에는 다시 보내지 않는다', async () => {
    mocks.hasFoodMissDigestSent.mockResolvedValue(true);
    const send = vi.fn();
    expect((await runFoodMissDigest(TEN_PM, send)).status).toBe('already_sent');
    expect(send).not.toHaveBeenCalled();
  });
});

describe('buildFoodMissDigestHtml', () => {
  it('새 이름, 밀린 목록, 그림 규격을 보여 주고 이름의 HTML은 글자로 둔다', () => {
    const html = buildFoodMissDigestHtml(
      [{ name: '<b>젤리</b>', seenCount: 1, firstSeenAt: '2026-11-30' }],
      [coriander],
    );
    expect(html).toContain('오늘 새로 들어온 그림 없는 식재료 (1개)');
    expect(html).toContain('&lt;b&gt;젤리&lt;/b&gt;');
    expect(html).toContain('128x128 PNG');
  });
});
