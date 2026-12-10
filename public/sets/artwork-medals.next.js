/* Phone and tablet artwork detail in My Collection: the effect name and Series on one line, and small medallions on the artwork frame for the
   achievements THIS artwork counts toward (the same matching the server uses for progress), each opening that achievement.
   The medallions are page elements laid over the frame; the artwork file, downloads and prints never include them. */
import { loadSets, escapeText as esc, detailUrl } from './words.next.js';

const small = matchMedia('(max-width:1023px)');
const RETURN = 'liten.collection.artwork';
const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/sets/artwork-medals.next.css'; document.head.append(style);

/* Achievements this particular artwork contributes to. An unfinished or locked artwork contributes to none yet. */
export function contributes(data, piece) {
  if (!piece || piece.locked || piece.crafting || piece.failed) return [];
  const series = String(piece.series || '').toLowerCase(), effect = String(piece.effectId || piece.name || '').toLowerCase();
  return data.sets.flatMap(set => set.editions.filter(e => e.status === 'ready' && (e.edition === 'cross'
    ? e.effects.some(x => x.ids.includes(series))
    : e.edition === series && e.effects.some(x => (x.match || x.ids).includes(effect)))).map(e => ({ set, edition: e })));
}

let data = null;
function decorate() {
  const panel = document.querySelector('.mc-artwork-rail'), piece = window.FEATURED;
  if (!panel || !piece || !small.matches) return;
  if (!panel.dataset.lined) {
    panel.dataset.lined = '1';
    const name = panel.querySelector('.mc-artwork-name'), meta = panel.querySelector('.mc-artwork-meta');
    const [series, made] = (meta?.textContent || '').split(' • ');
    if (name && series) {
      const tail = document.createElement('span'); tail.className = 'mc-artwork-series'; tail.textContent = '· ' + series;
      const line = document.createElement('div'); line.className = 'mc-artwork-line';
      name.before(line); line.append(name, tail);
      meta.textContent = made || '';
    }
  }
  if (!data || panel.dataset.medals) return;
  panel.dataset.medals = '1';
  const art = panel.querySelector('.mc-artwork-preview'); if (!art) return;
  const frame = document.createElement('div'); frame.className = 'mc-art-frame';
  art.before(frame); frame.append(art);
  const list = contributes(data, piece);
  if (!list.length) return;
  const row = document.createElement('ul'); row.className = 'mc-art-medals'; row.setAttribute('aria-label', 'Achievements this artwork counts toward');
  row.innerHTML = list.map(({ set, edition }) => `<li><a href="${detailUrl(set.id, edition.edition)}" aria-label="${esc(`${set.name} achievement, ${edition.series}`)}" title="${esc(set.name)}"><img src="/sets/medals/${esc(set.id)}.webp" alt="" width="40" height="40"></a></li>`).join('');
  row.addEventListener('click', () => { try { sessionStorage.setItem(RETURN, JSON.stringify({ key: piece.key, at: Date.now() })); } catch {} });
  frame.append(row);
}

/* Coming back from an achievement opens the same artwork again. */
function restore() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(RETURN) || 'null'); } catch {}
  if (!saved || Date.now() - saved.at > 1800000) return;
  const back = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' || /\/sets/.test(document.referrer);
  if (!back) return;
  let tries = 0;
  const timer = setInterval(() => {
    const card = document.querySelector(`#mycollGrid .card[data-piece="${CSS.escape(String(saved.key))}"]`);
    if (card && typeof window.featurePiece === 'function') {
      clearInterval(timer);
      try { sessionStorage.removeItem(RETURN); } catch {}
      card.click();
    } else if (++tries > 60) clearInterval(timer);
  }, 250);
}

loadSets().then(d => { data = d; decorate(); }).catch(() => {});
new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
decorate(); restore();
