/* Elastic Studio Navigation (Directive v2): Home / 1 Series / 2 World / 3 Effects.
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
  const LABELS = ['Home', '1 Series', '2 World', '3 Effects'];
  const SERIES = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups' };
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = value => { try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch {} };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(location.search);

  // Which step this document is.
  const seriesPage = /^\/(portraits|pets|groups)-simplified\.next\.html$/.exec(path);
  const step = seriesPage ? (params.get('gallery') === '1' ? 3 : 2) : /^\/series(\.next\.html)?$/.test(path) ? 1 : 0;

  // Reopening a level retains choices; changing a parent clears incompatible descendants.
  const state = read();
  if (seriesPage && state.series !== seriesPage[1]) { state.series = seriesPage[1]; state.world = null; }
  if (step === 3 && params.get('world')) state.world = params.get('world');
  const priorNav = state.nav;
  write(state);

  const pretty = id => String(id || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  function target(index) {
    if (index === 0) return '/homepage-semicircle.next.html';
    if (index === 1) return '/series.next.html';
    if (!state.series) return null;
    if (index === 2) return '/' + state.series + '-simplified.next.html?worlds=1';
    return state.world ? '/' + state.series + '-simplified.next.html?gallery=1&world=' + encodeURIComponent(state.world) : null;
  }
  function describe(index) {
    if (index === 1) return state.series ? SERIES[state.series] : '';
    if (index === 2 || index === 3) return state.world ? pretty(state.world) : '';
    return '';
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
      link.textContent = label;
      if (index === step) { link.href = href || location.href; link.setAttribute('aria-current', 'step'); }
      else if (href) link.href = href;
      else { link.setAttribute('role', 'link'); link.setAttribute('aria-disabled', 'true'); link.tabIndex = -1; }
      const detail = describe(index);
      if (detail) {
        const note = document.createElement('span'); note.className = 'elastic-nav__sr'; note.id = 'elastic-nav-note-' + index;
        note.textContent = detail; link.setAttribute('aria-describedby', note.id); link.append(note);
      }
      item.append(link); list.append(item);
    });
    nav.append(list);
    masthead.after(nav);
    return { nav, list, items: [...list.children] };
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
    parts.items.forEach((item, i) => item.classList.toggle('is-active', i === index));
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
    setActive(step); revealActive(); addEventListener("load", revealActive); addEventListener("resize", revealActive);
    const from = priorNav && priorNav.vw === innerWidth && Array.isArray(priorNav.widths) && priorNav.widths.length === 4 &&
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
      remember();
    });
    document.addEventListener('click', event => { if (event.target.closest('a[href]')) remember(); }, true);
    addEventListener('pagehide', remember);
  }
  parts = build();
  if (!parts) {
    const observer = new MutationObserver(() => { parts = build(); if (parts) { observer.disconnect(); init(); } });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  } else init();
})();
