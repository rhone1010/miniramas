/* Shared interaction feedback. Presentation only: no generation, eligibility, payment or navigation logic lives here.
   - Craft: immediate acknowledgement, a processing state with contextual messages, and a duplicate-activation guard.
   - Forms: a second submit while the first is in flight is ignored.
   - LitenFeedback.busy / idle / status for any other asynchronous control.
   Measurements are written as performance marks (liten:craft:*) and one console line per Craft. */
(() => {
  if (window.__litenInteraction) return;
  window.__litenInteraction = true;
  if (!document.querySelector('link[href*="/simplified/interaction.next.css"]')) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = '/simplified/interaction.next.css'; document.head.append(link);
  }
  let statusEl = null, statusTimer = 0;
  function status(message, kind = 'info', hold = 0) {
    if (!statusEl) { statusEl = document.createElement('div'); statusEl.className = 'fx-status'; statusEl.setAttribute('role', 'status'); statusEl.setAttribute('aria-live', 'polite'); document.body.append(statusEl); }
    clearTimeout(statusTimer);
    if (!message) { statusEl.classList.remove('is-on'); return; }
    statusEl.dataset.kind = kind; statusEl.textContent = message; statusEl.classList.add('is-on');
    if (hold) statusTimer = setTimeout(() => statusEl.classList.remove('is-on'), hold);
  }
  function busy(el, label = 'Working…') { if (!el) return; el.dataset.busyLabel = label; el.setAttribute('aria-busy', 'true'); el.classList.add('fx-busy'); }
  function idle(el) { if (!el) return; el.removeAttribute('aria-busy'); el.classList.remove('fx-busy'); delete el.dataset.busyLabel; }
  window.LitenFeedback = { busy, idle, status };

  /* ---- Craft ---- */
  const CRAFT = '#btnCraft,#groupsShapeCraft,.phone-forward,.ux-forward';
  const shape = () => document.body.classList.contains('is-format') || document.body.classList.contains('groups-shapes');
  const engine = () => document.getElementById('btnCraft') || document.getElementById('groupsShapeCraft');
  let run = null;
  const MESSAGES = [[0, 'Preparing your artwork…'], [3500, 'Still working. This can take a few seconds.'], [11000, 'Almost there. Please keep this page open.']];
  function release(why) {
    if (!run) return;
    clearInterval(run.poll); run.timers.forEach(clearTimeout);
    idle(run.button); if (run.mirror) idle(run.mirror);
    performance.mark('liten:craft:settled');
    console.info(`[liten] Craft acknowledged in ${run.ack.toFixed(0)} ms; settled (${why}) after ${(performance.now() - run.t0).toFixed(0)} ms`);
    status(why === 'error' ? 'We could not finish that. Please try again.' : '', why === 'error' ? 'error' : 'info', why === 'error' ? 6000 : 0);
    run = null;
  }
  document.addEventListener('click', event => {
    const button = event.target.closest(CRAFT);
    if (!button) return;
    if (button.matches('.phone-forward,.ux-forward') && !shape()) return;      /* "Continue" on the gallery is not Craft */
    if (run) { event.preventDefault(); event.stopImmediatePropagation(); return; }   /* one Craft at a time */
    const t0 = performance.now(); performance.mark('liten:craft:click');
    /* After the whole click has been handled: if the engine took it (locked its own button), show the processing state at once. */
    setTimeout(() => {
      const eng = engine();
      if (run || !eng || !eng.disabled) return;                            /* the engine declined (no photo, sign-in, not ready): nothing to acknowledge */
      const mirror = button !== eng && eng.offsetParent !== null ? eng : null;
      busy(button, 'Crafting…'); if (mirror) busy(mirror, 'Crafting…');
      run = { button, mirror, t0, ack: performance.now() - t0, timers: [], poll: 0 };
      performance.mark('liten:craft:acknowledged');
      MESSAGES.forEach(([at, text]) => run.timers.push(setTimeout(() => status(text, 'info'), at)));
      run.poll = setInterval(() => {
        const e2 = engine();
        if (document.getElementById('ckModal')?.classList.contains('is-open')) return release('checkout opened');
        if (document.getElementById('checkoutError') || document.getElementById('native-craft-feedback')?.textContent) return release('error');
        if (!e2 || !e2.disabled) return release('finished');
        if (performance.now() - run.t0 > 90000) return release('timeout');
      }, 150);
    }, 0);
  }, true);

  /* ---- Forms: ignore a second submit while the first is in flight ---- */
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.dataset.fxSubmitting === '1') { event.preventDefault(); event.stopImmediatePropagation(); return; }
    form.dataset.fxSubmitting = '1';
    const submit = form.querySelector('[type=submit]'); if (submit) submit.setAttribute('aria-busy', 'true');
    setTimeout(() => { delete form.dataset.fxSubmitting; submit?.removeAttribute('aria-busy'); }, 2500);
  }, true);
})();
