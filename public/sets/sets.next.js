/* Collection Rewards: the achievement catalog (rail), six achievements at a time and the reward fan deck (stage), and the expanded achievement.
   Everything shown comes from GET /api/v1/sets; the page decides nothing about eligibility.
   One selection drives the catalog row, the medal and the reward card together. */
import { medal, seal, pipSizes } from './medal.next.js';
import { mountDeck } from './deck.next.js';
import { standing, remaining, rewardLine, rewardArt, escapeText as esc, loadSets } from './words.next.js';
import { collectButton, wireCollect, needed } from './collect.next.js';
import './celebrate.next.js';

const TABS = [['portraits', 'Portraits'], ['pets', 'Pets'], ['groups', 'Groups'], ['cross', 'Cross-Series']];
const FILTERS = [['all', 'All'], ['progress', 'In Progress'], ['earned', 'Earned'], ['new', 'Not Started']];
const PAGE = 6;
const params = new URLSearchParams(location.search);
const view = { tab: TABS.some(t => t[0] === params.get('from')) ? params.get('from') : 'portraits', filter: 'all' };
const $ = s => document.querySelector(s);
const grid = $('.sets-grid'), catalog = $('.sets-catalog'), note = $('.sets-note'), dialog = $('.set-detail'), tip = $('.set-tip'), count = $('.sets-count');
const prevBtn = $('.sets-pg--prev'), nextBtn = $('.sets-pg--next'), pageInfo = $('.sets-pageinfo');
let data = null, deck = null, list = [];
const picked = {};                                  /* the selected Set, remembered per Series */

const entries = tab => data.sets.flatMap(set => set.editions.filter(e => e.edition === tab).map(edition => ({ set, edition })));
const matches = e => view.filter === 'all' ? true : view.filter === 'earned' ? e.earned : view.filter === 'progress' ? !e.earned && e.count > 0 : !e.earned && e.count === 0;
const badge = (set, e, size, extra = {}) => medal({ id: set.id, name: set.name, count: e.count, required: e.required, earned: e.earned, series: e.series, edition: e.edition, size, ...extra });
const collectionFrom = e => `/collection?from=${e.edition === 'cross' ? 'portraits' : e.edition}`;
const index = () => Math.max(0, list.findIndex(x => x.set.id === picked[view.tab]));

function paintControls() {
  const make = (host, items, key, role) => {
    host.innerHTML = items.map(([id, text]) => `<button type="button" ${role === 'tab' ? `role="tab" aria-selected="${view[key] === id}"` : `aria-pressed="${view[key] === id}"`} data-id="${id}">${text}</button>`).join('');
    host.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; view[key] = b.dataset.id; paint(); host.querySelector(`[data-id="${b.dataset.id}"]`).focus(); };
  };
  make($('.sets-tabs'), TABS, 'tab', 'tab');
  make($('.sets-filters'), FILTERS, 'filter', 'toggle');
  const pick = $('.sets-status');
  pick.innerHTML = FILTERS.map(([id, text]) => `<option value="${id}"${view.filter === id ? ' selected' : ''}>${text}</option>`).join('');
  pick.onchange = () => { view.filter = pick.value; paint(); pick.focus(); };
}

/* Brings the catalog row, the medal and the reward card into step with the selection. */
function sync({ scroll = true } = {}) {
  const at = index(), id = list[at]?.set.id;
  document.querySelectorAll('[data-set]').forEach(el => {
    const on = el.dataset.set === id;
    el.classList.toggle('is-selected', on && el.classList.contains('cat-row'));
    el.setAttribute('aria-pressed', String(on));
    el.querySelector('.lm')?.classList.toggle('is-selected', on);
  });
  const row = catalog.querySelector('.cat-row.is-selected');
  if (row && scroll) row.scrollIntoView({ block: 'nearest' });
  paintMedals(); paintCollect(); paintBrief();
}

