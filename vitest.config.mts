// vitest.config.mts
// 단위 테스트 설정. 훅 테스트를 위해 jsdom에서 돌리고, '@/' 경로는 tsconfig와 맞춘다.

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  // tsconfig는 Next를 위해 jsx: preserve라서, 테스트에서는 직접 변환한다
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'jsdom',
    // Node 25 이상은 자체 localStorage를 켜 두어 jsdom의 localStorage를 가린다 (파일 없이는 비어 있는 값).
    // 테스트 작업자에서는 Node의 것을 꺼 jsdom 것을 쓰게 한다. 이전 Node에서도 받는 옵션 이름이다
    execArgv: ['--no-experimental-webstorage'],
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'public', 'mobile'],
  },
});
