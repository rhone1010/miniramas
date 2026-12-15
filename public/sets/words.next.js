/* How a Set edition's standing is put into words. Shared by Collection Rewards, the contextual modules, the homepage and the celebration. */
export function standing(e, signedIn) {
  if (e.earned) return 'Earned';
  if (!signedIn) return e.required + (e.edition === 'cross' ? ' Series to complete' : ' effects to collect');
  return e.count ? `${e.count} of ${e.required} collected` : 'Not started';
}

const plain = x => x.replace(/^Any | effect$/g, '');

export function remaining(e) {
  if (e.earned) return 'Complete';
  const left = e.effects.filter(x => !x.collected).map(x => x.concept);
  if (e.edition === 'cross') return 'Still needed: ' + left.map(plain).join(', ');
  if (e.effects.length > e.required) return `${e.required - e.count} more of your choice from the Artists Studio`;
  return 'Still needed: ' + left.join(', ');
}

const TAIL = { locked: 'complimentary when earned', available: 'ready to create', crafting: 'being crafted now', redeemed: 'created' };
export const rewardLine = r => `Reward: ${r.name}, ${TAIL[r.state]}`;

export const shortName = id => id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
export const escapeText = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* One cached read of the Sets, shared by every module on a page. */
let pending = null;
export function loadSets(force = false) {
  if (!pending || force) {
    pending = fetch('/api/v1/sets', { credentials: 'same-origin', cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('sets'); return r.json(); });
    pending.catch(() => { pending = null; });
  }
  return pending;
}

/* Where a reward's achievement opens. */
export const detailUrl = (setId, edition) => `/sets?from=${edition}#set=${setId}`;
export const firstEdition = set => (set.editions.find(e => e.earned) || set.editions[0]).edition;

/* Reward preview artwork in the customer's own series. Pets and Groups previews are the same reward effects rendered on a pet and on a group; the portrait preview remains the fallback. */
const SERIES_ART = { pets: ['precious_opal', 'murano_glass', 'gilded_papercraft', 'damascus_steel', 'living_sculpture', 'aurora', 'timeless_royalty', 'the_automaton', 'the_masterpiece'], groups: ['precious_opal', 'murano_glass', 'gilded_papercraft', 'damascus_steel', 'living_sculpture', 'aurora', 'the_automaton', 'the_masterpiece'] };
export const rewardArt = (set, edition) => SERIES_ART[edition]?.includes(set.reward.effectId) ? `/sets/rewards/${edition}/${set.reward.effectId}.webp` : set.reward.art;
