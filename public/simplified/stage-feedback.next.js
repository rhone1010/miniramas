/* Sets --fb-h on every .fb-stage: the viewport height left below the stage's own top edge (so the masthead and
   breadcrumb are already excluded) minus whatever fixed bottom controls cover. Positioning only. */
(() => {
  if (window.__litenStageFeedback) return;
  window.__litenStageFeedback = true;
  const BOTTOM = '.phone-dock,.native-continue,.ux-groups-dock,#aspectView #btnCraft,.gift-footer-actions,.sticky-actions';
  const covered = () => {
    let top = innerHeight;
    document.querySelectorAll(BOTTOM).forEach(el => {
      const style = getComputedStyle(el);
      if (style.position !== 'fixed' && style.position !== 'sticky') return;
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const rect = el.getBoundingClientRect();
      if (rect.height && rect.top > innerHeight / 2) top = Math.min(top, rect.top);
    });
    return innerHeight - top;
  };
  function place() {
    const below = covered();
    document.querySelectorAll('.fb-stage').forEach(stage => {
      if (!stage.querySelector(':scope>.fb-comp')) { stage.classList.remove('fb-stage'); stage.style.removeProperty('--fb-h'); return; }
      const top = Math.max(0, stage.getBoundingClientRect().top);
      const h = Math.max(240, Math.round(innerHeight - top - below));
      if (stage.style.getPropertyValue('--fb-h') !== h + 'px') stage.style.setProperty('--fb-h', h + 'px');
    });
  }
  let queued = false;
  const queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; place(); }); };
  new MutationObserver(queue).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-busy'] });
  addEventListener('resize', queue); addEventListener('load', queue);
  place();
})();
