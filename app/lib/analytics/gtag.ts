// app/lib/analytics/gtag.ts
// GA4로 보내는 모든 호출이 이곳을 지난다. 테스트 기기 표시도 한 곳에서 붙인다.
// 이벤트 이름은 '대상_행동' 형태로 쓰고, 값은 정해진 선택지만 보낸다(품목 이름 같은 직접 입력값은 보내지 않는다)

'use client';

import type { FinishKind } from '@/app/lib/items/useFinishWithUndo';
import type { PushStatus } from '@/app/lib/push/subscribe';
import { isGuideTestOn, saveGuideTestOn } from '@/app/lib/testing/guideTest';

export type ItemAddSource =
  | 'fridge_quick_add'
  | 'add_form'
  | 'quick_add_items'
  | 'purchase'
  | 'photo';

type EventParams = {
  login_started: undefined;
  item_added: { source: ItemAddSource; count: number };
  item_finished: { kind: FinishKind };
  item_finish_undone: undefined;
  // 개수별 먹음 처리 (계란, 양파처럼 일부만 먹었을 때)
  item_partly_eaten: { count: number };
  comment_added: undefined;
  comment_edited: undefined;
  // 초간단 레시피. 재료 이름은 보내지 않는다
  recipe_made: undefined;
  // 레시피를 처음 쓸 때 해외 AI로 품목 이름을 보내는 데 동의
  recipe_consent_agreed: undefined;
  // 사진으로 등록을 처음 쓸 때 해외 AI로 사진을 보내는 데 동의
  photo_consent_agreed: undefined;
  recipe_opened: undefined;
  recipe_missing_added: { count: number };
  recipe_cooked: { finished: number };
  // 장보기 리스트에 담기 (찾기 결과나 사진 카드를 눌러서). 이름은 보내지 않는다
  grocery_item_added: undefined;
  // 개발 피드백 보내기. 글로 썼는지 말로 했는지만 보낸다
  // auto: 말을 마친 뒤 저절로(또는 지금 보내기로) 보냈는지
  feedback_sent: { input: 'text' | 'voice'; auto: boolean };
  // 품목 카드에서 바로 고치기. 무엇을 고쳤는지만 보낸다
  item_edited: { field: 'quantity' | 'expiry' | 'name' };
  // 잘못 넣은 식재료 지우기 (버림과 따로 센다). 어디서 지웠는지: 평소 상세, 자리 확정 화면
  item_deleted: { from: 'detail' | 'confirm' };
  // 계정 삭제 (지운 뒤에 보내므로 누구인지 없이 수만 센다)
  account_deleted: undefined;
  item_comments_opened: undefined;
  invite_link_revoked: undefined;
  grocery_favorite_saved: { count: number };
  grocery_favorite_loaded: { count: number };
  // 동의 화면과 계정
  consent_agreed: undefined;
  consent_declined: undefined;
  logged_out: undefined;
  nickname_saved: undefined;
  // 안내 (냉장고 바꾸기 / 함께 쓰는 사람)
  guide_shown: { guide: GuideName };
  guide_action: { guide: GuideName; action: 'primary' | 'close' };
  // 앱 설치
  install_link_shared: { method: 'share' | 'copy' };
  install_prompt_result: { outcome: 'accepted' | 'dismissed' };
  policy_notice_dismissed: undefined;
  // 새 버전 반영: 앱으로 돌아올 때 자동으로, 또는 안내의 새로 고침 버튼으로
  app_updated: { how: 'auto' | 'button' };
  // 실제 사용자 기기의 성능 지표 (CLS는 1000배 한 정수)
  web_vital: {
    metric_name: string;
    value: number;
    rating: 'good' | 'needs-improvement' | 'poor';
  };
  // 알림을 눌러 앱을 열었을 때. 문구 A/B 비교에 쓴다
  notification_opened: { kind: 'daily' | 'weekly'; variant: string };
  // 알림 설정. source: 처음 묻는 화면(first)인지 설정 화면(settings)인지
  notify_level_selected: {
    level: 'all' | 'watched' | 'none';
    source: 'first' | 'settings' | 'skip';
  };
  summary_time_changed: {
    kind: 'daily' | 'weekly';
    source: 'first' | 'settings';
  };
  item_watch_toggled: { watched: boolean };
  push_permission_result: { result: PushStatus | 'error' };
  // 냉장고 함께 쓰기. 냉장고 이름이나 사람 이름은 보내지 않는다
  invite_link_created: undefined;
  invite_link_shared: { method: 'share' | 'copy' };
  join_page_viewed: { state: JoinPageState };
  join_requested: { result: 'pending' | 'member' };
  join_approved: undefined;
  join_rejected: undefined;
  member_removed: undefined;
  fridge_left: undefined;
  fridge_switched: undefined;
  fridge_renamed: undefined;
  // 선반 보기 베타 (docs/decisions/0012). variant/view로 목록과 선반을 나눠 본다
  experiment_exposed: { experiment: string; variant: string };
  shelf_view_toggled: {
    view: 'list' | 'shelf';
    by: 'owner' | 'member';
    join_rank: number;
  };
  // 단위 고르기. suggested: 이름으로 추천한 단위를 그대로 골랐는지
  item_unit_set: { unit: string; suggested: boolean };
  // 가족 게시판. 메모 글은 보내지 않고 글자 수와 개수만 보낸다
  // recent: 최근 하루 안에 가족이 새로 쓴 글과 댓글 수 (2026-11-30, 확인 전 메모 수 대신)
  board_opened: { count: number; recent: number };
  board_note_created: { length: number };
  // 알림장: 체크리스트 대신 글과 댓글 (2026-11-30). 확인(줄 긋기)은 없어짐
  board_note_edited: undefined;
  board_note_deleted: undefined;
  board_comment_created: undefined;
  board_comment_edited: undefined;
  board_comment_deleted: undefined;
  // method: 버튼으로 열고 닫았는지, 냉장고 위에서 밀었는지, 화면 끝에서 밀었는지(닫기만)
  fridge_doors_opened: { method: 'button' | 'swipe' };
  fridge_doors_closed: { method: 'button' | 'swipe' | 'edge' };
  // 선반 보기 정식 전환: 앱이 선반 없는 품목을 놓은 수, 사람이 그 자리를 확인했는지 옮겼는지
  shelf_auto_placed: { count: number };
  shelf_auto_checked: { result: 'kept' | 'moved' };
  // 정식 전환 안내를 끝까지 넘겼을 때 (그때 배치할 식재료 수)
  shelf_auto_prompt_done: { count: number };
  shelf_opened: {
    category: string;
    shelf: number | 'unassigned';
    count: number;
  };
  item_shelf_set: {
    category: string;
    from: number | 'unassigned';
    to: number | 'unassigned';
    // 다른 칸으로 옮겼을 때 그 칸 (2026-11-22)
    to_category?: string;
  };
  shelf_count_changed: {
    category: string;
    count: number;
    action: 'add' | 'remove';
  };
  // 선반 보기 아래 영역: 오늘 뭐 먹지에서 요리를 열고, 빠진 재료를 장보기에 담았는지
  // (홈의 AI 레시피 이벤트 recipe_*와 나눠 본다)
  meal_suggestion_opened: { recipe: string; rank: number; uses_soon: number };
  meal_suggestion_missing_added: { recipe: string; count: number };
  urgent_item_opened: { reason: 'expiry' | 'low_stock' };
  // 통계의 먹은 음식(위)과 버린 음식(쓰레기통): 들여다보기, 목록, 냉장고로 꺼내기
  food_bin_opened: { bin: 'eaten' | 'discarded'; count: number };
  food_bin_list_opened: { bin: 'eaten' | 'discarded' };
  finished_item_restored: { from: 'eaten' | 'discarded' };
};

