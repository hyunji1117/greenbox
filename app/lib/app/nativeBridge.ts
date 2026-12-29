// app/lib/app/nativeBridge.ts
// 모바일 앱(웹뷰) 안에서 열렸는지 알고, 앱에 메시지를 보낸다
// 앱이 화면을 그리기 전에 window.GreenboxApp을 심는다 (mobile/src/bridge.ts와 같은 규약)

export interface GreenboxAppBridge {
  platform: 'ios' | 'android';
  version: string;
  post: (message: unknown) => void;
}

declare global {
  interface Window {
    GreenboxApp?: GreenboxAppBridge;
  }
}

export function nativeApp(): GreenboxAppBridge | null {
  if (typeof window === 'undefined') return null;
  return window.GreenboxApp ?? null;
}

export const isInNativeApp = () => nativeApp() !== null;

// 앱이면 앱의 공유 시트로 보낸다. 앱이 아니면 false (웹의 navigator.share를 쓴다)
export function shareViaApp(data: {
  title?: string;
  text?: string;
  url?: string;
}): boolean {
  const app = nativeApp();
  if (!app) return false;
  app.post({ type: 'share', ...data });
  return true;
}

// 첫 화면이 그려졌다고 앱에 알려 로딩 표시를 닫게 한다
export function notifyAppReady(): void {
  nativeApp()?.post({ type: 'ready' });
}

// 우리 사이트의 문서(개인정보처리방침 등)를 지금 화면을 떠나지 않고 위에 띄운다 (2026-12-15)
// 같은 창에서 넘어가면 돌아올 때 화면을 처음부터 다시 그려 보던 선반과 열린 시트가 사라진다
// - 앱: 앱 안 브라우저 창으로 연다 (닫기를 누르면 보던 화면 그대로)
// - 웹: 새 탭으로 연다. 문서 쪽 돌아가기 버튼이 이 탭을 닫는다 (popup=tab)
// 앱의 웹뷰는 새 창을 만들지 않고(setSupportMultipleWindows false) 같은 화면에서 열어 버리므로 target만으로는 안 된다
export function openOnTop(path: string): void {
  if (typeof window === 'undefined') return;
  const app = nativeApp();
  const url = new URL(path, window.location.origin);
  url.searchParams.set('popup', app ? 'app' : 'tab');
  if (app) {
    app.post({ type: 'open-external', url: url.toString() });
    return;
  }
  // noopener를 주면 새 탭이 스스로 닫히지 못하는 브라우저가 있어, 열고 나서 연결만 끊는다
  const opened = window.open(url.toString(), '_blank');
  if (opened) opened.opener = null;
  else window.location.assign(url.toString());
}
