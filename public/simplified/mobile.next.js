/* Phone and tablet presentation (below 1024px): the Series composition, the Effects filter strip and stage geometry.
   Desktop is untouched. No photograph, eligibility, generation or payment logic lives here; every action presses the existing control. */
(() => {
  'use strict';
  if (window.__litenMobile) return;
  window.__litenMobile = true;
  const small = matchMedia('(max-width:1023px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const isHome = path === '/' || /^\/homepage(-semicircle|-refined)?(\.next\.html)?$/.test(path);
  const isSeries = /^\/series(\.next\.html)?$/.test(path);
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = '/simplified/mobile.next.css';
  if (!document.querySelector('link[href="/simplified/mobile.next.css"]')) document.head.append(link);
  if (isHome) document.documentElement.classList.add('m-home');
  if (isSeries) document.documentElement.classList.add('m-series-page');

  /* ---- Homepage and Choose Your Series: Portraits and Pets above, Groups across the foot. ---- */
  const SERIES = [
    { id: 'portraits', name: 'Portraits', line: 'Explore artistic worlds', focus: '50% 30%' },
    { id: 'pets', name: 'Pets', line: 'Companions, reimagined', focus: '50% 55%' },
    { id: 'groups', name: 'Groups', line: 'Everyone together, as art', focus: '50% 38%' }
  ];
  /* ---- The front door on phones and tablets: what LITEN is, then the way into the Studio. "Explore the Studio" opens the Series
     composition (?studio=1) exactly as it was. Gifts and Sets follow further down. ---- */
  const studio = new URLSearchParams(location.search).get('studio') === '1';
  if (isHome && !studio) document.documentElement.classList.add('m-intro-page');
  function landing() {
    const anchor = document.querySelector('.liten-masthead');
    if (!anchor || document.querySelector('.m-intro')) return;
    const intro = document.createElement('div');
    intro.className = 'm-intro';
    intro.innerHTML =
      '<section class="m-intro__hero" aria-labelledby="m-intro-title">' +
      '<p class="m-intro__eyebrow">Your Personal Art Studio</p>' +
      '<h1 id="m-intro-title">Familiar faces.<br>Extraordinary art.</h1>' +
      '<div class="m-intro__art">' +
      '<img src="/homepage/assets/series-mobile/portraits.webp" alt="A portrait made as a mosaic" style="object-position:50% 30%" fetchpriority="high">' +
      '<img src="/previews/pets/pets_jade.jpg" alt="A cat carved in jade" style="object-position:50% 62%" fetchpriority="high">' +
      '<img src="/homepage/assets/series-mobile/groups.webp" alt="A group of friends in oil paint" style="object-position:50% 40%" fetchpriority="high">' +
      '</div>' +
      '<p class="m-intro__lead">Transform the people, pets and moments you love into extraordinary works of art.</p>' +
      '<p class="m-intro__count">Over 150 artistic effects. Uniquely yours.</p>' +
      '<a class="m-intro__go" href="/homepage-semicircle.next.html?studio=1">Explore the Studio <span aria-hidden="true">→</span></a>' +
      '<p class="m-intro__close">Create something personal. Give something unforgettable.</p>' +
      '</section>' +
      '<section class="m-intro__gifts" aria-labelledby="m-intro-gifts">' +
      '<img src="/gift-wizard/catalog-samples/portraits-matted-scene-mobile.webp" alt="A framed and matted LITEN portrait on a wall" loading="lazy">' +
      '<div><p class="m-intro__eyebrow">Gifts</p><h2 id="m-intro-gifts">Made to be given.</h2><p>Turn a favorite creation into a print, canvas, mug or card.</p><a href="/gifts.next.html">Explore Gifts</a></div>' +
      '</section>';
    anchor.after(intro);
  }
  const art = id => '/homepage/assets/series-mobile/' + id + '.webp';
  const enter = id => '/' + id + '-simplified.next.html';

  function seriesStage() {
    const anchor = document.querySelector(isSeries ? '.elastic-nav' : '.liten-masthead');
    if (!anchor || document.querySelector('.m-series')) return;
    const stage = document.createElement('section');
    stage.className = 'm-series'; stage.setAttribute('aria-label', 'Series');
    if (isHome) stage.innerHTML = '<h1 class="m-series__title">Your Photos.<br>Endless Possibilities.</h1>';
    const grid = document.createElement('div'); grid.className = 'm-series__grid';
    let open = null;
    SERIES.forEach(series => {
      const tile = document.createElement('button');
      tile.type = 'button'; tile.className = 'm-series__tile'; tile.dataset.series = series.id;
      tile.setAttribute('aria-label', 'Show ' + series.name);
      tile.innerHTML = '<img src="' + art(series.id) + '" alt="" style="object-position:' + series.focus + '"><span>' + series.name + ' <i aria-hidden="true">›</i></span>';
      tile.onclick = () => expand(series, tile);
      grid.append(tile);
    });
    stage.append(grid);
    anchor.after(stage);

    /* First tap: the artwork grows to fill the screen below the masthead. Second tap, or Enter: into the Series. */
    function expand(series, tile) {
      if (open) return;
      const view = document.createElement('div');
      view.className = 'm-expand'; view.setAttribute('role', 'dialog'); view.setAttribute('aria-modal', 'true'); view.setAttribute('aria-label', series.name);
      view.innerHTML = '<a class="m-expand__art" href="' + enter(series.id) + '" aria-label="Enter ' + series.name + '"><img src="' + art(series.id) + '" alt="" style="object-position:' + series.focus + '"></a>' +
        '<button type="button" class="m-expand__close" aria-label="Close">×</button>' +
        '<div class="m-expand__foot"><h2>' + series.name + '</h2><p>' + series.line + '</p><a class="m-expand__enter" href="' + enter(series.id) + '">Enter ' + series.name + ' →</a></div>';
      const head = document.querySelector('.liten-masthead');
      const top = Math.max(0, head ? head.getBoundingClientRect().bottom : 0);
      const place = r => Object.assign(view.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
      const full = () => ({ top, left: 0, width: document.documentElement.clientWidth, height: innerHeight - top });
      place(reduced.matches ? full() : tile.getBoundingClientRect());
      document.body.append(view);
      document.body.classList.add('m-expanded');
      if (!reduced.matches) { void view.offsetWidth; view.classList.add('is-moving'); place(full()); }
      view.classList.add('is-open');
      const fit = () => place(full());
      addEventListener('resize', fit);
      const close = () => {
        if (!open) return;
        open = null; view.style.pointerEvents = 'none'; view.querySelectorAll('a,button').forEach(el => { el.style.pointerEvents = 'none'; }); removeEventListener('resize', fit); document.removeEventListener('keydown', key);
        document.body.classList.remove('m-expanded'); view.classList.remove('is-open');
        const done = () => { view.remove(); tile.focus({ preventScroll: true }); };
        if (reduced.matches) done(); else { place(tile.getBoundingClientRect()); setTimeout(done, 320); }
      };
      const key = event => {
        if (event.key === 'Escape') close();
        if (event.key !== 'Tab') return;
        const items = [...view.querySelectorAll('a,button')], at = items.indexOf(document.activeElement);
        event.preventDefault(); items[(at + (event.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      };
      document.addEventListener('keydown', key);
      view.querySelector('.m-expand__close').onclick = close;
      open = close;
      view.querySelector('.m-expand__enter').focus({ preventScroll: true });
    }
    addEventListener('pageshow', event => { if (event.persisted && open) open(); });
  }

  /* ---- Choose Your Effect and Choose a Shape: where the stage begins, and one filter strip. ---- */
  function effectsStage() {
    const gallery = window.LitenGallery;
    if (!gallery) return;
    const groups = window.LitenDiscoverySeries === 'groups';
    const main = document.querySelector(groups ? '#workshop' : '#discoveryView');
    const scroll = document.querySelector(groups ? '#deck' : '#stageScroll');
    const nav = document.querySelector('.elastic-nav');
    if (!main || !scroll || !nav) return;
    const strip = document.createElement('div'); strip.className = 'm-filters';
    const homes = new Map();
    const take = node => {
      if (!node || node.parentElement === strip) return;
      if (!homes.has(node)) homes.set(node, [node.parentElement, node.nextSibling]);
      strip.append(node);
    };
    const label = button => {
      const id = button.dataset.target || button.dataset.siloId;
      return gallery.categoryName(id) || button.getAttribute('title') || button.getAttribute('aria-label') || id;
    };
    /* Choose a Shape begins with what is being made: the photograph, the chosen effect, and a way to change the photograph
       (the same upload window as everywhere else). It only mirrors the Studio's own selection. */
    let card = null;
    function summary() {
      const grid = [...document.querySelectorAll('#aspectView .aspect-row, #groupsShapes .aspect-row')].find(row => row.getClientRects().length);
      if (!grid) return;
      if (!card) {
        card = document.createElement('div'); card.className = 'm-shape-summary';
        card.innerHTML = '<img class="m-shape-summary__photo" alt="Your photo"><span aria-hidden="true">→</span><img class="m-shape-summary__effect" alt=""><div class="m-shape-summary__text"><small>Your selected effect</small><strong></strong></div><button type="button">Change photo</button>';
        card.querySelector('button').onclick = () => document.querySelector('.native-source-change')?.onclick?.();
      }
      if (card.nextElementSibling !== grid) grid.before(card);
      const copy = (from, to) => { const src = document.querySelector(from)?.getAttribute('src'); to.hidden = !src; if (src && to.getAttribute('src') !== src) to.src = src; };
      copy('.native-selected-source', card.querySelector('.m-shape-summary__photo'));
      copy('.native-selected-effect', card.querySelector('.m-shape-summary__effect'));
      const name = document.querySelector('.native-selected-name')?.textContent || '';
      const label = card.querySelector('strong'); if (label.textContent !== name) label.textContent = name;
    }
    function sync() {
      const shape = document.body.classList.contains('is-format') || document.body.classList.contains('groups-shapes');
      const on = small.matches;
      document.body.classList.toggle('m-effects', on && !shape);
      document.body.classList.toggle('m-shape', on && shape);
      if (!on) {
        homes.forEach(([parent, next], node) => parent.insertBefore(node, next && next.parentNode === parent ? next : null));
        homes.clear(); strip.remove(); return;
      }
      const top = Math.round(nav.getBoundingClientRect().bottom);
      if (top > 0) document.documentElement.style.setProperty('--m-top', top + 'px');
      /* The Curator drawer is retired here: if the older engine opens it, close it so nothing stays hidden behind it. */
      if (document.body.classList.contains('rail-open')) document.body.classList.remove('rail-open');
      if (document.body.classList.contains('ux-groups-curator')) document.body.classList.remove('ux-groups-curator');
      if (shape) return summary();
      if (strip.parentElement !== main) main.insertBefore(strip, scroll.parentElement === main ? scroll : null);
      /* Men / Women sits at the right of the "Choose Your Effect" heading row, once. */
      const gender = document.querySelector('.native-gender-bar');
      if (gender && gender.parentElement !== nav) { if (!homes.has(gender)) homes.set(gender, [gender.parentElement, gender.nextSibling]); nav.append(gender); }
      nav.classList.toggle('m-has-gender', !!gender && !gender.hidden && gender.childElementCount > 0);
      const rail = document.querySelector(groups ? '#groupsRoomMap' : '#iconNav');
      take(rail);
      rail?.querySelectorAll('button[data-target],button[data-silo-id]').forEach(button => {
        const id = button.dataset.target || button.dataset.siloId, here = gallery.categories.has(id);
        if (button.classList.contains('m-away') === here) button.classList.toggle('m-away', !here);
        const name = label(button);
        let text = button.querySelector(':scope>span');
        if (!text) { text = document.createElement('span'); button.append(text); }
        if (text.textContent !== name) text.textContent = name;
      });
    }
    sync();
    const timer = setInterval(sync, 200);
    addEventListener('resize', sync); small.addEventListener('change', sync);
    addEventListener('pagehide', () => clearInterval(timer));
    addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  }

  /* The Series and World choices begin wherever the masthead and breadcrumb end on this screen. */
  function measureTop() {
    const stage = document.querySelector(isSeries ? '.m-series' : '#stage-c .sc-worlds');
    if (!stage || !small.matches) return;
    const top = Math.ceil(stage.getBoundingClientRect().top + scrollY);
    if (top > 0) document.documentElement.style.setProperty('--m-top', top + 'px');
  }

  /* Three Worlds: two across the top and Toys, whose artwork is widest, across the foot. */
  function worlds() {
    const cards = [...document.querySelectorAll('#stage-c .sc-worlds .sc-world-card')];
    if (cards.length % 2 !== 1) return;
    const wide = cards.find(card => /toys/i.test(card.textContent)) || cards[cards.length - 1];
    cards.forEach(card => card.classList.toggle('m-wide', card === wide));
  }

  function start() {
    let ticks = 0;
    const settle = setInterval(() => { measureTop(); worlds(); if (++ticks > 25) clearInterval(settle); }, 200);
    addEventListener('resize', measureTop);
    if (isHome && !studio) landing();
    else if (isHome || isSeries) seriesStage();
    /* The phone layout is uncovered only once it is built (and its images' stylesheet, loaded with the page, is applied). */
    const reveal = () => { if (!small.matches) return; measureTop(); worlds(); document.documentElement.classList.remove('simplified-booting'); };
    if (window.LitenGallery) { effectsStage(); reveal(); }
    else { addEventListener('liten:gallery', () => { effectsStage(); reveal(); }, { once: true }); if (!new URLSearchParams(location.search).has('gallery')) reveal(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
