import { vi } from 'vitest'

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'
process.env.SUPABASE_URL = 'http://127.0.0.1:9'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'isolated-test-only'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'isolated-test-only'
process.env.FREE_BETA_MODE = 'false'
process.env.STRIPE_SECRET_KEY = 'sk_test_isolated'
process.env.REPLICATE_API_TOKEN = 'isolated-test-only'
process.env.OPENAI_API_KEY = 'isolated-test-only'
process.env.CRON_SECRET = 'isolated-test-only'
process.env.APP_URL = 'http://127.0.0.1:9'
vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected network call in isolated beta tests') }))
