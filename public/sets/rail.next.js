/* Collection Rewards in the contextual rail (Worlds, Effects, My Collection), and collector seals on effect cards already collected.
   Presentation only: progress comes from GET /api/v1/sets. The module gives way to every existing control: it shrinks to its heading, then hides.
   Never on Series, Shape or Print Shop. */
import { medal, seal } from './medal.next.js';
import { remaining, rewardLine, escapeText as esc, loadSets } from './words.next.js';
import './celebrate.next.js';
if (/collection/.test(location.pathname)) import('./artwork-medals.next.js');

const SHOWN = 4, FULL = 154, COMPACT = 38;
const desktop = matchMedia('(min-width:1024px)');
const collectionPage = /collection/.test(location.pathname);

function currentSeries() {
  if (window.LitenDiscoverySeries && !collectionPage) return window.LitenDiscoverySeries;
  try { const s = JSON.parse(sessionStorage.getItem('liten.studioNav.v1') || 'null')?.series; if (['portraits', 'pets', 'groups'].includes(s)) return s; } catch (_) {}
  return 'portraits';
}

/* The World being browsed, when there is one (Effects gallery: ?world=, otherwise the Studio's remembered World). */
function currentWorld() {
  const w = new URLSearchParams(location.search).get('world');
  if (w) return w;
  try { return JSON.parse(sessionStorage.getItem('liten.studioNav.v1') || 'null')?.world || ''; } catch (_) { return ''; }
}

/* Achievements of the current World first (Timekeeper in Ages Past, Inventor in Toys); then nearest to completion, then earned, then those not yet begun. */
function relevant(data, series) {
  const world = currentWorld();
  const list = data.sets.flatMap(set => set.editions.filter(e => (e.edition === series || e.edition === 'cross') && e.status !== 'not_offered').map(e => ({ set, e })));
  const here = ({ e }) => world && e.effects.some(x => x.world === world) && e.edition !== 'cross' ? 0 : 1;
  const rank = ({ e }) => e.earned ? 1 : e.count > 0 ? 0 : e.status === 'ready' ? 2 : 3;
  return list.sort((a, b) => here(a) - here(b) || rank(a) - rank(b) || b.e.count / b.e.required - a.e.count / a.e.required);
}

let data = null, module, tip;

function build() {
  const series = currentSeries();
  module = document.createElement('section'); module.className = 'sets-rail'; module.setAttribute('aria-label', 'Collection Rewards');
  module.innerHTML = `<header><h3>Collection Rewards</h3><a href="/sets?from=${series}">View Rewards</a></header><p class="sets-rail__sub">Collect artwork. Unlock exclusive effects for free.</p><ul>${relevant(data, series).slice(0, SHOWN).map(({ set, e }) =>
    `<li><a href="/sets?from=${e.edition}#set=${set.id}" data-set="${set.id}" data-edition="${e.edition}" aria-label="${esc(`${set.name}, ${e.series}: ${e.earned ? 'earned' : `${e.count} of ${e.required}`}`)}">${medal({ id: set.id, name: set.name, count: e.count, required: e.required, earned: e.earned, series: e.series, edition: e.edition, size: 'xs' })}</a></li>`).join('')}</ul>`;
  tip = document.createElement('div'); tip.className = 'sets-rail-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.append(tip);
  const show = link => {
    if (!desktop.matches) return;
    const set = data.sets.find(s => s.id === link.dataset.set), e = set.editions.find(x => x.edition === link.dataset.edition);
    tip.innerHTML = `<strong>${esc(set.name)}</strong><span>${esc(e.series)} edition · ${e.count} of ${e.required}</span><span>${esc(remaining(e))}</span><span>${esc(rewardLine(e.reward))}</span>`;
    tip.hidden = false;
    const r = link.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left)) + 'px';
    tip.style.top = Math.max(8, r.top - t.height - 10) + 'px';
  };
  module.addEventListener('pointerover', ev => { const a = ev.target.closest('[data-set]'); if (a && ev.pointerType === 'mouse') show(a); });
  module.addEventListener('pointerout', ev => { if (!ev.relatedTarget?.closest?.('[data-set]')) tip.hidden = true; });
  module.addEventListener('focusin', ev => { const a = ev.target.closest('[data-set]'); if (a?.matches(':focus-visible')) show(a); });
  module.addEventListener('focusout', () => { tip.hidden = true; });
}

const visible = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const set = (el, prop, value) => { if (el.style[prop] !== value) el.style[prop] = value; };
function mode(name) { if (module.dataset.mode !== name) { module.dataset.mode = name; if (name === 'hidden') tip.hidden = true; } }
function place(host, where) { if (module.parentElement !== host) host.append(module); if (module.dataset.where !== where) { module.dataset.where = where; for (const p of ['left', 'top', 'width', 'visibility']) module.style[p] = ''; } }
function withdraw() { if (module.isConnected) module.remove(); tip.hidden = true; }

