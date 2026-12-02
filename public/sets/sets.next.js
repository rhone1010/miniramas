/* My Sets: gallery and expanded achievement. Everything shown comes from GET /api/v1/sets; the page decides nothing about eligibility. */
import { medallion, seal } from './medallion.next.js';

const TABS = [['portraits', 'Portraits'], ['pets', 'Pets'], ['groups', 'Groups'], ['cross', 'Cross-Series']];
const FILTERS = [['all', 'All'], ['progress', 'In Progress'], ['earned', 'Earned'], ['new', 'Not Started']];
const params = new URLSearchParams(location.search);
const view = { tab: TABS.some(t => t[0] === params.get('from')) ? params.get('from') : 'portraits', filter: 'all' };
const $ = s => document.querySelector(s);
const grid = $('.sets-grid'), note = $('.sets-note'), dialog = $('.set-detail'), tip = $('.set-tip');
let data = null;

const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const entries = tab => data.sets.flatMap(set => set.editions.filter(e => e.edition === tab).map(edition => ({ set, edition })));
const matches = e => view.filter === 'all' ? true : view.filter === 'earned' ? e.earned : e.status === 'not_offered' ? false : view.filter === 'progress' ? !e.earned && e.count > 0 : !e.earned && e.count === 0;

function standing(e) {
  if (e.earned) return 'Earned';
  if (e.status === 'not_offered') return 'Not yet offered for ' + e.series;
  if (e.status === 'needs_approval') return 'In preparation';
  if (!data.signedIn) return e.required + ' artworks to collect';
  return e.count ? `${e.count} of ${e.required} collected` : 'Not started';
}

function remaining(e) {
  const left = e.effects.filter(x => !x.collected).map(x => x.concept);
  if (e.earned) return 'Complete';
  if (e.status === 'not_offered') return 'Not yet offered for ' + e.series;
  if (e.effects.length > e.required || e.edition === 'cross') {
    const need = e.required - e.count;
    return e.edition === 'cross' ? 'Still needed: ' + left.map(x => x.replace(/^Any | effect$/g, '')).join(', ') : `${need} more of your choice`;
  }
  return 'Still needed: ' + [...left, ...(e.awaiting ? [`${e.awaiting} to be announced`] : [])].join(', ');
}

const badge = (set, e, size) => medallion({ id: set.id, enamel: set.enamel, count: e.count, required: e.required, earned: e.earned, series: e.series, state: e.status === 'ready' ? 'open' : 'quiet', size });

function paintControls() {
  const make = (host, list, key, role) => {
    host.innerHTML = list.map(([id, text]) => `<button type="button" ${role === 'tab' ? `role="tab" aria-selected="${view[key] === id}"` : `aria-pressed="${view[key] === id}"`} data-id="${id}">${text}</button>`).join('');
    host.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; view[key] = b.dataset.id; paint(); $('.sets-stage').scrollTop = 0; host.querySelector(`[data-id="${b.dataset.id}"]`).focus(); };
  };
  make($('.sets-tabs'), TABS, 'tab', 'tab');
  make($('.sets-filters'), FILTERS, 'filter', 'toggle');
}

function paint() {
  paintControls();
  const shown = entries(view.tab).filter(({ edition }) => matches(edition));
  grid.innerHTML = shown.map(({ set, edition }) => `<li><button type="button" class="set-card is-${edition.status}${edition.earned ? ' is-earned' : ''}" data-set="${set.id}">
    ${badge(set, edition)}<span class="set-card__name">${esc(set.name)}</span><span class="set-card__state">${esc(standing(edition))}</span></button></li>`).join('');
  note.textContent = !shown.length ? 'Nothing here yet.' : !data.signedIn ? 'Explore every Set. Sign in to keep your progress.' : !data.progressAvailable ? 'Your progress could not be loaded. Please try again.' : '';
  note.hidden = !note.textContent;
  celebrate();
}

/* A restrained shine, once, the first time an earned badge is seen on this device. */
function celebrate() {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem('liten.sets.seen') || '[]'); } catch (_) {}
  grid.querySelectorAll('.set-card.is-earned').forEach(card => {
    const key = view.tab + ':' + card.dataset.set;
    if (seen.includes(key)) return;
    card.classList.add('is-new'); seen.push(key);
  });
  try { localStorage.setItem('liten.sets.seen', JSON.stringify(seen)); } catch (_) {}
}

