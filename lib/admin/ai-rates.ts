// lib/admin/ai-rates.ts
//
// ESTIMATED per-call rates, in cents, for pricing recorded attempt counts. These are NOT provider invoices.
// They mirror the generator's own QA_COST table (app/api/v1/portraits/generate/route.ts), which is what
// qa_log.cost_cents is built from; a test fails if the two drift apart.
//
// Where the panel shows a dollar figure built from these, it is labelled an estimate and, for Gift, a
// LOWER BOUND: only generation attempts are recorded, not the scoring calls that can follow each one.

export const AI_RATE_CENTS = { gate: 1, nb2: 5, gptImage: 8 } as const

/** Estimated cost of `attempts` generation attempts at the NB2 rate, in cents. Lower bound (see above). */
export const estimateAttemptsCents = (attempts: number) => Math.round(attempts * AI_RATE_CENTS.nb2)