export type GuideName =
  | 'fridge_switch'
  | 'owner_members'
  | 'members_count'
  // 선반 보기 업데이트 안내: 냉장실 문의 알림장, 밀어서 문 닫기
  | 'shelf_board'
  | 'door_swipe'
  // 선반 둘러보기: 선반 열기 → 넣기 → 사진과 음성 → 선반 옮기기 → 먹음과 되돌리기 → 통계
  | 'shelf_tour'
  // 선반 목록의 점선 카드(앱이 놓은 자리) 확정 안내
  | 'shelf_auto_confirm';

export type JoinPageState =
  | 'invalid'
  | 'signed_out'
  | 'needs_consent'
  | 'member'
  | 'can_request';

export type EventName = keyof EventParams;

// 사무실 밖(모바일 데이터 등)에서 테스트하는 기기는 주소에 ?internal=on을 한 번 붙여 열면 표시가 남는다
// ?internal=off로 해제한다. 설치한 앱처럼 주소를 바꾸기 어려우면 설정 화면의 스위치로 켜고 끈다
export const INTERNAL_FLAG_KEY = 'greenbox_internal_traffic';

export interface TrafficParams {
  debug_mode?: true;
}

// 개발 환경과 표시한 기기는 개발자 트래픽(debug_mode)으로 보내 보고서에서는 빠지고 DebugView에서는 보이게 한다.
// 내부 트래픽(traffic_type=internal)은 DebugView까지 지워 이벤트 확인이 안 되므로 사무실 IP 규칙에만 맡긴다
export function resolveTrafficParams(
  search: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
  isDev: boolean,
): TrafficParams {
  let flagged = false;
  try {
    const value = new URLSearchParams(search).get('internal');
    if (value === 'on') storage?.setItem(INTERNAL_FLAG_KEY, '1');
    if (value === 'off') storage?.removeItem(INTERNAL_FLAG_KEY);
    flagged = storage?.getItem(INTERNAL_FLAG_KEY) === '1';
  } catch {
    // 저장소를 막은 브라우저는 표시 없이 일반 트래픽으로 둔다
  }
  return isDev || flagged ? { debug_mode: true } : {};
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

// gtag.js가 아직 안 받아져도 호출 순서대로 쌓였다가 처리된다
// 인자는 아래 arguments로 넘기므로 이름만 둔다
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function gtag(..._args: unknown[]): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer ?? [];
  // gtag.js는 배열이 아닌 arguments 객체를 받아야 명령으로 인식한다
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

let initializedId: string | null = null;

// 설정보다 이벤트가 먼저 쌓이면 보낼 곳이 없어 버려지므로, 첫 페이지 조회 전에 한 번만 설정한다.
// 페이지 조회는 주소가 바뀔 때마다 직접 보내므로 자동 전송은 끈다
export function initAnalytics(gaId: string): void {
  if (initializedId === gaId) return;
  initializedId = gaId;
  applyGuideTestOptOut();
  const traffic = resolveTrafficParams(
    window.location.search,
    safeLocalStorage(),
    process.env.NODE_ENV === 'development',
  );
  gtag('js', new Date());
  // debug_mode는 설정에 넣어야 자동 수집 이벤트(스크롤 등)까지 함께 표시된다
  gtag('config', gaId, {
    send_page_view: false,
    // 첫 페이지 조회 전에 생기는 자동 이벤트에도 초대 코드가 담기지 않게 한다
    page_location: sanitizeUrl(window.location.href),
    page_referrer: sanitizeUrl(document.referrer),
    ...traffic,
  });
}

// 설치한 앱은 다시 열어도 페이지를 새로 불러오지 않을 수 있어, 테스트 기기 표시를 이벤트마다 다시 읽어 붙인다.
// 표시를 끈 기기는 아무것도 붙이지 않는다 (debug_mode: false도 개발자 트래픽으로 취급될 수 있음)
function liveTrafficParams(): TrafficParams {
  return process.env.NODE_ENV === 'development' || isInternalDevice()
    ? { debug_mode: true }
    : {};
}

// GA4로 보내는 주소에서 초대 코드와 로그인 값처럼 남이 쓰면 안 되는 값을 지운다 (2026-12-14, Play 심사 준비)
// 경로: /join/<초대 코드> -> /join/_ . 검색어: 탭과 유입 경로(utm_)만 남긴다 (challenge, redirect 등은 지움)
export function sanitizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  url.pathname = url.pathname.replace(/^\/join\/[^/]+/, '/join/_');
  const kept = new URLSearchParams();
  url.searchParams.forEach((value, key) => {
    if (key === 'tab' || key.startsWith('utm_')) kept.append(key, value);
  });
  url.search = kept.toString();
  url.hash = '';
  return url.toString();
}

