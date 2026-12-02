# Stable desktop preview

Address: https://litenco-desktop-preview.vercel.app (Vercel preview alias, protected; never production).

Redeploy and re-point (settings are per deployment; no project settings change):

```bash
U=https://litenco-desktop-preview.vercel.app
vercel deploy --yes -e APP_URL=$U -e NEXT_PUBLIC_APP_URL=$U -b APP_URL=$U -b NEXT_PUBLIC_APP_URL=$U
vercel alias set <new-deployment-host> litenco-desktop-preview.vercel.app
```

Paid preview mode, only after the Stripe test webhook is confirmed: add `-e FREE_BETA_MODE=false -b FREE_BETA_MODE=false` to the deploy.

Stripe test webhook: `https://litenco-desktop-preview.vercel.app/api/v1/webhooks/stripe?x-vercel-protection-bypass=<secret>`
Events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, charge.failed, charge.refunded.
Signing secret goes in `STRIPE_WEBHOOK_SECRET`, Preview environment only. Do not edit `STRIPE_PRINT_WEBHOOK_SECRET` (shared with Production).
