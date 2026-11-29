// Presentation only. The server's existing commerce guard remains authoritative.
export function mountPreviewOnlyNotice(mode, view, root = document) {
    root.getElementById('gift-preview-only')?.remove();
    if (mode === false || !['entry', 'photo', 'effects', 'products', 'configuration', 'generation', 'acceptance', 'compositions', 'focus', 'compare'].includes(view)) return;
    const screen = root.getElementById('screen') || root.querySelector('.gift-center');
    if (!screen) return;
    const notice = root.createElement('section');
    notice.id = 'gift-preview-only';
    notice.className = 'gift-preview-only';
    notice.setAttribute('aria-labelledby', 'gift-preview-only-title');
    notice.innerHTML = '<p id="gift-preview-only-title">Gift Shop is open for previews. Purchasing is temporarily unavailable.</p>';
    screen.prepend(notice);
}
