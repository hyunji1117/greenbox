// app/components/common/VoicePanel.test.tsx

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VoicePanel from './VoicePanel';

afterEach(cleanup);
const setup = (isTranscribing = false, heard = '') => {
  const onDone = vi.fn();
  const onCancel = vi.fn();
  render(
    <VoicePanel
      isOpen
      isTranscribing={isTranscribing}
      heard={heard}
      hint="식재료 이름을 말해 주세요"
      onDone={onDone}
      onCancel={onCancel}
    />,
  );
  return { onDone, onCancel };
};

describe('VoicePanel', () => {
  it('듣는 중임을 알리고, 들린 말이 있으면 안내 대신 보여 준다', async () => {
    setup();
    expect(screen.getByText('듣고 있어요')).toBeTruthy();
    expect(screen.getByText('식재료 이름을 말해 주세요')).toBeTruthy();
    cleanup();
    setup(false, '우유');
    expect(await screen.findByText('우유')).toBeTruthy();
    expect(screen.queryByText('식재료 이름을 말해 주세요')).toBeNull();
  });

  it('큰 마이크는 들은 말을 쓰고, 취소와 Esc는 버린다', () => {
    const { onDone, onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: '다 말했어요' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('글자로 바꾸는 동안에는 마이크 대신 기다려 달라고 알린다', () => {
    setup(true);
    expect(screen.getByText('알아듣고 있어요')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '다 말했어요' })).toBeNull();
  });
});
