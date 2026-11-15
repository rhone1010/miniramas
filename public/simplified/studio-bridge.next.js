/* Presentation adapter over the existing Portraits/Pets engine. No generation,
   eligibility, source-photo, entitlement or payment implementation lives here. */
(() => {
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
  const registry = window.EFFECT_REGISTRY;
  window.LitenDiscoveryBridge = {
    registry,
    renderShape: () => { renderAspects(); renderAspectRail(); },
    craft: () => { saveResume(); return startCheckout(); },
    busy: () => !!document.getElementById('btnCraft')?.disabled,
    craftControl: () => document.getElementById('btnCraft'),
    persist: () => saveResume(),
    shapeChosen: () => ASPECT_FORCED && ASPECT,
    photo: () => uploadedPhotoDataUrl,
    selected: () => SELECTED.map(item => registry.tileOf?.(item.baseId || item.key) || item.baseId || item.key),
    preview(id, large = false) {
      const source = previewUrlFor(id, SUBJECT);
      if (!large || !source || !window.PREVIEWS?.effects?.[id]) return source;
      const filename = source.slice(source.lastIndexOf('/') + 1);
      const retina = filename.replace(/(\.[^.]+)$/, '@2x$1');
      return PREVIEWS.effects[id].all?.includes(retina)
        ? source.slice(0, source.lastIndexOf('/') + 1) + retina : source;
    },
    choosePhoto: () => document.querySelector('.photo-stamp')?.click(),
    select(id) {
      const effect = registry.byId(id);
      if (!effect || effect.body !== 'live' || registry.isVariant(id)) return false;
      if (!uploadedPhotoDataUrl) { this.choosePhoto(); return false; }
      const key = resolveEffectId(id, SUBJECT);
      if (SELECTED.length === 1 && SELECTED[0].key === key) return true;
      // Use the existing selection operation; preserve its sync and validation.
      FILL_MODE = false;
      SELECTED.slice().forEach(item => {
        toggleSelect(item.key, item.name, item.siloName, document.createElement('span'), null);
      });
      const card = document.createElement('div'); card.dataset.baseId = id;
      const silo = registry.silos.find(item => item.id === effect.category);
      toggleSelect(key, effect.label, silo?.label || silo?.name || effect.category,
        document.createElement('span'), card);
      return SELECTED.some(item => item.key === key);
    }
  };
})();
