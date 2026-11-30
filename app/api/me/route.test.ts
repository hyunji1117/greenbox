// @vitest-environment node
// app/api/me/route.test.ts

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: mocks.auth, signOut: mocks.signOut }));
vi.mock('@/app/lib/account/deleteAccount', () => ({
  deleteAccount: mocks.deleteAccount,
}));
vi.mock('@/app/lib/user/profile', () => ({ getMyProfile: vi.fn() }));

import { DELETE } from './route';

const remove = (body: unknown) =>
  DELETE(
    new Request('http://localhost/api/me', {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ registered: true, user: { id: '7' } });
  mocks.deleteAccount.mockResolvedValue({
    deleted: true,
    removedFridges: 1,
    handedOver: 0,
  });
});

describe('DELETE /api/me (계정 삭제)', () => {
  it('"계정 삭제"를 입력했으면 지우고 로그인 쿠키도 지운다', async () => {
    const res = await remove({ confirm: '계정 삭제' });
    expect(res.status).toBe(200);
    expect(mocks.deleteAccount).toHaveBeenCalledWith('7');
    expect(mocks.signOut).toHaveBeenCalledWith({ redirect: false });
  });

  it('확인 문구가 다르면 지우지 않는다', async () => {
    const res = await remove({ confirm: '삭제' });
    expect(res.status).toBe(400);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('로그인하지 않았으면 지우지 않는다', async () => {
    mocks.auth.mockResolvedValue(null);
    const res = await remove({ confirm: '계정 삭제' });
    expect(res.status).toBe(401);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });
});
