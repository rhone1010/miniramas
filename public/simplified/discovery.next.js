(() => {
  'use strict';
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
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
      <aside class="sc-editorial" aria-label="Choose Your World">
        <div class="sc-brand"><img alt="LITEN CO"><p>Transform your world</p></div>
        <h2>Choose Your World</h2>
        <p class="sc-introduction">Each world is a curated collection of effects that transform your photo in a different way, from artistic styles to remarkable materials, playful creations, and other eras.</p>
        <div class="sc-instructions"><p><strong>Click</strong><span>to view effects list</span></p><p><strong>Double Click</strong><span>to explore the effects</span></p></div>
        <nav class="sc-index" aria-label="Effects" hidden><h3></h3><div class="sc-index-grid"></div></nav>
        <div class="sc-support"><a href="/help.html#questions">How It Works</a><a href="/help.html#questions">FAQs</a></div>
      </aside>
      <section class="sc-worlds" aria-label="Creative worlds"></section>
    </div>
    <section class="sc-gallery" hidden><header class="sc-collection"><div class="sc-collection-title"><img alt=""><h2></h2></div><nav class="sc-tabs" aria-label="Creative worlds"></nav></header><div class="sc-gallery-stage"><div class="sc-grid" tabindex="0" aria-label="Effects"></div><nav class="sc-gallery-scroll" aria-label="Gallery navigation"><input class="sc-scroll-position" type="range" min="0" max="0" value="0" step="1" aria-label="Gallery position"><div class="sc-pips"></div></nav></div></section>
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
  const grid = root.querySelector('.sc-grid');
  const action = root.querySelector('.sc-action');
  const scrollControl = root.querySelector('.sc-scroll-position');
  const pips = root.querySelector('.sc-pips');
  function syncScroll() {
    if (!worldId || inShape) return;
    const maximum = Math.max(0, grid.scrollHeight - grid.clientHeight);
    scrollControl.max = String(maximum); scrollControl.value = String(grid.scrollTop);
    scrollControl.disabled = maximum === 0;
    const pages = Math.max(1, Math.ceil(grid.scrollHeight / Math.max(1, grid.clientHeight)));
    if (pips.children.length !== pages) {
      pips.replaceChildren();
      for (let i = 0; i < pages; i++) {
        const pip = button('Effects page ' + (i + 1), 'sc-pip');
        pip.onclick = () => grid.scrollTo({top: Math.min(maximum, i * grid.clientHeight), behavior: reduced.matches ? 'instant' : 'smooth'});
        pips.append(pip);
      }
    }
    const active = maximum && grid.scrollTop >= maximum - 2 ? pages - 1 : Math.floor(grid.scrollTop / Math.max(1, grid.clientHeight));
    [...pips.children].forEach((pip, i) => pip.setAttribute('aria-current', String(i === active)));
  }
  scrollControl.oninput = () => { grid.scrollTop = Number(scrollControl.value); };
  scrollControl.addEventListener('keydown', event => {
    const maximum = Number(scrollControl.max);
    const steps = {ArrowDown:40,ArrowUp:-40,ArrowRight:40,ArrowLeft:-40,PageDown:grid.clientHeight,PageUp:-grid.clientHeight};
    if (event.key !== 'Home' && event.key !== 'End' && !(event.key in steps)) return;
    event.preventDefault(); event.stopPropagation();
    grid.scrollTop = event.key === 'Home' ? 0 : event.key === 'End' ? maximum : Math.max(0, Math.min(maximum, grid.scrollTop + steps[event.key]));
    syncScroll();
  });
  grid.addEventListener('scroll', syncScroll, {passive:true});
  const next = root.querySelector('#sc-continue');
  const shape = document.querySelector('#aspectView,#groupsShapes');
  let inShape = false, resumeOpened = false, controlObserver;
  const dialog = root.querySelector('.sc-preview');
  let crafting = false;
  let worldId = null, previewId = null, returnFocus = null, indexedWorld = null;
  let signature = '', lastPhoto = null;
  const scrollPositions = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia(assets.mobileMedia);
  const photoUI = window.LitenPhotoUI({root, bridge,
    onAccepted: replacing => { if (!replacing || !worldId) showWorlds(); refreshSelection(); },
    onExit: () => location.assign('/homepage/simplified/index.next.html'),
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
  strips.style.setProperty('--world-count', worlds.length);
  worlds.forEach(world => {
    const asset = series.worlds[world.id];
    const card = document.createElement('div'); card.className = 'sc-world-card';
    card.style.setProperty('--sc-order', assets.desktopOrder.indexOf(world.id));
    const strip = button(world.label, 'sc-strip'); strip.dataset.world = world.id;
    strip.setAttribute('aria-pressed', 'false');
    const picture = document.createElement('picture');
    const source = document.createElement('source'); source.media = assets.mobileMedia; source.srcset = asset.mobile.src;
    const compactSource = document.createElement('source'); compactSource.media = assets.compactDesktopMedia; compactSource.srcset = assets.compactDesktop[world.id];
    const img = document.createElement('img'); img.src = asset.desktop.src; img.alt = '';
    strip.style.setProperty('--sc-desktop-position', asset.desktop.position);
    strip.style.setProperty('--sc-mobile-position', asset.mobile.position); img.draggable = false;
    picture.append(source, compactSource, img);
    const label = document.createElement('span'); label.className = 'sc-mobile-name'; label.textContent = world.label;
    strip.append(picture, label);
    strip.onclick = () => mobile.matches ? openWorld(world.id) : showIndex(world.id);
    strip.ondblclick = () => { if (!mobile.matches) openWorld(world.id); };
    const enter = button('Enter ' + world.label, 'sc-enter');
    const icon = document.createElement('img'); icon.src = asset.desktop.icon; icon.alt = ''; icon.loading = 'lazy';
    const caption = document.createElement('span');
    const verb = document.createElement('span'); verb.textContent = 'Enter - ';
    const name = document.createElement('span'); name.textContent = world.label;
    caption.append(verb, name); enter.append(icon, caption);
    enter.onclick = () => openWorld(world.id);
    card.append(strip, enter); strips.append(card);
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
      entry.onclick = () => {
        openWorld(id);
        const card = [...grid.querySelectorAll('.sc-effect')].find(card => card.dataset.effect === effect.id);
        card.classList.add('sc-located');
        card.focus({ preventScroll: true });
        card.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
      };
      list.append(entry);
    });
    list.scrollTop = 0;
    strips.querySelectorAll('.sc-strip').forEach(strip => strip.setAttribute('aria-pressed', String(strip.dataset.world === id)));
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
  function openWorld(id) {
    if (!photoUI.canBrowse()) return;
    resumeOpened = true;
    if (worldId) scrollPositions.set(worldId, grid.scrollTop);
    worldId = id; next.textContent = 'Continue →';
    title.textContent = series.label;
    landing.hidden = true; gallery.hidden = false; action.hidden = false;
    root.classList.add('sc-in-gallery');
    collection.prepend(back);
    collection.querySelector('.sc-collection-title img').src = series.worlds[id].desktop.icon;
    const worldLabel = worlds.find(world => world.id === id).label;
    const wideTitle = document.createElement('span'); wideTitle.className = 'sc-title-wide'; wideTitle.textContent = worldLabel;
    const compactTitle = document.createElement('span'); compactTitle.className = 'sc-title-compact'; compactTitle.textContent = worldLabel;
    collection.querySelector('h2').replaceChildren(wideTitle, compactTitle);
    tabs.querySelectorAll('button').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.world === id)));
    grid.replaceChildren();
    eligibleEffects(id).forEach(effect => {
      const card = button(effect.label, 'sc-effect'); card.dataset.effect = effect.id;
      const img = document.createElement('img'); img.src = bridge.preview(effect.id); img.alt = ''; img.loading = 'lazy';
      const label = document.createElement('span'); label.textContent = effect.label;
      const brush = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      brush.setAttribute('viewBox', '0 0 32 32'); brush.setAttribute('aria-hidden', 'true'); brush.classList.add('sc-brush');
      brush.innerHTML = '<path class="sc-brush-handle" d="M12 19 24 4a3 3 0 0 1 4 4L16 23Z"/><path class="sc-brush-tip" d="M12 19c-5-1-4 7-9 8 7 3 12 0 13-4Z"/><path class="sc-paint-splash" d="m20 26 2 3m-7-1-1 3m11-8 4 1"/>';
      card.append(img, label, brush);
      card.onclick = () => {
        const photo = root.querySelector('.sc-photo');
        if (!bridge.photoReady() || !photo.naturalWidth) { photoUI.openUpload(); return; }
        if (bridge.select(effect.id)) refreshSelection();
      };
      card.ondblclick = () => openPreview(effect.id, card);
      grid.append(card);
    });
    refreshSelection();
    scrollTo({top:0,behavior:'instant'}); grid.scrollTop = scrollPositions.get(id) || 0;
    measureSections();
    photoUI.setGallery(true); requestAnimationFrame(syncScroll);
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
  dialog.addEventListener('close', () => { returnFocus?.focus({ preventScroll: true }); previewId = null; });
  dialog.querySelector('.sc-select').onclick = () => {
    const photo = root.querySelector('.sc-photo');
    if (!bridge.photo() || (photo.complete && !photo.naturalWidth)) { dialog.close(); photoUI.openUpload(); return; }
    if (!bridge.select(previewId)) return;
    dialog.close(); refreshSelection();
    returnFocus?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
  };
  root.querySelector('#sc-back').onclick = () => {
    if (worldId) { showWorlds(); return; }
    // Back leaves this isolated preview without clearing the existing source or selection.
    history.back();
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
    inShape = true; next.textContent = 'Continue';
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
  function measureSections() {
    if (!worldId) return;
    const header = collection.getBoundingClientRect();
    root.style.setProperty('--sc-collection-height', header.height + 'px');
    const clearance = action.getBoundingClientRect().height;
    root.style.setProperty('--sc-action-height', clearance + 'px');
    document.body.style.setProperty('--sc-photo-header', header.height + 'px');
    document.body.style.setProperty('--sc-photo-action', clearance + 'px');
    syncScroll();
  }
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
      if (restoredWorld) { openWorld(restoredWorld); if (bridge.shapeChosen()) openShape(); }
    }
  }
  // Observe the existing engine's state presentation, including async photo restore.
  const observer = new MutationObserver(sync);
  for (const element of document.querySelectorAll('.shell,#workshop,#cur')) observer.observe(element, { childList: true, subtree: true, attributes: true });
  const masthead = document.querySelector('.liten-masthead');
  if (masthead) {
    new ResizeObserver(() => {
      document.body.style.setProperty('--sc-header', masthead.getBoundingClientRect().height + 'px');
    }).observe(masthead);
  }
  addEventListener('pageshow', sync);
  addEventListener('pagehide', () => bridge.persist());
  const brand = document.querySelector('.masthead__brand');
  if (brand) brand.href = '/homepage/simplified/index.next.html';
  showWorlds();
  photoUI.start();
})();
