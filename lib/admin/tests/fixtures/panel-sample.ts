// A realistic, entirely synthetic PanelData for rendering tests and visual checks. No real customer, order or payment.
import type { PanelData, AttentionEvidence } from '../../panel-types'

export const SAMPLE_NOW = '2026-11-06T12:00:00.000Z'
const ago = (min: number) => new Date(Date.parse(SAMPLE_NOW) - min * 60_000).toISOString()

export function sampleEvidence(): AttentionEvidence {
  return {
    generated_at: SAMPLE_NOW,
    blocks: { orders: 'ok', purchases: 'ok', gift: 'ok', assets: 'ok', tracking: 'ok' },
    orders: [
      { id: 'a1b2c3d4-0000-4000-8000-000000000001', status: 'error', created_at: ago(900), paid_at: ago(880), placed_at: null, shipped_at: null, updated_at: ago(870), customer_email: 'mira.testbuyer@example.com', owner_key: 'own_mira', retail_total_cents: 8400, has_provider_ref: false, has_payment_ref: true, error_message: 'provider rejected the address' },
      { id: 'a1b2c3d4-0000-4000-8000-000000000002', status: 'paid', created_at: ago(200), paid_at: ago(190), placed_at: null, shipped_at: null, updated_at: ago(190), customer_email: 'jon.testbuyer@example.com', owner_key: 'own_jon', retail_total_cents: 5200, has_provider_ref: false, has_payment_ref: true, error_message: null },
      { id: 'a1b2c3d4-0000-4000-8000-000000000003', status: 'withheld', created_at: ago(300), paid_at: ago(290), placed_at: null, shipped_at: null, updated_at: ago(280), customer_email: 'ana.testbuyer@example.com', owner_key: 'own_ana', retail_total_cents: 6100, has_provider_ref: false, has_payment_ref: true, error_message: null },
      { id: 'a1b2c3d4-0000-4000-8000-000000000004', status: 'awaiting_artwork', created_at: ago(3000), paid_at: ago(2990), placed_at: null, shipped_at: null, updated_at: ago(2990), customer_email: 'lee.testbuyer@example.com', owner_key: 'own_lee', retail_total_cents: 3900, has_provider_ref: false, has_payment_ref: true, error_message: null },
    ],
    purchases: [
      { id: 'b0000000-0000-4000-8000-000000000001', paid_at: ago(240), amount_cents: 1900, sku_id: 'credits60', sku_kind: 'credits', has_charge: true, email: 'sam.testbuyer@example.com', user_id: 'u-sam-0001', gap: 'credits_not_granted' },
    ],
    gift: [
      { generation_id: 'c0000000-0000-4000-8000-000000000001', session_id: 'd0000000-0000-4000-8000-000000000001', product_id: 'mug', effect_id: 'marionettes', kind: 'paid', status: 'failed', created_at: ago(500), updated_at: ago(495), error: 'format_not_allowed', pack_status: 'consumed', pack_paid_at: ago(520), session_has_order: false, email: 'kay.testbuyer@example.com' },
    ],
    assets: [],
    tracked: { session_start: ago(9000), series_view: ago(8000), upload_complete: ago(7000), effect_add: ago(6000) },
  }
}

