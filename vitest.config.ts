import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@candystats/shared': path.resolve(rootDir, 'packages/shared/src/index.ts'),
      '@candystats/db': path.resolve(rootDir, 'packages/db/src/index.ts'),
      '@': path.resolve(rootDir, 'apps/web/src'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
