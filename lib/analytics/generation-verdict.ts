// lib/analytics/generation-verdict.ts
//
// The existing generation quality verdict, reported to the browser's analytics tracker as two small response
// HEADERS, separately from whether the HTTP request succeeded. Nothing here makes a model call, scores anything,
// or changes what a generation route returns: it only reads a result the route already holds and labels it.
//
// The five things reports can tell apart:
//   Request succeeded      the HTTP status was 2xx                        (the tracker sees this itself)
//   Generation completed   an image was produced   X-Liten-Generation: completed | incomplete
//   Quality passed         the pipeline's own check passed
//   Quality failed         ... failed (for Portraits the render still ships: "logged only", see the route)
//   Quality unavailable    no verdict exists (QA off or skipped, or the pipeline records none)
//                                                   X-Liten-Quality: passed | failed | unavailable
//
// A 200 can still carry `generation: incomplete` (a grant-backed render that produced nothing returns 200),
// which is exactly why the request status alone is not the outcome.
//
// No customer content, ids or scores travel in these headers. Only the two words above.

export type GenerationState = 'completed' | 'incomplete'
export type QualityState = 'passed' | 'failed' | 'unavailable'
export type GenerationVerdict = { generation: GenerationState; quality: QualityState }

export const GENERATION_HEADER = 'X-Liten-Generation'
export const QUALITY_HEADER = 'X-Liten-Quality'

type ResultLike = {
  ok?: unknown
  image_b64?: unknown
  passed?: unknown
  final_pass?: unknown
  attempts?: Array<{ passed?: unknown } | null | undefined> | null
} | null | undefined

/**
 * The pipeline's own pass flag, with the precedence the Gift Shop already uses (lib/v1/gift/real.ts):
 * `passed`, else `final_pass`, else the last attempt's `passed`, else nothing recorded.
 */
export function qualityFlag(result: ResultLike): boolean | null {
  if (!result) return null
  if (typeof result.passed === 'boolean') return result.passed
  if (typeof result.final_pass === 'boolean') return result.final_pass
  const last = Array.isArray(result.attempts) ? result.attempts[result.attempts.length - 1] : null
  return typeof last?.passed === 'boolean' ? last.passed : null
}

/** An image was actually produced. */
export const isCompleted = (result: ResultLike): boolean => !!result && result.ok === true && typeof result.image_b64 === 'string' && result.image_b64.length > 0

/**
 * `qa` is a verdict the route computed itself (Portraits' render-strictness thresholds); when present it wins.
 * Otherwise the result's own flag is used; otherwise the quality is unavailable.
 */
export function verdictOf(result: ResultLike, qa?: boolean | null): GenerationVerdict {
  const completed = isCompleted(result)
  if (!completed) return { generation: 'incomplete', quality: 'unavailable' }
  const flag = typeof qa === 'boolean' ? qa : qualityFlag(result)
  return { generation: 'completed', quality: flag === null ? 'unavailable' : flag ? 'passed' : 'failed' }
}

/** Adds the two headers to a SUCCESSFUL response. Any other response is returned untouched. Never alters the body or status. */
export function withVerdictHeaders<T extends Response>(res: T, v: GenerationVerdict | null | undefined): T {
  if (!v || res.status < 200 || res.status >= 300) return res
  try {
    res.headers.set(GENERATION_HEADER, v.generation)
    res.headers.set(QUALITY_HEADER, v.quality)
  } catch { /* a response with immutable headers is simply returned as it was */ }
  return res
}
