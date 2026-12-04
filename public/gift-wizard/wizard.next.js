import { freeBetaMode, betaReady } from '../free-beta.next.js';
import { mountPreviewOnlyNotice } from './preview-only.next.js';
await betaReady;
import { giftProgress, giftContextTitle, mountGiftProgress, savedGiftContext } from './gift-progress.next.js';
import { styleGiftMobile } from './mobile-styling.next.js';
import { isMugSingleLayout } from './backend-contracts/print/production-profiles.js';
import { frameColors, frameFinishes } from './frame-finishes.next.js';
import { framePhotograph, productScene } from './product-scene.next.js';
import { mugBeautyViews, mugReview } from './mug-beauty.next.js';
import { mugSinglePanelPreview } from './mug-panel.next.js';
import { beautyPhoto } from './beauty-scenes.next.js';
import { giftCompositionEligibility } from '../product-studio/gift-composition-policy.next.js';
import { mountStudio, familyPhoto, priceHtml } from '../product-studio/studio.next.js';
import { LiveGift, purchased, canCraft } from './live.next.js';
import { RequestSlot } from './backend-state.next.js';
import { GiftBackend, GiftApiError, isApprovedScene } from './backend.next.js';
import { newSession, recipientOptions, liveEffects, giftOption, productSubtotal, deliveryValid } from './contracts.next.js';
const $ = (id) => document.getElementById(id);
const restorationScreen = $('screen').innerHTML;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
const asset = (s) => new URL(s, import.meta.url).href;
const productDrafts = {};
let studioState = { step: 'product', productId: '', size: '', copies: 1, drafts: productDrafts };
let session = newSession(), view = 'photo', history = [], products = [], fixtures = [], registries = {}, manifest, originalPortraitManifest;
let shoppingFavoriteId = null;
const productPhotography = new Map();
const productAvailability = new Map();
const unavailableCatalogOptions = new Map();
let featuredProduct = '';
let catalogSamples = {};
/* A product's options in the customer's words; the print lab's own paper and material codes are not shown. */
function optionText(a){const w=(v)=>v.replace(/wrap$/i,' wrap').replace(/_/g,' ').trim().replace(/^./,c=>c.toUpperCase());return [a.color&&w(a.color)+' frame',a.wrap&&w(a.wrap)].filter(Boolean).join(' · ')}
function catalogPhoto(p, cls) { if (p.id === 'mug')
    return photo(beautyPhoto(p), p.label, cls); const sample = session.source?.series ? catalogSamples[session.source.series]?.[p.id] : undefined; if (!sample || !isApprovedScene(p.id, sample.templateId) || !sample.desktop.endsWith('-scene-desktop.webp') || !sample.mobile.endsWith('-scene-mobile.webp'))
    return photo(asset(p.image), p.label, cls); return '<picture><source media="(max-width:600px)" srcset="' + esc(sample.mobile) + '">' + photo(sample.desktop, p.label, cls) + '</picture>'; }
// Exact approved disclosure from lib/v1/gift/orders.ts, version 2026-12-04-1.
let disclosure = {
    version: '2026-12-04-1',
    text: "Your gifts are made to order from the artwork you approved.\n\nYour total includes the shipping method you choose. Arrival dates are not guaranteed.\n\nYou may request a full refund for physical gifts through Concierge until your order is submitted to our print partner. Digital artwork is a separate purchase and is not included.",
};
function checkoutReady() { return !!live?.session?.artworkPreviewId && ['none', 'checkout_open'].includes(live.session.order.state) && deliveryValid(session) && disclosureAccepted && session.lines.length > 0 && cartPreviewsReady() && !busy; }
let analyzingSource = false, analysisPhotoURL = '', serverMutation = 0;
let sourceURL = '', busy = false, limit = 0, silo = 'all', effectFocus = '', artFocus = '', compareId = '', activeProduct = '', size = '', copies = 1, editId = null, batchIndex = 0;
const params = new URLSearchParams(location.search), fixtureSeries = ['portraits', 'groups', 'pets'].includes(params.get('fixtureSeries') || '') ? params.get('fixtureSeries') : 'portraits';
const fail = params.get('fixtureFailure');
let generationAttempts = 0, compositionAttempts = 0;
let generationBatch = null, generationRequestPending = false, generationReadError = '', generationTimer;
function error(s) { if (s === 'age_restricted') {
    openGiftAgeGate();
    return;
} $('error').hidden = false; $('error').textContent = s; }
function openGiftAgeGate() {
    const gate = $('ageGate');
    if (!gate) {
        $('error').hidden = false;
        $('error').textContent = 'age_restricted';
        return;
    }
    $('ageGatePolicy').classList.remove('is-open');
    $('ageGateMore').textContent = 'Why we do this';
    $('ageGateMore').setAttribute('aria-expanded', 'false');
    gate.classList.add('is-open');
    $('ageGateGo').focus();
    $('ageGateMore').onclick = () => { const open = $('ageGatePolicy').classList.toggle('is-open'); $('ageGateMore').setAttribute('aria-expanded', String(open)); $('ageGateMore').textContent = open ? 'Close' : 'Why we do this'; };
    $('ageGateGo').onclick = () => { gate.classList.remove('is-open'); if (live?.session)
        location.assign('/gift-wizard.next.html?newGift=1');
    else {
        go('photo');
        document.querySelector('input[type="file"]')?.click();
    } };
}
function registry() { return registries[session.source?.series || fixtureSeries]; }
function effects() { return liveEffects(registry()); }
function currentArt() { return session.batches.flat().find(p => p.id === artFocus) || session.batches[batchIndex]?.[0]; }
function favorite() { return session.batches.flat().find(p => p.id === (shoppingFavoriteId || session.favoriteId)); }
function ownedStudio() { return live?.session?.entrance === 'collection' && !purchased(live.session); }
function stage() { if (ownedStudio())
    return view === 'generation' || view === 'acceptance' ? 2 : view === 'cart' ? 3 : view === 'checkout' ? 4 : studioState.step === 'product' ? 0 : 1; if (pivotMode)
    return view === 'acceptance' || view === 'generation' ? 4 : ['cart', 'checkout', 'compositions', 'payment', 'complete'].includes(view) ? 5 : ['entry', 'photo'].includes(view) ? 0 : view === 'effects' ? 1 : studioState.step === 'product' ? 2 : 3; return view === 'photo' ? 0 : view === 'effects' ? 1 : ['review', 'focus', 'compare', 'more'].includes(view) ? 2 : ['products', 'configuration', 'cart'].includes(view) ? 3 : view === 'compositions' ? 5 : 4; }
function go(v, record = true) { if (freeBetaMode !== false && ['cart', 'checkout', 'payment-loading'].includes(v)) return; if (busy || craftingImage())
    return; if (live?.session?.entrance === 'collection' && ['photo', 'effects', 'review', 'focus', 'compare', 'more'].includes(v))
    v = purchased(live.session) ? 'compositions' : 'products'; if (live?.session && purchased(live.session) && ['photo', 'products', 'configuration', 'cart', 'checkout'].includes(v)) {
    view = 'payment';
    render();
    return;
} if (live?.session && ['needs_attention', 'refund_requested', 'refunded', 'cancelled'].includes(live.session.order.state)) {
    view = 'payment';
    render();
    return;
} if (v === 'compositions' && !layoutReview && !(live?.session && purchased(live.session))) {
    paymentState = 'pending';
    v = 'payment';
} if (['effects', 'review', 'focus', 'compare', 'more'].includes(v) && !layoutReview && !session.source) {
    v = live || params.has('gift_order_session') ? 'payment' : 'photo';
} if (v === 'checkout' && serverMode && !live?.session?.artworkPreviewId)
    v = session.batches.length ? 'review' : 'effects'; if (['review', 'focus', 'compare'].includes(v) && !session.batches.length && !generationBatch)
    v = 'effects'; if (record && view !== v)
    history.push(view); view = v; render(); $('screen').scrollTop = 0; if (v === 'checkout')
    $('screen').parentElement.scrollTop = 0; $('workspace').focus({ preventScroll: true }); window.scrollTo(0, 0); }
function back() { if (busy)
    return; if (view === 'configuration') {
    while (history.at(-1) === 'products' || history.at(-1) === 'configuration')
        history.pop();
    go('products', false);
    return;
} const v = history.pop() || { configuration: 'products', products: 'review', cart: 'products', checkout: 'cart', focus: 'review', compare: 'review', review: 'effects', effects: 'photo' }[view]; if (v)
    go(v, false); }
function primary(label, fn, disabled = false) { const body = document.createElement('div'); body.className = 'context-body'; while ($('right').firstChild)
    body.appendChild($('right').firstChild); $('right').appendChild(body); $('right').insertAdjacentHTML('beforeend', '<button id="primary" class="primary" ' + (busy || disabled ? 'disabled' : '') + '>' + label + ' →</button>'); $('primary').onclick = fn; if (label === 'Save My Gift') { $('primary').dataset.betaSave = 'true'; $('primary').disabled ||= freeBetaMode !== true; } if (pivotMode)
    body.querySelectorAll(':scope > button').forEach(b => $('right').append(b)); }
function secondary(id, label) { return '<button id="' + id + '" class="secondary">' + label + '</button>'; }
function photo(url, alt, cls = 'photo') { return '<img class="' + cls + '" src="' + esc(url) + '" alt="' + esc(alt) + '">'; }
function field(id, label, value, attrs = '') { return '<label class="field"><span>' + label + '</span><input id="' + id + '" value="' + esc(value) + '" ' + attrs + '></label>'; }
function thumb(id, series = session.source?.series || fixtureSeries, gender = live?.session?.source.subjectGender || photoDraft?.gender) {
    if (series === 'groups')
        return '/previews/groups/groups_' + id + '.jpg';
    const library = manifest?.[series], x = library?.effects?.[id];
    // Only CC's authenticated subject analysis selects a live gender variant.
    const subject = layoutReview ? (params.get('fixtureSubject') === 'woman' ? 'woman' : 'man') : gender === 'female' ? 'woman' : gender === 'male' ? 'man' : null;
    if (series === 'portraits' && !subject) {
        const neutral = originalPortraitManifest?.effects?.[id]?.neutral;
        return neutral ? originalPortraitManifest.base + id + '/' + neutral : '';
    }
    const f = (series === 'portraits' ? x?.[subject] : x?.neutral) || x?.neutral || x?.man || x?.woman || x?.all?.[0];
    return f ? library.base + id + '/' + f : '';
}
function effectPhoto(id, label, cls = 'photo') { const url = thumb(id); return url ? photo(url, label, cls) : '<p class="small">Not currently available</p>'; }
function rail(title, copy) { $('left').innerHTML = (view === 'effects' ? '' : '<div class="eyebrow">A MORE MEANINGFUL GIFT</div><div class="rule"></div>') + '<h1>' + title + '</h1>' + copy + '<div id="filters"></div>' + (view === 'effects' ? '' : '<p class="tagline">More than a gift.<br>A longer story.</p>') + '<button id="back" ' + ((!history.length && !['configuration', 'products', 'cart', 'checkout', 'focus', 'compare', 'review', 'effects'].includes(view)) || busy ? 'disabled' : '') + '>← Back</button>'; $('back').onclick = back; if (serverMode && live?.session)
    $('left').insertAdjacentHTML('beforeend', '<button id="new-gift" data-href="/gift-wizard.next.html?newGift=1&amp;resumeSessionId=' + encodeURIComponent(live.id) + '">Start a New Gift</button>');
else if (serverMode && params.get('newGift') === '1' && params.get('resumeSessionId'))
    $('left').insertAdjacentHTML('beforeend', '<button id="resume-gift" data-href="/gift-wizard.next.html?sessionId=' + encodeURIComponent(params.get('resumeSessionId')) + '">Return to Your Gift</button>'); for (const id of ['new-gift', 'resume-gift'])
    if ($(id))
        $(id).onclick = () => { rememberView(); location.assign($(id).dataset.href); }; }
function confirmGiftExit(destination) {
    rememberView();
    location.assign(destination);
}
function render() {
    document.body.dataset.artworkSeries = session.source?.series || fixtureSeries;
    if (freeBetaMode === true && ['cart', 'checkout', 'payment-loading'].includes(view)) { view = 'products'; studioState.step = 'product'; }
    document.getElementById('gift-context')?.remove();
    document.getElementById('mobile-progress')?.remove();
    document.querySelector('.gift-mobile-action')?.remove();
    document.body.classList.remove('gift-receipt');
    document.body.classList.toggle('gift-restoring', serverMode && paymentState === 'restoring' && !restorationComplete);
    if (serverMode && paymentState === 'restoring' && !restorationComplete) {
        document.querySelector('.progress').hidden = true;
        if ($('mobile-progress'))
            $('mobile-progress').hidden = true;
        $('left').innerHTML = '';
        $('right').innerHTML = '';
        $('error').hidden = true;
        $('status').textContent = '';
        $('workspace').setAttribute('aria-busy', 'true');
        $('screen').setAttribute('aria-busy', 'true');
        $('screen').dataset.view = 'restoring';
        $('screen').innerHTML = restorationScreen;
        return;
    }
    document.querySelector('.progress').hidden = false;
    $('screen').removeAttribute('aria-busy');
    document.body.classList.toggle('gift-pivot', pivotMode || view === 'effects');
    if (pivotMode) {
        if (layoutReview)
            rememberPivotReview();
        setPivotProgress();
    }
    else
        document.querySelector('.progress').innerHTML = legacyProgress;
    if (live?.session?.order.state === 'approved' && view !== 'payment') {
        view = 'compositions';
        orderReviewExample = true;
    }
    $('left').hidden = false;
    $('right').hidden = false;
    document.body.classList.toggle('collection-preview', ownedStudio());
    $('error').hidden = true;
    $('error').textContent = '';
    $('status').textContent = layoutReview ? 'Layout review · sample artwork · no payment or order' : '';
    $('screen').dataset.view = view;
    $('right').classList.toggle('artwork-actions', ['review', 'focus', 'compare'].includes(view));
    $('left').classList.toggle('effects-rail', view === 'effects');
    $('workspace').setAttribute('aria-busy', String(busy));
    $('screen').innerHTML = '';
    $('right').innerHTML = '';
    document.querySelectorAll('.progress li').forEach((el, i) => { el.classList.toggle('done', i < stage()); if (i === stage())
        el.setAttribute('aria-current', 'step');
    else
        el.removeAttribute('aria-current'); });
 if(view==='compositions'&&!layoutReview&&live?.session&&purchased(live.session)&&approvedBeforePayment(live.session)){view='payment';paymentState='payment-verified'}
     if (view === 'entry')
        renderEntry();
    else if (view === 'complete')
        renderJourneyComplete();
    else if (view === 'acceptance')
        renderCompositionAcceptance();
    else if (view === 'generation')
        renderProductGeneration();
    else if (view === 'photo')
        renderPhoto();
    else if (view === 'products' || view === 'configuration')
        renderProducts();
    else if (view === 'cart')
        renderCart();
    else if (view === 'effects')
        renderEffects();
    else if (['review', 'focus', 'compare'].includes(view))
        renderArt();
    else if (view === 'more')
        renderMore();
    else if (view === 'compositions')
        renderCompositions();
    else if (view === 'checkout')
        renderCheckout();
    else
        renderPayment();
    if (serverMode)
        adaptServerView();
    if (view === 'effects' && sourceURL && !pivotMode)
        $('filters').insertAdjacentHTML('afterbegin', photo(sourceURL, 'Source photo', 'source-reference'));
    if (view === 'effects' && !pivotMode) {
        const filters = $('filters');
        for (const id of ['back', 'new-gift'])
            if ($(id))
                filters.before($(id));
    }
    const exits = document.createElement('div');
    exits.className = 'actions';
    if (['cart', 'checkout'].includes(view))
        $('back').disabled = busy;
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    const resumeId = live?.id || params.get('sessionId') || params.get('resumeSessionId');
    cancel.dataset.href = '/gifts.next.html?newGift=1' + (resumeId ? '&resumeSessionId=' + encodeURIComponent(resumeId) : '');
    cancel.onclick = () => confirmGiftExit(cancel.dataset.href);
    if(!document.body.classList.contains('gift-receipt')&&!pivotMode&&(view!=='photo' || !!live?.session || !!sourceURL) && !['review', 'focus', 'compare', 'products', 'configuration'].includes(view))
        exits.append(cancel);
    if (exits.childElementCount)
        $('left').append(exits);
    if (view === 'photo' && !history.length && !pivotMode)
        $('back').hidden = true;
    document.querySelectorAll('[data-product-preview]').forEach(b => b.onclick = () => { productPreviews.delete(b.dataset.productPreview); for (const key of sceneFailures)
        if (key.startsWith(b.dataset.productPreview + ':beauty:'))
            sceneFailures.delete(key); render(); });
    adaptMobileView();
    document.querySelector('.progress').hidden = view === 'entry';
    if ($('mobile-progress'))
        $('mobile-progress').hidden = view === 'entry';
    if ((pivotMode || view === 'effects') && !document.body.classList.contains('gift-receipt'))
        sharedStageLayout();
    if (mobileGift())
        adaptGiftMobile();
    mountPreviewOnlyNotice(freeBetaMode, view);
    renderGiftContext();
    rememberView();
}
function renderMobileProgress() {
    if (mobileGift())
        return;
    if (pivotMode && ['cart', 'generation', 'acceptance'].includes(view)) {
        const panel = document.createElement('div');
        panel.id = 'mobile-progress';
        panel.className = 'mobile-progress-name mobile-stage-heading';
        panel.textContent = view === 'cart' ? 'Cart · Your gifts' : view === 'acceptance' ? 'Approve Composition' : 'Personalized Review';
        document.querySelector('.progress').after(panel);
        return;
    }
    if (ownedStudio()) {
        const panel = document.createElement('div');
        panel.id = 'mobile-progress';
        panel.className = 'mobile-progress-name';
        panel.textContent = ['Choose Product', 'Product Details', 'Personalized Review', 'Cart', 'Checkout'][stage()];
        document.querySelector('.progress').after(panel);
        return;
    }
    const labels = Array.from(document.querySelectorAll('.progress li'), el => el.textContent || '');
    const paid = !!live?.session && purchased(live.session), restricted = !!live?.session && ['needs_attention', 'refunded', 'refund_requested', 'cancelled'].includes(live.session.order.state);
    const collection = live?.session?.entrance === 'collection';
    const available = pivotMode ? [true, !!session.source, session.effectIds.length === 1, session.effectIds.length === 1 && !!studioState.size, !!selectedGeneration(), session.lines.length > 0] : [!paid && !collection, !!session.source && !paid && !collection, (!!session.batches.length || generationBatch !== null) && !paid && !collection, !!favorite() && !paid, paid || !!favorite() && session.lines.length > 0, paid];
    const completed = [!!session.source, !!session.batches.length, !!favorite(), session.lines.length > 0, paid, !!live?.session?.order.approvedAt];
    const current = stage(), panel = document.createElement('details');
    panel.id = 'mobile-progress';
    panel.innerHTML = '<summary aria-label="Gift progress: ' + esc(labels[current]) + '"><span class="mobile-progress-pips" aria-hidden="true">' + labels.map((_, i) => '<span class="' + (i === current ? 'current' : completed[i] ? 'completed' : '') + '">' + (i + 1) + '</span>').join('') + '</span><span class="mobile-progress-name">' + esc(labels[current]) + ' ▾</span></summary><nav aria-label="Gift steps">' + labels.map((label, i) => { const enabled = !busy && !restricted && available[i], state = i === current ? 'Current' : completed[i] ? (enabled ? 'Completed' : 'Completed · Locked') : enabled ? 'Available' : 'Locked'; return '<button type="button" data-step="' + i + '" ' + (!enabled ? 'disabled' : '') + (i === current ? ' aria-current="step"' : '') + '><span>' + (i + 1) + '. ' + esc(label) + '</span><small>' + state + '</small></button>'; }).join('') + '</nav>';
    document.querySelector('.progress').after(panel);
    panel.onkeydown = e => { if (e.key === 'Escape') {
        panel.open = false;
        panel.querySelector('summary').focus();
    } };
    panel.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { const i = Number(b.dataset.step); if (busy || restricted || !available[i])
        return; panel.open = false; if (pivotMode) {
        if (i === 2)
            studioState.step = 'product';
        go(['photo', 'effects', 'products', 'products', 'generation', 'checkout'][i]);
        return;
    } go(['photo', 'effects', 'review', 'products', paid ? 'payment' : 'checkout', 'compositions'][i]); });
}
function adaptMobileApproval() {
    $('left').hidden = true;
    $('screen').querySelector('.actions')?.remove();
    const body = $('right').querySelector('.context-body'), primaryButton = $('primary');
    if (!body)
        return;
    if (orderReviewExample) {
        if (primaryButton.disabled)
            primaryButton.hidden = true;
        return;
    }
    const nav = $('screen').querySelector('nav'), approval = document.createElement('section');
    approval.className = 'mobile-approval-actions';
    const heading = body.querySelector('h3'), status = heading?.nextElementSibling, correction = body.querySelector('button');
    if (heading)
        approval.append(heading);
    if (status) {
        status.setAttribute('role', 'status');
        approval.append(status);
    }
    if (!primaryButton.disabled)
        approval.append(primaryButton);
    else
        primaryButton.hidden = true;
    if (correction) {
        correction.classList.add('secondary');
        approval.append(correction);
    }
    if (nav)
        nav.before(approval);
    else
        $('screen').append(approval);
    if (session.lines.length < 2)
        nav?.querySelector('#previous-product')?.remove();
    if (!$('order-example')) {
        const review = document.createElement('button');
        review.id = 'order-example';
        review.className = 'secondary';
        review.textContent = 'View Order Review →';
        review.onclick = () => { orderReviewExample = true; render(); };
        if (nav)
            nav.after(review);
        else
            approval.after(review);
    }
    const utility = document.createElement('div');
    utility.className = 'actions review-utilities';
    const fresh = $('new-gift');
    if (fresh)
        utility.append(fresh);
    $('right').append(utility);
}
// Responsive presentation only: never changes purchases, entitlements or approval state.
let mobileFiltersOpen = false, mobileSilo = '', mobileEffectConfirm = false, mobileGalleryScroll = 0;
let mobileActionObserver;
const mobileLayout = matchMedia('(max-width:1000px)');
mobileLayout.addEventListener('change', () => { if (products.length)
    render(); });
function mobileGift() { return mobileLayout.matches && pivotMode && !ownedStudio() && !(live?.session && purchased(live.session)) && !['entry', 'payment', 'complete', 'compositions'].includes(view); }
function giftSeriesLabel(series) { if (series === 'portraits')
    return 'Person'; return document.querySelector('.liten-masthead a[href="/' + series + '"]')?.textContent?.trim() || ''; }
