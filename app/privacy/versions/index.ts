// app/privacy/versions/index.ts
// 방침 버전과 본문 연결. 새 버전을 추가하면 policies.ts의 POLICY_RELEASES에도 넣는다

import type { ComponentType } from 'react';
import type { PolicyBodyProps } from '../PolicyParts';
import Policy20261002 from './Policy20261002';
import Policy20261105 from './Policy20261105';
import Policy20261106 from './Policy20261106';
import Policy20261109 from './Policy20261109';
import Policy20261115 from './Policy20261115';
import Policy20261201 from './Policy20261201';
import Policy20261202 from './Policy20261202';
import Policy20261206 from './Policy20261206';
import Policy20261230 from './Policy20261230';

export const POLICY_BODIES: Record<string, ComponentType<PolicyBodyProps>> = {
  '2026-10-02': Policy20261002,
  '2026-11-05': Policy20261105,
  '2026-11-06': Policy20261106,
  '2026-11-09': Policy20261109,
  '2026-11-15': Policy20261115,
  '2026-12-01': Policy20261201,
  '2026-12-02': Policy20261202,
  '2026-12-06': Policy20261206,
  '2026-12-30': Policy20261230,
};
