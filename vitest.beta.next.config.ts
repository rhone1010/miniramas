import { defineConfig } from 'vitest/config'
import path from 'node:path'

// Isolated tests only: no dotenv, credentials, remote database or model calls.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  test: {
    environment: 'node', fileParallelism: false,
    setupFiles: ['./test/beta-isolation.next.ts'],
    include: ['lib/store/tests/collection-beta-viewer.next.test.ts', 'lib/store/tests/collection-art-watermark.test.ts', 'lib/store/tests/collection-owned-asset.test.ts', 'lib/store/tests/portfolio-embedded-checkout.test.ts', 'lib/store/tests/portfolio-of-one.test.ts', 'lib/store/tests/portfolio-retry-safety.test.ts', 'lib/store/tests/beta-portfolio.next.test.ts', 'lib/store/tests/beta-portfolio-worker.next.test.ts', 'lib/store/tests/beta-studio-client.next.test.ts', 'lib/free-beta.next.test.ts', 'lib/free-beta-ui.next.test.ts', 'lib/beta-entrypoints.next.test.ts', 'lib/beta-presentation.next.test.ts', 'lib/beta-generation.next.test.ts', 'lib/v1/gift/pipeline.test.ts', 'lib/v1/gift/generation-versions.test.ts', 'lib/v1/shared/mug-panorama.test.ts', 'lib/admin/tests/admin-overview.test.ts', 'lib/admin/tests/admin-theme.test.ts', 'lib/admin/tests/attention.test.ts', 'lib/admin/tests/journey-explorer.test.ts'],
  },
})
