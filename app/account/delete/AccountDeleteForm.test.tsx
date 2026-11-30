// app/account/delete/AccountDeleteForm.test.tsx

import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/lib/analytics/gtag', () => ({ track: vi.fn() }));

import AccountDeleteForm from './AccountDeleteForm';

const fetchMock = vi.fn();
const replace = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(window, 'location', {
    value: { ...window.location, replace },
    writable: true,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  replace.mockReset();
});

describe('AccountDeleteForm', () => {
  it('계정 삭제 계속을 누르면 시트로 한 번 더 묻고, 지우면 지웠어요 화면으로 간다', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    render(<AccountDeleteForm email="me@example.com" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '계정 삭제 계속' }));
    const sheet = screen.getByRole('dialog', { name: '계정을 삭제할까요?' });
    expect(sheet.textContent).toContain('me@example.com');
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '계정 삭제' }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/account/delete?done=1'),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/me',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ confirm: '계정 삭제' }),
      }),
    );
  });

  it('취소하면 지우지 않고, 실패하면 다시 시도하라고 알린다', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    render(<AccountDeleteForm />);
    fireEvent.click(screen.getByRole('button', { name: '계정 삭제 계속' }));
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '계정 삭제 계속' }));
    fireEvent.click(screen.getByRole('button', { name: '계정 삭제' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});
