/* My Sets: the achievement gallery, the reward fan deck and the expanded achievement. Everything shown comes from GET /api/v1/sets; the page decides nothing about eligibility. */
import { medal, seal } from './medal.next.js';
import { mountDeck } from './deck.next.js';
import { standing, remaining, rewardLine, escapeText as esc, loadSets } from './words.next.js';
import './celebrate.next.js';

const TABS = [['portraits', 'Portraits'], ['pets', 'Pets'], ['groups', 'Groups'], ['cross', 'Cross-Series']];
const FILTERS = [['all', 'All'], ['progress', 'In Progress'], ['earned', 'Earned'], ['new', 'Not Started']];
const params = new URLSearchParams(location.search);
const view = { tab: TABS.some(t => t[0] === params.get('from')) ? params.get('from') : 'portraits', filter: 'all' };
const $ = s => document.querySelector(s);
const grid = $('.sets-grid'), note = $('.sets-note'), dialog = $('.set-detail'), tip = $('.set-tip'), count = $('.sets-count');
let data = null, deck = null;
const picked = {};                                  /* the deck's selected Set, remembered per Series */

const entries = tab => data.sets.flatMap(set => set.editions.filter(e => e.edition === tab).map(edition => ({ set, edition })));
const matches = e => view.filter === 'all' ? true : view.filter === 'earned' ? e.earned : view.filter === 'progress' ? !e.earned && e.count > 0 : !e.earned && e.count === 0;
const badge = (set, e, size, tag) => medal({ id: set.id, name: set.name, count: e.count, required: e.required, earned: e.earned, series: e.series, edition: e.edition, size, tag });
const collectionFrom = e => `/collection?from=${e.edition === 'cross' ? 'portraits' : e.edition}`;

function paintControls() {
  const make = (host, list, key, role) => {
    host.innerHTML = list.map(([id, text]) => `<button type="button" ${role === 'tab' ? `role="tab" aria-selected="${view[key] === id}"` : `aria-pressed="${view[key] === id}"`} data-id="${id}">${text}</button>`).join('');
    host.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; view[key] = b.dataset.id; paint(); host.querySelector(`[data-id="${b.dataset.id}"]`).focus(); };
  };
  make($('.sets-tabs'), TABS, 'tab', 'tab');
  make($('.sets-filters'), FILTERS, 'filter', 'toggle');
}

function paintDeck() {
  const items = entries(view.tab).map(({ set }) => ({ id: set.id, name: set.reward.name, art: set.reward.art, label: `${set.reward.name}, reward for ${set.name}` }));
  const mid = Math.floor((items.length - 1) / 2), at = picked[view.tab] ? Math.max(0, items.findIndex(i => i.id === picked[view.tab])) : mid;
  const host = $('.sets-deck');
  if (!deck) deck = mountDeck(host, items, { initial: at, label: 'Exclusive rewards', onOpen: it => open(it.id), onSelect: it => { picked[view.tab] = it.id; } });
  else { deck.items(items); deck.select(at, { announce: false, silent: true }); }
}

function paint() {
  paintControls();
  const all = entries(view.tab), shown = all.filter(({ edition }) => matches(edition));
  grid.innerHTML = shown.map(({ set, edition }) => `<li><button type="button" class="set-card${edition.earned ? ' is-earned' : ''}" data-set="${set.id}">
    ${badge(set, edition, 'sm')}<span class="set-card__name">${esc(set.name)}</span><span class="set-card__state">${esc(standing(edition, data.signedIn))}</span></button></li>`).join('');
  document.querySelector('.sets-loading')?.remove();
  const earnedAll = data.sets.reduce((n, s) => n + s.editions.filter(e => e.earned).length, 0), total = data.sets.reduce((n, s) => n + s.editions.length, 0);
  count.textContent = data.signedIn && data.progressAvailable ? `${earnedAll} of ${total} earned` : `${total} achievements to earn`;
  note.textContent = !data.signedIn ? 'Explore every achievement and reward. Sign in to keep your progress and create your rewards.' : !data.progressAvailable ? 'Your progress could not be loaded. Please try again.' : !shown.length ? 'Nothing matches this filter.' : '';
  note.hidden = !note.textContent;
  paintDeck();
  $('.sets-top').scrollTop = 0;
}

const REWARD_KICKER = { locked: 'Complimentary reward', available: 'Complimentary reward · Ready to create', crafting: 'Complimentary reward · Being crafted', redeemed: 'Complimentary reward · Created' };
function rewardAction(set, e) {
  const r = e.reward;
  if (!data.signedIn) return '<a class="set-detail__btn" href="/account">Sign in to track progress and create your reward</a>';
  if (r.state === 'locked') return `<button type="button" class="set-detail__btn" disabled>Complete this Set to create ${esc(r.name)}</button>`;
  if (r.state === 'available') return data.rewardsEnabled
    ? `<a class="set-detail__btn is-gold" href="/reward?set=${set.id}&edition=${e.edition}">Create My Reward</a>`
    : '<button type="button" class="set-detail__btn" disabled>Create My Reward · opening soon</button>';
  if (r.state === 'crafting') return `<a class="set-detail__btn" href="${collectionFrom(e)}">Being crafted · View My Collection</a>`;
  return `<a class="set-detail__btn is-gold" href="${collectionFrom(e)}">View My Reward</a>`;
}

