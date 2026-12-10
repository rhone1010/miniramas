(() => {
  'use strict';
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
  if (new URLSearchParams(location.search).has('gallery')) return;
  const bridge = window.LitenDiscoveryBridge;
  const assets = window.LitenWorldAssets;
  const series = assets.series[window.LitenDiscoverySeries];
  if (!bridge || !series) return;
  const worlds = assets.worlds.filter(world => series.worlds[world.id]);
  const root = document.createElement('main'); root.id = 'stage-c';
  root.dataset.series = window.LitenDiscoverySeries;
  root.innerHTML = `
    <div class="sc-top"><button type="button" id="sc-back" aria-label="Back"><span class="sc-back-wide" aria-hidden="true">‹ Back</span><span class="sc-back-compact" aria-hidden="true">◀</span></button><h1></h1><img class="sc-photo" alt="Your Photo" hidden></div>
    <div class="sc-landing">
      <aside class="sc-editorial" aria-label="World">
        <div class="sc-brand"><img alt="LITEN CO"><p>Transform your world</p></div>
        <h2 class="sc-sr-title">World</h2>
        <div class="sc-rail-head" aria-hidden="true">Choose Your World</div>
        <p class="sc-introduction">Choose the category of effects you want.</p>
        <ul class="sc-preview-list" aria-label="Effects in this world" aria-hidden="true"></ul>
        <nav class="sc-index" aria-label="Effects" hidden><h3></h3><div class="sc-index-grid"></div></nav>
      </aside>
      <div class="sc-toolbar" role="toolbar" aria-label="Help"><a href="/help.html#questions">How It Works</a><a href="/help.html#questions">FAQs</a></div>
      <section class="sc-worlds" aria-label="Creative worlds"></section>
    </div>
    <section class="sc-gallery" hidden><header class="sc-collection"><div class="sc-collection-title"><img alt=""><h2></h2></div><nav class="sc-tabs" aria-label="Creative worlds"></nav></header><div class="sc-grid"></div><nav class="sc-scroll" aria-label="Gallery sections"><div class="sc-pips"></div><div class="sc-scroll-track" role="progressbar" aria-label="Gallery scroll position" aria-valuemin="0" aria-valuemax="100"><span></span></div></nav></section>
    <div class="sc-action" hidden><output aria-live="polite"></output><button type="button" id="sc-continue" disabled>Continue →</button></div>
    <dialog class="sc-preview" aria-labelledby="sc-preview-title"><header><h2 id="sc-preview-title"></h2><button type="button" class="sc-close" aria-label="Close preview">×</button></header><div class="sc-preview-art"><img alt=""><p role="status" hidden></p></div><button type="button" class="sc-select">Select Effect</button></dialog>
    `;
  document.body.append(root);
  document.body.classList.add('stage-c-active');
  const title = root.querySelector('h1');
  const strips = root.querySelector('.sc-worlds');
  const landing = root.querySelector('.sc-landing');
  const index = root.querySelector('.sc-index');
  const gallery = root.querySelector('.sc-gallery');
  const tabs = root.querySelector('.sc-tabs');
  const collection = root.querySelector('.sc-collection');
  const back = root.querySelector('#sc-back');
  const pips = root.querySelector('.sc-pips');
  const track = root.querySelector('.sc-scroll-track');
  let sections = [], scrollFrame = 0;
  const grid = root.querySelector('.sc-grid');
  const action = root.querySelector('.sc-action');
  const next = root.querySelector('#sc-continue');
  const shape = document.querySelector('#aspectView,#groupsShapes');
  let inShape = false, resumeOpened = new URLSearchParams(location.search).get('worlds') === '1', controlObserver;
  const dialog = root.querySelector('.sc-preview');
  let crafting = false, pendingEffect = null;
  let worldId = null, previewId = null, returnFocus = null, indexedWorld = null;
  let signature = '', lastPhoto = null;
  const scrollPositions = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia(assets.mobileMedia);
  const photoUI = window.LitenPhotoUI({root, bridge,
    onAccepted: () => {
      if (pendingEffect && bridge.photoReady()) {
        const id = pendingEffect;
        if (bridge.select(id)) pendingEffect = null;
      }
      refreshSelection();
    },
    onExit: () => { pendingEffect = null; refreshSelection(); },
    focusGallery: () => grid.querySelector('button')?.focus({preventScroll:true})
  });
  root.querySelector('.sc-brand img').src = assets.desktopLogo;
  landing.style.setProperty('--sc-leather', 'url("' + assets.desktopBackground + '")');
  collection.style.setProperty('--sc-leather', 'url("' + assets.desktopBackground + '")');
  root.querySelectorAll('.sc-support a').forEach(link => {
    link.href = '/help.html?returnTo=' + encodeURIComponent(location.pathname + location.search) + '#questions';
  });
  function eligibleEffects(world) {
    return bridge.registry.effects.filter(effect => effect.body === 'live' &&
      !bridge.registry.isVariant?.(effect.id) && series.assignments[effect.id] === world);
  }
  function button(label, className) {
    const element = document.createElement('button'); element.type = 'button';
    element.className = className; element.setAttribute('aria-label', label); return element;
  }
  strips.dataset.count = worlds.length; strips.style.setProperty('--world-count', worlds.length); strips.style.setProperty('--world-cols', worlds.length <= 4 ? worlds.length : Math.ceil(worlds.length / 2));
  const previewList = root.querySelector('.sc-preview-list');
  let previewing = null;
  function previewEffects(id) {
    previewing = id;
    previewList.replaceChildren(...eligibleEffects(id).map(effect => { const li = document.createElement('li'); li.textContent = effect.label; li.title = effect.label; return li; }));
    previewList.classList.add('is-on'); previewList.setAttribute('aria-hidden', 'false');
  }
  function clearPreview() { previewing = null; previewList.classList.remove('is-on'); previewList.setAttribute('aria-hidden', 'true'); }
  worlds.forEach(world => {
    const asset = series.worlds[world.id];
    const card = document.createElement('div'); card.className = 'sc-world-card';
    card.style.setProperty('--sc-order', assets.desktopOrder.indexOf(world.id));
    const strip = button(world.label, 'sc-strip'); strip.dataset.world = world.id;
    strip.setAttribute('aria-pressed', 'false');
    const picture = document.createElement('picture');
    const source = document.createElement('source'); source.media = assets.mobileMedia; source.srcset = asset.mobile.src;
    const compactSource = document.createElement('source'); compactSource.media = assets.compactDesktopMedia; compactSource.srcset = window.LitenDiscoverySeries === 'portraits' ? assets.compactDesktop[world.id] : asset.desktop.src;
    const img = document.createElement('img'); img.src = asset.desktop.src; img.alt = '';
    strip.style.setProperty('--sc-desktop-position', asset.desktop.position);
    strip.style.setProperty('--sc-mobile-position', asset.mobile.position); img.draggable = false;
    picture.append(source, compactSource, img);
    const label = document.createElement('span'); label.className = 'sc-mobile-name'; label.textContent = world.label; const mobileIcon=document.createElement('img');mobileIcon.src=asset.desktop.icon;mobileIcon.alt='';label.prepend(mobileIcon);
    strip.append(picture, label);
    strip.onclick = () => openWorld(world.id);
    strip.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') previewEffects(world.id); });
    /* The pointer can already be resting on a card when the page arrives. */
    strip.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && previewing !== world.id) previewEffects(world.id); });
    strip.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') clearPreview(); });
    /* Keyboard focus only: a clicked card keeps focus, and returning to the window must not bring its list back. */
    strip.addEventListener('focus', () => { if (strip.matches(':focus-visible')) previewEffects(world.id); });
    strip.addEventListener('blur', clearPreview);
    const enter = button('Enter ' + world.label, 'sc-enter');
    const icon = document.createElement('img'); icon.src = asset.desktop.icon; icon.alt = ''; icon.loading = 'lazy';
    const caption = document.createElement('span');
    caption.textContent = world.label;
    const worldLabel = document.createElement('span'); worldLabel.className = 'sc-world-label';
    worldLabel.append(icon, caption); strip.append(worldLabel);
    enter.textContent = 'Click again to enter →'; enter.tabIndex = -1;
    enter.onclick = () => openWorld(world.id);
    card.append(strip); strips.append(card);
    const tab = button(world.label, ''); tab.dataset.world = world.id;
    tab.style.order = assets.desktopOrder.indexOf(world.id);
    const tabIcon = document.createElement('img'); tabIcon.src = asset.desktop.icon; tabIcon.alt = '';
    const tabLabel = document.createElement('span'); tabLabel.textContent = world.label;
    tab.title = world.label; tab.append(tabIcon, tabLabel);
    tab.onclick = () => openWorld(world.id); tabs.append(tab);
  });
  function showIndex(id) {
    indexedWorld = id;
    index.hidden = false;
    index.querySelector('h3').textContent = worlds.find(world => world.id === id).label;
    const list = index.querySelector('.sc-index-grid'); list.replaceChildren();
    eligibleEffects(id).forEach(effect => {
      const entry = button(effect.label, ''); entry.textContent = effect.label; entry.dataset.effect = effect.id;
      entry.onclick = () => openWorld(id, effect.id);
      list.append(entry);
    });
    list.scrollTop = 0;
    strips.querySelectorAll('.sc-strip').forEach(strip => { const selected=strip.dataset.world === id; strip.setAttribute('aria-pressed', String(selected)); strip.parentElement.classList.toggle('sc-world-selected',selected); strip.parentElement.querySelector('.sc-enter').tabIndex=selected?0:-1; });
  }
  function refreshSelection() {
    const selected = bridge.selected();
    grid.querySelectorAll('[data-effect]').forEach(card => {
      card.setAttribute('aria-pressed', String(selected.includes(card.dataset.effect)));
      const image = card.querySelector('img'), source = bridge.preview(card.dataset.effect);
      if (source && image.getAttribute('src') !== source) image.src = source;
    });
    // Existing multi-selection resumes are not silently cleared or advanced.
    const effect = selected.length === 1 ? bridge.registry.byId(selected[0]) : null;
    root.querySelector('output').textContent = effect ? 'Selected: ' + effect.label : 'Choose an effect first';
    const photo = root.querySelector('.sc-photo'), source = bridge.photo();
    photo.hidden = !source;
    if (source && photo.getAttribute('src') !== source) photo.src = source;
    next.disabled = selected.length !== 1 || !source || !bridge.photoReady() || !photo.complete || !photo.naturalWidth;
    if (inShape) syncShape();
  }
  root.querySelector('.sc-photo').onload = refreshSelection;
  root.querySelector('.sc-photo').onerror = () => { next.disabled = true; };
  root.querySelector('.sc-photo').onclick = () => photoUI.openUpload();
  function openWorld(id, effectId = null) {
    const target = new URL(location.href); target.searchParams.set('gallery','1'); target.searchParams.set('world',id);
    target.searchParams.delete('worlds');
    if(effectId)target.searchParams.set('effect',effectId);
    location.assign(target);
  }
  function showWorlds() {
    photoUI.setGallery(false);
    if (worldId) scrollPositions.set(worldId, scrollY);
    worldId = null; title.textContent = series.label;
    landing.hidden = false; gallery.hidden = true; action.hidden = true;
    root.classList.remove('sc-in-gallery');
    root.querySelector('.sc-top').prepend(back);
    if (indexedWorld) showIndex(indexedWorld);
    refreshSelection(); scrollTo({ top: 0, behavior: 'instant' });
  }
  function openPreview(id, card) {
    refreshSelection();
    previewId = id; returnFocus = card;
    const effect = bridge.registry.byId(id);
    dialog.querySelector('h2').textContent = effect.label;
    const img = dialog.querySelector('img');
    const status = dialog.querySelector('[role=status]');
    const select = dialog.querySelector('.sc-select');
    status.hidden = false; status.textContent = 'Loading preview…'; img.style.visibility = 'hidden';
    dialog.setAttribute('aria-busy', 'true'); select.disabled = true;
    img.onload = () => { status.hidden = true; img.style.visibility = ''; dialog.removeAttribute('aria-busy'); select.disabled = false; };
    img.onerror = () => { status.textContent = 'Preview unavailable. Please try again.'; dialog.removeAttribute('aria-busy'); };
    img.src = bridge.preview(id, true); img.alt = effect.label;
    dialog.showModal(); dialog.querySelector('.sc-close').focus();
  }
  dialog.querySelector('.sc-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { if (dialog.open) return; returnFocus?.focus({ preventScroll: true }); previewId = null; });
  dialog.querySelector('.sc-select').onclick = () => {
    const photo = root.querySelector('.sc-photo');
    if (!bridge.photoReady() || window.LitenUploadTiming?.failed || (photo.complete && !photo.naturalWidth)) { pendingEffect = previewId; dialog.close(); photoUI.openUpload(); return; }
    if (!bridge.select(previewId)) return;
    dialog.close(); refreshSelection();
    returnFocus?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
  };
  root.querySelector('#sc-back').onclick = () => {
    if (worldId) { showWorlds(); return; }
    // Back leaves this isolated preview without clearing the existing source or selection.
    location.href = '/homepage-semicircle.next.html';
  };
  next.onclick = async () => {
    if (next.disabled) return;
    if (!inShape) { openShape(); return; }
    if (crafting || bridge.busy()) return;
    crafting = true;
    next.disabled = true;
    next.setAttribute('aria-busy', 'true');
    try { await bridge.craft(); }
    finally {
      crafting = false;
      next.removeAttribute('aria-busy');
      const error = document.getElementById('checkoutError');
      if (error) action.append(error);
      syncShape();
    }
  };
  function syncShape() {
    const chosen = bridge.shapeChosen();
    shape.querySelectorAll('.aspect-opt').forEach(tile => {
      const selected = tile.dataset.aspect === chosen;
      tile.classList.toggle('is-chosen', selected);
      tile.setAttribute('aria-checked', String(selected));
    });
    next.disabled = !chosen || !bridge.photo() || crafting || bridge.busy();
    action.querySelector('output').hidden = true;
  }
  function openShape() {
    if (!shape || !bridge.renderShape) return;
    inShape = true;
    photoUI.setGallery(false);
    // Reuse the existing Shape page's limestone ground without duplicating its embedded asset.
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      const ground = [...rules].find(rule => rule.selectorText === 'body' && rule.style?.backgroundImage !== '' && rule.style?.backgroundImage);
      if (ground) {
        for (const property of ['backgroundImage', 'backgroundSize', 'backgroundRepeat']) root.style[property] = ground.style[property];
        break;
      }
    }
    root.append(shape); shape.hidden = false;
    shape.classList.add('active'); root.classList.add('sc-in-shape');
    gallery.hidden = true;
    bridge.renderShape(); syncShape();
    const nativeControl = bridge.craftControl();
    if (nativeControl) {
      const status = document.getElementById('tbcGoSub');
      if (status) action.append(status);
      controlObserver?.disconnect();
      controlObserver = new MutationObserver(() => {
        if (!inShape) return;
        next.textContent = bridge.busy() ? nativeControl.textContent.trim() : 'Continue';
        syncShape();
      });
      controlObserver.observe(nativeControl, {childList:true, subtree:true, attributes:true});
    }
    scrollTo({ top: 0, behavior: 'instant' });
  }
  if (shape) shape.addEventListener('click', event => {
    if (!inShape) return;
    if (event.target.closest('.revision-back,#btnBackAspect')) {
      event.preventDefault(); event.stopImmediatePropagation();
      inShape = false; shape.hidden = true; root.classList.remove('sc-in-shape');
      for (const property of ['backgroundImage', 'backgroundSize', 'backgroundRepeat']) root.style[property] = '';
      action.querySelector('output').hidden = false;
      openWorld(worldId); return;
    }
    if (event.target.closest('.aspect-opt')) requestAnimationFrame(() => { bridge.persist(); syncShape(); });
  }, true);
  function updateScroll() {
    scrollFrame = 0;
    if (!worldId || !sections.length) return;
    let active = 0;
    sections.forEach((top, index) => { if (scrollY >= top - 2) active = index; });
    pips.querySelectorAll('button').forEach((pip, index) => pip.setAttribute('aria-current', String(index === active)));
    const maximum = document.documentElement.scrollHeight - innerHeight;
    const progress = maximum > 0 ? Math.max(0, Math.min(1, scrollY / maximum)) : 0;
    track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    track.style.setProperty('--sc-scroll-progress', progress);
  }
  function measureSections() {
    if (!worldId || inShape) return;
    const header = collection.getBoundingClientRect();
    const mastheadHeight = parseFloat(getComputedStyle(document.body).getPropertyValue('--sc-header')) || 0;
    const headerBottom = mastheadHeight + header.height;
    root.style.setProperty('--sc-collection-height', header.height + 'px');
    const clearance = action.getBoundingClientRect().height;
    root.style.setProperty('--sc-action-height', clearance + 'px');
    document.body.style.setProperty('--sc-photo-header', header.height + 'px');
    document.body.style.setProperty('--sc-photo-action', clearance + 'px');
    const available = Math.max(1, innerHeight - headerBottom - clearance);
    const cards = [...grid.children];
    const rows = [...new Set(cards.map(card => Math.round(card.getBoundingClientRect().top + scrollY)))];
    const rowHeight = cards[0]?.getBoundingClientRect().height || 1;
    const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
    const rowsPerSection = Math.max(1, Math.floor((available + gap) / (rowHeight + gap)));
    const maximum = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    sections = [...new Set(rows.filter((_, index) => index % rowsPerSection === 0).map(top => Math.max(0, Math.min(maximum, top - headerBottom))))];
    pips.replaceChildren();
    sections.forEach((top, index) => {
      const pip = button('Scroll to gallery section ' + (index + 1), '');
      pip.onclick = () => scrollTo({ top, behavior: reduced.matches ? 'instant' : 'smooth' });
      pips.append(pip);
    });
    updateScroll();
  }
  addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll); }, { passive: true });
  addEventListener('resize', measureSections);
  const geometry = new ResizeObserver(measureSections);
  geometry.observe(grid); geometry.observe(collection); geometry.observe(action);
  function sync() {
    photoUI.update();
    const photo = bridge.photo();
    const value = JSON.stringify([bridge.selected(), window.SUBJECT]);
    if (signature !== value || lastPhoto !== photo) { signature = value; lastPhoto = photo; refreshSelection(); }
    if (!resumeOpened && photo && bridge.selected().length === 1) {
      const restoredWorld = series.assignments[bridge.selected()[0]];
      if (restoredWorld) { resumeOpened = true; openWorld(restoredWorld); }
    }
  }
  // Observe the existing engine's state presentation, including async photo restore.
  const observer = new MutationObserver(sync);
  for (const element of document.querySelectorAll('.shell,#workshop,#cur')) observer.observe(element, { childList: true, subtree: true, attributes: true });
  const masthead = document.querySelector('.liten-masthead');
  if (masthead) {
    new ResizeObserver(() => {
      document.body.style.setProperty('--sc-header', (masthead.getBoundingClientRect().height + (document.querySelector('.elastic-nav')?.getBoundingClientRect().height || 0)) + 'px');
    }).observe(masthead);
  }
  addEventListener('pageshow', () => { clearPreview(); sync(); });
  addEventListener('pagehide', () => bridge.persist());
  const brand = document.querySelector('.masthead__brand');
  if (brand) brand.href = '/homepage-semicircle.next.html';
  showWorlds();
  photoUI.start();
  /* On a gallery address the gallery script finishes the layout; below 1024px mobile.next.js does. */
  if (!new URLSearchParams(location.search).has('gallery') && !matchMedia('(max-width:1023px)').matches) document.documentElement.classList.remove('simplified-booting');
})();
