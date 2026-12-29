// @vitest-environment node
// app/api/speech/transcribe/route.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentPolicyVersion } from '@/app/lib/consent/policies';
import { POST } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  transcribe: vi.fn(),
  understand: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/app/lib/speech/transcribe', () => ({
  transcribe: mocks.transcribe,
}));
vi.mock('@/app/lib/speech/understandItem', () => ({
  understandItem: mocks.understand,
}));

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/speech/transcribe', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
const speech = {
  audio: 'aGVsbG8=',
  mediaType: 'audio/mp4',
  kind: 'general',
  agreed: true,
};

let userId = 500;
beforeEach(() => {
  vi.clearAllMocks();
  // 방침이 시행된 뒤에만 녹음을 받는다
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-30T09:00:00+09:00'));
  userId += 1;
  mocks.auth.mockResolvedValue({
    registered: true,
    consentVersion: currentPolicyVersion(),
    user: { id: String(userId) },
  });
  mocks.transcribe.mockResolvedValue({ status: 'ok', text: '우유.' });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/speech/transcribe', () => {
  it('로그인하지 않았거나, 동의가 없거나, 형식이 다르면 목소리를 보내지 않는다', async () => {
    expect((await post({ ...speech, agreed: undefined })).status).toBe(400);
    expect((await post({ ...speech, mediaType: 'video/mp4' })).status).toBe(
      400,
    );
    mocks.auth.mockResolvedValue(null);
    expect((await post(speech)).status).toBe(401);
    expect(mocks.transcribe).not.toHaveBeenCalled();
  });

  it('방침이 시행되기 전에는 목소리를 보내지 않는다', async () => {
    vi.setSystemTime(new Date('2026-12-29T23:59:59+09:00'));
    expect((await post(speech)).status).toBe(503);
    expect(mocks.transcribe).not.toHaveBeenCalled();
  });

  it('알아들은 글자를 돌려준다', async () => {
    const res = await post(speech);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: '우유.' });
    expect(mocks.transcribe).toHaveBeenCalledWith(
      'aGVsbG8=',
      'audio/mp4',
      'general',
    );
  });

  it('식재료를 넣는 말이면 이름, 수량, 단위도 돌려주고, 알아내지 못하면 글자만 준다', async () => {
    const item = { name: '양파', quantity: 3, unit: '개' };
    mocks.understand.mockResolvedValueOnce(item).mockResolvedValueOnce(null);
    const food = { ...speech, kind: 'food' };
    expect(await (await post(food)).json()).toEqual({ text: '우유.', item });
    expect(await (await post(food)).json()).toEqual({ text: '우유.' });
    await post(speech);
    expect(mocks.understand).toHaveBeenCalledTimes(2);
  });

  it('키가 없으면 503, 실패하면 502, 하루 한도를 넘으면 429', async () => {
    mocks.transcribe.mockResolvedValueOnce({ status: 'unavailable' });
    expect((await post(speech)).status).toBe(503);
    mocks.transcribe.mockResolvedValueOnce({ status: 'failed' });
    expect((await post(speech)).status).toBe(502);
    for (let i = 0; i < 18; i += 1) await post(speech);
    expect((await post(speech)).status).toBe(429);
  });
});
