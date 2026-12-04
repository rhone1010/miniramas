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

## 4 December 2026

Stable address points to miniramas-hb1qfnzfj-litenco.vercel.app (0c1a7220). Checked at build: Stripe test secret and publishable keys,
Prodigi sandbox, preview environment, FREE_BETA_MODE=false, FOYER_HMAC_SECRET usable, GIFT_NEW_SESSION_FLOW=generations,
RESEND_API_KEY and SUPPORT_TO_EMAIL present.

Gift order confirmation email: sent from `confirmGiftOrder` through print_order_notifications (migration 042), event `gift-confirmation`.
Not yet proven on this preview: that 042 is applied and that Resend accepts the message. The first test purchase shows both: the
completed-order screen says the confirmation was sent only when the service accepted it.

Physical-order support goes through the existing support record. Prodigi's terms (read 2026-12-04, prodigi.com/terms-and-conditions
clauses 7 and 10): damage, defects and missing items to support@prodigi.com within 14 days of delivery with photographs of product and
packaging. Whether end customers may contact Prodigi directly is not stated, so no Prodigi contact is shown to customers.

Before any Production release: confirm Production's GIFT_NEW_SESSION_FLOW is `generations` (the disclosure describes approval before payment).

## 4 December 2026, mobile and tablet UX completion

Stable address points to miniramas-gmuzlcj3s-litenco.vercel.app (5ecfe73f), same paid-test-mode deploy flags as above (configuration
not re-inspected in this build). The first attempt failed fetching a Google font at build time; the retry succeeded.

- Below 1024px: `public/simplified/mobile.next.{css,js}`. Desktop layout unchanged.
- All widths: Groups now loads the shared wrong-Series gate; a "Step Inside" redirect carries the photograph and the receiving Series
  examines it again; the Collection filter has no Status section; a refused Print Shop entry says so instead of "This page could not load".
- Preview log 2026-12-04 16:51 UTC: art viewable, `from-collection` answered 404. Consistent with migration 073 not being applied
  (database ownership rule still requires unlocked_at). Not confirmed against the database. Run `073-preflight-readonly.sql`, then
  `supabase/migrations/073_print_beta_artwork.sql` only with approval: the database is shared with Production.
