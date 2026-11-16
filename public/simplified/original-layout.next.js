/* The original screens, with Review bypassed and no customer-facing Curator
   or Pick for Me. Native validation, selection and checkout remain in charge. */
(() => {
  if (window.LitenDiscoverySeries !== 'groups') {
    showReview = function () {
      closePickSizes();
      if (SLOTS.length !== targetBundle()) lockTier();
      showAspect();
    };
    hideAspect = function () { showDiscovery(); };
  }
  function sync() {
    document.querySelectorAll('#btnGoReview, #curReviewBtn, #groupsReviewAccess').forEach(button => {
      if (button.textContent !== 'Continue →') button.textContent = 'Continue →';
      button.removeAttribute('data-tip');
    });
    const back = document.getElementById('groupsCartBack');
    if (back && back.textContent !== '← Back to Discovery') back.textContent = '← Back to Discovery';
    document.querySelectorAll('.phone-forward, .phone-review').forEach(button => {
      if (/review/i.test(button.textContent)) button.textContent = 'Continue →';
    });
    document.querySelectorAll('.phone-curator, .revision-curator-icon').forEach(button => {
      if (button.textContent !== 'Choose effects') button.textContent = 'Choose effects';
      if (button.getAttribute('aria-label') !== 'Choose effects') button.setAttribute('aria-label', 'Choose effects');
    });
    document.querySelectorAll('[aria-label="Back to Review"]').forEach(button => button.setAttribute('aria-label', 'Back to Discovery'));
  }
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  sync();
})();
