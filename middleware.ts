// middleware.ts
// 로그인 필수: 로그인과 현재 방침 동의가 없으면 /login 또는 /consent로 보낸다.
// 판단 기준은 auth.config.ts의 authorized 콜백.

import NextAuth from 'next-auth';
import { authConfig } from './auth.config';

export default NextAuth(authConfig).auth;

export const config = {
  // 로그인 없이 열려야 하는 경로는 제외한다
  // api: 각 API가 직접 처리 / privacy: 동의 전에 읽어야 함 / install: PWA 설치 안내
  // join: 초대 링크. 로그인 전에도 열려야 하고, 화면이 로그인과 동의 상태를 직접 확인한다
  // mobile/: 모바일 앱이 시스템 브라우저로 여는 로그인 시작 화면 (로그인 전에 열려야 함)
  // account/delete: 계정 삭제 안내 (구글 플레이 정책상 로그인 없이 열려야 함. 화면이 로그인 상태를 직접 확인한다)
  // 그 외 PWA 파일(manifest, 서비스워커)과 정적 파일
  matcher: [
    '/((?!api|_next/static|_next/image|privacy|install|join/|mobile/|account/delete|manifest\\.json|sw\\.js|workbox-|worker-|.*\\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|txt|xml)$).*)',
  ],
};
