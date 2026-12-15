/* The reward fan deck: one reusable component for the homepage and Collection Rewards.
   Overlapping, gently rotated 2:3 cards; the selected card comes forward. First activation selects, the second opens the achievement.
   Mouse: hover lifts. Touch: swipe browses, tap selects or opens. Keyboard and the arrow buttons work everywhere. */

const text = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function ensureDeckStyles() {
  if (document.querySelector('link[data-sets-deck]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = '/sets/deck.next.css'; link.dataset.setsDeck = '';
  document.head.append(link);
}

/* items: [{ id, name, art, label }]  ->  { select(i), items(list), index() }. onOpen(item) runs on the second activation of the selected card. */
export function mountDeck(host, items, { onOpen = () => {}, onSelect = () => {}, label = 'Exclusive rewards', initial = 0, range = 4 } = {}) {
  ensureDeckStyles();
  let list = items, sel = Math.min(Math.max(initial, 0), Math.max(0, items.length - 1));
  host.classList.add('fd');
  host.innerHTML = `<button type="button" class="fd__nav fd__nav--prev" aria-label="Previous reward"><span aria-hidden="true">‹</span></button>
    <ul class="fd__stage" role="group" aria-roledescription="carousel" aria-label="${text(label)}"></ul>
    <button type="button" class="fd__nav fd__nav--next" aria-label="Next reward"><span aria-hidden="true">›</span></button>
    <p class="fd__live" role="status" aria-live="polite"></p>`;
  const stage = host.querySelector('.fd__stage'), live = host.querySelector('.fd__live');
  const prev = host.querySelector('.fd__nav--prev'), next = host.querySelector('.fd__nav--next');
  let swiped = false;

  function build() {
    stage.innerHTML = list.map((it, i) => `<li class="fd__item"><button type="button" class="fd__card" data-i="${i}" aria-label="${text(it.label || it.name)}">
      <img src="${text(it.art)}" alt="" draggable="false" loading="${i < 3 ? 'eager' : 'lazy'}" decoding="async"><span class="fd__title">${text(it.name)}</span></button></li>`).join('');
    place();
  }
  function place() {
    const n = list.length;
    stage.querySelectorAll('.fd__card').forEach(card => {
      const i = +card.dataset.i, o = i - sel, a = Math.abs(o);
      card.style.setProperty('--o', o); card.style.setProperty('--ao', Math.min(a, 12)); card.style.setProperty('--sg', Math.sign(o));
      card.classList.toggle('is-far', a > range);
      card.setAttribute('aria-current', o === 0 ? 'true' : 'false');
      card.tabIndex = o === 0 ? 0 : -1;
      card.parentElement.style.zIndex = String(200 - a);
    });
    prev.disabled = sel <= 0; next.disabled = sel >= n - 1;
    host.dataset.empty = n ? '' : 'true';
  }
  function select(i, { announce = true, silent = false } = {}) {
    if (!list.length) return;
    sel = Math.min(Math.max(i, 0), list.length - 1);
    place();
    if (announce) live.textContent = `${list[sel].name}, ${sel + 1} of ${list.length}. Select again to open.`;
    if (!silent) onSelect(list[sel], sel);
  }

  stage.addEventListener('click', ev => {
    if (swiped) { swiped = false; return; }
    const card = ev.target.closest('.fd__card');
    if (!card || card.classList.contains('is-far')) return;
    const i = +card.dataset.i;
    if (i === sel) onOpen(list[i], i); else select(i);
  });
  prev.addEventListener('click', () => select(sel - 1));
  next.addEventListener('click', () => select(sel + 1));
  host.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowRight') { ev.preventDefault(); select(sel + 1); stage.querySelector('[aria-current="true"]')?.focus({ preventScroll: true }); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); select(sel - 1); stage.querySelector('[aria-current="true"]')?.focus({ preventScroll: true }); }
  });

  /* Swipe: a horizontal drag of one third of a card or more browses; anything shorter is a tap. */
  let from = null;
  stage.addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') from = { x: ev.clientX, y: ev.clientY }; });
  stage.addEventListener('pointerup', ev => {
    if (!from) return;
    const dx = ev.clientX - from.x, dy = ev.clientY - from.y; from = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) { swiped = true; select(sel + (dx < 0 ? 1 : -1)); setTimeout(() => { swiped = false; }, 350); }
  });
  stage.addEventListener('pointercancel', () => { from = null; });

  build();
  return { select, index: () => sel, current: () => list[sel], items(next) { list = next; sel = Math.min(sel, Math.max(0, list.length - 1)); build(); } };
}
