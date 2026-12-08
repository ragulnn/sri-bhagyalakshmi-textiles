/**
 * Event dispatcher. Replaces the inline onclick/onsubmit/... attributes so the page can run under a
 * Content-Security-Policy with `script-src 'self'` and `script-src-attr 'none'`.
 *
 * SECURITY: the only functions this can ever call are the names in ALLOWED below. It never evaluates
 * text, and never looks up an arbitrary global. So even if an attacker managed to inject a
 * data-on-click="..." attribute into the page, they could only trigger one of these existing UI actions,
 * with JSON arguments, not run their own code. (tests/csp-lint.test.mjs checks that every name here is
 * a real function and that every name the page uses is listed.)
 *
 * Attributes (TYPE is click, change, input, submit, keydown, mousemove or error):
 *   data-on-TYPE="actionName"       which action to run
 *   data-args-TYPE='[...]'          JSON arguments; {"$":"this"|"event"|"value"} stand for the element,
 *                                   the DOM event and element.value
 *   data-stop-TYPE / data-prevent-TYPE   stop propagation / cancel the default action
 */
(function () {
  'use strict';

  const ALLOWED = new Set([
  "addSavedAddress",
  "addToBag",
  "adminAddCollection",
  "adminAddColourVariant",
  "adminAddImageUrl",
  "adminAddSaree",
  "adminCopyWhatsappLink",
  "adminPresetColour",
  "adminRemoveCollection",
  "adminRemoveColourRow",
  "adminRemoveImage",
  "adminRemoveSaree",
  "adminSetEnquiryStatus",
  "adminToggleAvailable",
  "adminToggleFeatured",
  "adminUpdateContactEmail",
  "adminUpdateWhatsapp",
  "adminUpdateWhatsappNumber",
  "beginAdminMfaSetup",
  "cancelAdminMfaChallenge",
  "closeAccountModal",
  "closeAdminPortal",
  "closeHeroDetail",
  "closeMobileMore",
  "closeSareeModal",
  "closeSearchModal",
  "copyAdminMfaBackupCodes",
  "copyAdminMfaSecret",
  "disableAdminMfa",
  "dismissAdminMfaBackupCodes",
  "dismissPreloader",
  "enableAdminMfa",
  "enquireOnWhatsApp",
  "filterAdminPatrons",
  "filterByCategory",
  "filterByColour",
  "handleCatalogSearch",
  "handlePatronAuth",
  "heroSpotlightAddToBag",
  "imgFallback",
  "jumpHeroRingTo",
  "loadAdminEnquiries",
  "loadLessSarees",
  "loadMoreSarees",
  "mobileBackToStore",
  "modalAddToBag",
  "modalGalleryGo",
  "modalGalleryNav",
  "moreOpenAccount",
  "moreOpenCart",
  "moreOpenSearch",
  "moreOpenWishlist",
  "moreScrollTop",
  "nudgeHeroRing",
  "openAccountModal",
  "openSareeModal",
  "openSareeOnEnter",
  "openSearchModal",
  "previewAdminImages",
  "proceedToWhatsAppCheckout",
  "removeCartLine",
  "renderQuickSearchResults",
  "resetCatalogFilters",
  "resetStoreDefaults",
  "sbtScrollToId",
  "searchPickSaree",
  "selectHeroRingColour",
  "selectModalSwatch",
  "setColourFilterExpanded",
  "setReviewRating",
  "showSelectedPatron",
  "showToast",
  "signOutPatron",
  "submitReviewOrRecommendation",
  "submitWholesaleEnquiry",
  "toggleCartDrawer",
  "toggleMobileMore",
  "togglePatronAuthMode",
  "toggleModalWishlist",
  "toggleWishlist",
  "toggleWishlistDrawer",
  "updateCartQty",
  "updateSpotlight",
  "verifyAdminLogin",
  "verifyAdminSecondFactor",
  "wishlistMoveToBag"
]);

  const TYPES = ['click', 'change', 'input', 'submit', 'keydown', 'mousemove'];

  function resolve(name) {
    return ALLOWED.has(name) && typeof window[name] === 'function' ? window[name] : null;
  }

  function readArgs(el, type, ev) {
    let args = [];
    try {
      args = JSON.parse(el.getAttribute('data-args-' + type) || '[]');
    } catch (e) {
      args = [];
    }
    if (!Array.isArray(args)) return [];
    return args.map(function (a) {
      if (a && typeof a === 'object' && typeof a.$ === 'string') {
        if (a.$ === 'this') return el;
        if (a.$ === 'event') return ev;
        if (a.$ === 'value') return el.value;
        return undefined;
      }
      return a;
    });
  }

  /** Runs the action on one element. Returns true when propagation must stop. */
  function invoke(el, type, ev) {
    const name = el.getAttribute('data-on-' + type);
    const fn = resolve(name);
    if (!fn) {
      console.warn('Ignored unknown or disallowed action:', name);
      return false;
    }
    if (el.hasAttribute('data-prevent-' + type)) ev.preventDefault();
    fn.apply(el, readArgs(el, type, ev)); // `this` is the element, like the inline handlers it replaces
    if (el.hasAttribute('data-stop-' + type)) {
      ev.stopPropagation();
      return true;
    }
    return false;
  }

  // One listener per event type on the document, walking up from the target like normal bubbling.
  TYPES.forEach(function (type) {
    document.addEventListener(type, function (ev) {
      let el = ev.target instanceof Element ? ev.target : null;
      while (el) {
        if (el.hasAttribute('data-on-' + type) && invoke(el, type, ev)) break;
        el = el.parentElement;
      }
    });
  });

  // Image load failures do not bubble, so catch them while the event travels down.
  document.addEventListener(
    'error',
    function (ev) {
      const t = ev.target;
      if (t instanceof HTMLImageElement && t.hasAttribute('data-on-error')) invoke(t, 'error', ev);
    },
    true
  );

  // Images that already failed before this script ran would otherwise never get their fallback.
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('img[data-on-error]').forEach(function (img) {
      if (img.complete && img.getAttribute('src') && img.naturalWidth === 0) invoke(img, 'error', new Event('error'));
    });
  });
})();
