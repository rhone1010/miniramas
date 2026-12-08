// lib/store/portfolio-render.ts
//
// The render/watermark/upload work for one portfolio item.
//
// MOVED VERBATIM out of app/api/v1/portfolios/items/render/route.ts on
// 2026-09-07. Not rewritten: renderOnePortfolioItem, handleItemFailure,
// failWholePortfolio and maybeFlipReady are byte-identical to the versions
// that shipped in that route, only relocated and exported.
//
// Why it moved. The trigger changed, not the work. Two callers now need the
// same implementation — the cron poller (items/render-poll) and the original
// POST route — and one implementation shared from lib/store is how every
// other shared piece in this codebase is arranged (portfolio-checkout.ts,
// preview.ts, portfolio-replace.ts). Exporting it from the route file instead
// would have left the single implementation sitting behind a Next.js route
// convention, so it came here rather than being duplicated.

import { supabaseAdmin } from '@/lib/supabase'
import { internalBaseUrl, internalHeaders } from '@/lib/store/internal-fetch'
import { sendRemedyCaseEmails } from '@/lib/store/remedy-email'
import { storeCleanOriginal, lockedPreviewPath, recordPreview, PREVIEW_BUCKET, LOCKED_PREVIEW_QUALITY } from '@/lib/store/preview'
import { decideRetry } from '@/lib/store/portfolio-replace'
import { styleIdForPreset } from '@/lib/store/portraits-style-lookup'
import crypto from 'crypto'
import sharp from 'sharp'
import { PETS_35 } from '@/lib/v1/pets/pets-catalog-35'
import { GROUPS_EFFECTS } from '@/lib/v1/groups/groups-effects'
import { bakeFoyerWatermark } from '@/lib/v1/foyer/foyer-watermark'
import { assertBetaPortfolioActive } from './beta-portfolio.next'
import { renderReward } from '@/lib/sets/reward-render'
import { REWARD_EFFECT_IDS } from '@/lib/sets/rewards'
import { consumeReward, releaseReward } from '@/lib/sets/redeem'
import { recordSetsProgress } from '@/lib/sets/store'

/**
 * WHO MAY MOVE AN ITEM. Both callers claim an item ('pending' -> 'rendering', stamping rendering_started_at) before they render it, and the cron poller
 * hands a stale claim to a NEW invocation after ten minutes. So by the time a render finishes (or fails) the row may belong to someone else, or be done.
 * Every write this invocation makes to the item is therefore conditional on the row still being the one IT claimed: still 'rendering', and still carrying
 * the claim stamp it read. A write that matches nothing is a lost claim: it changes nothing and starts nothing, so a finished item is never reset,
 * overwritten or rendered (and billed) a second time by a late retry.
 */
interface Held { stamp: string | null }
function whileHeld(query: any, held: Held): any {
  const q = query.eq('status', 'rendering')
  return held.stamp ? q.eq('rendering_started_at', held.stamp) : q
}
/**
 * Mark an item failed FOR GOOD and record when (failed_at, migration 053): the automatic recovery's two-hour backoff counts from it, and an item with no failure
 * time is never recovered. If the column does not exist yet (the migration is applied separately) the write is repeated without it, so a failure is never lost
 * to a missing column.
 */
async function writeFailed(portfolioItemId: string, held: Held | null, patch: Record<string, unknown>): Promise<{ data: any; error: any }> {
  const run = (p: Record<string, unknown>) => {
    const q = supabaseAdmin.from('portfolio_items').update(p).eq('id', portfolioItemId)
    return (held ? whileHeld(q, held) : q.in('status', ['pending', 'rendering'])).select('id')
  }
  const first = await run({ ...patch, failed_at: new Date().toISOString() })
  if (first?.error && /failed_at/i.test(String(first.error.message ?? first.error))) return await run(patch)
  return first
}
const touched = (data: unknown): boolean => !Array.isArray(data) || data.length > 0         // an unreadable answer is not proof of a lost claim

