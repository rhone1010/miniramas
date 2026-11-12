import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Pure catalog tests: no credentials, database setup, or model calls.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, '..') } },
  test: { environment: 'node', fileParallelism: false,
    include: ['lib/v1/portraits/period-costumes.test.ts', 'test/simplified-period-costumes.test.ts'] }
});
