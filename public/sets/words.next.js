/* How a Set edition's standing is put into words. Shared by My Sets, the contextual modules, the homepage and the celebration. */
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
