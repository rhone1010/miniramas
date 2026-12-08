import { describe, expect, it } from 'vitest'
import { byId, womanVariantOf } from '@/lib/v1/portraits/effect-registry'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { SETS, SERIES, EDITION_COUNT, type SetSeries } from './catalog'
import { OFFERED_EFFECTS } from './effects'
import { computeProgress, type Completion } from './progress'
import { setsProgress } from './store'
import { setsView } from './view'
import { REWARDS, REWARD_EFFECT_IDS, creationSeries, mayRedeem, publicReward, rewardProblems } from './rewards'
import { REWARD_PROMPTS } from './reward-prompts'
import { createRewardCreation, RedeemError } from './redeem'

const known: Record<SetSeries, (id: string) => boolean> = {
  portraits: id => byId(id)?.body === 'live', pets: id => Object.hasOwn(PETS_35, id), groups: id => Object.hasOwn(GROUPS_EFFECTS, id),
}
const get = (list: ReturnType<typeof computeProgress>, setId: string, edition: string) => list.find(p => p.setId === setId && p.edition === edition)!
const done = (series: SetSeries, ...ids: string[]): Completion[] => ids.map(effectId => ({ series, effectId }))

describe('founding Sets catalog', () => {
  it('has the ten sets and the 27 independently earnable achievements', () => {
    expect(SETS).toHaveLength(10)
    expect(EDITION_COUNT).toBe(27)
    for (const s of SETS) {
      const want = s.id === 'triple-crown' ? ['cross'] : s.id === 'timekeeper' ? ['portraits', 'pets'] : SERIES
      expect(s.editions.map(e => e.edition)).toEqual(want)
    }
  })
  it('names only effects that exist and are offered, and every edition can be earned', () => {
    const bad: string[] = []
    for (const s of SETS) for (const e of s.editions) {
      expect(e.status).toBe('ready')
      expect(e.families.length).toBeGreaterThanOrEqual(e.required)
      if (e.edition === 'cross') continue
      for (const id of e.families.flatMap(f => f.ids)) if (!known[e.edition](id) || !OFFERED_EFFECTS[`${e.edition}:${id}`]) bad.push(`${s.id}/${e.edition}/${id}`)
    }
    expect(bad).toEqual([])
  })
  it('gives one pip per qualifying effect', () => {
    const need = (id: string, ed: string) => SETS.find(s => s.id === id)!.editions.find(e => e.edition === ed)!.required
    expect([need('mineralogist', 'portraits'), need('paper-alchemist', 'pets'), need('naturalist', 'pets'), need('timekeeper', 'pets'), need('master-curator', 'groups'), need('triple-crown', 'cross')]).toEqual([3, 2, 2, 5, 5, 3])
  })
  it('never lists a slot twice or a reward effect as a standard qualifying effect', () => {
    for (const s of SETS) for (const e of s.editions) {
      const slots = e.families.flatMap(f => f.ids)
      expect(new Set(slots).size).toBe(slots.length)
      for (const id of slots) expect(REWARD_EFFECT_IDS.has(id)).toBe(false)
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
  it('resolves the approved names: Quartzite is stone, Living Reef is coral, Family Mosaic is its own Groups effect', () => {
    expect(get(computeProgress(done('portraits', 'jade', 'stone', 'crystallized')), 'mineralogist', 'portraits').earned).toBe(true)
    expect(get(computeProgress(done('portraits', 'coral', 'petal_sculpture', 'lichen_granite', 'forest_guardian')), 'naturalist', 'portraits').earned).toBe(true)
    expect(get(computeProgress(done('groups', 'sea_glass', 'stained_glass_faces', 'family_mosaic')), 'glassmaker', 'groups').earned).toBe(true)
    expect(get(computeProgress(done('groups', 'sea_glass', 'stained_glass', 'mosaic_faces')), 'glassmaker', 'groups').earned).toBe(false)
  })
  it('Master Curator needs five different Artists Studio effects; a faces layout does not count twice', () => {
    const p = computeProgress(done('groups', 'art_nouveau', 'art_nouveau_faces', 'origami', 'quilted', 'linocut'))
    expect([get(p, 'master-curator', 'groups').count, get(p, 'master-curator', 'groups').earned]).toEqual([4, false])
    const five = computeProgress(done('pets', 'mosaic_portrait', 'origami', 'sheet_music', 'quilted', 'pencil_sketch'))
    expect(get(five, 'master-curator', 'pets').earned).toBe(true)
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
  const earned = computeProgress(done('portraits', 'sea_glass', 'stained_glass', 'mosaic_portrait'))
  const offered = new Set(Object.keys(OFFERED_EFFECTS).map(k => k.split(':')[1]))
  it('has the ten approved rewards, each with artwork, a prompt and an unoffered effect id', () => {
    expect(REWARDS).toHaveLength(10)
    expect(rewardProblems(REWARDS, offered)).toEqual([])
    expect(REWARDS.map(r => r.effectId).sort()).toEqual(Object.keys(REWARD_PROMPTS).sort())
    for (const r of REWARDS) expect(REWARD_PROMPTS[r.effectId].length).toBeGreaterThan(900)
  })
  it('keeps each prompt self-contained: no generic block appended, every one closes with the likeness line', () => {
    for (const p of Object.values(REWARD_PROMPTS)) expect(p.endsWith("Preserve each subject's individual likeness and distinguishing characteristics.")).toBe(true)
  })
  it('never lets a prompt reach the browser', () => {
    const wire = JSON.stringify(setsView(null))
    for (const p of Object.values(REWARD_PROMPTS)) expect(wire).not.toContain(p.slice(0, 60))
  })
  it('shows every reward unobscured in every state: locked, available, crafting, redeemed', () => {
    const r = (earnedNow: boolean, used: any[] = []) => publicReward('glassmaker', 'portraits', earnedNow, used)
    expect(r(false)).toMatchObject({ state: 'locked', art: '/sets/rewards/murano_glass.webp' })
    expect(r(true).state).toBe('available')
    expect(r(true, [{ setId: 'glassmaker', edition: 'portraits', status: 'reserved' }]).state).toBe('crafting')
    expect(r(true, [{ setId: 'glassmaker', edition: 'portraits', status: 'redeemed' }]).state).toBe('redeemed')
  })
  it('allows redemption only for an earned achievement, once; the award stays', () => {
    expect(mayRedeem('glassmaker', 'portraits', earned)).toBe(true)
    expect(mayRedeem('glassmaker', 'portraits', computeProgress(done('portraits', 'sea_glass')))).toBe(false)
    expect(mayRedeem('glassmaker', 'portraits', earned, [{ setId: 'glassmaker', edition: 'portraits', status: 'reserved' }])).toBe(false)
    expect(mayRedeem('glassmaker', 'pets', earned)).toBe(false)
    expect(get(earned, 'glassmaker', 'portraits').earned).toBe(true)
  })
  it('Triple Crown grants a creation in the customer\'s chosen Series; others in their own', () => {
    expect(creationSeries('cross', 'pets')).toBe('pets')
    expect(creationSeries('cross', 'halloween')).toBeNull()
    expect(creationSeries('groups', 'pets')).toBe('groups')
  })
})

function fakeDb(opts: { ledger?: boolean; rewards?: boolean; items?: any[]; redemptions?: any[]; rpc?: (fn: string, a: any) => any } = {}) {
  const { ledger = true, rewards = true } = opts
  const writes: Array<[string, unknown[]]> = []
  const filters: Array<[string, string, unknown]> = []
  const rpcs: Array<[string, any]> = []
  const rows: Record<string, unknown[]> = {
    portfolios: [{ id: 'p1', series: 'pets', origin: 'beta' }, { id: 'p2', series: 'halloween', origin: 'beta' }, { id: 'pr', series: 'pets', origin: 'reward' }],
    portfolio_items: opts.items ?? [{ portfolio_id: 'p1', preset: 'sea_glass' }, { portfolio_id: 'pr', preset: 'murano_glass' }],
    set_progress: [], set_awards: [], set_reward_redemptions: opts.redemptions ?? [],
  }
  const from = (table: string) => {
    const result = () => ((!ledger && table.startsWith('set_')) || (!rewards && table === 'set_reward_redemptions') ? { data: null, error: { code: 'PGRST205' } } : { data: rows[table], error: null })
    const q: any = {
      select: () => q, eq: (c: string, v: unknown) => { filters.push([table, c, v]); return q }, in: () => q,
      upsert: async (r: unknown[]) => { writes.push([table, r]); return { error: null } },
      then: (ok: any, no: any) => Promise.resolve(result()).then(ok, no),
    }
    return q
  }
  return { db: { from, rpc: (fn: string, a: any) => { rpcs.push([fn, a]); return Promise.resolve(opts.rpc ? opts.rpc(fn, a) : { data: a.p_id, error: null }) } }, writes, filters, rpcs }
}

describe('server progress', () => {
  it('reads only the signed-in customer and finished artwork', async () => {
    const f = fakeDb({ ledger: false })
    await setsProgress(f.db, 'user-1')
    expect(f.filters).toContainEqual(['portfolios', 'user_id', 'user-1'])
    expect(f.filters).toContainEqual(['portfolio_items', 'status', 'done'])
  })
  it('writes nothing while the ledger tables are absent, and counts no reward creation', async () => {
    const f = fakeDb({ ledger: false })
    const r = await setsProgress(f.db, 'user-1')
    expect(r.persisted).toBe(false)
    expect(f.writes).toEqual([])
    expect(get(r.editions, 'glassmaker', 'pets').count).toBe(1)
    expect(get(r.editions, 'glassmaker', 'pets').collected).toEqual(['sea_glass'])
  })
  it('records new slots once the ledger exists', async () => {
    const f = fakeDb()
    const r = await setsProgress(f.db, 'user-1')
    expect(r.persisted && r.rewardsEnabled).toBe(true)
    expect(f.writes.map(w => w[0])).toEqual(['set_progress'])
  })
  it('shows a signed-out visitor every effect and every reward, and no progress', () => {
    const view = setsView(null)
    expect(view.flatMap(s => s.editions).every(e => e.count === 0 && !e.earned && e.effects.every(x => !x.collected) && e.reward.state === 'locked')).toBe(true)
    expect(view.every(s => s.reward.art.startsWith('/sets/rewards/'))).toBe(true)
    expect(view[0].editions[0].effects[0].ids).toEqual(['jade'])
  })
})

describe('complimentary redemption', () => {
  const REQ = '11111111-1111-4111-8111-111111111111'
  const base = { userId: 'user-1', setId: 'glassmaker', edition: 'pets', sourceImageRef: 'b64', aspect: '2:3', requestId: REQ }
  const earnedItems = [
    { portfolio_id: 'p1', preset: 'sea_glass' }, { portfolio_id: 'p1', preset: 'stained_glass' }, { portfolio_id: 'p1', preset: 'mosaic_portrait' },
  ]
  const code = async (p: Promise<unknown>) => { try { await p; return 'ok' } catch (e) { return e instanceof RedeemError ? e.code : String(e) } }

  it('refuses until the ledger and redemption table exist', async () => {
    expect(await code(createRewardCreation(fakeDb({ ledger: false, items: earnedItems }).db, base))).toBe('rewards_unavailable')
    expect(await code(createRewardCreation(fakeDb({ rewards: false, items: earnedItems }).db, base))).toBe('rewards_unavailable')
  })
  it('refuses an achievement that is not earned', async () => {
    const f = fakeDb({ items: [{ portfolio_id: 'p1', preset: 'sea_glass' }] })
    expect(await code(createRewardCreation(f.db, base))).toBe('not_earned')
    expect(f.rpcs).toEqual([])
  })
  it('reserves the one entitlement for an earned achievement, in its own Series', async () => {
    const f = fakeDb({ items: earnedItems })
    expect(await createRewardCreation(f.db, base)).toEqual({ portfolioId: REQ })
    expect(f.rpcs).toHaveLength(1)
    expect(f.rpcs[0][1]).toMatchObject({ p_user: 'user-1', p_set: 'glassmaker', p_edition: 'pets', p_series: 'pets', p_effect: 'murano_glass' })
  })
  it('refuses a second claim, and replays the same request', async () => {
    const used = fakeDb({ items: earnedItems, redemptions: [{ set_id: 'glassmaker', edition: 'pets', status: 'redeemed', portfolio_id: 'x' }] })
    expect(await code(createRewardCreation(used.db, base))).toBe('already_redeemed')
    const busy = fakeDb({ items: earnedItems, redemptions: [{ set_id: 'glassmaker', edition: 'pets', status: 'reserved', portfolio_id: 'x' }] })
    expect(await code(createRewardCreation(busy.db, base))).toBe('already_in_progress')
    const replay = fakeDb({ items: earnedItems, redemptions: [{ set_id: 'glassmaker', edition: 'pets', status: 'reserved', portfolio_id: REQ }] })
    expect(await createRewardCreation(replay.db, base)).toEqual({ portfolioId: REQ })
    expect(replay.rpcs).toEqual([])
  })
  it('turns a lost race at the database into a refusal, not a second creation', async () => {
    const f = fakeDb({ items: earnedItems, rpc: () => ({ data: null, error: { message: 'reward_already_reserved' } }) })
    expect(await code(createRewardCreation(f.db, base))).toBe('already_in_progress')
  })
  it('needs a chosen Series for Triple Crown and refuses a shape Groups does not allow', async () => {
    const crown = [{ portfolio_id: 'p1', preset: 'bronze' }, { portfolio_id: 'pg', preset: 'bronze' }, { portfolio_id: 'pp', preset: 'bronze' }]
    const f = fakeDb({ items: crown }); (f.db as any)
    expect(await code(createRewardCreation(f.db, { ...base, setId: 'triple-crown', edition: 'cross' }))).toBe('series_required')
    expect(await code(createRewardCreation(f.db, { ...base, series: 'groups', edition: 'groups', setId: 'inventor', aspect: '3:4' }))).toBe('shape_not_allowed')
  })
})
