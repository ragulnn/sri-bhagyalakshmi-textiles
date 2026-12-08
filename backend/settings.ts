import { Express, RequestHandler } from 'express';
import { noopAudit, diffSettings, type AuditLog } from './audit.js';
import { asyncRoute } from './security.js';
import { looksLikeEmail } from './textUtil.js';
import type { Db } from './db.js';

/**
 * Site settings: everything the shop owner can change from the admin portal without a redeploy.
 * Stored in PostgreSQL (site_settings).
 */

export type OrderMode = 'browse' | 'whatsapp' | 'online';
export const ORDER_MODES: readonly OrderMode[] = ['browse', 'whatsapp', 'online'];

export interface SiteSettings {
  contact: {
    whatsappNumber: string; // digits with country code, e.g. 917358616601
    whatsappLink: string; // public WhatsApp invite or direct chat link
    whatsappGreeting: string; // first line of every WhatsApp message customers send
    phones: { label: string; number: string }[];
    address: string;
    email: string;
    instagramUrl: string;
    youtubeUrl: string;
    youtubeName: string; // channel name shown next to the link
  };
  commerce: {
    orderMode: OrderMode;
    shippingFee: number;
    freeShippingAbove: number;
    coupons: { code: string; percent: number }[];
    browseNotice: string; // shown on the storefront when ordering is off
  };
  content: {
    shopName: string;
    announcement: { enabled: boolean; text: string };
    heroTitle: string;
    heroSubtitle: string;
    footerHeading: string;
    footerAbout: string;
    footerTagline: string;
    trustItems: string[];
  };
  wholesale: {
    heading: string;
    intro: string;
    bullets: string[];
    quantityOptions: string[];
  };
  sections: {
    justIn: boolean;
    collections: boolean;
    allCategories: boolean;
    trustStrip: boolean;
    wholesale: boolean;
    whatsappButton: boolean;
    videoShopping: boolean;
  };
}

/** What visitors may see: coupon codes stay private to the admin. */
export type PublicSettings = Omit<SiteSettings, 'commerce'> & {
  commerce: Omit<SiteSettings['commerce'], 'coupons'> & { couponsAvailable: boolean };
};

function defaultCoupons(): { code: string; percent: number }[] {
  const raw = process.env.COUPONS ?? 'LOOM10:10,WEAVER10:10';
  const out: { code: string; percent: number }[] = [];
  for (const part of raw.split(',')) {
    const [code, pct] = part.split(':');
    const percent = Number(pct);
    if (code && /^[A-Za-z0-9]{3,20}$/.test(code.trim()) && Number.isInteger(percent) && percent >= 1 && percent <= 90) {
      out.push({ code: code.trim().toUpperCase(), percent });
    }
  }
  return out;
}

export function defaultSettings(): SiteSettings {
  return {
    contact: {
      whatsappNumber: '917358616601',
      whatsappLink: 'https://wa.me/917358616601',
      whatsappGreeting: 'Vanakkam! Sri Bhagyalakshmi Textiles,',
      phones: [
        { label: '', number: '7358656601' },
        { label: 'online orders', number: '8072951729' }
      ],
      address: 'Elampillai, Salem, Tamil Nadu',
      email: '',
      instagramUrl: 'https://www.instagram.com/sribhagyalakshmitextiles/',
      youtubeUrl: 'https://youtube.com/@bhagyalakshmiellampillai?si=n5O4juCKw5ld8PuF',
      youtubeName: 'Bhagya Lakshmi Ellampillai'
    },
    commerce: {
      orderMode: process.env.ORDERS_ENABLED === 'true' ? 'online' : 'whatsapp',
      shippingFee: 150,
      freeShippingAbove: 2500,
      coupons: defaultCoupons(),
      browseNotice: 'Online ordering is paused. Browse our collection and enquire on WhatsApp.'
    },
    content: {
      shopName: 'Sri Bhagyalakshmi Textiles',
      announcement: { enabled: false, text: '' },
      heroTitle: 'SRI BHAGYALAKSHMI',
      heroSubtitle: 'TEXTILES',
      footerHeading: 'The grandeur of silk. The soul of Elampillai.',
      footerAbout:
        'A premium textile house rooted in Elampillai, Salem, bringing together thoughtful drapes for everyday elegance and life’s most treasured celebrations.',
      footerTagline: 'Woven with tradition · Elampillai',
      trustItems: [
        'Certified quality',
        'Elampillai cluster',
        'Kanchipuram guild',
        '24K pure zari',
        'Direct from weavers',
        'Insured delivery across India'
      ]
    },
    wholesale: {
      heading: 'Wholesale customers',
      intro:
        'We supply curated pattu and cotton sarees to shops, boutiques and resellers across India at competitive wholesale prices.',
      bullets: [
        'Weaver-direct wholesale pricing',
        'Bulk orders across every collection',
        'Custom colourways and designs on request',
        'Insured, tracked shipping across India',
        'Repeat-order support for regular buyers'
      ],
      quantityOptions: ['10 - 25 sarees', '25 - 50 sarees', '50 - 100 sarees', '100+ sarees']
    },
    sections: {
      justIn: true,
      collections: true,
      allCategories: true,
      trustStrip: true,
      wholesale: true,
      whatsappButton: true,
      videoShopping: true
    }
  };
}

