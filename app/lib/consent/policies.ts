// app/lib/consent/policies.ts
// 동의 항목과 개인정보처리방침 버전 정의.
// 방침을 바꿀 때는 POLICY_RELEASES에 새 버전과 시행 시각을 추가한다 (시행 7일 전에는 배포해 둔다)
// 시행 전에는 앱 안 배너로 미리 알리고, 시행 시각이 지나면 다음 요청부터 바로 동의 화면으로 보낸다
// 원하는 사람만 쓰는 기능을 더하는 것처럼 다시 동의받을 필요가 없는 변경은 requiresConsent: false로 두고,
// 그 기능을 쓸 때 따로 동의를 받는다. 이때는 시행 뒤 7일 동안 앱 안 배너로 알린다

export interface PolicyRelease {
  // 시행일을 버전 이름으로 쓴다 (동의 기록의 policy_version에 저장)
  version: string;
  // 시행 시각 (한국 시간 자정)
  effectiveAt: string;
  // 다시 동의하는 사람에게 보여 줄 바뀐 점 (3줄 이내)
  changes: readonly string[];
  // false면 시행돼도 다시 동의를 받지 않는다 (없으면 true)
  requiresConsent?: boolean;
}

// 오래된 버전부터 적는다
export const POLICY_RELEASES: readonly PolicyRelease[] = [
  {
    version: '2026-10-02',
    effectiveAt: '2026-10-02T00:00:00+09:00',
    changes: [],
  },
  {
    version: '2026-11-05',
    effectiveAt: '2026-11-05T00:00:00+09:00',
    changes: [
      '냉장고 품목과 댓글을 기기가 아닌 서버에 저장해요',
      '가족과 냉장고를 함께 쓰면 구성원끼리 이름, 사진, 품목과 댓글이 보여요',
      '사진으로 등록하면 식재료를 찾기 위해 사진을 Anthropic(미국)에 보내요',
    ],
  },
  {
    version: '2026-11-06',
    effectiveAt: '2026-11-06T00:00:00+09:00',
    changes: [
      '의견 보내기로 보낸 내용을 서비스 개선에 쓰고 1년 뒤 지워요',
      '의견을 운영자 메일로 모아 보내기 위해 Resend(미국)를 써요',
    ],
    // 의견 보내기는 원하는 사람만 쓰고, 보낼 때 따로 동의를 받는다
    requiresConsent: false,
  },
  {
    version: '2026-11-09',
    effectiveAt: '2026-11-09T00:00:00+09:00',
    changes: [
      '레시피를 만들면 품목 이름을 Anthropic, OpenAI(미국)로 보내요',
      '먹은 개수와 알림을 눌러 연 기록을 함께 저장해요',
      '화면 오류와 성능 기록을 누구의 것인지 없이 90일 보관해요',
    ],
    // 레시피는 원하는 사람만 쓰고, 처음 만들거나 열 때 따로 동의를 받는다
    requiresConsent: false,
  },
  {
    version: '2026-11-15',
    effectiveAt: '2026-11-15T00:00:00+09:00',
    changes: [
      '냉장고 문 게시판에 남긴 메모와 확인한 사람을 가족에게 보여 줘요',
      '새 메모는 함께 쓰는 가족에게 알림으로 알려요',
      '품목 단위와 선반 보기 설정을 바꾼 사람과 시각을 저장해요',
    ],
    // 게시판과 선반 보기는 원하는 가족만 켜서 쓰는 베타 기능이라 다시 동의받지 않고 배너로 알린다
    requiresConsent: false,
  },
  {
    version: '2026-12-01',
    effectiveAt: '2026-12-01T00:00:00+09:00',
    changes: [
      '앱의 마이 > 계정, 웹에서 직접 계정을 지울 수 있어요',
      '혼자 쓰는 냉장고는 계정과 함께 지우고, 만든 사람이 나가면 먼저 들어온 가족이 이어받아요',
      '아직 그림이 없는 식재료는 새 그림을 만들려고 이름만 모아요 (누가 넣었는지는 남기지 않아요)',
    ],
    // 이용자의 삭제 방법을 넓히고 누구의 것인지 없는 이름만 더 남기는 변경이라 다시 동의받지 않고 배너로 알린다
    requiresConsent: false,
  },
  {
    version: '2026-12-02',
    effectiveAt: '2026-12-02T00:00:00+09:00',
    changes: [
      '냉장고 문 게시판 메모에 가족이 댓글을 달 수 있어요',
      '메모를 확인한 사람은 더 저장하지 않아요',
    ],
    // 게시판은 원하는 가족만 켜서 쓰는 베타 기능이고 저장 항목을 줄이는 변경이라 다시 동의받지 않고 배너로 알린다
    requiresConsent: false,
  },
  {
    version: '2026-12-06',
    effectiveAt: '2026-12-06T00:00:00+09:00',
    changes: [
      '계정을 지우면 가족 냉장고에 남긴 댓글과 게시판 글도 함께 지워요',
      '가족 냉장고에 넣은 식재료는 남고, 넣은 사람만 보이지 않아요',
    ],
    // 탈퇴 때 더 많이 지우는 변경이라 다시 동의받지 않고 배너로 알린다 (0013 개정, 애플 계정 삭제 안내)
    requiresConsent: false,
  },
  {
    version: '2026-12-30',
    effectiveAt: '2026-12-30T00:00:00+09:00',
    changes: [
      '아이폰과 아이패드에서 말로 입력하면 목소리를 OpenAI(미국)로 보내 글자로 바꿔요',
      '우리 서버에는 목소리를 저장하지 않고, OpenAI에는 확인용 기록이 최대 30일 남을 수 있어요',
    ],
    // 말로 입력하기는 원하는 사람만 쓰고, 처음 말할 때 따로 동의를 받는다 (VoiceConsentHost)
    requiresConsent: false,
  },
];