/* What the selected medallion asks for, how far along the customer is, and what they receive: visible together without opening anything. */
function paintBrief() {
  const host = $('.sets-brief'), cur = list[index()];
  if (!host) return;
  host.hidden = !cur;
  if (!cur) { host.innerHTML = ''; return; }
  const { set, edition: e } = cur, n = Math.max(1, e.required), lit = e.earned ? n : data.signedIn ? Math.min(e.count, n) : 0, choose = e.effects.length > e.required;
  const shown = choose ? e.effects.slice(0, 5) : e.effects;
  const fx = shown.map(x => `<li class="${x.collected ? 'is-collected' : ''}"><a href="${journey(e, x)}">${x.collected ? '<i aria-hidden="true">✓</i>' : '<i aria-hidden="true"></i>'}<span>${esc(x.label.replace(/^Any | effect$/g, ''))}</span>${x.collected ? '<em class="sr-only"> collected</em>' : ''}</a></li>`).join('');
  host.innerHTML = `<p class="brief__kicker">${esc(e.series)} · ${esc(set.name)}</p>
    <h2>${esc(set.line)}</h2>
    <div class="brief__progress"><strong>${esc(e.earned ? 'Earned' : data.signedIn ? `${lit} of ${n} collected` : `${n} to collect`)}</strong><div class="set-detail__track" aria-hidden="true"><i style="width:${Math.round(lit / n * 100)}%"></i></div></div>
    <h3>${choose ? `Collect any ${n}` : 'Qualifying effects'}</h3>
    <ul class="brief__fx">${fx}</ul>
    ${choose ? `<p class="brief__more">Choose any ${n} effects from the Artists Studio.</p>` : ''}
    <p class="brief__reward"><span>Your free reward</span><strong>${esc(set.reward.name)}</strong></p>`;
}

function paintCollect() {
  const host = $('.sets-collect'), cur = list[index()];
  host.hidden = !cur;
  if (cur) host.innerHTML = collectButton(cur.set, cur.edition, data);
}

function paintMedals() {
  const start = Math.floor(index() / PAGE) * PAGE, shown = list.slice(start, start + PAGE), id = list[index()]?.set.id;
  grid.innerHTML = shown.map(({ set, edition }) => `<li><button type="button" class="sets-medal" data-set="${set.id}" aria-pressed="${set.id === id}" aria-label="${esc(`${set.name}, ${edition.series}: ${standing(edition, data.signedIn)}`)}">${badge(set, edition, 'md', { selected: set.id === id })}</button></li>`).join('');
  const more = list.length > PAGE;
  prevBtn.hidden = nextBtn.hidden = !more; prevBtn.disabled = start <= 0; nextBtn.disabled = start + PAGE >= list.length;
  pageInfo.textContent = list.length ? `${start + 1}–${start + shown.length} of ${list.length}` : '';
}

function choose(id, { fromDeck = false } = {}) {
  picked[view.tab] = id;
  if (!fromDeck) deck?.select(index(), { announce: false, silent: true });
  sync();
}

function paintCatalog() {
  catalog.innerHTML = list.map(({ set, edition }) => `<li><button type="button" class="cat-row${edition.earned ? ' is-earned' : ''}" data-set="${set.id}" aria-pressed="false">
    ${badge(set, edition, 'sm')}<span class="cat-row__text"><strong>${esc(set.name)}</strong><small>${esc(edition.series)} · ${esc(standing(edition, data.signedIn))}</small></span></button></li>`).join('');
}

function paintDeck() {
  const items = list.map(({ set, edition }) => ({ id: set.id, name: set.reward.name, art: rewardArt(set, edition.edition), label: `${set.reward.name}, reward for ${set.name}` }));
  const at = index();
  const host = $('.sets-deck');
  if (!deck) deck = mountDeck(host, items, { initial: at, label: 'Exclusive rewards', onOpen: it => open(it.id), onSelect: it => choose(it.id, { fromDeck: true }) });
  else { deck.items(items); deck.select(at, { announce: false, silent: true }); }
}

function paint() {
  paintControls();
  const all = entries(view.tab);
  list = all.filter(({ edition }) => matches(edition));
  if (list.length && !list.some(x => x.set.id === picked[view.tab])) picked[view.tab] = list[Math.floor((list.length - 1) / 2)].set.id;
  document.querySelector('.sets-loading')?.remove();
  const earnedAll = data.sets.reduce((n, s) => n + s.editions.filter(e => e.earned).length, 0), total = data.sets.reduce((n, s) => n + s.editions.length, 0);
  count.textContent = data.signedIn && data.progressAvailable ? `${earnedAll} of ${total} earned` : `${total} to earn`;
  note.textContent = !data.signedIn ? 'Explore every achievement and reward. Sign in to keep your progress and create your rewards.' : !data.progressAvailable ? 'Your progress could not be loaded. Please try again.' : !list.length ? 'Nothing matches this filter.' : '';
  /* The introduction is for the first visit only; a problem message always shows. */
  if (!data.signedIn && data.progressAvailable !== false && note.textContent) {
    let seen = false; try { seen = !!localStorage.getItem('liten.sets.intro'); localStorage.setItem('liten.sets.intro', '1'); } catch { /* storage unavailable: show it */ }
    if (seen) note.textContent = '';
  }
  note.hidden = !note.textContent;
  paintCatalog(); paintDeck(); sync({ scroll: false });
  catalog.scrollTop = 0;
}

