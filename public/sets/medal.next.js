/* The achievement medal: a transparent 320 x 320 medallion shown directly on the interface background, with its name set live beneath it in Inter Medium
   and graduated progress pips beneath the name. Pips are live elements (never baked into the picture): one per qualifying effect, smallest at the left and
   largest at the right, recessed bronze when uncollected and polished gold when collected. */

const AREA = 62;                       /* the pip row, % of the medal's width */
const TAG = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups', cross: 'All Series' };

export function ensureStyles() {
  if (document.querySelector('link[data-sets-medal]')) return;
  const add = (href, mark) => { const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; if (mark) link.dataset[mark] = ''; document.head.append(link); };
  if (!document.querySelector('link[href*="family=Inter"]')) add('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
  add('/sets/type.next.css');
  add('/sets/medal.next.css', 'setsMedal');
}
ensureStyles();

/* Diameters as a percentage of the pip row: graduated 0.62x to 1.38x of a base, capped so a short row stays elegant. */
export function pipSizes(n) {
  if (n < 1) return [];
  const base = Math.min(100 / (n + 0.22 * (n - 1)), 14.5);
  return Array.from({ length: n }, (_, i) => +(base * (n === 1 ? 1 : 0.62 + 0.76 * i / (n - 1))).toFixed(2));
}

const text = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const medalName = id => id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/* size: 'xs' rail and strips, 'sm' gallery, 'md' cards, 'lg' detail and celebration. `tag` adds the small Series identifier.
   selected: the restrained champagne illumination behind the artwork and 112%. `art` overrides the image path. */
export function medal({ id, name, count = 0, required = 1, earned = false, series = '', edition = '', size = 'sm', tag = false, lastOff = false, selected = false, art = '' }) {
  const n = Math.max(1, required), lit = earned ? n : Math.max(0, Math.min(count, n));
  const sizes = pipSizes(n);
  const label = `${name || medalName(id)}${series ? ', ' + series : ''}: ${earned ? 'earned' : `${lit} of ${n} collected`}`;
  const pips = sizes.map((d, i) => `<i class="lm__pip${i < lit && !(lastOff && i === n - 1) ? ' is-on' : ''}${i === n - 1 ? ' is-last' : ''}" style="width:${d}%"></i>`).join('');
  const ph = (Math.max(...sizes) * AREA / 100).toFixed(2);
  return `<span class="lm lm--${size}${earned ? ' is-earned' : ''}${selected ? ' is-selected' : ''}" role="img" aria-label="${text(label)}">`
    + `<span class="lm__art"><img src="${text(art || `/sets/medals/${id}.webp`)}" alt="" width="320" height="320" decoding="async"${size === 'lg' ? '' : ' loading="lazy"'}></span>`
    + `<span class="lm__name">${text(name || medalName(id))}</span>`
    + `<span class="lm__pips" style="width:${AREA}%;--ph:${ph}cqw">${pips}</span>`
    + (tag && edition ? `<span class="lm__tag" data-edition="${text(edition)}">${text(TAG[edition] || series)}</span>` : '')
    + `</span>`;
}

/* The collector seal laid over an effect already collected. Distinct from the selection glow: a solid struck seal, not a halo. */
export function seal() {
  return `<svg class="collector-seal" viewBox="0 0 48 48" aria-label="Collected" role="img"><path d="M24 2l4.3 4.2 5.8-1.6 1.6 5.8 5.8 1.6-1.6 5.8L44 22.2l-4.1 4.3 1.6 5.8-5.8 1.6-1.6 5.8-5.8-1.6L24 46l-4.3-4-5.8 1.6-1.6-5.8-5.8-1.6 1.6-5.8L4 24l4.1-4.3-1.6-5.8 5.8-1.6 1.6-5.8 5.8 1.6z" fill="#c9a15c" stroke="#5a3c14" stroke-width="1.5"/><circle cx="24" cy="24" r="13" fill="#e9cf8d" stroke="#5a3c14" stroke-width="1"/><path d="M17 24.5l5 5 9.5-10.5" fill="none" stroke="#3d280b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