function renderGiftContext() {
    const applicable = !ownedStudio() && !['entry', 'photo', 'effects', 'payment', 'complete'].includes(view) && (pivotMode || !!live?.session);
    const effectId = session.effectIds[0] || live?.session?.generations?.effectId || live?.session?.batches.flatMap(b => b.previews).find(p => p.previewId === live?.session?.artworkPreviewId)?.effectId;
    const effect = registry()?.effects.find(e => e.id === effectId);
    mountGiftProgress(document.getElementById('mobile-progress') || document.querySelector('.progress'), applicable ? { photo: sourceURL, effectImage: effect ? thumb(effect.id) : null, seriesLabel: giftSeriesLabel(session.source?.series || ''), effectLabel: effect?.label } : null);
    if (applicable)
        fitStage();
}
function adaptGiftMobile() {
    if (!mobileGift())
        return;
    document.body.classList.add('gift-mobile');
    const backButton = $('studio-back') || $('back');
    document.getElementById('mobile-progress')?.remove();
    const panel = document.createElement('div');
    panel.id = 'mobile-progress';
    panel.className = 'mobile-gift-heading';
    const label = ['Your Photo', mobileEffectConfirm && view === 'effects' ? 'Confirm Effect' : 'Choose an Effect', 'Choose Your Gift', 'Gift Details', 'Review Your Gift', 'Your Cart'][stage()];
    if (backButton) {
        backButton.hidden = false;
        backButton.textContent = '‹ Back';
        backButton.disabled = busy || craftingImage();
        panel.append(backButton);
        if (view === 'effects' && mobileEffectConfirm)
            backButton.onclick = () => { mobileEffectConfirm = false; render(); $('workspace').scrollTo(0, mobileGalleryScroll); };
    }
    const title = document.createElement('span');
    title.textContent = label;
    panel.append(title);
    const count = document.createElement('small');
    count.textContent = (stage() + 1) + '/6';
    panel.append(count);
    document.querySelector('.progress').after(panel);
    if (view === 'photo') {
        const change = $('change-photo');
        if (change)
            $('screen').append(change);
        $('right').hidden = true;
        if ($('primary'))
            $('primary').textContent = 'Continue';
    }
    if (['effects', 'products', 'configuration'].includes(view))
        $('right').hidden = true;
    if (view === 'cart') {
        const inspection = $('right').querySelector('.cart-inspection');
        if (inspection)
            inspection.remove();
        $('right').hidden = true;
        if ($('primary'))
            $('primary').textContent = 'Proceed to Checkout';
    }
    styleGiftMobile({ view, analyzing: analyzingSource, photoUrl: analyzingSource ? analysisPhotoURL : sourceURL });
    renderGiftContext();
    const action = $('primary') || $('screen').querySelector('[data-product-continue]');
    if (action) {
        document.querySelector('.gift-mobile-action')?.remove();
        const bar = document.createElement('div');
        bar.className = 'mobile-bottom-action gift-mobile-action';
        bar.append(action);
        document.body.append(bar);
    }
}
function renderMobileEffects(all, silos) {
    if (mobileSilo && !silos.some(x => x.id === mobileSilo))
        mobileSilo = '';
    const focused = all.find(e => e.id === effectFocus);
    if (mobileEffectConfirm) {
        $('screen').innerHTML = '<div class="effect-feature-photo">' + effectPhoto(focused.id, focused.label, 'context-image') + '</div><h2>' + esc(focused.label) + '</h2>' + secondary('all-effects', 'Back to all effects');
        $('all-effects').onclick = () => { mobileEffectConfirm = false; render(); $('workspace').scrollTo(0, mobileGalleryScroll); };
        primary('Use This Effect', () => { session.effectIds = [effectFocus]; studioState.step = 'product'; mobileEffectConfirm = false; if (!photoDraft && live?.session?.flow === 'generations')
            void serverAction(() => live.api.chooseEffect(live.id, effectFocus), 'products');
        else
            go('products'); });
    }
    else {
        $('screen').innerHTML = '<select id="mobile-silo" aria-label="Effect silo"><option value="">All Silos</option>' + silos.map(x => '<option value="' + esc(x.id) + '" ' + (mobileSilo === x.id ? 'selected' : '') + '>' + esc(x.label) + '</option>').join('') + '</select><div class="palette effect-library"><div class="grid">' + all.filter(e => !mobileSilo || e.category === mobileSilo).map(e => '<button class="tile" data-effect="' + e.id + '" aria-pressed="' + session.effectIds.includes(e.id) + '">' + effectPhoto(e.id, e.label) + '<span>' + esc(e.label) + '</span></button>').join('') + '</div></div>';
        $('mobile-silo').onchange = e => { mobileSilo = e.target.value; render(); };
        const confirm = () => { mobileGalleryScroll = $('workspace').scrollTop; mobileEffectConfirm = true; render(); window.scrollTo(0, 0); };
        $('screen').querySelectorAll('[data-effect]').forEach(b => b.onclick = () => { effectFocus = b.dataset.effect; session.effectIds = [effectFocus]; confirm(); });
        primary('View Selected Effect', confirm, !session.effectIds.length);
    }
}
function adaptMobileView() {
    document.body.classList.toggle('gift-mobile', mobileGift());
    document.querySelector('.gift-mobile-action')?.remove();
    mobileActionObserver?.disconnect();
    document.getElementById('mobile-progress')?.remove();
    if (!mobileLayout.matches)
        return;
    renderMobileProgress();
    if (view === 'compositions')
        adaptMobileApproval();
    if (view === 'effects' && !document.querySelector('.effect-library')) {
        document.querySelector('[data-silo="all"]')?.remove();
        const filters = $('filters'), details = document.createElement('details'), summary = document.createElement('summary');
        details.open = mobileFiltersOpen;
        details.ontoggle = () => { mobileFiltersOpen = details.open; };
        summary.className = 'mobile-filter-toggle';
        summary.textContent = registry().silos.find(s => s.id === mobileSilo)?.label || 'Browse collections';
        details.append(summary);
        while (filters.firstChild)
            details.append(filters.firstChild);
        filters.append(details);
        const tray = $('right').querySelector('.tray'), palette = $('screen').querySelector('.palette');
        if (tray && palette) {
            const count = tray.previousElementSibling;
            const label = count?.previousElementSibling;
            if (label)
                $('screen').insertBefore(label, palette);
            if (count)
                $('screen').insertBefore(count, palette);
            $('screen').insertBefore(tray, palette);
        }
    }
    // Approval stays in document flow after configuration and status on mobile.
    if (!pivotMode && ['photo', 'effects', 'configuration', 'cart', 'checkout'].includes(view)) {
        const slot = document.createElement('div'), bar = document.createElement('div');
        slot.className = 'mobile-action-slot';
        bar.className = 'mobile-bottom-action';
        if (view === 'configuration') {
            const price = $('right').querySelector('.context-body>p');
            if (price)
                bar.append(price.cloneNode(true));
        }
        if (view === 'effects') {
            const count = document.createElement('p');
            count.className = 'small';
            count.textContent = session.effectIds.length + ' of 6 selected';
            bar.append(count);
        }
        // No authoritative checkout total is available in this isolated fixture.
        bar.append($('primary'));
        slot.append(bar);
        $('right').append(slot);
        slot.style.height = bar.getBoundingClientRect().height + 'px';
        mobileActionObserver = new ResizeObserver(() => { slot.style.height = bar.getBoundingClientRect().height + 'px'; });
        mobileActionObserver.observe(bar);
    }
}
function renderPhoto() {
    rail('Your<br>Photo', '<p>Let’s start with a photo and some details.</p><p>A great photo helps us create art you’ll be proud to give — and one they’ll treasure for years to come.</p>');
    $('right').innerHTML = sourceURL ? '<div class="source-holder">' + photo(sourceURL, 'Your uploaded photograph') + '</div>' + '<p>Photo uploaded.</p>' + (serverMode ? '' : '<p class="small">Sample analysis and artwork only. Your photo is not transformed in this preview.</p>') + secondary('change-photo', 'Change photo') : '<h2>Photo tips</h2><ul class="tips"><li>Use a clear, well-lit photo</li><li>A close-up works best</li><li>Natural lighting looks great</li><li>Avoid heavy filters</li></ul>';
    $('screen').innerHTML = '<input id="photo" type="file" accept="image/jpeg,image/png,image/webp" hidden>' + (sourceURL ? '<h2>Your Photo</h2>' + photo(sourceURL, 'Your uploaded photograph') : '<h2>Upload your photo</h2><div class="upload" id="drop"><div class="upload-icon" aria-hidden="true">↑</div><p>Drag and drop your photo here<br>or</p><button id="choose-photo">Choose a Photo</button><p class="small">JPEG, PNG or WebP · up to ' + (limit / 1000000).toFixed(2) + ' MB</p></div>');
    if (pivotMode) {
        $('left').querySelector('.tagline')?.remove();
        const start = document.createElement('button');
        start.id = 'pivot-start';
        start.textContent = 'Start Over';
        start.onclick = () => { if (sourceURL)
            confirmGiftExit('/gift-wizard.next.html?newGift=1' + (live ? '&resumeSessionId=' + encodeURIComponent(live.id) : ''));
        else
            $('photo').click(); };
        $('left').insertBefore(start, $('back'));
        const backButton = $('back');
        backButton.disabled = busy;
        backButton.textContent = 'Back';
        backButton.onclick = () => { if (history.length)
            back();
        else
            location.assign('/gifts.next.html?newGift=1' + (live ? '&resumeSessionId=' + encodeURIComponent(live.id) : '')); };
        const icon = $('screen').querySelector('.upload-icon');
        if (icon)
            icon.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M29 70H23C10 70 7 52 20 46C17 33 29 23 40 27C48 9 74 15 77 35C96 34 101 61 84 69H72M50 88V41M34 57L50 41L66 57"/></svg>';
        const prompt = $('drop')?.querySelector('p');
        if (prompt)
            prompt.textContent = 'Drag and drop your photo here or';
    }
    if (analyzingSource) {
        $('screen').insertAdjacentHTML('beforeend', '<section class="upload analysis-feedback" role="status"><h2>Analyzing your photo…</h2></section>');
        if ($('drop'))
            $('drop').hidden = true;
    }
    const choose = () => { if (!busy)
        $('photo').click(); };
    if ($('choose-photo'))
        $('choose-photo').onclick = choose;
    if ($('change-photo'))
        $('change-photo').onclick = choose;
    if ($('choose-photo'))
        $('choose-photo').disabled = busy;
    if ($('drop')) {
        const drop = $('drop');
        drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
        drop.ondragleave = () => drop.classList.remove('drag');
        drop.ondrop = e => { e.preventDefault(); drop.classList.remove('drag'); const f = e.dataTransfer?.files[0]; if (f)
            upload(f); };
    }
    $('photo').onchange = e => { const el = e.target, f = el.files?.[0]; el.value = ''; if (f)
        upload(f); };
    if (journeyDemo && !sourceURL) {
        $('screen').insertAdjacentHTML('beforeend', secondary('demo-photo', 'Use Development Photo'));
        $('demo-photo').onclick = () => { sourceURL = thumb(effects()[0].id); go('effects'); };
    }
    primary('Choose Effects', () => go('effects'), session.source?.status !== 'supported');
    if (pivotMode && !sourceURL)
        $('primary').hidden = true;
}
let photoDraft = null;
let photoDraftId = '';
// IndexedDB holds the file across the existing full-page sign-in redirect without
// putting photo bytes in a URL or exceeding sessionStorage's string quota.
function photoDraftStore(action, id, value) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open('liten-gift-photo-drafts', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('drafts');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result, tx = db.transaction('drafts', action === 'get' ? 'readonly' : 'readwrite'), store = tx.objectStore('drafts');
            const request = action === 'get' ? store.get(id) : action === 'put' ? store.put(value, id) : store.delete(id);
            tx.oncomplete = () => { db.close(); resolve(action === 'get' ? request.result : undefined); };
            tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || Error('request_failed')); };
        };
    });
}
async function requestProductPreview() {
    if (busy || productGenerationPending)
        return;
    if (!photoDraft) {
        await craftProduct();
        return;
    }
    const draft = photoDraft, effectId = session.effectIds[0];
    if (!effectId)
        return;
    busy = true;
    view = 'generation';
    render();
    try {
        draft.effectId = effectId;
        draft.studio = structuredClone(studioState);
        draft.finishes = { ...frameDrafts };
        photoDraftId ||= crypto.randomUUID();
        await photoDraftStore('put', photoDraftId, draft);
        const api = live?.api || new GiftBackend((url, init) => fetch(url, init));
        const created = draft.sessionId ? await api.restore(draft.sessionId) : await api.create(draft.b64);
        draft.sessionId = created.sessionId;
        await photoDraftStore('put', photoDraftId, draft);
        live = new LiveGift(api, created.sessionId);
        live.accept(created);
        await syncCatalog();
        applyServer(created);
        restorationComplete = true;
        // Reapply the requested effect through the existing authenticated endpoint.
        const selected = await api.chooseEffect(live.id, effectId);
        live.accept(selected);
        applyServer(selected);
        studioState = draft.studio;
        Object.assign(frameDrafts, draft.finishes);
        const { p, o } = selectedProduct();
        if (!p || !o || !p.available || o.compatible === false)
            throw Error('product_unavailable');
        const u = new URL(location.href);
        for (const key of ['newGift', 'resumeSessionId', 'photoDraft']) {
            u.searchParams.delete(key);
            params.delete(key);
        }
        u.searchParams.set('sessionId', created.sessionId);
        params.set('sessionId', created.sessionId);
        window.history.replaceState(null, '', u);
        await photoDraftStore('delete', photoDraftId);
        photoDraft = null;
        photoDraftId = '';
        busy = false;
        if (generationPackRequired()) {
            view = 'products';
            render();
            return;
        }
        await craftProduct();
    }
    catch (e) {
        busy = false;
        session.effectIds = [effectId];
        studioState = draft.studio;
        Object.assign(frameDrafts, draft.finishes);
        view = 'products';
        render();
        if (e instanceof GiftApiError && e.status === 401) {
            window.LitenAuth.open('/gift-wizard.next.html?newGift=1&photoDraft=' + encodeURIComponent(photoDraftId));
            return;
        }
        if (e instanceof GiftApiError && e.code === 'rate_limited') {
            draft.packRequired = true;
            await photoDraftStore('put', photoDraftId, draft);
            render();
            return;
        }
        error(e instanceof Error ? e.message : 'request_failed');
    }
    finally {
        busy = false;
    }
}
async function restorePhotoDraft() {
    const id = params.get('photoDraft');
    if (!id || params.has('sessionId') || params.has('ownedArtwork'))
        return false;
    const draft = await photoDraftStore('get', id);
    if (!draft)
        return false;
    photoDraft = draft;
    photoDraftId = id;
    sourceURL = URL.createObjectURL(draft.file);
    session = newSession();
    session.source = { status: 'supported', series: draft.series, sourceRef: id, fixture: false };
    session.effectIds = draft.effectId ? [draft.effectId] : [];
    effectFocus = draft.effectId || '';
    if (draft.studio)
        studioState = draft.studio;
    Object.assign(frameDrafts, draft.finishes || {});
    await syncCatalog();
    restorationComplete = true;
    paymentState = 'pending';
    pivotMode = true;
    view = draft.studio ? 'generation' : 'effects';
    busy = !!draft.studio;
    render();
    // A successful sign-in resumes the customer's explicit preview request once.
    const auth = await fetch('/api/v1/auth/me', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    busy = false;
    if (auth?.user && draft.effectId && draft.studio)
        await requestProductPreview();
    else {
        view = draft.studio ? 'products' : 'effects';
        render();
    }
    return true;
}
async function upload(file) {
    if (live?.session && purchased(live.session))
        return;
    if (busy)
        return;
    if (sourceURL && (session.lines.length || session.batches.length) && !confirm('Replacing your photo removes the current artwork and configured gifts. Replace photo?'))
        return;
    busy = true;
    analyzingSource = true;
    render();
    let candidate = '';
    try {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > limit)
            throw Error('Choose a JPEG, PNG or WebP within the size limit.');
        const read = await window.MS_UPLOADER.readFileAsBase64(file);
        candidate = URL.createObjectURL(file);
        const i = new Image();
        i.src = candidate;
        await i.decode();
        analysisPhotoURL = candidate;
        if (mobileGift())
            render();
        if (!read.b64)
            throw Error('This photograph could not be opened.');
        if (fail === 'analysis')
            throw Error('This photograph could not be analyzed. Please try again.');
        if (fail === 'unsupported')
            throw Error('This photograph is not supported. Please choose another.');
        if (serverMode) {
            const response = await fetch('/api/v1/foyer/intake', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image_b64: read.b64 }) });
            const analysis = await response.json();
            if (!response.ok || analysis.status !== 'ok')
                throw Error(analysis.code || analysis.error || 'This photograph could not be analyzed. Please try again.');
            const subject = analysis.routing?.classification?.subjectType;
            const series = subject === 'pet_animal' ? 'pets' : subject === 'person_single' ? 'portraits' : subject === 'person_group' ? 'groups' : null;
            if (!analysis.routing)
                throw Error('This photograph could not be analyzed. Please try again.');
            if (!series)
                throw Error('This photograph is not supported. Please choose another.');
            if (photoDraftId)
                await photoDraftStore('delete', photoDraftId);
            photoDraftId = '';
            photoDraft = { file, b64: read.b64, series, gender: analysis.gender === 'f' ? 'female' : analysis.gender === 'm' ? 'male' : 'unknown' };
            live = null;
            session = newSession();
            session.source = { status: 'supported', series, sourceRef: 'local-photo-' + crypto.randomUUID(), fixture: false };
            await syncCatalog();
            restorationComplete = true;
            if (sourceURL)
                URL.revokeObjectURL(sourceURL);
            sourceURL = candidate;
            candidate = '';
            history = [];
            silo = 'all';
            effectFocus = '';
            busy = false;
            analyzingSource = false;
            view = mobileLayout.matches ? 'photo' : 'effects';
            render();
            return;
        }
        if (sourceURL)
            URL.revokeObjectURL(sourceURL);
        sourceURL = candidate;
        candidate = '';
        session = newSession();
        session.source = { status: 'supported', series: fixtureSeries, sourceRef: 'local-photo-' + crypto.randomUUID(), fixture: true };
        history = [];
        silo = 'all';
        effectFocus = '';
        busy = false;
        analyzingSource = false;
        view = mobileLayout.matches ? 'photo' : 'effects';
        render();
    }
    catch (e) {
        busy = false;
        analyzingSource = false;
        if (e instanceof GiftApiError && e.status === 401) {
            view = 'photo';
            render();
            window.LitenAuth.open('/gift-wizard.next.html' + location.search);
            return;
        }
        render();
        const recovery = e instanceof GiftApiError && e.code === 'rate_limited' ? e.details : null;
        if (recovery?.resumeSessionId && /^[\w-]{1,80}$/.test(recovery.resumeSessionId)) {
            $('right').insertAdjacentHTML('afterbegin', secondary('resume-upload', 'Return to Your Gift'));
            $('resume-upload').onclick = () => location.assign('/gift-wizard.next.html?sessionId=' + encodeURIComponent(recovery.resumeSessionId));
            error('Return to Your Gift');
        }
        else
            error(e instanceof Error ? e.message : 'This photograph could not be opened.');
    }
    finally {
        analysisPhotoURL = '';
        if (candidate)
            URL.revokeObjectURL(candidate);
    }
}
const productPreviews = new Map();
function productPreviewReady(p, o) {
    if (!p.available || o.compatible === false)
        return false;
    if (!live)
        return true;
    const favoriteId = live.session?.artworkPreviewId;
    if (!favoriteId)
        return false;
    const entry = productPreviews.get(configurationPreviewKey(p, o)), v = entry?.value;
    return !!v && !entry?.failed && (v.status === 'ready' || v.status === 'provisional') && Date.parse(v.urlExpiresAt) > Date.now() + 30000 && (v.status !== 'ready' || !v.beautyInput || Date.parse(v.beautyInput.urlExpiresAt) > Date.now() + 30000 && scenePictures.has(beautyCacheKey(configurationPreviewKey(p, o), v)));
}
function cartPreviewsReady() { if (ownedStudio())
    return session.lines.length > 0 && session.lines.every(l => live.session.compositions.some(c => c.lineId === l.id && c.productId === l.productId + ':' + l.size && c.sourceArtworkId === live.session.artworkPreviewId && c.status === 'approved') && !!live.mockups.get(l.id)); if (journeyDemo)
    return session.lines.length > 0 && demoAccepted; if (live?.session?.flow === 'generations')
    return session.lines.every(l => live.session.generations?.items.some(g => g.generationId === l.generationId && g.status === 'ready' && g.accepted)); return session.lines.every(l => { const { product, option } = giftOption(l, products); return productPreviewReady(product, option); }); }
function configurationPreviewKey(p, o) { return live.id + ':' + live.session.artworkPreviewId + ':' + p.id + ':' + o.size + (ownedStudio() ? ':' + (selectedFinish(p, o) || '') : ''); }
function configurationPreview(p, o, artworkReference = false) {
    if (!live?.session?.artworkPreviewId)
        return photo(asset(p.image), p.label, 'gift-feature-image') + '<p class="small">Product photograph. Product-specific artwork will be prepared after payment.</p>';
    const owner = live, favoriteId = owner.session.artworkPreviewId, productId = p.id + ':' + o.size, key = configurationPreviewKey(p, o);
    let entry = productPreviews.get(key);
    if (entry?.value && ['ready', 'provisional'].includes(entry.value.status) && 'urlExpiresAt' in entry.value && (Date.parse(entry.value.urlExpiresAt) <= Date.now() + 30000 || entry.value.status === 'ready' && entry.value.beautyInput && Date.parse(entry.value.beautyInput.urlExpiresAt) <= Date.now() + 30000)) {
        productPreviews.delete(key);
        entry = undefined;
    }
    if (!entry) {
        entry = {};
        productPreviews.set(key, entry);
        void owner.api.productPreview(owner.id, productId, favoriteId, undefined, undefined, ownedStudio() ? selectedFinish(p, o) : undefined).then(value => { if (value.sku !== o.sku && value.status !== 'not_available')
            throw new GiftApiError('invalid_product_preview_response', 0); productPreviews.set(key, { value }); }).catch(e => productPreviews.set(key, { failed: true, unavailable: e instanceof GiftApiError && e.code === 'approved_scene_required' })).finally(() => { if (live === owner && owner.session?.artworkPreviewId === favoriteId && ((['products', 'configuration'].includes(view) && studioState.step === 'review' && studioState.productId === p.id && studioState.size === o.size) || view === 'cart' || view === 'checkout' || ownedStudio() && ['generation', 'acceptance'].includes(view)))
            render(); });
    }
    if (entry.unavailable)
        return '<p role="status">Not currently available</p>';
    if (entry.failed)
        return '<p role="alert">This product preview could not load.</p><button class="secondary" data-product-preview="' + esc(key) + '">Check Again</button>';
    const v = entry.value;
    if (!v)
        return '<p role="status">Preparing product preview…</p>';
    if (v.status === 'ready' && v.beautyInput) {
        const input = v.beautyInput, cacheKey = beautyCacheKey(key, v);
        const failed = () => '<p role="alert">This product preview could not load.</p><button class="secondary" data-product-preview="' + esc(key) + '">Check Again</button>';
        if (p.id !== 'mug' || input.favoriteId !== favoriteId || input.kind !== 'mug_full_wrap_view' || !isMugSingleLayout(input.placement?.layout))
            return failed();
        if (scenePictures.has(cacheKey))
            return photo(scenePictures.get(cacheKey), p.label, 'gift-feature-image');
        if (sceneFailures.has(cacheKey))
            return failed();
        if (!scenePending.has(cacheKey)) {
            scenePending.add(cacheKey);
            void mugSinglePanelPreview(input).then((url) => scenePictures.set(cacheKey, url)).catch(() => sceneFailures.add(cacheKey)).finally(() => { scenePending.delete(cacheKey); if (live === owner && owner.session?.artworkPreviewId === favoriteId && ['products', 'configuration', 'cart', 'checkout'].includes(view))
                render(); });
        }
        return '<p role="status">Preparing product preview…</p>';
    }
    if (v.status === 'ready')
        return photo(v.url, p.label, 'gift-feature-image') + (v.renderer === 'artwork' ? '<p class="small">' + esc(v.disclosure) + '</p>' : '') + (artworkReference ? '' : '<p class="small">Product-specific artwork will be prepared after payment.</p>');
    if (ownedStudio() && v.status === 'provisional')
        return photo(v.url, p.label + ' provisional product preview', 'gift-feature-image') + '<p class="small">Provisional product preview. The neutral surround is not artwork.</p>';
    if (v.status === 'provisional')
        return photo(v.url, p.label + ' provisional product preview', 'gift-feature-image') + (v.renderer === 'artwork' ? '<p class="small">' + esc(v.provisional.disclosure) + '</p>' : '') + '<p class="small">Provisional product preview. The neutral surround is not artwork.</p>' + (artworkReference ? '' : '<p class="small">' + (v.provisional.finalComposition === 'generated' ? 'After payment, a new composition of the same effect will be generated for this product. You will review it before approval.' : v.provisional.finalComposition === 'deterministic' ? 'After payment, your artwork will be extended to fit this product. You will review it before approval.' : 'Product-specific artwork will be prepared after payment.') + '</p>');
    if (v.status === 'adaptation_required')
        return artworkReference && favorite() ? photo(favorite().url, 'Selected artwork') + '<p class="small">Selected artwork</p>' : '<p role="status">Product-specific artwork will be prepared after payment.</p>';
    return '<p role="status">Not currently available</p>';
}
function renderProducts() {
    if (pivotMode) {
        renderPivotProducts();
        return;
    }
    rail('Choose<br>Your Gift', '<p>Bring your art to life in a format that fits your space and style.</p>');
    if (view === 'configuration') {
        studioState = { ...studioState, step: 'review', productId: activeProduct || products.find(p => p.available).id, size, copies };
        view = 'products';
        $('screen').dataset.view = 'products';
    }
    const studioProducts = products.map(p => ({ ...p, image: p.id === 'mug' ? beautyPhoto(p) : familyPhoto({ id: p.id, image: asset(p.image) }), options: p.options }));
    $('right').innerHTML = (favorite() ? '<button type="button" id="shopping-favorite" class="gift-favorite">' + photo(asset(favorite().url), favorite().label, 'gift-favorite-thumb') + '<span>Selected artwork<br>Change Artwork</span></button>' : '') + (session.lines.length ? secondary('view-cart', 'Your gifts (' + session.lines.length + ')') : '');
    if ($('shopping-favorite'))
        $('shopping-favorite').onclick = () => live?.session?.entrance === 'collection' ? location.assign('/collection?from=' + live.session.source.series) : go('review');
    $('back').hidden = true;
    mountStudio($('screen'), {
        products: studioProducts, state: studioState, productContinue: true, navigationHost: $('left'), configurationHost: $('right'),
        previewHtml: (p, o) => configurationPreview(products.find(x => x.id === p.id), o),
        canAdd: (p, o) => productPreviewReady(products.find(x => x.id === p.id), o),
        onChange: s => { studioState = s; activeProduct = s.productId; size = s.size; copies = s.copies; rememberView(); },
        onAdd: (p, o, n) => { try {
            const line = { id: editId || crypto.randomUUID(), productId: p.id, size: o.size, copies: n };
            giftOption(line, products);
            void persistCart([...session.lines.filter(l => l.id !== line.id), line]);
        }
        catch {
            error('Choose a quantity from 1 to 20.');
        } },
        onExit: () => live?.session?.entrance === 'collection' ? location.assign('/collection?from=' + live.session.source.series) : go('review'), busy, addLabel: editId ? 'Update This Gift' : 'Add to Cart'
    });
    if ($('view-cart'))
        $('view-cart').onclick = () => go('cart');
}
function lineMarkup(l, edit = true) { const { product: p, option: o } = giftOption(l, products); return '<div class="cart-line">' + '<div class="cart-thumbnail">' + (live?.session && (purchased(live.session) || ownedStudio()) ? mockup(l) : (journeyDemo || live?.session?.flow === 'generations') ? generationLineImage(l) : live ? configurationPreview(p, o, true) : photo(asset(p.image), p.label)) + '</div><div class="cart-details"><h3>' + esc(p.label) + '</h3><p>' + esc(o.label) + ' · ' + priceHtml(o, l.copies) + '</p><p class="small">' + esc(optionText({ ...o.attributes, ...(l.frameColor ? { color: l.frameColor } : {}) })) + '</p>' + (live && !ownedStudio() && live.session?.flow !== 'generations' && !purchased(live.session) ? '<p class="small">Product-specific artwork will be prepared after payment.</p>' : '') + '<div class="row"><span>Quantity ' + l.copies + '</span>' + (edit ? '<button data-qty="' + l.id + '" data-delta="-1" aria-label="Decrease ' + esc(p.label) + ' quantity" ' + (l.copies === 1 ? 'disabled' : '') + '>−</button><button data-qty="' + l.id + '" data-delta="1" aria-label="Increase ' + esc(p.label) + ' quantity" ' + (l.copies === 20 ? 'disabled' : '') + '>+</button><button data-edit="' + l.id + '">Edit</button><button data-remove="' + l.id + '">Remove</button>' : '') + '</div></div></div>'; }
async function persistCart(lines, acceptedLineId) {
    if (busy)
        return;
    for (const l of lines) {
        const old = session.lines.find(x => x.id === l.id), { product, option } = giftOption(l, products);
        if (!ownedStudio() && live?.session?.flow !== 'generations' && (!old || old.productId !== l.productId || old.size !== l.size || l.copies > old.copies) && !productPreviewReady(product, option)) {
            render();
            return;
        }
    }
    if (!live) {
        session.lines = lines;
        editId = null;
        go('cart');
        return;
    }
    await serverAction(async () => {
        const result = await live.api.setLines(live.id, { lines: lines.map(l => ({ lineId: l.id, productId: l.productId + ':' + l.size, copies: l.copies, ...(l.generationId ? { generationId: l.generationId } : {}), ...(l.frameColor ? { frameColor: l.frameColor } : {}), ...(l.id === acceptedLineId ? { acceptFinish: true } : {}) })) });
        if (result.lines.length !== lines.length || lines.some(l => !result.lines.some(r => r.lineId === l.id && r.productId === l.productId + ':' + l.size && r.copies === l.copies && (!l.frameColor || r.frameColor === l.frameColor) && (!l.generationId || r.generationId === l.generationId))))
            throw new GiftApiError('invalid_cart_response', 0);
        editId = null;
        return result;
    }, 'cart');
}
function cartEffectLabel(line) { return effects().find(e => e.id === live?.session?.generations?.effectId)?.label || favorite()?.label || effects().find(e => e.id === session.effectIds[0])?.label || ''; }
let cartInspectionId = '';
function inspectCartLine(line) {
    if (mobileGift())
        return;
    const previous = $('right').querySelector('[data-cart-controls]');
    if (previous) {
        const row = $('screen').querySelectorAll('.cart-details')[session.lines.findIndex(l => l.id === previous.dataset.cartControls)];
        if (row)
            while (previous.firstChild)
                row.append(previous.firstChild);
    }
    cartInspectionId = line.id;
    const { product: p, option: o } = giftOption(line, products);
    const thumbnail = $('screen').querySelectorAll('.cart-thumbnail')[session.lines.findIndex(l => l.id === line.id)];
    const details = thumbnail?.closest('.cart-line')?.querySelector('.cart-details');
    $('right').innerHTML = '<div class="cart-feature-heading"><h2>' + esc(p.label) + '</h2><span>' + esc(cartEffectLabel(line)) + '</span></div><div class="cart-inspection">' + (thumbnail?.innerHTML || '') + '</div><p>' + esc(o.label) + ' · ' + priceHtml(o, line.copies) + '</p><div data-cart-controls="' + line.id + '"></div>';
    const controls = $('right').querySelector('[data-cart-controls]');
    details?.querySelectorAll(':scope > .small,:scope > .row').forEach(n => controls.append(n));
}
function bindCart() {
    document.querySelectorAll('[id="refresh-mockups"]').forEach(b => b.onclick = async () => { if (busy)
        return; b.disabled = true; try {
        await loadMockups();
    }
    finally {
        render();
    } });
    document.querySelectorAll('.cart-thumbnail').forEach((thumbnail, index) => {
        const line = session.lines[index];
        if (mobileGift() || !line || !thumbnail.querySelector('img'))
            return;
        const { product: p, option: o } = giftOption(line, products);
        thumbnail.setAttribute('role', 'button');
        thumbnail.tabIndex = 0;
        thumbnail.setAttribute('aria-label', p.label + ' · ' + o.label);
        const open = () => inspectCartLine(line);
        thumbnail.onclick = open;
        thumbnail.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
        } };
        if (ownedStudio() && !live.session.compositions.some(c => c.lineId === line.id && c.status === 'approved')) {
            const review = document.createElement('button');
            review.type = 'button';
            review.textContent = freeBetaMode === true ? 'Save My Gift' : 'Approve & Add to Cart';
            review.onclick = () => { editId = line.id; studioState = { ...studioState, productId: line.productId, size: line.size, copies: line.copies }; cartPreview = true; go('generation'); };
            thumbnail.closest('.cart-line')?.querySelector('.cart-details .row')?.append(review);
        }
    });
    document.querySelectorAll('[data-qty]').forEach(b => b.onclick = () => void persistCart(session.lines.map(l => l.id === b.dataset.qty ? { ...l, copies: l.copies + Number(b.dataset.delta) } : l)));
    document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const l = session.lines.find(l => l.id === b.dataset.edit); activeProduct = l.productId; size = l.size; copies = l.copies; editId = l.id; if (l.frameColor)
        frameDrafts[l.productId + ':' + l.size] = l.frameColor; if (pivotMode) {
        studioState = { ...studioState, step: 'size', productId: l.productId, size: l.size, copies: l.copies };
        go('products');
    }
    else
        go('configuration'); });
    document.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => { if (!confirm('Remove this gift from your order?'))
        return; void persistCart(session.lines.filter(l => l.id !== b.dataset.remove)); });
}
/* A returning customer's approved gifts are drawn from the room photographs, which need no server preview. Checkout still waits
   for each line's server preview, so ask for any that this visit has not read yet. */
