// @vitest-environment node
// app/api/recipes/[id]/image/[slot]/route.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentPolicyVersion } from '@/app/lib/consent/policies';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  generateSheetImage: vi.fn(),
  cutSheet: vi.fn(),
  getRecipe: vi.fn(),
  getRecipeImage: vi.fn(),
  saveRecipeImages: vi.fn(),
  countRecipeImages: vi.fn(),
  countGenerations: vi.fn(),
  recordGeneration: vi.fn(),
  locked: true,
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/app/lib/recipes/generateImage', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/recipes/generateImage')>()),
  generateSheetImage: mocks.generateSheetImage,
}));
vi.mock('@/app/lib/recipes/sheet', () => ({ cutSheet: mocks.cutSheet }));
vi.mock('@/app/lib/recipes/store', () => ({
  getRecipe: mocks.getRecipe,
  getRecipeImage: mocks.getRecipeImage,
  saveRecipeImages: mocks.saveRecipeImages,
  countRecipeImages: mocks.countRecipeImages,
  countGenerations: mocks.countGenerations,
  recordGeneration: mocks.recordGeneration,
  // 다른 서버가 잠금을 잡고 있는 경우는 mocks.locked = false
  withRecipeImageLock: async (_id: string, work: () => Promise<unknown>) =>
    mocks.locked ? { locked: true, value: await work() } : { locked: false },
}));

const get = (slot: string) =>
  GET(new Request(`http://localhost/api/recipes/9/image/${slot}`), {
    params: Promise.resolve({ id: '9', slot }),
  });

// 저장된 조각 (slot -> 내용). 만들기가 끝나면 채워진다
let saved: Map<number, Buffer>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.locked = true;
  saved = new Map();
  vi.stubEnv('RECIPE_PREVIEW_USER_IDS', '7');
  mocks.auth.mockResolvedValue({
    registered: true,
    consentVersion: currentPolicyVersion(),
    user: { id: '7' },
  });
  mocks.getRecipeImage.mockImplementation(async (_id: string, slot: number) =>
    saved.has(slot) ? { mime: 'image/webp', content: saved.get(slot) } : null,
  );
  mocks.countRecipeImages.mockImplementation(async () => saved.size);
  mocks.countGenerations.mockResolvedValue({ day: 0, month: 0 });
  mocks.getRecipe.mockResolvedValue({
    id: '9',
    title: '두부 부침',
    minutes: 10,
    caution: null,
    steps: [{ text: '두부를 썬다' }, { text: '두부를 굽는다' }],
    ingredients: [{ name: '두부', amount: '1모', have: true }],
  });
  mocks.generateSheetImage.mockResolvedValue({
    status: 'ok',
    mime: 'image/png',
    content: Buffer.from('sheet'),
  });
  mocks.cutSheet.mockImplementation(async (_image: Buffer, steps: number) =>
    Array.from({ length: steps + 1 }, (_, slot) => ({
      slot,
      mime: 'image/webp',
      content: Buffer.from(`piece-${slot}`),
    })),
  );
  mocks.saveRecipeImages.mockImplementation(
    async (_id: string, pieces: { slot: number; content: Buffer }[]) => {
      for (const p of pieces)
        if (!saved.has(p.slot)) saved.set(p.slot, p.content);
    },
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('/api/recipes/[id]/image/[slot]', () => {
  it('저장된 그림이 있으면 만들지 않고 돌려준다', async () => {
    saved.set(0, Buffer.from('abc'));
    const res = await get('0');
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(mocks.generateSheetImage).not.toHaveBeenCalled();
  });

  it('없으면 완성 사진과 단계를 한 장에 그려 모두 저장하고, 그림 1장으로 센다', async () => {
    const res = await get('2');
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('piece-2');
    expect(mocks.generateSheetImage).toHaveBeenCalledTimes(1);
    const prompt = mocks.generateSheetImage.mock.calls[0][0] as string;
    expect(prompt).toContain('Panel 1: 두부를 썬다');
    expect(prompt).toContain('Panel 2: 두부를 굽는다');
    // 남는 칸은 빈 도마
    expect(prompt).toContain('Panel 6: plain empty cutting board');
    expect(mocks.cutSheet).toHaveBeenCalledWith(Buffer.from('sheet'), 2);
    expect([...saved.keys()]).toEqual([0, 1, 2]);
    expect(mocks.recordGeneration).toHaveBeenCalledTimes(1);
  });

  it('한꺼번에 와도 한 번만 그린다', async () => {
    const responses = await Promise.all([get('0'), get('1'), get('2')]);
    expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
    expect(mocks.generateSheetImage).toHaveBeenCalledTimes(1);
    expect(mocks.recordGeneration).toHaveBeenCalledTimes(1);
  });

  it('완성 사진만 있는 예전 레시피는 단계 조각만 새로 저장한다', async () => {
    saved.set(0, Buffer.from('old-hero'));
    await get('1');
    expect(mocks.generateSheetImage).toHaveBeenCalledTimes(1);
    expect(saved.get(0)?.toString()).toBe('old-hero');
    expect(saved.get(1)?.toString()).toBe('piece-1');
  });

  it('다른 서버가 그리는 중이면 저장될 때까지 기다린다', async () => {
    vi.useFakeTimers();
    mocks.locked = false;
    const pending = get('1');
    await vi.advanceTimersByTimeAsync(1_500);
    saved.set(1, Buffer.from('from-other'));
    await vi.advanceTimersByTimeAsync(1_500);
    const res = await pending;
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('from-other');
    expect(mocks.generateSheetImage).not.toHaveBeenCalled();
  });

  it('기다려도 안 오면 503으로 끝낸다', async () => {
    vi.useFakeTimers();
    mocks.locked = false;
    const pending = get('1');
    await vi.advanceTimersByTimeAsync(41_000);
    expect((await pending).status).toBe(503);
  });

  it('그리지 못하면 실패를 남기고, 저장하지 않고 오류를 돌려준다', async () => {
    mocks.generateSheetImage.mockResolvedValue({ status: 'failed' });
    expect((await get('0')).status).toBe(502);
    expect(mocks.saveRecipeImages).not.toHaveBeenCalled();
    expect(mocks.recordGeneration.mock.calls).toEqual([
      ['7', 'image'],
      ['7', 'image_failed'],
    ]);
  });

  it('한 달 한도에 걸려도 그리지 않는다', async () => {
    mocks.countGenerations.mockResolvedValue({ day: 1, month: 150 });
    expect((await get('0')).status).toBe(429);
    expect(mocks.generateSheetImage).not.toHaveBeenCalled();
  });

  it('없는 단계나 하루 횟수 초과, 지정하지 않은 사람은 만들지 않는다', async () => {
    expect((await get('3')).status).toBe(404);
    mocks.countGenerations.mockResolvedValue({ day: 20, month: 20 });
    expect((await get('0')).status).toBe(429);
    mocks.countGenerations.mockResolvedValue({ day: 0, month: 0 });
    // 레시피를 넣은 방침(2026-11-09) 시행 전에는 지정한 사람만
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-08T21:00:00+09:00'));
    vi.stubEnv('RECIPE_PREVIEW_USER_IDS', '');
    expect((await get('0')).status).toBe(404);
    vi.useRealTimers();
    expect(mocks.generateSheetImage).not.toHaveBeenCalled();
  });
});
