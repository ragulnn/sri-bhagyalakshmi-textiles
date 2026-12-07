/* ---------------------------------------------------------------------------------------------
 * Event wiring (Content-Security-Policy friendly).
 * The page forbids inline event-handler attributes, so templates describe a click with data
 * attributes instead, e.g. ${act('click', 'openSareeModal', [saree.id])}. js/actions.js listens for the
 * events and runs only functions on its allowlist. Arguments travel as JSON in an escaped attribute,
 * so names containing quotes or markup can never break out of the attribute.
 * Arguments and flags are scoped by event type (data-args-click, data-stop-click, ...) because one
 * element can have several handlers (e.g. mousemove and click) with different arguments.
 * ------------------------------------------------------------------------------------------- */
function act(type, name, args, flags) {
  let attrs = `data-on-${type}="${name}"`;
  if (args && args.length) attrs += ` data-args-${type}="${escapeHtml(JSON.stringify(args))}"`;
  if (flags && flags.stop) attrs += ` data-stop-${type}="1"`;
  if (flags && flags.prevent) attrs += ` data-prevent-${type}="1"`;
  return attrs;
}

const RING_COLOURS = [
 {
 name: 'Haldi Gold',
 hex: '#D4A838',
 filter: 'sepia(0.24) hue-rotate(-14deg) saturate(1.2) brightness(1.03)',
 sheen: 'linear-gradient(140deg, rgba(212,168,56,.44), rgba(255,235,175,.18))'
 },
 {
 name: 'Sindoor Crimson',
 hex: '#8E1B20',
 filter: 'saturate(1.06) contrast(1.03)',
 sheen: 'linear-gradient(140deg, rgba(142,27,32,.42), rgba(212,168,56,.18))'
 },
 {
 name: 'Mayil Emerald',
 hex: '#14533C',
 filter: 'hue-rotate(148deg) saturate(0.96) contrast(1.04)',
 sheen: 'linear-gradient(140deg, rgba(20,83,60,.46), rgba(75,165,130,.18))'
 },
 {
 name: 'Rani Rose',
 hex: '#A61C4C',
 filter: 'hue-rotate(-24deg) saturate(1.18) contrast(1.02)',
 sheen: 'linear-gradient(140deg, rgba(166,28,76,.42), rgba(242,155,186,.2))'
 }
 ];

 const DEFAULT_SAREES = [
 {
 id: 'sbt-kc-01',
 title: 'Sindoor Bridal Temple Korvai',
 cluster: 'Kanchipuram',
 price: 24800,
 sareeId: 'SBT-KC-2026-4101',
 weave: '3-Ply Mulberry Pattu • Silver-Gold Zari',
 defaultRingColour: 1,
 featured: true,
 badge: 'Master Loom Signature',
 image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #8B1E24 0%, #581016 60%, #C69338 100%)',
 swatches: [
 { name: 'Sindoor Crimson', hex: '#8E1B20' },
 { name: 'Temple Gold', hex: '#D4A838' },
 { name: 'Deep Maroon', hex: '#4E0D12' }
 ]
 },
 {
 id: 'sbt-el-02',
 title: 'Elampillai Swarna Rekha Soft Pattu',
 cluster: 'Elampillai',
 price: 11900,
 sareeId: 'SBT-EL-2026-4108',
 weave: '2-Ply Mulberry Pattu • Tissue Zari Buttas',
 defaultRingColour: 0,
 featured: true,
 badge: 'Elampillai Guild',
 image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #D9A441 0%, #9E6B16 62%, #F1D384 100%)',
 swatches: [
 { name: 'Champagne Gold', hex: '#DFBA5E' },
 { name: 'Turmeric Yellow', hex: '#C88A1E' },
 { name: 'Kumkum Red', hex: '#9E2228' }
 ]
 },
 {
 id: 'sbt-kc-03',
 title: 'Mayil Chakram Emerald & Zari Pattu',
 cluster: 'Kanchipuram',
 price: 21500,
 sareeId: 'SBT-KC-2026-4115',
 weave: '3-Ply Mulberry Pattu • Jacquard Peacock Medallions',
 defaultRingColour: 2,
 featured: true,
 badge: 'Heirloom Edition',
 image: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #14533C 0%, #0D3526 62%, #D4A94E 100%)',
 swatches: [
 { name: 'Peacock Emerald', hex: '#14533C' },
 { name: 'Antique Zari', hex: '#C69A32' },
 { name: 'Rani Pink', hex: '#A61C4C' }
 ]
 },
 {
 id: 'sbt-dh-04',
 title: 'Dharmavaram Bridal Amber & Wine',
 cluster: 'Dharmavaram',
 price: 17400,
 sareeId: 'SBT-DH-2026-4122',
 weave: 'Heavy Bridal Pattu • Broad Contrast Border',
 defaultRingColour: 3,
 featured: true,
 badge: 'Muhurtham Pick',
 image: 'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #A61C4C 0%, #5A1426 62%, #D4A838 100%)',
 swatches: [
 { name: 'Saffron Amber', hex: '#C96A1B' },
 { name: 'Mulberry Wine', hex: '#5A1426' },
 { name: 'Pure Gold', hex: '#D4A838' }
 ]
 },
 {
 id: 'sbt-gd-05',
 title: 'Gadwal Kuttu Ivory & Sindoor Border',
 cluster: 'Gadwal',
 price: 15800,
 sareeId: 'SBT-GD-2026-4130',
 weave: 'Sico-Silk Body • Pure Kanchi Silk Kuttu Border',
 defaultRingColour: 1,
 featured: true,
 badge: 'Kuttu Interlock',
 image: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #9E2228 0%, #5B1218 60%, #D9A441 100%)',
 swatches: [
 { name: 'Raw Tussar Ivory', hex: '#EFE5D1' },
 { name: 'Sindoor Red', hex: '#8B1A20' },
 { name: 'Burnished Gold', hex: '#B88924' }
 ]
 },
 {
 id: 'sbt-el-06',
 title: 'Elampillai Neelambari Midnight Zari',
 cluster: 'Elampillai',
 price: 13200,
 sareeId: 'SBT-EL-2026-4139',
 weave: '2-Ply Mulberry Pattu • Silver-Gold Floral Jaal',
 defaultRingColour: 0,
 featured: true,
 badge: 'Evening Reception',
 image: 'https://images.unsplash.com/photo-1583391733981-8b530b760347?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #1B2845 0%, #0E172A 60%, #D4A838 100%)',
 swatches: [
 { name: 'Neelambari Indigo', hex: '#1B2845' },
 { name: 'Zari Gold', hex: '#D4A838' },
 { name: 'Lotus Rose', hex: '#B5385A' }
 ]
 },
 {
 id: 'sbt-kc-07',
 title: 'Kanchipuram Vairaoosi Lotus Pink',
 cluster: 'Kanchipuram',
 price: 23200,
 sareeId: 'SBT-KC-2026-4144',
 weave: '3-Ply Mulberry Pattu • Needle-Fine Zari Stripes',
 defaultRingColour: 3,
 featured: true,
 badge: 'Vairaoosi Craft',
 image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #C23B67 0%, #7C1B3D 62%, #E8C068 100%)',
 swatches: [
 { name: 'Lotus Pink', hex: '#C23B67' },
 { name: 'Mustard Gold', hex: '#C79628' },
 { name: 'Forest Green', hex: '#1B4D38' }
 ]
 },
 {
 id: 'sbt-ct-08',
 title: 'Chettinad & Salem Korvai Cotton',
 cluster: 'Cotton',
 price: 4850,
 sareeId: 'SBT-CT-2026-4160',
 weave: '100s Combed Cotton • Temple Zari Border',
 defaultRingColour: 2,
 featured: true,
 badge: 'Pure Cotton',
 image: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=900&q=85',
 fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
 fallbackGrad: 'linear-gradient(145deg, #1E5641 0%, #103225 60%, #D4A838 100%)',
 swatches: [
 { name: 'Peacock Teal', hex: '#14533C' },
 { name: 'Kumkum Border', hex: '#8E1B20' },
 { name: 'Ochre Gold', hex: '#D4A838' }
 ]
 }
 ];

 // What the browser keeps: only the bag and wishlist of a visitor who has not signed in yet, and the sign-in token.
 // Everything else (catalogue, collections, customers, contact details, admin controls) lives in the database.
 const STORAGE_KEYS = {
 CART: 'sbt_unified_cart_v1',
 WISHLIST: 'sbt_unified_wishlist_v1',
 SESSION: 'sbt_unified_session_v1'
 };

 // Older versions kept these in the browser. They are read once so the owner can move the catalogue into the
 // database, then removed.
 const LEGACY_KEYS = {
 SAREES: ['sbt_unified_sarees_v3', 'sbt_unified_sarees_v2'],
 COLLECTIONS: 'sbt_unified_collections_v1',
 OTHER: ['sbt_unified_user_v1', 'sbt_unified_all_users_v1', 'sbt_unified_whatsapp_v1', 'sbt_unified_whatsapp_link_v1', 'sbt_unified_contact_email_v1']
 };

 const DEFAULT_COLLECTIONS = ['Kanchipuram', 'Elampillai', 'Dharmavaram', 'Gadwal', 'Cotton'];

 const state = {
 sarees: [],
 cart: [],
 wishlist: [],
 currentUser: null,
 customerToken: null,
 authMode: 'login',
 allUsers: [],
 enquiries: [],
 whatsappNumber: '918072951729',
 whatsappLink: 'https://wa.me/918072951729',
 contactEmail: 'hello@sribhagyalakshmitextiles.com',
 activeCategory: 'All',
 catalogSearch: '',
 adminUnlocked: false,
 adminToken: null,
 adminChallenge: null,
 collections: DEFAULT_COLLECTIONS.slice(),
 catalogueReady: false,
 serverCatalogueEmpty: false,
 legacyCatalogue: null,
 reviewRating: 3
 };

 function formatINR(num) {
 return '₹' + Number(num || 0).toLocaleString('en-IN');
 }

 function getSareeIdentifier(saree) {
 return (saree && (saree.sareeId || saree.silkMarkId)) || 'SBT-2026';
 }

 function normalizeSareeRecord(s) {
 const sid = s.sareeId || s.silkMarkId || 'SBT-2026';
 let images = Array.isArray(s.images) ? s.images.filter(Boolean) : [];
 if (!images.length && s.image) images = [s.image];
 if (!images.length && s.fallbackImage) images = [s.fallbackImage];
 const primary = images[0] || s.image || s.fallbackImage || '';
 return {
 ...s,
 sareeId: sid,
 images,
 image: primary,
 featured: s.featured !== false,
 available: s.available !== false
 };
 }

 function readLocalJson(key) {
 try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; }
 }

 function removeLocal(keys) {
 try { [].concat(keys).forEach((k) => localStorage.removeItem(k)); } catch (err) {}
 }

 function loadState() {
 state.sarees = DEFAULT_SAREES.map(normalizeSareeRecord);
 state.collections = DEFAULT_COLLECTIONS.slice();

 const cart = readLocalJson(STORAGE_KEYS.CART);
 state.cart = Array.isArray(cart)
 ? cart.filter((l) => l && typeof l.id === 'string' && Number.isInteger(l.qty) && l.qty > 0).map((l) => ({ id: l.id, colour: typeof l.colour === 'string' ? l.colour : '', qty: Math.min(99, l.qty) }))
 : [];
 const wish = readLocalJson(STORAGE_KEYS.WISHLIST);
 state.wishlist = Array.isArray(wish) ? wish.map(String).filter(Boolean) : [];
 try { state.customerToken = localStorage.getItem(STORAGE_KEYS.SESSION) || null; } catch (err) { state.customerToken = null; }

 // A catalogue the owner built in this browser with an older version: keep it aside until it is moved to the database.
 const oldSarees = LEGACY_KEYS.SAREES.map(readLocalJson).find((v) => Array.isArray(v) && v.length);
 if (oldSarees) {
 const oldCols = readLocalJson(LEGACY_KEYS.COLLECTIONS);
 state.legacyCatalogue = { sarees: oldSarees, collections: Array.isArray(oldCols) && oldCols.length ? oldCols : null };
 }
 // Demo customers and contact details from older versions are not needed any more.
 removeLocal(LEGACY_KEYS.OTHER);
 syncPublicContactEmail();
 }

 // The browser copy is only for a visitor who is not signed in. Once signed in, the bag and wishlist are in the database.
 function persistState() {
 const signedIn = !!(state.customerToken && state.currentUser);
 try {
 if (signedIn) {
 removeLocal([STORAGE_KEYS.CART, STORAGE_KEYS.WISHLIST]);
 } else {
 localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
 localStorage.setItem(STORAGE_KEYS.WISHLIST, JSON.stringify(state.wishlist));
 }
 } catch (err) {}
 scheduleAccountSync();
 scheduleCatalogueSync();
 }

 /* ----------------------------- talking to the server ----------------------------- */

 async function customerApi(path, options = {}) {
 const headers = { ...(options.headers || {}) };
 if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
 if (state.customerToken) headers.Authorization = `Bearer ${state.customerToken}`;
 const response = await fetch(`/api${path}`, { ...options, headers, cache: 'no-store' });
 const data = await response.json().catch(() => ({}));
 if (!response.ok) {
 const err = new Error(data.error || `Request failed (${response.status})`);
 err.status = response.status;
 throw err;
 }
 return data;
 }

 let lastCatalogueSnap = '';
 let catalogueTimer = null;
 const catalogueSnapshot = () => JSON.stringify({ sarees: state.sarees, collections: state.collections });

 // Saves the catalogue to the database a moment after the admin stops editing. Nothing is sent for visitors.
 function scheduleCatalogueSync() {
 if (!state.adminToken || !state.catalogueReady) return;
 if (catalogueSnapshot() === lastCatalogueSnap) return;
 clearTimeout(catalogueTimer);
 catalogueTimer = setTimeout(saveCatalogueNow, 600);
 }

 async function saveCatalogueNow() {
 clearTimeout(catalogueTimer);
 catalogueTimer = null;
 if (!state.adminToken || !state.catalogueReady) return false;
 const snap = catalogueSnapshot();
 if (snap === lastCatalogueSnap) return true;
 try {
 await adminApi('/admin/storefront', { method: 'PUT', body: JSON.stringify({ sarees: state.sarees, collections: state.collections }) });
 lastCatalogueSnap = snap;
 state.serverCatalogueEmpty = false;
 return true;
 } catch (error) {
 showToast('Catalogue not saved', error.message || 'Please try again.', 'sindoor');
 return false;
 }
 }

 let lastAccountSnap = '';
 let accountTimer = null;
 const accountCart = () => state.cart.map((l) => ({ id: String(l.id), colour: l.colour || '', qty: l.qty }));
 const accountSnapshot = () => JSON.stringify({ cart: accountCart(), fav: state.wishlist.map(String) });

 // A signed-in customer's bag and wishlist are saved to their account a moment after each change.
 function scheduleAccountSync() {
 if (!state.customerToken || !state.currentUser) return;
 if (accountSnapshot() === lastAccountSnap) return;
 clearTimeout(accountTimer);
 accountTimer = setTimeout(saveAccountNow, 500);
 }

 async function saveAccountNow() {
 if (!state.customerToken || !state.currentUser) return;
 const snap = accountSnapshot();
 try {
 await customerApi('/me/cart', { method: 'PUT', body: JSON.stringify({ items: accountCart() }) });
 await customerApi('/me/favourites', { method: 'PUT', body: JSON.stringify({ ids: state.wishlist.map(String) }) });
 lastAccountSnap = snap;
 } catch (error) {
 if (error.status === 401) endCustomerSession(false);
 }
 }

 async function loadServerData() {
 try {
 const response = await fetch('/api/storefront', { cache: 'no-store' });
 if (response.ok) {
 const data = await response.json();
 if (Array.isArray(data.sarees) && data.sarees.length) {
 state.sarees = data.sarees.map(normalizeSareeRecord);
 if (Array.isArray(data.collections) && data.collections.length) state.collections = data.collections;
 state.serverCatalogueEmpty = false;
 // The database already has the catalogue, so an old browser copy is no longer needed.
 if (state.legacyCatalogue) { removeLocal(LEGACY_KEYS.SAREES.concat(LEGACY_KEYS.COLLECTIONS)); state.legacyCatalogue = null; }
 } else {
 state.serverCatalogueEmpty = true;
 }
 lastCatalogueSnap = catalogueSnapshot();
 // Only now may the admin's edits be saved, so a failed load can never overwrite the database with the starter catalogue.
 state.catalogueReady = true;
 }
 } catch (err) { /* the page shows the starter catalogue; nothing is saved until the catalogue has loaded */ }

 try {
 const response = await fetch('/api/settings', { cache: 'no-store' });
 const data = response.ok ? await response.json() : null;
 const contact = data?.settings?.contact || {};
 if (contact.whatsappLink) state.whatsappLink = contact.whatsappLink;
 if (contact.whatsappNumber) state.whatsappNumber = String(contact.whatsappNumber).replace(/\D/g, '');
 if (contact.email) state.contactEmail = contact.email;
 } catch (err) {}

 if (state.customerToken) await loadAccount();
 }

 function refreshStorefront() {
 syncWhatsappLinkPreview();
 syncPublicContactEmail();
 buildHeroRing();
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 updateBagAndWishlistUI();
 syncAccountModalUI();
 }

 /* ----------------------------------- photos ----------------------------------- */

 // Sends one photo to the server, which checks it and stores it. Returns the link to use in the catalogue.
 async function uploadAdminImage(file) {
 if (!state.adminToken) throw new Error('Admin session expired. Please sign in again.');
 const response = await fetch('/api/admin/upload', {
 method: 'POST',
 headers: { 'Content-Type': file.type || 'application/octet-stream', Authorization: `Bearer ${state.adminToken}` },
 body: file,
 cache: 'no-store'
 });
 const data = await response.json().catch(() => ({}));
 if (!response.ok || !data.url) throw new Error(data.error || `Upload failed (${response.status})`);
 return data.url;
 }

 function dataUrlToBlob(url) {
 const m = /^data:([^;,]+);base64,(.*)$/.exec(url);
 if (!m) return null;
 const bin = atob(m[2]);
 const bytes = new Uint8Array(bin.length);
 for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
 return new Blob([bytes], { type: m[1] });
 }

 // Moves a catalogue the owner built in this browser (photos pasted in as data) into the database.
 async function offerLegacyCatalogueImport() {
 const old = state.legacyCatalogue;
 if (!old || !state.catalogueReady || !state.serverCatalogueEmpty || !state.adminToken) return;
 const ok = window.confirm(`This browser still holds a catalogue of ${old.sarees.length} designs from an older version.\n\nMove it into the shared database now? Every visitor will then see it.`);
 if (!ok) return;
 showToast('Moving your catalogue', 'Uploading photos, please wait.');
 const cache = new Map();
 const move = async (u) => {
 if (typeof u !== 'string' || !u.startsWith('data:')) return u;
 if (!cache.has(u)) {
 const blob = dataUrlToBlob(u);
 cache.set(u, blob ? await uploadAdminImage(blob) : '');
 }
 return cache.get(u);
 };
 const moveList = async (list) => (Array.isArray(list) ? (await Promise.all(list.map(move))).filter(Boolean) : list);
 try {
 const sarees = [];
 for (const raw of old.sarees) {
 const s = normalizeSareeRecord(raw);
 s.images = await moveList(s.images);
 s.image = (await move(s.image)) || s.images[0] || '';
 if (s.fallbackImage) s.fallbackImage = await move(s.fallbackImage);
 if (Array.isArray(s.swatches)) {
 for (const w of s.swatches) if (w && w.images) w.images = await moveList(w.images);
 }
 sarees.push(s);
 }
 state.sarees = sarees;
 if (old.collections) state.collections = old.collections;
 if (await saveCatalogueNow()) {
 removeLocal(LEGACY_KEYS.SAREES.concat(LEGACY_KEYS.COLLECTIONS));
 state.legacyCatalogue = null;
 refreshStorefront();
 renderAdminDashboard();
 showToast('Catalogue moved to the database', `${sarees.length} designs are now live for everyone.`);
 }
 } catch (error) {
 showToast('Could not move the catalogue', error.message || 'Please try again.', 'sindoor');
 }
 }

 function syncPublicContactEmail() {
 const email = state.contactEmail || 'hello@sribhagyalakshmitextiles.com';
 ['publicContactEmail', 'footerContactEmail'].forEach((id) => {
 const el = document.getElementById(id);
 if (!el) return;
 el.textContent = email;
 el.href = 'mailto:' + email;
 });
 }

 function isValidEmail(v) {
 return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
 }

 // Accepts Indian mobile (10 digits / +91) or international with country code
 function isValidPhone(v) {
 const digits = String(v || '').replace(/\D/g, '');
 if (digits.length === 10 && /^[6-9]/.test(digits)) return true; // IN mobile
 if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]/.test(digits)) return true;
 if (digits.length >= 10 && digits.length <= 15) return true; // general intl
 return false;
 }

 // Escapes text before it is placed into innerHTML. Use for anything a person typed or an admin entered.
 function escapeHtml(value) {
 return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
 }

 function showToast(title, subtitle = '', tone = 'gold') {
 const container = document.getElementById('toastContainer');
 const toast = document.createElement('div');
 const borderClass = tone === 'sindoor' ? 'border-sindoor-600/40' : 'border-zari-500/45';
 toast.className = `pointer-events-auto rounded-2xl bg-[#1D1511]/95 backdrop-blur-md text-tussar-50 px-4 py-3 shadow-2xl border ${borderClass} flex items-start gap-3 transform transition-all duration-300 translate-y-2 opacity-0`;
 toast.innerHTML = `
 <span class="w-2.5 h-2.5 rounded-full bg-zari-400 mt-1.5 shrink-0"></span>
 <div class="flex-1 text-xs">
 <p class="font-semibold text-white">${escapeHtml(title)}</p>
 ${subtitle ? `<p class="text-tussar-200/75 mt-0.5">${escapeHtml(subtitle)}</p>` : ''}
 </div>
 `;
 container.appendChild(toast);
 requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));
 setTimeout(() => {
 toast.classList.add('opacity-0', 'translate-y-2');
 setTimeout(() => toast.remove(), 300);
 }, 3200);
 }

 function dismissPreloader() {
 const el = document.getElementById('sbtPreloader');
 if (!el || el.dataset.dismissed) return;
 el.dataset.dismissed = 'true';
 el.classList.add('opacity-0', 'scale-[1.02]', 'pointer-events-none');
 // Reveal the fixed mobile navigation only after the brand/logo intro finishes.
 setTimeout(() => {
   el.remove();
   const mobileNav = document.getElementById('sbtMobileNav');
   if (mobileNav) {
     mobileNav.classList.remove('sbt-mobile-nav-pending');
     mobileNav.classList.add('sbt-mobile-nav-ready');
     mobileNav.setAttribute('aria-hidden', 'false');
   }
 }, 720);
 runHeroSplitTextAnimation();
 }

 function runHeroSplitTextAnimation() {
 const headline = document.getElementById('heroHeadline');
 if (!headline || typeof anime === 'undefined') return;

 const walkNodes = (node) => {
 if (node.nodeType === Node.TEXT_NODE) {
 const text = node.textContent;
 if (!text.trim()) return;
 const frag = document.createDocumentFragment();
 text.split(/(\s+)/).forEach((part) => {
 if (/^\s+$/.test(part)) {
 frag.appendChild(document.createTextNode(part));
 } else {
 const wordSpan = document.createElement('span');
 wordSpan.className = 'split-word';
 part.split('').forEach((ch) => {
 const chSpan = document.createElement('span');
 chSpan.className = 'split-char';
 chSpan.textContent = ch;
 wordSpan.appendChild(chSpan);
 });
 frag.appendChild(wordSpan);
 }
 });
 node.parentNode.replaceChild(frag, node);
 } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'BR') {
 Array.from(node.childNodes).forEach(walkNodes);
 }
 };

 walkNodes(headline);

 anime({
 targets: '#heroHeadline .split-char',
 opacity: [0, 1],
 translateY: [24, 0],
 rotateX: [40, 0],
 duration: 820,
 delay: anime.stagger(22),
 easing: 'easeOutExpo'
 });
 }

 // -----------------------------------------------------------------------
 // CONTINUOUS 360° REVOLVING ELLIPTICAL 3D SAREE RING (ALL SAREES + CENTER POP-OUT)
 // -----------------------------------------------------------------------
 const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

 function getRingCount() {
 return Math.max(1, ringNodes.length || state.sarees.length);
 }

 function getRingStep() {
 return (Math.PI * 2) / getRingCount();
 }

 function getRingOmega() {
 return getRingStep() / 4.8;
 }

 let ringBase = 0;
 let ringAutoWeight = 1;
 let ringFlingVel = 0;
 let ringHoverPaused = false;
 let ringDragging = false;
 let ringIsDragGesture = false;
 let ringPointerId = null;
 let ringLastX = 0;
 let ringLastMoveTime = 0;
 let ringAccumMove = 0;
 let ringSmoothV = 0;

 let ringActiveIdx = -1;
 let ringDetailD = 0;
 let ringDetailStart = 0;
 let ringDetailFrom = 0;
 let ringDetailTo = 0;
 let ringDetailAnim = false;
 let ringBounceStart = -1;
 let ringLastFrontIdx = 0;
 let currentRollStr = '01';
 let rollTimer = null;
 let spotAddResetTimer = null;

 let ringNodes = [];

 function easeInOutCubic(t) {
 return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
 }

 function getRingSarees() {
 const featured = state.sarees.filter((s) => s.featured !== false && s.available !== false);
 if (featured.length) return featured;
 // Fallback: first few available sarees so the ring is never empty
 const avail = state.sarees.filter((s) => s.available !== false);
 return (avail.length ? avail : state.sarees).slice(0, 8);
 }

 function buildHeroRing() {
 const nodesWrap = document.getElementById('heroRingNodes');
 const dotsWrap = document.getElementById('heroRingDots');
 const countTag = document.getElementById('heroLoomCountTag');
 if (!nodesWrap || !dotsWrap) return;

 const ringSarees = getRingSarees();
 if (countTag) countTag.textContent = `${ringSarees.length} HEIRLOOMS`;

 nodesWrap.innerHTML = '';
 ringNodes = [];

 ringSarees.forEach((saree, i) => {
 const swatches = getSareeSwatches(saree);
 // Prefer first available colour with photos, else first available, else 0
 let colourIdx = 0;
 const availIdx = swatches.findIndex((s) => s.available !== false);
 if (availIdx >= 0) colourIdx = availIdx;
 const photoIdx = swatches.findIndex((s) => s.available !== false && s.images && s.images.length);
 if (photoIdx >= 0) colourIdx = photoIdx;
 const sw = swatches[colourIdx] || {};
 const startSrc = (sw.images && sw.images[0]) || saree.image;
 const tint = findRingFilterForHex(sw.hex);
 const useTint = !(sw.images && sw.images[0]);

 const slot = document.createElement('div');
 slot.className = 'ring-slot';
 slot.setAttribute('role', 'button');
 slot.setAttribute('tabindex', '0');
 slot.setAttribute('aria-label', `${sw.name || ''} ${saree.title}`);

 slot.innerHTML = `
 <div class="ring-card-glass relative w-[166px] sm:w-[205px] lg:w-[228px] h-[226px] sm:h-[278px] lg:h-[310px] rounded-[22px] p-1.5 flex flex-col justify-between overflow-hidden group">
 <div class="relative w-full h-full rounded-[17px] overflow-hidden" style="background:${saree.fallbackGrad || '#581016'}">
 <img
 src="${startSrc}"
 ${act('error', 'imgFallback', [saree.fallbackImage || saree.image])}
 alt="${saree.title}"
 draggable="false"
 class="ring-main-img w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 pointer-events-none"
 style="${useTint ? `filter:${tint.filter}` : ''}"
 />
 <div class="ring-sheen" style="background:${useTint ? tint.sheen : 'transparent'}"></div>

 <div class="ring-art-swap">
 <img
 src="${startSrc}"
 ${act('error', 'imgFallback', [saree.fallbackImage || saree.image])}
 alt=""
 draggable="false"
 class="ring-swap-img w-full h-full object-cover"
 />
 <div class="ring-sheen ring-swap-sheen"></div>
 </div>

 <!-- Top Glass Cluster Tag -->
 <div class="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
 <span class="px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-md border border-black/10 text-[9.5px] font-mono uppercase tracking-wider text-black font-semibold shadow-2xs">
 ${saree.cluster}
 </span>
 <span class="w-6 h-6 rounded-full bg-white/85 backdrop-blur-md border border-black/10 flex items-center justify-center text-[10px] text-sindoor-700 font-bold">
 ✦
 </span>
 </div>

 <!-- Bottom Frosted Glass Price & Title Caption -->
 <div class="absolute bottom-2 left-2 right-2 px-3 py-2 rounded-xl bg-white/90 backdrop-blur-md border border-black/10 text-left pointer-events-none shadow-sm">
 <p class="font-serif text-sm sm:text-base font-bold text-black leading-tight truncate">${saree.title}</p>
 <div class="flex items-center justify-between mt-0.5">
 <span class="text-[11px] font-bold text-black">${formatINR(saree.price)}</span>
 <span class="text-[9.5px] font-mono uppercase tracking-wider text-neutral-500">Inspect</span>
 </div>
 </div>
 </div>
 </div>
 `;

 const frame = slot.querySelector('.ring-card-glass');
 const img = slot.querySelector('.ring-main-img');
 const sheen = slot.querySelector('.ring-sheen');
 const swapLayer = slot.querySelector('.ring-art-swap');
 const swapImg = slot.querySelector('.ring-swap-img');
 const swapSheen = slot.querySelector('.ring-swap-sheen');

 slot.addEventListener('pointerenter', () => {
 ringHoverPaused = true;
 if (ringActiveIdx === -1 && !ringDragging) updateRollingIndex(i);
 });
 slot.addEventListener('pointerleave', () => {
 ringHoverPaused = false;
 });
 slot.addEventListener('click', (e) => {
 if (ringIsDragGesture) return;
 e.stopPropagation();
 if (ringActiveIdx === -1 || ringActiveIdx !== i) {
 openHeroDetail(i);
 }
 });
 slot.addEventListener('keydown', (e) => {
 if ((e.key === 'Enter' || e.key === ' ') && ringActiveIdx === -1) {
 e.preventDefault();
 openHeroDetail(i);
 }
 });

 nodesWrap.appendChild(slot);
 ringNodes.push({ el: slot, frame, img, sheen, swapLayer, swapImg, swapSheen, saree, colourIdx });
 });

 dotsWrap.innerHTML = ringSarees.map((_, idx) => `
 <button
 type="button"
 ${act('click', 'jumpHeroRingTo', [idx])}
 aria-label="Revolve to saree ${idx + 1}"
 class="h-2 rounded-full transition-all duration-300 ${idx === 0 ? 'w-6 bg-sindoor-700' : 'w-2 bg-stone-900/25 hover:bg-stone-900/50'}"
 ></button>
 `).join('');

 updateRollingIndex(0, true);
 }

 function updateRollingIndex(idx, instant = false) {
 const node = ringNodes[idx];
 if (!node) return;
 const numEl = document.getElementById('heroIdxNum');
 const topLbl = document.getElementById('heroIdxLabelTop');
 const subLbl = document.getElementById('heroIdxLabelSub');
 if (!numEl || !topLbl || !subLbl) return;

 const numStr = String(idx + 1).padStart(2, '0');
 topLbl.textContent = node.saree.cluster.toUpperCase();
 subLbl.textContent = ringActiveIdx !== -1 ? 'CHOOSE A SAREE TONE' : 'COLLECTION';

 if (numStr === currentRollStr) return;
 currentRollStr = numStr;

 if (instant || reducedMotion) {
 numEl.textContent = numStr;
 return;
 }

 clearTimeout(rollTimer);
 numEl.style.transition = 'transform 0.55s cubic-bezier(0.65, 0, 0.35, 1)';
 numEl.style.transform = 'translateY(-115%)';
 rollTimer = setTimeout(() => {
 numEl.style.transition = 'none';
 numEl.textContent = numStr;
 numEl.style.transform = 'translateY(115%)';
 void numEl.offsetHeight;
 numEl.style.transition = 'transform 0.55s cubic-bezier(0.65, 0, 0.35, 1)';
 numEl.style.transform = 'translateY(0%)';
 }, 260);
 }

 function openHeroDetail(idx) {
 const node = ringNodes[idx];
 if (!node) return;
 ringActiveIdx = idx;
 ringFlingVel = 0;

 updateRollingIndex(idx);
 syncHeroSpotlightPanel();

 const panel = document.getElementById('heroInlineSpotlight');
 panel.classList.remove('hidden');
 requestAnimationFrame(() => {
 panel.classList.remove('opacity-0', 'pointer-events-none');
 panel.classList.add('opacity-100', 'pointer-events-auto');
 });

 ringDetailFrom = ringDetailD;
 ringDetailTo = 1;
 ringDetailStart = performance.now();
 ringDetailAnim = true;
 }

 function closeHeroDetail() {
 if (ringActiveIdx === -1) return;
 const panel = document.getElementById('heroInlineSpotlight');
 panel.classList.add('opacity-0', 'pointer-events-none');
 panel.classList.remove('opacity-100', 'pointer-events-auto');

 ringDetailFrom = ringDetailD;
 ringDetailTo = 0;
 ringDetailStart = performance.now();
 ringDetailAnim = true;

 setTimeout(() => {
 if (ringDetailTo === 0) {
 ringActiveIdx = -1;
 panel.classList.add('hidden');
 updateRollingIndex(ringLastFrontIdx);
 }
 }, reducedMotion ? 10 : 520);
 }

 function getSareeSwatches(saree) {
 if (saree.swatches && saree.swatches.length) return saree.swatches;
 if (saree.colour) return [{ name: saree.colour, hex: '#8E1B20', images: [] }];
 return RING_COLOURS.map((c) => ({ name: c.name, hex: c.hex, images: [] }));
 }

 function findRingFilterForHex(hex) {
 // Best-effort visual tint when no real photo exists for a colour
 if (!hex) return RING_COLOURS[1];
 const h = hex.toLowerCase();
 const match = RING_COLOURS.find((c) => c.hex.toLowerCase() === h);
 if (match) return match;
 // crude hue buckets
 const r = parseInt(h.slice(1, 3), 16) || 0;
 const g = parseInt(h.slice(3, 5), 16) || 0;
 const b = parseInt(h.slice(5, 7), 16) || 0;
 if (r > 140 && g > 100 && b < 100) return RING_COLOURS[0]; // gold
 if (g > r && g > b) return RING_COLOURS[2]; // green
 if (r > 120 && b > 80) return RING_COLOURS[3]; // rose
 return RING_COLOURS[1]; // crimson default
 }

 function syncHeroSpotlightPanel() {
 if (ringActiveIdx < 0 || !ringNodes[ringActiveIdx]) return;
 const node = ringNodes[ringActiveIdx];
 const swatches = getSareeSwatches(node.saree);
 const swIdx = Math.min(node.colourIdx || 0, swatches.length - 1);
 const sw = swatches[swIdx] || swatches[0];
 const sid = getSareeIdentifier(node.saree);

 document.getElementById('spotCat').textContent = `${node.saree.cluster.toUpperCase()} · SAREE ID: ${sid}`;
 document.getElementById('spotTitle').textContent = node.saree.title;
 document.getElementById('spotPrice').textContent = formatINR(node.saree.price);
 document.getElementById('spotColourLabel').textContent = sw ? sw.name : '';

 const swatchesWrap = document.getElementById('spotSwatches');
 swatchesWrap.innerHTML = swatches.map((c, r) => {
 const unavailable = c.available === false;
 const active = r === swIdx;
 return `
 <button
 type="button"
 ${unavailable ? act('click', 'showToast', ['Colour unavailable', (c.name || '') + ' is currently out of stock.', 'sindoor']) : act('click', 'selectHeroRingColour', [r])}
 style="background-color:${c.hex || '#888'}"
 role="radio"
 aria-label="${c.name}${unavailable ? ' (unavailable)' : ''}"
 aria-checked="${active}"
 title="${c.name}${unavailable ? ' — unavailable' : ''}"
 class="ring-swatch w-7 h-7 rounded-full border-2 shadow-md relative ${unavailable ? 'opacity-40 cursor-not-allowed border-neutral-300' : 'border-white'} ${active && !unavailable ? 'scale-110' : ''}"
 >
 ${unavailable ? '<span class="absolute inset-0 flex items-center justify-center text-[9px] text-white font-bold" style="text-shadow:0 1px 2px #000">✕</span>' : ''}
 </button>`;
 }).join('');

 document.getElementById('spotModalBtn').onclick = () => openSareeModal(node.saree.id);
 }

 function selectHeroRingColour(colourIdx) {
 if (ringActiveIdx < 0) return;
 const node = ringNodes[ringActiveIdx];
 if (!node || node.colourIdx === colourIdx) return;
 const swatches = getSareeSwatches(node.saree);
 const sw = swatches[colourIdx];
 if (!sw || sw.available === false) {
 showToast('Colour unavailable', 'This tone is currently out of stock.', 'sindoor');
 return;
 }

 node.colourIdx = colourIdx;
 syncHeroSpotlightPanel();

 // Prefer real photos for this colour; otherwise apply a soft filter tint
 const hasPhotos = sw.images && sw.images.length;
 const tint = findRingFilterForHex(sw.hex);

 if (hasPhotos) {
 const nextSrc = sw.images[0];
 if (reducedMotion) {
 node.img.src = nextSrc;
 node.img.style.filter = 'none';
 node.sheen.style.background = 'transparent';
 return;
 }
 node.swapImg.src = nextSrc;
 node.swapImg.style.filter = 'none';
 node.swapSheen.style.background = 'transparent';
 node.swapLayer.classList.add('active');
 setTimeout(() => {
 node.img.src = nextSrc;
 node.img.style.filter = 'none';
 node.sheen.style.background = 'transparent';
 node.swapLayer.classList.remove('active');
 ringBounceStart = performance.now();
 }, 360);
 return;
 }

 if (reducedMotion) {
 node.img.style.filter = tint.filter;
 node.sheen.style.background = tint.sheen;
 return;
 }
 node.swapImg.style.filter = tint.filter;
 node.swapSheen.style.background = tint.sheen;
 node.swapLayer.classList.add('active');
 setTimeout(() => {
 node.img.style.filter = tint.filter;
 node.sheen.style.background = tint.sheen;
 node.swapLayer.classList.remove('active');
 ringBounceStart = performance.now();
 }, 360);
 }

 function heroSpotlightAddToBag() {
 if (ringActiveIdx < 0 || !ringNodes[ringActiveIdx]) return;
 const node = ringNodes[ringActiveIdx];
 const swatches = getSareeSwatches(node.saree);
 const sw = swatches[node.colourIdx] || swatches[0];
 if (sw && sw.available === false) {
 showToast('Colour unavailable', 'Please choose another tone.', 'sindoor');
 return;
 }
 const colourName = sw ? sw.name : 'Signature';
 const sareeId = node.saree.id;
 const addBtn = document.getElementById('spotAddBtn');
 const bagBtn = document.getElementById('heroBagBtn');

 clearTimeout(spotAddResetTimer);
 addBtn.textContent = 'ADDED TO BAG ✓';
 spotAddResetTimer = setTimeout(() => {
 addBtn.textContent = 'ADD TO BAG →';
 }, 1700);

 if (reducedMotion || !bagBtn) {
 addToBag(sareeId, colourName);
 return;
 }

 const srcRect = node.frame.getBoundingClientRect();
 const dstRect = bagBtn.getBoundingClientRect();

 const fly = document.createElement('div');
 fly.className = 'fly-saree-clone';
 fly.style.left = `${srcRect.left}px`;
 fly.style.top = `${srcRect.top}px`;
 fly.style.width = `${srcRect.width}px`;
 fly.style.height = `${srcRect.height}px`;
 fly.style.background = node.saree.fallbackGrad || '#581016';

 const img = document.createElement('img');
 const flySw = (getSareeSwatches(node.saree)[node.colourIdx]) || {};
 img.src = (flySw.images && flySw.images[0]) || node.saree.image;
 img.style.filter = (flySw.images && flySw.images[0]) ? 'none' : (findRingFilterForHex(flySw.hex).filter || 'none');
 img.className = 'w-full h-full object-cover';
 fly.appendChild(img);
 document.body.appendChild(fly);

 const startX = srcRect.left;
 const startY = srcRect.top;
 const endX = dstRect.left + dstRect.width / 2 - srcRect.width / 2;
 const endY = dstRect.top + dstRect.height / 2 - srcRect.height / 2;

 const ctrlX = startX + 0.62 * (endX - startX);
 const ctrlY = Math.max(0, Math.min(startY, endY) - 0.14 * srcRect.height);
 const minScale = Math.max(0.05, (dstRect.width * 0.85) / srcRect.width);

 const keyframes = [];
 for (let i = 0; i <= 24; i++) {
 const t = i / 24;
 const omt = 1 - t;
 const bx = omt * omt * startX + 2 * omt * t * ctrlX + t * t * endX;
 const by = omt * omt * startY + 2 * omt * t * ctrlY + t * t * endY;
 const dx = bx - startX;
 const dy = by - startY;

 let sc;
 if (t <= 0.12) {
 sc = 1 + 0.06 * Math.sin((t / 0.12) * (Math.PI / 2));
 } else {
 const p = (t - 0.12) / 0.88;
 sc = 1.06 - (1.06 - minScale) * Math.pow(p, 0.55);
 }

 const rot = -14 * Math.sin(Math.PI * t);
 const op = t > 0.9 ? 1 - 0.6 * ((t - 0.9) / 0.1) : 1;

 keyframes.push({
 transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sc.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
 opacity: op.toFixed(3)
 });
 }

 const anim = fly.animate(keyframes, {
 duration: 920,
 easing: 'cubic-bezier(.45, 0, .25, 1)',
 fill: 'forwards'
 });

 anim.onfinish = () => {
 fly.remove();
 addToBag(sareeId, colourName);
 bagBtn.animate([
 { transform: 'scale(1) rotate(0deg)' },
 { transform: 'scale(1.22) rotate(-6deg)', offset: 0.35 },
 { transform: 'scale(0.95) rotate(3deg)', offset: 0.72 },
 { transform: 'scale(1) rotate(0deg)' }
 ], { duration: 500, easing: 'ease-out' });
 };
 }

 function nudgeHeroRing(dir) {
 if (ringActiveIdx !== -1) closeHeroDetail();
 ringFlingVel = -dir * 0.055;
 ringAutoWeight = 0;
 }

 function jumpHeroRingTo(idx) {
 if (ringActiveIdx !== -1) closeHeroDetail();
 ringBase = -idx * getRingStep();
 ringFlingVel = 0;
 updateRollingIndex(idx);
 }

 function initHeroRingPhysics() {
 const stage = document.getElementById('heroRingStage');
 const dotsWrap = document.getElementById('heroRingDots');
 const shadowEl = document.getElementById('heroRingShadow');
 if (!stage) return;

 stage.addEventListener('pointerdown', (e) => {
 if (document.body.classList.contains('sbt-search-open') || e.target.closest('#searchModal') || (window.SBTNav && (window.SBTNav.isProductOpen() || window.SBTNav.isCartOpen()))) return;
 if (e.button !== 0 || ringActiveIdx !== -1) return;
 ringDragging = true;
 ringIsDragGesture = false;
 ringPointerId = e.pointerId;
 ringLastX = e.clientX;
 ringLastMoveTime = performance.now();
 ringAccumMove = 0;
 ringSmoothV = 0;
 ringFlingVel = 0;
 });

 window.addEventListener('pointermove', (e) => {
 if (document.body.classList.contains('sbt-search-open') || (e.target && e.target.closest && e.target.closest('#searchModal'))) {
   ringDragging = false; ringIsDragGesture = false; ringPointerId = null; ringFlingVel = 0; return;
 }
 if (!ringDragging || e.pointerId !== ringPointerId) return;
 const now = performance.now();
 const dt = Math.max(1, now - ringLastMoveTime);
 const dx = e.clientX - ringLastX;
 const stageW = stage.clientWidth || 1000;
 const rx = Math.min(stageW * 0.37, 465);

 ringAccumMove += Math.abs(dx);
 if (!ringIsDragGesture && ringAccumMove > 6) {
 ringIsDragGesture = true;
 try { stage.setPointerCapture(ringPointerId); } catch (_) {}
 }

 if (ringIsDragGesture) {
 const dTheta = dx / (rx || 300);
 ringBase += dTheta;
 const vPerFrame = dTheta * (16.7 / dt);
 ringSmoothV = 0.6 * ringSmoothV + 0.4 * vPerFrame;
 }

 ringLastX = e.clientX;
 ringLastMoveTime = now;
 });

 function endDrag(e) {
 if (!ringDragging || e.pointerId !== ringPointerId) {
   if (document.body.classList.contains('sbt-search-open')) { ringDragging = false; ringIsDragGesture = false; ringPointerId = null; }
   return;
 }
 ringDragging = false;
 try { stage.releasePointerCapture(ringPointerId); } catch (_) {}
 if (ringIsDragGesture) {
 ringFlingVel = Math.max(-0.12, Math.min(0.12, ringSmoothV));
 ringAutoWeight = 0;
 setTimeout(() => { ringIsDragGesture = false; }, 35);
 }
 }

 window.addEventListener('pointerup', endDrag);
 window.addEventListener('pointercancel', endDrag);

 let lastFrame = performance.now();
 function tick(now) {
 requestAnimationFrame(tick);
 if (document.hidden) {
 lastFrame = now;
 return;
 }

 const dt = Math.min(0.05, (now - lastFrame) / 1000);
 lastFrame = now;

 const step = getRingStep();
 const omega = getRingOmega();

 if (ringDetailAnim) {
 const dur = reducedMotion ? 1 : 520;
 const t = Math.min(1, (now - ringDetailStart) / dur);
 ringDetailD = ringDetailFrom + (ringDetailTo - ringDetailFrom) * easeInOutCubic(t);
 if (t >= 1) ringDetailAnim = false;
 }

 if (!ringDragging && ringActiveIdx === -1 && ringDetailD < 0.001) {
 if (Math.abs(ringFlingVel) >= 0.0005) {
 ringBase += ringFlingVel * (dt * 60);
 ringFlingVel *= Math.pow(0.92, dt * 60);
 } else {
 ringFlingVel = 0;
 }

 if (!reducedMotion && !ringHoverPaused) {
 ringAutoWeight = Math.min(1, ringAutoWeight + 0.75 * dt);
 ringBase += omega * dt * ringAutoWeight;
 }
 }

 const stageW = stage.clientWidth || 1000;
 const isMobile = stageW < 640;
 const rx = isMobile ? stageW * 0.37 : Math.min(stageW * 0.39, 490);
 const drop = isMobile ? 64 : 96;
 const baseYOffset = isMobile ? 12 : 18;

 const targetX = isMobile ? 0 : -Math.min(stageW * 0.22, 245);
 const targetY = isMobile ? -78 : -10;
 const targetS = isMobile ? 0.80 : 1.12;

 let bounceMult = 1;
 if (ringBounceStart > 0) {
 const bt = (now - ringBounceStart) / 420;
 if (bt < 1) bounceMult = 1 + 0.035 * Math.sin(Math.PI * bt);
 else ringBounceStart = -1;
 }

 let bestCos = -2;
 let frontIdx = 0;
 let chosenX = 0;
 if (ringActiveIdx >= 0) {
 chosenX = rx * Math.sin(ringBase + ringActiveIdx * step);
 }

 for (let i = 0; i < ringNodes.length; i++) {
 const theta = ringBase + i * step;
 const c = Math.cos(theta);
 const s = Math.sin(theta);
 const k = (1 + c) * 0.5;
 // Steep center focus curve so the front-center product pops out dramatically bigger
 const centerFocus = Math.pow(Math.max(0, c), 3.2);

 if (c > bestCos) {
 bestCos = c;
 frontIdx = i;
 }

 // Gently spread flanking cards outward near center so they frame the enlarged hero saree
 const spreadPush = s * Math.sin(Math.max(0, c) * Math.PI) * (isMobile ? 22 : 44);
 let x = rx * s + spreadPush;
 let y = baseYOffset + (1 - k) * drop - (isMobile ? 28 : 46) * centerFocus;
 // Center card pops up to ~1.28x on desktop (~1.20x on mobile) vs 0.54x–0.72x for others
 let sc = 0.54 + 0.18 * k + (isMobile ? 0.48 : 0.56) * centerFocus;
 let rotZ = (isMobile ? 6.5 : 8.5) * s * (1 - 0.65 * centerFocus);
 let rotY = -14 * s * (1 - 0.60 * centerFocus);
 let z = Math.round(k * 95 + centerFocus * 90) + 10;
 let op = 0.62 + 0.38 * k;

 const node = ringNodes[i];

 if (node.frame) {
 if (centerFocus > 0.35 || (ringActiveIdx === i && ringDetailD > 0.2)) {
 node.frame.style.borderColor = 'rgba(212, 168, 56, 0.95)';
 node.frame.style.boxShadow = '0 34px 72px -12px rgba(0, 0, 0, 0.28), 0 0 0 2px rgba(212, 168, 56, 0.92), 0 0 28px rgba(212, 168, 56, 0.26)';
 } else {
 node.frame.style.borderColor = '';
 node.frame.style.boxShadow = '';
 }
 }

 if (ringDetailD > 0 && ringActiveIdx >= 0) {
 if (i === ringActiveIdx) {
 x = x + (targetX - x) * ringDetailD;
 y = y + (targetY - y) * ringDetailD;
 sc = (sc + (targetS - sc) * ringDetailD) * bounceMult;
 rotZ = rotZ * (1 - ringDetailD);
 rotY = rotY * (1 - ringDetailD);
 z = 220;
 op = 1;
 } else {
 const dir = x >= chosenX ? 1 : -1;
 x += dir * 220 * ringDetailD;
 sc *= 1 - 0.38 * ringDetailD;
 op *= Math.max(0, 1 - 1.35 * ringDetailD);
 }
 }

 node.el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0px) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg) scale(${sc.toFixed(4)})`;
 node.el.style.zIndex = String(z);
 node.el.style.opacity = op.toFixed(3);
 node.el.style.pointerEvents = (ringDetailD > 0.05 && i !== ringActiveIdx) ? 'none' : 'auto';
 }

 if (frontIdx !== ringLastFrontIdx) {
 ringLastFrontIdx = frontIdx;
 if (ringActiveIdx === -1 && !ringHoverPaused) {
 updateRollingIndex(frontIdx);
 }
 if (dotsWrap) {
 Array.from(dotsWrap.children).forEach((dot, idx) => {
 dot.className = idx === frontIdx
 ? 'h-2 rounded-full transition-all duration-300 w-6 bg-sindoor-700'
 : 'h-2 rounded-full transition-all duration-300 w-2 bg-stone-900/25 hover:bg-stone-900/50';
 });
 }
 }

 if (shadowEl) {
 shadowEl.style.opacity = (1 - 0.65 * ringDetailD).toFixed(2);
 }
 }

 requestAnimationFrame(tick);
 }

 function updateStickyNav() {
 const sticky = document.getElementById('stickyNav');
 const hero = document.getElementById('top');
 if (!sticky || !hero) return;
 if (window.scrollY > hero.offsetHeight * 0.72) {
 sticky.classList.remove('-translate-y-full', 'opacity-0', 'pointer-events-none');
 sticky.classList.add('translate-y-0', 'opacity-100', 'pointer-events-auto');
 } else {
 sticky.classList.add('-translate-y-full', 'opacity-0', 'pointer-events-none');
 sticky.classList.remove('translate-y-0', 'opacity-100', 'pointer-events-auto');
 }
 }
 window.addEventListener('scroll', updateStickyNav, { passive: true });

 function renderCategoryBar() {
 const bar = document.getElementById('categoryFilterBar');
 if (!bar) return;
 if (!state.collections || !state.collections.length) {
 state.collections = ['Kanchipuram', 'Elampillai', 'Dharmavaram', 'Gadwal', 'Cotton'];
 }
 const clusters = ['All', ...state.collections];
 bar.className = 'mb-4';
 const options = clusters.map((cat) => {
 const count = cat === 'All'
 ? state.sarees.length
 : state.sarees.filter((s) => s.cluster === cat).length;
 const label = cat === 'All' ? `All Sarees (${count})` : `${cat} (${count})`;
 const selected = state.activeCategory === cat ? 'selected' : '';
 return `<option value="${cat}" ${selected}>${label}</option>`;
 }).join('');
 bar.innerHTML = `
 <label class="block text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">Collection</label>
 <div class="relative">
 <select
 id="categorySelect"
 ${act('change', 'filterByCategory', [{"$": "value"}])}
 class="w-full appearance-none px-4 py-3 pr-10 rounded-2xl bg-white border border-black/10 text-sm font-medium text-black shadow-sm focus:outline-none focus:border-black focus:ring-2 focus:ring-black/5"
 >
 ${options}
 </select>
 <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>
 </div>
 `;
 }

 function filterByCategory(cat) {
 state.activeCategory = cat;
 catalogVisibleCount = CATALOG_PAGE_SIZE;
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 }

 // First screen shows a short list; each Load more / Show less steps by 10.
 const CATALOG_INITIAL = 6;
 const CATALOG_STEP = 10;
 const CATALOG_PAGE_SIZE = CATALOG_INITIAL; // used wherever filters reset the list
 let catalogVisibleCount = CATALOG_INITIAL;

 function loadMoreSarees() {
 catalogVisibleCount += CATALOG_STEP;
 renderCatalogGrid();
 }

 function loadLessSarees() {
 catalogVisibleCount = Math.max(CATALOG_INITIAL, catalogVisibleCount - CATALOG_STEP);
 renderCatalogGrid();
 }

 function handleCatalogSearch(val) {
 state.catalogSearch = val.trim().toLowerCase();
 catalogVisibleCount = CATALOG_PAGE_SIZE;
 renderCatalogGrid();
 }

 function renderCatalogGrid() {
 const grid = document.getElementById('sareeCatalogGrid');
 if (!grid) return;

 const filtered = state.sarees.filter((s) => {
 const sid = getSareeIdentifier(s).toLowerCase();
 const matchesCat = state.activeCategory === 'All' || s.cluster === state.activeCategory;
      const matchesColour = !state.activeColour || state.activeColour === 'All' || getSareeColours(s).some((c) => c === state.activeColour);
      const q = state.catalogSearch;
 const matchesQuery = !q ||
 s.title.toLowerCase().includes(q) ||
 s.cluster.toLowerCase().includes(q) ||
 s.weave.toLowerCase().includes(q) ||
 sid.includes(q);
 return matchesCat && matchesColour && matchesQuery;
 });

 const visible = filtered.slice(0, catalogVisibleCount);
 const pagination = document.getElementById('catalogPagination');
 if (pagination) {
 const remaining = Math.max(0, filtered.length - visible.length);
 const canLess = catalogVisibleCount > CATALOG_INITIAL;
 const nextBatch = Math.min(CATALOG_STEP, remaining);
 pagination.innerHTML = filtered.length > CATALOG_INITIAL ? `
 <p class="text-xs text-neutral-500">Showing ${visible.length} of ${filtered.length} sarees</p>
 <div class="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mt-1">
 ${canLess ? `<button type="button" ${act('click', 'loadLessSarees', [])} class="px-5 sm:px-7 py-3 rounded-full bg-white text-black border border-black/15 hover:border-black text-xs sm:text-sm font-semibold transition min-h-[48px]">Show less <span aria-hidden="true">↑</span></button>` : ''}
 ${remaining ? `<button type="button" ${act('click', 'loadMoreSarees', [])} class="px-5 sm:px-7 py-3 rounded-full bg-black text-white hover:bg-neutral-800 text-xs sm:text-sm font-semibold transition min-h-[48px]">Load ${nextBatch} more <span aria-hidden="true">↓</span></button>` : `<span class="text-xs text-neutral-500">All matching sarees shown</span>`}
 </div>
 ` : '';
 }

 if (!filtered.length) {
 grid.innerHTML = `
 <div class="col-span-full py-16 text-center rounded-3xl glass-panel">
 <p class="font-serif text-2xl text-stone-800">No sarees matched your filter.</p>
 <button ${act('click', 'resetCatalogFilters', [])} class="mt-4 px-5 py-2 rounded-full bg-sindoor-700 text-white text-xs font-semibold">
 Show All Sarees
 </button>
 </div>
 `;
 return;
 }

 grid.innerHTML = visible.map((saree) => {
 const isWished = state.wishlist.includes(saree.id);
 const sid = getSareeIdentifier(saree);
 return `
 <article
 ${act('mousemove', 'updateSpotlight', [{"$": "event"}, {"$": "this"}])}
 ${act('click', 'openSareeModal', [saree.id])}
 role="button" tabindex="0"
 ${act('keydown', 'openSareeOnEnter', [saree.id, {$: 'event'}])}
 class="spotlight-card cursor-pointer group rounded-[24px] bg-white border border-black/10 shadow-glass hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
 >
 <div>
 <div class="relative aspect-[4/4.4] overflow-hidden rounded-t-[24px] bg-neutral-100">
 <img
 src="${saree.image}"
 ${act('error', 'imgFallback', [saree.fallbackImage])}
 alt="${saree.title}"
 ${act('click', 'openSareeModal', [saree.id])}
 class="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-700"
 />
 <div class="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10 pointer-events-none"></div>

 <div class="absolute top-3 left-3 right-3 flex items-center justify-between">
 <span class="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-[10px] font-mono uppercase tracking-wider text-black font-semibold border border-black/10">
 ${saree.available === false ? 'Unavailable' : saree.cluster}
 </span>
 <button
 ${act('click', 'toggleWishlist', [saree.id], {stop: true})}
 aria-label="Toggle Wishlist"
 class="w-8 h-8 rounded-full bg-white/90 backdrop-blur-md hover:bg-white flex items-center justify-center shadow-sm border border-black/10 transition ${isWished ? 'text-sindoor-700' : 'text-black'}"
 >
 ${isWished ? '♥' : '♡'}
 </button>
 </div>
 </div>

 <div class="p-5">
 <div class="text-[11px] font-mono text-neutral-500">
 <span>Saree ID: ${sid}</span>
 </div>
 <h3
 ${act('click', 'openSareeModal', [saree.id])}
 class="font-serif text-xl font-bold text-black mt-1 cursor-pointer group-hover:text-sindoor-700 transition leading-snug"
 >
 ${saree.title}
 </h3>
 <p class="text-xs text-neutral-600 mt-1 line-clamp-1">${saree.weave}</p>

 <div class="flex items-center gap-1.5 mt-3">
 ${(saree.swatches || []).map((sw) => `
 <span title="${sw.name}" style="background-color:${sw.hex}" class="w-3.5 h-3.5 rounded-full border border-black/20 shadow-2xs"></span>
 `).join('')}
 <span class="text-[11px] text-neutral-500 ml-1">${(saree.swatches || []).length} tones</span>
 </div>
 </div>
 </div>

 <div class="sbt-product-card-actions px-5 pb-5 pt-2 flex items-center justify-between border-t border-black/8">
 <div>
 <span class="block text-[10px] uppercase tracking-wider text-neutral-500">${saree.available === false ? 'Currently unavailable' : 'Price'}</span>
 <span class="font-serif text-xl font-bold text-black">${formatINR(saree.price)}</span>
 </div>
 ${saree.available === false ? `
 <button
 ${act('click', 'enquireOnWhatsApp', [saree.id], {stop: true})}
 class="px-4 py-2 rounded-full border border-black/20 bg-white text-black text-xs font-semibold transition"
 >
 Ask when back
 </button>` : `
 <button
 ${act('click', 'addToBag', [saree.id], {stop: true})}
 class="sbt-bag-button px-4 py-2 text-xs transition transform active:scale-95"
 >
 + Add to Bag
 </button>`}
 </div>
 ${saree.available === false ? '' : `
 <div class="sbt-product-card-actions px-5 pb-5 -mt-2">
 <button type="button" aria-label="WhatsApp enquiry for ${saree.title}" ${act('click', 'enquireOnWhatsApp', [saree.id], {stop: true})} class="sbt-wa-button w-full py-3 text-sm transition flex items-center justify-center gap-2">
 <svg class="sbt-wa-icon w-4 h-4 shrink-0 text-zari-300" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.2 1.6 6L0 24l6.2-1.6A12 12 0 0 0 12 24c6.6 0 12-5.4 12-12 0-3.2-1.2-6.2-3.5-8.5zM12 22c-1.8 0-3.6-.5-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.9 9.9 0 0 1 2 12C2 6.5 6.5 2 12 2s10 4.5 10 10-4.5 10-10 10zm5.5-7.5c-.3-.2-1.8-.9-2.1-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.4 1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.9 3.4.7.5-.1 1.8-.7 2-1.4s.2-1.3.2-1.4c-.1-.1-.3-.2-.6-.4z"/></svg> WhatsApp Enquiry
 </button>
 </div>`}
 </article>
 `;
 }).join('');
 }

 function updateSpotlight(e, card) {
 const rect = card.getBoundingClientRect();
 card.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
 card.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
 }

 // -----------------------------------------------------------------------
 // SIMPLIFIED SAREE DETAIL MODAL
 // -----------------------------------------------------------------------
 let selectedModalSwatchName = '';

 let modalGalleryImages = [];
 let modalGalleryIndex = 0;

 function modalGalleryGo(i) {
 if (!modalGalleryImages.length) return;
 modalGalleryIndex = (i + modalGalleryImages.length) % modalGalleryImages.length;
 const main = document.getElementById('modalMainImage');
 if (main) main.src = modalGalleryImages[modalGalleryIndex];
 document.querySelectorAll('.modal-gal-dot').forEach((d, idx) => {
 d.className = idx === modalGalleryIndex
 ? 'modal-gal-dot w-5 h-2 rounded-full bg-zari-400'
 : 'modal-gal-dot w-2 h-2 rounded-full bg-white/50';
 });
 document.querySelectorAll('.modal-gal-thumb').forEach((t, idx) => {
 t.className = idx === modalGalleryIndex
 ? 'modal-gal-thumb shrink-0 w-12 h-14 rounded-lg overflow-hidden border-2 border-zari-400'
 : 'modal-gal-thumb shrink-0 w-12 h-14 rounded-lg overflow-hidden border-2 border-white/30';
 });
 }

 function modalGalleryNav(dir) {
 modalGalleryGo(modalGalleryIndex + dir);
 }

 function openSareeModal(sareeId) {
 // Product details replace other customer overlays instead of opening underneath them.
 // Hide overlays without history.back() so we don't step into a prior host (localhost).
 if (window.SBTNav) {
   if (window.SBTNav.isSearchOpen()) window.SBTNav.hideOverlay('search');
   if (window.SBTNav.isCartOpen()) window.SBTNav.hideOverlay('cart');
   if (window.SBTNav.isWishlistOpen()) window.SBTNav.hideOverlay('wishlist');
 } else {
   if (typeof closeSearchModal === 'function') closeSearchModal();
   if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
   if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
 }
 if (typeof closeAccountModal === 'function') closeAccountModal();
 if (typeof closeMobileMore === 'function') closeMobileMore();
 const saree = state.sarees.find((s) => String(s.id) === String(sareeId));
 if (!saree) return;
 if (window.SBTNav && !window.SBTNav.isProductOpen()) window.SBTNav.pushOverlay('product');

 const sid = getSareeIdentifier(saree);
 const modal = document.getElementById('sareeDetailModal');
 const content = document.getElementById('sareeDetailContent');
 const swatches = saree.swatches && saree.swatches.length
 ? saree.swatches
 : [{ name: 'Traditional Weave', hex: '#8E1B20' }];
 selectedModalSareeId = sareeId;
 const firstAvail = swatches.find((s) => s.available !== false) || swatches[0];
 selectedModalSwatchName = firstAvail.name;
 // Prefer first available colour's own photos when present
 const firstSw = firstAvail;
 const colourImgs = firstSw && firstSw.images && firstSw.images.length ? firstSw.images : null;
 const gallery = colourImgs || (saree.images && saree.images.length
 ? saree.images
 : [saree.image, saree.fallbackImage].filter(Boolean));
 modalGalleryImages = gallery;
 modalGalleryIndex = 0;

 content.innerHTML = `
 <div class="md:col-span-6 relative min-h-[320px] sm:min-h-[440px] bg-neutral-900">
 <img
 id="modalMainImage"
 src="${gallery[0]}"
 ${act('error', 'imgFallback', [saree.fallbackImage || gallery[0]])}
 alt="${saree.title}"
 class="w-full h-full object-cover"
 />
 <div class="absolute bottom-4 left-4 px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md border border-white/20 text-white text-xs">
 <span>Saree ID: <strong class="font-mono text-zari-300">${sid}</strong></span>
 </div>
 ${gallery.length > 1 ? `
 <button type="button" ${act('click', 'modalGalleryNav', [-1])} class="modal-gal-nav absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-black font-bold shadow">‹</button>
 <button type="button" ${act('click', 'modalGalleryNav', [1])} class="modal-gal-nav absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-black font-bold shadow">›</button>
 <div class="modal-gal-dots absolute bottom-4 right-4 flex gap-1.5">
 ${gallery.map((_, i) => `<button type="button" ${act('click', 'modalGalleryGo', [i])} class="modal-gal-dot w-2 h-2 rounded-full ${i===0?'bg-zari-400 w-5':'bg-white/50'}"></button>`).join('')}
 </div>` : ''}
 ${gallery.length > 1 ? `
 <div class="modal-thumb-strip absolute top-4 left-4 right-14 flex gap-1.5 overflow-x-auto pb-1">
 ${gallery.map((src, i) => `
 <button type="button" ${act('click', 'modalGalleryGo', [i])} class="modal-gal-thumb shrink-0 w-12 h-14 rounded-lg overflow-hidden border-2 ${i===0?'border-zari-400':'border-white/30'}">
 <img src="${src}" class="w-full h-full object-cover" alt="" />
 </button>
 `).join('')}
 </div>` : ''}
 </div>

 <div class="md:col-span-6 p-6 sm:p-8 flex flex-col justify-center bg-white">
 <div>
 <div class="text-xs font-mono uppercase tracking-wider text-sindoor-700 font-semibold">
 ${saree.cluster} Collection
 </div>
 <h2 class="font-serif text-3xl sm:text-4xl font-bold text-black mt-1.5 leading-tight">${saree.title}</h2>
 <p class="font-serif text-2xl sm:text-3xl font-bold text-black mt-2">
 ${formatINR(saree.price)}
 </p>

 <div class="mt-5">
 <span class="block text-xs font-mono uppercase tracking-wider text-neutral-500 mb-2">
 Loom Colorway: <strong id="selectedSwatchName" class="text-black">${(swatches.find(s => s.available !== false) || swatches[0]).name}</strong>
 </span>
 <div class="flex items-center gap-2.5 flex-wrap">
 ${swatches.map((sw, i) => {
 const unavail = sw.available === false;
 const isFirstAvail = swatches.findIndex(s => s.available !== false) === i;
 return `
 <button
 type="button"
 ${unavail ? act('click', 'showToast', ['Colour unavailable', (sw.name || '') + ' is out of stock.', 'sindoor']) : act('click', 'selectModalSwatch', [(sw.name || ''), {$: 'this'}])}
 style="background-color:${sw.hex}"
 class="modal-swatch-btn w-8 h-8 rounded-full border-2 shadow-md transition relative ${unavail ? 'opacity-40 cursor-not-allowed border-neutral-300' : (isFirstAvail ? 'border-black scale-110' : 'border-neutral-200')}"
 title="${sw.name}${unavail ? ' — unavailable' : ''}"
 >
 ${unavail ? '<span class="absolute inset-0 flex items-center justify-center text-[10px] text-white font-bold" style="text-shadow:0 1px 2px #000">✕</span>' : ''}
 </button>`;
 }).join('')}
 </div>
 </div>

 <div class="mt-6 p-3.5 rounded-2xl bg-neutral-50 border border-black/8 text-xs space-y-1.5 text-neutral-800">
 <div class="flex justify-between"><span class="text-neutral-500">Yarn &amp; Zari:</span><span class="font-semibold text-right ml-3">${saree.weave}</span></div>
 <div class="flex justify-between"><span class="text-neutral-500">Length &amp; Width:</span><span class="font-semibold text-right ml-3">${saree.lengthSpec || '6.25 Meters (Incl. 0.8m Contrast Blouse)'}</span></div>
 <div class="flex justify-between"><span class="text-neutral-500">Care:</span><span class="font-semibold text-right ml-3">Gentle Hand Wash / Dry Clean</span></div>
 </div>
 <div class="mt-6 flex flex-col gap-3 modal-actions">
 ${saree.available === false ? `
 <button ${act('click', 'enquireOnWhatsApp', [saree.id])} class="w-full py-3.5 px-6 rounded-full bg-black text-white font-semibold text-sm shadow-md">Ask when this saree will be back</button>` : `
 <button type="button" ${act('click', 'modalAddToBag', [saree.id])} class="sbt-bag-button w-full py-4 px-6 font-semibold text-base shadow-lg transition flex items-center justify-center gap-2">Add to Silk Bag</button>
 <div class="grid grid-cols-2 gap-3">
 <button type="button" ${act('click', 'toggleModalWishlist', [saree.id, {"$": "this"}])} class="min-h-[68px] px-3 py-3 rounded-full border border-black/20 hover:border-black bg-white text-black font-semibold text-sm transition flex items-center justify-center gap-2">
 <span class="modal-fav-icon text-lg ${state.wishlist.includes(saree.id) ? 'text-sindoor-700' : ''}">${state.wishlist.includes(saree.id) ? '♥' : '♡'}</span><span class="modal-fav-label">${state.wishlist.includes(saree.id) ? 'Saved' : 'Add to Favourites'}</span>
 </button>
 <button type="button" ${act('click', 'enquireOnWhatsApp', [saree.id])} class="sbt-wa-button min-h-[68px] px-3 py-3 font-semibold text-sm transition flex items-center justify-center gap-2">
 <svg class="sbt-wa-icon w-5 h-5 shrink-0 text-zari-300" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.2 1.6 6L0 24l6.2-1.6A12 12 0 0 0 12 24c6.6 0 12-5.4 12-12 0-3.2-1.2-6.2-3.5-8.5zM12 22c-1.8 0-3.6-.5-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.9 9.9 0 0 1 2 12C2 6.5 6.5 2 12 2s10 4.5 10 10-4.5 10-10 10zm5.5-7.5c-.3-.2-1.8-.9-2.1-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.4 1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.9 3.4.7.5-.1 1.8-.7 2-1.4s.2-1.3.2-1.4c-.1-.1-.3-.2-.6-.4z"/></svg><span>WhatsApp Enquiry</span>
 </button>
 </div>`}
 </div> </div>
 </div>
 `;

 modal.classList.remove('hidden');
 modal.classList.add('flex');
 document.body.classList.add('sbt-product-open');
 }


 function toggleModalWishlist(sareeId, btn) {
 toggleWishlist(sareeId);
 const on = state.wishlist.includes(sareeId);
 btn.querySelector('.modal-fav-icon').textContent = on ? '♥' : '♡';
 btn.querySelector('.modal-fav-icon').classList.toggle('text-sindoor-700', on);
 btn.querySelector('.modal-fav-label').textContent = on ? 'Saved' : 'Add to Favourites';
 }

 function enquireOnWhatsApp(sareeId) {
 const s = state.sarees.find((x) => x.id === sareeId);
 if (!s) return;
 const sid = getSareeIdentifier(s);
 const colour = selectedModalSwatchName || 'Signature';
 let msg;
 if (s.available === false) {
 msg = [
 'Vanakkam Sri Bhagyalakshmi Textiles!',
 'I saw this saree on your website but it is marked unavailable.',
 '',
 `*${s.title}*`,
 `Saree ID: ${sid}`,
 `Colourway: ${colour}`,
 `Price: ${formatINR(s.price)}`,
 '',
 'Please tell me when this saree will be available again. Thank you.'
 ].join('\n');
 } else {
 msg = [
 'Vanakkam Sri Bhagyalakshmi Textiles!',
 'I would like to enquire about this saree:',
 '',
 `*${s.title}*`,
 `Saree ID: ${sid}`,
 `Colourway: ${colour}`,
 `Price: ${formatINR(s.price)}`,
 '',
 'Please share availability and more details.'
 ].join('\n');
 }
 window.open(`https://wa.me/${state.whatsappNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
 }

 function submitWholesaleEnquiry(e) {
 e.preventDefault();
 const v = (id) => document.getElementById(id).value.trim();
 const msg = [
 'Vanakkam! *Wholesale Enquiry* - Sri Bhagyalakshmi Textiles',
 '',
 `*Name:* ${v('wsName')}`,
 `*Shop / Business:* ${v('wsBusiness')}`,
 `*City:* ${v('wsCity')}`,
 `*Phone:* ${v('wsPhone')}`,
 `*Interested in:* ${v('wsCategory')}`,
 `*Approx. quantity:* ${v('wsQty')}`,
 v('wsNote') ? `*Note:* ${v('wsNote')}` : ''
 ].filter((l, i) => l !== '' || i === 1).join('\n');
 // Keep a copy in the database so the owner can follow up from the admin portal (WhatsApp still opens as before).
 fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: v('wsName'), business: v('wsBusiness'), city: v('wsCity'), phone: v('wsPhone'), category: v('wsCategory'), quantity: v('wsQty'), note: v('wsNote') }) }).catch(() => {});
 window.open(`https://wa.me/${state.whatsappNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
 showToast('Opening WhatsApp', 'Sending your wholesale enquiry');
 e.target.reset();
 }

 function setReviewRating(n) {
 state.reviewRating = Math.max(1, Math.min(5, n || 3));
 document.querySelectorAll('.rv-star').forEach((btn) => {
 const v = parseInt(btn.getAttribute('data-star'), 10);
 btn.classList.toggle('text-zari-400', v <= state.reviewRating);
 btn.classList.toggle('text-neutral-300', v > state.reviewRating);
 });
 const label = document.getElementById('rvRatingLabel');
 if (label) label.textContent = state.reviewRating + ' / 5';
 }

 function submitReviewOrRecommendation(e) {
 e.preventDefault();
 const typeEl = document.querySelector('input[name="reviewType"]:checked');
 const type = typeEl ? typeEl.value : 'review';
 const name = (document.getElementById('rvName')?.value || '').trim();
 const email = (document.getElementById('rvEmail')?.value || '').trim();
 const sareeId = (document.getElementById('rvSareeId')?.value || '').trim();
 const phone = (document.getElementById('rvPhone')?.value || '').trim();
 const message = (document.getElementById('rvMessage')?.value || '').trim();
 const isReview = type === 'review';

 // Required: name, email, message. Review also needs Saree ID.
 if (!name) {
 showToast('Name required', 'Please enter your name.', 'sindoor');
 return;
 }
 if (!email) {
 showToast('Email required', 'Please enter your email address.', 'sindoor');
 return;
 }
 if (!isValidEmail(email)) {
 showToast('Invalid email', 'Use a full address like name@gmail.com', 'sindoor');
 return;
 }
 if (isReview && !sareeId) {
 showToast('Saree ID required', 'For a product review, enter the Saree ID from the product card.', 'sindoor');
 return;
 }
 // Message is optional — rating-only reviews are allowed
 if (!isReview && !message) {
 showToast('Recommendation required', 'Write a short recommendation (colour, weave, or collection).', 'sindoor');
 return;
 }

 const stars = '★'.repeat(state.reviewRating || 3) + '☆'.repeat(5 - (state.reviewRating || 3));
 const lines = [
 `Vanakkam Sri Bhagyalakshmi Textiles!`,
 isReview ? '*Product Review*' : '*Product Recommendation*',
 '',
 `*Name:* ${name}`,
 `*Email:* ${email}`,
 phone ? `*Phone:* ${phone}` : null,
 sareeId ? `*Saree ID:* ${sareeId}` : null,
 isReview ? `*Rating:* ${stars} (${state.reviewRating}/5)` : null,
 '',
 isReview ? '*Review:*' : '*Recommendation:*',
 message
 ].filter((l) => l !== null && l !== undefined);
 window.open(`https://wa.me/${state.whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
 showToast('Opening WhatsApp', isReview ? 'Sending your review' : 'Sending your recommendation');
 e.target.reset();
 setReviewRating(3);
 }

 let selectedModalSareeId = null;

 function selectModalSwatch(name, btn) {
 selectedModalSwatchName = name;
 const label = document.getElementById('selectedSwatchName');
 if (label) label.textContent = name;
 document.querySelectorAll('.modal-swatch-btn').forEach((b) => {
 b.classList.remove('border-black', 'scale-110');
 b.classList.add('border-neutral-200');
 });
 if (btn) {
 btn.classList.remove('border-neutral-200');
 btn.classList.add('border-black', 'scale-110');
 }
 // Switch gallery to this colour's photos when available
 const saree = state.sarees.find((s) => s.id === selectedModalSareeId);
 if (!saree) return;
 const sw = (saree.swatches || []).find((x) => x.name === name);
 const colourImgs = sw && sw.images && sw.images.length ? sw.images : null;
 const fallback = (saree.images && saree.images.length)
 ? saree.images
 : [saree.image, saree.fallbackImage].filter(Boolean);
 const gallery = colourImgs || fallback;
 modalGalleryImages = gallery;
 modalGalleryIndex = 0;
 // Update main image
 const main = document.getElementById('modalMainImage');
 if (main && gallery[0]) main.src = gallery[0];
 // Rebuild thumbs + dots if present
 const leftCol = main ? main.parentElement : null;
 if (!leftCol) return;
 // thumbs strip
 let thumbStrip = leftCol.querySelector('.modal-thumb-strip');
 if (thumbStrip) thumbStrip.remove();
 let dots = leftCol.querySelector('.modal-gal-dots');
 if (dots) dots.remove();
 // nav buttons – keep existing if any, or recreate below
 leftCol.querySelectorAll('.modal-gal-nav').forEach((el) => el.remove());
 if (gallery.length > 1) {
 const navL = document.createElement('button');
 navL.type = 'button';
 navL.className = 'modal-gal-nav absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-black font-bold shadow';
 navL.textContent = '‹';
 navL.onclick = () => modalGalleryNav(-1);
 const navR = document.createElement('button');
 navR.type = 'button';
 navR.className = 'modal-gal-nav absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-black font-bold shadow';
 navR.textContent = '›';
 navR.onclick = () => modalGalleryNav(1);
 leftCol.appendChild(navL);
 leftCol.appendChild(navR);
 thumbStrip = document.createElement('div');
 thumbStrip.className = 'modal-thumb-strip absolute top-4 left-4 right-14 flex gap-1.5 overflow-x-auto pb-1';
 thumbStrip.innerHTML = gallery.map((src, i) => `
 <button type="button" ${act('click', 'modalGalleryGo', [i])} class="modal-gal-thumb shrink-0 w-12 h-14 rounded-lg overflow-hidden border-2 ${i===0?'border-zari-400':'border-white/30'}">
 <img src="${src}" class="w-full h-full object-cover" alt="" />
 </button>
 `).join('');
 leftCol.appendChild(thumbStrip);
 dots = document.createElement('div');
 dots.className = 'modal-gal-dots absolute bottom-4 right-4 flex gap-1.5';
 dots.innerHTML = gallery.map((_, i) => `<button type="button" ${act('click', 'modalGalleryGo', [i])} class="modal-gal-dot w-2 h-2 rounded-full ${i===0?'bg-zari-400 w-5':'bg-white/50'}"></button>`).join('');
 leftCol.appendChild(dots);
 }
 }

 function closeSareeModal() {
 if (window.SBTNav && window.SBTNav.isProductOpen()) {
   window.SBTNav.dismissOverlay('product');
   return;
 }
 const modal = document.getElementById('sareeDetailModal');
 if (!modal) return;
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 document.body.classList.remove('sbt-product-open');
 }

 function addToBag(sareeId, colourName = '') {
 const saree = state.sarees.find((s) => String(s.id) === String(sareeId));
 if (!saree) return;
 if (saree.available === false) {
 showToast('This saree is unavailable', 'Use Ask when back to enquire on WhatsApp', 'sindoor');
 enquireOnWhatsApp(sareeId);
 return;
 }

 const resolvedColour = colourName || (saree.swatches && saree.swatches[0] ? saree.swatches[0].name : 'Signature Weave');
 const existing = state.cart.find((item) => String(item.id) === String(sareeId) && item.colour === resolvedColour);
 if (existing) {
 existing.qty += 1;
 } else {
 state.cart.push({ id: String(sareeId), colour: resolvedColour, qty: 1 });
 }
 persistState();
 updateBagAndWishlistUI();
 showToast(`Added to Bag: ${saree.title}`, `${resolvedColour} • ${formatINR(saree.price)}`);
 }

 function updateCartQty(cartIdx, delta) {
 if (!state.cart[cartIdx]) return;
 state.cart[cartIdx].qty += delta;
 if (state.cart[cartIdx].qty <= 0) state.cart.splice(cartIdx, 1);
 persistState();
 updateBagAndWishlistUI();
 }

 function toggleWishlist(sareeId) {
 const idx = state.wishlist.indexOf(sareeId);
 const saree = state.sarees.find((s) => String(s.id) === String(sareeId));
 if (idx === -1) {
 state.wishlist.push(sareeId);
 if (saree) showToast('Saved to Wishlist', saree.title);
 } else {
 state.wishlist.splice(idx, 1);
 }
 persistState();
 updateBagAndWishlistUI();
 renderCatalogGrid();
 }

 function updateBagAndWishlistUI() {
 const totalItems = state.cart.reduce((sum, item) => sum + item.qty, 0);
 document.querySelectorAll('.bag-count-badge').forEach((el) => {
 el.textContent = String(totalItems);
 });
 document.querySelectorAll('button[data-on-click="toggleCartDrawer"]').forEach((btn) => {
   btn.setAttribute('data-bag-count', String(totalItems));
   btn.setAttribute('aria-label', totalItems ? `Shopping bag, ${totalItems} items` : 'Shopping bag');
 });

 const wishCount = state.wishlist.length;
 ['wishlistBadge', 'stickyWishBadge'].forEach((id) => {
 const badge = document.getElementById(id);
 if (badge) {
 badge.textContent = String(wishCount);
 badge.classList.toggle('hidden', wishCount === 0);
 }
 });

 const cartContainer = document.getElementById('cartItemsContainer');
 const totalEl = document.getElementById('cartTotalAmount');
 if (cartContainer && totalEl) {
 if (!state.cart.length) {
 cartContainer.innerHTML = `
 <div class="text-center py-14">
 <p class="font-serif text-2xl text-stone-700">Your bag is empty</p>
 <p class="text-xs text-stone-500 mt-1">Click any saree on the revolving ring or catalog to explore.</p>
 </div>
 `;
 totalEl.textContent = '₹0';
 } else {
 let totalPrice = 0;
 cartContainer.innerHTML = state.cart.map((item, idx) => {
 const saree = state.sarees.find((s) => String(s.id) === String(item.id));
 if (!saree) {
   return `<div class="flex gap-3.5 p-3 rounded-2xl bg-white/85 border border-stone-900/8"><div class="flex-1"><h4 class="font-serif text-base font-bold">Item unavailable</h4><p class="text-[11px] text-stone-500">ID ${item.id}</p><button type="button" ${act('click', 'removeCartLine', [idx])} class="text-[11px] text-sindoor-700 mt-1">Remove</button></div></div>`;
 }
 const sid = getSareeIdentifier(saree);
 totalPrice += saree.price * item.qty;
 return `
 <div class="flex gap-3.5 p-3 rounded-2xl bg-white/85 border border-stone-900/8 shadow-2xs">
 <img src="${saree.image}" ${act('error', 'imgFallback', [saree.fallbackImage])} alt="${saree.title}" class="w-16 h-20 rounded-xl object-cover shrink-0" />
 <div class="flex-1 min-w-0">
 <h4 class="font-serif text-base font-bold text-stone-900 truncate">${saree.title}</h4>
 <p class="text-[11px] text-stone-500">${item.colour || 'Signature'} • <span class="font-mono text-stone-400">Saree ID: ${sid}</span></p>
 <div class="flex items-center justify-between mt-2">
 <span class="text-xs font-bold text-sindoor-800">${formatINR(saree.price * item.qty)}</span>
 <div class="flex items-center gap-2 bg-stone-100 rounded-full px-2 py-0.5 text-xs">
 <button ${act('click', 'updateCartQty', [idx, -1])} class="px-1 font-bold">−</button>
 <span class="font-mono">${item.qty}</span>
 <button ${act('click', 'updateCartQty', [idx, 1])} class="px-1 font-bold">+</button>
 </div>
 </div>
 </div>
 </div>
 `;
 }).join('');
 totalEl.textContent = formatINR(totalPrice);
 }
 }

 const addrInput = document.getElementById('checkoutAddressInput');
 if (addrInput && !addrInput.value && state.currentUser && state.currentUser.addresses && state.currentUser.addresses.length) {
 addrInput.value = state.currentUser.addresses[0];
 }

 const wishContainer = document.getElementById('wishlistItemsContainer');
 if (wishContainer) {
 if (!state.wishlist.length) {
 wishContainer.innerHTML = `
 <div class="text-center py-14">
 <p class="font-serif text-2xl text-stone-700">No saved heirlooms yet</p>
 <p class="text-xs text-stone-500 mt-1">Tap the heart icon on any saree to save it here.</p>
 </div>
 `;
 } else {
 wishContainer.innerHTML = state.wishlist.map((id) => {
 const saree = state.sarees.find((s) => s.id === id);
 if (!saree) return '';
 const sid = getSareeIdentifier(saree);
 return `
 <div class="flex gap-3.5 p-3 rounded-2xl bg-white/85 border border-stone-900/8">
 <img src="${saree.image}" ${act('error', 'imgFallback', [saree.fallbackImage])} alt="${saree.title}" class="w-16 h-20 rounded-xl object-cover shrink-0" />
 <div class="flex-1 min-w-0">
 <h4 class="font-serif text-base font-bold text-stone-900 truncate">${saree.title}</h4>
 <p class="text-xs font-semibold text-stone-600 mt-0.5">${formatINR(saree.price)} • <span class="font-mono text-[10px] text-stone-400">Saree ID: ${sid}</span></p>
 <div class="flex items-center gap-2 mt-2">
 <button ${act('click', 'wishlistMoveToBag', [saree.id])} class="px-3 py-1 rounded-full bg-sindoor-700 text-white text-[11px] font-semibold">Move to Bag</button>
 <button ${act('click', 'toggleWishlist', [saree.id])} class="text-[11px] text-stone-400 hover:text-stone-700">Remove</button>
 </div>
 </div>
 </div>
 `;
 }).join('');
 }
 }
 }

 function toggleCartDrawer(forceState) {
 const drawer = document.getElementById('cartDrawer');
 const backdrop = document.getElementById('cartDrawerBackdrop');
 if (!drawer || !backdrop) return;
 const isOpen = !drawer.classList.contains('translate-x-full');
 const shouldOpen = typeof forceState === 'boolean' ? forceState : !isOpen;
 if (shouldOpen) {
 if (typeof closeSearchModal === 'function') closeSearchModal();
 if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
 if (typeof closeAccountModal === 'function') closeAccountModal();
 if (window.SBTNav && !isOpen) window.SBTNav.pushOverlay('cart');
 updateBagAndWishlistUI();
 drawer.classList.remove('translate-x-full');
 backdrop.classList.remove('hidden');
 } else if (isOpen) {
 if (window.SBTNav) window.SBTNav.dismissOverlay('cart');
 else {
 drawer.classList.add('translate-x-full');
 backdrop.classList.add('hidden');
 }
 }
 }

 function toggleWishlistDrawer(forceState) {
 const drawer = document.getElementById('wishlistDrawer');
 const backdrop = document.getElementById('wishlistBackdrop');
 if (!drawer || !backdrop) return;
 const isOpen = !drawer.classList.contains('translate-x-full');
 const shouldOpen = typeof forceState === 'boolean' ? forceState : !isOpen;
 if (shouldOpen) {
 if (typeof closeSearchModal === 'function') closeSearchModal();
 // Close cart UI without history churn when switching overlays
 if (window.SBTNav && window.SBTNav.isCartOpen()) window.SBTNav.hideOverlay('cart');
 else if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
 if (typeof closeAccountModal === 'function') closeAccountModal();
 if (window.SBTNav && !isOpen) window.SBTNav.pushOverlay('wishlist');
 drawer.classList.remove('translate-x-full');
 backdrop.classList.remove('hidden');
 } else if (isOpen) {
 if (window.SBTNav) window.SBTNav.dismissOverlay('wishlist');
 else {
 drawer.classList.add('translate-x-full');
 backdrop.classList.add('hidden');
 }
 }
 }

 function proceedToWhatsAppCheckout() {
 if (!state.cart.length) {
 showToast('Your Silk Bag is empty', 'Add a saree before checking out.', 'sindoor');
 return;
 }
 const address = document.getElementById('checkoutAddressInput').value.trim() || 'Pickup / Confirm address on WhatsApp';
 const patronName = state.currentUser ? state.currentUser.name : 'Valued Patron';

 let total = 0;
 const lines = state.cart.map((item, idx) => {
 const s = state.sarees.find((x) => x.id === item.id);
 if (!s) return '';
 const sid = getSareeIdentifier(s);
 const sub = s.price * item.qty;
 total += sub;
 return `${idx + 1}. ${s.title} (${item.colour || 'Signature'}, Saree ID: ${sid}) × ${item.qty} = ${formatINR(sub)}`;
 }).filter(Boolean);

 const message = [
 `Vanakkam Sri Bhagyalakshmi Textiles (BHAGYA°)!`,
 `I would like to reserve the following sarees:`,
 ``,
 ...lines,
 ``,
 `*Total Value:* ${formatINR(total)}`,
 `*Patron:* ${patronName}`,
 `*Delivery Address:* ${address}`
 ].join('\n');

 const waUrl = `https://wa.me/${state.whatsappNumber}?text=${encodeURIComponent(message)}`;
 window.open(waUrl, '_blank', 'noopener');
 showToast('Opening WhatsApp Concierge', `Routing order to +${state.whatsappNumber}`);
 }

 /* ========================================================================
   SBTNav — single app navigation / History API controller
   ------------------------------------------------------------------------
   Root cause of "Back goes to localhost":
   - Prior Chrome history entries (e.g. http://localhost:8081) sit under the
     current page. Closing overlays with history.back() or pressing Back when
     no overlay entry exists navigates to that prior entry.
   Fix:
   - On load, replaceState the CURRENT entry with { sbtApp, view:'home' }
     using the live location (keeps 192.168.x host — never rewrites host).
   - Each overlay (search / product / cart / wishlist) pushState once.
   - Back/popstate closes the top overlay only; does not invent URLs.
   ======================================================================== */
 window.SBTNav = window.SBTNav || {
   suppressing: false,
   currentUrl() {
     return location.pathname + location.search + location.hash;
   },
   freezeRing() {
     if (typeof ringDragging !== 'undefined') ringDragging = false;
     if (typeof ringIsDragGesture !== 'undefined') ringIsDragGesture = false;
     if (typeof ringPointerId !== 'undefined') ringPointerId = null;
     if (typeof ringFlingVel !== 'undefined') ringFlingVel = 0;
     if (typeof ringSmoothV !== 'undefined') ringSmoothV = 0;
   },
   isSearchOpen() {
     const el = document.getElementById('searchModal');
     return !!(el && !el.classList.contains('hidden'));
   },
   isProductOpen() {
     const el = document.getElementById('sareeDetailModal');
     return !!(el && !el.classList.contains('hidden'));
   },
   isCartOpen() {
     const el = document.getElementById('cartDrawer');
     return !!(el && !el.classList.contains('translate-x-full'));
   },
   isWishlistOpen() {
     const el = document.getElementById('wishlistDrawer');
     return !!(el && !el.classList.contains('translate-x-full'));
   },
   isAccountOpen() {
     const el = document.getElementById('accountModal');
     return !!(el && !el.classList.contains('hidden'));
   },
   pushOverlay(name) {
     try {
       const prev = (history.state && typeof history.state === 'object') ? history.state : {};
       if (prev.sbtOverlay === name) return;
       history.pushState({ sbtApp: true, sbtOverlay: name }, '', this.currentUrl());
     } catch (_) {}
   },
   hideOverlay(name) {
     this.freezeRing();
     if (name === 'search') {
       const modal = document.getElementById('searchModal');
       if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
       document.body.classList.remove('sbt-search-open');
       document.body.style.overflow = document.body.dataset.sbtPreviousOverflow || '';
     } else if (name === 'product') {
       const modal = document.getElementById('sareeDetailModal');
       if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
       document.body.classList.remove('sbt-product-open');
     } else if (name === 'cart') {
       const drawer = document.getElementById('cartDrawer');
       const backdrop = document.getElementById('cartDrawerBackdrop');
       if (drawer) drawer.classList.add('translate-x-full');
       if (backdrop) backdrop.classList.add('hidden');
     } else if (name === 'wishlist') {
       const drawer = document.getElementById('wishlistDrawer');
       const backdrop = document.getElementById('wishlistBackdrop');
       if (drawer) drawer.classList.add('translate-x-full');
       if (backdrop) backdrop.classList.add('hidden');
     } else if (name === 'account') {
       const modal = document.getElementById('accountModal');
       if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
     }
   },
   dismissOverlay(name) {
     if (this.suppressing) { this.hideOverlay(name); return; }
     const st = history.state;
     if (st && st.sbtApp && st.sbtOverlay === name) {
       this.suppressing = true;
       try { history.back(); } catch (_) { this.hideOverlay(name); }
       setTimeout(() => {
         if (name === 'search' && this.isSearchOpen()) this.hideOverlay('search');
         if (name === 'product' && this.isProductOpen()) this.hideOverlay('product');
         if (name === 'cart' && this.isCartOpen()) this.hideOverlay('cart');
         if (name === 'wishlist' && this.isWishlistOpen()) this.hideOverlay('wishlist');
         if (name === 'account' && this.isAccountOpen()) this.hideOverlay('account');
         this.suppressing = false;
       }, 280);
     } else {
       this.hideOverlay(name);
     }
   },
   onPopState() {
     // Close exactly one overlay. Do not call history.back() here.
     if (this.isSearchOpen()) { this.hideOverlay('search'); return; }
     if (this.isProductOpen()) { this.hideOverlay('product'); return; }
     if (this.isAccountOpen()) { this.hideOverlay('account'); return; }
     if (this.isCartOpen()) { this.hideOverlay('cart'); return; }
     if (this.isWishlistOpen()) { this.hideOverlay('wishlist'); return; }
   },
   install() {
     if (this._installed) return;
     this._installed = true;
     try {
       const st = (history.state && typeof history.state === 'object') ? history.state : {};
       history.replaceState({ ...st, sbtApp: true, sbtOverlay: null, view: 'home' }, '', this.currentUrl());
     } catch (_) {}
     window.addEventListener('popstate', () => this.onPopState());
   }
 };
 window.SBTNav.install();

 function openSearchModal() {
 window.SBTNav.freezeRing();
 if (typeof toggleCartDrawer === 'function') toggleCartDrawer(false);
 if (typeof toggleWishlistDrawer === 'function') toggleWishlistDrawer(false);
 if (typeof closeAccountModal === 'function') closeAccountModal();
 if (typeof closeMobileMore === 'function') closeMobileMore();
 const modal = document.getElementById('searchModal');
 const input = document.getElementById('quickSearchModalInput');
 if (!modal || !input) return;
 const alreadyOpen = !modal.classList.contains('hidden');
 if (!alreadyOpen) window.SBTNav.pushOverlay('search');
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 document.body.classList.add('sbt-search-open');
 document.body.dataset.sbtPreviousOverflow = document.body.style.overflow || '';
 document.body.style.overflow = 'hidden';
 input.value = '';
 renderQuickSearchResults('');
 requestAnimationFrame(() => input.focus({ preventScroll: true }));
 }

 function hideSearchModalNow() {
 window.SBTNav.hideOverlay('search');
 }

 function closeSearchModal() {
 if (!window.SBTNav.isSearchOpen()) return;
 window.SBTNav.dismissOverlay('search');
 }

 function renderQuickSearchResults(query) {
 const box = document.getElementById('quickSearchResults');
 const q = String(query || '').trim().toLowerCase();
 const matches = state.sarees.filter((s) => {
 const sid = getSareeIdentifier(s).toLowerCase();
 return !q ||
 String(s.title || '').toLowerCase().includes(q) ||
 String(s.cluster || '').toLowerCase().includes(q) ||
 String(s.weave || '').toLowerCase().includes(q) ||
 sid.includes(q);
 });
 // Keep the empty search lightweight: show only five curated suggestions.
 // When a customer types, show at most eight matching products at a time.
 const visibleMatches = matches.slice(0, q ? 8 : 5);
 const resultCards = visibleMatches.map((s) => {
 const sid = getSareeIdentifier(s);
 return `
 <button
 ${act('click', 'searchPickSaree', [s.id])}
 class="w-full p-2.5 rounded-2xl hover:bg-tussar-100 flex items-center gap-3.5 text-left transition"
 >
 <img src="${s.image}" ${act('error', 'imgFallback', [s.fallbackImage])} alt="${s.title}" class="w-12 h-14 rounded-xl object-cover shrink-0" loading="lazy" />
 <div class="flex-1 min-w-0">
 <p class="font-serif text-base font-bold text-stone-900 truncate">${s.title}</p>
 <p class="text-xs text-stone-500">${s.cluster} • Saree ID: ${sid}</p>
 </div>
 <span class="font-serif font-bold text-sm text-sindoor-800">${formatINR(s.price)}</span>
 </button>
 `;
 }).join('');
 const heading = q ? `Matching sarees (${matches.length})` : 'Popular picks';
 const more = matches.length > visibleMatches.length
   ? `<p class="px-3 pt-2 pb-1 text-center text-[11px] text-stone-500">Showing ${visibleMatches.length} ${q ? 'matches' : 'suggestions'}. Type to narrow your search.</p>`
   : '';
 box.innerHTML = `<p class="px-3 pt-2 pb-1 text-[10px] font-mono uppercase tracking-[.18em] text-stone-500">${heading}</p>` +
   (resultCards || `<p class="p-6 text-center text-xs text-stone-500">No matching sarees found. Try a collection, fabric or Saree ID.</p>`) + more;
 }

 function openAccountModal() {
 // Account view is exclusive on mobile; never let it sit behind another drawer.
 if (window.SBTNav) {
   if (window.SBTNav.isSearchOpen()) window.SBTNav.hideOverlay('search');
   if (window.SBTNav.isCartOpen()) window.SBTNav.hideOverlay('cart');
   if (window.SBTNav.isWishlistOpen()) window.SBTNav.hideOverlay('wishlist');
   if (window.SBTNav.isProductOpen()) window.SBTNav.hideOverlay('product');
 }
 if (typeof closeMobileMore === 'function') closeMobileMore();
 const modal = document.getElementById('accountModal');
 if (!modal) return;
 const already = !modal.classList.contains('hidden');
 if (!already && window.SBTNav) window.SBTNav.pushOverlay('account');
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 syncAccountModalUI();
 }

 function closeAccountModal() {
 if (window.SBTNav && window.SBTNav.isAccountOpen()) {
   window.SBTNav.dismissOverlay('account');
   return;
 }
 const modal = document.getElementById('accountModal');
 if (!modal) return;
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 }

 /* --------------------------- customer accounts (stored in the database) --------------------------- */

 function togglePatronAuthMode() {
 state.authMode = state.authMode === 'register' ? 'login' : 'register';
 syncAuthModeUI();
 }

 function syncAuthModeUI() {
 const register = state.authMode === 'register';
 const byId = (id) => document.getElementById(id);
 ['patronNameWrap', 'patronEmailWrap', 'patronConsentWrap', 'patronUpdatesWrap'].forEach((id) => {
 const el = byId(id);
 if (el) el.classList.toggle('hidden', !register);
 });
 const name = byId('patronNameInput');
 if (name) name.required = register;
 const consent = byId('patronConsentPrivacy');
 if (consent) consent.required = register;
 const pw = byId('patronPasswordInput');
 if (pw) pw.setAttribute('autocomplete', register ? 'new-password' : 'current-password');
 const submit = byId('patronAuthSubmit');
 if (submit) submit.textContent = register ? 'Create account' : 'Sign in';
 const text = byId('patronAuthSwitchText');
 if (text) text.textContent = register ? 'Already have an account?' : 'New here?';
 const sw = byId('patronAuthSwitch');
 if (sw) sw.textContent = register ? 'Sign in' : 'Create an account';
 }

 async function handlePatronAuth(e) {
 e.preventDefault();
 const register = state.authMode === 'register';
 const val = (id) => (document.getElementById(id)?.value || '').trim();
 const phone = val('patronPhoneInput');
 const password = document.getElementById('patronPasswordInput')?.value || '';
 const body = { phone, password };
 if (register) {
 const name = val('patronNameInput');
 const email = val('patronEmailInput');
 if (!name) { showToast('Name required', '', 'sindoor'); return; }
 if (email && !isValidEmail(email)) { showToast('Invalid email', 'Use a full address like name@gmail.com or leave it empty.', 'sindoor'); return; }
 if (!document.getElementById('patronConsentPrivacy')?.checked) {
 showToast('Acknowledgement required', 'Please accept the account data notice to continue.', 'sindoor');
 return;
 }
 Object.assign(body, { name, email, consentPrivacy: true, updatesOptIn: !!document.getElementById('patronConsentUpdates')?.checked });
 }
 const button = document.getElementById('patronAuthSubmit');
 if (button) button.disabled = true;
 try {
 const data = await customerApi(register ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify(body) });
 state.customerToken = data.token;
 try { localStorage.setItem(STORAGE_KEYS.SESSION, data.token); } catch (err) {}
 applyServerUser(data.user);
 const pw = document.getElementById('patronPasswordInput');
 if (pw) pw.value = '';
 closeAccountModal();
 showToast(`Welcome, ${state.currentUser.name}`, register ? 'Your account is ready.' : 'Your bag and wishlist are synced.');
 } catch (error) {
 showToast(register ? 'Could not create account' : 'Could not sign in', error.message || 'Please try again.', 'sindoor');
 } finally {
 if (button) button.disabled = false;
 }
 }

 // Takes the customer record from the server and merges what a guest had put in the bag before signing in.
 function applyServerUser(user) {
 const cart = (Array.isArray(user.cart) ? user.cart : []).map((l) => ({ id: String(l.id), colour: l.colour || '', qty: Number(l.qty) || 1 }));
 state.cart.forEach((g) => {
 const same = cart.find((l) => l.id === String(g.id) && l.colour === (g.colour || ''));
 if (same) same.qty = Math.min(99, same.qty + g.qty);
 else cart.push({ id: String(g.id), colour: g.colour || '', qty: Math.min(99, g.qty) });
 });
 const wish = Array.from(new Set((Array.isArray(user.favourites) ? user.favourites : []).concat(state.wishlist).map(String)));
 state.currentUser = user;
 state.cart = cart;
 state.wishlist = wish;
 lastAccountSnap = '';
 persistState();
 syncAccountModalUI();
 updateBagAndWishlistUI();
 renderCatalogGrid();
 }

 async function loadAccount() {
 try {
 const data = await customerApi('/me');
 applyServerUser(data.user);
 } catch (error) {
 if (error.status === 401) endCustomerSession(false);
 }
 }

 function endCustomerSession(clearBag) {
 state.customerToken = null;
 state.currentUser = null;
 removeLocal(STORAGE_KEYS.SESSION);
 if (clearBag) { state.cart = []; state.wishlist = []; }
 removeLocal([STORAGE_KEYS.CART, STORAGE_KEYS.WISHLIST]);
 lastAccountSnap = '';
 syncAccountModalUI();
 updateBagAndWishlistUI();
 renderCatalogGrid();
 }

 async function addSavedAddress() {
 const field = document.getElementById('newAddressField');
 const val = field.value.trim();
 if (!val || !state.currentUser) return;
 const addresses = [val].concat(state.currentUser.addresses || []).filter((a, i, all) => all.indexOf(a) === i).slice(0, 10);
 try {
 const data = await customerApi('/me', {
 method: 'PUT',
 body: JSON.stringify({ name: state.currentUser.name, email: state.currentUser.email || '', address: '', addresses })
 });
 state.currentUser = { ...state.currentUser, ...data.user, cart: state.currentUser.cart };
 field.value = '';
 syncAccountModalUI();
 updateBagAndWishlistUI();
 showToast('Delivery Address Saved');
 } catch (error) {
 showToast('Address not saved', error.message || 'Please try again.', 'sindoor');
 }
 }

 async function signOutPatron() {
 const token = state.customerToken;
 if (token) { try { await customerApi('/auth/logout', { method: 'POST', body: '{}' }); } catch (err) {} }
 endCustomerSession(true);
 showToast('Signed out of Patron Account');
 }

 function syncAccountModalUI() {
 const signedOutView = document.getElementById('accountSignedOutView');
 const signedInView = document.getElementById('accountSignedInView');

 if (state.currentUser) {
 const first = state.currentUser.name.split(' ')[0];
 document.querySelectorAll('.account-nav-label').forEach((el) => {
 el.textContent = first;
 });
 if (signedOutView) signedOutView.classList.add('hidden');
 if (signedInView) signedInView.classList.remove('hidden');

 const initials = state.currentUser.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
 document.getElementById('patronAvatarInitials').textContent = initials || 'SB';
 document.getElementById('patronProfileName').textContent = state.currentUser.name;
 document.getElementById('patronProfileMeta').textContent = [state.currentUser.phone, state.currentUser.email].filter(Boolean).join(' • ');

 const list = document.getElementById('savedAddressesList');
 const addrs = state.currentUser.addresses || [];
 list.innerHTML = addrs.length
 ? addrs.map((a) => `<div class="p-2.5 rounded-xl bg-white border border-stone-200 text-xs text-stone-700">${escapeHtml(a)}</div>`).join('')
 : `<p class="text-xs text-stone-400">No addresses saved yet.</p>`;
 } else {
 document.querySelectorAll('.account-nav-label').forEach((el) => {
 el.textContent = 'Sign In';
 });
 if (signedOutView) signedOutView.classList.remove('hidden');
 if (signedInView) signedInView.classList.add('hidden');
 syncAuthModeUI();
 }
 }

 /* ------------------------ admin: customers and enquiries (from the database) ------------------------ */

 async function loadAdminCustomers() {
 if (!state.adminToken) return;
 try {
 const data = await adminApi('/admin/customers');
 state.allUsers = Array.isArray(data.customers) ? data.customers : [];
 } catch (error) {
 state.allUsers = [];
 showToast('Could not load patrons', error.message || 'Please try again.', 'sindoor');
 }
 filterAdminPatrons();
 }

 async function loadAdminEnquiries() {
 const box = document.getElementById('adminEnquiryList');
 if (!box || !state.adminToken) return;
 try {
 const data = await adminApi('/admin/enquiries');
 state.enquiries = Array.isArray(data.enquiries) ? data.enquiries : [];
 renderAdminEnquiries();
 } catch (error) {
 box.textContent = 'Could not load enquiries: ' + (error.message || 'please try again.');
 }
 }

 function renderAdminEnquiries() {
 const box = document.getElementById('adminEnquiryList');
 const count = document.getElementById('adminEnquiryCount');
 if (!box) return;
 const rows = state.enquiries || [];
 if (count) count.textContent = rows.length ? `${rows.length} enquir${rows.length === 1 ? 'y' : 'ies'}, newest first (showing up to 50).` : '';
 if (!rows.length) { box.textContent = 'No wholesale enquiries yet.'; return; }
 box.innerHTML = rows.slice(0, 50).map((q) => {
 const buttons = ['new', 'contacted', 'closed'].filter((s) => s !== q.status).map((s) =>
 `<button type="button" ${act('click', 'adminSetEnquiryStatus', [q.id, s])} class="px-2.5 py-1 rounded-full border border-black/15 text-[10px] font-semibold hover:bg-black hover:text-white transition">Mark ${escapeHtml(s)}</button>`
 ).join(' ');
 return `<div class="p-3 rounded-xl bg-neutral-50 border border-black/5 text-xs">
 <div class="flex items-start justify-between gap-2"><p class="font-semibold text-black">#${Number(q.number)} · ${escapeHtml(q.name)} — ${escapeHtml(q.business)}</p><span class="shrink-0 px-2 py-0.5 rounded-full bg-white border border-black/10 text-[10px] uppercase tracking-wide">${escapeHtml(q.status)}</span></div>
 <p class="text-neutral-600 mt-1">${escapeHtml(q.city)} · ${escapeHtml(q.phone)}${q.category ? ' · ' + escapeHtml(q.category) : ''}${q.quantity ? ' · ' + escapeHtml(q.quantity) : ''}</p>
 ${q.note ? `<p class="text-neutral-600 mt-1">${escapeHtml(q.note)}</p>` : ''}
 <p class="text-[10px] text-neutral-400 mt-1">${escapeHtml(new Date(q.createdAt).toLocaleString())}</p>
 <div class="mt-2 flex flex-wrap gap-1.5">${buttons}</div>
 </div>`;
 }).join('');
 }

 async function adminSetEnquiryStatus(id, status) {
 try {
 await adminApi(`/admin/enquiries/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status }) });
 const row = state.enquiries.find((q) => q.id === id);
 if (row) row.status = status;
 renderAdminEnquiries();
 } catch (error) {
 showToast('Could not update the enquiry', error.message || 'Please try again.', 'sindoor');
 }
 }

 // -----------------------------------------------------------------------
 // WEAVER ADMIN PORTAL — backend-authenticated password + optional TOTP MFA

 function openAdminPortal() {
 const overlay = document.getElementById('adminPortalOverlay');
 overlay.classList.remove('hidden');
 if (state.adminUnlocked) {
 document.getElementById('adminPinGate').classList.add('hidden');
 document.getElementById('adminDashboardContent').classList.remove('hidden');
 renderAdminDashboard();
 } else {
 document.getElementById('adminPinGate').classList.remove('hidden');
 document.getElementById('adminDashboardContent').classList.add('hidden');
 setTimeout(() => {
 const el = document.getElementById('adminPasswordInput');
 if (el) el.focus();
 }, 60);
 }
 }

 async function adminApi(path, options = {}) {
 const headers = { ...(options.headers || {}) };
 if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
 if (state.adminToken) headers.Authorization = `Bearer ${state.adminToken}`;
 const response = await fetch(`/api${path}`, { ...options, headers, cache: 'no-store' });
 const data = await response.json().catch(() => ({}));
 if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
 return data;
 }

 function showAdminLoginError(message) {
 const el = document.getElementById('adminLoginError');
 if (!el) return;
 el.textContent = message;
 el.classList.remove('hidden');
 }

 function clearAdminLoginError() {
 const el = document.getElementById('adminLoginError');
 if (el) { el.textContent = ''; el.classList.add('hidden'); }
 }

 async function showAdminDashboard() {
 state.adminUnlocked = true;
 state.adminChallenge = null;
 document.getElementById('adminPinGate').classList.add('hidden');
 document.getElementById('adminDashboardContent').classList.remove('hidden');
 document.getElementById('adminPasswordInput').value = '';
 document.getElementById('adminMfaInput').value = '';
 document.getElementById('adminPasswordForm').classList.remove('hidden');
 document.getElementById('adminMfaChallengeForm').classList.add('hidden');
 clearAdminLoginError();
 try { const shared = await adminApi('/admin/settings'); if (shared.settings?.contact?.whatsappLink) state.whatsappLink = shared.settings.contact.whatsappLink; } catch (e) { showToast('Could not load saved WhatsApp link', e.message, 'sindoor'); }
 await loadAdminCustomers();
 renderAdminDashboard();
 adminInitColourVariants();
 loadAdminMfaStatus();
 loadAdminEnquiries();
 offerLegacyCatalogueImport();
 }

 function openAdminPortal() {
 const overlay = document.getElementById('adminPortalOverlay');
 overlay.classList.remove('hidden');
 if (state.adminUnlocked && state.adminToken) {
 document.getElementById('adminPinGate').classList.add('hidden');
 document.getElementById('adminDashboardContent').classList.remove('hidden');
 renderAdminDashboard();
 adminInitColourVariants();
 loadAdminMfaStatus();
 loadAdminCustomers();
 loadAdminEnquiries();
 } else {
 document.getElementById('adminPinGate').classList.remove('hidden');
 document.getElementById('adminDashboardContent').classList.add('hidden');
 setTimeout(() => { const el = document.getElementById('adminPasswordInput'); if (el) el.focus(); }, 60);
 }
 }

 async function closeAdminPortal() {
 if (state.adminToken && catalogueTimer) await saveCatalogueNow();
 state.allUsers = [];
 state.enquiries = [];
 if (state.adminToken) {
 try { await adminApi('/admin/logout', { method: 'POST' }); } catch (_) { /* local logout still proceeds */ }
 }
 state.adminToken = null;
 state.adminChallenge = null;
 state.adminUnlocked = false;
 document.getElementById('adminPortalOverlay').classList.add('hidden');
 if (window.location.hash === '#admin') history.replaceState(null, '', window.location.pathname + window.location.search);
 }

 async function verifyAdminLogin(e) {
 e.preventDefault();
 clearAdminLoginError();
 const password = (document.getElementById('adminPasswordInput').value || '').trim();
 const button = document.getElementById('adminPasswordSubmit');
 button.disabled = true; button.textContent = 'Verifying…';
 try {
 const result = await adminApi('/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
 if (result.need2fa && result.challenge) {
 state.adminChallenge = result.challenge;
 document.getElementById('adminPasswordForm').classList.add('hidden');
 document.getElementById('adminMfaChallengeForm').classList.remove('hidden');
 document.getElementById('adminMfaInput').focus();
 return;
 }
 if (!result.token) throw new Error('The server did not return an admin session.');
 state.adminToken = result.token;
 showAdminDashboard();
 } catch (error) {
 showAdminLoginError(error.message || 'Could not sign in.');
 } finally {
 button.disabled = false; button.textContent = 'Continue securely →';
 }
 }

 async function verifyAdminSecondFactor(e) {
 e.preventDefault();
 clearAdminLoginError();
 const code = (document.getElementById('adminMfaInput').value || '').trim();
 const button = document.getElementById('adminMfaSubmit');
 button.disabled = true; button.textContent = 'Checking code…';
 try {
 const result = await adminApi('/admin/login/2fa', { method: 'POST', body: JSON.stringify({ challenge: state.adminChallenge, code }) });
 if (!result.token) throw new Error('The server did not return an admin session.');
 state.adminToken = result.token;
 showAdminDashboard();
 } catch (error) {
 showAdminLoginError(error.message || 'The authenticator code was rejected.');
 } finally {
 button.disabled = false; button.textContent = 'Verify and sign in →';
 }
 }

 function cancelAdminMfaChallenge() {
 state.adminChallenge = null;
 document.getElementById('adminMfaChallengeForm').classList.add('hidden');
 document.getElementById('adminPasswordForm').classList.remove('hidden');
 document.getElementById('adminMfaInput').value = '';
 clearAdminLoginError();
 }

 function setAdminMfaMessage(message, isError = false) {
 const el = document.getElementById('adminMfaMessage');
 if (!el) return;
 el.textContent = message;
 el.className = `text-xs rounded-xl px-3 py-2 ${isError ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`;
 el.classList.remove('hidden');
 }

 async function loadAdminMfaStatus() {
 if (!state.adminToken) return;
 const badge = document.getElementById('adminMfaStatusBadge');
 const summary = document.getElementById('adminMfaSummary');
 try {
 const status = await adminApi('/admin/2fa/status');
 document.getElementById('adminMfaSetupArea').classList.toggle('hidden', status.enabled);
 document.getElementById('adminMfaDisableArea').classList.toggle('hidden', !status.enabled);
 if (status.enabled) {
 badge.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold';
 badge.textContent = 'MFA enabled';
 summary.textContent = `Authenticator-based sign-in is active. ${status.backupLeft} recovery code(s) remain.`;
 } else {
 badge.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold';
 badge.textContent = 'MFA not enabled';
 summary.textContent = 'Enable MFA now. Until you do, administrator sign-in uses only the password.';
 }
 } catch (error) {
 badge.textContent = 'Status unavailable';
 summary.textContent = error.message || 'Could not read MFA status.';
 }
 }

 async function beginAdminMfaSetup() {
 try {
 const result = await adminApi('/admin/2fa/setup', { method: 'POST', body: '{}' });
 document.getElementById('adminMfaSecret').textContent = result.secret;
 document.getElementById('adminMfaSetupDetails').classList.remove('hidden');
 document.getElementById('adminMfaStartButton').classList.add('hidden');
 document.getElementById('adminMfaSetupCode').focus();
 setAdminMfaMessage('Setup key created. Add it to your authenticator app, then verify a live code.');
 } catch (error) { setAdminMfaMessage(error.message || 'Could not start MFA setup.', true); }
 }

 async function enableAdminMfa(e) {
 e.preventDefault();
 const code = document.getElementById('adminMfaSetupCode').value.trim();
 try {
 const result = await adminApi('/admin/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
 const wrap = document.getElementById('adminMfaBackupCodes');
 wrap.innerHTML = result.backupCodes.map((code) => `<code class="block rounded-lg bg-stone-50 border border-stone-200 p-2 text-center text-xs font-mono select-all">${code}</code>`).join('');
 document.getElementById('adminMfaSetupArea').classList.add('hidden');
 document.getElementById('adminMfaSetupDetails').classList.add('hidden');
 document.getElementById('adminMfaBackupArea').classList.remove('hidden');
 document.getElementById('adminMfaSetupCode').value = '';
 setAdminMfaMessage('MFA is enabled. Save your one-time recovery codes before leaving this page.');
 await loadAdminMfaStatus();
 } catch (error) { setAdminMfaMessage(error.message || 'Could not enable MFA.', true); }
 }

 async function disableAdminMfa(e) {
 e.preventDefault();
 const password = document.getElementById('adminMfaDisablePassword').value;
 const code = document.getElementById('adminMfaDisableCode').value.trim();
 if (!confirm('Disable two-factor authentication for the administrator account?')) return;
 try {
 await adminApi('/admin/2fa/disable', { method: 'POST', body: JSON.stringify({ password, code }) });
 document.getElementById('adminMfaDisablePassword').value = '';
 document.getElementById('adminMfaDisableCode').value = '';
 document.getElementById('adminMfaBackupArea').classList.add('hidden');
 setAdminMfaMessage('MFA has been disabled. Enable it again as soon as possible.');
 await loadAdminMfaStatus();
 } catch (error) { setAdminMfaMessage(error.message || 'Could not disable MFA.', true); }
 }

 function copyAdminMfaSecret() {
 const secret = document.getElementById('adminMfaSecret').textContent;
 navigator.clipboard?.writeText(secret).then(() => setAdminMfaMessage('Setup key copied. Keep it private.')).catch(() => setAdminMfaMessage('Clipboard access was blocked. Select and copy the key manually.', true));
 }

 function copyAdminMfaBackupCodes() {
 const codes = Array.from(document.querySelectorAll('#adminMfaBackupCodes code')).map((el) => el.textContent).join('\n');
 navigator.clipboard?.writeText(codes).then(() => setAdminMfaMessage('Recovery codes copied. Store them somewhere separate from this device.')).catch(() => setAdminMfaMessage('Clipboard access was blocked. Select and copy the codes manually.', true));
 }

 function dismissAdminMfaBackupCodes() {
 document.getElementById('adminMfaBackupArea').classList.add('hidden');
 document.getElementById('adminMfaBackupCodes').innerHTML = '';
 setAdminMfaMessage('Recovery codes hidden. They cannot be displayed again.');
 loadAdminMfaStatus();
 }

 // Keep old name for any leftover calls.
 function verifyAdminPin(e) { verifyAdminLogin(e); }

 function ensureCollections() {
 if (!state.collections || !state.collections.length) {
 state.collections = ['Kanchipuram', 'Elampillai', 'Dharmavaram', 'Gadwal', 'Cotton'];
 }
 }

 function renderAdminCollections() {
 ensureCollections();
 const list = document.getElementById('adminCollectionsList');
 const select = document.getElementById('admCluster');
 if (list) {
 list.innerHTML = state.collections.map((c) => `
 <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 border border-black/10 text-xs font-medium">
 ${c}
 <button type="button" ${act('click', 'adminRemoveCollection', [c])} class="text-neutral-400 hover:text-sindoor-700 text-sm leading-none">×</button>
 </span>
 `).join('');
 }
 if (select) {
 select.innerHTML = state.collections.map((c) => `<option value="${c}">${c}</option>`).join('');
 }
 }

 function adminAddCollection(e) {
 e.preventDefault();
 ensureCollections();
 const name = document.getElementById('admNewCollection').value.trim();
 if (!name) return;
 if (state.collections.some((c) => c.toLowerCase() === name.toLowerCase())) {
 showToast('Collection already exists', name, 'sindoor');
 return;
 }
 state.collections.push(name);
 persistState();
 document.getElementById('admNewCollection').value = '';
 renderAdminCollections();
 renderCategoryBar();
 renderColourFilterBar();
 showToast('Collection created', name);
 }

 function adminRemoveCollection(name) {
 ensureCollections();
 if (state.collections.length <= 1) {
 showToast('Keep at least one collection', '', 'sindoor');
 return;
 }
 state.collections = state.collections.filter((c) => c !== name);
 persistState();
 renderAdminCollections();
 renderCategoryBar();
 renderColourFilterBar();
 showToast('Collection removed', name);
 }

 let adminImageList = []; // data URLs + URLs for multi-image

 function renderAdminImagePreviews() {
 const wrap = document.getElementById('admImagePreviewWrap');
 const list = document.getElementById('admImagePreviewList');
 if (!wrap || !list) return;
 if (!adminImageList.length) {
 wrap.classList.add('hidden');
 list.innerHTML = '';
 return;
 }
 wrap.classList.remove('hidden');
 list.innerHTML = adminImageList.map((src, i) => `
 <div class="relative group">
 <img src="${src}" class="h-20 w-16 rounded-lg object-cover border border-black/10" alt="Img ${i+1}" />
 <button type="button" ${act('click', 'adminRemoveImage', [i])} class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black text-white text-[10px] font-bold leading-none">×</button>
 ${i === 0 ? '<span class="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/70 text-white text-[8px]">Cover</span>' : ''}
 </div>
 `).join('');
 }

 async function previewAdminImages(e) {
 const input = e.target;
 const files = input.files ? Array.from(input.files) : [];
 if (!files.length) return;
 for (const file of files) {
 try {
 adminImageList.push(await uploadAdminImage(file));
 } catch (error) {
 showToast('Photo not uploaded', error.message || 'Please try again.', 'sindoor');
 }
 }
 renderAdminImagePreviews();
 input.value = '';
 }

 function adminAddImageUrl() {
 const input = document.getElementById('admImage');
 const url = (input && input.value || '').trim();
 if (!url) return;
 adminImageList.push(url);
 input.value = '';
 renderAdminImagePreviews();
 }

 function adminRemoveImage(idx) {
 adminImageList.splice(idx, 1);
 renderAdminImagePreviews();
 }

 function renderAdminDashboard() {
 ensureCollections();
 renderAdminCollections();
 const wa = document.getElementById('admWhatsappInput');
 if (wa) wa.value = state.whatsappLink || '';
 const em = document.getElementById('admContactEmailInput');
 if (em) em.value = state.contactEmail || '';
 const waNumber = document.getElementById('admWhatsappNumberInput');
 if (waNumber) waNumber.value = state.whatsappNumber || '';
 syncPublicContactEmail();
 document.getElementById('adminCatalogCount').textContent = state.sarees.length;

 document.getElementById('adminSareesList').innerHTML = state.sarees.map((s) => {
 const sid = getSareeIdentifier(s);
 const onRing = s.featured !== false;
 const isAvail = s.available !== false;
 const imgCount = (s.images && s.images.length) || 1;
 if (!s.swatches || !s.swatches.length) {
 if (s.colour) s.swatches = [{ name: s.colour, hex: '#8E1B20', available: true, images: [] }];
 else s.swatches = [];
 }
 const swatches = s.swatches;
 const colourDots = swatches.map((sw) => {
 const unavail = sw.available === false;
 return `<span title="${sw.name}${unavail ? ' (out of stock)' : ''}"
 class="relative inline-block w-4 h-4 rounded-full border border-black/15 ${unavail ? 'opacity-40' : ''}"
 style="background:${sw.hex || '#888'}">${unavail ? '<span class="absolute inset-0 flex items-center justify-center text-[8px] text-white font-bold">✕</span>' : ''}</span>`;
 }).join('');
 const safeId = String(s.id).replace(/"/g, '');
 const colourRows = swatches.map((sw, ci) => {
 const unavail = sw.available === false;
 const picCount = (sw.images && sw.images.length) || 0;
 const thumbs = (sw.images || []).slice(0, 4).map((src, pi) => `
 <div class="relative w-9 h-11 rounded-md overflow-hidden border border-black/10 group">
 <img src="${src}" class="w-full h-full object-cover" alt="" />
 <button type="button" data-action="rm-photo" data-sid="${safeId}" data-ci="${ci}" data-pi="${pi}"
 class="absolute inset-0 bg-black/50 text-white text-[9px] opacity-0 group-hover:opacity-100">✕</button>
 </div>`).join('');
 return `
 <div class="p-2.5 rounded-xl bg-white border border-black/8 space-y-2">
 <div class="flex flex-wrap items-center gap-2">
 <span class="w-5 h-5 rounded-full border border-black/15 shrink-0" style="background:${sw.hex || '#888'}"></span>
 <span class="text-xs font-medium text-black min-w-[90px]">${sw.name}</span>
 <span class="text-[10px] font-mono text-neutral-400">${sw.hex || '—'}</span>
 <span class="text-[10px] text-neutral-500">${picCount} photo${picCount !== 1 ? 's' : ''}</span>
 <button type="button" data-action="toggle-stock" data-sid="${safeId}" data-ci="${ci}"
 class="ml-auto px-2.5 py-1 rounded-full text-[10px] font-semibold border ${unavail ? 'bg-neutral-100 border-neutral-300 text-neutral-500' : 'bg-emerald-50 border-emerald-600 text-emerald-800'}">
 ${unavail ? 'Out of stock' : 'In stock'}
 </button>
 <button type="button" data-action="remove-colour" data-sid="${safeId}" data-ci="${ci}"
 class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-sindoor-50 text-sindoor-700 border border-sindoor-200 hover:bg-sindoor-100">
 Remove
 </button>
 </div>
 <div class="flex flex-wrap items-center gap-1.5 pl-7">
 ${thumbs}
 <label class="px-2.5 py-1 rounded-full bg-neutral-900 text-white text-[10px] font-semibold cursor-pointer hover:bg-black">
 + Photo
 <input type="file" accept="image/*" multiple class="hidden" data-action="add-photo" data-sid="${safeId}" data-ci="${ci}" />
 </label>
 </div>
 </div>`;
 }).join('') || '<p class="text-[11px] text-neutral-400 px-1">No colour variants yet.</p>';
 return `
 <div class="rounded-2xl bg-neutral-50 border border-black/8 ${isAvail ? '' : 'opacity-75'} overflow-hidden" data-saree-card="${safeId}">
 <div class="flex items-center justify-between gap-3 p-3.5">
 <div class="flex items-center gap-3 min-w-0">
 <img src="${s.image}" ${act('error', 'imgFallback', [s.fallbackImage])} alt="${s.title}" class="w-12 h-14 rounded-xl object-cover shrink-0" />
 <div class="min-w-0">
 <p class="font-serif text-base font-bold text-black truncate">${s.title}</p>
 <p class="text-xs text-neutral-500">${s.cluster} • ${formatINR(s.price)} • ${imgCount} pic${imgCount>1?'s':''} • <span class="font-mono">ID: ${sid}</span></p>
 <div class="flex items-center gap-1.5 mt-1.5 flex-wrap">
 ${colourDots || '<span class="text-[10px] text-neutral-400">No colours</span>'}
 <span class="text-[10px] text-neutral-400 ml-0.5">${swatches.length} colour${swatches.length!==1?'s':''}</span>
 </div>
 </div>
 </div>
 <div class="flex flex-wrap items-center justify-end gap-2 shrink-0">
 <button type="button" data-action="toggle-panel" data-sid="${safeId}" class="px-3 py-1.5 rounded-full text-xs font-semibold border bg-white border-black/15 text-neutral-700 hover:border-black" title="View & manage colours">
 Colours ▾
 </button>
 <button type="button" ${act('click', 'adminToggleAvailable', [safeId])} class="px-3 py-1.5 rounded-full text-xs font-semibold border ${isAvail ? 'bg-emerald-50 border-emerald-600 text-emerald-800' : 'bg-neutral-200 border-neutral-400 text-neutral-600'}">
 ${isAvail ? 'Available' : 'Unavailable'}
 </button>
 <button type="button" ${act('click', 'adminToggleFeatured', [safeId])} class="px-3 py-1.5 rounded-full text-xs font-semibold border ${onRing ? 'bg-zari-400/20 border-zari-500 text-stone-900' : 'bg-white border-black/15 text-neutral-500'}">
 ${onRing ? 'On Ring' : 'Off Ring'}
 </button>
 <button type="button" ${act('click', 'adminRemoveSaree', [safeId])} class="px-3 py-1.5 rounded-full bg-sindoor-700 hover:bg-sindoor-600 text-white text-xs font-semibold">
 Delete
 </button>
 </div>
 </div>
 <div id="admColourPanel-${safeId}" class="hidden border-t border-black/8 px-3.5 pb-3.5 pt-2 space-y-2 bg-white/60" data-colour-panel="${safeId}">
 <p class="text-[10px] font-mono uppercase tracking-wider text-neutral-500">Colour variants of this design <span class="normal-case tracking-normal text-neutral-400">(one product on the ring — customers pick the tone)</span></p>
 <div class="space-y-1.5">${colourRows}</div>
 <div class="flex flex-wrap items-end gap-2 pt-1 border-t border-black/5 mt-1 pt-2">
 <div class="flex-1 min-w-[120px]">
 <label class="block text-[10px] text-neutral-500 mb-0.5">New colour name</label>
 <input data-role="quick-name" data-sid="${safeId}" type="text" placeholder="e.g. Rani Pink" class="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-black/10 text-xs focus:outline-none focus:border-black" />
 </div>
 <div>
 <label class="block text-[10px] text-neutral-500 mb-0.5">Hex</label>
 <input data-role="quick-hex" data-sid="${safeId}" type="color" value="#A61C4C" class="w-9 h-8 rounded-lg border border-black/10 cursor-pointer" />
 </div>
 <button type="button" data-action="quick-add" data-sid="${safeId}" class="px-3 py-1.5 rounded-full bg-black text-white text-[11px] font-semibold hover:bg-neutral-800">
 + Add colour
 </button>
 </div>
 </div>
 </div>
 `;
 }).join('');

 // Event delegation for colour panel actions (reliable vs inline handlers)
 const listEl = document.getElementById('adminSareesList');
 if (listEl && !listEl._colourDelegateBound) {
 listEl._colourDelegateBound = true;
 listEl.addEventListener('click', (ev) => {
 const btn = ev.target.closest('[data-action]');
 if (!btn || !listEl.contains(btn)) return;
 const action = btn.getAttribute('data-action');
 const sid = btn.getAttribute('data-sid');
 const ci = parseInt(btn.getAttribute('data-ci') || '-1', 10);
 const pi = parseInt(btn.getAttribute('data-pi') || '-1', 10);
 if (action === 'toggle-panel') adminToggleColourPanel(sid);
 else if (action === 'toggle-stock') adminToggleColourStock(sid, ci);
 else if (action === 'remove-colour') adminRemoveColour(sid, ci);
 else if (action === 'rm-photo') adminRemoveColourPhoto(sid, ci, pi);
 else if (action === 'quick-add') adminQuickAddColour(sid);
 });
 listEl.addEventListener('change', (ev) => {
 const input = ev.target;
 if (!input || input.getAttribute('data-action') !== 'add-photo') return;
 const sid = input.getAttribute('data-sid');
 const ci = parseInt(input.getAttribute('data-ci') || '-1', 10);
 adminAddColourPhotos(sid, ci, input.files);
 input.value = '';
 });
 }

 // Patrons dropdown + search
 filterAdminPatrons();
 const detail = document.getElementById('adminSelectedPatron');
 if (detail) detail.innerHTML = 'Choose a patron from the list to view details.';
 syncWhatsappLinkPreview();
 }

 function filterAdminPatrons() {
 const dd = document.getElementById('adminUsersDropdown');
 const countEl = document.getElementById('adminPatronCount');
 if (!dd) return;
 const q = (document.getElementById('adminPatronSearch')?.value || '').trim().toLowerCase();
 const qDigits = q.replace(/\D/g, '');
 const users = state.allUsers || [];
 const matched = users
 .map((u, i) => ({ u, i }))
 .filter(({ u }) => {
 if (!q) return true;
 const name = (u.name || '').toLowerCase();
 const email = (u.email || '').toLowerCase();
 const phone = String(u.phone || '').toLowerCase();
 const phoneDigits = phone.replace(/\D/g, '');
 return name.includes(q) || email.includes(q) || phone.includes(q) ||
 (qDigits.length >= 3 && phoneDigits.includes(qDigits));
 });
 dd.innerHTML = '<option value="">Select a patron…</option>' +
 matched.map(({ u, i }) =>
 `<option value="${i}">${escapeHtml(u.name || 'Patron')} (${escapeHtml(u.phone || 'no phone')})${u.updatesOptIn ? ' · updates' : ''}</option>`
 ).join('');
 if (countEl) {
 countEl.textContent = q
 ? `${matched.length} match${matched.length !== 1 ? 'es' : ''} of ${users.length} patron${users.length !== 1 ? 's' : ''}`
 : `${users.length} registered patron${users.length !== 1 ? 's' : ''}`;
 }
 const detail = document.getElementById('adminSelectedPatron');
 if (detail) detail.innerHTML = matched.length
 ? 'Choose a patron from the list to view details.'
 : (q ? 'No patrons match that search.' : 'No patrons signed in yet.');
 }

 function showSelectedPatron() {
 const dd = document.getElementById('adminUsersDropdown');
 const detail = document.getElementById('adminSelectedPatron');
 if (!dd || !detail) return;
 const idx = dd.value;
 if (idx === '') {
 detail.innerHTML = 'Choose a patron from the list to view details.';
 return;
 }
 const u = state.allUsers[parseInt(idx, 10)];
 if (!u) return;
 detail.innerHTML = `
 <p class="font-semibold text-black">${escapeHtml(u.name || '—')}</p>
 <p class="text-xs text-neutral-600 mt-1">${escapeHtml(u.phone || 'No phone')}${u.email ? ' · ' + escapeHtml(u.email) : ''}</p>
 ${(u.addresses || []).length ? `<p class="text-[11px] text-neutral-500 mt-1">${(u.addresses || []).map(escapeHtml).join('<br>')}</p>` : ''}
 <p class="text-[11px] mt-1 ${u.updatesOptIn ? 'text-emerald-700 font-semibold' : 'text-neutral-400'}">${u.updatesOptIn ? '✓ Opted in for stock updates' : 'Not opted in for updates'}</p>
 ${u.createdAt ? `<p class="text-[10px] text-neutral-400 mt-1">Joined: ${escapeHtml(new Date(u.createdAt).toLocaleString())}</p>` : ''}
 `;
 }

 function syncWhatsappLinkPreview() {
 const link = String(state.whatsappLink || '').trim();
 const el = document.getElementById('admWhatsappLinkPreview');
 if (el) {
 el.href = link || '#';
 el.textContent = link || 'Paste a WhatsApp link and save';
 }
 const publicLink = document.getElementById('publicWhatsappJoinLink');
 if (publicLink) {
 publicLink.href = link || '#';
 publicLink.textContent = link ? 'Join our WhatsApp' : '';
 publicLink.classList.toggle('hidden', !link);
 }
 const floatingTab = document.getElementById('floatingWhatsappJoinTab');
 if (floatingTab) {
 floatingTab.href = link || '#';
 floatingTab.classList.toggle('hidden', !link);
 floatingTab.classList.toggle('inline-flex', !!link);
 }
 }

 function adminCopyWhatsappLink() {
 const link = String(state.whatsappLink || '').trim();
 if (!link) {
 showToast('No WhatsApp link', 'Paste and save a link first.', 'sindoor');
 return;
 }
 navigator.clipboard?.writeText(link)
 .then(() => showToast('Link copied', link))
 .catch(() => showToast('Copy failed', link, 'sindoor'));
 }

 function setAdmColour(name, hex) {
      // legacy helper → route to new multi-variant preset
      adminPresetColour(name, hex);
    }

    function getSareeColours(s) {
      if (s.swatches && s.swatches.length) return s.swatches.map((x) => x.name).filter(Boolean);
      if (s.colour) return [s.colour];
      return [];
    }

    function getColourHexMap() {
      const map = {}; // name -> { hex, count }
      state.sarees.forEach((s) => {
        if (s.swatches && s.swatches.length) {
          s.swatches.forEach((sw) => {
            const key = (sw.name || '').trim();
            if (!key) return;
            if (!map[key]) map[key] = { hex: sw.hex || '#888888', count: 0 };
            map[key].count += 1;
            if (sw.hex) map[key].hex = sw.hex;
          });
        } else if (s.colour) {
          const key = s.colour.trim();
          if (!key) return;
          if (!map[key]) map[key] = { hex: '#888888', count: 0 };
          map[key].count += 1;
        }
      });
      return map;
    }

    let colourFilterExpanded = false;

    function renderColourFilterBar() {
      const bar = document.getElementById('colourFilterBar');
      if (!bar) return;
      const map = getColourHexMap();
      const colours = Object.keys(map).sort((a, b) => a.localeCompare(b));
      if (!state.activeColour) state.activeColour = 'All';
      if (!colours.length) {
        bar.innerHTML = '';
        return;
      }

      const LIMIT = 18;
      const showAll = colourFilterExpanded || colours.length <= LIMIT;
      const visible = showAll ? colours : colours.slice(0, LIMIT);
      const hiddenCount = colours.length - visible.length;
      const allActive = state.activeColour === 'All';
      const activeHex = (!allActive && map[state.activeColour]) ? map[state.activeColour].hex : null;

      const swatchesHtml = visible.map((c) => {
        const active = state.activeColour === c;
        const info = map[c];
        const hex = info.hex || '#888888';
        const isLight = (() => {
          const h = hex.replace('#', '');
          if (h.length !== 6) return false;
          const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
          return (r * 299 + g * 587 + b * 114) / 1000 > 180;
        })();
        return `
          <button type="button"
            ${act('click', 'filterByColour', [c])}
            aria-label="${c}"
            title="${c}"
            class="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 shadow-sm transition active:scale-95 ${
              active
                ? 'ring-2 ring-offset-2 ring-black scale-105 border-white'
                : (isLight ? 'border-black/15' : 'border-white/50')
            }"
            style="background:${hex}">
            ${active ? '<span class="absolute inset-0 flex items-center justify-center text-white text-sm drop-shadow" style="text-shadow:0 1px 2px rgba(0,0,0,.45)">✓</span>' : ''}
          </button>`;
      }).join('');

      bar.innerHTML = `
        <div class="rounded-2xl border border-black/8 bg-white p-3.5 sm:p-4">
          <div class="flex items-center justify-between gap-3 mb-3">
            <div>
              <p class="text-[10px] font-mono uppercase tracking-wider text-neutral-500">Pick a colour</p>
              <p class="text-[11px] text-neutral-400 mt-0.5">Tap any circle — no need to know the name</p>
            </div>
            <button type="button" ${act('click', 'filterByColour', ["All"])}
              class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold transition ${allActive ? 'bg-black text-white' : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700'}">
              All
            </button>
          </div>
          <div class="flex flex-wrap gap-2.5 sm:gap-3">
            ${swatchesHtml}
            ${hiddenCount > 0 ? `
              <button type="button" ${act('click', 'setColourFilterExpanded', [true])}
                class="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-dashed border-black/20 text-[11px] font-semibold text-neutral-500 hover:border-black hover:text-black">
                +${hiddenCount}
              </button>` : ''}
            ${colourFilterExpanded && colours.length > LIMIT ? `
              <button type="button" ${act('click', 'setColourFilterExpanded', [false])}
                class="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-dashed border-black/20 text-[10px] font-semibold text-neutral-500 hover:border-black hover:text-black">
                Less
              </button>` : ''}
          </div>
          ${!allActive && state.activeColour ? `
            <div class="mt-3 pt-2.5 border-t border-black/5 flex items-center gap-2.5 text-sm">
              <span class="w-5 h-5 rounded-full border border-black/10 shrink-0" style="background:${activeHex || '#888'}"></span>
              <span class="text-neutral-600">Showing <strong class="text-black">${state.activeColour}</strong></span>
              <button type="button" ${act('click', 'filterByColour', ["All"])} class="ml-auto text-sindoor-700 font-semibold text-xs hover:underline">Clear</button>
            </div>` : ''}
        </div>`;
    }

    function filterByColour(c) {
      state.activeColour = c;
      catalogVisibleCount = CATALOG_PAGE_SIZE;
      renderColourFilterBar();
      renderCatalogGrid();
    }

    /* ---- Admin multi-colour variant helpers (with per-colour photos) ---- */
    let admVariantSeq = 0;

    function adminAddColourVariant(name, hex, images) {
      const wrap = document.getElementById('admColourVariants');
      if (!wrap) return;
      const id = 'cv-' + (++admVariantSeq);
      const n = name || '';
      const h = hex || '#8E1B20';
      const imgs = Array.isArray(images) ? images.slice() : [];
      const row = document.createElement('div');
      row.className = 'adm-colour-row rounded-xl bg-white border border-black/8 p-3 space-y-2';
      row.dataset.vid = id;
      row._images = imgs;
      row.innerHTML = `
        <div class="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <span data-role="num" class="text-[10px] font-mono text-neutral-400 w-5 shrink-0">${wrap.children.length + 1}</span>
          <input type="text" data-role="name" required placeholder="Colour name e.g. Rani Pink" value="${n.replace(/"/g, '&quot;')}"
            class="flex-1 min-w-[120px] px-3 py-2 rounded-lg bg-neutral-50 border border-black/10 text-sm focus:outline-none focus:border-black" />
          <input type="color" data-role="hexpicker" value="${h}" class="w-10 h-9 rounded-lg border border-black/10 cursor-pointer bg-white shrink-0" title="Approximate colour" />
          <input type="text" data-role="hextext" value="${h}" placeholder="#RRGGBB"
            class="w-[92px] px-2 py-2 rounded-lg bg-neutral-50 border border-black/10 font-mono text-xs focus:outline-none focus:border-black shrink-0" />
          <label class="flex items-center gap-1.5 text-[11px] text-neutral-600 shrink-0 cursor-pointer select-none" title="Uncheck if this colour is out of stock">
            <input type="checkbox" data-role="available" checked class="w-3.5 h-3.5 rounded border-black/20 text-emerald-600" />
            In stock
          </label>
          <button type="button" ${act('click', 'adminRemoveColourRow', [{$: 'this'}])}
            class="px-2 py-1.5 rounded-lg text-neutral-400 hover:text-sindoor-700 hover:bg-sindoor-50 text-xs shrink-0" title="Remove">✕</button>
        </div>
        <div class="pl-5 space-y-1.5">
          <p class="text-[10px] font-mono uppercase tracking-wider text-neutral-500">Photos for this colour</p>
          <div class="flex flex-wrap gap-2 items-center">
            <label class="px-3 py-1.5 rounded-full bg-neutral-900 text-white text-[11px] font-semibold cursor-pointer hover:bg-black">
              Upload
              <input type="file" accept="image/*" multiple class="hidden" data-role="file" />
            </label>
            <div class="flex gap-1.5 flex-1 min-w-[160px]">
              <input type="text" data-role="url" placeholder="Or paste image URL" class="flex-1 px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-black/10 text-xs focus:outline-none focus:border-black" />
              <button type="button" data-role="addurl" class="px-2.5 py-1.5 rounded-full bg-neutral-200 hover:bg-neutral-300 text-[11px] font-semibold">Add</button>
            </div>
          </div>
          <div data-role="previews" class="flex flex-wrap gap-1.5"></div>
        </div>
      `;
      const picker = row.querySelector('[data-role="hexpicker"]');
      const text = row.querySelector('[data-role="hextext"]');
      picker.addEventListener('input', () => { text.value = picker.value; });
      text.addEventListener('input', () => {
        const v = text.value.trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(v)) picker.value = v;
      });
      const fileInput = row.querySelector('[data-role="file"]');
      fileInput.addEventListener('change', async (e) => {
        const input = e.target;
        const files = Array.from(input.files || []);
        input.value = '';
        for (const f of files) {
          try {
            row._images.push(await uploadAdminImage(f));
            adminRenderVariantPreviews(row);
          } catch (error) {
            showToast('Photo not uploaded', error.message || 'Please try again.', 'sindoor');
          }
        }
      });

      row.querySelector('[data-role="addurl"]').addEventListener('click', () => {
        const inp = row.querySelector('[data-role="url"]');
        const u = (inp.value || '').trim();
        if (!u) return;
        row._images.push(u);
        inp.value = '';
        adminRenderVariantPreviews(row);
      });
      wrap.appendChild(row);
      adminRenderVariantPreviews(row);
    }

    function adminRenderVariantPreviews(row) {
      const box = row.querySelector('[data-role="previews"]');
      if (!box) return;
      const imgs = row._images || [];
      if (!imgs.length) {
        box.innerHTML = '<span class="text-[10px] text-neutral-400">No photos yet — customer will see fallback photos for this colour</span>';
        return;
      }
      box.innerHTML = imgs.map((src, i) => `
        <div class="relative w-12 h-14 rounded-lg overflow-hidden border border-black/10 group">
          <img src="${src}" class="w-full h-full object-cover" alt="" />
          <button type="button" data-idx="${i}" class="absolute inset-0 bg-black/50 text-white text-[10px] opacity-0 group-hover:opacity-100 transition">✕</button>
        </div>
      `).join('');
      box.querySelectorAll('button[data-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-idx'), 10);
          row._images.splice(idx, 1);
          adminRenderVariantPreviews(row);
        });
      });
    }

    function adminRenumberColourVariants() {
      const wrap = document.getElementById('admColourVariants');
      if (!wrap) return;
      Array.from(wrap.children).forEach((row, i) => {
        const num = row.querySelector('[data-role="num"]');
        if (num) num.textContent = String(i + 1);
      });
    }

    function adminCollectColourVariants() {
      const wrap = document.getElementById('admColourVariants');
      if (!wrap) return [];
      const list = [];
      Array.from(wrap.querySelectorAll('.adm-colour-row')).forEach((row) => {
        const name = (row.querySelector('[data-role="name"]')?.value || '').trim();
        const hexText = (row.querySelector('[data-role="hextext"]')?.value || '').trim();
        const hexPicker = row.querySelector('[data-role="hexpicker"]')?.value || '#8E1B20';
        const hex = /^#[0-9A-Fa-f]{6}$/.test(hexText) ? hexText : hexPicker;
        const images = (row._images || []).slice();
        const available = !!(row.querySelector('[data-role="available"]')?.checked);
        if (name) list.push({ name, hex, images, available });
      });
      return list;
    }

    function adminPresetColour(name, hex) {
      const wrap = document.getElementById('admColourVariants');
      if (!wrap || !wrap.children.length) {
        adminAddColourVariant(name, hex);
        return;
      }
      const rows = Array.from(wrap.querySelectorAll('.adm-colour-row'));
      const empty = rows.find((r) => !(r.querySelector('[data-role="name"]')?.value || '').trim());
      if (empty) {
        empty.querySelector('[data-role="name"]').value = name;
        empty.querySelector('[data-role="hexpicker"]').value = hex;
        empty.querySelector('[data-role="hextext"]').value = hex;
      } else {
        adminAddColourVariant(name, hex);
      }
    }

    function adminInitColourVariants() {
      const wrap = document.getElementById('admColourVariants');
      if (!wrap) return;
      wrap.innerHTML = '';
      admVariantSeq = 0;
      adminAddColourVariant('Sindoor Crimson', '#8E1B20');
    }

    function adminToggleColourPanel(id) {
      const panel = document.getElementById('admColourPanel-' + id);
      if (!panel) return;
      panel.classList.toggle('hidden');
    }

    function adminToggleColourStock(sareeId, colourIdx) {
      const s = state.sarees.find((x) => x.id === sareeId);
      if (!s || !s.swatches || !s.swatches[colourIdx]) return;
      const sw = s.swatches[colourIdx];
      sw.available = sw.available === false ? true : false;
      persistState();
      renderAdminDashboard();
      buildHeroRing();
      renderColourFilterBar();
      renderCatalogGrid();
      // re-open panel after re-render
      setTimeout(() => {
        const panel = document.getElementById('admColourPanel-' + sareeId);
        if (panel) panel.classList.remove('hidden');
      }, 0);
      showToast(sw.available === false ? 'Colour marked out of stock' : 'Colour back in stock', sw.name);
    }

    function adminRemoveColour(sareeId, colourIdx) {
      const s = state.sarees.find((x) => x.id === sareeId);
      if (!s || !s.swatches) return;
      if (s.swatches.length <= 1) {
        showToast('Keep at least one colour', 'A saree needs one colour variant. Delete the whole saree instead if needed.', 'sindoor');
        return;
      }
      const removed = s.swatches.splice(colourIdx, 1)[0];
      if (s.colour === removed.name && s.swatches[0]) s.colour = s.swatches[0].name;
      persistState();
      renderAdminDashboard();
      buildHeroRing();
      renderColourFilterBar();
      renderCatalogGrid();
      setTimeout(() => {
        const panel = document.getElementById('admColourPanel-' + sareeId);
        if (panel) panel.classList.remove('hidden');
      }, 0);
      showToast('Colour removed', removed ? removed.name : '');
    }

    function adminReopenColourPanel(sareeId) {
      setTimeout(() => {
        const panel = document.getElementById('admColourPanel-' + sareeId);
        if (panel) panel.classList.remove('hidden');
      }, 0);
    }

    function adminQuickAddColour(sareeId) {
      const s = state.sarees.find((x) => x.id === sareeId);
      if (!s) {
        showToast('Saree not found', 'Refresh the admin page and try again.', 'sindoor');
        return;
      }
      const panel = document.getElementById('admColourPanel-' + sareeId);
      const nameEl = panel ? panel.querySelector('[data-role="quick-name"]') : document.querySelector(`[data-role="quick-name"][data-sid="${sareeId}"]`);
      const hexEl = panel ? panel.querySelector('[data-role="quick-hex"]') : document.querySelector(`[data-role="quick-hex"][data-sid="${sareeId}"]`);
      const name = (nameEl && nameEl.value || '').trim();
      const hex = (hexEl && hexEl.value) || '#A61C4C';
      if (!name) {
        showToast('Colour name required', 'Type a colour name, then press + Add colour.', 'sindoor');
        if (nameEl) nameEl.focus();
        return;
      }
      if (!s.swatches) s.swatches = [];
      if (s.swatches.some((sw) => (sw.name || '').toLowerCase() === name.toLowerCase())) {
        showToast('Colour already exists', name + ' is already on this design.', 'sindoor');
        return;
      }
      s.swatches.push({ name, hex, available: true, images: [] });
      if (nameEl) nameEl.value = '';
      persistState();
      renderAdminDashboard();
      buildHeroRing();
      renderColourFilterBar();
      renderCatalogGrid();
      adminReopenColourPanel(sareeId);
      showToast('Colour added', `${name} — use + Photo on that row to add images.`);
    }

    async function adminAddColourPhotos(sareeId, colourIdx, fileList) {
      const s = state.sarees.find((x) => x.id === sareeId);
      if (!s || !s.swatches || !s.swatches[colourIdx]) return;
      const files = Array.from(fileList || []);
      if (!files.length) return;
      if (!s.swatches[colourIdx].images) s.swatches[colourIdx].images = [];
      let added = 0;
      for (const file of files) {
        try {
          s.swatches[colourIdx].images.push(await uploadAdminImage(file));
          added += 1;
        } catch (error) {
          showToast('Photo not uploaded', error.message || 'Please try again.', 'sindoor');
        }
      }
      if (!added) return;
      // Keep first colour photos as cover when primary has none
      if (colourIdx === 0 && s.swatches[0].images.length) {
        s.images = s.swatches[0].images.slice();
        s.image = s.images[0];
      }
      persistState();
      renderAdminDashboard();
      buildHeroRing();
      renderCatalogGrid();
      adminReopenColourPanel(sareeId);
      showToast('Photos added', s.swatches[colourIdx].name);
    }

    function adminRemoveColourPhoto(sareeId, colourIdx, photoIdx) {
      const s = state.sarees.find((x) => x.id === sareeId);
      if (!s || !s.swatches || !s.swatches[colourIdx] || !s.swatches[colourIdx].images) return;
      s.swatches[colourIdx].images.splice(photoIdx, 1);
      if (colourIdx === 0) {
        s.images = (s.swatches[0].images && s.swatches[0].images.length)
          ? s.swatches[0].images.slice()
          : s.images;
        if (s.images && s.images[0]) s.image = s.images[0];
      }
      persistState();
      renderAdminDashboard();
      buildHeroRing();
      renderCatalogGrid();
      adminReopenColourPanel(sareeId);
    }

    // Legacy: open add form prefilled (only if you truly need a separate listing)
    function adminDuplicateAsNewColour(id) {
      adminToggleColourPanel(id);
      showToast('Add colour here', 'Use + Add colour under this design so it stays one product on the ring.');
    }

    function adminAddSaree(e) {
 e.preventDefault();
 const title = document.getElementById('admTitle').value.trim();
 const cluster = document.getElementById('admCluster').value;
 const price = parseInt(document.getElementById('admPrice').value, 10) || 15000;
 const sareeId = document.getElementById('admSareeId').value.trim();
 const weave = document.getElementById('admWeave').value.trim();
      const variants = adminCollectColourVariants();
      const lengthSpec = (document.getElementById('admLength')?.value || '').trim() || '6.25 Meters (Incl. 0.8m Contrast Blouse)';
      if (!variants.length) {
        showToast('Colour is required', 'Add at least one colour variant before publishing.', 'sindoor');
        return;
      }
 const urlLeft = (document.getElementById('admImage').value || '').trim();
 if (urlLeft) adminImageList.push(urlLeft);
      const primary = variants[0];
      // Prefer primary colour's own photos, else shared fallback, else placeholder
      const primaryImgs = (primary.images && primary.images.length) ? primary.images : [];
      const sharedImgs = adminImageList.length ? adminImageList.slice() : [];
      const images = primaryImgs.length
        ? primaryImgs
        : (sharedImgs.length
          ? sharedImgs
          : ['https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85']);
 const image = images[0];
 const featured = !!(document.getElementById('admFeatured') && document.getElementById('admFeatured').checked);

 state.sarees.unshift({
 id: 'sbt-' + Date.now(),
 title,
 cluster,
 price,
 sareeId,
 weave,
 defaultRingColour: cluster === 'Cotton' ? 2 : 1,
 featured,
 available: true,
 badge: cluster === 'Cotton' ? 'Cotton' : 'New Loom Arrival',
 images,
 image,
 fallbackImage: images[1] || image,
 fallbackGrad: 'linear-gradient(145deg, #8B1E24 0%, #581016 60%, #C69338 100%)',
 colour: primary.name,
      lengthSpec,
      swatches: variants
    });

 adminImageList = [];
 renderAdminImagePreviews();
 const fileInput = document.getElementById('admImageFile');
 if (fileInput) fileInput.value = '';

 persistState();
 e.target.reset();
 adminInitColourVariants();
 const feat = document.getElementById('admFeatured');
 if (feat) feat.checked = true;
 closeHeroDetail();
 buildHeroRing();
 renderAdminDashboard();
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 showToast(featured ? 'Published to Storefront & Ring' : 'Published to Catalog only', `${title} — ${variants.length} colour${variants.length > 1 ? 's' : ''} (ID: ${sareeId})`);
 }

 function adminToggleFeatured(id) {
 const s = state.sarees.find((x) => x.id === id);
 if (!s) return;
 s.featured = s.featured === false ? true : false;
 persistState();
 buildHeroRing();
 renderAdminDashboard();
 showToast(s.featured ? 'Added to revolving ring' : 'Removed from revolving ring', s.title);
 }

 function adminToggleAvailable(id) {
 const s = state.sarees.find((x) => x.id === id);
 if (!s) return;
 s.available = s.available === false ? true : false;
 // If out of stock, also take off the ring so customers do not see it spinning
 if (s.available === false) s.featured = false;
 persistState();
 buildHeroRing();
 renderAdminDashboard();
 renderCatalogGrid();
 showToast(s.available ? 'Marked Available' : 'Marked Unavailable', s.title);
 }

 function adminRemoveSaree(id) {
 if (state.sarees.length <= 1) {
 showToast('At least 1 saree must remain in catalog', '', 'sindoor');
 return;
 }
 const s = state.sarees.find((x) => x.id === id);
 const label = s ? s.title : 'this saree';
 const ok = window.confirm('Delete "' + label + '" forever?\n\nThis cannot be undone. Tip: use Unavailable if you only want to hide it for now.');
 if (!ok) return;
 state.sarees = state.sarees.filter((x) => x.id !== id);
 state.cart = state.cart.filter((c) => c.id !== id);
 state.wishlist = state.wishlist.filter((w) => w !== id);
 persistState();
 closeHeroDetail();
 buildHeroRing();
 renderAdminDashboard();
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 updateBagAndWishlistUI();
 showToast('Saree deleted from catalog');
 }

 async function adminUpdateWhatsapp() {
 const field = document.getElementById('admWhatsappInput');
 const link = String(field && field.value || '').trim();
 let parsed;
 try { parsed = new URL(link); } catch (_) {
 showToast('Enter a valid WhatsApp link', 'Use https://wa.me/... or https://chat.whatsapp.com/...', 'sindoor');
 return;
 }
 const host = parsed.hostname.toLowerCase();
 if (parsed.protocol !== 'https:' || !['wa.me', 'www.whatsapp.com', 'chat.whatsapp.com', 'whatsapp.com'].includes(host)) {
 showToast('Unsupported link', 'Use a valid WhatsApp invite or wa.me link.', 'sindoor');
 return;
 }
 if (!state.adminToken) {
 showToast('Admin session expired', 'Please sign in again.', 'sindoor');
 return;
 }
 try {
 const current = await adminApi('/admin/settings');
 const settings = current.settings || {};
 settings.contact = settings.contact || {};
 settings.contact.whatsappLink = link;
 const saved = await adminApi('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
 state.whatsappLink = saved.settings?.contact?.whatsappLink || link;
 if (host === 'wa.me' && /^\/\d{10,15}$/.test(parsed.pathname)) state.whatsappNumber = parsed.pathname.replace(/\D/g, '');
 persistState();
 syncWhatsappLinkPreview();
 showToast('WhatsApp link updated', 'The saved link is now visible to all website visitors.');
 } catch (error) {
 showToast('Could not save WhatsApp link', error.message || 'Please try again.', 'sindoor');
 }
}

 async function adminUpdateWhatsappNumber() {
 const el = document.getElementById('admWhatsappNumberInput');
 const digits = String(el && el.value || '').replace(/\D/g, '');
 if (!/^[1-9]\d{9,14}$/.test(digits)) {
   showToast('Enter a valid WhatsApp number', 'Include the country code, e.g. 919876543210.', 'sindoor');
   return;
 }
 if (!state.adminToken) {
   showToast('Admin session expired', 'Please sign in again.', 'sindoor');
   return;
 }
 try {
   const current = await adminApi('/admin/settings');
   const settings = current.settings || {};
   settings.contact = settings.contact || {};
   settings.contact.whatsappNumber = digits;
   // Keep the direct-chat URL in sync when it currently points to a wa.me number.
   settings.contact.whatsappLink = `https://wa.me/${digits}`;
   const saved = await adminApi('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
   state.whatsappNumber = saved.settings?.contact?.whatsappNumber || digits;
   state.whatsappLink = saved.settings?.contact?.whatsappLink || `https://wa.me/${digits}`;
   persistState();
   syncWhatsappLinkPreview();
   showToast('WhatsApp number updated', 'All new customer enquiries will use this number.');
 } catch (error) {
   showToast('Could not save WhatsApp number', error.message || 'Please try again.', 'sindoor');
 }
}

 async function adminUpdateContactEmail() {
 const el = document.getElementById('admContactEmailInput');
 const val = (el && el.value || '').trim();
 if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
 showToast('Enter a valid email address', '', 'sindoor');
 return;
 }
 if (!state.adminToken) {
 showToast('Admin session expired', 'Please sign in again.', 'sindoor');
 return;
 }
 try {
 const current = await adminApi('/admin/settings');
 const settings = current.settings || {};
 settings.contact = settings.contact || {};
 settings.contact.email = val;
 const saved = await adminApi('/admin/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
 state.contactEmail = saved.settings?.contact?.email || val;
 syncPublicContactEmail();
 showToast('Contact email updated', val);
 } catch (error) {
 showToast('Could not save contact email', error.message || 'Please try again.', 'sindoor');
 }
 }

 function resetStoreDefaults() {
 state.sarees = DEFAULT_SAREES.map(normalizeSareeRecord);
 state.collections = ['Kanchipuram', 'Elampillai', 'Dharmavaram', 'Gadwal', 'Cotton'];
 persistState();
 closeHeroDetail();
 buildHeroRing();
 renderAdminDashboard();
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 showToast('Default Catalog Restored');
 }

 document.addEventListener('keydown', (e) => {
 if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
 e.preventDefault();
 openSearchModal();
 } else if (e.key === 'Escape') {
 e.preventDefault();
 if (window.SBTNav && window.SBTNav.isSearchOpen()) { closeSearchModal(); return; }
 if (window.SBTNav && window.SBTNav.isProductOpen()) { closeSareeModal(); return; }
 if (window.SBTNav && window.SBTNav.isAccountOpen()) { closeAccountModal(); return; }
 if (window.SBTNav && window.SBTNav.isCartOpen()) { toggleCartDrawer(false); return; }
 if (window.SBTNav && window.SBTNav.isWishlistOpen()) { toggleWishlistDrawer(false); return; }
 closeAccountModal();
 if (typeof ringActiveIdx !== 'undefined' && ringActiveIdx !== -1) closeHeroDetail();
 }
 });

 
 function initHeroAmbientEffects() {
 const hero = document.getElementById('top');
 const parallaxLayer = document.getElementById('heroAmbientParallax');
 if (!hero || !parallaxLayer || reducedMotion) return;

 hero.addEventListener('pointermove', (e) => {
 const rect = hero.getBoundingClientRect();
 const nx = (e.clientX - rect.left) / rect.width - 0.5;
 const ny = (e.clientY - rect.top) / rect.height - 0.5;
 parallaxLayer.style.transform = `translate3d(${(nx * 24).toFixed(1)}px, ${(ny * 18).toFixed(1)}px, 0)`;
 }, { passive: true });
 }

 window.onload = async function () {
 loadState();
 // The catalogue, contact details and (if signed in) the account come from the database.
 let loadedInTime = false;
 const loading = loadServerData().then(() => { loadedInTime = true; });
 await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, 3500))]);
 if (!loadedInTime) loading.then(refreshStorefront);
 syncWhatsappLinkPreview();
 syncPublicContactEmail();
 buildHeroRing();
 initHeroRingPhysics();
 initHeroAmbientEffects();
 renderCategoryBar();
 renderColourFilterBar();
 renderCatalogGrid();
 updateBagAndWishlistUI();
 syncAccountModalUI();
 updateStickyNav();
 adminInitColourVariants();

 setTimeout(dismissPreloader, 2400);

 // Open admin portal if URL already has #admin
 if (window.location.hash === '#admin') {
 openAdminPortal();
 }
 };

 // React to later navigation to /#admin
 window.addEventListener('hashchange', function () {
 if (window.location.hash === '#admin') {
 openAdminPortal();
 }
 });

