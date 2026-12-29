// app/components/fridge/PhotoConsentSheet.test.tsx
// 사진을 AI로 보내기 전에 동의를 받는다 (Play 사용자 데이터 정책, 2026-12-14)

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHOTO_POLICY_VERSION } from '@/app/lib/consent/policies';
import { PHOTO_AGREED_KEY, usePhotoConsent } from './PhotoConsentSheet';

vi.mock('@/app/lib/analytics/gtag', () => ({ track: vi.fn() }));

function Harness({ openCamera }: { openCamera: () => void }) {
  const consent = usePhotoConsent(openCamera);
  return (
    <>
      <button type="button" onClick={consent.request}>
        사진으로 찾기
      </button>
      {consent.sheet}
    </>
  );
}

const camera = () => fireEvent.click(screen.getByText('사진으로 찾기'));

describe('usePhotoConsent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('처음에는 카메라를 열지 않고 Anthropic으로 보낸다고 먼저 알린다', () => {
    const openCamera = vi.fn();
    render(<Harness openCamera={openCamera} />);
    camera();
    expect(openCamera).not.toHaveBeenCalled();
    expect(screen.getByText(/Anthropic\(미국\)/)).toBeTruthy();
  });

  it('다음에를 누르면 카메라를 열지 않는다', () => {
    const openCamera = vi.fn();
    render(<Harness openCamera={openCamera} />);
    camera();
    fireEvent.click(screen.getByText('다음에'));
    expect(openCamera).not.toHaveBeenCalled();
    expect(localStorage.getItem(PHOTO_AGREED_KEY)).toBeNull();
  });

  it('동의하면 그 자리에서 카메라를 열고, 다음부터(다시 찍기 포함)는 묻지 않는다', () => {
    const openCamera = vi.fn();
    render(<Harness openCamera={openCamera} />);
    camera();
    fireEvent.click(screen.getByText('동의하고 계속'));
    expect(openCamera).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(PHOTO_AGREED_KEY)).toBe(PHOTO_POLICY_VERSION);

    camera();
    expect(openCamera).toHaveBeenCalledTimes(2);
  });

  it('이 기기에서 이미 동의했으면 바로 카메라를 연다', () => {
    localStorage.setItem(PHOTO_AGREED_KEY, PHOTO_POLICY_VERSION);
    const openCamera = vi.fn();
    render(<Harness openCamera={openCamera} />);
    camera();
    expect(openCamera).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('동의하고 계속')).toBeNull();
  });
});
