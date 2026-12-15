/* "Collect Your Reward": one button, one set of states, shared by Collection Rewards and the expanded achievement.
   Incomplete: muted but interactive; hover, focus, click or tap says exactly what is still needed.
   Complete: illuminated gold, opens the existing complimentary reward journey (Photo, Analysis, Shape, Craft, My Collection).
   Redeemed: "View Your Reward". Signed out: discovery stays public; signing in is asked for when progress or redemption is wanted. Entitlement rules are the server's and are not decided here. */
import { escapeText as esc } from './words.next.js';

const plainSeries = x => x.replace(/^Any | effect$/g, '');
const pretty = x => /_/.test(x) ? x.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : x;
const and = list => list.length < 2 ? (list[0] || '') : list.length === 2 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];

/* The outstanding requirements, from the Set's own progress. */
export function needed(e) {
  const left = e.effects.filter(x => !x.collected);
  if (e.edition === 'cross') return `an effect from ${and(left.map(x => plainSeries(x.concept)))}`;
  if (e.effects.length > e.required) {
    const n = Math.max(1, e.required - e.count);
    return `${n} more distinct Artists Studio ${n === 1 ? 'effect' : 'effects'}`;
  }
  return and(left.map(x => pretty(x.concept)));
}
export const stillNeed = e => `You still need ${needed(e)} to complete this Set and collect your reward.`;

const collectionFrom = e => `/collection?from=${e.edition === 'cross' ? 'portraits' : e.edition}`;
let uid = 0;

/* Returns { html, kind }. kind: 'gold' | 'muted' | 'link' */
export function collectButton(set, e, data) {
  const id = `collect-tip-${++uid}`, r = e.reward;
  const muted = (message, extra = '') => `<div class="collect"><button type="button" class="collect__btn is-muted" aria-disabled="true" aria-describedby="${id}" data-collect="muted">Collect Your Reward</button>
    <p class="collect__tip" id="${id}" role="status" hidden>${message}${extra}</p></div>`;
  if (!data.signedIn) return muted('Sign in to track your progress and collect your reward. ', '<a href="/account">Sign in</a>');
  if (r.state === 'redeemed') return `<div class="collect"><a class="collect__btn is-gold" href="${collectionFrom(e)}">View Your Reward</a></div>`;
  if (r.state === 'crafting') return `<div class="collect"><a class="collect__btn is-muted" href="${collectionFrom(e)}">Being crafted · View My Collection</a></div>`;
  if (r.state === 'available') {
    if (data.rewardsEnabled) return `<div class="collect"><a class="collect__btn is-gold" href="/reward?set=${esc(set.id)}&edition=${esc(e.edition)}">Collect Your Reward</a></div>`;
    return muted('This Set is complete. Your reward is ready, and reward creation opens soon.');
  }
  return muted(esc(stillNeed(e)));
}

/* One delegated wiring per root: hover and focus on a pointer device, click or tap anywhere. */
export function wireCollect(root) {
  if (root.__collect) return; root.__collect = true;
  let timer = 0;
  const tipOf = b => b.closest('.collect')?.querySelector('.collect__tip');
  const hideAll = () => root.querySelectorAll('.collect__tip').forEach(t => { t.hidden = true; });
  const show = b => { const t = tipOf(b); if (!t) return; hideAll(); t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, 7000); };
  root.addEventListener('click', ev => {
    const b = ev.target.closest('[data-collect=muted]');
    if (b) { ev.preventDefault(); const t = tipOf(b); if (t && !t.hidden) { t.hidden = true; } else show(b); return; }
    if (!ev.target.closest('.collect__tip')) hideAll();
  });
  root.addEventListener('pointerover', ev => { const b = ev.target.closest('[data-collect=muted]'); if (b && ev.pointerType === 'mouse') show(b); });
  root.addEventListener('pointerout', ev => { const b = ev.target.closest('[data-collect=muted]'); if (b && ev.pointerType === 'mouse' && !b.matches(':focus-visible')) tipOf(b).hidden = true; });
  root.addEventListener('focusin', ev => { const b = ev.target.closest('[data-collect=muted]'); if (b && b.matches(':focus-visible')) show(b); });
  root.addEventListener('focusout', ev => { const b = ev.target.closest('[data-collect=muted]'); if (b) tipOf(b).hidden = true; });
  root.addEventListener('keydown', ev => { if (ev.key === 'Escape') hideAll(); });
}
