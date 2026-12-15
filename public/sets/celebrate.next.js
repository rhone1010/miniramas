/* The achievement notification: one restrained card when the final qualifying artwork completes. No confetti, no modal, no repeats.
   The browser only remembers which achievements it has already announced; whether one is earned comes from the server (GET /api/v1/sets). */
import { medal } from './medal.next.js';
import { loadSets, escapeText as esc, detailUrl } from './words.next.js';

const KEY = 'liten.sets.announced.v2', BASE = 'liten.sets.baseline.v2';
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

function earnedList(data) {
  return data.sets.flatMap(set => set.editions.filter(e => e.earned).map(e => ({ set, e, key: `${set.id}:${e.edition}` })));
}

/* Which achievements are new since this browser last looked. The first look only records a baseline, except for achievements the server dates within the last two days. */
export function newlyEarned(data) {
  const now = earnedList(data), seen = new Set(read(KEY) || []), based = !!read(BASE);
  const fresh = now.filter(x => !seen.has(x.key) && (based || (x.e.earnedAt && Date.now() - Date.parse(x.e.earnedAt) < 2 * 864e5)));
  return { fresh, all: now };
}

export function remember(list) { write(KEY, [...new Set([...(read(KEY) || []), ...list.map(x => x.key)])]); write(BASE, true); }

function show(fresh, onCollection) {
  const card = document.createElement('aside');
  card.className = 'sets-notice'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
  const first = fresh[0], many = fresh.length > 1;
  card.innerHTML = `<link rel="stylesheet" href="/sets/celebrate.next.css">
    <div class="sets-notice__medals">${fresh.slice(0, 3).map(x => medal({ id: x.set.id, name: x.set.name, count: x.e.required, required: x.e.required, earned: false, lastOff: true, series: x.e.series, edition: x.e.edition, size: 'md', tag: true })).join('')}</div>
    <div class="sets-notice__text"><p class="sets-notice__kicker">Achievement earned</p>
      <h2>${many ? `${fresh.length} achievements` : esc(first.set.name)}</h2>
      <p>${many ? fresh.map(x => `${esc(x.set.name)} · ${esc(x.e.series)}`).join('<br>') : `${esc(first.e.series)} edition`}</p>
      <div class="sets-notice__actions"><a class="is-gold" href="${many ? '/sets' : detailUrl(first.set.id, first.e.edition)}">Discover My Reward${many ? 's' : ''}</a>
      ${onCollection ? '<button type="button" data-close>Continue</button>' : '<a href="/collection?from=' + (first.e.edition === 'cross' ? 'portraits' : first.e.edition) + '">Continue to My Collection</a>'}</div></div>
    <button type="button" class="sets-notice__x" data-close aria-label="Dismiss">×</button>`;
  document.body.append(card);
  /* The final pip lights, then the medal is complete. */
  requestAnimationFrame(() => setTimeout(() => card.querySelectorAll('.lm').forEach(m => { const last = m.querySelector('.lm__pip.is-last'); last?.classList.add('is-on', 'is-lighting'); m.classList.add('is-earned'); }), 450));
  card.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) card.remove(); });
  remember(fresh);
}

export async function celebrate() {
  try {
    const data = await loadSets();
    if (!data.signedIn || !data.progressAvailable) return;
    const { fresh, all } = newlyEarned(data);
    if (!fresh.length) { remember(all); return; }
    show(fresh, /collection/.test(location.pathname));
  } catch (_) { /* never in the way */ }
}
/* The card appears where the finished artwork is received (My Collection) and on Collection Rewards. Elsewhere the page only records a first baseline, silently. */
if (/collection|sets/.test(location.pathname)) celebrate();
else if (!read(BASE)) loadSets().then(d => { if (d.signedIn && d.progressAvailable) remember(earnedList(d)); }).catch(() => {});
