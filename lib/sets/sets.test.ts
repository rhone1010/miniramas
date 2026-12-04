import { describe, expect, it } from 'vitest'
import { byId, womanVariantOf } from '@/lib/v1/portraits/effect-registry'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { SETS, SERIES, type SetSeries } from './catalog'
import { OFFERED_EFFECTS } from './effects'
import { computeProgress, type Completion } from './progress'
import { setsProgress } from './store'
import { setsView } from './view'
import { REWARDS, mayRedeem, publicReward, rewardProblems, type Reward } from './rewards'

const known: Record<SetSeries, (id: string) => boolean> = {
  portraits: id => byId(id)?.body === 'live', pets: id => Object.hasOwn(PETS_35, id), groups: id => Object.hasOwn(GROUPS_EFFECTS, id),
}
const get = (list: ReturnType<typeof computeProgress>, setId: string, edition: string) => list.find(p => p.setId === setId && p.edition === edition)!
const done = (series: SetSeries, ...ids: string[]): Completion[] => ids.map(effectId => ({ series, effectId }))

describe('founding Sets catalog', () => {
  it('has the ten sets, each non-cross set with its own edition per Series', () => {
    expect(SETS).toHaveLength(10)
    expect(new Set(SETS.map(s => s.id)).size).toBe(10)
    for (const s of SETS) expect(s.editions.map(e => e.edition)).toEqual(s.id === 'triple-crown' ? ['cross'] : SERIES)
  })
  it('names only effects that exist and are offered', () => {
    const bad: string[] = []
    for (const s of SETS) for (const e of s.editions) {
      if (e.edition === 'cross') continue
      for (const id of [...e.families.flatMap(f => f.ids), ...e.proposals.flatMap(p => p.ids)]) {
        if (!known[e.edition](id) || !OFFERED_EFFECTS[`${e.edition}:${id}`]) bad.push(`${s.id}/${e.edition}/${id}`)
      }
    }
    expect(bad).toEqual([])
  })
  it('never counts a proposal, and only a ready edition can be filled', () => {
    for (const s of SETS) for (const e of s.editions) {
      const slots = e.families.flatMap(f => f.ids)
      expect(new Set(slots).size).toBe(slots.length)
      for (const p of e.proposals) for (const id of p.ids) expect(slots).not.toContain(id)
      if (e.status === 'ready') expect(e.families.length).toBeGreaterThanOrEqual(e.required)
      else expect(e.families.length).toBeLessThan(e.required)
    }
  })
})

describe('progress rules', () => {
  it('repeats count once and one artwork advances several sets', () => {
    const p = computeProgress(done('portraits', 'sea_glass', 'sea_glass', 'sea_glass'))
    expect(get(p, 'glassmaker', 'portraits').count).toBe(1)
    expect(get(p, 'illuminator', 'portraits').count).toBe(1)
    expect(get(p, 'glassmaker', 'pets').count).toBe(0)
  })
  it('counts a gender variant as the same effect', () => {
    const woman = womanVariantOf('viking_warrior')!
    expect(byId(woman)).toBeDefined()
    expect(get(computeProgress(done('portraits', woman)), 'timekeeper', 'portraits').collected).toEqual(['viking_warrior'])
    expect(get(computeProgress(done('portraits', woman, 'viking_warrior')), 'timekeeper', 'portraits').count).toBe(1)
  })
  it('earns a set only when every slot is filled', () => {
    expect(get(computeProgress(done('portraits', 'sea_glass', 'stained_glass')), 'glassmaker', 'portraits').earned).toBe(false)
    expect(get(computeProgress(done('portraits', 'sea_glass', 'stained_glass', 'mosaic_portrait')), 'glassmaker', 'portraits').earned).toBe(true)
  })
  it('cannot earn an edition that is awaiting approval, even with a proposed effect', () => {
    const p = get(computeProgress(done('portraits', 'jade', 'stone', 'crystallized', 'sandstone')), 'mineralogist', 'portraits')
    expect([p.count, p.required, p.earned]).toEqual([2, 3, false])
  })
  it('Master Curator needs five different effects; a faces layout does not count twice', () => {
    const p = computeProgress(done('groups', 'art_nouveau', 'art_nouveau_faces', 'origami', 'quilted', 'linocut'))
    expect([get(p, 'master-curator', 'groups').count, get(p, 'master-curator', 'groups').earned]).toEqual([4, false])
  })
  it('Triple Crown needs one finished artwork in each Series', () => {
    const two = [...done('portraits', 'bronze'), ...done('pets', 'bronze')]
    expect(get(computeProgress(two), 'triple-crown', 'cross').earned).toBe(false)
    expect(get(computeProgress([...two, ...done('groups', 'bronze')]), 'triple-crown', 'cross').earned).toBe(true)
  })
  it('keeps recorded slots and awards after the artwork is gone', () => {
    const p = computeProgress([], [{ setId: 'glassmaker', edition: 'pets', family: 'sea_glass' }], [{ setId: 'inventor', edition: 'groups', earnedAt: '2026-12-01' }])
    expect(get(p, 'glassmaker', 'pets').count).toBe(1)
    expect([get(p, 'inventor', 'groups').earned, get(p, 'inventor', 'groups').count]).toEqual([true, 4])
  })
})