export function trackPageView(url: string): void {
  if (!initializedId || isGuideTestOn()) return;
  const pageLocation = sanitizeUrl(url);
  // gtag.js가 스스로 보내는 이벤트(스크롤 등)도 브라우저 주소 대신 지운 주소를 쓰게 먼저 설정한다.
  // 직전 화면 주소(page_referrer)에도 초대 코드가 남으므로 함께 지운다
  gtag('set', {
    page_location: pageLocation,
    page_referrer: sanitizeUrl(document.referrer),
  });
  gtag('event', 'page_view', {
    page_location: pageLocation,
    page_title: document.title,
    ...liveTrafficParams(),
  });
}

export function track<N extends EventName>(
  name: N,
  ...params: EventParams[N] extends undefined ? [] : [EventParams[N]]
): void {
  if (!initializedId || isGuideTestOn()) return;
  gtag('event', name, { ...(params[0] ?? {}), ...liveTrafficParams() });
}

// 가이드 테스트(테스트 계정 전용)가 켜진 동안에는 이 기기에서 GA4로 아무것도 보내지 않는다.
// 직접 보내는 이벤트는 track과 trackPageView에서 거르고, gtag.js가 스스로 모으는 이벤트(스크롤 등)는
// GA가 정한 끄기 표시(window['ga-disable-측정ID'])로 막는다
function applyGuideTestOptOut(): void {
  if (typeof window === 'undefined' || !initializedId) return;
  (window as unknown as Record<string, unknown>)[
    `ga-disable-${initializedId}`
  ] = isGuideTestOn();
}

export function setGuideTestMode(on: boolean): void {
  saveGuideTestOn(on);
  applyGuideTestOptOut();
}

// 설정 화면의 테스트 기기 스위치. 켜면 다음 이벤트부터 바로 개발자 트래픽으로 보낸다
export function isInternalDevice(): boolean {
  try {
    return safeLocalStorage()?.getItem(INTERNAL_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setInternalDevice(on: boolean): void {
  try {
    const storage = safeLocalStorage();
    if (on) storage?.setItem(INTERNAL_FLAG_KEY, '1');
    else storage?.removeItem(INTERNAL_FLAG_KEY);
  } catch {
    // 저장소를 막은 브라우저는 표시할 수 없다
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// 테스트에서만 사용
export function resetAnalyticsForTest(): void {
  initializedId = null;
}
