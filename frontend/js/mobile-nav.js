function sbtScrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (typeof closeMobileMore === 'function') closeMobileMore();
  // Prefer CSS scroll-margin; still compute offset for older WebViews
  const sticky = document.getElementById('stickyNav');
  const stickyH = sticky && !sticky.classList.contains('pointer-events-none')
    ? sticky.getBoundingClientRect().height + 12
    : 80;
  const top = el.getBoundingClientRect().top + window.pageYOffset - stickyH;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  try {
    history.replaceState(history.state, '', location.pathname + location.search + '#' + id);
  } catch (_) {}
}

function mobileBackToStore() {
  // Dismiss only the top overlay (uses history when our state is on top).
  if (window.SBTNav) {
    if (window.SBTNav.isSearchOpen()) { closeSearchModal(); return; }
    if (window.SBTNav.isProductOpen()) { closeSareeModal(); return; }
    if (window.SBTNav.isAccountOpen()) { closeAccountModal(); return; }
    if (window.SBTNav.isCartOpen()) { toggleCartDrawer(false); return; }
    if (window.SBTNav.isWishlistOpen()) { toggleWishlistDrawer(false); return; }
  }
  closeMobileMore();
  if (typeof closeSearchModal === 'function') closeSearchModal();
  if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
  if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
  if (typeof closeAccountModal === 'function') closeAccountModal();
  if (typeof closeSareeModal === 'function') closeSareeModal();
  document.body.classList.remove('overflow-hidden');
}
function toggleMobileMore() {
  const panel = document.getElementById('sbtMobileMorePanel');
  const button = document.getElementById('sbtMobileMoreButton');
  if (!panel) return;
  // The More panel also behaves like a navigation destination, not a layer
  // stacked over Search, Saved, Bag, or Account.
  if (typeof closeSearchModal === 'function') closeSearchModal();
  if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
  if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
  if (typeof closeAccountModal === 'function') closeAccountModal();
  const open = !panel.classList.contains('is-open');
  panel.classList.toggle('is-open', open);
  if (button) button.setAttribute('aria-expanded', String(open));
}
function closeMobileMore() {
  const panel = document.getElementById('sbtMobileMorePanel');
  const button = document.getElementById('sbtMobileMoreButton');
  if (panel) panel.classList.remove('is-open');
  if (button) button.setAttribute('aria-expanded', 'false');
  // Tapping another bottom-nav item must dismiss every previous overlay.
  if (typeof closeSearchModal === 'function') closeSearchModal();
  if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
  if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
  if (typeof closeAccountModal === 'function') closeAccountModal();
}
document.addEventListener('click', function(event) {
  const panel = document.getElementById('sbtMobileMorePanel');
  const button = document.getElementById('sbtMobileMoreButton');
  if (panel && panel.classList.contains('is-open') && !panel.contains(event.target) && !button.contains(event.target)) closeMobileMore();
});