function hydrateCartPreviews() {
    if (!ownedStudio() || !live?.session)
        return;
    const owner = live;
    for (const l of session.lines) {
        const c = owner.session.compositions.find(c => c.lineId === l.id && c.status === 'approved' && c.compositionId);
        if (!c || owner.mockups.get(l.id))
            continue;
        const key = owner.id + ':' + l.id + ':' + c.compositionId;
        if (['pending', 'failed'].includes(mockupReads.get(key)))
            continue;
        mockupReads.set(key, 'pending');
        void owner.mockup(l.id).then(() => mockupReads.set(key, 'ready'), () => mockupReads.set(key, 'failed')).finally(() => { if (live === owner && view === 'cart')
            render(); });
    }
}
function renderCart() {
    rail('Choose<br>Your Gift', '<p>Bring your art to life in a format that fits your space and style.</p>');
    $('screen').innerHTML = '<h2>Your gifts</h2>' + (session.lines.length ? session.lines.map(l => lineMarkup(l).replace('<h3>', '<h3><span class="cart-effect">' + esc(cartEffectLabel(l)) + '</span>')).join('') : '<p>Choose Your Gift</p>') + secondary('add-another', 'Add Another Gift');
    const cartItems = document.createElement('div');
    cartItems.className = 'cart-items';
    $('screen').querySelectorAll('.cart-line').forEach(line => cartItems.append(line));
    $('add-another').before(cartItems);
    bindCart();
    $('add-another').onclick = () => { editId = null; studioState.step = 'product'; go('products'); };
    $('right').innerHTML = (session.lines.length ? '<div data-order-summary><h2>Order summary</h2><p>Product subtotal<br>' + money(productSubtotal(session, products)) + '</p><p class="small">Shipping and tax calculated before payment.</p></div>' : '');
    primary('Next: Checkout', () => go('checkout'), !session.lines.length || !cartPreviewsReady());
    hydrateCartPreviews();
    const summary = $('right').querySelector('.context-body');
    if (summary) {
        const checkout = $('primary');
        summary.classList.add('cart-summary');
        summary.append(checkout);
        $('screen').append(summary);
    }
    const inspected = session.lines.find(l => l.id === cartInspectionId) || session.lines[0];
    if (inspected)
        inspectCartLine(inspected);
}
// Isolated review adapter for the approved migration-059 screens. No generation API is invented.
const legacyProgress = document.querySelector('.progress').innerHTML;
let pivotRestored = false;
function rememberPivotReview() { if (!pivotRestored)
    return; try {
    sessionStorage.setItem(pivotKey, JSON.stringify({ view, effectIds: session.effectIds, studioState, previewFrameColors, generationFrameColors, ...(journeyDemo ? { demoItems, demoAccepted, lines: session.lines, sourceURL: selectedGeneration()?.url || sourceURL, selectedGenerationId, email: session.email, address: session.address, disclosureAccepted } : {}) }));
}
catch { } }
function setPivotProgress() {
    if (ownedStudio()) {
        document.querySelector('.progress').innerHTML = ['Choose Product', 'Product Details', 'Personalized Review', 'Cart', 'Checkout'].map(x => '<li>' + x + '</li>').join('');
        return;
    }
    document.querySelector('.progress').innerHTML = ['Upload Photo', 'Choose One Effect', 'Choose Gift', 'Gift Details', 'Personalized Review', 'Checkout'].map(x => '<li>' + x + '</li>').join('');
}
function restorePivotReview() {
    setPivotProgress();
    try {
        const saved = JSON.parse(sessionStorage.getItem(pivotKey) || 'null');
        if (!saved)
            return;
        const id = saved.effectIds?.[0];
        session.effectIds = effects().some(e => e.id === id) ? [id] : [];
        effectFocus = session.effectIds[0] || '';
        if (['photo', 'effects', 'products', ...(journeyDemo ? ['generation', 'acceptance', 'cart', 'checkout', 'payment', 'complete'] : [])].includes(saved.view))
            view = saved.view;
        if (journeyDemo) {
            demoItems = Array.isArray(saved.demoItems) ? saved.demoItems : [];
            for (const item of demoItems) {
                if (item.status === 'generating' || item.status === 'pending')
                    item.status = 'failed';
            }
            demoAccepted = saved.demoAccepted === true;
            session.lines = saved.lines || [];
            sourceURL = saved.sourceURL || '';
            selectedGenerationId = saved.selectedGenerationId || '';
            session.email = saved.email || '';
            if (saved.address)
                session.address = saved.address;
            disclosureAccepted = saved.disclosureAccepted === true;
        }
        if (journeyDemo && saved.generationFrameColors)
            for (const [id, color] of Object.entries(saved.generationFrameColors))
                if (typeof color === 'string' && frameFinishes[color])
                    generationFrameColors[id] = color;
        if (journeyDemo && saved.previewFrameColors)
            for (const p of products) {
                const color = saved.previewFrameColors[p.id];
                if (frameColors(p.id).includes(color)) {
                    previewFrameColors[p.id] = color;
                    for (const o of p.options)
                        o.attributes = { ...o.attributes, color };
                }
            }
        if (saved.studioState && products.some(p => p.id === saved.studioState.productId)) {
            const old = saved.studioState;
            studioState = { step: ['product', 'size', 'options', 'review'].includes(old.step) ? old.step : 'product', productId: old.productId, size: typeof old.size === 'string' ? old.size : '', copies: 1, drafts: {} };
            for (const p of products) {
                const draft = old.drafts?.[p.id];
                if (draft && p.options.some(o => o.size === draft.size))
                    studioState.drafts[p.id] = { size: draft.size, copies: 1 };
            }
        }
    }
    catch { }
}
function confirmStageAction(title, message, label, action) {
    const opener = document.activeElement, dialog = document.createElement('dialog');
    dialog.className = 'cancel-gift-dialog';
    dialog.setAttribute('aria-labelledby', 'stage-confirm-title');
    dialog.innerHTML = '<h2 id="stage-confirm-title">' + esc(title) + '</h2><p>' + esc(message) + '</p><div class="actions"><button id="stage-keep">Keep Creating</button><button class="primary" id="stage-confirm">' + esc(label) + '</button></div>';
    document.body.append(dialog);
    dialog.querySelector('#stage-keep').onclick = () => dialog.close();
    dialog.querySelector('#stage-confirm').onclick = () => { dialog.close(); action(); };
    dialog.addEventListener('close', () => { dialog.remove(); opener?.focus(); }, { once: true });
    dialog.showModal();
    dialog.querySelector('#stage-keep').focus();
}
function startOverGift() {
    if (busy || craftingImage())
        return;
    confirmStageAction('Start Over', journeyDemo ? 'Start a new development walkthrough? The current walkthrough progress will be cleared.' : 'Start a new gift? Your saved gift remains available. This does not cancel a paid order.', 'Start Over', () => {
        if (serverMode) {
            rememberView();
            location.assign('/gift-wizard.next.html?newGift=1' + (live ? '&resumeSessionId=' + encodeURIComponent(live.id) : ''));
            return;
        }
        sessionStorage.removeItem(pivotKey);
        session.effectIds = [];
        studioState = { step: 'product', productId: '', size: '', copies: 1, drafts: {} };
        sourceURL = '';
        history = [];
        for (const key of Object.keys(previewFrameColors))
            delete previewFrameColors[key];
        if (journeyDemo)
            for (const p of products)
                if (frameColors(p.id).length)
                    for (const o of p.options)
                        o.attributes = { ...o.attributes, color: 'black' };
        demoItems = [];
        demoAccepted = false;
        session.lines = [];
        go('photo', false);
    });
}
function fitStage() { if (pivotMode || document.body.classList.contains('gift-receipt'))
    $('workspace').style.setProperty('--stage-height', Math.max(360, innerHeight - $('workspace').getBoundingClientRect().top-(document.body.classList.contains('gift-receipt')&&document.querySelector('.lc-footer')?.getBoundingClientRect().height||0)) + 'px'); }
window.addEventListener('resize', fitStage);
function sharedStageLayout() {
    const rail = $('left');
    const disclosure = rail.querySelector('#gift-disclosure');
    if (disclosure)
        $('right').append(disclosure);
    if (view === 'cart') {
        rail.querySelector('h1').textContent = 'Your gifts';
        rail.querySelectorAll(':scope > p').forEach(p => p.remove());
    }
    const oldGuidance = rail.querySelector('.stage-guidance');
    if (oldGuidance) {
        while (oldGuidance.firstChild)
            rail.insertBefore(oldGuidance.firstChild, oldGuidance);
        oldGuidance.remove();
    }
    if (view !== 'photo') {
        rail.querySelector('.eyebrow')?.remove();
        rail.querySelector('.rule')?.remove();
    }
    rail.querySelector('.stage-fixture-note')?.remove();
    if (layoutReview && ['products', 'configuration'].includes(view)) {
        const note = document.createElement('p');
        note.className = 'small stage-fixture-note';
        note.textContent = 'Development walkthrough · sample artwork';
        rail.append(note);
    }
    rail.querySelector('.tagline')?.remove();
    $('new-gift')?.remove();
    let start = $('pivot-start');
    if (!start) {
        start = document.createElement('button');
        start.id = 'pivot-start';
        start.textContent = 'Start Over';
        rail.append(start);
    }
    start.onclick = ownedStudio() ? () => location.assign('/collection?from=' + live.session.source.series) : startOverGift;
    start.textContent = ownedStudio() ? 'Change Artwork' : sourceURL ? 'Change Photo' : 'Start Over';
    start.disabled = busy || craftingImage();
    const nav = document.createElement('div');
    nav.className = 'stage-navigation';
    const backButton = $('studio-back') || $('back');
    if (backButton)
        nav.append(backButton);
    if (!ownedStudio() && sourceURL && !['entry', 'photo', 'effects'].includes(view)) {
        const changeEffect = document.createElement('button');
        changeEffect.id = 'change-effect';
        changeEffect.textContent = 'Change Effect';
        changeEffect.disabled = busy || craftingImage();
        changeEffect.onclick = () => { if (!busy)
            go('effects'); };
        nav.append(changeEffect);
    }
    nav.append(start);
    if (ownedStudio() && session.lines.length && view === 'products') {
        nav.insertAdjacentHTML('beforeend', secondary('view-cart', 'Your gifts (' + session.lines.length + ')'));
        nav.querySelector('#view-cart').onclick = () => { if (!busy)
            go('cart'); };
    }
    rail.querySelectorAll('.stage-navigation').forEach(n => n.remove());
    rail.append(nav);
    const guidance = document.createElement('div');
    guidance.className = 'stage-guidance';
    Array.from(rail.childNodes).filter(n => n !== nav).forEach(n => guidance.append(n));
    rail.insertBefore(guidance, nav);
    nav.hidden = view === 'entry' || view === 'photo' && !sourceURL && !live?.session && !history.length;
    if (nav.hidden && view === 'photo' && params.get('returnTo')) {
        try {
            const target = new URL(params.get('returnTo'), location.origin);
            if (target.origin === location.origin && backButton) {
                nav.hidden = false;
                start.hidden = true;
                backButton.hidden = false;
                backButton.disabled = false;
                backButton.onclick = () => location.assign(target.pathname + target.search + target.hash);
            }
        }
        catch { }
    }
    requestAnimationFrame(fitStage);
}
function pivotRail(title) {
    rail(title, '');
    $('new-gift')?.remove();
    $('left').querySelector('.eyebrow')?.remove();
    $('left').querySelector('.rule')?.remove();
    $('left').querySelector('.tagline')?.remove();
    const start = document.createElement('button');
    start.id = 'pivot-start';
    start.textContent = 'Start Over';
    start.onclick = () => { if (serverMode) {
        rememberView();
        location.assign('/gift-wizard.next.html?newGift=1' + (live ? '&resumeSessionId=' + encodeURIComponent(live.id) : ''));
        return;
    } try {
        sessionStorage.removeItem(pivotKey);
    }
    catch { } session.effectIds = []; studioState = { step: 'product', productId: '', size: '', copies: 1, drafts: {} }; sourceURL = ''; history = []; for (const key of Object.keys(previewFrameColors))
        delete previewFrameColors[key]; if (journeyDemo)
        for (const p of products)
            if (frameColors(p.id).length)
                for (const o of p.options)
                    o.attributes = { ...o.attributes, color: 'black' }; if (journeyDemo) {
        demoItems = [];
        demoAccepted = false;
        session.lines = [];
    } go('photo', false); };
    $('left').insertBefore(start, $('back'));
}
let selectedGenerationId = '';
let productGenerationPending = false, productGenerationTimer;
function matchesSelectedEffect(g) { return !!g.effectId && g.effectId === live?.session?.generations?.effectId; }
function selectedGeneration() { if (journeyDemo)
    return demoItems.find(g => g.generationId === selectedGenerationId) || demoItems.at(-1); if (productGenerationPending)
    return undefined; const items = live?.session?.generations?.items.filter(g => matchesSelectedEffect(g) && g.productId === studioState.productId + ':' + studioState.size && matchesMugComposition(g)); return items?.find(g => g.generationId === selectedGenerationId) || items?.at(-1); }
function craftingImage() { return view === 'generation' && (productGenerationPending || ['pending', 'generating'].includes(selectedGeneration()?.status || '')); }
function generationLineImage(l) { const g = (journeyDemo ? demoItems : live?.session?.generations?.items)?.find(g => g.generationId === l.generationId); return g?.url ? generationPicture(g, l.productId, l.size, l.frameColor) : '<p role="status">This product preview could not load.</p>'; }
function mugOptions() { return productAvailability.get('mug:11oz')?.generation.options || []; }
function selectedMugOption() {
    let choice = null;
    try {
        choice = sessionStorage.getItem('gift-mug-composition:' + live?.id);
    }
    catch { }
    const current = live?.session?.generations?.items.filter(g => g.productId === 'mug:11oz').at(-1);
    return mugOptions().find(o => o.supported && (choice ? o.composition === choice : o.geometryKey === current?.geometryKey)) || mugOptions().find(o => o.supported);
}
function matchesMugComposition(g) { return studioState.productId !== 'mug' || g.geometryKey === selectedMugOption()?.geometryKey; }
function mugConfiguration(p) {
    if (p.id !== 'mug' || live?.session && purchased(live.session) || mugOptions().some(o => o.composition === 'panorama'))
        return '';
    const selected = selectedMugOption();
    return '<div class="sizes" aria-label="Square or Landscape">' + mugOptions().map(o => '<button type="button" data-configuration="mug:' + o.composition + '" aria-pressed="' + (selected === o) + '" ' + (!o.supported ? 'disabled' : '') + '>' + ({ panorama: 'Panorama', square: 'Square', landscape: 'Landscape' }[o.composition]) + '</button>').join('') + '</div>';
}
function productIntentKey() { return 'liten-gift-generation:' + live.id + ':' + live.session.generations.effectId + ':' + studioState.productId + ':' + studioState.size + (studioState.productId === 'mug' ? ':' + selectedMugOption()?.composition : ''); }
async function craftProduct(retry = false) {
    if (ownedStudio() || !live || busy || productGenerationPending || live.session?.flow !== 'generations')
        return;
    if (studioState.productId === 'mug' && !selectedMugOption())
        return;
    if (!retry) {
        const ready = live.session.generations?.items.find(g => matchesSelectedEffect(g) && g.productId === studioState.productId + ':' + studioState.size && g.status === 'ready' && g.url && g.sha256 && matchesMugComposition(g));
        if (ready) {
            selectedGenerationId = ready.generationId;
            go('generation');
            return;
        }
    }
    const owner = live, key = productIntentKey();
    let intent;
    try {
        intent = retry ? crypto.randomUUID() : localStorage.getItem(key) || crypto.randomUUID();
        localStorage.setItem(key, intent);
    }
    catch {
        error('request_failed');
        return;
    }
    productGenerationPending = true;
    busy = true;
    view = 'generation';
    render();
    try {
        const r = await owner.api.generateProduct(owner.id, { productId: studioState.productId + ':' + studioState.size, idempotencyKey: intent, mode: retry ? 'new' : 'reuse_or_generate', ...(studioState.productId === 'mug' ? { composition: selectedMugOption().composition } : {}) });
        if (live !== owner)
            return;
        owner.accept(r.session);
        applyServer(r.session);
        selectedGenerationId = r.generation.generationId;
    }
    catch (e) {
        productGenerationPending = false;
        busy = false;
        render();
        error(e instanceof Error ? e.message : 'request_failed');
        return;
    }
    finally {
        productGenerationPending = false;
        busy = false;
    }
    render();
    scheduleProductGenerationRead();
}
function scheduleProductGenerationRead() { clearTimeout(productGenerationTimer); if (!live || !live.session?.generations?.items.some(g => ['pending', 'generating'].includes(g.status) && g.geometryKey === selectedGeneration()?.geometryKey))
    return; productGenerationTimer = setTimeout(() => void readProductGeneration(), 5000); }