export function samplePanel(over: Partial<PanelData> = {}): PanelData {
  return {
    overview: {
      days: 7, revenue_cents: 128400, revenue_prior_cents: 96200, crafts: 412, crafts_prior: 380, prints: 21, prints_prior: 17, customers: 38, customers_prior: 31,
      credits_held: 5400, orders_in_error: 1, orders_in_error_oldest: ago(900),
      funnel: { visited: 640, series: 410, uploaded: 188, chose: 120, checkout: 0, paid: 0 },
    },
    engine: {
      days: 30, renders_all_time: 1200, renders_recent: 300, first_pass_pct: 71, kept_pieces: 410, cost_total_cents: 5400, cost_per_render: 0.045, cost_per_passed: 0.07, attributed: 90,
      outcomes: { passed: 771, failed: 200, rejected: 150, redirected: 79 },
      by_finish: [
        { finish: 'oil', crafted: 120, first_pct: 70, avg_attempts: 1.4, likeness: 8.1, cost_each: 0.05 },
        { finish: 'watercolour', crafted: 96, first_pct: 74, avg_attempts: 1.3, likeness: 8.4, cost_each: 0.04 },
        { finish: 'marionettes', crafted: 61, first_pct: 55, avg_attempts: 2.1, likeness: 7.6, cost_each: 0.09 },
      ],
    },
    marketing: {
      days: 7,
      headline: { visits: 640, people: 410, series_views: 410, printshop: 90, print_checkout: 12 },
      sources: [{ source: 'direct', visits: 300, paid: 4 }, { source: 'instagram', visits: 180, paid: 3 }, { source: 'newsletter', visits: 12, paid: 1 }],
      campaigns: [{ campaign: 'launch', content: 'family', visits: 90, paid: 2 }],
      rooms: [{ room: 'Portraits', n: 260 }, { room: 'Pets', n: 120 }, { room: 'Groups', n: 80 }],
      pages: [{ target: '/portraits.html', n: 300 }, { target: '/gallery.html', n: 90 }],
    },
    customers: {
      total: 214, crafted_only: 120, repeat: 14, credits_held: 5400,
      people: [
        { owner_key: 'own_mira', email: 'mira.testbuyer@example.com', first_seen: ago(60 * 24 * 40), credits: 0, pieces: 12, prints: 2, spent_cents: 16800, purchases: 2 },
        { owner_key: 'own_jon', email: 'jon.testbuyer@example.com', first_seen: ago(60 * 24 * 20), credits: 20, pieces: 4, prints: 1, spent_cents: 5200, purchases: 1 },
        { owner_key: 'own_sam', email: 'sam.testbuyer@example.com', first_seen: ago(60 * 24 * 9), credits: 0, pieces: 1, prints: 0, spent_cents: 1900, purchases: 1 },
        { owner_key: 'own_kay0000000000000000000000', email: null, first_seen: ago(60 * 24 * 3), credits: 5, pieces: 2, prints: 0, spent_cents: 0, purchases: 0 },
      ],
    },
    fulfilment: {
      orders: 58, in_error: 1, retail_cents: 318000, wholesale_cents: 142000, margin_pct: 55,
      recent: [
        { id: 'a1b2c3d4-0000-4000-8000-000000000001', status: 'error', created_at: ago(900), customer_email: 'mira.testbuyer@example.com', owner_key: 'own_mira', retail_total_cents: 8400, prodigi_order_id: null, tracking_url: null, error_message: 'provider rejected the address', items: [] },
        { id: 'a1b2c3d4-0000-4000-8000-000000000002', status: 'paid', created_at: ago(200), customer_email: 'jon.testbuyer@example.com', owner_key: 'own_jon', retail_total_cents: 5200, prodigi_order_id: null, tracking_url: null, error_message: null, items: [] },
        { id: 'a1b2c3d4-0000-4000-8000-000000000009', status: 'shipped', created_at: ago(60 * 24 * 6), customer_email: 'zed.testbuyer@example.com', owner_key: 'own_zed', retail_total_cents: 7000, prodigi_order_id: 'PRD-9001', tracking_url: 'https://example.com/track/9001', error_message: null, items: [] },
      ],
    },
    health: {
      days: 7, median_ms: 41000, p95_ms: 88000, failure_pct: 6.2, open_incidents: 2,
      hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, avg_s: 28 + ((hour * 7) % 31), n: 3 + (hour % 5), fails: hour % 4 === 0 ? 1 : 0 })),
      incidents: [
        { incident_id: 'INC-20261105-AB12', severity: 'error', surface: 'portraits', component: 'generate', summary: 'Render returned no image after 2 attempts', count: 4, first_seen: ago(600), last_seen: ago(25), status: 'open' },
        { incident_id: 'INC-20261104-CD34', severity: 'warn', surface: 'gift', component: 'mockup', summary: 'Mockup slower than expected', count: 1, first_seen: ago(2000), last_seen: ago(1900), status: 'ack' },
      ],
    },
    controls: {
      qa_settings: [
        { series: 'portraits', source_strictness: 5, render_strictness: 6, qa_enabled: true, updated_at: ago(5000) },
        { series: 'pets', source_strictness: 4, render_strictness: 5, qa_enabled: false, updated_at: ago(8000) },
      ],
      flags: [{ owner_key: 'own_mira', fulfilment: true, note: null, updated_at: ago(4000) }],
      prompts: [{ engine_id: 'portraits-v7', created_at: ago(60 * 24 * 12), score: 8.3, iterations: 14 }],
    },
    activity: {
      days: 7,
      headline: { visitors: 410, sessions: 640, page_views: 1820, registrants: 22, signed_in_users: 30, returning_visitors: 90, active_now: 3, last_24h: 61, reached_checkout: 0, purchasers: 0 },
      daily: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: new Date(Date.parse(SAMPLE_NOW) - (7 - d) * 86_400_000).toISOString().slice(0, 10), visitors: 40 + d * 7, sessions: 60 + d * 9, page_views: 150 + d * 20, registrants: d % 3 })),
      devices: [{ device: 'mobile', visitors: 260, sessions: 400 }, { device: 'desktop', visitors: 150, sessions: 240 }],
      pages: [{ path: '/portraits.html', page_views: 700, visitors: 300 }, { path: '/', page_views: 400, visitors: 250 }],
      countries: [{ country: 'US', visitors: 380 }, { country: 'CA', visitors: 20 }],
      pages_tracked: 6,
    },
    aiOps: {
      days: 7,
      portraits_qa: [{ series: 'portraits', requests: 300, passed: 210, failed: 30, errored: 10, rejected: 35, redirected: 15, stuck: 0, first_pass: 150, attempts: 420, p50_ms: 41000, p95_ms: 88000, est_cost_cents: 1400 }],
      crafts: [{ series: 'portraits', requested: 300, people: 120, credits_spent: 600 }, { series: 'pets', requested: 80, people: 40, credits_spent: 160 }, { series: 'groups', requested: 32, people: 18, credits_spent: 130 }],
      delivered: [{ series: 'portraits', pieces: 210 }, { series: 'pets', pieces: 60 }, { series: 'groups', pieces: 20 }],
      gift: { generations: { requests: 14, ready: 10, failed: 3, in_flight: 1, free_kind: 9, paid_kind: 5, correction_kind: 0, attempts: 18, timed: 10, p50_ms: 52000, p95_ms: 96000 }, previews: { requests: 30, ready: 28, failed: 2, in_flight: 0, attempts: 33, timed: 28, p50_ms: 31000, p95_ms: 70000 } },
      errors: [{ area: 'portraits', incidents: 2, occurrences: 5 }],
    },
    attention: sampleEvidence(),
    sections: { activity: 'ok', aiOps: 'ok', attention: 'ok' },
    ...over,
  }
}