/* ---------- validation ---------- */

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Thrown by the field helpers; sanitizeSettings turns it into a plain error message. */
class Invalid extends Error {}
const bad = (message: string): never => {
  throw new Invalid(message);
};

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

function text(v: unknown, max: number, name: string, required = false): string {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') return bad(`${name} must be text.`);
  const t = v.trim();
  if (t.length > max) return bad(`${name} is too long (max ${max} characters).`);
  if (required && !t) return bad(`${name} cannot be empty.`);
  return t;
}

function list(v: unknown, maxItems: number, maxLen: number, name: string): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return bad(`${name} must be a list.`);
  if (v.length > maxItems) return bad(`${name} can have at most ${maxItems} items.`);
  return v.map((item) => text(item, maxLen, `An item in ${name}`)).filter(Boolean);
}

function money(v: unknown, name: string): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 1_000_000) {
    return bad(`${name} must be a whole number of rupees (0 or more).`);
  }
  return n;
}

function url(v: unknown, name: string): string {
  const t = text(v, 300, name);
  if (t && !/^https?:\/\/[^\s]+$/i.test(t)) return bad(`${name} must start with https://`);
  return t;
}

/** Accepts 10-digit Indian numbers (adds 91) or any number with a country code. Returns digits only. */
export function normalizeWhatsApp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) d = '91' + d;
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

