'use client';
// app/components/common/PolicyLink.tsx
// 개인정보처리방침 같은 문서 링크. 누르면 지금 화면 위에 띄우고, 닫으면 보던 화면(열린 시트 포함)으로 돌아온다
// 주소는 그대로 두어 길게 눌러 복사하거나 화면 읽기 프로그램이 링크로 읽을 수 있게 한다

import React from 'react';
import { openOnTop } from '@/app/lib/app/nativeBridge';

interface PolicyLinkProps {
  href: string;
  className?: string;
  children: React.ReactNode;
}

const PolicyLink: React.FC<PolicyLinkProps> = ({
  href,
  className,
  children,
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener"
    className={className}
    onClick={event => {
      event.preventDefault();
      openOnTop(href);
    }}
  >
    {children}
  </a>
);

export default PolicyLink;