/* ---------------------------------------------------------------------------------------------
 * Composite UI actions: each replaces what used to be a multi-statement inline onclick.
 * ------------------------------------------------------------------------------------------- */
function imgFallback(url) {
  // `this` is the <img>. Remove the hook first so a broken fallback cannot loop.
  this.removeAttribute('data-on-error');
  if (url) this.src = url;
}
function resetCatalogFilters() {
  state.activeColour = 'All';
  filterByCategory('All');
  const box = document.getElementById('catalogSearchInput');
  if (box) box.value = '';
  handleCatalogSearch('');
}
function openSareeOnEnter(id, ev) { if (ev && ev.key === 'Enter') openSareeModal(id); }
function modalAddToBag(id) { addToBag(id, selectedModalSwatchName); closeSareeModal(); toggleCartDrawer(true); }
function removeCartLine(idx) { state.cart.splice(idx, 1); persistState(); updateBagAndWishlistUI(); }
function wishlistMoveToBag(id) { addToBag(id); toggleWishlistDrawer(false); toggleCartDrawer(true); }
function searchPickSaree(id) { closeSearchModal(); openSareeModal(id); }
function setColourFilterExpanded(value) { colourFilterExpanded = !!value; renderColourFilterBar(); }
function adminRemoveColourRow(el) {
  const row = el && el.closest ? el.closest('.adm-colour-row') : null;
  if (row) row.remove();
  adminRenumberColourVariants();
}
function moreScrollTop() { closeMobileMore(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function moreOpenSearch() { closeMobileMore(); openSearchModal(); }
function moreOpenWishlist() { closeMobileMore(); toggleWishlistDrawer(); }
function moreOpenCart() { closeMobileMore(); toggleCartDrawer(); }
function moreOpenAccount() { closeMobileMore(); openAccountModal(); }