/* The first activation of a medal or row selects it; the second opens the achievement. */
function activate(ev) {
  const el = ev.target.closest('[data-set]'); if (!el) return;
  tip.hidden = true;
  if (el.dataset.set === picked[view.tab]) open(el.dataset.set); else choose(el.dataset.set);
}
grid.addEventListener('click', activate);
wireCollect($('.sets-collect'));
catalog.addEventListener('click', activate);
const page = dir => { const at = Math.floor(index() / PAGE) * PAGE + dir * PAGE; if (at < 0 || at >= list.length) return; choose(list[at].set.id); };
prevBtn.addEventListener('click', () => page(-1));
nextBtn.addEventListener('click', () => page(1));

const REWARD_TERMS = {
  locked: 'Complete this Set to receive one complimentary creation.',
  available: 'This Set is complete. One complimentary creation is ready for you.',
  crafting: 'Your complimentary creation is being crafted.',
  redeemed: 'Your complimentary creation has been made.',
};
const journey = (e, x) => e.edition === 'cross' ? `/${x.ids[0]}-simplified.next.html` : `/${e.edition}-simplified.next.html${x.world ? `?gallery=1&world=${encodeURIComponent(x.world)}` : ''}`;

/* Phone and tablet achievement: where you are, which achievement, how far along, the reward, what is still needed, and the action. */
const phone = matchMedia('(max-width:1023px)');
function phoneDetail(set, e, tiles, choose) {
  const r = e.reward, n = Math.max(1, e.required), lit = e.earned ? n : data.signedIn ? Math.min(e.count, n) : 0;
  const pips = pipSizes(n).map((d, i) => `<i class="${i < lit ? 'is-on' : ''}" style="width:${(11 + 9 * (n === 1 ? 1 : i / (n - 1))).toFixed(1)}px"></i>`).join('');
  const progress = e.earned ? 'Earned' : !data.signedIn ? `${n} ${e.edition === 'cross' ? 'Series' : 'effects'} to collect` : `${lit} of ${n} ${e.edition === 'cross' ? 'Series completed' : 'effects collected'}`;
  const left = e.earned ? 'This Set is complete.' : `You still need ${needed(e)}.`;
  return `<div class="ach-nav">
      <button type="button" class="m-back set-detail__close" aria-label="Back"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <ol><li><button type="button" data-sets-home>Collection Rewards</button></li><li aria-current="page">${esc(e.series)}</li></ol>
    </div>
    <div class="set-detail__body">
      <header class="ach-head"><img src="/sets/medals/${esc(set.id)}.webp" alt="" width="76" height="76">
        <div><h2 id="set-detail-title">${esc(set.name)}</h2><p class="ach-progress"><span>${esc(e.series)}</span> · ${esc(progress)}</p><div class="ach-pips" aria-hidden="true">${pips}</div></div></header>
      <section class="ach-reward" aria-labelledby="ach-reward-title"><h3 id="ach-reward-title">Your Exclusive Reward</h3>
        <img src="${esc(rewardArt(set, e.edition))}" alt="${esc(r.name)}"><p class="ach-reward__name">${esc(r.name)}</p><p class="ach-reward__say">${esc(r.description)}</p></section>
      <section class="ach-need"><h3>Complete Your Set${choose ? ` <small>any ${n}</small>` : ''}</h3><ul class="set-effects">${tiles}</ul><p class="ach-left">${esc(left)}</p></section>
    </div>
    <div class="set-detail__action">${collectButton(set, e, data)}</div>`;
}