function worlds() {
  const rail = document.querySelector('#stage-c .sc-editorial');
  if (!desktop.matches) { const landing = document.querySelector('#stage-c .sc-landing'); if (!landing) return withdraw(); place(landing, 'strip'); mode('full'); return; }
  if (!visible(rail)) return withdraw();
  place(rail, 'worlds');
  const intro = rail.querySelector('.sc-introduction'), list = rail.querySelector('.sc-preview-list');
  const bottom = rail.getBoundingClientRect().bottom - 14, from = (visible(intro) ? intro : rail).getBoundingClientRect().bottom;
  const fit = bottom - from >= FULL + 40 ? 'full' : bottom - from >= COMPACT + 8 ? 'compact' : 'hidden';
  mode(fit);
  /* Effect names under a hovered World come first: the module steps aside when they need its place. */
  const names = list?.classList.contains('is-on') ? list.lastElementChild : null;
  set(module, 'visibility', names && names.getBoundingClientRect().bottom > bottom - (fit === 'full' ? FULL : COMPACT) - 6 ? 'hidden' : '');
}

function effects() {
  const groups = window.LitenDiscoverySeries === 'groups';
  const rail = document.querySelector(groups ? '.room--curator' : '#discoveryRail');
  if (document.body.matches('.is-format,.groups-shapes')) return withdraw();
  if (!desktop.matches) {
    const gallery = groups ? document.getElementById('effectFloor')?.parentElement : document.getElementById('stageScroll');
    if (!visible(gallery)) return withdraw();
    place(gallery, 'strip'); mode('full'); return;
  }
  const list = rail?.querySelector(groups ? '#groupsExplore' : '.dcur__map');
  if (!visible(list)) return withdraw();
  const card = [...document.querySelectorAll('.native-selection-card')].find(visible), next = [...document.querySelectorAll('.native-continue')].find(visible);
  const top = list.getBoundingClientRect().top;
  const entries = [...list.querySelectorAll('button,a')].filter(visible).map(el => el.getBoundingClientRect().bottom);
  const listEnd = entries.length ? Math.max(...entries) + list.scrollTop : top;
  const limit = (card || next)?.getBoundingClientRect().top ?? rail.getBoundingClientRect().bottom;
  /* Between the Effects List and Current Selection when both keep their full size; otherwise its heading alone, in the free space under
     Current Selection; otherwise not at all. Nothing else is moved or resized. */
  let fit = 'hidden', at = 0;
  const room = limit - listEnd - 8;
  if (room >= FULL) { fit = 'full'; at = limit - FULL - 8; }
  else if (room >= COMPACT) { fit = 'compact'; at = limit - COMPACT - 8; }
  else if (card && next && next.getBoundingClientRect().top - card.getBoundingClientRect().bottom - 12 >= COMPACT) { fit = 'compact'; at = card.getBoundingClientRect().bottom + 6; }
  if (fit === 'hidden') { if (!module.isConnected) rail.append(module); mode(fit); return; }
  place(rail, 'effects'); mode(fit);
  /* Placed within the rail's own box: the rail may be a containing block of its own. */
  const box = list.getBoundingClientRect(), frame = module.offsetParent || rail, origin = frame.getBoundingClientRect();
  set(module, 'left', box.left - origin.left - frame.clientLeft + 'px'); set(module, 'width', box.width + 'px'); set(module, 'top', at - origin.top - frame.clientTop + frame.scrollTop + 'px');
}

function collection() {
  const rail = document.getElementById('discoveryRail');
  if (!visible(rail)) return withdraw();
  /* Phones and tablets: no separate module under the artwork; its own achievements sit on the artwork frame instead (artwork-medals.next.js). */
  if (!desktop.matches) return withdraw();
  place(rail, desktop.matches ? 'collection' : 'strip');
  if (!desktop.matches) { mode('full'); return; }
  const others = [...rail.children].filter(el => el !== module && visible(el) && getComputedStyle(el).position !== 'absolute');
  const used = others.length ? Math.max(...others.map(el => el.getBoundingClientRect().bottom)) : rail.getBoundingClientRect().top;
  const room = rail.getBoundingClientRect().bottom - used - 24;
  mode(room >= FULL ? 'full' : room >= COMPACT ? 'compact' : 'hidden');
}

function seals(series) {
  const ids = new Set(data.sets.flatMap(s => s.editions.filter(e => e.edition === series).flatMap(e => e.effects.filter(x => x.collected).flatMap(x => x.ids))));
  document.querySelectorAll('#stageScroll .card[data-base-id],#effectFloor [data-effect-id],#stage-c .sc-grid [data-effect]').forEach(card => {
    const has = card.querySelector(':scope > .sets-seal'), due = ids.has(card.dataset.effectId || card.dataset.baseId || card.dataset.effect);
    if (due && !has) { const mark = document.createElement('span'); mark.className = 'sets-seal'; mark.title = 'Collected'; mark.innerHTML = seal(); card.append(mark); card.classList.add('sets-collected'); }
    else if (!due && has) { has.remove(); card.classList.remove('sets-collected'); }
  });
}

function paint() {
  if (!data) return;
  if (collectionPage) return collection();
  const stage = document.getElementById('stage-c');
  const gallery = new URLSearchParams(location.search).has('gallery');
  seals(currentSeries());
  if (gallery) return effects();
  if (stage && !stage.classList.contains('sc-in-shape') && !stage.classList.contains('sc-in-gallery')) return worlds();
  withdraw();
}

const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/sets/rail.next.css'; document.head.append(style);
loadSets()
  .then(d => { data = d; build(); paint(); setInterval(paint, 400); addEventListener('resize', paint); document.addEventListener('click', () => setTimeout(paint, 60)); })
  .catch(() => {});     /* the Studio works the same without the module */