function build(input: unknown): SiteSettings {
  if (!isObj(input)) return bad('Invalid settings.');
  const d = defaultSettings();
  const c = isObj(input.contact) ? input.contact : {};
  const m = isObj(input.commerce) ? input.commerce : {};
  const t = isObj(input.content) ? input.content : {};
  const w = isObj(input.wholesale) ? input.wholesale : {};
  const s = isObj(input.sections) ? input.sections : {};

  /* contact */
  const wa = normalizeWhatsApp(c.whatsappNumber ?? d.contact.whatsappNumber);
  if (!wa) return bad('Enter the WhatsApp number with country code, for example 917358616601.');
  const phonesIn = c.phones ?? d.contact.phones;
  if (!Array.isArray(phonesIn) || phonesIn.length > 6) return bad('You can list at most 6 phone numbers.');
  const phones: { label: string; number: string }[] = [];
  for (const p of phonesIn) {
    if (!isObj(p)) return bad('Invalid phone entry.');
    const number = text(p.number, 25, 'Phone number');
    const label = text(p.label, 40, 'Phone label');
    if (!number) continue; // blank rows are simply dropped
    if (!/^\+?\d[\d\s-]{5,22}$/.test(number)) return bad(`"${number}" is not a valid phone number.`);
    phones.push({ label, number });
  }
  const email = text(c.email ?? '', 150, 'Email');
  if (email && !looksLikeEmail(email)) return bad('Enter a valid email or leave it empty.');

  /* commerce */
  const mode = m.orderMode ?? d.commerce.orderMode;
  if (!ORDER_MODES.includes(mode)) return bad('Choose how customers can order.');
  const couponsIn = m.coupons ?? d.commerce.coupons;
  if (!Array.isArray(couponsIn) || couponsIn.length > 20) return bad('You can have at most 20 coupons.');
  const seen = new Set<string>();
  const coupons: { code: string; percent: number }[] = [];
  for (const cp of couponsIn) {
    if (!isObj(cp)) return bad('Invalid coupon.');
    const code = typeof cp.code === 'string' ? cp.code.trim().toUpperCase() : '';
    const percent = typeof cp.percent === 'string' && cp.percent.trim() !== '' ? Number(cp.percent) : cp.percent;
    if (!code && (percent === undefined || percent === '' || percent === null)) continue; // empty row
    if (!/^[A-Z0-9]{3,20}$/.test(code)) return bad('Coupon codes use 3–20 letters or numbers, with no spaces.');
    if (!Number.isInteger(percent) || percent < 1 || percent > 90) return bad(`Coupon ${code} needs a discount between 1 and 90 percent.`);
    if (seen.has(code)) return bad(`Coupon ${code} is listed twice.`);
    seen.add(code);
    coupons.push({ code, percent });
  }

  /* content */
  const ann = isObj(t.announcement) ? t.announcement : {};
  const annText = text(ann.text ?? '', 200, 'Announcement');
  if (ann.enabled === true && !annText) return bad('Write the announcement text, or turn the announcement off.');

  /* wholesale */
  const quantityOptions = list(w.quantityOptions ?? d.wholesale.quantityOptions, 8, 40, 'Quantity choices');
  if (quantityOptions.length === 0) return bad('Add at least one wholesale quantity choice.');

  const flag = (k: keyof SiteSettings['sections']) => (typeof s[k] === 'boolean' ? (s[k] as boolean) : d.sections[k]);

  return {
    contact: {
      whatsappNumber: wa,
      whatsappLink: (() => { const v = text(c.whatsappLink ?? `https://wa.me/${wa}`, 2000, 'WhatsApp link'); if (!v) return `https://wa.me/${wa}`; try { const u = new URL(v); if (u.protocol !== 'https:' || !['wa.me', 'chat.whatsapp.com', 'whatsapp.com', 'www.whatsapp.com'].includes(u.hostname.toLowerCase())) return bad('Enter a valid WhatsApp link.'); return v; } catch { return bad('Enter a valid WhatsApp link.'); } })(),
      whatsappGreeting: text(c.whatsappGreeting ?? d.contact.whatsappGreeting, 150, 'WhatsApp greeting', true),
      phones,
      address: text(c.address ?? '', 200, 'Address'),
      email,
      instagramUrl: url(c.instagramUrl ?? '', 'Instagram link'),
      youtubeUrl: url(c.youtubeUrl ?? '', 'YouTube link'),
      youtubeName: text(c.youtubeName ?? d.contact.youtubeName, 80, 'YouTube channel name')
    },
    commerce: {
      orderMode: mode,
      shippingFee: money(m.shippingFee ?? d.commerce.shippingFee, 'Shipping fee'),
      freeShippingAbove: money(m.freeShippingAbove ?? d.commerce.freeShippingAbove, 'Free-shipping amount'),
      coupons,
      browseNotice: text(m.browseNotice ?? d.commerce.browseNotice, 300, 'Ordering notice')
    },
    content: {
      shopName: text(t.shopName ?? d.content.shopName, 80, 'Shop name', true),
      announcement: { enabled: ann.enabled === true, text: annText },
      heroTitle: text(t.heroTitle ?? d.content.heroTitle, 60, 'Homepage title', true),
      heroSubtitle: text(t.heroSubtitle ?? d.content.heroSubtitle, 60, 'Homepage subtitle'),
      footerHeading: text(t.footerHeading ?? d.content.footerHeading, 150, 'Footer heading'),
      footerAbout: text(t.footerAbout ?? d.content.footerAbout, 600, 'Footer description'),
      footerTagline: text(t.footerTagline ?? d.content.footerTagline, 100, 'Footer tagline'),
      trustItems: list(t.trustItems ?? d.content.trustItems, 10, 60, 'Trust strip')
    },
    wholesale: {
      heading: text(w.heading ?? d.wholesale.heading, 80, 'Wholesale heading', true),
      intro: text(w.intro ?? d.wholesale.intro, 500, 'Wholesale introduction'),
      bullets: list(w.bullets ?? d.wholesale.bullets, 8, 120, 'Wholesale points'),
      quantityOptions
    },
    sections: {
      justIn: flag('justIn'),
      collections: flag('collections'),
      allCategories: flag('allCategories'),
      trustStrip: flag('trustStrip'),
      wholesale: flag('wholesale'),
      whatsappButton: flag('whatsappButton'),
      videoShopping: flag('videoShopping')
    }
  };
}

