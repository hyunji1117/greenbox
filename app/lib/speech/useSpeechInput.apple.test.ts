// app/lib/speech/useSpeechInput.apple.test.ts
// 아이폰과 아이패드: 녹음해서 서버에서 글자로 바꾸기

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/app/lib/api/apiFetch';
import type { RecordingEnd } from './recorder';
import { useSpeechInput } from './useSpeechInput';

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  agrees: true,
  end: null as null | ((end: RecordingEnd) => void),
  stop: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock('@/app/lib/api/apiFetch', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/api/apiFetch')>()),
  apiFetch: mocks.apiFetch,
}));
vi.mock('./keyboardMic', () => ({ isAppleMobile: () => true }));
vi.mock('./voiceConsent', () => ({
  withVoiceConsent: (ask: { onAgree: () => void; onDecline: () => void }) =>
    mocks.agrees ? ask.onAgree() : ask.onDecline(),
}));
vi.mock('./recorder', () => ({
  canRecord: () => true,
  startRecording: ({ onEnd }: { onEnd: (end: RecordingEnd) => void }) => {
    mocks.end = onEnd;
    return { stop: mocks.stop, cancel: mocks.cancel };
  },
}));

const audio: RecordingEnd = {
  kind: 'audio',
  blob: new Blob(['hi'], { type: 'audio/mp4; codecs=mp4a.40.2' }),
};
const setup = () => {
  const onText = vi.fn();
  return { onText, ...renderHook(() => useSpeechInput(onText)) };
};

beforeEach(() => {
  // 방침이 시행된 뒤에만 녹음이 열린다
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-30T09:00:00+09:00'));
  mocks.agrees = true;
  mocks.end = null;
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useSpeechInput (아이폰)', () => {
  it('여러 번 눌러도 매번 녹음해 알아들은 글자를 넘긴다', async () => {
    const { result, onText } = setup();
    for (const word of ['우유', '두부']) {
      mocks.apiFetch.mockResolvedValueOnce({ text: `${word}.` });
      act(() => result.current.start());
      expect(result.current.isListening).toBe(true);
      act(() => mocks.end!(audio));
      expect(result.current.isTranscribing).toBe(true);
      await waitFor(() => expect(result.current.isListening).toBe(false));
      expect(onText).toHaveBeenLastCalledWith(word, undefined);
    }
    expect(mocks.apiFetch.mock.calls[0][2].body).toEqual({
      audio: btoa('hi'),
      mediaType: 'audio/mp4',
      kind: 'general',
      agreed: true,
    });
  });

  it('동의하지 않으면 녹음하지 않고 키보드의 마이크로 바꾼다', () => {
    mocks.agrees = false;
    const { result } = setup();
    act(() => result.current.start());
    expect(mocks.end).toBeNull();
    expect(result.current.usesKeyboard).toBe(true);
    expect(result.current.isSupported).toBe(false);
  });

  it('오늘 한도를 넘으면 키보드로 바꾸고, 잠깐 실패한 것이면 다시 누를 수 있게 둔다', async () => {
    const { result } = setup();
    mocks.apiFetch.mockRejectedValueOnce(new ApiError(502, '', null));
    act(() => result.current.start());
    act(() => mocks.end!(audio));
    await waitFor(() => expect(result.current.error).toBe('failed'));
    expect(result.current.isSupported).toBe(true);

    mocks.apiFetch.mockRejectedValueOnce(new ApiError(429, '', null));
    act(() => result.current.start());
    act(() => mocks.end!(audio));
    await waitFor(() => expect(result.current.usesKeyboard).toBe(true));
    expect(result.current.error).toBe('keyboard');
  });

  it('말이 없으면 보내지 않고, 화면을 떠나면 녹음을 버린다', () => {
    const { result, unmount } = setup();
    act(() => result.current.start());
    act(() => mocks.end!({ kind: 'silent' }));
    expect(result.current.error).toBe('no-speech');
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    act(() => result.current.start());
    unmount();
    expect(mocks.cancel).toHaveBeenCalled();
  });
});
