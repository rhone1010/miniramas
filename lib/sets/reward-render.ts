// lib/sets/reward-render.ts
// SERVER ONLY. Renders one complimentary reward creation: the customer's photograph plus the reward's master prompt, exactly as supplied (reward-prompts.ts),
// to the same image model the Studio engines use. No generic instruction block is appended. The server-side age rules the Studio engines enforce are applied here too.
import { detectFaceVisibility as detectPortraitFace } from '@/lib/v1/portraits/portraits-refine'
import { detectFaceVisibility as detectGroupFaces } from '@/lib/v1/groups/groups-refine'
import { groupsAgeDecision } from '@/lib/v1/groups/groups-shared'
import { REWARD_PROMPTS } from './reward-prompts'
import type { SetSeries } from './catalog'

const NB2_URL = 'https://api.replicate.com/v1/models/google/nano-banana-2.1/predictions'
const SYNC_WAIT_SECONDS = 60, POLL_MAX = 30, POLL_DELAY_MS = 2000

export const REWARD_ASPECTS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9'] as const
export type RewardRender = { ok: true; imageB64: string } | { ok: false; error: string; code?: string; retryable: boolean }

export function rewardPromptFor(effectId: string): string | null {
  return Object.hasOwn(REWARD_PROMPTS, effectId) ? REWARD_PROMPTS[effectId] : null
}

async function ageRefused(series: SetSeries, sourceB64: string, openaiApiKey: string): Promise<boolean> {
  if (series === 'pets' || !openaiApiKey) return false     // same stance as the engines: a vision outage fails open and is logged
  try {
    if (series === 'portraits') {
      const check = await detectPortraitFace({ sourceImageB64: sourceB64, openaiApiKey })
      return check.age_group === 'child' || check.age_group === 'teen'
    }
    const vis = await detectGroupFaces({ sourceImageB64: sourceB64, additionalImagesB64: [], openaiApiKey })
    return groupsAgeDecision(vis.faces) === 'blocked'
  } catch (e) {
    console.error('[sets/reward-render] age gate failed open', e instanceof Error ? e.message : e)
    return false
  }
}

export async function renderReward(input: { series: SetSeries; effectId: string; sourceImageB64: string; aspect: string }): Promise<RewardRender> {
  const prompt = rewardPromptFor(input.effectId)
  if (!prompt) return { ok: false, error: 'unknown_reward_effect', retryable: false }
  const token = process.env.REPLICATE_API_TOKEN
  if (!token) return { ok: false, error: 'image_service_not_configured', retryable: true }
  if (await ageRefused(input.series, input.sourceImageB64, process.env.OPENAI_API_KEY || '')) {
    return { ok: false, error: 'age_restricted', code: 'age_restricted', retryable: false }
  }
  const aspect = (REWARD_ASPECTS as readonly string[]).includes(input.aspect) ? input.aspect : '2:3'
  try {
    const res = await fetch(NB2_URL, {
      method: 'POST',
      headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json', Prefer: `wait=${SYNC_WAIT_SECONDS}` },
      body: JSON.stringify({ input: { prompt, image_input: [`data:image/jpeg;base64,${input.sourceImageB64}`], aspect_ratio: aspect, output_format: 'jpg' } }),
    })
    if (!res.ok) return { ok: false, error: `image_service_${res.status}`, retryable: res.status >= 500 || res.status === 429 }
    let prediction = await res.json()
    for (let i = 0; prediction.status !== 'succeeded' && prediction.urls?.get && i < POLL_MAX; i++) {
      if (prediction.status === 'failed' || prediction.status === 'canceled') return { ok: false, error: 'generation_failed', retryable: true }
      await new Promise(r => setTimeout(r, POLL_DELAY_MS))
      const poll = await fetch(prediction.urls.get, { headers: { Authorization: `Token ${token}` } })
      if (!poll.ok) return { ok: false, error: 'image_poll_failed', retryable: true }
      prediction = await poll.json()
    }
    const out = prediction.output
    const url = typeof out === 'string' ? out : Array.isArray(out) ? out[0] : null
    if (prediction.status !== 'succeeded' || !url) return { ok: false, error: 'generation_timed_out', retryable: true }
    const img = await fetch(url)
    if (!img.ok) return { ok: false, error: 'output_fetch_failed', retryable: true }
    return { ok: true, imageB64: Buffer.from(await img.arrayBuffer()).toString('base64') }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 120) : 'generation_failed', retryable: true }
  }
}
