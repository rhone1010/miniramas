// lib/v1/shared/model-routing.ts
//
// ONE PLACE that decides which Replicate model an effect is generated on, and builds the exact request for it.
// Portraits, Groups and Pets generators call buildReplicateRequest; nothing else in those generators names a model.
//
// What is verified (Replicate model metadata read 2026-12-21, read-only, plus the lab and December prediction records):
//   NB2.1  google/nano-banana-2.1   version 061ca4b8ae...  inputs: prompt, image_input, aspect_ratio, resolution (1K|2K|4K), output_format
//   NB3    google/nano-banana-3     tested version 9be054c3b5..., latest 9de16e8e44...  inputs add thinking_level (minimal|medium|high, default medium)
//                                    and transparent_background; aspect_ratio has NO 1:4, 1:8, 4:1, 8:1 (NB2.1 does); resolution adds 8K.
// NB3 thinking_level, per series, as the approved test runs sent it:
//   portraits  'minimal'  Replicate history of the Dec 19-20 previews: 99 NB3 predictions at minimal, 1K, 1:1. (The Nov-Dec lab Round 3 sent 'high';
//              the December approvals are the later ones.)
//   groups     (omitted)  Groups December rounds 1-2 sent no thinking_level, so NB3 ran at its default (medium).
//   pets       (omitted)  Pets December rounds 1-2 likewise.
// Aspect ratio, resolution, image_input and output_format are passed through exactly as each generator already builds them.
//
// A model is never substituted silently: a row whose assignment is ambiguous runs on NB2.1 (the route production always used) and logs a
// warning naming the row; an aspect ratio NB3 cannot take for an NB3 effect is an error, not a fallback to NB2.1.

import { ROUTE_TABLES } from './model-routing-table'

export type Series = 'portraits' | 'groups' | 'pets'
export type ModelId = 'NB2.1' | 'NB3'
export type RouteStatus = 'confirmed' | 'ambiguous' | 'retired'
export interface RouteRow { model: ModelId; status: RouteStatus; source: string; note?: string }
export type ThinkingLevel = 'minimal' | 'medium' | 'high'

export const MODEL_SPECS: Record<ModelId, { slug: string; aspects: readonly string[]; resolutions: readonly string[] }> = {
  'NB2.1': {
    slug: 'google/nano-banana-2.1',
    aspects: ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9'],
    resolutions: ['1K', '2K', '4K'],
  },
  NB3: {
    slug: 'google/nano-banana-3',
    aspects: ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'],
    resolutions: ['1K', '2K', '4K', '8K'],
  },
}

/** thinking_level sent on NB3 per series; null = not sent (the model's own default applies). See the header. */
export const NB3_THINKING_LEVEL: Record<Series, ThinkingLevel | null> = { portraits: 'minimal', groups: null, pets: null }

export const predictionsUrl = (model: ModelId) => `https://api.replicate.com/v1/models/${MODEL_SPECS[model].slug}/predictions`

export class ModelRoutingError extends Error {
  constructor(public code: 'aspect_unsupported_by_model' | 'resolution_unsupported_by_model', message: string) { super(message); this.name = 'ModelRoutingError' }
}

export interface ResolvedRoute extends RouteRow { series: Series; effectId: string; listed: boolean }

/** The route for an effect. An id with no row is reported as ambiguous (NB2.1, current production route), never invented. */
export function routeFor(series: Series, effectId: string): ResolvedRoute {
  const row = ROUTE_TABLES[series][effectId]
  if (row) return { ...row, series, effectId, listed: true }
  return { model: 'NB2.1', status: 'ambiguous', source: 'no model record for this effect id (interim: current production route NB2.1)', series, effectId, listed: false }
}

export interface RequestArgs { prompt: string; imageInput: string[]; aspectRatio: string; resolution?: string }
export interface ReplicateRequest { model: ModelId; slug: string; url: string; body: { input: Record<string, unknown> } }

/** The exact request for one model. Key order and content for NB2.1 are what the generators sent before routing existed. */
export function buildRequestForModel(model: ModelId, series: Series, a: RequestArgs): ReplicateRequest {
  const spec = MODEL_SPECS[model]
  if (!spec.aspects.includes(a.aspectRatio)) throw new ModelRoutingError('aspect_unsupported_by_model', `${model} does not accept aspect_ratio ${a.aspectRatio}`)
  if (a.resolution && !spec.resolutions.includes(a.resolution)) throw new ModelRoutingError('resolution_unsupported_by_model', `${model} does not accept resolution ${a.resolution}`)
  const think = model === 'NB3' ? NB3_THINKING_LEVEL[series] : null
  return {
    model, slug: spec.slug, url: predictionsUrl(model),
    body: { input: {
      prompt: a.prompt,
      image_input: a.imageInput,
      aspect_ratio: a.aspectRatio,
      ...(a.resolution ? { resolution: a.resolution } : {}),
      output_format: 'jpg',
      ...(think ? { thinking_level: think } : {}),
    } },
  }
}

/** The request for an effect, through its route. Ambiguous rows are logged, not hidden. */
export function buildReplicateRequest(series: Series, effectId: string, a: RequestArgs): ReplicateRequest & { route: ResolvedRoute } {
  const route = routeFor(series, effectId)
  if (route.status === 'retired') console.warn(`[model-routing] ${series}/${effectId}: RETIRED effect requested (not offerable), running ${route.model}. ${route.source}`)
  if (route.status === 'ambiguous') console.warn(`[model-routing] ${series}/${effectId}: model assignment AMBIGUOUS, running ${route.model}. ${route.source}${route.note ? ` (${route.note})` : ''}`)
  return { ...buildRequestForModel(route.model, series, a), route }
}

/** Label used in log and error text ("NB2" is the long-standing wording for NB2.1). */
export const modelLabel = (m: ModelId) => (m === 'NB3' ? 'NB3' : 'NB2')

export function routeCounts(series: Series, ids: readonly string[]) {
  const c = { NB3: 0, 'NB2.1': 0, ambiguous: 0, retired: 0 }
  for (const id of ids) { const r = routeFor(series, id); c[r.model]++; if (r.status === 'ambiguous') c.ambiguous++; if (r.status === 'retired') c.retired++ }
  return c
}