// 레시피(품목 이름을 해외 AI로 보냄)를 방침에 넣은 버전. 이 버전이 시행되면 모두에게 연다
export const RECIPE_POLICY_VERSION = '2026-11-09';

// 사진으로 등록(사진을 해외 AI로 보냄)을 방침에 넣은 버전. 이 버전으로 동의한 기기는 다시 묻지 않는다
export const PHOTO_POLICY_VERSION = '2026-11-05';

// 녹음한 목소리를 해외 AI(OpenAI)로 보내는 기능을 방침에 넣은 버전. 이 버전이 시행되면 모두에게 연다
// 이 버전으로 동의한 기기는 다시 묻지 않는다 (voiceConsent.ts)
export const VOICE_POLICY_VERSION = '2026-12-30';

const effectiveTime = (release: PolicyRelease) =>
  new Date(release.effectiveAt).getTime();

const requiresConsent = (release: PolicyRelease) =>
  release.requiresConsent !== false;

// 동의를 받아야 하는 방침 중 지금 적용 중인 것. 로그인과 API는 이 버전에 동의했는지 확인한다
export function currentPolicy(now: number = Date.now()): PolicyRelease {
  const applied = POLICY_RELEASES.filter(
    r => effectiveTime(r) <= now && requiresConsent(r),
  );
  return applied[applied.length - 1] ?? POLICY_RELEASES[0];
}

export function currentPolicyVersion(now: number = Date.now()): string {
  return currentPolicy(now).version;
}

// 지금 적용 중인 방침 본문 (다시 동의받지 않는 변경까지 포함). /privacy에 보여 준다
export function latestPolicyVersion(now: number = Date.now()): string {
  const applied = POLICY_RELEASES.filter(r => effectiveTime(r) <= now);
  return (applied[applied.length - 1] ?? POLICY_RELEASES[0]).version;
}

// 다시 동의받지 않고 시행된 변경을 알리는 기간
export const AMENDMENT_NOTICE_DAYS = 7;

// 녹음해서 글자로 바꾸는 기능을 열었는지. 개발 서버에서는 시행 전에도 시험할 수 있게 연다
export function isVoiceRecordingOpen(now: number = Date.now()): boolean {
  if (process.env.NODE_ENV === 'development') return true;
  return latestPolicyVersion(now) >= VOICE_POLICY_VERSION;
}

// 최근 7일 안에 다시 동의 없이 시행된 방침. 없으면 null
export function recentAmendment(
  now: number = Date.now(),
): PolicyRelease | null {
  const latest = findPolicy(latestPolicyVersion(now));
  if (!latest || requiresConsent(latest)) return null;
  const elapsed = now - effectiveTime(latest);
  return elapsed < AMENDMENT_NOTICE_DAYS * 24 * 60 * 60 * 1000 ? latest : null;
}

// 시행을 앞둔 방침. 없으면 null
export function upcomingPolicy(now: number = Date.now()): PolicyRelease | null {
  return POLICY_RELEASES.find(r => effectiveTime(r) > now) ?? null;
}

// 바로 이전 방침 버전. 첫 방침이면 null
export function previousPolicyVersion(version: string): string | null {
  const index = POLICY_RELEASES.findIndex(r => r.version === version);
  return index > 0 ? POLICY_RELEASES[index - 1].version : null;
}

export function findPolicy(version: string): PolicyRelease | null {
  return POLICY_RELEASES.find(r => r.version === version) ?? null;
}

// 시행일 표시: '2026-11-05' → '2026년 11월 5일' (withYear가 false면 '11월 5일')
export function policyDateLabel(version: string, withYear = true): string {
  const [y, m, d] = version.split('-').map(Number);
  return withYear ? `${y}년 ${m}월 ${d}일` : `${m}월 ${d}일`;
}

export type ConsentType = 'privacy_collection' | 'age_over_14';

export const CONSENT_ITEMS: {
  type: ConsentType;
  label: string;
  required: boolean;
}[] = [
  {
    type: 'privacy_collection',
    label: '개인정보 수집·이용 동의',
    required: true,
  },
  {
    type: 'age_over_14',
    label: '만 14세 이상입니다',
    required: true,
  },
];

export const REQUIRED_CONSENTS = CONSENT_ITEMS.filter(i => i.required).map(
  i => i.type,
);

export function isConsentType(v: unknown): v is ConsentType {
  return CONSENT_ITEMS.some(i => i.type === v);
}

// 필수 항목에 모두 동의했는지
export function hasAllRequired(types: ConsentType[]): boolean {
  return REQUIRED_CONSENTS.every(t => types.includes(t));
}
