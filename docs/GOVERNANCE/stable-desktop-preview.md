# Stable desktop preview

Address: https://miniramas-desktop-preview-litenco.vercel.app (Vercel preview alias, protected; never production).
The earlier address https://litenco-desktop-preview.vercel.app redirects to it (middleware.ts), because the Supabase redirect allow list does not accept that name and sign-in fell back to litenco.com. No Supabase setting was changed.

Redeploy and re-point (settings are per deployment; no project settings change). Paid test mode:

```bash
U=https://miniramas-desktop-preview-litenco.vercel.app
vercel deploy --yes -e APP_URL=$U -e NEXT_PUBLIC_APP_URL=$U -e FREE_BETA_MODE=false -b APP_URL=$U -b NEXT_PUBLIC_APP_URL=$U -b FREE_BETA_MODE=false
vercel alias set <new-deployment-host> miniramas-desktop-preview-litenco.vercel.app
vercel alias set <new-deployment-host> litenco-desktop-preview.vercel.app
```

Leave out the two FREE_BETA_MODE flags for free-beta mode.

## Payments (checked 2026-12-02, deployment miniramas-f13w6ycq6)

- Preview uses Stripe test keys and PRODIGI_ENV=sandbox.
- Preview, Production and the local .env.local use the same Supabase project. Preview test purchases write rows there.
- No new webhook or secret is needed:
  - Gift and Print Shop orders are confirmed when the customer returns from checkout (`/api/v1/gift/orders/confirm`).
  - Single artwork purchases are confirmed by the existing test-mode endpoint `https://litenco.com/api/v1/webhooks/stripe`, which writes to the shared database. Preview test purchases before this date were delivered to it. Not yet proven against the current Production build: check with the first test purchase.
- A paid gift order stays `awaiting_artwork` until an operator releases it (`scripts/gift-release-order.ts`). Because the database is shared, confirm Production's PRODIGI_ENV before releasing a test order.
- One artwork is charged at $1.99 by `STUDIO_ARTWORK_CENTS` (lib/store/portfolio-checkout.ts), not by the SKU row's Stripe price.

## 3 December 2026, evening

Stable address points to miniramas-a82ebbr35-litenco.vercel.app (c14ba7b3). Checked at build: Stripe test secret and publishable keys,
Prodigi sandbox, preview environment, FREE_BETA_MODE=false, FOYER_HMAC_SECRET usable, GIFT_NEW_SESSION_FLOW=generations.