async function readProductGeneration() { const owner = live; if (!owner || productGenerationPending)
    return; try {
    const s = await owner.api.restore(owner.id);
    if (live !== owner)
        return;
    owner.accept(s);
    applyServer(s);
    render();
}
catch (e) {
    error(e instanceof Error ? e.message : 'request_failed');
}
finally {
    scheduleProductGenerationRead();
} }
function versionGroup(g) {
    const versions = live?.session?.generations?.versions;
    return !ownedStudio() && live?.session?.flow === 'generations' && versions?.enabled && g ? versions.groups.find(group => group.geometryKey === g.geometryKey && group.productId === g.productId && group.effectId === g.effectId) : undefined;
}
async function exploreVersions() {
    const owner = live, g = selectedGeneration(), group = versionGroup(g), { p, o } = selectedProduct();
    if (!owner || busy || productGenerationPending || !g || g.status !== 'ready' || !group || group.remaining < 1 || !p || !o)
        return;
    const productId = p.id + ':' + o.size, key = productIntentKey() + ':single-version:' + g.geometryKey;
    productGenerationPending = true;
    busy = true;
    render();
    let failure = '';
    try {
        // Persist each request key BEFORE sending. A retry (including a lost response) replays
        // that same key. A fresh visit never starts work without this explicit button click.
        const requestKey = localStorage.getItem(key) || crypto.randomUUID();
        localStorage.setItem(key, requestKey);
        const result = await owner.api.generateProduct(owner.id, { productId, idempotencyKey: requestKey, mode: 'new', ...(p.id === 'mug' ? { composition: 'panorama' } : {}) });
        if (live !== owner)
            return;
        owner.accept(result.session);
        applyServer(result.session);
        let current = result.session.generations?.items.find(item => item.generationId === result.generation.generationId) || result.generation;
        let polls = 0;
        while (['pending', 'generating'].includes(current.status)) {
            if (++polls > 60)
                throw new GiftApiError('generation_in_progress', 0);
            render();
            await new Promise(resolve => setTimeout(resolve, 3000));
            if (live !== owner)
                return;
            const restored = await owner.api.restore(owner.id);
            if (live !== owner)
                return;
            owner.accept(restored);
            applyServer(restored);
            current = restored.generations?.items.find(item => item.generationId === current.generationId) || current;
        }
        if (current.status !== 'ready')
            throw new GiftApiError('generation_not_ready', 0);
        selectedGenerationId = current.generationId;
        localStorage.removeItem(key);
    }
    catch (e) {
        failure = e instanceof Error ? e.message : 'request_failed';
    }
    finally {
        if (live === owner) {
            busy = false;
            productGenerationPending = false;
            render();
            scheduleProductGenerationRead();
            if (failure)
                error(failure);
        }
    }
}
function selectedProduct() { const p = products.find(p => p.id === studioState.productId); return { p, o: p?.options.find(o => o.size === studioState.size) }; }
function generationPreviewKey(g, p, o, color) { return live.id + ':generation:' + g.generationId + ':' + g.sha256 + ':' + p.id + ':' + o.size + ':' + (color || ''); }
function beautyCacheKey(key, v) { return key + ':beauty:' + v.beauty?.sceneId + ':' + v.beautyInput?.url + ':' + JSON.stringify(v.beautyInput?.placement || null); }
const completedGenerationPictures = new Map();
function generationPreviewReady(g) {
    if (journeyDemo || live && purchased(live.session))
        return true;
    const { p, o } = selectedProduct();
    if (!live || !p || !o)
        return false;
    const key = generationPreviewKey(g, p, o, selectedFinish(p, o));
    if (completedGenerationPictures.has(key))
        return true;
    const v = productPreviews.get(key)?.value;
    if (v?.status !== 'ready' || Date.parse(v.urlExpiresAt) <= Date.now() + 30000)
        return false;
    return !v.beauty?.sceneId || !!v.beautyInput && Date.parse(v.beautyInput.urlExpiresAt) > Date.now() + 30000 && scenePictures.has(beautyCacheKey(key, v));
}
function serverGenerationPicture(g, p, o, color = selectedFinish(p, o)) {
    const owner = live, favoriteId = owner.session?.artworkPreviewId;
    if (!favoriteId)
        return '<p role="status">This product preview could not load.</p>';
    const productId = p.id + ':' + o.size, key = generationPreviewKey(g, p, o, color);
    if (['generation', 'acceptance'].includes(view) && completedGenerationPictures.has(key))
        return completedGenerationPictures.get(key);
    const completed = (markup) => { if (['generation', 'acceptance'].includes(view))
        completedGenerationPictures.set(key, markup); return markup; };
    let entry = productPreviews.get(key);
    if (entry?.value?.status === 'ready' && (Date.parse(entry.value.urlExpiresAt) <= Date.now() + 30000 || entry.value.beautyInput && Date.parse(entry.value.beautyInput.urlExpiresAt) <= Date.now() + 30000)) {
        productPreviews.delete(key);
        entry = undefined;
    }
    if (!entry) {
        entry = {};
        productPreviews.set(key, entry);
        void owner.api.productPreview(owner.id, productId, favoriteId, undefined, g.generationId, color).then(value => {
            if (value.status !== 'not_available' && value.sku !== o.sku)
                throw new GiftApiError('invalid_product_preview_response', 0);
            if (value.status === 'ready' && value.beautyInput && (value.beautyInput.sha256 !== g.sha256 || value.beautyInput.generationId !== g.generationId))
                throw new GiftApiError('invalid_product_preview_response', 0);
            productPreviews.set(key, { value });
        }).catch(() => productPreviews.set(key, { failed: true })).finally(() => { if (live === owner && ['generation', 'acceptance', 'cart', 'checkout', 'complete', 'payment'].includes(view))
            render(); });
    }
    const failed = () => '<p role="alert">This product preview could not load.</p><button class="secondary" data-product-preview="' + esc(key) + '">Check Again</button>';
    if (entry.failed)
        return failed();
    const v = entry.value;
    if (!v)
        return '<p role="status">Preparing product preview…</p>';
    if (v.status !== 'ready')
        return '<p role="status">Not currently available</p>';
    if (v.mugViews && v.beautyInput) {
        return completed(mugReview({ front: v.mugViews.front, back: v.mugViews.back, wrap: v.beautyInput.url, approved: true }));
    }
    if (v.beauty?.sceneId) {
        const source = beautySource(v.beauty), input = v.beautyInput, frame = v.beauty.frame, cacheKey = beautyCacheKey(key, v);
        if (!source || !input || input.kind !== v.beauty.input.kind || Math.abs(input.aspect / (input.width / input.height) - 1) > .005 || frame && (frame.selected !== color || frame.recolor.toColor !== color || frame.recolor.mask !== 'frame-mask.svg' || frame.recolor.folder !== v.beauty.folder || !frame.supported.includes(color)))
            return failed();
        if (scenePictures.has(cacheKey)) {
            const mug = mugPictures.get(cacheKey);
            if (mug && ['generation', 'acceptance'].includes(view))
                return completed(mugReview(mug));
            return completed(photo(scenePictures.get(cacheKey), p.label + ' · ' + o.label + ' · ' + (color || '') + ' · personalized composition', 'gift-feature-image'));
        }
        if (sceneFailures.has(cacheKey))
            return failed();
        if (!scenePending.has(cacheKey)) {
            const picture = p.id === 'mug' && input.kind === 'mug_full_wrap_view' ? (isMugSingleLayout(input.placement?.layout) ? mugSinglePanelPreview(input) : mugBeautyViews(input.url, 1200, input.placement).then(mug => { mugPictures.set(cacheKey, mug); return mug.front; })) : productScene(source, input.url, input.aspect, frame?.selected, 1200);
            scenePending.add(cacheKey);
            void picture.then((url) => scenePictures.set(cacheKey, url)).catch(() => sceneFailures.add(cacheKey)).finally(() => { scenePending.delete(cacheKey); if (live === owner && ['generation', 'acceptance', 'cart', 'checkout', 'complete', 'payment'].includes(view))
                render(); });
        }
        return '<p role="status">Preparing product preview…</p>';
    }
    return completed(photo(v.url, p.label + ' · ' + o.label + ' · personalized composition', 'gift-feature-image') + (v.renderer === 'artwork' ? '<p class="small">' + esc(v.disclosure) + '</p>' : ''));
}
function generationPicture(g, productId = studioState.productId, size = studioState.size, frameColor) {
    const p = products.find(p => p.id === productId), o = p?.options.find(o => o.size === size);
    if (!p || !o || !g.url)
        return '';
    if (live?.session?.flow === 'generations')
        return serverGenerationPicture(g, p, o, frameColor || selectedFinish(p, o));
    const source = live && purchased(live.session) ? productPhotography.get(p.id + ':' + o.size) : beautyPhoto(p, o), key = g.generationId + ':' + p.id + ':' + o.size + ':' + (journeyDemo ? generationFrameColors[g.generationId] || 'black' : '');
    if (scenePictures.has(key))
        return photo(scenePictures.get(key), p.label + ' · ' + o.label + ' · personalized composition', 'gift-feature-image');
    if (source && !scenePending.has(key) && !sceneFailures.has(key)) {
        scenePending.add(key);
        void productScene(source, g.url, o.imageWidthIn / o.imageHeightIn, journeyDemo && frameColors(p.id).length ? generationFrameColors[g.generationId] || 'black' : undefined).then((url) => { scenePictures.set(key, url); }).catch(() => sceneFailures.add(key)).finally(() => { scenePending.delete(key); if (['generation', 'acceptance', 'cart', 'checkout', 'complete', 'payment'].includes(view))
            render(); });
    }
    return photo(g.url, 'Your exact composition', 'gift-feature-image') + '<p class="small" role="status">' + (!source || sceneFailures.has(key) ? 'Product photography is not available for this configuration. Your exact artwork is shown.' : 'Preparing your product photograph…') + '</p>';
}
function mugCompositionText(g) { const c = mugOptions().find(o => o.geometryKey === g?.geometryKey)?.composition; return c ? ({ panorama: 'Panorama', square: 'Square', landscape: 'Landscape' }[c]) : ''; }
function generationDetails() { const { p, o } = selectedProduct(); return '<h2>' + esc(p?.label || 'Your Gift') + '</h2><p>' + (o ? priceHtml(o, studioState.copies) : '') + '</p><p>' + esc([o?.label, p?.id === 'mug' ? mugCompositionText(selectedGeneration()) : ''].filter(Boolean).join(' · ')) + '</p><p>' + esc(optionText({ ...o?.attributes, ...(p && o && selectedFinish(p, o) ? { color: journeyDemo ? generationFrameColors[selectedGeneration()?.generationId || ''] || selectedFinish(p, o) : selectedFinish(p, o) } : {}) })) + '</p><p>' + esc(effects().find(e => e.id === session.effectIds[0])?.label || '') + '</p>'; }
function changeGenerationSelection() { go('effects'); }
function ownedCompositionPicture(l) {
    const c = live?.session?.compositions.find(c => c.lineId === l.id), m = live?.mockups.get(l.id), { product: p, option: o } = giftOption(l, products), beauty = productAvailability.get(p.id + ':' + o.size)?.beauty;
    if (!c?.compositionId || !c.previewUrl || !c.width || !c.height)
        return serverMockup(l);
    const source = beauty?.sceneId ? beautySource(beauty) : null, key = 'owned:' + c.compositionId + ':' + (l.frameColor || '') + ':' + (source || '');
    if (p.id === 'mug') {
        if (m?.mugViews)
            return mugReview({ front: m.mugViews.front, back: m.mugViews.back, wrap: m.url, approved: true });
        if (!m || m.renderer !== 'artwork' || Math.abs(m.width / m.height - 2670 / 1110) > .02)
            return serverMockup(l);
        if (mugPictures.has(key))
            return ['generation', 'acceptance'].includes(view) ? mugReview(mugPictures.get(key)) : photo(mugPictures.get(key).front, p.label, 'gift-feature-image');
        if (!scenePending.has(key) && !sceneFailures.has(key)) {
            scenePending.add(key);
            void mugBeautyViews(m.url).then(pictures => mugPictures.set(key, pictures)).catch(() => sceneFailures.add(key)).finally(() => { scenePending.delete(key); if (ownedStudio())
                render(); });
        }
        return serverMockup(l);
    }
    if (!source)
        return serverMockup(l);
    if (scenePictures.has(key))
        return photo(scenePictures.get(key), p.label + ' · ' + o.label + ' · ' + (l.frameColor || ''), 'gift-feature-image');
    if (!scenePending.has(key) && !sceneFailures.has(key)) {
        scenePending.add(key);
        void productScene(source, c.previewUrl, c.width / c.height, l.frameColor).then(url => scenePictures.set(key, url)).catch(() => sceneFailures.add(key)).finally(() => { scenePending.delete(key); if (ownedStudio())
            render(); });
    }
    if (scenePending.has(key))
        return '<section class="craft-progress" role="status"><div class="craft-gears" aria-hidden="true">⚙<span>⚙</span></div><p>Preparing product preview…</p></section>';
    return serverMockup(l);
}
function ownedProductLine() { return session.lines.find(l => l.id === editId) || session.lines.find(l => l.productId === studioState.productId && l.size === studioState.size); }
let cartPreview = false, savingApproval = false;
async function approveOwnedProduct() {
    const line = ownedProductLine(), c = live?.session?.compositions.find(c => c.lineId === line?.id);
    if (!live || busy || !c?.compositionId || !['ready', 'approved'].includes(c.status))
        return;
    savingApproval = true;
    try {
        await serverAction(() => c.status === 'approved' ? Promise.resolve(live.session) : live.api.approveComposition(live.id, c.compositionId), freeBetaMode === true ? 'generation' : 'cart');
        if (freeBetaMode === true && live.session.compositions.some(x => x.compositionId === c.compositionId && x.status === 'approved')) $('status').textContent = 'Save My Gift ✓';
    }
    finally {
        savingApproval = false;
    }
}
async function prepareOwnedProduct() {
    const { p, o } = selectedProduct();
    if (!live || busy || !p || !o)
        return;
    const finish = selectedFinish(p, o);
    const old = editId ? session.lines.find(l => l.id === editId) : session.lines.find(l => l.productId === p.id && l.size === o.size && (l.frameColor || '') === (finish || '')), id = old?.id || crypto.randomUUID();
    const existing = live.session?.compositions.find(c => c.lineId === id);
    if (old && old.productId === p.id && old.size === o.size && old.copies === studioState.copies && (old.frameColor || '') === (finish || '') && existing?.compositionId && ['ready', 'approved'].includes(existing.status)) {
        editId = id;
        go('generation');
        return;
    }
    view = 'generation';
    await serverAction(async () => {
        const lines = live.session.lines.filter(l => l.lineId !== id).map(l => ({ lineId: l.lineId, productId: l.productId, copies: l.copies, ...(l.frameColor ? { frameColor: l.frameColor } : {}) }));
        lines.push({ lineId: id, productId: p.id + ':' + o.size, copies: studioState.copies, ...(selectedFinish(p, o) ? { frameColor: selectedFinish(p, o) } : {}) });
        const updated = await live.api.setLines(live.id, { lines });
        live.accept(updated);
        applyServer(updated);
        editId = id;
        return live.api.compose(live.id);
    }, 'generation');
}
function renderOwnedProductReview(approval) {
    const { p, o } = selectedProduct();
    if (!p || !o) {
        studioState.step = 'product';
        view = 'products';
        renderPivotProducts();
        return;
    }
    const line = ownedProductLine(), c = live?.session?.compositions.find(c => c.lineId === line?.id), m = line ? live?.mockups.get(line.id) : null;
    pivotRail(approval ? 'Approve<br>Composition' : 'Personalized<br>Review');
    $('screen').innerHTML = busy && !savingApproval ? '<section class="craft-progress" role="status"><div class="craft-gears" aria-hidden="true">⚙<span>⚙</span></div><p>Preparing product preview…</p></section>' : line ? ownedCompositionPicture(line) : configurationPreview(p, o, true);
    $('screen').setAttribute('aria-busy', String(busy));
    $('right').innerHTML = '<h2>' + esc(p.label) + '</h2><p>' + esc(o.label) + ' · ' + priceHtml(o) + '</p><p>' + esc(optionText({ ...o.attributes, ...(selectedFinish(p, o) ? { color: selectedFinish(p, o) } : {}) })) + '</p>';
    const ready = !busy && !$('screen').querySelector('.craft-progress') && !!c?.compositionId && ['ready', 'approved'].includes(c.status) && !!m && Date.parse(m.urlExpiresAt) > Date.now();
    primary(freeBetaMode === true ? 'Save My Gift' : 'Approve &amp; Add to Cart', () => void approveOwnedProduct(), !ready);
    $('right').insertAdjacentHTML('beforeend', secondary('owned-change-product', 'Choose a Product'));
    $('owned-change-product').onclick = () => { cartPreview = false; editId = line && c?.status !== 'approved' ? line.id : null; studioState.step = 'product'; go('products'); };
    if (cartPreview)
        $('back').hidden = false;
    $('back').onclick = () => { if (approval)
        go('generation');
    else if (cartPreview) {
        cartPreview = false;
        go('cart');
    }
    else {
        studioState.step = 'review';
        go('products');
    } };
}
function renderProductGeneration() {
    if (!ownedStudio() && !journeyDemo && !productGenerationPending && !selectedGeneration()) {
        studioState.step = 'size';
        view = 'products';
        renderPivotProducts();
        return;
    }
    if (ownedStudio()) {
        renderOwnedProductReview(false);
        return;
    }
    const g = selectedGeneration(), a = live?.session?.generations?.allowance;
    pivotRail('Your<br>Crafted Images');
    $('screen').innerHTML = g?.url ? generationPicture(g) : '<section class="craft-progress" role="status"><div class="craft-gears" aria-hidden="true">⚙<span>⚙</span></div><h2>' + (g?.status === 'failed' ? 'Crafting did not finish' : 'Crafting Your Image') + '</h2><p>' + (journeyDemo ? 'Development demonstration · no generation request.' : g?.status === 'failed' ? 'Your selections are here. Change Effect or Product to try again.' : 'Your selected effect is being prepared for your gift. This may take a little time.') + '</p></section>';
    $('right').innerHTML = generationDetails();
    primary(freeBetaMode === true ? 'Save My Gift' : 'Approve &amp; Add to Cart', () => void acceptProductGeneration(), !g || g.status !== 'ready' || !g.url || !g.sha256 || !generationPreviewReady(g));
    $('right').insertAdjacentHTML('beforeend', '<div class="actions">' + secondary('change-generation', 'Choose a Different Effect') + '</div>');
    $('change-generation').disabled = busy || craftingImage();
    $('change-generation').onclick = changeGenerationSelection;
    const items = journeyDemo ? demoItems : live?.session?.generations?.items.filter(x => matchesSelectedEffect(x) && x.status === 'ready' && x.productId === g?.productId && x.geometryKey === g?.geometryKey) || [];
    // Prepare restored versions on entry; selecting a prepared version is entirely local.
    if (!journeyDemo)
        for (const item of items)
            generationPicture(item);
    const versions = versionGroup(g);
    if (versions) {
        $('right').insertAdjacentHTML('beforeend', secondary('explore-versions', 'Create Another Version'));
        const button = $('explore-versions');
        button.disabled = versions.remaining < 1 || busy || productGenerationPending || !g || g.status !== 'ready' || !['free', 'paid'].includes(a?.next || '');
        button.onclick = () => void exploreVersions();
        if (versions.remaining < 1)
            $('right').insertAdjacentHTML('beforeend', '<p class="small">Six-version limit reached.</p>');
    }
    if (items.length)
        $('right').insertAdjacentHTML('beforeend', '<section class="saved-compositions"><h3>Saved compositions</h3><div class="composition-history">' + items.filter(x => x.url).map((x, i) => '<button ' + (busy || craftingImage() || !generationPreviewReady(x) ? 'disabled ' : '') + 'data-generation="' + esc(x.generationId) + '" aria-label="View composition ' + (i + 1) + '" aria-pressed="' + (g?.generationId === x.generationId) + '">' + photo(x.selectionUrl || x.url, 'Composition ' + (i + 1)) + '</button>').join('') + '</div></section>');
    document.querySelectorAll('[data-generation]').forEach(b => b.onclick = () => { if (busy || craftingImage())
        return; selectedGenerationId = b.dataset.generation; render(); });
    $('right').insertAdjacentHTML('beforeend', a ? '<p class="small">' + a.freeRemaining + ' / ' + a.freeTotal + ' free generations remaining</p>' : journeyDemo ? '<p class="small">Development demonstration · no generation allowance consumed.</p>' : '');
    $('back').disabled = busy || craftingImage();
    $('back').onclick = () => { if (busy || craftingImage())
        return; studioState.step = 'size'; go('products'); };
}
function renderCompositionAcceptance() {
    if (ownedStudio()) {
        renderOwnedProductReview(true);
        return;
    }
    view = 'generation';
    renderProductGeneration();
}
function demoCraft() {
    const { p, o } = selectedProduct();
    if (!p || !o)
        return;
    const id = 'development-' + crypto.randomUUID();
    selectedGenerationId = id;
    if (frameColors(p.id).length)
        generationFrameColors[id] = previewFrameColors[p.id] || 'black';
    demoItems.push({ generationId: id, productId: p.id + ':' + o.size, status: 'generating', url: null, width: null, height: null, sha256: null, accepted: false });
    go('generation');
    setTimeout(() => { const g = demoItems.find(x => x.generationId === id); g.status = 'ready'; g.url = thumb(session.effectIds[0]); g.width = 1024; g.height = 1024; g.sha256 = 'development-sample-not-production'; if (view === 'generation')
        render(); }, 1200);
}
function renderJourneyComplete() {
    pivotRail('Your<br>Gift');
    $('screen').innerHTML = '<h2>Checkout demonstration complete</h2>' + session.lines.map(l => lineMarkup(l, false)).join('') + '<p role="status">Development demonstration only. No payment, customer approval, order or manufacturing request was submitted.</p>';
    $('right').innerHTML = '<h2>What happens next</h2><p>In the live journey, payment confirmation comes from the payment provider. Manufacturing remains separately controlled.</p>';
    primary('Return to Your Gift', () => go('cart'));
    $('back').disabled = false;
    $('back').onclick = () => go('checkout');
}
async function acceptProductGeneration() {
    const g = selectedGeneration(), { p, o } = selectedProduct();
    if (busy || g?.status !== 'ready' || !g.url || !g.sha256 || !p || !o || !generationPreviewReady(g))
        return;
    if (journeyDemo) {
        g.accepted = true;
        demoAccepted = true;
        const old = session.lines.find(l => l.productId === p.id && l.size === o.size);
        session.lines = [...session.lines.filter(l => l.id !== old?.id), { id: old?.id || crypto.randomUUID(), productId: p.id, size: o.size, copies: studioState.copies, generationId: g.generationId }];
        editId = null;
        go('cart');
        return;
    }
    if (!live)
        return;
    let betaSaved = false;
    const color = selectedFinish(p, o), line = session.lines.find(l => l.id === editId && l.productId === p.id && l.size === o.size);
    await serverAction(async () => { const r = await live.api.addGenerationToCart(live.id, g.generationId, { productId: p.id + ':' + o.size, ...(line ? { lineId: line.id } : {}), copies: studioState.copies, ...(color ? { frameColor: color } : {}) }); editId = null; betaSaved = true; return r.session; }, freeBetaMode === true ? 'generation' : 'cart');
    if (freeBetaMode === true && betaSaved) $('status').textContent = 'Save My Gift ✓';
}
function giftSiloIcon(id) { const aliases = { portrait_collections: 'artists_gallery', crafted_collections: 'made_by_hand', sculpted: 'earth_ore', material_magic: 'light_glass', artists_studio: 'artists_gallery', curiosities: 'fantasy_future', cast_carved: 'earth_ore', by_hand: 'made_by_hand', painted: 'artists_gallery', another_time: 'another_age', make_believe: 'fantasy_future' }; return '<img src="/icons/discovery-filters/' + (aliases[id] || id) + '.png" alt="">'; }
function renderPivotEffects() {
    pivotRail('Choose<br>an Effect');
    const all = effects(), silos = registry().silos.filter(x => all.some(e => e.category === x.id));
    if (!effectFocus || !all.some(e => e.id === effectFocus))
        effectFocus = session.effectIds[0] || all[0]?.id || '';
    if (silo === 'all' || !silos.some(x => x.id === silo))
        silo = silos[0]?.id || '';
    const focused = all.find(e => e.id === effectFocus);
    if (!focused)
        return;
    if (mobileGift()) {
        renderMobileEffects(all, silos);
        return;
    }
    $('filters').innerHTML = '<h2>' + esc((session.source?.series || fixtureSeries) === 'groups' ? 'Groups' : (session.source?.series || fixtureSeries) === 'pets' ? 'Pets' : 'Portraits') + '</h2><div class="gift-icon-nav">' + silos.map(x => '<button class="icon-nav__item" data-silo="' + x.id + '" aria-pressed="' + (silo === x.id) + '">' + giftSiloIcon(x.id) + '<span>' + esc(x.label) + '</span></button>').join('') + '</div>';
    $('screen').innerHTML = '<div class="palette effect-library">' + silos.map(x => '<section id="effect-section-' + x.id + '"><h2>' + esc(x.label) + '</h2><div class="grid">' + all.filter(e => e.category === x.id).map(e => '<button class="tile" data-effect="' + e.id + '" aria-pressed="' + (effectFocus === e.id) + '">' + effectPhoto(e.id, e.label) + '<span>' + esc(e.label) + '</span></button>').join('') + '</div></section>').join('') + '</div>';
    $('right').innerHTML = '<h2>' + esc(focused.label) + '</h2><div class="effect-feature-photo">' + effectPhoto(focused.id, focused.label, 'context-image') + (sourceURL ? photo(sourceURL, 'Source photo', 'effect-source-overlay') : '') + '</div>';
    document.querySelectorAll('[data-silo]').forEach(b => b.onclick = () => { silo = b.dataset.silo; document.querySelectorAll('[data-silo]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.silo === silo))); const section = $('effect-section-' + silo), scroller = window.matchMedia('(max-width: 760px)').matches ? document.querySelector('.effect-library') : document.querySelector('.center'); if (section && scroller)
        scroller.scrollTo({ top: scroller.scrollTop + section.getBoundingClientRect().top - scroller.getBoundingClientRect().top, behavior: 'smooth' }); });
    document.querySelectorAll('[data-effect]').forEach(b => b.onclick = () => { const scroll = $('screen').closest('.center').scrollTop, paletteScroll = $('screen').querySelector('.palette').scrollTop; effectFocus = b.dataset.effect; session.effectIds = [effectFocus]; render(); $('screen').closest('.center').scrollTop = scroll; $('screen').querySelector('.palette').scrollTop = paletteScroll; });
    primary('Choose This Effect', () => { session.effectIds = [effectFocus]; studioState.step = 'product'; if (!photoDraft && live?.session?.flow === 'generations')
        void serverAction(() => live.api.chooseEffect(live.id, effectFocus), 'products');
    else
        go('products'); });
}
// Live choices come only from CC's per-product availability contract.
const previewFrameColors = {}, generationFrameColors = {}, frameDrafts = {};
const acceptedFinishes = new Set();
const finishPictures = new Map(), finishPending = new Set(), finishFailures = new Set();
function finishOptions(p, o) { return journeyDemo || photoDraft ? frameColors(p.id) : productAvailability.get(p.id + ':' + o.size)?.frameColors?.supported || []; }
function selectedFinish(p, o) {
    const colors = finishOptions(p, o);
    if (!colors.length)
        return undefined;
    const data = productAvailability.get(p.id + ':' + o.size)?.frameColors;
    const selected = journeyDemo ? previewFrameColors[p.id] : frameDrafts[p.id + ':' + o.size] || session.lines.find(l => l.productId === p.id && l.size === o.size)?.frameColor || data?.selected;
    return selected && colors.includes(selected) ? selected : data?.default || 'black';
}
function finishIdentity(g) { const { p, o } = selectedProduct(); return p && o ? g.generationId + ':' + g.sha256 + ':' + p.id + ':' + o.size + ':' + (selectedFinish(p, o) || '') : ''; }
function compositionAccepted(g) {
    if (!g?.accepted)
        return false;
    const { p, o } = selectedProduct();
    if (!p || !o)
        return false;
    const color = selectedFinish(p, o);
    if (journeyDemo || !color)
        return true;
    return acceptedFinishes.has(finishIdentity(g)) || session.lines.some(l => l.generationId === g.generationId && l.productId === p.id && l.size === o.size && l.frameColor === color);
}
function frameConfiguration(p, o) {
    if (live?.session && purchased(live.session))
        return '';
    const colors = finishOptions(p, o);
    if (!colors.length)
        return '';
    const selected = selectedFinish(p, o);
    return '<h3>Finish</h3><div class="sizes frame-finishes" aria-label="Finish">' + colors.map((c) => '<button type="button" data-configuration="' + esc(c) + '" aria-pressed="' + (selected === c) + '">' + esc(frameFinishes[c]?.label || c) + '</button>').join('') + '</div>';
}
function beautySource(beauty) {
    if (!beauty?.sceneId || beauty.displayOnly !== true || beauty.productionPrintFile !== false || beauty.sceneId !== 'beauty-' + beauty.folder || !/^([a-z]+_)+[a-z]+$/.test(beauty.folder) && !['mug', 'greeting_card'].includes(beauty.folder))
        return '';
    return '/gift-wizard/beauty-scenes/' + beauty.folder + '/product_beauty_' + beauty.folder + '.jpeg';
}
function detailPhotograph(p, o) {
    if (p.id === 'mug')
        return photo(beautyPhoto(p, o), p.label);
    if (!o)
        return photo(p.image, p.label);
    const url = journeyDemo || photoDraft ? beautyPhoto(p, o) : beautySource(productAvailability.get(p.id + ':' + o.size)?.beauty) || (!productAvailability.get(p.id + ':' + o.size)?.beauty ? productPhotography.get(p.id + ':' + o.size) : ''), color = selectedFinish(p, o);
    if (!url)
        return '<p role="status">Product photography unavailable.</p>';
    if (!color)
        return photo(url, p.label);
    const key = url + '|' + color;
    if (!finishPictures.has(key) && !finishPending.has(key) && !finishFailures.has(key)) {
        finishPending.add(key);
        void framePhotograph(url, color).then(result => { finishPictures.set(key, result); }).catch(() => finishFailures.add(key)).finally(() => { finishPending.delete(key); if (view === 'products' && studioState.step !== 'product')
            render(); });
    }
    if (finishFailures.has(key))
        return '<p role="status">Product photography unavailable.</p>';
    return finishPictures.has(key) ? photo(finishPictures.get(key), p.label + ' · ' + (frameFinishes[color]?.label || color)) : '<p role="status">Preparing product preview…</p>';
}
function generationPackRequired() { return !!photoDraft?.packRequired || live?.session?.flow === 'generations' && live.session.generations?.allowance.next === 'payment_required' && !live.session.generations.items.some(g => matchesSelectedEffect(g) && g.status === 'ready' && g.url && g.sha256 && g.productId === studioState.productId + ':' + studioState.size && matchesMugComposition(g)); }
function packRequired() { return generationPackRequired() || live?.session?.nextBatch.kind === 'payment_required'; }
function renderPivotProducts() {
    pivotRail(studioState.step === 'product' ? 'Choose<br>your Gift' : 'Choose<br>your Size');
    $('right').innerHTML = '';
    $('back').hidden = true;
    const familyOrder = ['fine_art', 'premium', 'framed', 'mug', 'matted', 'canvas', 'framed_canvas', 'card'];
    const choices = [...products].sort((a, b) => familyOrder.indexOf(a.id) - familyOrder.indexOf(b.id)).map(p => ({ ...p, unavailableOptions: unavailableCatalogOptions.get(p.id), image: beautyPhoto({ id: p.id, image: asset(p.image) }), options: p.options.filter(o => ownedStudio() || productAvailability.has(p.id + ':' + o.size) || giftCompositionEligibility(p, o, pivotSubjectCount()).allowed) }));
    mountStudio($('screen'), { products: choices, state: studioState, productContinue: true, singleDetails: mobileGift(), onDrawStart: () => { if (mobileGift()) {
            document.querySelector('.gift-mobile-action')?.remove();
            $('mobile-progress')?.remove();
        } }, onDraw: () => { if (ownedStudio() && studioState.step === 'product' && favorite())
            $('right').innerHTML = photo(asset(favorite().url), favorite().label, 'gift-feature-image'); if (mobileGift())
            requestAnimationFrame(() => { sharedStageLayout(); adaptGiftMobile(); }); }, navigationHost: $('left'), configurationHost: mobileGift() ? undefined : $('right'),
        sizeHeading: mobileGift() ? 'Size' : 'Choose a Size to Continue', requireSizeClick: true, showCatalogAspect: p => p.id !== 'mug', detailsIntroHtml: (p, o) => mobileGift() ? '' : '<h3>Your Product</h3>' + (o.familyNote ? '<div class="product-guidance"><p>' + esc(p.id === 'mug' ? o.familyNote.replace(' with a full image wrap', '') : o.familyNote) + '</p></div>' : ''), detailsHtml: (p, o) => ownedStudio() && favorite() ? photo(asset(favorite().url), favorite().label, 'gift-feature-image') : detailPhotograph(p, o), configurationHtml: (p, o) => mugConfiguration(p) + frameConfiguration(p, o), onConfiguration: color => { if (color.startsWith('mug:')) {
            const composition = color.slice(4);
            if (mugOptions().some(o => o.supported && o.composition === composition)) {
                try {
                    sessionStorage.setItem('gift-mug-composition:' + live?.id, composition);
                }
                catch { }
            }
            return;
        } const { p, o } = selectedProduct(); if (!p || !o || !finishOptions(p, o).includes(color))
            return; if (journeyDemo) {
            previewFrameColors[p.id] = color;
            demoAccepted = false;
            rememberPivotReview();
        }
        else {
            frameDrafts[p.id + ':' + o.size] = color;
            rememberView();
        } o.attributes = { ...o.attributes, color }; }, previewHtml: p => photo(p.image, p.label), canAdd: (p, o) => p.available && o.compatible !== false && (ownedStudio() || journeyDemo || !!photoDraft && session.effectIds.length === 1 || !!live?.session?.generations?.effectId && (['free', 'paid', 'payment_required'].includes(live.session.generations.allowance.next) || live.session.generations.items.some(g => matchesSelectedEffect(g) && g.status === 'ready' && g.productId === p.id + ':' + o.size && matchesMugComposition(g)))), onAdd: () => ownedStudio() ? void prepareOwnedProduct() : journeyDemo ? demoCraft() : generationPackRequired() ? void openPack() : void requestProductPreview(), busy, addLabel: generationPackRequired() ? 'Six More · $2.99' : mobileGift() ? 'Craft My Preview' : 'Show me a Preview of My Art',
        onChange: s => { studioState = s; const { p, o } = selectedProduct(); if (p && o) {
            const color = selectedFinish(p, o);
            if (color)
                o.attributes = { ...o.attributes, color };
        } requestAnimationFrame(() => { sharedStageLayout(); if (mobileGift())
            adaptGiftMobile(); }); if (layoutReview)
            rememberPivotReview();
        else
            rememberView(); $('left').querySelector('h1').innerHTML = s.step === 'product' ? 'Choose<br>your Gift' : 'Choose<br>your Size'; document.body.dataset.pivotStep = s.step; document.querySelectorAll('.progress li').forEach((el, i) => { if (i === stage())
            el.setAttribute('aria-current', 'step');
        else
            el.removeAttribute('aria-current'); }); if (mobileLayout.matches && !mobileGift()) {
            $('mobile-progress')?.remove();
            renderMobileProgress();
        } },
        onExit: () => ownedStudio() ? location.assign('/collection?from=' + live.session.source.series) : go('effects'), utilityHtml: '' });
    document.body.dataset.pivotStep = studioState.step;
}
function renderEffects() {
    if (pivotMode) {
        renderPivotEffects();
        return;
    }
    pivotRail('Choose<br>an Effect');
    const all = effects(), silos = registry().silos.filter(x => all.some(e => e.category === x.id));
    if (silo === 'all' || !silos.some(x => x.id === silo))
        silo = silos[0]?.id || '';
    const availableSilos = registry().silos.filter(s => all.some(e => e.category === s.id));
    if (mobileLayout.matches && !availableSilos.some(s => s.id === mobileSilo))
        mobileSilo = availableSilos[0]?.id || '';
    const activeSilo = mobileLayout.matches ? mobileSilo : silo;
    if (!effectFocus || !all.some(e => e.id === effectFocus))
        effectFocus = all[0].id;
    const focused = all.find(e => e.id === effectFocus);
    $('filters').innerHTML = '<h2>' + esc((session.source?.series || fixtureSeries) === 'groups' ? 'Groups' : (session.source?.series || fixtureSeries) === 'pets' ? 'Pets' : 'Portraits') + '</h2><div class="gift-icon-nav">' + silos.map(x => '<button class="icon-nav__item" data-silo="' + x.id + '" aria-pressed="' + (silo === x.id) + '">' + giftSiloIcon(x.id) + '<span>' + esc(x.label) + '</span></button>').join('') + '</div>';
    $('screen').innerHTML = '<div class="palette effect-library">' + silos.map(x => '<section id="effect-section-' + x.id + '"><h2>' + esc(x.label) + '</h2><div class="grid">' + all.filter(e => e.category === x.id).map(e => '<button class="tile" data-effect="' + e.id + '" aria-pressed="' + (session.effectIds.includes(e.id)) + '">' + effectPhoto(e.id, e.label) + '<span>' + esc(e.label) + '</span></button>').join('') + '</div></section>').join('') + '</div>';
    $('right').innerHTML = effectPhoto(focused.id, focused.label, 'context-image') + '<h2>' + esc(focused.label) + '</h2><p class="small">YOUR PREVIEW COLLECTION</p><p class="small">' + session.effectIds.length + ' of 6 selected' + '</p><div class="tray">' + Array.from({ length: 6 }, (_, i) => { const id = session.effectIds[i], e = all.find(e => e.id === id); return '<div class="tray-slot">' + (e ? effectPhoto(e.id, e.label) + '<button data-remove-effect="' + e.id + '" aria-label="Remove ' + esc(e.label) + '"><span aria-hidden="true">×</span></button>' : '') + '</div>'; }).join('') + '</div><p class="small">Sample artwork only. Your photo is not transformed in this preview.</p>';
    document.querySelectorAll('[data-silo]').forEach(b => b.onclick = () => { silo = b.dataset.silo; document.querySelectorAll('[data-silo]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.silo === silo))); const section = $('effect-section-' + silo), scroller = window.matchMedia('(max-width: 760px)').matches ? document.querySelector('.effect-library') : document.querySelector('.center'); if (section && scroller)
        scroller.scrollTo({ top: scroller.scrollTop + section.getBoundingClientRect().top - scroller.getBoundingClientRect().top, behavior: 'smooth' }); });
    document.querySelectorAll('[data-effect]').forEach(b => b.onclick = () => { effectFocus = b.dataset.effect; const i = session.effectIds.indexOf(effectFocus); if (i >= 0)
        session.effectIds.splice(i, 1);
    else if (session.effectIds.length < 6)
        session.effectIds.push(effectFocus);
    else {
        render();
        error('Choose up to 6 effects.');
        return;
    } render(); document.querySelector('[data-effect="' + effectFocus + '"]')?.focus(); });
    document.querySelectorAll('[data-remove-effect]').forEach(b => b.onclick = () => { session.effectIds = session.effectIds.filter(id => id !== b.dataset.removeEffect); render(); });
    if (session.batches.length) {
        $('right').insertAdjacentHTML('beforeend', secondary('existing-previews', 'Return to My Art'));
        $('existing-previews').onclick = () => go('review');
    }
    $('right').insertAdjacentHTML('beforeend', '<p class="small">No product purchase is required. Additional sets of six: $2.99. Preview access is verified by the server.</p>');
    primary('Craft My Previews', () => { if (layoutReview) {
        session.batches = [fixtures];
        batchIndex = 0;
        artFocus = fixtures[0]?.id || '';
        go('review');
    }
    else
        void generate(); }, !layoutReview || !session.effectIds.length);
}
var MC_MARK_HTML = '<svg class="mc-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g class="mc-mark__turn"><circle cx="50" cy="50" r="38"/><path d="M50 12L50 4.5"/><path d="M69 17.091L72.75 10.596"/><path d="M82.909 31L89.404 27.25"/><path d="M88 50L95.5 50"/><path d="M82.909 69L89.404 72.75"/><path d="M69 82.909L72.75 89.404"/><path d="M50 88L50 95.5"/><path d="M31 82.909L27.25 89.404"/><path d="M17.091 69L10.596 72.75"/><path d="M12 50L4.5 50"/><path d="M17.091 31L10.596 27.25"/><path d="M31 17.091L27.25 10.596"/></g><circle class="mc-mark__inner" cx="50" cy="50" r="27"/><g class="mc-mark__l" transform="translate(50 50) scale(0.018) translate(-924.5 -554.5)"><path d="M172.56,1026.32c59.81,48.06,167.33,108.29,234.49,43.34,7.51-7.31,14.09-15.71,19.67-24.61,14.26-22.72,27.44-46.14,40.28-69.82,83.98-157.75,157.81-319.91,244.49-476.7C801.63,337.72,965.34,47.14,1154.78,4.06c88.2-19.98,141.96,35.8,143.68,122.23,1.12,95.19-39.97,192.18-84.39,273.81-93.21,165.69-234.35,310.02-411.93,383.69-5.71,2.42-21.1,8.7-27.03,11.13-178.31,73.57-367.14,118.04-552.95,166.23-11.79,3.35-23.39,6.86-34.14,10.6-9.16,3.31-17.04,6.06-24.62,10.66-.25.17-.32.22,0-.08.14-.14.41-.4.72-.77,7.93-8.72,8.56-25.97.32-35.04,14.34,10.4,36.07,17.08,55.77,20.74,34.75,6.27,69.19,6.14,105.17,4.33,176.62-12.72,347.97-58.86,523.64-86.29,130.65-20.98,263.65-37.6,396.19-24.79,49.45,5.65,103.1,14.17,152.36,21.46,97.36,15.3,195.97,32.36,291.93,54.87,24.85,5.93,49.69,12.09,74.04,19.77-12.49-2.61-25.05-4.79-37.62-6.84-50.29-8.14-100.85-14.43-151.47-20.13-62.17-7.05-127.74-13.25-190-18.63-43.03-3.55-89.66-7.6-132.88-10.53-31.08-1.82-62.18-1.67-93.37-.24-151.37,7.7-299.78,41.98-447.26,75.18-99.09,22.36-201.57,47.15-301.96,62.43-86.59,12.25-198.26,24.95-278.16-18.32-12.4-6.79-25.28-16.07-33.28-29.59-10.83-17.98-9.36-40.69,2.8-57.12,7.02-10.09,18.48-18.14,28.49-23.56,10.25-5.6,21.37-10.08,31.7-13.92,57.8-20.47,128.2-36.9,187.44-53.11,139.82-37.08,278.41-79.27,411.88-134.93,163.21-65.41,293.58-197.81,380.71-348.59,34.61-61.51,64.82-128.9,75.25-198.55,2.93-23.14,4.66-49.37-4.84-69.61-3.72-7.21-8.08-10.62-16.07-12.07-12.64-2.13-26.56,1.43-38.98,4.9-88.91,27.75-170.29,121.13-227.41,192.8-155.4,200.75-270.39,428.27-400.72,645.65-30.08,49.42-59.98,99.34-95.82,144.97-74.38,87.72-191.88,22.29-259.39-40.51h0Z"/></g></svg>';
// The animation follows server slot status; requesting a batch is not proof it started.
async function generate() {
    if (!session.effectIds.length || !live || busy || generationRequestPending || !live.session || !canCraft(live.session))
        return;
    const owner = live, revision = serverMutation;
    generationBatch = live.session.batches.length + 1;
    generationRequestPending = true;
    generationReadError = '';
    batchIntent ||= { idempotencyKey: crypto.randomUUID(), effectIds: [...session.effectIds] };
    view = 'review';
    render();
    scheduleGenerationRead();
    try {
        const r = await owner.api.startBatch(owner.id, batchIntent);
        if (live === owner && revision === serverMutation && !busy) {
            owner.accept(r.session);
            applyServer(r.session);
        }
        batchIntent = null;
    }
    catch (e) {
        generationReadError = e instanceof Error ? e.message : 'request_failed';
        if (e instanceof GiftApiError && e.status === 400) {
            batchIntent = null;
            generationBatch = null;
            view = 'effects';
        }
        if (e instanceof GiftApiError && e.status === 401) {
            live.clear();
            paymentState = 'auth';
            view = 'payment';
        }
    }
    finally {
        generationRequestPending = false;
        settleGeneration();
        render();
        if (generationReadError)
            error(generationReadError);
        scheduleGenerationRead();
    }
}
function settleGeneration() {
    const b = live?.session?.batches.find(b => b.batchIndex === generationBatch);
    if (b?.complete && b.previews.length === 6 && b.previews.every(p => p.status === 'ready' && p.url)) {
        generationBatch = null;
        batchIntent = null;
        clearTimeout(generationTimer);
        generationReadError = '';
    }
}
function scheduleGenerationRead() {
    clearTimeout(generationTimer);
    const s = live?.session, b = s?.batches.find(b => b.batchIndex === generationBatch);
    if (!generationBatch || !s || b?.generation === 'failed' || b?.generation === 'stalled' || (!generationRequestPending && b && !b.previews.some(p => p.status === 'pending' || p.status === 'generating')))
        return;
    generationTimer = setTimeout(() => void refreshGeneration().then(() => resumeStalledBatches()), 1500);
}
const resumedBatches = new Set();
async function resumeStalledBatches() {
    const owner = live, revision = serverMutation;
    if (!owner?.session || generationRequestPending || busy)
        return;
    for (const b of owner.session.batches) {
        const key = owner.id + ':' + b.batchIndex;
        if (b.generation !== 'stalled' || resumedBatches.has(key))
            continue;
        resumedBatches.add(key);
        generationRequestPending = true;
        try {
            const r = await owner.api.retryBatch(owner.id, b.batchIndex);
            if (live !== owner || revision !== serverMutation || busy)
                return;
            owner.accept(r.session);
            applyServer(r.session);
            generationReadError = '';
        }
        catch (e) {
            if (live !== owner)
                return;
            generationReadError = e instanceof Error ? e.message : 'request_failed';
        }
        finally {
            generationRequestPending = false;
            if (live === owner) {
                settleGeneration();
                render();
                scheduleGenerationRead();
            }
        }
    }
}
async function refreshGeneration() {
    if (!live || !generationBatch)
        return;
    try {
        const owner = live, revision = serverMutation, s = await owner.api.restore(owner.id);
        if (live !== owner || revision !== serverMutation || busy)
            return;
        owner.accept(s);
        applyServer(s);
        generationReadError = '';
        settleGeneration();
        render();
        scheduleGenerationRead();
    }
    catch (e) {
        generationReadError = e instanceof Error ? e.message : 'request_failed';
        clearTimeout(generationTimer);
        if (e instanceof GiftApiError && e.status === 401) {
            live.clear();
            paymentState = 'auth';
            view = 'payment';
        }
        render();
        error(generationReadError);
        if (!(e instanceof GiftApiError && e.status === 401))
            scheduleGenerationRead();
    }
}
function renderGeneration() {
    rail('Create Art', '');
    const b = live?.session?.batches.find(b => b.batchIndex === generationBatch);
    const heading = b?.previews.some(p => p.status === 'ready' && p.url) ? 'Choose One Artwork' : b?.previews.some(p => p.status === 'generating') ? 'Creating Your Previews' : 'Waiting to start…';
    $('screen').innerHTML = '<h2>' + heading + '</h2><div class="grid">' + Array.from({ length: 6 }, (_, i) => {
        const p = b?.previews.find(p => p.slot === i + 1), label = p ? effects().find(e => e.id === p.effectId)?.label || p.effectId : '';
        if (p?.status === 'ready' && p.url)
            return '<button class="tile" data-art="' + p.previewId + '" aria-pressed="' + (session.favoriteId === p.previewId) + '">' + photo(p.url, label + ' watermarked artwork') + '<span>' + esc(label) + '</span></button>';
        const working = p?.status === 'generating' && (!b?.generation || b.generation === 'running'), failed = p?.status === 'failed' || b?.generation === 'failed';
        return '<div class="tile card ' + (working ? 'is-crafting' : failed ? 'is-failed' : '') + '"><div class="card__art">' + (working ? MC_MARK_HTML : '') + '</div><span role="status">' + (working ? 'Crafting…' : failed ? 'Didn’t finish' : '') + '</span></div>';
    }).join('') + '</div>';
    $('right').innerHTML = (favorite() ? '<h2>' + esc(favorite().label) + '</h2>' : '') + (generationReadError ? '<p role="alert">' + esc(generationReadError) + '</p>' : '');
    if (b?.generation === 'stalled' || (b?.generation !== 'failed' && b?.previews.some(p => p.status === 'failed' && p.retryable) && !b.previews.some(p => p.status === 'pending' || p.status === 'generating'))) {
        $('right').insertAdjacentHTML('beforeend', secondary('retry-generation', 'Try again'));
        $('retry-generation').onclick = async () => { if (generationRequestPending || !live)
            return; generationRequestPending = true; try {
            const r = await live.api.retryBatch(live.id, b.batchIndex);
            live.accept(r.session);
            applyServer(r.session);
            generationReadError = '';
        }
        catch (e) {
            generationReadError = e instanceof Error ? e.message : 'request_failed';
        }
        finally {
            generationRequestPending = false;
            settleGeneration();
            render();
            scheduleGenerationRead();
        } };
    }
    document.querySelectorAll('[data-art]').forEach(b => b.onclick = () => void selectPreview(b.dataset.art));
    primary('Choose Your Gift', () => go('products'), !favorite());
    $('primary').hidden = !favorite();
}
async function selectPreview(id) {
    if (busy || !session.batches.flat().some(p => p.id === id))
        return;
    if (live?.session?.artworkPreviewId !== id && live?.session?.compositions.some(c => c.status === 'approved') && !confirm('Changing the artwork requires reviewing your product compositions again. Change artwork?'))
        return;
    artFocus = id;
    if (!live) {
        shoppingFavoriteId = id;
        session.favoriteId = id;
        go('focus');
        return;
    }
    if (live.session?.artworkPreviewId === id) {
        go('focus');
        return;
    }
    await serverAction(async () => { const result = await live.api.selectArtwork(live.id, { previewId: id }); if (result.artworkPreviewId !== id)
        throw new GiftApiError('artwork_selection_not_confirmed', 0); return result; }, 'focus');
}
function renderArt() {
    if (view === 'review' && generationBatch) {
        renderGeneration();
        return;
    }
    rail('Choose Your Artwork', '');
    const art = currentArt(), batch = session.batches[batchIndex];
    if (!compareId || !batch.some(p => p.id === compareId) || compareId === art.id)
        compareId = (batch.find(p => p.id !== art.id) || art).id;
    if (view === 'review')
        $('screen').innerHTML = '<div class="grid artwork-gallery">' + batch.map(p => '<button class="tile" data-art="' + p.id + '" aria-pressed="' + ((shoppingFavoriteId || session.favoriteId) === p.id) + '">' + photo(asset(p.url), p.label + ' watermarked artwork') + '<span>' + esc(p.label) + '</span></button>').join('') + '</div>';
    else if (view === 'focus')
        $('screen').innerHTML = photo(asset(art.url), art.label + ' watermarked artwork') + '<div class="row">' + secondary('prev-art', '← Previous') + secondary('next-art', 'Next →') + '</div>';
    else
        $('screen').innerHTML = '<h2>Compare Artwork</h2><div class="compare">' + [art, batch.find(p => p.id === compareId)].map(p => '<button class="tile" data-art="' + p.id + '" aria-pressed="' + (p.id === art.id) + '">' + photo(asset(p.url), p.label + ' watermarked artwork') + '<span>' + esc(p.label) + '</span></button>').join('') + '</div><label class="field"><span>Compare with</span><select id="compare-choice">' + batch.filter(p => p.id !== art.id).map(p => '<option value="' + p.id + '" ' + (p.id === compareId ? 'selected' : '') + '>' + esc(p.label) + '</option>').join('') + '</select></label>';
    $('right').innerHTML = '<h2>' + esc(art.label) + '</h2>' + '<p class="small">Sample artwork shown. Your photo is not transformed in this preview.</p><div class="actions">' + secondary('gallery', 'Return to gallery') + secondary('compare', 'Compare Artwork') + secondary('chooser', 'Adjust my selections') + (layoutName !== 'gallery-second' ? secondary('another-batch', 'Create My Second Six Previews') : secondary('more', 'Six More · $2.99')) + '</div>';
    document.querySelectorAll('[data-art]').forEach(b => b.onclick = () => void selectPreview(b.dataset.art));
    if ($('prev-art')) {
        const cycle = (n) => { const i = batch.findIndex(p => p.id === artFocus); void selectPreview(batch[(i + n + batch.length) % batch.length].id); };
        $('prev-art').onclick = () => cycle(-1);
        $('next-art').onclick = () => cycle(1);
    }
    if ($('compare-choice'))
        $('compare-choice').onchange = e => { compareId = e.target.value; render(); };
    if (session.batches.length > 1) {
        $('screen').insertAdjacentHTML('beforeend', '<nav class="sizes" aria-label="Your Six Previews">' + session.batches.map((_, i) => '<button data-batch="' + i + '" aria-pressed="' + (i === batchIndex) + '">' + (i + 1) + '</button>').join('') + '</nav>');
        document.querySelectorAll('[data-batch]').forEach(b => b.onclick = () => { batchIndex = Number(b.dataset.batch); artFocus = session.batches[batchIndex].find(p => p.id === session.favoriteId)?.id || session.batches[batchIndex][0].id; go('review'); });
    }
    $('gallery').onclick = () => go('review');
    $('compare').onclick = () => go('compare');
    $('chooser').onclick = () => go('effects');
    if ($('another-batch'))
        $('another-batch').onclick = () => go('effects');
    if ($('more'))
        $('more').onclick = () => go('more');
    primary(live?.session && purchased(live.session) ? 'Use This Artwork' : 'Choose Your Gift', () => { if (!live) {
        go('products');
        return;
    } if (live.session && !purchased(live.session)) {
        go('products');
        return;
    } if (live) {
        if (live.session?.artworkPreviewId === art.id && live.session.lines.every(l => live.session.compositions.some(c => c.lineId === l.lineId && c.productId === l.productId && c.sourceArtworkId === art.id && c.compositionId && ['ready', 'approved'].includes(c.status)))) {
            go('compositions');
            return;
        }
        if (live.session?.artworkPreviewId !== art.id && live.session?.compositions.some(c => c.status === 'approved') && !confirm('Changing the artwork requires reviewing your product compositions again. Change artwork?'))
            return;
        void serverAction(async () => { const selected = live.session?.artworkPreviewId === art.id ? live.session : await live.api.selectArtwork(live.id, { previewId: art.id }); live.accept(selected); applyServer(selected); view = 'compositions'; return composePurchasedArtwork(); }, 'compositions');
        return;
    } if (session.favoriteId && session.favoriteId !== art.id && session.compositions.some(c => c.approved) && !confirm('Changing the artwork requires reviewing your product compositions again. Change artwork?'))
        return; if (session.favoriteId !== art.id)
        session.compositions = []; session.favoriteId = art.id; prepareCompositions(); }, !favorite());
}
function renderMore() {
    rail('Create Art', '<p>Six more possibilities for your gift.</p>');
    $('screen').innerHTML = '<h2>Six More · $2.99</h2><p>Your current artwork stays here.</p>';
    $('right').innerHTML = '<p>Payments are not available in this preview. You have not been charged.</p>';
    // Paid preview packs remain blocked; no purchase event or entitlement mutation.
    primary('Return to My Art', () => go('review'));
}
function mockup(l) { if (ownedStudio())
    return ownedCompositionPicture(l); if (live)
    return serverMockup(l); const { product: p } = giftOption(l, products); return photo(asset(p.image), p.label); }
async function prepareCompositions() { go('compositions'); }
let productReviewIndex = 0, orderReviewExample = false;
function renderCompositions() {
    rail('Review<br>Your Gifts', '<p>Review the artwork for each product before final approval.</p>');
    const state = layoutName === 'approval-loading' ? 'loading' : layoutName === 'approval-failed' ? 'failed' : 'ready';
    const samples = live?.session && purchased(live.session) ? session.lines : layoutReview ? session.lines.filter(l => ['framed', 'canvas'].includes(l.productId)) : [];
    const template = (l) => l.productId === 'framed' ? 'classic-framed' : 'gallery-canvas';
    const exampleNote = live ? '' : '<p class="small">LAYOUT REVIEW — example mockups only. No purchased products or artwork approvals have been verified.</p>';
    if (!samples.length) {
        $('screen').innerHTML = '<h2>Product artwork review</h2><p>Purchased product compositions are not available.</p>';
        $('right').innerHTML = '';
        primary('Approve My Gifts', () => { }, true);
        return;
    }
    if (orderReviewExample) {
        $('screen').innerHTML = '<h2>Review your gifts together</h2>' + exampleNote + samples.map(l => { const { product: p, option: o } = giftOption(l, products); return '<div class="cart-line"><div class="cart-thumbnail">' + (live ? serverMockup(l) : catalogPhoto(p, '')) + '</div><div class="cart-details"><h3>' + esc(p.label) + '</h3><p>' + esc(o.label) + ' · Quantity ' + l.copies + '</p><p class="small">Approval awaiting server verification</p></div></div>'; }).join('');
        $('right').innerHTML = '<h2>Final artwork approval</h2><p>Once every product is individually approved, review your gifts together before production.</p><p class="small">This is a layout example. All required approvals must be confirmed by the server before this action is available.</p>' + secondary('review-products', 'Review individual gifts');
        $('review-products').onclick = () => { orderReviewExample = false; render(); };
        primary('Approve My Gifts', () => { }, true);
        return;
    }
    productReviewIndex = Math.min(productReviewIndex, samples.length - 1);
    const l = samples[productReviewIndex], { product: p, option: o } = giftOption(l, products);
    $('screen').innerHTML = '<p class="small" role="status">Gift ' + (productReviewIndex + 1) + ' of ' + samples.length + '</p><h2>' + esc(p.label) + '</h2>' + exampleNote + (state === 'loading' ? '<p role="status">Preparing product preview…</p>' : state === 'failed' ? '<p role="alert">This product preview could not load.</p>' + secondary('retry-composition', 'Try again') : (live ? serverMockup(l) : catalogPhoto(p, '')));
    $('right').innerHTML = '<h2>Your selection</h2><p>' + esc(p.label) + '</p><p>' + esc(o.label) + ' · Quantity ' + l.copies + '</p><p class="small">' + esc(optionText(o.attributes || {})) + '</p><h3>Artwork approval</h3><p>Awaiting server verification</p><button disabled>Request a correction</button><p class="small">Correction availability and approval require the purchased product response.</p>';
    $('screen').insertAdjacentHTML('beforeend', '<nav class="sizes" aria-label="Gift review navigation"><button id="previous-product" style="color:var(--forest);border-color:var(--gold)" ' + (productReviewIndex ? '' : 'disabled') + '>← Previous Gift</button>' + (productReviewIndex < samples.length - 1 ? '<button id="next-product" style="color:var(--forest);border-color:var(--gold)">Next Gift →</button>' : '<button id="order-example" style="color:var(--forest);border-color:var(--gold)">View Order Review →</button>') + '</nav>');
    if ($('previous-product'))
        $('previous-product').onclick = () => { productReviewIndex--; render(); if (mobileLayout.matches) {
            $('workspace').focus({ preventScroll: true });
            window.scrollTo(0, 0);
        }
        else
            $('next-product')?.focus(); };
    if ($('next-product'))
        $('next-product').onclick = () => { productReviewIndex++; render(); if (mobileLayout.matches) {
            $('workspace').focus({ preventScroll: true });
            window.scrollTo(0, 0);
        }
        else
            ($('next-product') || $('order-example'))?.focus(); };
    if ($('order-example'))
        $('order-example').onclick = () => { orderReviewExample = true; render(); };
    if ($('retry-composition'))
        $('retry-composition').onclick = () => error('Product preview recovery requires the authorized composition service. Your selections are unchanged.');
    primary('Approve This Product', () => { }, true);
}
function renderCheckout() {
    rail('Checkout', '<p>Where should we send your gifts?</p>');
    $('screen').innerHTML = '<h2>Delivery information</h2><div class="sizes"><button id="ship-self" aria-pressed="' + (session.shipTo === 'self') + '">Ship to Me</button><button id="ship-recipient" aria-pressed="' + (session.shipTo === 'recipient') + '">Ship to Recipient</button></div><div class="address">' + field('email', 'Email', session.email, 'type="email" autocomplete="email"') + field('name', 'Full Name', session.address.name, 'autocomplete="shipping name"') + field('line1', 'Street Address', session.address.line1, 'autocomplete="shipping address-line1"') + field('line2', 'Apartment / Suite (optional)', session.address.line2, 'autocomplete="shipping address-line2"') + field('city', 'City', session.address.city, 'autocomplete="shipping address-level2"') + field('state', 'State', session.address.state, 'autocomplete="shipping address-level1"') + field('postcode', 'ZIP Code', session.address.postcode, 'autocomplete="shipping postal-code"') + field('countryCode', 'Country', session.address.countryCode, 'autocomplete="shipping country" maxlength="2"') + '</div>';
    // Placeholders are visual labels; the wrapping label remains the accessible name.
    document.querySelectorAll('#screen .address input').forEach(input => { input.placeholder = input.closest('label').querySelector('span').textContent; if (input.id !== 'line2' && input.id !== 'state')
        input.required = true; });
    $('countryCode').setAttribute('aria-description', 'Two-letter country code');
    $('right').innerHTML = '<div data-order-summary><h2>Order summary</h2>' + session.lines.map(l => { const { product: p, option: o } = giftOption(l, products); return '<div class="summary-item"><div>' + (ownedStudio() ? ownedCompositionPicture(l) : (journeyDemo || live?.session?.flow === 'generations') ? generationLineImage(l) : live ? configurationPreview(p, o, true) : photo(asset(p.image), p.label)) + '</div><div><h3>' + esc(p.label) + '</h3><p>' + esc(o.label) + ' · Quantity ' + l.copies + '<br><span data-checkout-line="' + l.id + '">' + priceHtml(o, l.copies) + '</span>' + '</p></div></div>'; }).join('') + '<dl><dt>Products</dt><dd>' + money(productSubtotal(session, products)) + '</dd><dt>Shipping</dt><dd>Shown at payment</dd><dt>Total</dt><dd>Shown at payment</dd></dl></div>' + secondary('edit-gifts', 'Edit gifts');
    for (const key of ['email', ...Object.keys(session.address)])
        $(key).oninput = e => { const v = e.target.value; if (key === 'email')
            session.email = v;
        else
            session.address[key] = key === 'countryCode' ? v.toUpperCase() : v; $('primary').disabled = serverMode ? !checkoutReady() : !deliveryValid(session) || !disclosureAccepted; if (journeyDemo)
            rememberPivotReview(); };
    $('ship-self').onclick = () => { session.shipTo = 'self'; render(); };
    $('ship-recipient').onclick = () => { session.shipTo = 'recipient'; render(); };
    $('edit-gifts').onclick = () => go('cart');
    // The exact server disclosure is displayed; acceptance stays beneath delivery.
    $('screen').insertAdjacentHTML('beforeend', '<section id="gift-disclosure"><h3>Your gift, made just for you</h3>' + disclosure.text.split('\n\n').map(p => '<p>' + esc(p) + '</p>').join('') + '<label class="radio"><input id="disclosure" type="checkbox" ' + (disclosureAccepted ? 'checked' : '') + '><span>' + (pivotMode ? 'I have reviewed my composition and delivery details.' : 'I understand that product-specific compositions are prepared after payment and that I must approve them before production.') + '</span></label></section>');
    // Keep the explanation intact in the left rail and acceptance beneath delivery.
    const explanation = $('gift-disclosure'), acceptance = $('disclosure').closest('label');
    $('screen').append(acceptance);
    $('filters').before(explanation);
    $('disclosure').setAttribute('required', '');
    $('disclosure').setAttribute('aria-describedby', 'gift-disclosure');
    $('disclosure').onchange = e => { disclosureAccepted = e.target.checked; $('primary').disabled = serverMode ? !checkoutReady() : !deliveryValid(session) || !disclosureAccepted; if (journeyDemo)
        rememberPivotReview(); };
    primary(journeyDemo ? 'Preview Payment' : 'Continue to Payment', () => { paymentState = 'blocked'; go('payment'); }, !deliveryValid(session) || !disclosureAccepted || !session.lines.length);
}
const layoutViews = ['photo', 'products', 'configuration', 'cart', 'checkout', 'payment-loading', 'payment-pending', 'payment-failed', 'payment-verified', 'auth', 'restoring', 'restore-failed', 'effects', 'gallery', 'gallery-second', 'approval', 'approval-second', 'approval-final', 'approval-loading', 'approval-failed'];
const layoutName = params.get('layoutReview') || '';
const layoutReview = layoutViews.some(v => v === layoutName);
const journeyDemo = layoutReview && params.get('journey') === '1';
let demoItems = [], demoAccepted = false;
const scenePictures = new Map();
const mugPictures = new Map();
const scenePending = new Set();
const sceneFailures = new Set();
let pivotMode = layoutReview ? params.get('pivot') === '1' : params.get('fixture') !== '1';
function pivotSubjectCount() { return layoutReview ? Number(params.get('subjects') || '1') : live?.session?.source.series === 'groups' ? live.session.source.peopleCount || 0 : 1; }
const pivotKey = 'gift-pivot-review:' + fixtureSeries + ':' + params.get('subjects') + (journeyDemo ? ':journey' : '');
let disclosureAccepted = false, paymentState = 'blocked';
const restoration = new RequestSlot();
const serverMode = !layoutReview && params.get('fixture') !== '1';
// Navigation hints only; authentication and all artwork/payment data are restored from the server.
const resumeKey = 'liten-gift-resume';
function readResume() { try {
    return JSON.parse(sessionStorage.getItem(resumeKey) || 'null');
}
catch {
    return null;
} }
let compositionRequestPending = false;
let compositionTimer;
let compositionReadPending = false;
const compositionStarts = new Set();
let compositionResume = null;
let restorationComplete = false;
function rememberView() {
    if (!serverMode || !restorationComplete || !live?.session)
        return;
    if (activeProduct && Number.isInteger(copies) && copies >= 1 && copies <= 20)
        productDrafts[activeProduct] = { size, copies };
    try {
        sessionStorage.setItem(resumeKey, JSON.stringify({ sessionId: live.id, view, studioState, productDrafts, frameDrafts, effectIds: session.effectIds, recipient: session.recipient, silo, mobileSilo, artFocus, batchIndex, featuredProduct, productReviewIndex, history, generationBatch, batchIntent, activeProduct, size, copies, editId }));
    }
    catch { }
}
function restoreView(s) {
    const savedResume = readResume(), hint = savedResume?.sessionId === s.sessionId ? savedResume : null;
    restorationComplete = true;
    const u = new URL(location.href);
    u.searchParams.set('sessionId', s.sessionId);
    window.history.replaceState(null, '', u);
    const incomplete = s.batches.find(b => !b.complete);
    generationBatch = incomplete?.batchIndex ?? null;
    if (generationBatch) {
        view = 'review';
        if (hint?.batchIntent && typeof hint.batchIntent.idempotencyKey === 'string' && Array.isArray(hint.batchIntent.effectIds))
            batchIntent = hint.batchIntent;
        scheduleGenerationRead();
    }
    if (s.order.state === 'approved') {
        view=s.flow==='generations'||s.entrance==='collection'?'payment':'compositions';
        orderReviewExample = true;
        return;
    }
    if (s.entrance === 'collection' && !purchased(s))
        view = 'products';
    if (s.flow === 'generations' && !purchased(s)) {
        const latest = s.generations?.items.filter(g => g.effectId === s.generations?.effectId).at(-1);
        if (latest) {
            selectedGenerationId = latest.generationId;
            const split = latest.productId.lastIndexOf(':');
            studioState.productId = latest.productId.slice(0, split);
            studioState.size = latest.productId.slice(split + 1);
            studioState.step = 'review';
            view = 'generation';
            scheduleProductGenerationRead();
        }
        else if (s.generations?.effectId)
            view = 'products';
    }
    if (hint?.frameDrafts && !purchased(s))
        for (const [id, color] of Object.entries(hint.frameDrafts)) {
            if (typeof color === 'string' && productAvailability.get(id)?.frameColors?.supported.includes(color))
                frameDrafts[id] = color;
        }
    if (!hint)
        return;
    session.effectIds = s.flow === 'generations' ? session.effectIds : Array.isArray(hint.effectIds) ? hint.effectIds.filter((id) => typeof id === 'string' && effects().some(e => e.id === id) && !s.usedEffectIds.includes(id)).slice(0, 6) : [];
    if (recipientOptions.includes(hint.recipient))
        session.recipient = hint.recipient;
    if (registry().silos.some(x => x.id === hint.silo))
        silo = hint.silo;
    if (registry().silos.some(x => x.id === hint.mobileSilo))
        mobileSilo = hint.mobileSilo;
    if (session.batches.flat().some(p => p.id === hint.artFocus))
        artFocus = hint.artFocus;
    if (Number.isInteger(hint.batchIndex) && session.batches[hint.batchIndex])
        batchIndex = hint.batchIndex;
    if (products.some(p => p.id === hint.featuredProduct))
        featuredProduct = hint.featuredProduct;
    if (Number.isInteger(hint.productReviewIndex) && hint.productReviewIndex >= 0 && hint.productReviewIndex < session.lines.length)
        productReviewIndex = hint.productReviewIndex;
    for (const p of products) {
        const d = hint.productDrafts?.[p.id];
        if (d && p.options.some(o => o.size === d.size) && Number.isInteger(d.copies) && d.copies >= 1 && d.copies <= 20)
            productDrafts[p.id] = { size: d.size, copies: d.copies };
    }
    if (hint.studioState && ['product', 'size', 'options', 'review'].includes(hint.studioState.step) && products.some(p => p.id === hint.studioState.productId)) {
        studioState = { ...hint.studioState, drafts: productDrafts };
    }
    const configured = products.find(p => p.id === hint.activeProduct);
    if (configured?.available && configured.options.some(o => o.size === hint.size)) {
        activeProduct = configured.id;
        size = hint.size;
        copies = Number.isInteger(hint.copies) && hint.copies >= 1 && hint.copies <= 20 ? hint.copies : 1;
        editId = session.lines.some(l => l.id === hint.editId) ? hint.editId : null;
    }
    const allowed = ['acceptance', 'generation', 'photo', 'effects', 'review', 'focus', 'compare', 'more', 'products', 'configuration', 'cart', 'checkout', 'compositions'];
    history = Array.isArray(hint.history) ? hint.history.filter((v) => allowed.includes(v)) : [];
    if (!generationBatch && hint.view === 'more' && s.nextBatch.kind === 'paid') {
        view = 'effects';
        return;
    }
    if (generationBatch)
        view = 'review';
    else if (allowed.includes(hint.view) && (!pivotMode || ['photo', 'effects', 'products', 'generation', 'acceptance', 'cart', 'checkout'].includes(hint.view)))
        go(hint.view, false);
}
window.addEventListener('pagehide', () => { rememberView(); clearTimeout(generationTimer); clearTimeout(productGenerationTimer); });
window.addEventListener('pageshow', e => { if (e.persisted && serverMode) {
    view = 'payment';
    void retryRestoration();
} });
let live = serverMode && params.get('sessionId') ? new LiveGift(new GiftBackend((url, init) => fetch(url, init)), params.get('sessionId')) : null;
let entryGifts = [];
let entrySignedIn = false, entryFailed = false;
const paidGift = (s) => !!s.order.orderId && !['none', 'checkout_open', 'cancelled'].includes(s.order.state);
function entryCard(g, paid) {
    const d = g.detail, resume = readResume(), hint = resume?.sessionId === g.sessionId ? resume : null;
    const context = savedGiftContext(d, products, registries, giftSeriesLabel, thumb, hint);
    const product = context.product, updated = g.lastActivityAt || g.createdAt;
    return '<article class="gift-entry-card">' + giftProgress({ ...context, productImage: product ? beautyPhoto(product) : null }, { product: true }) + '<h3>' + esc(giftContextTitle(context)) + '</h3>' + (product ? '<p>' + esc(product.label) + '</p>' : '') + '<p class="small">' + esc(updated ? new Date(updated).toLocaleDateString() : '') + (paid ? ' · ' + esc(d?.order.state.replace(/_/g, ' ') || '') : '') + '</p><div class="actions"><button type="button" data-resume-gift="' + esc(g.sessionId) + '">' + (paid ? 'View Gift' : 'Continue Gift') + '</button>' + (!paid && d ? '<button type="button" data-delete-gift="' + esc(g.sessionId) + '">Delete</button>' : '') + '</div></article>';
}
function renderEntry() {
    const account = params.get('account') === 'gifts';
    rail(account ? 'Your<br>Account' : 'Your<br>Gift', '');
    $('back').hidden = true;
    $('screen').innerHTML = account ? '<h2>Paid Gifts</h2><div class="gift-entry-list">' + entryGifts.filter(g => g.detail && paidGift(g.detail)).map(g => entryCard(g, true)).join('') + '</div>' : '<div class="gift-entry-intro"><p class="eyebrow">A MORE MEANINGFUL GIFT</p><h2>Start a New Gift</h2><p>Turn a favorite photo into a gift they’ll treasure.</p>' + secondary('start-new-gift', 'Start a New Gift') + '</div>';
    if ($('start-new-gift'))
        $('start-new-gift').onclick = () => location.assign('/gift-wizard.next.html?newGift=1');
    const drafts = entryGifts.filter(g => g.detail && !paidGift(g.detail)).sort((a, b) => Date.parse(b.lastActivityAt || b.createdAt || '') - Date.parse(a.lastActivityAt || a.createdAt || ''));
    $('right').innerHTML = account ? '<h2>Your Account</h2><a class="entry-account" href="/account">Account</a><a class="entry-account" href="/gift-wizard.next.html">Previous Gifts in Progress</a>' : '<h2>Previous Gifts in Progress</h2>';
    const content = busy ? '<p role="status">Checking your account…</p>' : entryFailed ? secondary('retry-entry', 'Try again') : !entrySignedIn ? secondary('entry-signin', 'Sign in') : account ? '' : !drafts.length ? '<p>No gifts in progress.</p>' : '<div class="gift-entry-list">' + drafts.map(g => entryCard(g, false)).join('') + '</div>';
    $('right').insertAdjacentHTML('beforeend', content);
    if (!account && entrySignedIn)
        $('right').insertAdjacentHTML('beforeend', '<a class="entry-account" href="/gift-wizard.next.html?account=gifts">Paid Gifts in Your Account</a>');
    for (const button of document.querySelectorAll('[data-resume-gift]'))
        button.onclick = () => location.assign('/gift-wizard.next.html?sessionId=' + encodeURIComponent(button.dataset.resumeGift));
    for (const button of document.querySelectorAll('[data-delete-gift]'))
        button.onclick = () => confirmStageAction('Delete This Gift', 'Delete this unpaid draft and its photo and previews? Artwork in My Collection and paid gifts are not changed.', 'Delete', () => void deleteEntryGift(button.dataset.deleteGift));
    if ($('entry-signin'))
        $('entry-signin').onclick = () => window.LitenAuth.open('/gift-wizard.next.html' + (account ? '?account=gifts' : ''));
    if ($('retry-entry'))
        $('retry-entry').onclick = () => void loadGiftEntry();
}
async function deleteEntryGift(id) {
    if (busy)
        return;
    busy = true;
    render();
    try {
        const api = new GiftBackend((url, init) => fetch(url, init));
        const latest = await api.restore(id);
        if (paidGift(latest) || !['none', 'checkout_open'].includes(latest.order.state))
            throw Error('Paid gifts cannot be deleted here.');
        await api.deleteDraft(id);
        entryGifts = entryGifts.filter(g => g.sessionId !== id);
    }
    catch (e) {
        busy = false;
        render();
        error(e instanceof Error ? e.message : 'Gift could not be deleted.');
        return;
    }
    busy = false;
    render();
}
async function loadGiftEntry() {
    live = null;
    restorationComplete = false;
    clearTimeout(generationTimer);
    clearTimeout(productGenerationTimer);
    pivotMode = true;
    view = 'entry';
    busy = true;
    entryGifts = [];
    entrySignedIn = false;
    entryFailed = false;
    render();
    try {
        const api = new GiftBackend((url, init) => fetch(url, init)), latest = await api.restoreLatest();
        entrySignedIn = true;
        entryGifts = latest.recent.map(g => ({ ...g }));
        if (latest.current && !entryGifts.some(g => g.sessionId === latest.current.sessionId))
            entryGifts.unshift({ sessionId: latest.current.sessionId, series: latest.current.source.series, createdAt: undefined });
        await Promise.all(entryGifts.map(async (g) => { try {
            g.detail = latest.current?.sessionId === g.sessionId ? latest.current : await api.restore(g.sessionId);
        }
        catch { } }));
    }
    catch (e) {
        entryFailed = !(e instanceof GiftApiError && e.status === 401);
    }
    finally {
        busy = false;
        view = 'entry';
        render();
    }
}
/* Artwork approved before payment needs no second approval: it is recorded as the final approval once payment is confirmed. Release to production stays a separate step. */
const approvedBeforePayment=(s)=>(s.flow==='generations'||s.entrance==='collection')&&s.lines.length>0&&s.lines.every(l=>s.compositions.some(c=>c.lineId===l.lineId&&c.productId===l.productId&&c.sourceArtworkId===s.artworkPreviewId&&c.status==='approved'));
async function recordApproval(s){if(!(s.flow==='generations'||s.entrance==='collection')||s.order.state!=='awaiting_artwork'||!s.lines.length||!s.lines.every(l=>s.compositions.some(c=>c.lineId===l.lineId&&c.productId===l.productId&&c.sourceArtworkId===s.artworkPreviewId&&c.status==='approved')))return s;try{const done=await live.api.finalize(live.id);live.accept(done);return done}catch{return s}}
async function retryRestoration() {
    const draftPack = params.get('gift_pack_session');
    const paidDraft = draftPack ? sessionStorage.getItem('liten-gift-pack-draft:' + draftPack) : null;
    if (draftPack && paidDraft) {
        busy = true;
        render();
        try {
            const api = new GiftBackend((url, init) => fetch(url, init));
            if (!(await api.confirmPack({ stripeSessionId: draftPack })).confirmed)
                throw new GiftApiError('payment_pending', 409);
            const draft = await photoDraftStore('get', paidDraft);
            if (!draft)
                throw new GiftApiError('gift_project_reference_required', 0);
            draft.packRequired = false;
            await photoDraftStore('put', paidDraft, draft);
            params.set('photoDraft', paidDraft);
            params.set('newGift', '1');
            params.delete('sessionId');
            params.delete('gift_pack_session');
            const u = new URL(location.href);
            u.search = params.toString();
            window.history.replaceState(null, '', u);
            busy = false;
            await restorePhotoDraft();
            return;
        }
        catch (e) {
            busy = false;
            paymentState = 'restore-failed';
            view = 'payment';
            render();
            error(e instanceof Error ? e.message : 'request_failed');
            return;
        }
    }
    if (!params.get('sessionId') && params.get('newGift') !== '1' && !params.has('gift_order_session') && !params.has('gift_pack_session')) {
        await loadGiftEntry();
        return;
    }
    restorationComplete = false;
    clearTimeout(generationTimer);
    paymentState = 'restoring';
    view = 'payment';
    busy = true;
    render();
    let suggestedView = null, packConfirmed = false, orderConfirmed = false;
    await restoration.run(async (signal) => {
        if (params.has('gift_pack_session')) {
            const pack = params.get('gift_pack_session'), id = sessionStorage.getItem('liten-gift-pack:' + pack);
            if (!id)
                throw new GiftApiError('gift_project_reference_required', 0);
            const api = new GiftBackend((url, init) => fetch(url, init));
            if (!(await api.confirmPack({ stripeSessionId: pack }, signal)).confirmed)
                throw new GiftApiError('payment_pending', 409);
            if (!live)
                live = new LiveGift(api, id);
            if (live.id !== id)
                throw new GiftApiError('session_identity_mismatch', 0);
            packConfirmed = true;
        }
        if (params.has('gift_order_session')) {
            const api = new GiftBackend((url, init) => fetch(url, init));
            const confirmation = await api.confirmOrder({ stripeSessionId: params.get('gift_order_session') }, signal);
            if (!confirmation.confirmed || !confirmation.session)
                throw new GiftApiError('payment_pending', 409);
            if (live && live.id !== confirmation.session.sessionId)
                throw new GiftApiError('session_identity_mismatch', 0);
            live = new LiveGift(api, confirmation.session.sessionId);
            orderConfirmed = true;
            params.delete('gift_order_session');
        }
        if (!live) {
            if (params.get('newGift') === '1')
                return null;
            const api = new GiftBackend((url, init) => fetch(url, init)), hint = readResume();
            if (hint?.sessionId && /^[\w-]{1,80}$/.test(hint.sessionId)) {
                try {
                    const saved = await api.restore(hint.sessionId, signal);
                    if (saved.sessionId !== hint.sessionId)
                        throw new GiftApiError('session_identity_mismatch', 0);
                    live = new LiveGift(api, saved.sessionId);
                    live.accept(saved);
                    view = 'payment';
                    render();
                }
                catch (e) {
                    if (!(e instanceof GiftApiError && e.status === 404))
                        throw e;
                }
            }
            if (!live) {
                const latest = await api.restoreLatest(signal);
                if (!latest.current)
                    return null;
                live = new LiveGift(api, latest.current.sessionId);
                live.accept(latest.current);
                view = 'payment';
                render();
                compositionResume = latest.resume?.compositions || null;
                const step = latest.resume.suggestedStep;
                suggestedView = step === 'previews' ? 'review' : step === 'order' ? 'payment' : step;
            }
        }
        await live.restore(signal);
        return live.session;
    });
    const state = restoration.state;
    busy = false;
    if (state.status === 'ready') {
        if (!state.value) {
            paymentState = 'pending';
            pivotMode = true;
            live = null;
            session = newSession();
            sourceURL = '';
            generationBatch = null;
            restorationComplete = false;
            view = 'photo';
            await syncCatalog();
            render();
            return;
        }
        try {
            state.value = await recordApproval(state.value);
            await syncCatalog();
            applyServer(state.value);
            if (purchased(state.value))
                await loadMockups();
            paymentState = purchased(state.value) ? 'payment-verified' : 'pending';
            view = state.value.order.state === 'none' ? (session.batches.length ? 'review' : 'effects') : 'payment';
            if (suggestedView)
                view = suggestedView;
            restoreView(state.value);
            if (packConfirmed) {
                params.delete('gift_pack_session');
                const u = new URL(location.href);
                u.searchParams.delete('gift_pack_session');
                window.history.replaceState(null, '', u);
                if (state.value.flow === 'generations' && state.value.generations?.allowance.next === 'paid') {
                    studioState.step = 'review';
                    view = 'products';
                }
                else if (state.value.nextBatch.kind === 'paid' && !generationBatch)
                    view = 'effects';
            }
            if (orderConfirmed)
                view = 'payment';
            render();
            void resumeStalledBatches();
            if (!orderConfirmed)
                await resumeCompositionWork(true);
        }
        catch (e) {
            live?.clear();
            paymentState = 'restore-failed';
            render();
            error(e instanceof Error ? e.message : 'request_failed');
        }
    }
    else {
        view = 'payment';
        restorationComplete = false;
        paymentState = state.status === 'failed' && state.httpStatus === 401 ? 'auth' : state.status === 'failed' && state.code === 'payment_pending' ? 'pending' : 'restore-failed';
        render();
        if (state.status === 'failed')
            error(state.code);
    }
}
function renderDemoPayment() {
    pivotRail('Checkout');
    $('screen').innerHTML = '<h2>Payment</h2><p class="development-note">Development demonstration — payment fields below do not submit a charge. Do not enter real card details.</p><div class="address">' + field('demo-card', 'Test card number', '4242 4242 4242 4242', 'readonly') + field('demo-expiry', 'Expiry', '12 / 30', 'readonly') + field('demo-cvc', 'Security code', '123', 'readonly') + '</div>';
    $('right').innerHTML = '<h2>Order summary</h2>' + session.lines.map(l => lineMarkup(l, false)).join('') + '<p>Products ' + money(productSubtotal(session, products)) + '</p><p class="small">Shipping and tax are quoted by the live checkout.</p>';
    primary('View Completion Example', () => go('complete'));
    $('back').disabled = false;
    $('back').onclick = () => go('checkout');
}
/* The completed order. Everything shown comes from the order's receipt (server: lib/v1/gift/receipt.ts). */
const orderDate=(iso)=>new Date(iso).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'});
function orderArt(i){const l=session.lines.find(x=>x.id===i.lineId);if(l?.generationId){const made=generationLineImage(l);if(/<(img|canvas|picture|svg)/.test(made))return made;const g=live?.session?.generations?.items.find(g=>g.generationId===l.generationId);return g?.url?photo(g.url,'Your artwork'):made}const m=live?.mockups.get(i.lineId);return m?photo(m.url,i.name):''}
function renderReceipt(s){
 const r=s.order.receipt,a=(r?.shippingAddress||{});
 document.body.classList.add('gift-receipt');$('left').hidden=false;$('right').hidden=true;
 const strip=document.querySelector('.progress');strip.innerHTML=['Choose Product','Preview & Approve','Checkout','Confirmation'].map((x,n)=>'<li'+(n<3?' class="done"':' aria-current="step"')+'>'+esc(x)+'</li>').join('');strip.hidden=false;
 document.getElementById('mobile-progress')?.remove();
 $('left').innerHTML='<div class="order-thanks"><span class="receipt-check" aria-hidden="true">✓</span><h1>Thank You</h1><p>Your order is confirmed.</p>'+(r?'<p class="order-number">Order #'+esc(r.orderNumber)+'</p>':'')+'</div>'+
  '<section class="order-help"><h2>Need assistance?</h2><p>Artwork and digital assistance</p><a href="/help.next.html#concierge">Contact Concierge ›</a><p>Printing, shipping and delivery</p><button type="button" id="physical-support">Physical order support ›</button></section>'+
  '<div class="order-actions"><button type="button" id="receipt-collection" class="order-primary">Return to My Collection</button><button type="button" id="receipt-again" class="order-secondary">Create Another Gift</button></div>';
 const items=(r?.items||[]).map(i=>{const art=orderArt(i);return '<article class="order-item"><div class="order-art">'+art+'</div><div class="order-facts"><h3>'+esc(i.name)+'</h3><p>'+esc(i.detail)+'</p><p>Quantity: '+i.copies+'</p>'+(i.effect?'<p>Artwork: '+esc(i.effect)+'</p>':'')+'<p class="order-price">'+money(i.retailCents*i.copies)+(i.copies>1?' <small>'+money(i.retailCents)+' each</small>':'')+'</p></div></article>'}).join('');
 const status='<div class="order-status"><p class="order-paid">Payment confirmed</p><p>Order status: '+esc(r?.stageText||'Confirmed')+'</p></div>';
 const address=['name','line1','line2'].map(k=>a[k]).filter(Boolean).concat([[a.city,a.state,a.postcode].filter(Boolean).join(', '),a.countryCode].filter(Boolean).join(', ')).filter(Boolean);
 const mail=!r?.email?'':r.confirmationEmail==='sent'?'Your order confirmation was sent to '+r.email+'.':r.confirmationEmail==='sending'?'Your order confirmation to '+r.email+' is being sent.':'We have not been able to confirm that your confirmation email was sent. Your order is saved to your account.';
 $('screen').innerHTML='<div class="order"><header><h2>Your Order</h2><p>'+(r?'Ordered '+esc(orderDate(r.paidAt)):'Order details')+'</p></header>'+(r?
  '<div class="order-top"><section class="order-card order-items'+(r.items.length>1?' several':'')+'"><div class="order-list" tabindex="0" aria-label="Ordered products">'+items+'</div>'+status+'</section>'+
  '<section class="order-card order-summary"><h3>Order Summary</h3><dl><dt>Products</dt><dd>'+money(r.subtotalCents)+'</dd><dt>Shipping</dt><dd>'+money(r.shippingCents)+'</dd><dt>Tax</dt><dd>'+money(r.taxCents)+'</dd><dt class="order-total">Total Paid</dt><dd class="order-total">'+money(r.totalCents)+'</dd></dl>'+(r.fulfilmentReference?'<p>Print partner reference: '+esc(r.fulfilmentReference)+'</p>':'')+'</section></div>'+
  '<div class="order-bottom"><section><h3>Shipping To</h3><p>'+address.map(v=>esc(String(v))).join('<br>')+'</p></section><section><h3>Estimated Delivery</h3>'+(r.shippingMethod?'<p>Shipping method: '+esc(r.shippingMethod)+'</p>':'')+'<p>'+esc(r.deliveryText)+'</p></section></div>'+
  (mail?'<p class="order-email" role="status">'+esc(mail)+'</p>':''):'<p role="status">Your order is confirmed. Its details are saved to your account.</p>')+'</div>';
 $('workspace').style.setProperty('--stage-height',Math.max(360,innerHeight-$('workspace').getBoundingClientRect().top-(document.querySelector('.lc-footer')?.getBoundingClientRect().height||0))+'px');
 $('receipt-collection').onclick=()=>location.assign('/collection?from='+(s.source?.series||'portraits'));
 $('receipt-again').onclick=()=>location.assign('/gift-wizard.next.html?newGift=1');
 $('physical-support').onclick=()=>openOrderSupport(s);
}
/* Printing and delivery problems reach the print partner through us: the existing support record, with the order's references. */
function openOrderSupport(s){
 const r=s.order.receipt;document.getElementById('order-support')?.remove();
 const box=document.createElement('dialog');box.id='order-support';box.setAttribute('aria-labelledby','order-support-title');
 const refs=r?'Order '+r.orderNumber+(r.fulfilmentReference?' · Print partner reference '+r.fulfilmentReference:''):'';
 box.innerHTML='<h2 id="order-support-title">Physical order support</h2><p>Printing or material defects, damaged or missing shipments, and delivery. Tell us what happened and we will take it up with our print partner.</p><p>If something arrived damaged or wrong, please keep the packaging: photographs of the item and its packaging will be needed.</p><p class="order-refs">'+esc(refs)+'</p><label>What happened?<textarea rows="5" maxlength="3000"></textarea></label><p role="status"></p><div class="order-support-actions"><button type="button" class="order-secondary" data-close>Close</button><button type="button" class="order-primary" data-send>Send</button></div>';
 document.body.append(box);box.addEventListener('close',()=>box.remove());
 const note=box.querySelector('[role=status]'),text=box.querySelector('textarea'),send=box.querySelector('[data-send]');
 box.querySelector('[data-close]').onclick=()=>box.close();
 send.onclick=async()=>{const said=text.value.trim();if(said.length<5){note.textContent='Please describe the problem.';text.focus();return}send.disabled=true;note.textContent='Sending…';
  try{const res=await fetch('/api/v1/support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subject:'Physical order support · '+(r?.orderNumber||''),message:said+'\n\n'+refs+'\nOrder id: '+(s.order.orderId||'')+'\nGift session: '+s.sessionId,email:r?.email||undefined,context:{page:'gift-order-confirmation'}})});const out=await res.json().catch(()=>null);
   if(res.ok&&out?.ok){note.textContent='Received. Your reference is '+out.ref+'. We will reply by email.';text.disabled=true;send.hidden=true;return}
   note.textContent=res.status===429?'Several messages have just been sent. Please try again in a few minutes.':'That did not send. Please try again.'}catch{note.textContent='That did not send. Please try again.'}
  send.disabled=false};
 box.showModal();
}
function renderPayment() {
    if (paymentState === 'payment-verified' && (live?.session?.flow==='generations'||live?.session?.entrance==='collection'&&live.session.order.state!=='awaiting_artwork') && purchased(live.session)) {
        renderReceipt(live.session);
        return;
    }
    if (journeyDemo) {
        renderDemoPayment();
        return;
    }
    if (paymentState === 'payment-verified' && live?.session && purchased(live.session)) {
        const s = live.session;
        rail('Your<br>Gift', '');
        $('screen').innerHTML = '<h2>Your purchase is confirmed.</h2><p>Review your personalized gifts before production.</p><p>Production begins only after final artwork approval.</p>';
        $('right').innerHTML = '<h2>Your purchased products</h2>' + session.lines.map(l => { const { product: p, option: o } = giftOption(l, products); return '<div class="summary-item"><div><h3>' + esc(p.label) + '</h3><p>' + esc(o.label) + ' · Quantity ' + l.copies + '</p></div></div>'; }).join('') + '<p>' + esc(s.order.orderId) + '</p>';
        primary('Review Your Gifts', () => go('compositions'), true);
        return;
    }
    if (paymentState === 'payment-verified' && layoutReview) {
        renderReceipt({ order: { orderId: null, state: 'approved', totalCents: null }, flow: 'generations' });
        return;
    }
    if (paymentState === 'payment-verified') {
        rail('Your<br>Gift', '<p>Now comes the creative part.</p>');
        $('screen').innerHTML = '<h2>Your gift is on its way to becoming something special.</h2><p class="small">LAYOUT REVIEW — the confirmation copy below is a presentation example. No payment or preview entitlement has been verified.</p><p>Your purchase is confirmed. Review your personalized gifts before production.</p><p>Your selected artwork will be prepared for each purchased product. Review each composition before final approval.</p><div class="grid product-grid">' + session.lines.map(l => { const { product: p } = giftOption(l, products); return '<article class="product">' + photo(asset(p.image), p.label + ' example product') + '<h3>' + esc(p.label) + '</h3></article>'; }).join('') + '</div>';
        $('right').innerHTML = '<h2>Your purchased products</h2><p class="small">Example selections — purchase not verified.</p>' + session.lines.map(l => { const { product: p, option: o } = giftOption(l, products); return '<div class="summary-item">' + photo(asset(p.image), p.label) + '<div><h3>' + esc(p.label) + '</h3><p>' + esc(o.label) + ' · Quantity ' + l.copies + '</p></div></div>'; }).join('') + '<p class="small">Order confirmation reference will appear when provided by the authenticated backend.</p><h3>Two included sets of six previews</h3><p class="small">Included access awaits server confirmation.</p><p>Production begins only after final artwork approval.</p>';
        primary('Review Your Gifts', () => { }, true);
        return;
    }
    const states = {
        blocked: ['Payment is not available in this preview', 'Your products and delivery information remain here. No payment has been submitted.', 'Return to Checkout'],
        'payment-loading': ['Opening secure checkout', 'Checkout is loading. Product compositions require confirmed payment.', 'Checkout loading'],
        pending: ['Checking your payment', 'Returning from Stripe does not confirm payment. Your purchased project must be restored and checked by the server.', 'Check payment status'],
        'payment-pending': ['Checking your payment', 'Returning from Stripe does not confirm payment. Your purchased project must be restored and checked by the server.', 'Check payment status'],
        'payment-failed': ['Payment could not be confirmed', 'Check the payment status before trying another payment. Your gift selections remain here.', 'Check payment status'],
        'payment-verified': ['Ready for your artwork', 'After server-confirmed payment, this screen will invite you to craft your personalized artwork.', 'Choose Your Effects'],
        auth: ['Sign in to your Gift project', 'Sign in with the account used for your purchase to restore the same project.', 'Sign in'],
        restoring: ['Restoring your Gift project', 'Your purchased products and payment status must come from your account.', 'Restoring project'],
        'restore-failed': ['Your Gift project could not be restored', 'Your purchase has not been changed. Try restoring the same project again.', 'Try restoring again']
    };
    const [title, copy, action] = states[paymentState] || states.blocked;
    rail('Checkout', '<p>Your gifts are still here.</p>');
    $('screen').innerHTML = '<h2>' + title + '</h2><p role="status">' + copy + '</p>' + (layoutReview ? '<p class="small">LAYOUT REVIEW — no payment is verified, no project is purchased, and no preview access is granted.</p>' : '');
    $('right').innerHTML = '<h2>Your Gift project</h2><p>Payment verification and account restoration are not connected in this preview.</p><p class="small">No server order identity is available. A return URL cannot unlock artwork.</p>';
    primary(action, () => { if (paymentState === 'blocked')
        go('checkout');
    else if (paymentState === 'restore-failed')
        void retryRestoration();
    else
        error('This action requires the verified account and payment service. Nothing has been submitted.'); }, ['payment-loading', 'restoring', 'payment-verified', 'auth'].includes(paymentState));
}
function initializeLayoutReview() {
    if (!layoutReview)
        return;
    document.querySelector('.preview-note').textContent = 'Layout review · sample artwork · no payment or order';
    session.source = { status: 'supported', series: fixtureSeries, sourceRef: 'layout-photo', fixture: true };
    session.recipient = recipientOptions[0];
    // Draft sample lines only. Never set purchased status, order identity or entitlements.
    session.lines = (['photo', 'effects', 'gallery', 'gallery-second', 'products'].includes(layoutName) ? [] : ['framed', 'canvas']).map((id, i) => { const p = products.find(p => p.id === id); return { id: 'layout-' + i, productId: id, size: p.options.find(o => o.size === '12x18')?.size || p.options[0]?.size || '', copies: 1 }; });
    if (['products', 'configuration', 'cart', 'checkout'].includes(layoutName)) {
        session.batches = [fixtures];
        artFocus = fixtures[0]?.id || '';
        shoppingFavoriteId = artFocus;
        view = layoutName;
        return;
    }
    if (layoutName === 'photo') {
        view = 'photo';
        return;
    }
    if (layoutName === 'effects') {
        view = 'effects';
        return;
    }
    if (layoutName === 'gallery' || layoutName === 'gallery-second') {
        session.batches = [fixtures];
        batchIndex = 0;
        artFocus = fixtures[0].id;
        view = 'review';
        return;
    }
    if (layoutName.startsWith('approval')) {
        productReviewIndex = layoutName === 'approval-second' ? 1 : 0;
        orderReviewExample = layoutName === 'approval-final';
        view = 'compositions';
        return;
    }
    paymentState = layoutName;
    view = 'payment';
}
// Keep the source object URL valid for browser Back/forward cache restoration.
/* Why the Print Shop did not open, in the customer's words. A refused artwork is not a loading fault, so reloading is not offered for it. */
function openFailure(e,owned){
 const code=String(e?.code||e?.message||'');
 const refused=!!owned&&/artwork_not_found|artwork_not_compatible/.test(code);
 if(!owned){error('This page could not load. Please reload to try again.');return}
 const text=refused?'This artwork cannot be ordered as a print yet. Choose another artwork, or contact Concierge about this one.':/rate_limited/.test(code)?'Please wait a few minutes, then try Order Print again.':/age_restricted|unsupported_subject/.test(code)?'This artwork cannot be used for a print order.':'The Print Shop could not open. Please try again.';
 $('screen').innerHTML='<section class="open-failure"><p role="alert">'+text+'</p><a class="primary" href="/collection-simplified.next.html?from=portraits">Return to My Collection</a>'+(refused?'<a class="secondary" href="/help.next.html#concierge">Contact Concierge</a>':'<button type="button" class="secondary" data-retry-open>Try Again</button>')+'</section>';
 $('screen').querySelector('[data-retry-open]')?.addEventListener('click',()=>location.reload());
}
async function start() {
    try {
        if (live) {
            catalogWarmup = catalogInputs();
            void catalogWarmup.catch(() => { });
        }
        const ownedArtwork = serverMode ? params.get('ownedArtwork') : null;
        const collectionApi = new GiftBackend((url, init) => fetch(url, init));
        const collectionEntrance = ownedArtwork ? collectionApi.fromCollection(ownedArtwork).then(value => ({ value, error: null }), error => ({ value: null, error })) : null;
        const [c, f, m, samples, original] = await Promise.all([fetch(asset('./catalog.next.json')), serverMode ? Promise.resolve(new Response('[]', { status: 200 })) : fetch(asset('./fixtures.next.json')), fetch(asset('./effect-previews/index.next.json')), fetch(asset('./catalog-samples/index.next.json')).catch(() => null), fetch('/previews/effects-manifest.json').catch(() => null)]);
        if (!c.ok || !f.ok || !m.ok)
            throw Error();
        const catalog = await c.json();
        products = catalog.products;
        limit = catalog.maxUploadBytes;
        fixtures = await f.json();
        manifest = await m.json();
        if (original?.ok)
            originalPortraitManifest = await original.json();
        if (samples?.ok) {
            const sampleIndex = await samples.json();
            if (sampleIndex.version === 1)
                catalogSamples = sampleIndex.series || {};
        }
        for (const [series, path] of [['portraits', '/effect-registry.js'], ['groups', '/groups-registry.js'], ['pets', '/pets-registry.js']]) {
            await import(path);
            registries[series] = window.EFFECT_REGISTRY;
        }
        if (collectionEntrance) {
            const result = await collectionEntrance;
            if (result.error)
                throw result.error;
            const owned = result.value;
            if (owned.entrance !== 'collection' || owned.collection?.previewId !== ownedArtwork)
                throw new GiftApiError('owned_artwork_required', 409);
            live = new LiveGift(collectionApi, owned.sessionId);
            live.accept(owned);
            pivotMode = true;
            await syncCatalog();
            applyServer(owned);
            params.delete('ownedArtwork');
            const destination = new URL(location.href);
            destination.searchParams.delete('ownedArtwork');
            destination.searchParams.set('sessionId', owned.sessionId);
            window.history.replaceState(null, '', destination);
            paymentState = purchased(owned) ? 'payment-verified' : 'pending';
            restoreView(owned);
            render();
            return;
        }
        initializeLayoutReview();
        if (pivotMode && layoutReview) {
            restorePivotReview();
            pivotRestored = true;
        }
        if (!serverMode)
            render();
        if (serverMode) {
            if (await restorePhotoDraft())
                return;
            view = 'payment';
            await retryRestoration();
        }
    }
    catch(e){
        document.body.classList.remove('gift-restoring');
        $('screen').replaceChildren();
        $('screen').removeAttribute('aria-busy');
        openFailure(e,params.get('ownedArtwork'));
    }
}
let batchIntent = null;
let catalogWarmup = null;
function catalogInputs() {
    const api = live?.api || new GiftBackend((url, init) => fetch(url, init));
    return Promise.all([api.catalog(), live ? api.availability(live.id) : Promise.resolve(null)]);
}
async function syncCatalog() {
    const pending = catalogWarmup || catalogInputs();
    catalogWarmup = null;
    const [catalog, availability] = await pending;
    productAvailability.clear();
    for (const p of availability?.products || [])
        productAvailability.set(p.productId, p);
    unavailableCatalogOptions.clear();
    for (const p of catalog.products.filter(p => p.status !== 'launch' || p.retailCents === null)) {
        const list = unavailableCatalogOptions.get(p.family) || [];
        list.push({ label: p.label, reason: (p.disabledReason || 'retail_price_pending').replace(/_/g, ' ') });
        unavailableCatalogOptions.set(p.family, list);
    }
    productPhotography.clear();
    const photographyOwner = live;
    if (availability) {
        const sceneIds = [...new Set(availability.products.map(p => p.preview?.sceneId).filter((id) => !!id))];
        void Promise.all(sceneIds.map(async (id) => { try {
            const r = await fetch('/gift-wizard/mockup-scenes/' + encodeURIComponent(id) + '/scene.next.json');
            if (!r.ok)
                return;
            const d = await r.json();
            if (live !== photographyOwner || d.id !== id || typeof d.sourceImage !== 'string' || d.sourceImage.includes('/') || d.sourceImage.includes('\\'))
                return;
            for (const p of availability.products.filter(p => p.preview?.sceneId === id && isApprovedScene(p.productId, id)))
                productPhotography.set(p.productId, '/gift-wizard/mockup-scenes/' + encodeURIComponent(id) + '/' + encodeURIComponent(d.sourceImage));
        }
        catch { } }));
    }
    const allowed = (id, fallback) => availability ? availability.products.find(p => p.productId === id)?.purchasable === true : photoDraft ? catalog.products.some(p => p.productId === id && p.status === 'launch' && p.retailCents !== null) : fallback;
    const offeredOrientation = (c) => { if (!availability?.orientations)
        return true; const configuration = productAvailability.get(c.productId)?.configuration; if (configuration?.skuOrientation === 'wrap' || configuration?.skuOrientation === 'spread')
        return allowed(c.productId, c.selectable); const px = c.requirements.picturePx; const orientation = px.w === px.h ? 'square' : px.w > px.h ? 'landscape' : 'portrait'; const entry = availability.orientations[orientation]; return entry?.supported === true && entry.productIds?.includes(c.productId) === true; };
    products = products.map(p => ({ ...p, available: catalog.products.some(c => c.family === p.id && allowed(c.productId, c.selectable)), options: catalog.products.filter(c => c.family === p.id && c.status === 'launch' && c.retailCents !== null && offeredOrientation(c)).map(c => ({ sku: c.sku, size: c.size, family: c.family, label: c.label, retailCents: c.retailCents, pricing: c.pricing, attributes: c.attributes, compatible: allowed(c.productId, c.selectable) && (live?.session?.flow !== 'generations' || productAvailability.get(c.productId)?.generation?.supported !== false), imageWidthIn: c.requirements.picturePx.w / c.requirements.ppi, imageHeightIn: c.requirements.picturePx.h / c.requirements.ppi, requiredPx: c.requirements.finalPx, familyNote: productAvailability.get(c.productId)?.generation?.supported === false ? productAvailability.get(c.productId).generation.reason.replace(/_/g, ' ') : c.note })) }));
}
function applyServer(s) {
    pivotMode = (s.flow === 'generations' || s.entrance === 'collection') && !purchased(s);
    sourceURL = s.source.photoUrl || (session.sessionId === s.sessionId ? sourceURL : '');
    const lines = s.lines.map(l => {
        const split = l.productId.lastIndexOf(':'), family = l.productId.slice(0, split);
        const p = products.find(p => p.id === family), o = p?.options.find(o => o.size === l.size);
        const g = s.geometries.find(g => g.lineId === l.lineId);
        if (!p || !o || !g || g.productId !== l.productId || g.sku !== o.sku || g.requiredPx.w !== o.requiredPx.w || g.requiredPx.h !== o.requiredPx.h)
            throw new GiftApiError('purchased_configuration_mismatch', 0);
        return { id: l.lineId, productId: family, size: l.size, copies: l.copies, generationId: l.generationId, frameColor: l.frameColor };
    });
    session.sessionId = s.sessionId;
    session.source = { status: 'supported', series: s.source.series, sourceRef: s.source.sourceRef, fixture: false };
    session.lines = lines;
    session.favoriteId = s.artworkPreviewId;
    shoppingFavoriteId = null;
    session.effectIds = s.flow === 'generations' ? (s.generations?.effectId ? [s.generations.effectId] : []) : session.effectIds.filter(id => !s.usedEffectIds.includes(id));
    session.batches = s.batches.filter(b => b.previews.some(p => p.status === 'ready' && p.url)).map(b => b.previews.filter(p => p.status === 'ready' && p.url && p.width && p.height).map(p => ({ id: p.previewId, url: p.url, label: effects().find(e => e.id === p.effectId)?.label || p.effectId, width: p.width, height: p.height, watermark: 'baked', fixture: false })));
    const retained = session.batches.findIndex(b => b.some(p => p.id === artFocus));
    const selected = session.batches.findIndex(b => b.some(p => p.id === s.artworkPreviewId));
    batchIndex = retained >= 0 ? retained : selected >= 0 ? selected : Math.max(0, session.batches.length - 1);
    artFocus = session.batches[batchIndex]?.find(p => p.id === artFocus)?.id || session.batches[batchIndex]?.find(p => p.id === s.artworkPreviewId)?.id || session.batches[batchIndex]?.[0]?.id || '';
}
async function serverAction(action, next) {
    if (!live || busy)
        return;
    serverMutation++;
    busy = true;
    render();
    if (view === 'effects' && pivotMode) {
        $('primary').textContent = 'Choosing Your Effect…';
        $('primary').setAttribute('aria-busy', 'true');
    }
    let failure = '';
    try {
        const s = await action();
        live.accept(s);
        applyServer(s);
        view = next === 'review' && !session.batches.length ? 'effects' : next;
        if (next === 'cart') {
            void loadMockups().then(() => { if (view === 'cart')
                render(); }).catch(() => { });
        }
        else
            await loadMockups();
    }
    catch (e) {
        failure = e instanceof Error ? e.message : 'request_failed';
        if (e instanceof GiftApiError && e.status === 401) {
            live.clear();
            paymentState = 'auth';
            view = 'payment';
        }
    }
    finally {
        busy = false;
        render();
        if (failure)
            error(failure);
    }
}
function compositionStartKey() { const s = live?.session; return s ? 'liten-gift-compose:' + s.sessionId + ':' + s.artworkPreviewId + ':' + s.compositions.map(c => c.lineId + ':' + c.state + ':' + c.attempts).sort().join('|') : ''; }
function scheduleCompositionRead() {
    clearTimeout(compositionTimer);
    if (live?.session?.order.state === 'awaiting_artwork' && (compositionRequestPending || live.session.compositions.some(c => c.state === 'preparing')))
        compositionTimer = setTimeout(() => void readCompositionState(), 3000);
}
async function readCompositionState(resume = true) {
    const owner = live;
    if (!owner || compositionReadPending)
        return;
    compositionReadPending = true;
    try {
        const s = await owner.api.restore(owner.id);
        if (live !== owner)
            return;
        owner.accept(s);
        applyServer(s);
        await loadMockups();
        render();
        if (!compositionRequestPending)
            await resumeCompositionWork(true);
    }
    catch (e) {
        error(e instanceof Error ? e.message : 'request_failed');
    }
    finally {
        compositionReadPending = false;
        scheduleCompositionRead();
    }
}
async function resumeCompositionWork(openReview = false) {
    const s = live?.session;
    if (!s || s.order.state !== 'awaiting_artwork' || !s.artworkPreviewId || !s.compositions.length || layoutReview)
        return;
    if (!s.compositions.every(c => c.state))
        return;
    if (openReview) {
        view = 'compositions';
        render();
    }
    if (s.compositions.some(c => c.state === 'preparing') || compositionRequestPending) {
        scheduleCompositionRead();
        return;
    }
    if (s.compositions.some(c => c.state === 'failed'))
        return;
    const unfinished = s.compositions.some(c => c.state === 'not_started' || c.state === 'stalled');
    const needed = unfinished && (compositionResume?.resumeNeeded || unfinished);
    compositionResume = null;
    if (!needed)
        return;
    await serverAction(() => composePurchasedArtwork(), 'compositions');
}
async function composePurchasedArtwork(explicitRetry = false) {
    if (compositionRequestPending)
        return live.session;
    const s = live.session;
    if (s.order.state !== 'awaiting_artwork')
        throw new GiftApiError('order_payment_required', 409);
    if (s.compositions.some(c => c.state === 'preparing')) {
        scheduleCompositionRead();
        return s;
    }
    const key = compositionStartKey();
    if (!explicitRetry) {
        if (compositionStarts.has(key))
            return s;
        try {
            if (sessionStorage.getItem(key))
                return s;
        }
        catch { }
    }
    compositionStarts.add(key);
    try {
        sessionStorage.setItem(key, 'requested');
    }
    catch { }
    compositionRequestPending = true;
    view = 'compositions';
    render();
    scheduleCompositionRead();
    try {
        return await live.api.compose(live.id);
    }
    finally {
        compositionRequestPending = false;
        scheduleCompositionRead();
    }
}
async function loadMockups() {
    if (!live?.session || !purchased(live.session) && !ownedStudio())
        return;
    await Promise.all(live.session.compositions.filter(c => (!c.state || ['ready', 'approved'].includes(c.state)) && c.compositionId && c.sourceArtworkId === live.session.artworkPreviewId).map(c => live.mockup(c.lineId).catch(() => null)));
}
const mockupReads = new Map();
function serverMockup(l) {
    const c = live?.session?.compositions.find(c => c.lineId === l.id);
    if (c?.state === 'failed')
        return '<section role="alert"><h2>Didn’t finish</h2></section>' + secondary('retry-preparation-' + l.id, c.retryable && c.failureCode !== 'age_restricted' ? 'Try again' : 'Concierge');
    if (c?.state === 'not_started' && !compositionRequestPending)
        return '<section role="status"><h2>Product artwork review</h2></section>' + secondary('retry-preparation-' + l.id, 'Try again');
    if (c?.state === 'stalled')
        return '<section role="status"><h2>Preparing Your Masterpiece</h2></section>' + secondary('check-composition-' + l.id, 'Check Again');
    if (c?.state === 'preparing' || (compositionRequestPending && !c?.compositionId))
        return '<section class="craft-progress" role="status"><div class="craft-gears" aria-hidden="true">⚙<span>⚙</span></div><h2>Preparing Your Masterpiece</h2></section>';
    if (live?.compositionIssues.has(l.id))
        return "<section role=\"status\" data-composition-state=\"repair-required\"><h3>We're preparing your artwork for this gift</h3><p>Your artwork needs a small adjustment to fit this product correctly. We're taking care of it.</p><p>Your selected artwork and purchase are safe. No action is needed right now.</p></section>" + secondary('check-composition-' + l.id, 'Check Again');
    if (live?.unavailableScenes.has(l.id))
        return '<p role="status">Not currently available</p>';
    const m = live?.mockups.get(l.id);
    const owner = live, key = owner?.id + ':' + l.id + ':' + c?.compositionId;
    if (owner && c?.compositionId && (!m || Date.parse(m.urlExpiresAt) <= Date.now())) {
        if (!mockupReads.has(key)) {
            mockupReads.set(key, 'pending');
            void owner.mockup(l.id).then(() => mockupReads.set(key, 'ready'), () => mockupReads.set(key, 'failed')).finally(() => { if (live === owner)
                render(); });
        }
        if (mockupReads.get(key) === 'pending')
            return '<section class="craft-progress" role="status"><div class="craft-gears" aria-hidden="true">⚙<span>⚙</span></div><p>Preparing product preview…</p></section>';
    }
    return m && Date.parse(m.urlExpiresAt) > Date.now() ? photo(m.url, giftOption(l, products).product.label, 'gift-feature-image') + (m.renderer === 'artwork' ? '<p class="small">' + esc(m.disclosure) + '</p>' : '') : '<p role="status">This product preview could not load.</p>' + secondary('refresh-mockups', 'Try again');
}
function adaptServerView() {
    if (view === 'payment') {
        $('right').querySelectorAll('p').forEach(el => el.remove());
        if (paymentState === 'auth') {
            primaryLive(async () => {
                if (busy)
                    return;
                busy = true;
                render();
                try {
                    busy = false;
                    render();
                    window.LitenAuth.open('/gift-wizard.next.html' + location.search);
                }
                catch (e) {
                    busy = false;
                    render();
                    error(e instanceof Error ? e.message : 'request_failed');
                }
            }, false);
            return;
        }
    }
    if (view === 'more' && live?.session) {
        $('right').querySelectorAll('p').forEach(el => el.remove());
        primaryLive(() => void openPack(), !['none', 'checkout_open', 'awaiting_artwork'].includes(live.session.order.state) || !packRequired());
        $('primary').textContent = 'Six More · $2.99';
    }
    if (view === 'checkout') {
        primaryLive(() => void openCheckout(), !checkoutReady());
        const d = $('right').querySelector('dl');
        if (d && live?.session?.order.totalCents !== null && live?.session?.order.totalCents !== undefined)
            d.lastElementChild.textContent = money(live.session.order.totalCents);
    }
    if (view === 'photo')
        $('right').querySelectorAll('p.small').forEach(el => { if (el.textContent?.includes('Sample analysis'))
            el.textContent = ''; });
    const s = live?.session;
    document.querySelector('.preview-note').textContent = s?.order.orderId || '';
    if (!s) {
        if (view === 'payment' && ['restore-failed', 'pending'].includes(paymentState))
            primaryLive(() => void retryRestoration(), false);
        return;
    }
    if (view === 'payment' && paymentState === 'payment-verified' && document.body.classList.contains('gift-receipt'))
        return;
    if (view === 'payment' && paymentState === 'payment-verified') {
        $('screen').querySelector('.small')?.remove();
        $('right').querySelectorAll('.small').forEach(el => el.remove());
        $('right').querySelectorAll('h3').forEach(el => { if (el.textContent === 'Two included sets of six previews')
            el.textContent = String(s.entitlement.freeBatchesTotal) + ' × 6'; });
        if (s.order.totalCents !== null)
            $('right').insertAdjacentHTML('beforeend', '<p>' + money(s.order.totalCents) + '</p>');
        if (s.entitlement.freeBatchesTotal !== 2)
            $('screen').querySelectorAll('p').forEach(el => { if (el.textContent?.includes('first twelve'))
                el.textContent = ''; });
        primaryLive(() => { if (!s.artworkPreviewId) {
            go(session.batches.length ? 'review' : 'effects');
            return;
        } if (s.lines.every(l => s.compositions.some(c => c.lineId === l.lineId && c.sourceArtworkId === s.artworkPreviewId && c.compositionId && ['ready', 'approved'].includes(c.status)))) {
            go('compositions');
            return;
        } void serverAction(() => composePurchasedArtwork(), 'compositions'); }, s.order.state !== 'awaiting_artwork');
    }
    else if (view === 'payment') {
        $('primary').onclick = () => void retryRestoration();
        if (!['auth', 'restoring'].includes(paymentState))
            $('primary').disabled = false;
        if (['needs_attention', 'refunded', 'refund_requested', 'cancelled'].includes(s.order.state)) {
            $('screen').querySelector('h2').textContent = 'Your Gift project';
            $('screen').querySelector('p').textContent = 'Concierge';
            primaryLive(() => location.assign('/help'), false);
            $('primary').textContent = 'Concierge';
        }
    }
    if (view === 'effects' && !pivotMode) {
        $('right').insertAdjacentHTML('beforeend', '<p class="small" role="status">' + esc(s.nextBatch.kind === 'free' ? 'Free · ' + s.allowance.free.remaining + ' previews available' : s.nextBatch.kind === 'paid' ? s.allowance.paid.remaining + ' previews available' : s.nextBatch.kind === 'payment_required' ? 'Six More · $2.99' : s.nextBatch.reason) + '</p>');
        document.querySelectorAll('[data-effect]').forEach(b => { b.disabled = s.usedEffectIds.includes(b.dataset.effect); });
        primaryLive(() => s.nextBatch.kind === 'payment_required' ? go('more') : void generate(), !session.effectIds.length || !canCraft(s) && s.nextBatch.kind !== 'payment_required');
        if (s.nextBatch.kind === 'payment_required')
            $('primary').textContent = 'Six More · $2.99';
    }
    if (['effects', 'review', 'focus', 'compare'].includes(view)) {
        $('right').querySelectorAll('p.small').forEach(el => { if (/Sample artwork|photo is not transformed|has not been verified/.test(el.textContent || ''))
            el.textContent = ''; });
    }
    if (['review', 'focus', 'compare'].includes(view) && !generationBatch) {
        if ($('another-batch')) {
            $('another-batch').disabled = !canCraft(s) && s.nextBatch.kind !== 'payment_required';
            if (s.nextBatch.kind === 'paid')
                $('another-batch').textContent = 'Craft My Previews';
            if (s.nextBatch.kind === 'payment_required')
                $('another-batch').textContent = 'Six More · $2.99';
            $('another-batch').onclick = s.nextBatch.kind === 'payment_required' ? () => go('more') : () => go('effects');
        }
        if ($('compare'))
            $('compare').disabled = session.batches[batchIndex].length < 2;
    }
    if (!pivotMode && ['effects', 'review', 'focus', 'compare'].includes(view) && !generationBatch) {
        const incomplete = s.batches.find(b => !b.complete);
        if (incomplete) {
            $('right').insertAdjacentHTML('beforeend', secondary('retry-batch', 'Try again'));
            $('retry-batch').onclick = () => void serverAction(async () => { const r = await live.api.retryBatch(live.id, incomplete.batchIndex); return r.session; }, 'review');
        }
    }
    if (view === 'compositions') {
        document.querySelectorAll('[id^="retry-preparation-"]').forEach(b => { b.disabled = busy; b.onclick = () => { const c = s.compositions.find(c => c.lineId === b.id.slice('retry-preparation-'.length)); if (c?.state === 'not_started' || (c?.state === 'failed' && c.retryable && c.failureCode !== 'age_restricted'))
            void serverAction(() => composePurchasedArtwork(true), 'compositions');
        else
            location.assign('/help'); }; });
        document.querySelectorAll('[id^="check-composition-"]').forEach(b => { b.disabled = busy; b.onclick = () => void readCompositionState(false); });
        if (orderReviewExample) {
            $('right').querySelectorAll('p.small').forEach(el => el.textContent = '');
            $('screen').querySelectorAll('.cart-line').forEach((el, i) => { const c = s.compositions.find(c => c.lineId === session.lines[i]?.id); const note = el.querySelector('.cart-details .small'); const disclosure = el.querySelector('.cart-thumbnail .small'); if (disclosure)
                el.querySelector('.cart-details')?.append(disclosure); if (note)
                note.textContent = live.compositionIssues.has(session.lines[i]?.id) ? 'Awaiting server verification' : c?.state || c?.status || ''; });
            const complete = s.order.state === 'approved';
            if (complete) {
                $('screen').querySelector('h2').textContent = 'Your gifts are approved';
                $('right').querySelector('h2').textContent = 'Final artwork approval complete';
                $('right').querySelector('p').textContent = 'Your approval is recorded. Manufacturing is handled separately.';
                $('review-products').hidden = true;
                primaryLive(() => location.assign('/collection?from=' + s.source.series), false);
                $('primary').textContent = 'My Collection →';
            }
            else {
                const eligible = s.order.state === 'awaiting_artwork' && s.lines.length > 0 && s.lines.every(l => s.compositions.some(c => c.lineId === l.lineId && c.productId === l.productId && c.sourceArtworkId === s.artworkPreviewId && c.status === 'approved' && (!c.state || c.state === 'approved')) && !live.compositionIssues.has(l.lineId) && !!live.mockups.get(l.lineId) && Date.parse(live.mockups.get(l.lineId).urlExpiresAt) > Date.now());
                primaryLive(() => void serverAction(() => live.api.finalize(live.id), 'compositions'), !eligible);
            }
        }
        if ($('refresh-mockups'))
            $('refresh-mockups').onclick = () => void serverAction(() => live.compositionIssues.size || s.compositions.some(c => c.lineId === session.lines[productReviewIndex]?.id && c.compositionId) ? live.api.restore(live.id) : composePurchasedArtwork(), 'compositions');
        if (!orderReviewExample && session.lines.length) {
            const line = session.lines[productReviewIndex], c = s.compositions.find(c => c.lineId === line?.id);
            const label = $('right').querySelector('h3');
            if (label?.nextElementSibling)
                label.nextElementSibling.textContent = live.compositionIssues.has(line.id) ? 'Awaiting server verification' : c?.state || c?.status || '';
            const correction = $('right').querySelector('button');
            if (correction) {
                correction.disabled = busy || live.compositionIssues.has(line.id) || (!!c?.state && !['ready', 'approved'].includes(c.state)) || !c?.compositionId || !c.correctionsRemaining || s.order.state !== 'awaiting_artwork';
                correction.onclick = () => void serverAction(() => live.api.correct(live.id, line.id), 'compositions');
            }
            const m = live.mockups.get(line.id);
            if (m) {
                const img = $('screen').querySelector('img');
                if (img)
                    img.addEventListener('error', () => { live.mockups.delete(line.id); render(); }, { once: true });
            }
            primaryLive(() => void serverAction(() => live.api.approveComposition(live.id, c.compositionId), 'compositions'), live.compositionIssues.has(line.id) || !c?.compositionId || c.status !== 'ready' || (c.state !== undefined && c.state !== 'ready') || !m || !(Date.parse(m.urlExpiresAt) > Date.now()) || s.order.state !== 'awaiting_artwork');
        }
    }
}
function primaryLive(fn, disabled) { const b = $('primary'); if (b) {
    b.onclick = fn;
    b.disabled = busy || disabled;
} }
let embeddedOrder = null;
async function openCheckout() {
    if (freeBetaMode !== false) return;
    if (!live || !checkoutReady())
        return;
    busy = true;
    render();
    try {
        const r = await live.api.checkout(live.id, { email: session.email, shippingAddress: { ...session.address }, disclosureAccepted: true, disclosureVersion: disclosure.version, returnPath: '/gift-wizard.next.html' });
        sessionStorage.setItem('liten-gift-order:' + live.id, r.stripeSessionId);
        if (r.disclosure.version !== disclosure.version || r.disclosure.text !== disclosure.text) {
            disclosure = r.disclosure;
            disclosureAccepted = false;
            busy = false;
            render();
            error('disclosure_version_mismatch');
            return;
        }
        disclosure = r.disclosure;
        if (!window.Stripe)
            await new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'https://js.stripe.com/v3/'; script.onload = () => resolve(); script.onerror = () => reject(new GiftApiError('checkout_unavailable', 0)); document.head.append(script); });
        embeddedOrder?.destroy();
        embeddedOrder = await window.Stripe(r.publishableKey).initEmbeddedCheckout({ clientSecret: r.clientSecret, onComplete: async () => {
                embeddedOrder?.destroy();
                embeddedOrder = null;
                busy = false;
                params.set('gift_order_session', r.stripeSessionId);
                view = 'payment';
                for (let i = 0; i < 10; i++) {
                    await retryRestoration();
                    if (paymentState !== 'pending')
                        break;
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
            } });
        $('screen').replaceChildren();
        const mount = document.createElement('div');
        $('screen').append(mount);
        embeddedOrder.mount(mount);
        for (const line of r.lines || []) {
            const el = $('right').querySelector('[data-checkout-line="' + line.lineId + '"]');
            if (el)
                el.innerHTML = (line.unitCents < line.regularCents ? '<del>' + money(line.regularCents * line.copies) + '</del> ' : '') + money(line.unitCents * line.copies);
        }
        const d = $('right').querySelector('dl');
        if (d)
            d.innerHTML = '<dt>Products</dt><dd>' + money(r.totals.itemsCents) + '</dd><dt>Shipping</dt><dd>' + money(r.totals.shippingCents) + '</dd><dt>Total</dt><dd>' + money(r.totals.totalCents) + '</dd>';
    }
    catch (e) {
        busy = false;
        if (e instanceof GiftApiError && e.code === 'order_already_paid') {
            const id = sessionStorage.getItem('liten-gift-order:' + live.id);
            if (id)
                params.set('gift_order_session', id);
            view = 'payment';
            await retryRestoration();
            return;
        }
        if (e instanceof GiftApiError && e.code === 'disclosure_version_mismatch')
            disclosureAccepted = false;
        if (e instanceof GiftApiError && e.status === 401) {
            paymentState = 'auth';
            view = 'payment';
        }
        render();
        error(e instanceof Error ? e.message : 'request_failed');
    }
}
let embeddedPack = null;
async function openPack() {
    if (freeBetaMode !== false) return;
    if (busy || !(photoDraft?.packRequired || live?.session && ['none', 'checkout_open', 'awaiting_artwork'].includes(live.session.order.state) && packRequired()))
        return;
    busy = true;
    render();
    try {
        const api = live?.api || new GiftBackend((url, init) => fetch(url, init));
        const r = await api.packCheckout({ returnPath: '/gift-wizard.next.html' });
        if (photoDraft?.packRequired)
            sessionStorage.setItem('liten-gift-pack-draft:' + r.stripeSessionId, photoDraftId);
        else if (live)
            sessionStorage.setItem('liten-gift-pack:' + r.stripeSessionId, live.id);
        if (!window.Stripe)
            await new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'https://js.stripe.com/v3/'; script.onload = () => resolve(); script.onerror = () => reject(new GiftApiError('checkout_unavailable', 0)); document.head.append(script); });
        embeddedPack?.destroy();
        const checkout = await window.Stripe(r.publishableKey).initEmbeddedCheckout({ clientSecret: r.clientSecret, onComplete: async () => {
                embeddedPack?.destroy();
                embeddedPack = null;
                busy = false;
                params.set('gift_pack_session', r.stripeSessionId);
                view = 'payment';
                await retryRestoration();
            } });
        $('screen').replaceChildren();
        const mount = document.createElement('div');
        $('screen').append(mount);
        checkout.mount(mount);
        embeddedPack = checkout;
    }
    catch (e) {
        busy = false;
        render();
        error(e instanceof Error ? e.message : 'request_failed');
    }
}
start();
