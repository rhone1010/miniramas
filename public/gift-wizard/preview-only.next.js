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
    notice.innerHTML = '<h2 id="gift-preview-only-title">Gifts Are Temporarily Unavailable for Purchase</h2><p>The Gift Shop is open for previews while we complete final testing. You can explore how your artwork looks on our gifts, but purchasing is not available just yet.</p>';
    screen.prepend(notice);
}