export async function renderOnePortfolioItem(portfolioItemId: string): Promise<void> {
  let held: Held | null = null
  try {
    const { data: item, error: itemErr } = await supabaseAdmin
      .from('portfolio_items')
      .select('id, portfolio_id, slot, preset, status, attempts, rendering_started_at')
      .eq('id', portfolioItemId)
      .maybeSingle()
    if (itemErr || !item) {
      console.error(`[portfolios/items/render] portfolio_item not found: ${portfolioItemId}`)
      return
    }
    /* A finished or given-up item is never rendered again from here: whatever asked for this render is late. (Re-making a failed item is a decision for a
       person, with the record in front of them: see the retry notes in docs/GOVERNANCE.) */
    if (item.status === 'done' || item.status === 'failed') {
      console.warn(`[portfolios/items/render] ${portfolioItemId} is already ${item.status}: not rendered again`)
      return
    }
    held = { stamp: typeof item.rendering_started_at === 'string' && item.rendering_started_at ? item.rendering_started_at : null }

    const { data: portfolio, error: portfolioErr } = await supabaseAdmin
      .from('portfolios')
      .select('id, user_id, composition, series, source_image, delivery, pose, framing, subject, aspect_ratio, origin')
      .eq('id', item.portfolio_id)
      .maybeSingle()
    if (portfolioErr || !portfolio) {
      console.error(`[portfolios/items/render] portfolio not found for item ${portfolioItemId}`)
      return
    }

    if (portfolio.series !== 'portraits' && portfolio.series !== 'pets' && portfolio.series !== 'groups') {
      console.error(
        `[portfolios/items/render] series '${portfolio.series}' not wired - only 'portraits' ` +
        `is implemented. Item ${portfolioItemId} left in its current state.`,
      )
      return
    }

    /* Read once, used three times below. The column is the authority --
       nothing here counts items or tests size. */
    assertBetaPortfolioActive(portfolio.origin)
    /* A reward creation (origin 'reward', Sets) is complimentary and born unlocked: it is the customer's to view, download and print. */
    const isReward = portfolio.origin === 'reward'
    const purchased = portfolio.delivery === 'purchased' || isReward
    let compositionPurchased = purchased || portfolio.origin === 'beta'
    if (portfolio.composition?.remedy?.original_portfolio_id) {
      const {data:original,error:originalError}=await supabaseAdmin.from('portfolios').select('delivery')
        .eq('id',portfolio.composition.remedy.original_portfolio_id).eq('user_id',portfolio.user_id).maybeSingle()
      if(originalError||!original)throw new Error('remedy_original_missing')
      compositionPurchased=original.delivery==='purchased'
    }

    const isPets = portfolio.series === 'pets'
    const isGroups = portfolio.series === 'groups'
    if (isReward && !REWARD_EFFECT_IDS.has(item.preset)) {
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'unknown_reward_effect', held)
      return
    }
    if (!isReward && isGroups && !Object.hasOwn(GROUPS_EFFECTS, item.preset)) {
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'unknown_groups_effect', held)
      return
    }
    if (!isReward && isPets && !Object.hasOwn(PETS_35, item.preset)) {
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'unknown_pets_effect', held)
      return
    }
    const styleId = isPets || isGroups ? 'realistic' : styleIdForPreset(item.preset)
    const appUrl = internalBaseUrl()

    let genResult: any
    let ok = false
    try {
      assertBetaPortfolioActive(portfolio.origin)
      if (isReward) {
        /* The reward's own master prompt, rendered directly: the Studio engines (and their generic instruction blocks) are not involved. */
        const made = await renderReward({ series: portfolio.series, effectId: item.preset, sourceImageB64: portfolio.source_image, aspect: portfolio.aspect_ratio || '2:3' })
        if (!made.ok && made.code === 'age_restricted') {
          await failWholePortfolio(portfolio.id, 'age_restricted')
          return
        }
        genResult = made.ok ? { result: { ok: true, image_b64: made.imageB64 } } : { error: made.error }
        ok = made.ok
        if (!ok) throw new Error('reward_render_failed:' + (made as any).error)
      }
      const res = isReward ? null as any : await fetch(`${appUrl}/api/v1/${isGroups ? 'groups' : isPets ? 'pets' : 'portraits'}/generate`, {
        method: 'POST',
        /* generate returns clean output only to an authorized caller. This
           is the server's own render of a paid portfolio, so it presents the
           internal secret -- the same one items/render and the cron poller
           check. Nothing else about the request changes. */
        headers: internalHeaders({
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.CRON_SECRET ?? ''}`,
        }),
        body: JSON.stringify(isGroups ? {
          source_image_b64: portfolio.source_image,
          effect_id: item.preset,
          format: portfolio.aspect_ratio || '3:2',
          portfolio_item_id: item.id,
        } : isPets ? {
          source_image_b64: portfolio.source_image,
          style_id: 'realistic',
          preset_id: item.preset,
          action_id: 'as_photographed',
          aspect_ratio: portfolio.aspect_ratio || '2:3',
          scale: 'close_up',
        } : {
          source_image_b64: portfolio.source_image,
          style_id: styleId,
          preset_id: item.preset,
          /* COMPOSITION APPLIES TO A PURCHASED PORTFOLIO ONLY.
             The columns are captured for every size, but reading them back
             for 4/8/16 would change what those bundles render -- their
             pieces have always come out bust/close_up/1:1 -- and that was
             explicitly out of scope. So a preview bundle keeps the literal
             values it has always sent, byte for byte, and only a purchased
             single honours what the customer chose.
             Honouring it for bundles later is this one condition. */
          /* Framing is 'bust' for every size. Discovery has no framing step
             and all three of its aspect choices use the Bust composition
             block, so this is the literal value 4/8/16 have always sent. */
          skip_redirect: portfolio.composition?.skip_redirect === true,
          framing: compositionPurchased ? (portfolio.framing || 'bust') : 'bust',
          scale: 'close_up',
          /* THE CANVAS, CARRIED SEPARATELY FROM THE COMPOSITION. Only a
             purchased portfolio sends it, so a preview bundle's request is
             byte-identical to what it has always been and keeps rendering
             at the framing-derived 1:1.

             Deliberately not `aspect_ratio`: portraits.html sends that as
             '1:1' on every request and depends on the route discarding it
             (portraits.html:6742). output_aspect_ratio is a new field
             nothing else sends. Absent -> the route's existing
             ASPECT_FOR_FRAMING behaviour, unchanged. */
          ...(compositionPurchased && portfolio.aspect_ratio
            ? { output_aspect_ratio: portfolio.aspect_ratio }
            : {}),
          ...(compositionPurchased && portfolio.pose    ? { pose: portfolio.pose }       : {}),
          ...(compositionPurchased && portfolio.subject ? { subject: portfolio.subject } : {}),
        }),
      })
      if (!isReward) genResult = await res.json()

      if (!isReward && res.status === 403 && genResult?.code === 'age_restricted') {
        await failWholePortfolio(portfolio.id, 'age_restricted')
        return
      }
      if (!isReward) ok = res.ok && genResult?.result?.ok && !!genResult?.result?.image_b64
        && genResult?.status !== 'redirected' && genResult?.status !== 'intake_rejected'
    } catch (e: any) {
      console.error(`[portfolios/items/render] fetch to generate failed for ${portfolioItemId}`, e)
      ok = false
    }

    if (!ok) {
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts,
        genResult?.error || genResult?.status || 'generate_failed', held)
      return
    }

    const imageB64: string = genResult.result.image_b64
    const previewId = crypto.randomUUID()
    const storagePath = await storeCleanOriginal(supabaseAdmin, previewId, imageB64, portfolio.series)

    /* FAIL CLOSED, exactly as the bake did. A locked piece may only ever be
       shown its derivative; if there is no derivative there is nothing this
       item is allowed to display, and the clean master is not a substitute.
       So a failure here fails the item rather than marking it done. */
    /* THE LOCKED VIEW CARRIES THE MARK AGAIN (Rich, 2026-09-19).
       This was makeLockedPreview -- a CLEAN 512px copy -- because the bake was
       removed on 2026-09-09 to stop pushing megabytes of PNG at the browser.
       That cost was one `.png()` on a JPEG source, not the price of the
       watermark: bakeWatermark encodes JPEG now and lands below the master it
       came from. So the protection is the mark in the pixels rather than a
       resolution too low to be worth keeping, and the derivative stays 1K. */
    let lockedPreview: Buffer
    try {
      lockedPreview = await sharp(Buffer.from(await bakeFoyerWatermark(imageB64), 'base64'))
        .toColourspace('srgb').jpeg({ quality: LOCKED_PREVIEW_QUALITY, progressive: true, mozjpeg: true }).toBuffer()
    } catch (e: any) {
      console.error(`[portfolios/items/render] locked-preview bake FAILED for ${portfolioItemId}`, e)
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'locked_preview_failed', held)
      return
    }

    // Two objects per piece:
    //   clean master  {series}/{previewId}.png            -- unlock, print, and
    //                                                        an unlocked tile
    //   locked view   locked/{series}/{previewId}.jpg     -- what a locked
    //                                                        browser may see:
    //                                                        watermarked, 1K
    // The old bake at watermarked/{series}/{previewId}.png is still not
    // written; existing ones stay put as the fallback for un-backfilled rows.
    const lockedPath = lockedPreviewPath(portfolio.series, previewId)
    const { error: lockedUpErr } = await supabaseAdmin.storage
      .from(PREVIEW_BUCKET)
      .upload(lockedPath, lockedPreview, {
        contentType: 'image/jpeg',
        upsert: true,
      })
    if (lockedUpErr) {
      console.error(`[portfolios/items/render] locked-preview upload FAILED for ${portfolioItemId}:`, lockedUpErr.message)
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'locked_preview_upload_failed', held)
      return
    }

    /* THE SLOT IS PART OF THE KEY, and it has to be. preview_ledger has a
       UNIQUE constraint on email (uq_preview_ledger_email), and this wrote
       `portfolio:{id}` for every item of a portfolio — identical for all of
       them. So the first item inserted its ledger row and every other item
       was rejected as a duplicate. recordPreview logs that and returns
       false (preview.ts:91-94), the route ignored the answer, and the item
       was still marked done.

       The damage is invisible until the customer tries to unlock: the
       unlock route resolves the clean original through preview_ledger
       (unlock/route.ts:51-57), so for a portfolio of four, three pieces
       would answer preview_not_found for a preview that is sitting in
       storage. Proved against the live database 2026-09-07 — a second
       insert with the same email is rejected outright.

       Verified rather than assumed now: a preview nobody can unlock is not
       a finished piece, so a failed ledger write fails the item. */
    const ledgered = await recordPreview(supabaseAdmin, {
      previewId,
      email: `portfolio:${portfolio.id}:${item.slot}`,
      ipHash: `portfolio:${portfolio.id}:${item.slot}`,
      series: portfolio.series,
      preset: item.preset,
      resolution: '1k',
      storagePath,
      /* BOUGHT OUTRIGHT MEANS BORN UNLOCKED. This is the only place the
         delivery model changes what gets written, and it is one field: a
         purchased piece has no unlock step and no entitlement behind it, so
         stamping unlocked_at here is what makes /status serve the clean
         master and the client show Download instead of Unlock. Neither of
         those needed a change. */
      unlockedAt: purchased ? new Date().toISOString() : null,
    })
    if (!ledgered) {
      console.error(`[portfolios/items/render] ledger write failed for ${portfolioItemId} — not marking done`)
      await handleItemFailure(portfolioItemId, portfolio.id, item.attempts, 'ledger_write_failed', held)
      return
    }

    const { data: finished } = await whileHeld(supabaseAdmin
      .from('portfolio_items')
      .update({ status: 'done', preview_id: previewId })
      .eq('id', portfolioItemId), held).select('id')
    if (!touched(finished)) {
      /* The claim was lost while this render ran (a stale reclaim handed the item to another invocation, or it already finished). This picture is the
         duplicate: it is not attached to the item, so the finished one is never overwritten. */
      console.warn(`[portfolios/items/render] claim on ${portfolioItemId} was lost: discarding the duplicate render (preview ${previewId})`)
      return
    }

    await maybeFlipReady(portfolio.id)
    /* The complimentary entitlement is consumed only now, when the artwork has finished. */
    if (isReward) await consumeReward(supabaseAdmin, portfolio.id)
    /* Sets progress is recorded when artwork finishes, so it never depends on the customer opening My Sets in time. Reward creations never count. */
    else await recordSetsProgress(supabaseAdmin, portfolio.user_id)
    if (portfolio.composition?.remedy?.case_id) {
      try {
        const {data:remedy,error:remedyError}=await supabaseAdmin.rpc('refresh_make_it_right_case',{
          p_case:portfolio.composition.remedy.case_id,p_user:portfolio.user_id,
        })
        if(!remedyError&&remedy)await sendRemedyCaseEmails(remedy)
      } catch { console.warn('[remedy] completion notification awaits reconciliation') }
    }
    console.log(`[portfolios/items/render] done item=${portfolioItemId} preview=${previewId}`)
  } catch (e: any) {
    console.error(`[portfolios/items/render] top-level failure for ${portfolioItemId}:`, e)
    /* A try/catch, not `.catch(...)`: the Supabase builder is a thenable with no `.catch`, so the old form threw a TypeError from INSIDE this handler. The error
       then escaped to the caller, which put the item back to 'pending', so a render that failed for a lasting reason was re-rendered (and billed) again and again. */
    try {
      // never turns a finished item into a failed one (writeFailed is conditional on the claim). The message is recorded as before; recovery treats it as transient
      // only when it names a network or provider condition (render-recovery.ts), so an unexpected error is not retried automatically.
      const { error } = await writeFailed(portfolioItemId, held, { status: 'failed', error: e?.message || 'unhandled_error' })
      if (error) console.error(`[portfolios/items/render] ALSO failed to write error to DB for ${portfolioItemId}:`, error.message ?? error)
    } catch (dbErr: any) {
      console.error(`[portfolios/items/render] ALSO failed to write error to DB for ${portfolioItemId}:`, dbErr)
    }
  }
}

/** Retry SAME effect, per product spec section 13. No substitution. */
async function handleItemFailure(
  portfolioItemId: string, portfolioId: string, currentAttempts: number, reason: string, held: Held,
): Promise<void> {
  const decision = decideRetry(currentAttempts)

  if (!decision.shouldRetry) {
    const { data } = await writeFailed(portfolioItemId, held, { status: 'failed', attempts: decision.attemptNumber, error: reason })
    if (touched(data)) { await maybeFlipReady(portfolioId); await releaseReward(supabaseAdmin, portfolioId) }   // a failed creation never consumes a reward
    return
  }

  /* Back to the queue, but only if this invocation still holds the item. If it does not (finished, failed, or handed to another render), there is
     nothing to retry and nothing to start. */
  const { data: requeued } = await whileHeld(supabaseAdmin
    .from('portfolio_items')
    .update({ status: 'pending', attempts: decision.attemptNumber, error: reason })
    .eq('id', portfolioItemId), held).select('id')
  if (!touched(requeued)) {
    console.warn(`[portfolios/items/render] ${portfolioItemId} is no longer held by this render: no retry started`)
    return
  }

  /* THE RETRY CARRIES THE INTERNAL SECRET. items/render is secret-gated (checkInternalAuth), and this call used to send no Authorization, so every retry
     was refused 401, silently (a 401 is a response, not a throw). It now presents the same secret the dispatch route and the generate call present, and a
     refusal is logged. The claim in items/render ('pending' -> 'rendering', one winner) is what keeps a concurrent dispatch or cron tick from rendering
     the same item twice. Without the secret the item simply stays 'pending' for the cron poller, which is the recovery path. */
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error(`[portfolios/items/render] CRON_SECRET not set: ${portfolioItemId} stays pending for the cron poller`)
    return
  }
  const appUrl = internalBaseUrl()
  await fetch(`${appUrl}/api/v1/portfolios/items/render`, {
    method: 'POST',
    headers: internalHeaders({ 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` }),
    body: JSON.stringify({ portfolioItemId }),
  }).then((res) => {
    if (res && res.ok === false) console.error(`[portfolios/items/render] retry for ${portfolioItemId} was refused: HTTP ${res.status}`)
  }).catch((err) => {
    console.error(`[portfolios/items/render] retry fetch failed for ${portfolioItemId}`, err)
  })
}

async function failWholePortfolio(portfolioId: string, reason: string): Promise<void> {
  await supabaseAdmin
    .from('portfolio_items')
    .update({ status: 'failed', error: reason })
    .eq('portfolio_id', portfolioId)
    .in('status', ['pending', 'rendering'])
  await supabaseAdmin.from('portfolios').update({ status: 'failed' }).eq('id', portfolioId)
  await releaseReward(supabaseAdmin, portfolioId)
  console.error(`[portfolios/items/render] whole portfolio failed: ${portfolioId} reason=${reason}`)
}

async function maybeFlipReady(portfolioId: string): Promise<void> {
  const { data: items, error } = await supabaseAdmin
    .from('portfolio_items')
    .select('status')
    .eq('portfolio_id', portfolioId)
  if (error || !items) return
  const stillWorking = items.some((i) => i.status === 'pending' || i.status === 'rendering')
  if (stillWorking) return
  await supabaseAdmin.from('portfolios').update({ status: 'ready' }).eq('id', portfolioId)
}
