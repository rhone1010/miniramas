/* My Sets: gallery and expanded achievement. Everything shown comes from GET /api/v1/sets; the page decides nothing about eligibility. */
import { medallion, seal } from './medallion.next.js';
import { standing, remaining, rewardLine, escapeText as esc } from './words.next.js';

const TABS = [['portraits', 'Portraits'], ['pets', 'Pets'], ['groups', 'Groups'], ['cross', 'Cross-Series']];
const FILTERS = [['all', 'All'], ['progress', 'In Progress'], ['earned', 'Earned'], ['new', 'Not Started']];
const params = new URLSearchParams(location.search);
const view = { tab: TABS.some(t => t[0] === params.get('from')) ? params.get('from') : 'portraits', filter: 'all' };
const $ = s => document.querySelector(s);
const grid = $('.sets-grid'), note = $('.sets-note'), dialog = $('.set-detail'), tip = $('.set-tip');
let data = null;

const entries = tab => data.sets.flatMap(set => set.editions.filter(e => e.edition === tab).map(edition => ({ set, edition })));
const matches = e => view.filter === 'all' ? true : view.filter === 'earned' ? e.earned : e.status === 'not_offered' ? false : view.filter === 'progress' ? !e.earned && e.count > 0 : !e.earned && e.count === 0;

const badge = (set, e, size) => medallion({ id: set.id, enamel: set.enamel, count: e.count, required: e.required, earned: e.earned, series: e.series, state: e.status === 'ready' ? 'open' : 'quiet', size });

/* The reward is shown clearly before it is earned. Until the owner supplies one, the frame says so. */
const REWARD_WORDS = { locked: 'Complete this Set to receive it', available: 'Earned. Redemption opens soon', redeemed: 'Redeemed' };
function rewardFrame(r) {
  if (r.state === 'to_be_announced') return '<div class="set-detail__frame"><span class="set-detail__kicker">Exclusive reward</span><strong>Artwork to be revealed</strong><span>The reward for this Set has not been supplied yet.</span></div>';
  return `<figure class="set-detail__art"><img src="${esc(r.art)}" alt="${esc(r.name)}"><figcaption><span class="set-detail__kicker">Exclusive reward${r.state === 'redeemed' ? ' · Redeemed' : r.state === 'available' ? ' · Available' : ''}</span><strong>${esc(r.name)}</strong></figcaption></figure>`;
}
const rewardAbout = r => r.state === 'to_be_announced' ? 'Completing this Set earns an exclusive complimentary effect. Details will be announced.' : r.description;
function rewardAction(r, e) {
  if (!data.signedIn) return '<a href="/account">Sign in to track progress</a>';
  if (r.state === 'to_be_announced') return `<button type="button" disabled>${e.earned ? 'Earned. Reward to be announced' : 'Reward not yet available'}</button>`;
  return `<button type="button" disabled>${REWARD_WORDS[r.state]}</button>`;
}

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
    ${badge(set, edition)}<span class="set-card__name">${esc(set.name)}</span><span class="set-card__state">${esc(standing(edition, data.signedIn))}</span></button></li>`).join('');
  document.querySelector('.sets-loading')?.remove();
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
  <div class="set-detail__reward">${rewardFrame(e.reward)}</div>
  <div class="set-detail__body">
    <div class="set-detail__head">${badge(set, e)}<div><h2 id="set-detail-title">${esc(set.name)}</h2><p class="set-detail__series">${esc(e.series)} edition</p><p>${esc(set.line)}</p></div></div>
    <div class="set-detail__progress"><span>${esc(standing(e, data.signedIn))}</span><progress max="${e.required}" value="${e.count}"></progress><small>${esc(remaining(e))}</small></div>
    <h3>${choose ? `Collect any ${e.required}` : 'Qualifying effects'}</h3>
    <ul class="set-effects">${tiles}</ul>
    <h3>Your reward</h3>
    <p>${esc(rewardAbout(e.reward))}</p>
  </div>
  <div class="set-detail__action">${rewardAction(e.reward, e)}</div>`;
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
  tip.innerHTML = `<strong>${esc(set.name)}</strong><span>${esc(e.series)} edition · ${e.count} of ${e.required}</span><span>${esc(remaining(e))}</span><span>${esc(rewardLine(e.reward))}</span>`;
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
  .catch(() => { document.querySelector('.sets-loading')?.remove(); note.hidden = false; note.textContent = 'Sets could not be loaded. Please try again.'; });
