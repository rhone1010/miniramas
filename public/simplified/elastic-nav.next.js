/* Shared interaction feedback (pressed, loading, focus, Craft acknowledgement). */(function(){if(window.__litenInteractionLoader)return;window.__litenInteractionLoader=1;var s=document.createElement('script');s.src='/simplified/interaction.next.js';s.defer=true;(document.head||document.documentElement).appendChild(s)})();
/* Elastic Studio Navigation (Directive v2): Home / 1 Series / 2 World / 3 Effects,
   plus 4 Shape on the shape stage and 5 Collection when My Collection is reached by creating artwork.
   One navigation/selection state lives in sessionStorage. The band animates measured flex-basis from the
   previous page's geometry; a cross-document view transition moves the stage in the same 350ms. No commerce,
   photo, eligibility or payment logic lives here. */
(() => {
  'use strict';
  if (window.__litenElasticNav) return;
  window.__litenElasticNav = true;
  const KEY = 'liten.studioNav.v1';
  const DURATION = 350;
  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const LABELS = ['Home', '1 Series', '2 World', '3 Effects', '4 Shape', '5 Collection'];
  const TITLES = { 1: 'Choose Your Series', 2: 'Choose Your World', 3: 'Choose Your Effect' };
  const SHAPE = { title: 'Choose a Shape', sub: 'Choose the format that fits your vision.' };
  const JOURNEY_MS = 3600000;
  const ICONS = [
    '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>',
    '<path d="M9.5 4 11 9l5 1.5-5 1.5-1.5 5L8 12 3 10.5 8 9l1.5-5Z"/><path d="M18 3v4M16 5h4"/><path d="M18 15v4M16 17h4"/>',
    '<rect x="3" y="4" width="11" height="16" rx="1"/><rect x="16" y="9" width="5" height="11" rx="1"/>',
    '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>'
  ];
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = value => { try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch {} };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(location.search);

  // Which step this document is.
  const seriesPage = /^\/(portraits|pets|groups)-simplified\.next\.html$/.exec(path);
  const state = read();
  const collectionPage = /^\/collection(-simplified\.next\.html)?$/.test(path);
  // My Collection carries the breadcrumb only when it was reached by creating artwork.
  if (collectionPage && !(params.get('from') && Date.now() - (state.journey || 0) < JOURNEY_MS)) return;
  const step = collectionPage ? 5 : seriesPage ? (params.get('gallery') === '1' ? 3 : 2) : /^\/series(\.next\.html)?$/.test(path) ? 1 : 0;

  // Reopening a level retains choices; changing a parent clears incompatible descendants.
  if (step < 2) delete state.journey;
  if (seriesPage && state.series !== seriesPage[1]) { state.series = seriesPage[1]; state.world = null; }
  if (step === 3 && params.get('world')) state.world = params.get('world');
  const priorNav = state.nav;
  write(state);

  const pretty = id => String(id || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  function target(index) {
    if (index === 0) return '/homepage-semicircle.next.html';
    if (index === 1) return '/series.next.html';
    if (index > 3) return null;
    if (!state.series) return null;
    if (index === 2) return '/' + state.series + '-simplified.next.html?worlds=1';
    return state.world ? '/' + state.series + '-simplified.next.html?gallery=1&world=' + encodeURIComponent(state.world) : null;
  }

  function build() {
    const masthead = document.querySelector('.liten-masthead');
    if (!masthead) return false;
    document.body.classList.add('liten-elastic-nav','liten-step-'+step);
    const nav = document.createElement('nav');
    nav.className = 'elastic-nav'; nav.setAttribute('aria-label', 'Studio steps');
    const list = document.createElement('ol'); list.className = 'elastic-nav__steps';
    LABELS.forEach((label, index) => {
      const item = document.createElement('li'); item.className = 'elastic-nav__item';
      const href = target(index);
      const link = document.createElement('a'); link.className = 'elastic-nav__link';
      link.innerHTML = '<svg class="elastic-nav__icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[index] + '</svg><span class="elastic-nav__label"></span>';
      link.querySelector('.elastic-nav__label').textContent = label;
      link.setAttribute('aria-label', label);
      const number = document.createElement('span'); number.className = 'elastic-nav__num'; number.setAttribute('aria-hidden', 'true'); number.textContent = index || ''; link.append(number);
      if (index === step) { link.href = href || location.href; link.setAttribute('aria-current', 'step'); }
      else if (href) link.href = href;
      else { link.setAttribute('role', 'link'); link.setAttribute('aria-disabled', 'true'); link.tabIndex = -1; }
      item.hidden = index > 3 && !(step === 5);
      item.append(link); list.append(item);
    });
    const title = document.createElement('h1'); title.className = 'elastic-nav__title'; title.textContent = TITLES[step] || '';
    if (step === 5) title.textContent = '';
    nav.append(list, title);
    if (step === 2) {
      const help = document.createElement('div'); help.className = 'elastic-nav__help';
      help.innerHTML = '<a href="/help.html#questions">How It Works</a><a href="/help.html#questions">FAQs</a>';
      nav.append(help);
    }
    masthead.after(nav);
    return { nav, list, items: [...list.children] };
  }

  /* Below 1024px the numbered band gives way to where the customer actually is: a bordered back control, then their own choices
     ("Portraits › Elemental › Effects"). Desktop keeps the band. */
  const WORLD_NAMES = { 'ages-past': 'Ages Past', elemental: 'Elemental', 'artists-studio': 'Artists Studio', toys: 'Toys' };
  const SERIES_URL = '/series.next.html';
  function buildCrumbs() {
    const bar = document.createElement('div'); bar.className = 'm-crumbs';
    bar.innerHTML = '<button type="button" class="m-back" aria-label="Back"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><ol class="m-crumbs__trail"></ol>';
    parts.nav.prepend(bar);
    const trail = bar.querySelector('.m-crumbs__trail');
    const inShape = () => document.body.classList.contains('liten-shape');
    const leaveShape = () => document.querySelector('#btnBackAspect, #groupsCartBack')?.click();
    const seriesName = () => state.series ? pretty(state.series) : '';
    const worldName = () => state.world ? (WORLD_NAMES[state.world] || pretty(state.world)) : '';
    const effectName = () => (document.querySelector('.native-selected-name')?.textContent || '').replace(/^Choose below$/, '').trim();
    function items() {
      if (step === 1) return [['Studio', '/homepage-semicircle.next.html'], ['Choose Series']];
      if (step === 2) return [[seriesName(), SERIES_URL], ['Choose World']];
      if (step === 5) return [[seriesName() || 'Studio', target(2) || SERIES_URL], ['My Collection']];
      if (inShape()) return [[seriesName(), target(2)], [effectName() || worldName() || 'Effect', leaveShape], ['Shape']];
      return [[seriesName(), target(2)], ...(worldName() ? [[worldName(), target(3) || location.href]] : []), ['Effects']];
    }
    let drawn = '';
    function draw() {
      const list = items().filter(item => item[0]);
      const signature = list.map(item => item[0]).join('|');
      if (signature === drawn) return;
      drawn = signature;
      trail.replaceChildren(...list.map(([text, to], i) => {
        const li = document.createElement('li');
        const last = i === list.length - 1;
        const el = document.createElement(last ? 'span' : typeof to === 'function' ? 'button' : 'a');
        el.textContent = text;
        if (last) el.setAttribute('aria-current', 'page');
        else if (typeof to === 'function') { el.type = 'button'; el.onclick = to; }
        else el.href = to || SERIES_URL;
        li.append(el);
        return li;
      }));
    }
    /* Back goes to the screen the customer actually came from (browser history keeps its scroll position and choices).
       Arriving from outside, or straight from a link, falls back to the step above. */
    bar.querySelector('.m-back').onclick = () => {
      if (inShape()) return leaveShape();
      remember();
      let internal = false;
      try { const from = new URL(document.referrer); internal = from.origin === location.origin && !from.pathname.startsWith('/api/'); } catch {}
      if (internal && history.length > 1) return history.back();
      location.assign(step === 1 ? '/homepage-semicircle.next.html' : step === 2 ? SERIES_URL : step === 3 ? target(2) || SERIES_URL : target(3) || SERIES_URL);
    };
    draw();
    setInterval(draw, 300);
  }

  let parts = null;

  function widths() { return parts.items.map(item => item.getBoundingClientRect().width); }
  function remember() {
    if (!parts) return;
    const next = read();
    next.nav = { step: current, widths: widths(), vw: innerWidth, ts: Date.now() };
    write(next);
  }
  let current = step;

  function setActive(index) {
    current = index;
    parts.items.forEach((item, i) => { item.classList.toggle('is-active', i === index); item.dataset.rank = i === 0 ? 'home' : i === index || i === index - 1 ? 'named' : 'number'; });
  }

  // Final geometry measured from an invisible clone of the destination layout.
  function measure(index) {
    const clone = parts.list.cloneNode(true);
    clone.style.cssText = 'position:absolute;left:0;right:0;top:0;visibility:hidden;pointer-events:none';
    clone.querySelectorAll('.elastic-nav__item').forEach((item, i) => { item.classList.toggle('is-active', i === index); item.removeAttribute('style'); });
    parts.nav.append(clone);
    const result = [...clone.children].map(item => item.getBoundingClientRect().width);
    clone.remove();
    return result;
  }

  let timer = 0, token = 0;
  function animate(fromWidths, toIndex) {
    const mine = ++token;
    clearTimeout(timer);
    const goal = measure(toIndex);
    parts.items.forEach((item, i) => { item.style.transition = 'none'; item.style.minWidth = '0'; item.style.flex = '0 0 ' + fromWidths[i] + 'px'; });
    void parts.list.offsetWidth;
    setActive(toIndex);
    parts.items.forEach((item, i) => { item.style.transition = 'flex-basis ' + DURATION + 'ms ' + EASE; item.style.flex = '0 0 ' + goal[i] + 'px'; });
    timer = setTimeout(() => {
      if (mine !== token) return;
      parts.items.forEach(item => { item.style.transition = ''; item.style.minWidth = ''; item.style.flex = ''; });
    }, DURATION + 40);
  }

  // On narrow screens the strip scrolls; keep the current step in view.
  function revealActive() { const list = parts.list, link = list.querySelector(".is-active a"); if (link && list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, link.parentElement.offsetLeft - (list.clientWidth - link.parentElement.offsetWidth) / 2); }
  function init() {
    buildCrumbs();
    setActive(step); revealActive(); addEventListener("load", revealActive); addEventListener("resize", revealActive);
    const from = priorNav && priorNav.vw === innerWidth && Array.isArray(priorNav.widths) && priorNav.widths.length === LABELS.length && step < 5 &&
      Date.now() - priorNav.ts < 60000 && priorNav.step !== step ? priorNav : null;
    // Start from the previous page's exact geometry (retargets rapid clicks from where the band actually was).
    let started = false;
    const begin = () => {
      if (started) return; started = true;
      if (from && !reduced.matches) { setActive(from.step); animate(from.widths, step); }
    };
    if (from && !reduced.matches) {
      parts.items.forEach((item, i) => { item.style.transition = 'none'; item.style.minWidth = '0'; item.style.flex = '0 0 ' + from.widths[i] + 'px'; });
      setActive(from.step);
    }
    // Wait until the destination is actually painted: the page is hidden while the donor UI boots.
    const ready = () => !document.documentElement.classList.contains('simplified-booting');
    const waitThenBegin = () => { if (started) return; if (ready()) requestAnimationFrame(begin); else setTimeout(waitThenBegin, 30); };
    addEventListener('pagereveal', event => {
      if (!from) return;
      const transition = event.viewTransition;
      if (transition) {
        if (!ready()) { try { transition.skipTransition(); } catch {} }
        else { try { transition.types.add(step > from.step ? 'forward' : 'backward'); } catch {} }
      }
      waitThenBegin();
    });
    setTimeout(waitThenBegin, 400);
    // Never leave the band on the previous page's state if the page was slow to reveal.
    setTimeout(() => { if (!started) { started = true; token++; parts.items.forEach(item => { item.style.transition = ''; item.style.minWidth = ''; item.style.flex = ''; }); setActive(step); } }, 4000);

    // Enter/Space on the focused step; a disabled step does nothing. The current step stays put.
    parts.list.addEventListener('keydown', event => {
      if (event.key === ' ' && event.target.matches('a.elastic-nav__link')) { event.preventDefault(); event.target.click(); }
    });
    parts.list.addEventListener('click', event => {
      const link = event.target.closest('a.elastic-nav__link');
      if (!link) return;
      if (link.getAttribute('aria-disabled') === 'true' || link.getAttribute('aria-current') === 'step') { event.preventDefault(); return; }
      // From the shape stage, 3 Effects returns to the gallery in place, keeping photograph and selection.
      if (document.body.classList.contains('liten-shape') && parts.items.indexOf(link.parentElement) === 3) {
        event.preventDefault(); document.querySelector('#btnBackAspect, #groupsCartBack')?.click(); return;
      }
      remember();
    });
    document.addEventListener('click', event => { if (event.target.closest('a[href]')) remember(); }, true);
    addEventListener('pagehide', remember);
    if (step === 3) watchShape();
  }

  function watchShape() {
    const title = parts.nav.querySelector('.elastic-nav__title');
    let on = false;
    const sync = () => {
      const next = document.body.classList.contains('is-format') || document.body.classList.contains('groups-shapes');
      if (next === on) return;
      on = next;
      document.body.classList.toggle('liten-shape', on);
      parts.items[4].hidden = !on;
      const effects = parts.items[3].firstElementChild, shape = parts.items[4].firstElementChild;
      if (on) { effects.removeAttribute('aria-current'); effects.href = target(3) || location.href; shape.removeAttribute('role'); shape.removeAttribute('aria-disabled'); shape.removeAttribute('tabindex'); shape.href = location.href; shape.setAttribute('aria-current', 'step'); }
      else { shape.removeAttribute('aria-current'); effects.setAttribute('aria-current', 'step'); }
      setActive(on ? 4 : 3);
      if (on) { title.textContent = SHAPE.title; const sub = document.createElement('span'); sub.className = 'elastic-nav__sub'; sub.textContent = SHAPE.sub; title.append(sub); }
      else title.textContent = TITLES[3];
      dispatchEvent(new Event('resize'));
    };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('click', event => {
      if (on && event.target.closest('#btnCraft, .groups-forward')) { const next = read(); next.journey = Date.now(); write(next); }
    }, true);
    sync();
  }
  // Opening My Collection from the masthead is not a creation journey.
  document.addEventListener('click', event => { if (event.target.closest('.liten-masthead a[href*="collection"]')) { const next = read(); delete next.journey; write(next); } }, true);
  parts = build();
  if (!parts) {
    const observer = new MutationObserver(() => { parts = build(); if (parts) { observer.disconnect(); init(); } });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  } else init();
})();