function open(setId) {
  const found = entries(view.tab).find(x => x.set.id === setId);
  if (!found) return;
  const { set, edition: e } = found;
  const tiles = e.effects.map(x => `<li class="${x.collected ? 'is-collected' : ''}"><span class="set-effect__art">${x.art ? `<img src="${esc(x.art)}" alt="" loading="lazy">` : `<b>${esc(x.concept.replace(/^Any | effect$/g, ''))}</b>`}${x.collected ? seal() : ''}</span><span>${esc(x.label)}</span></li>`).join('')
    + Array.from({ length: e.awaiting }, () => '<li class="is-awaiting"><span class="set-effect__art"><b>?</b></span><span>To be announced</span></li>').join('');
  const choose = e.effects.length > e.required;
  dialog.innerHTML = `<button type="button" class="set-detail__close" aria-label="Close">×</button>
  <div class="set-detail__reward"><div class="set-detail__frame"><span class="set-detail__kicker">Exclusive reward</span><strong>Artwork to be revealed</strong><span>The reward for this Set has not been supplied yet.</span></div></div>
  <div class="set-detail__body">
    <div class="set-detail__head">${badge(set, e)}<div><h2 id="set-detail-title">${esc(set.name)}</h2><p class="set-detail__series">${esc(e.series)} edition</p><p>${esc(set.line)}</p></div></div>
    <div class="set-detail__progress"><span>${esc(standing(e))}</span><progress max="${e.required}" value="${e.count}"></progress><small>${esc(remaining(e))}</small></div>
    <h3>${choose ? `Collect any ${e.required}` : 'Qualifying effects'}</h3>
    <ul class="set-effects">${tiles}</ul>
    <h3>Your reward</h3>
    <p>Completing this Set earns an exclusive complimentary effect. Details will be announced.</p>
  </div>
  <div class="set-detail__action">${data.signedIn ? '<button type="button" disabled>Reward not yet available</button>' : '<a href="/account">Sign in to track progress</a>'}</div>`;
  dialog.dataset.set = setId;
  dialog.showModal();
  dialog.scrollTop = 0;
  history.replaceState(null, '', '#set=' + setId);
}

/* Closing leaves the Series, filter and gallery scroll exactly as they were: the gallery is never rebuilt behind the detail. */
dialog.addEventListener('close', () => { history.replaceState(null, '', location.pathname + location.search); grid.querySelector(`[data-set="${dialog.dataset.set}"]`)?.focus({ preventScroll: true }); });
dialog.addEventListener('click', ev => { if (ev.target === dialog || ev.target.closest('.set-detail__close')) dialog.close(); });
grid.addEventListener('click', ev => { const card = ev.target.closest('[data-set]'); if (card) { tip.hidden = true; open(card.dataset.set); } });

function showTip(card) {
  if (!matchMedia('(hover:hover) and (min-width:1024px)').matches) return;
  const { set, edition: e } = entries(view.tab).find(x => x.set.id === card.dataset.set);
  tip.innerHTML = `<strong>${esc(set.name)}</strong><span>${esc(e.series)} edition · ${e.count} of ${e.required}</span><span>${esc(remaining(e))}</span><span>Reward: to be announced</span>`;
  tip.hidden = false;
  const r = card.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
  tip.style.top = (r.bottom + t.height + 8 < innerHeight ? r.bottom - 8 : r.top - t.height + 8) + 'px';
}
grid.addEventListener('pointerover', ev => { const c = ev.target.closest('[data-set]'); if (c) showTip(c); });
grid.addEventListener('pointerout', ev => { if (!ev.relatedTarget?.closest?.('[data-set]')) tip.hidden = true; });
grid.addEventListener('focusin', ev => { const c = ev.target.closest('[data-set]'); if (c && c.matches(':focus-visible')) showTip(c); });
grid.addEventListener('focusout', () => { tip.hidden = true; });
$('.sets-stage').addEventListener('scroll', () => { tip.hidden = true; });

fetch('/api/v1/sets', { credentials: 'same-origin', cache: 'no-store' })
  .then(r => { if (!r.ok) throw Error(); return r.json(); })
  .then(d => { data = d; paint(); const m = location.hash.match(/^#set=([a-z-]+)$/); if (m) open(m[1]); })
  .catch(() => { note.hidden = false; note.textContent = 'Sets could not be loaded. Please try again.'; });
