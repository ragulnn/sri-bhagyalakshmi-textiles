(function () {
  const modal = document.getElementById('searchModal');
  const panel = modal && modal.firstElementChild;
  if (!modal || !panel) return;
  // Stop events at the overlay in both capture and bubble phases. The hero ring
  // listens on window, so the ring itself also checks the open-state guard.
  ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','wheel'].forEach(type => {
    modal.addEventListener(type, event => event.stopPropagation(), { capture: true, passive: type.startsWith('touch') || type === 'wheel' });
  });
  modal.addEventListener('click', event => {
    if (event.target === modal) closeSearchModal();
  });
  panel.addEventListener('click', event => event.stopPropagation());
  // Swipe down on the search header to dismiss the search sheet. Gestures in
  // the results list remain normal scrolling and never reach the hero carousel.
  const header = panel.firstElementChild;
  if (header) {
    let startY = null;
    let startX = null;
    header.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      startY = event.clientY;
      startX = event.clientX;
    });
    header.addEventListener('pointerup', event => {
      if (startY === null) return;
      const dy = event.clientY - startY;
      const dx = event.clientX - startX;
      if (dy > 85 && Math.abs(dy) > Math.abs(dx) * 1.2) closeSearchModal();
      startY = startX = null;
    });
    header.addEventListener('pointercancel', () => { startY = startX = null; });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
      event.preventDefault(); closeSearchModal();
    }
  });
  // A horizontal swipe inside search must never be interpreted as a hero-ring drag.
  modal.addEventListener('touchstart', () => {
    if (typeof ringDragging !== 'undefined') ringDragging = false;
    if (typeof ringIsDragGesture !== 'undefined') ringIsDragGesture = false;
    if (typeof ringPointerId !== 'undefined') ringPointerId = null;
  }, { passive: true });

  // Android left-edge swipe is the browser Back gesture → popstate only.
  // Do NOT call closeSearchModal()/history.back() here or Back fires twice and leaves the site.
  // Desktop trackpad horizontal swipe is handled below via wheel.


  // Precision touchpad horizontal two-finger swipe: dismiss Search UI only
  // (no history.back — avoids double-step with browser overscroll navigation).
  let horizontalWheel = 0, wheelTimer = null;
  document.addEventListener('wheel', event => {
    if (modal.classList.contains('hidden')) return;
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.2) return;
    horizontalWheel += event.deltaX;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { horizontalWheel = 0; }, 180);
    if (Math.abs(horizontalWheel) >= 110) {
      horizontalWheel = 0;
      if (window.SBTNav) window.SBTNav.hideOverlay('search');
      else hideSearchModalNow();
    }
  }, { passive: true, capture: true });
})();
