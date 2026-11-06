/** Single server-side switch. Commerce requires an explicit false; missing or invalid configuration fails closed. */
export function freeBetaMode(): boolean { return process.env.FREE_BETA_MODE !== 'false' }
export function assertCommerceEnabled(): void {
  if (freeBetaMode()) throw new Error('free_beta_commerce_disabled')
}
export function betaCommerceResponse(): Response | null {
  return freeBetaMode() ? Response.json({ error: 'free_beta_commerce_disabled' }, { status: 403, headers: { 'Cache-Control': 'no-store' } }) : null
}
