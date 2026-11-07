import { freeBetaMode } from '@/lib/free-beta.next'

/** Call only after authenticating the portfolio owner. */
export function betaArtAccess(portfolio: { series?: string; origin?: string }): boolean {
  return ['portraits', 'pets', 'groups'].includes(portfolio.series ?? '') &&
    (freeBetaMode() || portfolio.origin === 'beta')
}
