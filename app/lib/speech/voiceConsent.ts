// app/lib/speech/voiceConsent.ts
// 목소리를 해외 AI(OpenAI)로 보내는 데 동의했는지. 처음 한 번 묻고 이 기기에 기억한다
// 서버 기록(선택 동의 2단계)이 생기면 그 기록으로 바꾼다

import { VOICE_POLICY_VERSION } from '@/app/lib/consent/policies';

export const VOICE_AGREED_KEY = 'greenbox_voice_agreed';

export interface VoiceConsentRequest {
  onAgree: () => void;
  onDecline: () => void;
}

let agreedNow = false;
let show: ((request: VoiceConsentRequest) => void) | null = null;

// 동의 시트를 그리는 곳(VoiceConsentHost)이 화면에 붙을 때 등록한다
export function registerVoiceConsent(
  handler: (request: VoiceConsentRequest) => void,
): () => void {
  show = handler;
  return () => {
    if (show === handler) show = null;
  };
}

export function hasVoiceConsent(): boolean {
  if (agreedNow) return true;
  try {
    return localStorage.getItem(VOICE_AGREED_KEY) === VOICE_POLICY_VERSION;
  } catch {
    return false;
  }
}

export function saveVoiceConsent(): void {
  agreedNow = true;
  try {
    localStorage.setItem(VOICE_AGREED_KEY, VOICE_POLICY_VERSION);
  } catch {
    // 저장하지 못해도 이번에는 동의한 것으로 진행한다
  }
}

// 동의했으면 바로 진행하고, 아니면 시트를 띄운다
// 시트의 "동의하고 말하기"를 누른 그 순간에 이어서 불러야 iOS가 녹음을 막지 않는다
export function withVoiceConsent(request: VoiceConsentRequest): void {
  if (hasVoiceConsent()) request.onAgree();
  else if (show) show(request);
  else request.onDecline();
}
