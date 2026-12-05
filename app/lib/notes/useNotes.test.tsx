// app/lib/notes/useNotes.test.tsx
// 함께 쓰는 냉장고의 알림장은 화면을 보는 동안에도 다시 읽는다 (2026-12-05)

import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  members: 2,
}));

vi.mock('@/app/lib/api/apiFetch', () => ({ apiFetch: mocks.apiFetch }));
vi.mock('@/app/lib/analytics/gtag', () => ({ track: vi.fn() }));
vi.mock('@/app/lib/fridges/useCurrentFridge', () => ({
  useCurrentFridge: () => ({
    data: { id: '7', members: Array.from({ length: mocks.members }) },
  }),
}));

import { NOTES_SHARED_REFRESH_MS, useNotes } from './useNotes';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mocks.apiFetch.mockReset();
  mocks.apiFetch.mockResolvedValue([]);
});

afterEach(() => vi.useRealTimers());

describe('useNotes', () => {
  it('함께 쓰는 냉장고면 15초마다 다시 읽어 가족이 지운 글이 새로고침 없이 사라진다', async () => {
    mocks.members = 2;
    renderHook(() => useNotes(true), { wrapper });
    await waitFor(() => expect(mocks.apiFetch).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTES_SHARED_REFRESH_MS);
    });
    await waitFor(() => expect(mocks.apiFetch).toHaveBeenCalledTimes(2));
  });

  it('혼자 쓰는 냉장고면 주기적으로 다시 읽지 않는다', async () => {
    mocks.members = 1;
    renderHook(() => useNotes(true), { wrapper });
    await waitFor(() => expect(mocks.apiFetch).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTES_SHARED_REFRESH_MS * 2);
    });
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
  });
});
