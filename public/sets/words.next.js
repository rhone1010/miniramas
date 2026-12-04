/* How a Set edition's standing is put into words. Shared by My Sets and the rail module. */
export function standing(e, signedIn) {
  if (e.earned) return 'Earned';
  if (e.status === 'not_offered') return 'Not yet offered for ' + e.series;
  if (e.status === 'needs_approval') return 'In preparation';
  if (!signedIn) return e.required + ' artworks to collect';
  return e.count ? `${e.count} of ${e.required} collected` : 'Not started';
}

export function remaining(e) {
  const left = e.effects.filter(x => !x.collected).map(x => x.concept);
  if (e.earned) return 'Complete';
  if (e.status === 'not_offered') return 'Not yet offered for ' + e.series;
  if (e.effects.length > e.required || e.edition === 'cross') {
    const need = e.required - e.count;
    return e.edition === 'cross' ? 'Still needed: ' + left.map(x => x.replace(/^Any | effect$/g, '')).join(', ') : `${need} more of your choice`;
  }
  return 'Still needed: ' + [...left, ...(e.awaiting ? [`${e.awaiting} to be announced`] : [])].join(', ');
}

export const rewardLine = r => 'Reward: ' + ({ to_be_announced: 'to be announced', locked: (r.name || '') + ', after completion', available: (r.name || '') + ', available', redeemed: (r.name || '') + ', redeemed' })[r.state];

export const escapeText = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
