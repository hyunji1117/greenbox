// app/lib/speech/useSpeechInput.ts
// 말로 입력하기 (브라우저 음성 인식, 한국어). 지원하지 않는 브라우저에서는 isSupported가 false
// 크롬 계열은 녹음한 소리를 브라우저 회사 서버로 보내 글자로 바꾼다. 앱 서버에는 글자만 남는다
// 아이폰과 아이패드는 녹음해서 우리 서버를 거쳐 OpenAI가 글자로 바꾼다. 소리는 저장하지 않는다 (2026-12-29)

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from '@/app/lib/api/apiFetch';
import { isVoiceRecordingOpen } from '@/app/lib/consent/policies';
import {
  TranscribeResponseSchema,
  type SpeechKind,
  type SpokenItem,
} from '@/app/lib/schemas/transcribe';
import { isAppleMobile } from '@/app/lib/speech/keyboardMic';
import {
  canRecord,
  startRecording,
  type Recording,
} from '@/app/lib/speech/recorder';
import { withVoiceConsent } from '@/app/lib/speech/voiceConsent';

// TypeScript 기본 타입에 아직 없는 부분만 선언한다
interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => Recognition;

function getRecognition(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export type SpeechError = 'denied' | 'no-speech' | 'failed' | 'keyboard';

export const SPEECH_ERROR_TEXT: Record<SpeechError, string> = {
  denied: '마이크 사용이 막혀 있어요. 브라우저 설정에서 마이크를 허용해 주세요',
  'no-speech': '말소리를 듣지 못했어요. 다시 눌러 말해 주세요',
  failed: '음성으로 찾지 못했어요. 글자로 찾아 주세요',
  keyboard: '지금은 키보드의 마이크로 말해 주세요',
};

// 인식된 문장 끝의 마침표, 물음표 등을 떼어 검색어로 쓴다
export function toSearchText(transcript: string): string {
  return transcript
    .trim()
    .replace(/[.,!?。]+$/u, '')
    .trim();
}

// 녹음을 base64 본문으로 바꾼다 (data: 접두어는 뗀다)
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

interface SpeechOptions {
  // 알아듣기 힌트 (선반 고르기 답)
  kind?: SpeechKind;
  // 녹음하는 가장 긴 시간
  maxMs?: number;
  // 말한 뒤 이만큼 조용하면 끝낸다. 재료 이름처럼 짧은 말은 바로 써지게 짧게 둔다
  silenceMs?: number;
}

// 아이폰과 아이패드는 브라우저 음성 인식이 두 번째부터 듣지 못해, 녹음해서 서버에서 글자로 바꾼다
// 녹음할 수 없거나, 동의하지 않았거나, 한도를 넘으면 키보드의 마이크를 안내한다 (usesKeyboard)
export function useSpeechInput(
  // item: 서버가 이름, 수량, 단위를 알아냈을 때 (아이폰에서 식재료를 넣을 때)
  onText: (text: string, item?: SpokenItem) => void,
  { kind = 'general', maxMs = 8000, silenceMs = 800 }: SpeechOptions = {},
) {
  const [isSupported, setIsSupported] = useState(false);
  const [usesKeyboard, setUsesKeyboard] = useState(false);
  const [isListening, setIsListening] = useState(false);
  // 다 듣고 글자로 바꾸는 중 (이때도 isListening은 true)
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<SpeechError | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const recordingRef = useRef<Recording | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  // 서버가 그린 화면과 맞추기 위해 지원 여부는 화면이 붙은 뒤에 확인한다
  useEffect(() => {
    const isApple = isAppleMobile();
    const records = isApple && isVoiceRecordingOpen() && canRecord();
    setUsesKeyboard(isApple && !records);
    setIsSupported(isApple ? records : Boolean(getRecognition()));
    return () => {
      recognitionRef.current?.abort();
      recordingRef.current?.cancel();
      requestRef.current?.abort();
    };
  }, []);

  // 듣던 말을 버리고 끝낸다
  const cancel = useCallback(() => {
    recognitionRef.current?.abort();
    recordingRef.current?.cancel();
    requestRef.current?.abort();
    recordingRef.current = null;
    requestRef.current = null;
    setIsTranscribing(false);
    setIsListening(false);
  }, []);

  // 여기까지 들은 말을 쓴다. 글자로 바꾸는 중에 다시 누르면 그만둔다
  const stop = useCallback(() => {
    if (requestRef.current) cancel();
    else if (recordingRef.current) recordingRef.current.stop();
    else recognitionRef.current?.stop();
  }, [cancel]);

  const switchToKeyboard = useCallback(() => {
    setIsSupported(false);
    setUsesKeyboard(true);
  }, []);

  const transcribe = useCallback(
    async (blob: Blob) => {
      const controller = new AbortController();
      requestRef.current = controller;
      setIsTranscribing(true);
      let nextError: SpeechError | null = null;
      try {
        const { text, item } = await apiFetch(
          '/api/speech/transcribe',
          TranscribeResponseSchema,
          {
            method: 'POST',
            signal: controller.signal,
            body: {
              audio: await toBase64(blob),
              mediaType: blob.type.split(';')[0],
              kind,
              agreed: true,
            },
          },
        );
        if (controller.signal.aborted) return;
        const spoken = toSearchText(text);
        if (spoken) onTextRef.current(spoken, item);
        else nextError = 'no-speech';
      } catch (reason) {
        if (controller.signal.aborted) return;
        nextError = 'failed';
        // 오늘 한도를 넘었거나 기능이 꺼져 있으면 다시 눌러도 안 되므로 키보드로 바꾼다
        if (reason instanceof ApiError && [429, 503].includes(reason.status)) {
          switchToKeyboard();
          nextError = 'keyboard';
        }
      }
      requestRef.current = null;
      setIsTranscribing(false);
      setError(nextError);
      setIsListening(false);
    },
    [kind, switchToKeyboard],
  );

  const record = useCallback(() => {
    setError(null);
    setIsListening(true);
    let isStopped = false;
    const recording = startRecording({
      maxMs,
      silenceMs,
      onEnd: end => {
        recordingRef.current = null;
        if (end.kind === 'audio') {
          void transcribe(end.blob);
          return;
        }
        setIsListening(false);
        // 직접 멈췄는데 말이 없었으면 오류로 알리지 않는다
        if (end.kind === 'silent') setError(isStopped ? null : 'no-speech');
        else setError(end.kind);
      },
    });
    recordingRef.current = {
      cancel: recording.cancel,
      stop: () => {
        isStopped = true;
        recording.stop();
      },
    };
  }, [maxMs, silenceMs, transcribe]);

  const start = useCallback(() => {
    if (isAppleMobile()) {
      if (recordingRef.current || requestRef.current) return;
      withVoiceConsent({ onAgree: record, onDecline: switchToKeyboard });
      return;
    }
    const Ctor = getRecognition();
    if (!Ctor || recognitionRef.current) return;
    const recognition = new Ctor();
    recognition.lang = 'ko-KR';
    // 말하는 동안에도 글자가 바로 보이게 한다
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = event => {
      const transcript = Array.from(event.results)
        .map(result => result[0].transcript)
        .join('');
      onTextRef.current(toSearchText(transcript));
    };
    recognition.onerror = event => {
      setError(
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? 'denied'
          : event.error === 'no-speech'
            ? 'no-speech'
            : event.error === 'aborted'
              ? null
              : 'failed',
      );
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
    };
    recognitionRef.current = recognition;
    setError(null);
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError('failed');
    }
  }, [record, switchToKeyboard]);

  return {
    isSupported,
    usesKeyboard,
    isListening,
    isTranscribing,
    error,
    start,
    stop,
    cancel,
  };
}