describe('rewards', () => {
  const sample: Reward = { effectId: 'sample_reward', setId: 'glassmaker', edition: 'portraits', name: 'Sample', art: '/x.jpg', description: 'Test only.' }
  const earned = computeProgress(done('portraits', 'sea_glass', 'stained_glass', 'mosaic_portrait'))
  it('announces nothing until the owner supplies it', () => {
    expect(REWARDS).toEqual([])
    expect(rewardProblems(REWARDS, new Set())).toEqual([])
    expect(publicReward('glassmaker', 'portraits', true)).toEqual({ state: 'to_be_announced' })
    expect(mayRedeem('sample_reward', earned)).toBe(false)
  })
  it('shows a supplied reward before it is earned, then available, then redeemed', () => {
    const used = [{ setId: 'glassmaker', edition: 'portraits' as const }]
    expect(publicReward('glassmaker', 'portraits', false, [], [sample])).toMatchObject({ state: 'locked', art: '/x.jpg' })
    expect(publicReward('glassmaker', 'portraits', true, [], [sample]).state).toBe('available')
    expect(publicReward('glassmaker', 'portraits', true, used, [sample]).state).toBe('redeemed')
    expect(publicReward('glassmaker', 'portraits', true, [], [sample])).not.toHaveProperty('effectId')
  })
  it('allows redemption only for the earned Set, once', () => {
    expect(mayRedeem('sample_reward', earned, [], [sample])).toBe(true)
    expect(mayRedeem('sample_reward', computeProgress(done('portraits', 'sea_glass')), [], [sample])).toBe(false)
    expect(mayRedeem('sample_reward', earned, [{ setId: 'glassmaker', edition: 'portraits' }], [sample])).toBe(false)
    expect(mayRedeem('sample_reward', earned, [], [{ ...sample, edition: 'pets' }])).toBe(false)
  })
  it('names the mistakes in a supplied list', () => {
    expect(rewardProblems([sample, { ...sample, setId: 'nope' }], new Set(['sample_reward'])).length).toBeGreaterThanOrEqual(3)
  })
})

function fakeDb(ledger: boolean) {
  const writes: Array<[string, unknown[]]> = []
  const filters: Array<[string, string, unknown]> = []
  const rows: Record<string, unknown[]> = { portfolios: [{ id: 'p1', series: 'pets' }, { id: 'p2', series: 'halloween' }], portfolio_items: [{ portfolio_id: 'p1', preset: 'sea_glass' }], set_progress: [], set_awards: [] }
  const from = (table: string) => {
    const result = () => (!ledger && table.startsWith('set_') ? { data: null, error: { code: 'PGRST205' } } : { data: rows[table], error: null })
    const q: any = {
      select: () => q, eq: (c: string, v: unknown) => { filters.push([table, c, v]); return q }, in: () => q,
      upsert: async (r: unknown[]) => { writes.push([table, r]); return { error: null } },
      then: (ok: any, no: any) => Promise.resolve(result()).then(ok, no),
    }
    return q
  }
  return { db: { from }, writes, filters }
}

describe('server progress', () => {
  it('reads only the signed-in customer and finished artwork', async () => {
    const f = fakeDb(false)
    await setsProgress(f.db, 'user-1')
    expect(f.filters).toContainEqual(['portfolios', 'user_id', 'user-1'])
    expect(f.filters).toContainEqual(['portfolio_items', 'status', 'done'])
  })
  it('writes nothing while the ledger tables are absent', async () => {
    const f = fakeDb(false)
    const r = await setsProgress(f.db, 'user-1')
    expect(r.persisted).toBe(false)
    expect(f.writes).toEqual([])
    expect(get(r.editions, 'glassmaker', 'pets').count).toBe(1)
  })
  it('records new slots once the ledger exists', async () => {
    const f = fakeDb(true)
    expect((await setsProgress(f.db, 'user-1')).persisted).toBe(true)
    expect(f.writes.map(w => w[0])).toEqual(['set_progress'])
  })
  it('shows a signed-out visitor every effect and no progress', () => {
    const view = setsView(null)
    expect(view.flatMap(s => s.editions).every(e => e.count === 0 && !e.earned && e.effects.every(x => !x.collected))).toBe(true)
    expect(view.every(s => s.editions.every(e => e.reward.state === 'to_be_announced'))).toBe(true)
    expect(view[0].editions[0].effects[0].ids).toEqual(['jade'])
  })
})