/**
 * Validates a full settings object coming from the admin portal. Missing optional parts fall back
 * to the defaults so an older client can never wipe a setting by omission.
 */
export function sanitizeSettings(input: unknown): Result<SiteSettings> {
  try {
    return { ok: true, value: build(input) };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    throw e;
  }
}

export function toPublic(s: SiteSettings): PublicSettings {
  const { coupons, ...commerce } = s.commerce;
  return { ...s, commerce: { ...commerce, couponsAvailable: coupons.length > 0 } };
}

/* ---------- persistence + routes ---------- */

/**
 * Settings live in PostgreSQL so every replica serves the same ones. Reads are cached briefly
 * (`cacheMs`, default 5 s) because every order and enquiry consults them; a change made on one replica
 * reaches the others within that time, and is visible immediately on the replica that saved it.
 */
export function setupSettings(app: Express, db: Db, requireAdmin: RequestHandler, audit: AuditLog = noopAudit, opts: { cacheMs?: number } = {}) {
  const cacheMs = opts.cacheMs ?? 5000;
  let cache: { value: SiteSettings; at: number } | null = null;

  const parse = (data: unknown): SiteSettings => {
    const stored = sanitizeSettings(data);
    if ('error' in stored) {
      console.warn('Ignoring invalid stored site settings:', stored.error);
      return defaultSettings();
    }
    return stored.value;
  };

  async function getSettings(fresh = false): Promise<SiteSettings> {
    if (!fresh && cache && Date.now() - cache.at < cacheMs) return cache.value;
    const rows = await db.q({ role: 'guest' }, 'SELECT data FROM site_settings WHERE id = 1');
    const value = rows[0] ? parse(rows[0].data) : defaultSettings();
    cache = { value, at: Date.now() };
    return value;
  }

  app.get('/api/settings', asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ settings: toPublic(await getSettings()) });
  }));

  app.get('/api/admin/settings', requireAdmin, asyncRoute(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ settings: await getSettings(true) });
  }));

  app.put('/api/admin/settings', requireAdmin, asyncRoute(async (req, res) => {
    const result = sanitizeSettings(req.body?.settings ?? req.body);
    if ('error' in result) return res.status(400).json({ error: result.error });
    let previous: SiteSettings;
    try {
      previous = await db.tx({ role: 'admin' }, async (c) => {
        const old = await c.query('SELECT data FROM site_settings WHERE id = 1 FOR UPDATE');
        await c.query(
          `INSERT INTO site_settings (id, data, updated_at) VALUES (1, $1::jsonb, now())
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
          [JSON.stringify(result.value)]
        );
        return old.rows[0] ? parse(old.rows[0].data) : defaultSettings();
      });
    } catch (error) {
      console.error('Settings write failed:', error);
      return res.status(500).json({ error: 'Could not save the settings. Please try again.' });
    }
    cache = { value: result.value, at: Date.now() };
    const diff = diffSettings(previous, result.value);
    if (!diff.empty) audit.fromReq(req, { kind: 'admin', action: 'settings.changed', details: { changed: diff.changed } });
    res.json({ settings: result.value });
  }));

  return { getSettings };
}