function open(setId) {
  const set = data.sets.find(s => s.id === setId);
  if (!set) return;
  let e = set.editions.find(x => x.edition === view.tab);
  if (!e) { e = set.editions[0]; view.tab = e.edition; paint(); }
  const tiles = e.effects.map(x => `<li class="${x.collected ? 'is-collected' : ''}"><a href="${journey(e, x)}"><span class="set-effect__art">${x.art ? `<img src="${esc(x.art)}" alt="" loading="lazy">` : `<b>${esc(x.concept.replace(/^Any | effect$/g, ''))}</b>`}${x.collected ? seal() : ''}</span><span>${esc(x.label.replace(/^Any | effect$/g, ''))}</span></a></li>`).join('');
  const choose = e.effects.length > e.required;
  const r = e.reward, pct = e.earned ? 100 : Math.round(Math.min(e.count, e.required) / e.required * 100);
  if (phone.matches) {
    dialog.classList.add('set-detail--m');
    dialog.innerHTML = phoneDetail(set, e, tiles, choose);
  } else {
    dialog.classList.remove('set-detail--m');
    dialog.innerHTML = `<button type="button" class="set-detail__close" aria-label="Close">×</button>
  <figure class="set-detail__reward"><img src="${esc(rewardArt(set, e.edition))}" alt="${esc(r.name)}"></figure>
  <div class="set-detail__body">
    <header class="set-detail__head">${badge(set, e, 'lg', { tag: false })}<div><p class="set-detail__series">${esc(e.series)} edition</p><h2 id="set-detail-title">${esc(set.name)}</h2><p class="set-detail__line">${esc(set.line)}</p></div></header>
    <div class="set-detail__progress" role="group" aria-label="Progress"><strong>${esc(standing(e, data.signedIn))}</strong><div class="set-detail__track" aria-hidden="true"><i style="width:${data.signedIn ? pct : 0}%"></i></div><span>${esc(remaining(e))}</span></div>
    <h3>${choose ? `Collect any ${e.required}` : 'Qualifying effects'}</h3>
    <ul class="set-effects">${tiles}</ul>
    <section class="set-detail__gift"><h3>Your Exclusive Reward</h3><p class="set-detail__rname">${esc(r.name)}</p><p>${esc(r.description)}</p><p class="set-detail__terms">${esc(data.signedIn ? REWARD_TERMS[r.state] : REWARD_TERMS.locked)}</p></section>
  </div>
  <div class="set-detail__action">${collectButton(set, e, data)}</div>`;
  }
  dialog.dataset.set = setId; wireCollect(dialog);
  tip.hidden = true;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.set-detail__body').scrollTop = 0;
  history.replaceState(null, '', '#set=' + setId);
}

/* Closing leaves the Series, filter and selection exactly as they were. */
dialog.addEventListener('close', () => { history.replaceState(null, '', location.pathname + location.search); document.querySelector(`.sets-medal[data-set="${dialog.dataset.set}"], .cat-row[data-set="${dialog.dataset.set}"]`)?.focus({ preventScroll: true }); });
/* Back returns to wherever the customer came from: the artwork, the effects gallery or the homepage when they arrived by a link; the Collection Rewards list otherwise. */
let arrivedByLink = false;
dialog.addEventListener('click', ev => {
  if (ev.target.closest('[data-sets-home]')) { arrivedByLink = false; return dialog.close(); }
  if (ev.target !== dialog && !ev.target.closest('.set-detail__close')) return;
  if (arrivedByLink && phone.matches && ev.target.closest('.set-detail__close') && history.length > 1) {
    let internal = false; try { internal = new URL(document.referrer).origin === location.origin; } catch {}
    if (internal) return history.back();
  }
  dialog.close();
});

function showTip(card) {
  if (!matchMedia('(hover:hover) and (min-width:1024px)').matches) return;
  const found = entries(view.tab).find(x => x.set.id === card.dataset.set); if (!found) return;
  const { set, edition: e } = found;
  tip.innerHTML = `<strong>${esc(set.name)}</strong><span>${esc(e.series)} · ${e.count} of ${e.required}</span><span>${esc(remaining(e))}</span><span>${esc(rewardLine(e.reward))}</span>`;
  tip.hidden = false;
  const r = card.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
  tip.style.top = (r.bottom + t.height + 8 < innerHeight ? r.bottom - 4 : r.top - t.height + 4) + 'px';
}
grid.addEventListener('pointerover', ev => { const c = ev.target.closest('[data-set]'); if (c && ev.pointerType === 'mouse') showTip(c); });
grid.addEventListener('pointerout', ev => { if (!ev.relatedTarget?.closest?.('[data-set]')) tip.hidden = true; });
grid.addEventListener('focusin', ev => { const c = ev.target.closest('[data-set]'); if (c && c.matches(':focus-visible')) showTip(c); });
grid.addEventListener('focusout', () => { tip.hidden = true; });

loadSets()
  .then(d => { data = d; paint(); const m = location.hash.match(/^#set=([a-z-]+)$/); if (m) { if (list.some(x => x.set.id === m[1])) choose(m[1]); arrivedByLink = true; open(m[1]); } })
  .catch(() => { document.querySelector('.sets-loading')?.remove(); note.hidden = false; note.textContent = 'Sets could not be loaded. Please try again.'; });
