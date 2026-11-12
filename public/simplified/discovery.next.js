(() => {
  'use strict';
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
  const bridge = window.LitenDiscoveryBridge;
  const assets = window.LitenWorldAssets;
  const series = assets.series[window.LitenDiscoverySeries];
  if (!bridge || !series) return;
  const worlds = assets.worlds.filter(world => series.worlds[world.id]);
  const root = document.createElement('main'); root.id = 'stage-c';
  root.innerHTML = `
    <div class="sc-top"><button type="button" id="sc-back">‹ Back</button><h1></h1><img class="sc-photo" alt="Your Photo" hidden></div>
    <section class="sc-worlds" aria-label="Creative worlds"></section>
    <section class="sc-gallery" hidden><nav class="sc-tabs" aria-label="Creative worlds"></nav><div class="sc-grid"></div></section>
    <div class="sc-action" hidden><output aria-live="polite"></output><button type="button" id="sc-continue" disabled>Continue</button></div>
    <dialog class="sc-preview" aria-labelledby="sc-preview-title"><header><h2 id="sc-preview-title"></h2><button type="button" class="sc-close" aria-label="Close preview">×</button></header><img alt=""><button type="button" class="sc-select">Select Effect</button></dialog>
    <dialog class="sc-checkpoint" aria-labelledby="sc-checkpoint-title"><h2 id="sc-checkpoint-title">Stage C review checkpoint</h2><p>Shape is not connected. Approval is required before connecting the next step.</p><button type="button">Back</button></dialog>`;
  document.body.append(root);
  document.body.classList.add('stage-c-active');
  const title = root.querySelector('h1');
  const strips = root.querySelector('.sc-worlds');
  const gallery = root.querySelector('.sc-gallery');
  const tabs = root.querySelector('.sc-tabs');
  const grid = root.querySelector('.sc-grid');
  const action = root.querySelector('.sc-action');
  const next = root.querySelector('#sc-continue');
  const dialog = root.querySelector('.sc-preview');
  const checkpoint = root.querySelector('.sc-checkpoint');
  let worldId = null, previewId = null, returnFocus = null;
  let signature = '', lastPhoto = null;
  const scrollPositions = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
    const strip = button(world.label, 'sc-strip'); strip.dataset.world = world.id;
    const picture = document.createElement('picture');
    const source = document.createElement('source'); source.media = assets.mobileMedia; source.srcset = asset.mobile.src;
    const img = document.createElement('img'); img.src = asset.desktop.src; img.alt = '';
    strip.style.setProperty('--sc-desktop-position', asset.desktop.position);
    strip.style.setProperty('--sc-mobile-position', asset.mobile.position); img.draggable = false;
    picture.append(source, img);
    const label = document.createElement('span'); label.textContent = world.label;
    strip.append(picture, label); strip.onclick = () => openWorld(world.id);
    strips.append(strip);
    const tab = button(world.label, ''); tab.textContent = world.label; tab.dataset.world = world.id;
    tab.onclick = () => openWorld(world.id); tabs.append(tab);
  });
  function refreshSelection() {
    const selected = bridge.selected();
    grid.querySelectorAll('[data-effect]').forEach(card => {
      card.setAttribute('aria-pressed', String(selected.includes(card.dataset.effect)));
      const image = card.querySelector('img'), source = bridge.preview(card.dataset.effect);
      if (source && image.getAttribute('src') !== source) image.src = source;
    });
    // Existing multi-selection resumes are not silently cleared or advanced.
    next.disabled = selected.length !== 1 || !bridge.photo();
    const effect = selected.length === 1 ? bridge.registry.byId(selected[0]) : null;
    root.querySelector('output').textContent = effect?.label || '';
    const photo = root.querySelector('.sc-photo'), source = bridge.photo();
    photo.hidden = !source;
    if (source && photo.getAttribute('src') !== source) photo.src = source;
  }
  function openWorld(id) {
    if (worldId) scrollPositions.set(worldId, scrollY);
    worldId = id;
    title.textContent = series.label;
    strips.hidden = true; gallery.hidden = false; action.hidden = false;
    tabs.querySelectorAll('button').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.world === id)));
    grid.replaceChildren();
    eligibleEffects(id).forEach(effect => {
      const card = button(effect.label, 'sc-effect'); card.dataset.effect = effect.id;
      const img = document.createElement('img'); img.src = bridge.preview(effect.id); img.alt = ''; img.loading = 'lazy';
      const label = document.createElement('span'); label.textContent = effect.label;
      card.append(img, label); card.onclick = () => openPreview(effect.id, card); grid.append(card);
    });
    refreshSelection();
    scrollTo({ top: scrollPositions.get(id) || 0, behavior: 'instant' });
  }
  function showWorlds() {
    if (worldId) scrollPositions.set(worldId, scrollY);
    worldId = null; title.textContent = series.label;
    strips.hidden = false; gallery.hidden = true; action.hidden = true;
    refreshSelection(); scrollTo({ top: 0, behavior: 'instant' });
  }
  function openPreview(id, card) {
    previewId = id; returnFocus = card;
    const effect = bridge.registry.byId(id);
    dialog.querySelector('h2').textContent = effect.label;
    const img = dialog.querySelector('img'); img.src = bridge.preview(id, true); img.alt = effect.label;
    dialog.showModal(); dialog.querySelector('.sc-close').focus();
  }
  dialog.querySelector('.sc-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { returnFocus?.focus({ preventScroll: true }); previewId = null; });
  dialog.querySelector('.sc-select').onclick = () => {
    if (!bridge.photo()) { dialog.close(); bridge.choosePhoto(); return; }
    if (!bridge.select(previewId)) return;
    dialog.close(); refreshSelection();
    returnFocus?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
  };
  root.querySelector('#sc-back').onclick = () => {
    if (worldId) { showWorlds(); return; }
    // Back leaves this isolated preview without clearing the existing source or selection.
    history.back();
  };
  next.onclick = () => {
    if (next.disabled) return;
    checkpoint.showModal();
  };
  checkpoint.querySelector('button').onclick = () => checkpoint.close();
  function sync() {
    const photo = bridge.photo();
    const value = JSON.stringify([bridge.selected(), window.SUBJECT]);
    if (signature !== value || lastPhoto !== photo) { signature = value; lastPhoto = photo; refreshSelection(); }
  }
  // Observe the existing engine's state presentation, including async photo restore.
  const observer = new MutationObserver(sync);
  for (const element of document.querySelectorAll('.shell,#workshop')) observer.observe(element, { childList: true, subtree: true, attributes: true });
  const masthead = document.querySelector('.liten-masthead');
  if (masthead) {
    new ResizeObserver(() => {
      document.body.style.setProperty('--sc-header', masthead.getBoundingClientRect().height + 'px');
    }).observe(masthead);
  }
  addEventListener('pageshow', sync);
  showWorlds();
})();