const journey = (e, x) => e.edition === 'cross' ? `/${x.ids[0]}-simplified.next.html` : `/${e.edition}-simplified.next.html${x.world ? `?gallery=1&world=${encodeURIComponent(x.world)}` : ''}`;

function open(setId) {
  const set = data.sets.find(s => s.id === setId);
  if (!set) return;
  let e = set.editions.find(x => x.edition === view.tab);
  if (!e) { e = set.editions[0]; view.tab = e.edition; paint(); }
  const tiles = e.effects.map(x => `<li class="${x.collected ? 'is-collected' : ''}"><a href="${journey(e, x)}"><span class="set-effect__art">${x.art ? `<img src="${esc(x.art)}" alt="" loading="lazy">` : `<b>${esc(x.concept.replace(/^Any | effect$/g, ''))}</b>`}${x.collected ? seal() : ''}</span><span>${esc(x.label.replace(/^Any | effect$/g, ''))}</span></a></li>`).join('');
  const choose = e.effects.length > e.required;
  const r = e.reward;
  dialog.innerHTML = `<button type="button" class="set-detail__close" aria-label="Close">×</button>
  <figure class="set-detail__reward"><img src="${esc(r.art)}" alt="${esc(r.name)}"><figcaption><span class="set-detail__kicker">${REWARD_KICKER[r.state]}</span><strong>${esc(r.name)}</strong></figcaption></figure>
  <div class="set-detail__body">
    <div class="set-detail__head">${medal({ id: set.id, name: set.name, count: e.count, required: e.required, earned: e.earned, series: e.series, edition: e.edition, size: 'lg', tag: true })}<div><h2 id="set-detail-title">${esc(set.name)}</h2><p class="set-detail__series">${esc(e.series)} edition</p><p>${esc(set.line)}</p>
      <p class="set-detail__standing"><strong>${esc(standing(e, data.signedIn))}</strong><span>${esc(remaining(e))}</span></p></div></div>
    <h3>${choose ? `Collect any ${e.required}` : 'Qualifying effects'}</h3>
    <ul class="set-effects">${tiles}</ul>
    <h3>Your reward</h3>
    <p class="set-detail__about"><strong>${esc(r.name)}.</strong> ${esc(r.description)} Complimentary: one creation, with no charge, once the Set is earned. The achievement stays earned.</p>
  </div>
  <div class="set-detail__action">${rewardAction(set, e)}</div>`;
  dialog.dataset.set = setId;
  tip.hidden = true;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.set-detail__body').scrollTop = 0;
  history.replaceState(null, '', '#set=' + setId);
}

/* Closing leaves the Series, filter and scroll exactly as they were: the gallery is never rebuilt behind the detail. */
dialog.addEventListener('close', () => { history.replaceState(null, '', location.pathname + location.search); grid.querySelector(`[data-set="${dialog.dataset.set}"]`)?.focus({ preventScroll: true }); });
dialog.addEventListener('click', ev => { if (ev.target === dialog || ev.target.closest('.set-detail__close')) dialog.close(); });
grid.addEventListener('click', ev => { const card = ev.target.closest('[data-set]'); if (card) { tip.hidden = true; open(card.dataset.set); } });

function showTip(card) {
  if (!matchMedia('(hover:hover) and (min-width:1024px)').matches) return;
  const { set, edition: e } = entries(view.tab).find(x => x.set.id === card.dataset.set);
  tip.innerHTML = `<strong>${esc(set.name)}</strong><span>${esc(e.series)} · ${e.count} of ${e.required}</span><span>${esc(remaining(e))}</span><span>${esc(rewardLine(e.reward))}</span>`;
  tip.hidden = false;
  const r = card.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
  tip.style.top = (r.bottom + t.height + 8 < innerHeight ? r.bottom - 8 : r.top - t.height + 8) + 'px';
}
grid.addEventListener('pointerover', ev => { const c = ev.target.closest('[data-set]'); if (c) showTip(c); });
grid.addEventListener('pointerout', ev => { if (!ev.relatedTarget?.closest?.('[data-set]')) tip.hidden = true; });
grid.addEventListener('focusin', ev => { const c = ev.target.closest('[data-set]'); if (c && c.matches(':focus-visible')) showTip(c); });
grid.addEventListener('focusout', () => { tip.hidden = true; });
$('.sets-top').addEventListener('scroll', () => { tip.hidden = true; });

loadSets()
  .then(d => { data = d; paint(); const m = location.hash.match(/^#set=([a-z-]+)$/); if (m) open(m[1]); })
  .catch(() => { document.querySelector('.sets-loading')?.remove(); note.hidden = false; note.textContent = 'Sets could not be loaded. Please try again.'; });
