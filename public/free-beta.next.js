// Read-only projection of the one server flag. Never authorizes commerce.
export let freeBetaMode = null;
export const betaReady = fetch('/api/v1/runtime-config', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('runtime_config_unavailable'); return r.json(); })
    .then(config => { if (typeof config.freeBetaMode !== 'boolean') throw Error('runtime_config_unavailable'); freeBetaMode = config.freeBetaMode; return freeBetaMode; })
    .catch(() => null);
const controls = 'button,a,input[type="submit"],[role="button"]';
export function paymentControl(el) {
    if (el.dataset.betaSave === 'true') return false;
    const text = (el.textContent || el.value || '') + ' ' + (el.getAttribute('aria-label') || '');
    const href = el.getAttribute('href') || '';
    return /\b(cart|checkout|pay|payment|purchase|buy|six more|unlock.*\$)\b/i.test(text)
        || /(?:^|[\/#?])(?:cart|checkout|payment)(?:[.\/#?=&]|$)/i.test(href)
        || /^(acBuy|buy-pack|purchase-pack|pay|checkout|cartButton)$/i.test(el.id);
}
function applyBetaControls() {
    document.querySelectorAll(controls).forEach(el => {
        if (freeBetaMode !== false && paymentControl(el)) {
            if (!el.hasAttribute('data-beta-hidden')) { el.dataset.betaHidden = el.hidden ? 'hidden' : 'visible'; el.dataset.betaDisplay = el.style.getPropertyValue('display'); el.dataset.betaPriority = el.style.getPropertyPriority('display'); }
            if (!el.hidden) el.hidden = true;
            if (el.style.getPropertyValue('display') !== 'none' || el.style.getPropertyPriority('display') !== 'important') { el.style.setProperty('display', 'none', 'important'); }
        } else if (el.hasAttribute('data-beta-hidden')) {
            el.hidden = el.dataset.betaHidden === 'hidden'; if (el.dataset.betaDisplay) el.style.setProperty('display', el.dataset.betaDisplay, el.dataset.betaPriority); else el.style.removeProperty('display'); delete el.dataset.betaHidden; delete el.dataset.betaDisplay; delete el.dataset.betaPriority;
        }
    });
}
document.addEventListener('click', e => {
    const control = e.target.closest(controls);
    if (freeBetaMode !== false && control && paymentControl(control)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
if (document.documentElement) {
    const observer = new MutationObserver(applyBetaControls);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'hidden', 'aria-label', 'href', 'data-beta-save'] });
    applyBetaControls();
    betaReady.then(applyBetaControls);
}
