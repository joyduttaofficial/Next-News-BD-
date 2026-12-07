// Server-side SEO for NEXT NEWS BD.
//
// The app is a client-rendered React SPA, so without this every URL would
// return the same <head>. Here we render per-route <title>, description,
// canonical, Open Graph / Twitter tags and schema.org JSON-LD, plus a small
// crawlable HTML body (headlines with links) inside #root that React replaces
// on load. Also builds sitemap.xml, news-sitemap.xml, rss.xml and robots.txt.
//
// Everything editable lives in the database and is managed from the Super
// Admin "SEO" tab:
//   seo_settings   global settings (titles, templates, verification, GA4/GTM)
//   seo_overrides  per-path manual metadata (pages, publishers, articles)
//   seo_redirects  301/302 redirect rules
//   seo_not_found  404 hits seen by the server
//   seo_backlinks  backlink / outreach registry
import type { Request } from 'express';
import { BD_DISTRICTS, NEWS_CATEGORIES, PUBLISHER_TYPES } from '../shared/bangladeshData';
import { db } from './db';

export const SITE_NAME = 'NEXT NEWS BD';
export const SITE_NAME_BN = 'নেক্সট নিউজ বিডি';
const DEFAULT_SITE_URL = 'https://nextnews.moderninnovix.com';

// ---------- Tables ----------

export function initSeoTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS seo_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS seo_overrides (
      path TEXT PRIMARY KEY,
      title TEXT,
      description TEXT,
      keywords TEXT,
      h1 TEXT,
      intro TEXT,
      canonical TEXT,
      og_image TEXT,
      image_alt TEXT,
      noindex INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS seo_redirects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_path TEXT UNIQUE NOT NULL,
      to_url TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 301,
      hits INTEGER NOT NULL DEFAULT 0,
      last_hit_at TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );
    CREATE TABLE IF NOT EXISTS seo_not_found (
      path TEXT PRIMARY KEY,
      hits INTEGER NOT NULL DEFAULT 1,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      last_referrer TEXT,
      last_user_agent TEXT
    );
    CREATE TABLE IF NOT EXISTS seo_backlinks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_url TEXT NOT NULL,
      source_domain TEXT NOT NULL,
      target_url TEXT NOT NULL,
      anchor_text TEXT,
      category TEXT NOT NULL DEFAULT 'other',
      status TEXT NOT NULL DEFAULT 'planned',
      link_rel TEXT NOT NULL DEFAULT 'unknown',
      contact TEXT,
      notes TEXT,
      last_checked_at TEXT,
      last_check_result TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_seo_backlinks_domain ON seo_backlinks(source_domain);
  `);
  applySeoSetupMigration();
  applyAdsenseMigration();
  applyShareImageMigration();
}

/** One-time (2026-12-08): use the new NEXT NEWS BD share image for link previews. */
function applyShareImageMigration(): void {
  const MARKER = '_migration_2026_12_08_share_image';
  if (db.prepare('SELECT 1 FROM seo_settings WHERE key = ?').get(MARKER)) return;
  const now = new Date().toISOString();
  const row = db.prepare("SELECT value FROM seo_settings WHERE key = 'default_og_image'").get() as { value: string } | undefined;
  const put = db.prepare(
    'INSERT INTO seo_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  );
  db.transaction(() => {
    if (!row || !row.value.trim() || row.value.trim() === '/og-image.png') put.run('default_og_image', '/og-share.jpg', now, 'setup-migration');
    put.run(MARKER, 'done', now, 'setup-migration');
  })();
  settingsCache = null;
}

/** One-time (2026-12-07): connect the existing AdSense account pub-6197573010989672. */
function applyAdsenseMigration(): void {
  const MARKER = '_migration_2026_12_07_adsense';
  if (db.prepare('SELECT 1 FROM seo_settings WHERE key = ?').get(MARKER)) return;
  const now = new Date().toISOString();
  const row = db.prepare("SELECT value FROM seo_settings WHERE key = 'adsense_publisher_id'").get() as { value: string } | undefined;
  const put = db.prepare(
    'INSERT INTO seo_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  );
  db.transaction(() => {
    if (!row || !row.value.trim()) put.run('adsense_publisher_id', 'ca-pub-6197573010989672', now, 'setup-migration');
    put.run(MARKER, 'done', now, 'setup-migration');
  })();
  settingsCache = null;
}

/**
 * One-time setup values (2026-12-06): Search Console / Bing verification codes
 * and robots.txt rules for nextnews.moderninnovix.com. Fills a setting only if
 * it is empty and runs once (marker row), so later edits in the Super Admin
 * SEO panel are never overwritten.
 */
function applySeoSetupMigration(): void {
  const MARKER = '_migration_2026_12_06_connections';
  if (db.prepare('SELECT 1 FROM seo_settings WHERE key = ?').get(MARKER)) return;
  const now = new Date().toISOString();
  const values: Record<string, string> = {
    google_site_verification: 'RZWhTqs8bgKHd2g7cUqi0TE2dGfl4tZpKEuJVqfGzqQ',
    bing_site_verification: '3D0899B3D60F5730EDDC6EF828CF76F6',
    ga4_measurement_id: 'G-Z8KCS742V4',
    robots_extra: [
      '# Internal search result pages are endless combinations; keep crawlers on real pages',
      'Disallow: /search?',
      '# Campaign-tagged duplicates of normal URLs',
      'Disallow: /*?utm_',
      'Disallow: /*&utm_',
    ].join('\n'),
  };
  const get = db.prepare('SELECT value FROM seo_settings WHERE key = ?');
  const put = db.prepare(
    'INSERT INTO seo_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  );
  db.transaction(() => {
    for (const [k, v] of Object.entries(values)) {
      const row = get.get(k) as { value: string } | undefined;
      if (!row || !row.value.trim()) put.run(k, v, now, 'setup-migration');
    }
    put.run(MARKER, 'done', now, 'setup-migration');
  })();
  settingsCache = null;
}

// ---------- Settings ----------

export interface SeoSettingDef {
  key: string;
  group: 'brand' | 'home' | 'templates' | 'verification' | 'monetization' | 'social' | 'technical';
  labelBn: string;
  labelEn: string;
  type: 'text' | 'textarea';
  default: string;
  help?: string;
}

export const SEO_SETTING_DEFS: SeoSettingDef[] = [
  { key: 'site_name', group: 'brand', labelBn: 'ওয়েবসাইটের নাম', labelEn: 'Website name', type: 'text', default: SITE_NAME },
  { key: 'site_name_bn', group: 'brand', labelBn: 'বাংলা নাম', labelEn: 'Bangla name', type: 'text', default: SITE_NAME_BN },
  {
    key: 'brand_alternate_names',
    group: 'brand',
    labelBn: 'বিকল্প নাম (কমা দিয়ে)',
    labelEn: 'Alternate names (comma separated)',
    type: 'text',
    default: 'Next News BD, Next News Bangladesh, NextNewsBD',
  },
  { key: 'tagline_bn', group: 'brand', labelBn: 'ট্যাগলাইন (বাংলা)', labelEn: 'Tagline (Bangla)', type: 'text', default: 'বাংলাদেশের সব সংবাদমাধ্যমের খবর, এখন এক প্ল্যাটফর্মে।' },
  { key: 'tagline_en', group: 'brand', labelBn: 'ট্যাগলাইন (ইংরেজি)', labelEn: 'Tagline (English)', type: 'text', default: 'All your trusted news sources in one platform.' },
  {
    key: 'organization_description',
    group: 'brand',
    labelBn: 'প্রতিষ্ঠানের বর্ণনা (Schema)',
    labelEn: 'Organization description (schema)',
    type: 'textarea',
    default:
      'NEXT NEWS BD is an independent Bangladesh news aggregation platform that brings together the latest headlines from Bangladeshi and international news publishers, with the source name, publication time and a link to every original report.',
  },
  { key: 'contact_email', group: 'brand', labelBn: 'যোগাযোগের ইমেইল', labelEn: 'Contact email', type: 'text', default: '' },
  { key: 'default_og_image', group: 'brand', labelBn: 'ডিফল্ট শেয়ার ছবি URL', labelEn: 'Default share image URL', type: 'text', default: '/og-share.jpg' },
  { key: 'logo_url', group: 'brand', labelBn: 'লোগো URL (৫১২×৫১২)', labelEn: 'Logo URL (512×512)', type: 'text', default: '/logo-512.png' },

  {
    key: 'home_title',
    group: 'home',
    labelBn: 'হোমপেজ SEO টাইটেল',
    labelEn: 'Homepage SEO title',
    type: 'text',
    default: 'NEXT NEWS BD - বাংলাদেশের সকল সংবাদমাধ্যমের সর্বশেষ খবর',
  },
  {
    key: 'home_description',
    group: 'home',
    labelBn: 'হোমপেজ মেটা ডেসক্রিপশন',
    labelEn: 'Homepage meta description',
    type: 'textarea',
    default:
      'NEXT NEWS BD বাংলাদেশের একটি আধুনিক নিউজ অ্যাগ্রিগেশন প্ল্যাটফর্ম। {top_publishers}সহ {publisher_count}টি সংবাদমাধ্যমের সর্বশেষ খবর, রাজনীতি, অর্থনীতি, আন্তর্জাতিক, খেলাধুলা, প্রযুক্তি ও শিক্ষা সংবাদ এক জায়গায় পড়ুন।',
    help: '{top_publishers} ও {publisher_count} স্বয়ংক্রিয়ভাবে যুক্ত সংবাদমাধ্যম থেকে বসে।',
  },
  {
    key: 'home_h1',
    group: 'home',
    labelBn: 'হোমপেজ H1',
    labelEn: 'Homepage H1',
    type: 'text',
    default: 'বাংলাদেশের সকল সংবাদমাধ্যমের সর্বশেষ খবর, এখন এক প্ল্যাটফর্মে',
  },
  {
    key: 'home_intro',
    group: 'home',
    labelBn: 'হোমপেজ পরিচিতি',
    labelEn: 'Homepage introduction',
    type: 'textarea',
    default:
      'NEXT NEWS BD বাংলাদেশের একটি আধুনিক ডিজিটাল সংবাদ অ্যাগ্রিগেশন প্ল্যাটফর্ম। দেশের বিভিন্ন সংবাদমাধ্যমের প্রকাশিত সর্বশেষ সংবাদ এক জায়গায় খুঁজে পাওয়ার সুবিধা তৈরি করাই আমাদের লক্ষ্য।\n\nবাংলাদেশের জাতীয় সংবাদ, রাজনীতি, অর্থনীতি, আন্তর্জাতিক, খেলাধুলা, প্রযুক্তি, শিক্ষা, বিনোদনসহ গুরুত্বপূর্ণ সব বিভাগের সংবাদ সহজে অনুসরণ করুন। প্রতিটি সংবাদের সঙ্গে মূল সংবাদমাধ্যমের নাম, প্রকাশের সময় ও মূল প্রতিবেদনের লিংক দেওয়া হয়।',
  },
  {
    key: 'home_keywords',
    group: 'home',
    labelBn: 'হোমপেজ কীওয়ার্ড',
    labelEn: 'Homepage keywords',
    type: 'textarea',
    default:
      'NEXT NEWS BD, Next News Bangladesh, Next News BD News, Bangladesh News Aggregator, Bangla News Portal, Latest Bangladesh News, All Newspaper News Bangladesh, Online News Platform Bangladesh, bd news, today news, বাংলা খবর, আজকের খবর, সর্বশেষ সংবাদ',
  },

  {
    key: 'article_title_template',
    group: 'templates',
    labelBn: 'সংবাদ পেজের টাইটেল টেমপ্লেট',
    labelEn: 'Article title template',
    type: 'text',
    default: '{title} | {site}',
    help: '{title} {publisher} {category} {site}',
  },
  {
    key: 'article_description_fallback',
    group: 'templates',
    labelBn: 'সারাংশ না থাকলে ডেসক্রিপশন',
    labelEn: 'Article description when no summary',
    type: 'text',
    default: '{title} — {publisher}-এর প্রতিবেদন ({category})। মূল সূত্রসহ পড়ুন {site}-এ।',
  },
  {
    key: 'publisher_title_template',
    group: 'templates',
    labelBn: 'সংবাদমাধ্যম পেজের টাইটেল টেমপ্লেট',
    labelEn: 'Publisher page title template',
    type: 'text',
    default: '{name_bn} সংবাদ | সর্বশেষ {name_bn} খবর ({name_en}) - {site}',
    help: '{name_bn} {name_en} {site}',
  },
  {
    key: 'publisher_description_template',
    group: 'templates',
    labelBn: 'সংবাদমাধ্যম পেজের ডেসক্রিপশন টেমপ্লেট',
    labelEn: 'Publisher page description template',
    type: 'textarea',
    default:
      '{name_bn} ({name_en})-এ প্রকাশিত সর্বশেষ সংবাদ এক জায়গায় দেখুন {site}-তে। বিভিন্ন বিভাগের খবর মূল উৎস ও প্রতিবেদনের লিংকসহ অনুসরণ করুন।',
  },
  {
    key: 'category_title_template',
    group: 'templates',
    labelBn: 'বিভাগ পেজের টাইটেল টেমপ্লেট',
    labelEn: 'Category page title template',
    type: 'text',
    default: '{name_bn} সংবাদ — {name_en} News Bangladesh | {site}',
  },

  { key: 'google_site_verification', group: 'verification', labelBn: 'Google Search Console যাচাই কোড', labelEn: 'Google Search Console verification', type: 'text', default: '', help: 'HTML tag পদ্ধতির content="..." অংশটি' },
  { key: 'bing_site_verification', group: 'verification', labelBn: 'Bing Webmaster যাচাই কোড', labelEn: 'Bing Webmaster verification', type: 'text', default: '' },
  { key: 'yandex_site_verification', group: 'verification', labelBn: 'Yandex যাচাই কোড', labelEn: 'Yandex verification', type: 'text', default: '' },
  { key: 'ga4_measurement_id', group: 'verification', labelBn: 'Google Analytics 4 ID (G-XXXX)', labelEn: 'Google Analytics 4 ID (G-XXXX)', type: 'text', default: 'G-Z8KCS742V4', help: 'NEXT NEWS BD GA4 property (created 2026-12-03)' },
  { key: 'gtm_container_id', group: 'verification', labelBn: 'Google Tag Manager ID (GTM-XXXX)', labelEn: 'Google Tag Manager ID (GTM-XXXX)', type: 'text', default: '' },
  {
    key: 'adsense_publisher_id',
    group: 'monetization',
    labelBn: 'Google AdSense পাবলিশার আইডি (ca-pub-…)',
    labelEn: 'Google AdSense publisher ID (ca-pub-…)',
    type: 'text',
    default: '',
    help: 'Auto ads কোড, google-adsense-account মেটা ট্যাগ ও /ads.txt স্বয়ংক্রিয়ভাবে তৈরি হয়',
  },
  {
    key: 'ads_txt_extra',
    group: 'monetization',
    labelBn: 'ads.txt-এ অন্য বিজ্ঞাপন নেটওয়ার্কের লাইন (প্রতি লাইনে একটি)',
    labelEn: 'Extra ads.txt lines for other ad networks (one per line)',
    type: 'textarea',
    default: '',
    help: 'উদাহরণ: example-network.com, 12345, DIRECT',
  },

  {
    key: 'social_profiles',
    group: 'social',
    labelBn: 'অফিসিয়াল সোশ্যাল প্রোফাইল (প্রতি লাইনে একটি URL)',
    labelEn: 'Official social profiles (one URL per line)',
    type: 'textarea',
    default: '',
  },
  { key: 'twitter_handle', group: 'social', labelBn: 'X/Twitter হ্যান্ডেল (@ সহ)', labelEn: 'X/Twitter handle (with @)', type: 'text', default: '' },
  { key: 'facebook_app_id', group: 'social', labelBn: 'Facebook App ID', labelEn: 'Facebook App ID', type: 'text', default: '' },

  {
    key: 'robots_extra',
    group: 'technical',
    labelBn: 'robots.txt অতিরিক্ত নিয়ম',
    labelEn: 'Extra robots.txt rules',
    type: 'textarea',
    default: '',
    help: 'উদাহরণ: Disallow: /search?',
  },
  { key: 'sitemap_article_limit', group: 'technical', labelBn: 'সাইটম্যাপে সর্বোচ্চ সংবাদ', labelEn: 'Max articles in sitemap', type: 'text', default: '5000' },
  { key: 'news_sitemap_hours', group: 'technical', labelBn: 'নিউজ সাইটম্যাপের সময়সীমা (ঘণ্টা, সর্বোচ্চ ৪৮)', labelEn: 'News sitemap window (hours, max 48)', type: 'text', default: '48' },
  {
    key: 'noindex_thin_articles',
    group: 'technical',
    labelBn: 'সারাংশহীন সংবাদ noindex (1 = হ্যাঁ)',
    labelEn: 'Noindex articles without a summary (1 = yes)',
    type: 'text',
    default: '0',
  },
];

const SETTING_KEYS = new Set(SEO_SETTING_DEFS.map((d) => d.key));

let settingsCache: Record<string, string> | null = null;

export function getSeoSettings(): Record<string, string> {
  if (settingsCache) return settingsCache;
  const out: Record<string, string> = {};
  for (const d of SEO_SETTING_DEFS) out[d.key] = d.default;
  // Environment variables act as fallbacks for verification codes.
  if (process.env.GOOGLE_SITE_VERIFICATION) out.google_site_verification = process.env.GOOGLE_SITE_VERIFICATION;
  if (process.env.BING_SITE_VERIFICATION) out.bing_site_verification = process.env.BING_SITE_VERIFICATION;
  if (process.env.SOCIAL_PROFILE_URLS) out.social_profiles = process.env.SOCIAL_PROFILE_URLS.split(',').join('\n');
  const rows = db.prepare('SELECT key, value FROM seo_settings').all() as Array<{ key: string; value: string }>;
  for (const r of rows) if (SETTING_KEYS.has(r.key)) out[r.key] = r.value;
  settingsCache = out;
  return out;
}

export function saveSeoSettings(entries: Record<string, unknown>, updatedBy?: string): string[] {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO seo_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  );
  const changed: string[] = [];
  for (const [k, v] of Object.entries(entries)) {
    if (!SETTING_KEYS.has(k)) continue;
    stmt.run(k, String(v ?? '').slice(0, 5000), now, updatedBy ?? null);
    changed.push(k);
  }
  settingsCache = null;
  return changed;
}

/** Validation for settings with a strict format. Returns an error message or null. */
export function validateSeoSettings(entries: Record<string, unknown>): string | null {
  const v = (k: string) => String(entries[k] ?? '').trim();
  if (v('ga4_measurement_id') && !/^G-[A-Z0-9]{4,20}$/i.test(v('ga4_measurement_id'))) return 'GA4 ID must look like G-XXXXXXX';
  if (v('gtm_container_id') && !/^GTM-[A-Z0-9]{4,12}$/i.test(v('gtm_container_id'))) return 'GTM ID must look like GTM-XXXXXX';
  if (v('adsense_publisher_id') && !/^ca-pub-\d{10,20}$/.test(v('adsense_publisher_id'))) return 'AdSense ID must look like ca-pub-1234567890123456';
  for (const line of v('ads_txt_extra').split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (!/^(#.*|(contact|subdomain|ownerdomain|managerdomain)=\S+|[a-z0-9.-]+\.[a-z]{2,}\s*,\s*[^,\s]+\s*,\s*(DIRECT|RESELLER)(\s*,\s*[a-z0-9]+)?)$/i.test(line)) return `Invalid ads.txt line: ${line}`;
  }
  for (const k of ['google_site_verification', 'bing_site_verification', 'yandex_site_verification']) {
    if (v(k) && !/^[A-Za-z0-9_\-=.]{6,120}$/.test(v(k))) return `${k}: paste only the content="..." value`;
  }
  for (const line of v('social_profiles').split('\n').map((s) => s.trim()).filter(Boolean)) {
    if (!/^https:\/\/[^\s]+$/.test(line)) return `Social profile must be an https URL: ${line}`;
  }
  if (v('robots_extra')) {
    for (const line of v('robots_extra').split('\n').map((s) => s.trim()).filter(Boolean)) {
      if (!/^(#.*|(User-agent|Allow|Disallow|Crawl-delay|Sitemap):\s*\S.*)$/i.test(line)) return `Invalid robots.txt line: ${line}`;
    }
  }
  return null;
}

// ---------- Overrides ----------

export interface SeoOverride {
  path: string;
  title: string | null;
  description: string | null;
  keywords: string | null;
  h1: string | null;
  intro: string | null;
  canonical: string | null;
  og_image: string | null;
  image_alt: string | null;
  noindex: number;
  updated_at: string;
  updated_by: string | null;
}

export function normalizePath(raw: string): string {
  let p = String(raw || '').trim();
  try {
    if (/^https?:\/\//i.test(p)) p = new URL(p).pathname;
  } catch {
    // keep as-is
  }
  p = p.split('?')[0].split('#')[0];
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/+$/, '') || '/';
  try {
    p = decodeURIComponent(p);
  } catch {
    // keep encoded
  }
  return p;
}

function getOverride(path: string): SeoOverride | undefined {
  return db.prepare('SELECT * FROM seo_overrides WHERE path = ?').get(path) as SeoOverride | undefined;
}

// ---------- Redirects & 404 log ----------

let redirectCache: Map<string, { id: number; to_url: string; status_code: number }> | null = null;

export function invalidateRedirectCache(): void {
  redirectCache = null;
}

export function findRedirect(path: string): { to_url: string; status_code: number } | null {
  if (!redirectCache) {
    redirectCache = new Map();
    const rows = db.prepare('SELECT id, from_path, to_url, status_code FROM seo_redirects').all() as Array<{
      id: number;
      from_path: string;
      to_url: string;
      status_code: number;
    }>;
    for (const r of rows) redirectCache.set(r.from_path, r);
  }
  const hit = redirectCache.get(normalizePath(path));
  if (!hit) return null;
  db.prepare('UPDATE seo_redirects SET hits = hits + 1, last_hit_at = ? WHERE id = ?').run(new Date().toISOString(), hit.id);
  return hit;
}

export function recordNotFound(path: string, referrer?: string, userAgent?: string): void {
  const p = normalizePath(path).slice(0, 500);
  if (/\.(php|env|git|asp|aspx|jsp|cgi|sql|bak)(\/|$)/i.test(p) || p.startsWith('/wp-')) return; // ignore bot probes
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO seo_not_found (path, hits, first_seen, last_seen, last_referrer, last_user_agent) VALUES (?, 1, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET hits = hits + 1, last_seen = excluded.last_seen,
       last_referrer = COALESCE(excluded.last_referrer, last_referrer), last_user_agent = excluded.last_user_agent`
  ).run(p, now, now, referrer ? referrer.slice(0, 500) : null, userAgent ? userAgent.slice(0, 300) : null);
  // Keep the table bounded.
  const count = (db.prepare('SELECT COUNT(*) as c FROM seo_not_found').get() as { c: number }).c;
  if (count > 2000) {
    db.prepare('DELETE FROM seo_not_found WHERE path IN (SELECT path FROM seo_not_found ORDER BY last_seen ASC LIMIT ?)').run(count - 2000);
  }
}

// ---------- Helpers ----------

export function getSiteUrl(req: Request): string {
  // Only trust APP_URL when it is a plain http(s) origin. Anything else (a
  // pasted command, a value with spaces or credentials) is ignored so it can
  // never be echoed into public pages, sitemaps or robots.txt.
  const fromEnv = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) {
    try {
      const u = new URL(fromEnv);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password && !/\s/.test(fromEnv)) {
        return u.origin;
      }
    } catch {
      // fall through to the request host
    }
  }
  try {
    const row = db.prepare("SELECT value FROM site_settings WHERE key = 'site_url'").get() as { value: string } | undefined;
    const v = (row?.value || '').trim();
    if (v && !/\s/.test(v)) {
      const u = new URL(v);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password) return u.origin;
    }
  } catch {
    // ignore invalid site_url
  }
  const host = req.get('host') || '';
  if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/.test(host)) {
    return host ? `${req.protocol}://${host}` : DEFAULT_SITE_URL;
  }
  // Always advertise https for the public site, even behind a proxy.
  return `https://${host.replace(/^www\./, '')}`;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const escapeXml = escapeHtml;

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

function absUrl(base: string, url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

function paragraphs(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('');
}

interface CategoryInfo {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  seoTitle: string;
  seoDescription: string;
}

/** Visible categories from the admin-managed table, or the built-in list. */
function getCategories(): CategoryInfo[] {
  try {
    const rows = db
      .prepare('SELECT id, slug, name_bn, name_en, description_bn, seo_title, seo_description FROM categories WHERE is_visible = 1 ORDER BY display_order ASC')
      .all() as Array<Record<string, string>>;
    if (rows.length) {
      return rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        nameBn: r.name_bn,
        nameEn: r.name_en,
        descriptionBn: r.description_bn || '',
        seoTitle: r.seo_title || '',
        seoDescription: r.seo_description || '',
      }));
    }
  } catch {
    // table not created yet
  }
  return NEWS_CATEGORIES.map((c) => ({ id: c.id, slug: c.slug, nameBn: c.nameBn, nameEn: c.nameEn, descriptionBn: '', seoTitle: '', seoDescription: '' }));
}

function listedCategories(): CategoryInfo[] {
  return getCategories().filter((c) => c.id !== 'latest' && c.id !== 'top');
}

function categoryName(id: string): string {
  return getCategories().find((c) => c.id === id)?.nameBn || NEWS_CATEGORIES.find((c) => c.id === id)?.nameBn || 'সংবাদ';
}

function categorySlug(id: string): string {
  return getCategories().find((c) => c.id === id)?.slug || id;
}

function publisherTypeName(id: string): string {
  return PUBLISHER_TYPES.find((t) => t.id === id)?.nameBn || 'সংবাদমাধ্যম';
}

function socialProfiles(s: Record<string, string>): string[] {
  return s.social_profiles
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter((x) => /^https:\/\//.test(x));
}

interface PublisherStats {
  count: number;
  topNames: string[];
}

function publisherStats(): PublisherStats {
  const rows = db
    .prepare(
      `SELECT p.name_bn, (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published') AS n
       FROM publishers p WHERE p.is_active = 1 ORDER BY n DESC`
    )
    .all() as Array<{ name_bn: string; n: number }>;
  return { count: rows.length, topNames: rows.slice(0, 4).map((r) => r.name_bn) };
}

function templateVars(s: Record<string, string>): Record<string, string | number> {
  const ps = publisherStats();
  return {
    site: s.site_name,
    publisher_count: ps.count,
    top_publishers: ps.topNames.join(', '),
  };
}

// ---------- Structured data ----------

function organizationLd(base: string, s: Record<string, string>) {
  const sameAs = socialProfiles(s);
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsMediaOrganization',
    '@id': `${base}/#organization`,
    name: s.site_name,
    alternateName: [s.site_name_bn, ...s.brand_alternate_names.split(',').map((x) => x.trim())].filter(Boolean),
    url: `${base}/`,
    logo: { '@type': 'ImageObject', url: absUrl(base, s.logo_url), width: 512, height: 512 },
    description: s.organization_description,
    slogan: s.tagline_en,
    areaServed: { '@type': 'Country', name: 'Bangladesh' },
    inLanguage: ['bn-BD', 'en'],
    publishingPrinciples: `${base}/editorial-policy`,
    correctionsPolicy: `${base}/corrections`,
    ...(s.contact_email ? { email: s.contact_email } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

function websiteLd(base: string, s: Record<string, string>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    name: s.site_name,
    alternateName: [s.site_name_bn, ...s.brand_alternate_names.split(',').map((x) => x.trim())].filter(Boolean),
    url: `${base}/`,
    inLanguage: 'bn-BD',
    publisher: { '@id': `${base}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${base}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

function webPageLd(seo: SeoData, base: string, type = 'WebPage') {
  return {
    '@context': 'https://schema.org',
    '@type': type,
    '@id': `${seo.canonical}#webpage`,
    url: seo.canonical,
    name: seo.title,
    description: seo.description,
    inLanguage: 'bn-BD',
    isPartOf: { '@id': `${base}/#website` },
  };
}

function breadcrumbLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
  };
}

function itemListLd(base: string, articles: ArticleRow[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: articles.slice(0, 20).map((a, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${base}/article/${a.id}`,
      name: a.title,
    })),
  };
}

// ---------- Page model ----------

export interface SeoData {
  path: string;
  pageKind: 'home' | 'article' | 'category' | 'publisher' | 'page' | 'admin' | 'not_found';
  title: string;
  description: string;
  keywords?: string;
  canonical: string;
  type: 'website' | 'article';
  image: string;
  imageAlt: string;
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  jsonLd: Record<string, unknown>[];
  bodyHtml: string;
  status: number;
  overridden?: boolean;
}

interface ArticleRow {
  id: string;
  title: string;
  ai_summary: string | null;
  key_facts_json: string | null;
  publisher_id: string;
  publisher_name: string;
  original_url: string;
  image_url: string | null;
  image_caption: string | null;
  image_broken: number;
  language: string;
  category_id: string;
  district_id: string | null;
  published_at: string;
  updated_at: string;
}

const ARTICLE_COLS = `id, title, ai_summary, key_facts_json, publisher_id, publisher_name, original_url, image_url, image_caption,
  image_broken, language, category_id, district_id, published_at, updated_at`;

function latestArticles(limit: number, where = '', params: unknown[] = []): ArticleRow[] {
  return db
    .prepare(`SELECT ${ARTICLE_COLS} FROM articles WHERE status = 'published' ${where} ORDER BY published_at DESC LIMIT ?`)
    .all(...params, limit) as ArticleRow[];
}

function headlineListHtml(base: string, articles: ArticleRow[]): string {
  if (!articles.length) return '';
  return `<ul>${articles
    .map(
      (a) =>
        `<li><a href="${base}/article/${escapeHtml(a.id)}">${escapeHtml(a.title)}</a> — <span>${escapeHtml(
          a.publisher_name
        )}</span> <time datetime="${escapeHtml(a.published_at)}">${escapeHtml(a.published_at.slice(0, 10))}</time></li>`
    )
    .join('')}</ul>`;
}

function navHtml(base: string): string {
  const cats = listedCategories()
    .map((c) => `<a href="${base}/category/${escapeHtml(c.slug)}">${escapeHtml(c.nameBn)}</a>`)
    .join(' | ');
  return `<nav aria-label="প্রধান বিভাগ"><a href="${base}/">প্রচ্ছদ</a> | <a href="${base}/latest-news">সর্বশেষ সংবাদ</a> | <a href="${base}/sources">সংবাদমাধ্যমের তালিকা</a> | <a href="${base}/districts">৬৪ জেলার সংবাদ</a> | ${cats}</nav>`;
}

function crumbsHtml(items: Array<{ name: string; url: string }>): string {
  return `<nav aria-label="breadcrumb">${items
    .map((c) => `<a href="${escapeHtml(c.url)}">${escapeHtml(c.name)}</a>`)
    .join(' › ')}</nav>`;
}

const STATIC_PAGES: Record<string, { title: string; description: string; name: string }> = {
  '/latest-news': {
    name: 'সর্বশেষ সংবাদ',
    title: 'সর্বশেষ সংবাদ — Latest Bangladesh News Today | {site}',
    description:
      'বাংলাদেশের আজকের সর্বশেষ সংবাদ: {publisher_count}টি সংবাদমাধ্যমের ব্রেকিং নিউজ, রাজনীতি, অর্থনীতি, খেলা ও জেলার খবর মূল সূত্রসহ, প্রতি মিনিটে হালনাগাদ।',
  },
  '/districts': {
    name: '৬৪ জেলার সংবাদ',
    title: '৬৪ জেলার সংবাদ — Bangladesh District News | {site}',
    description: 'ঢাকা, চট্টগ্রাম, রাজশাহী, খুলনা, সিলেট, বরিশাল, রংপুর ও ময়মনসিংহ বিভাগের ৬৪ জেলার আজকের সর্বশেষ খবর এক জায়গায়।',
  },
  '/search': {
    name: 'সংবাদ খুঁজুন',
    title: 'সংবাদ খুঁজুন — Search Bangladesh News | {site}',
    description: 'বাংলাদেশের বিভিন্ন সংবাদমাধ্যমের খবর বিষয়, জেলা বা কীওয়ার্ড দিয়ে খুঁজুন।',
  },
  '/sources': {
    name: 'সংবাদমাধ্যমের তালিকা',
    title: 'বাংলাদেশের সংবাদপত্র ও নিউজ পোর্টালের তালিকা — All Bangladesh Newspapers | {site}',
    description:
      '{site}-এ যুক্ত {publisher_count}টি বাংলাদেশি ও আন্তর্জাতিক সংবাদমাধ্যমের তালিকা: জাতীয় দৈনিক, অনলাইন পোর্টাল, টিভি ও আঞ্চলিক পত্রিকা, প্রত্যেকটির সর্বশেষ খবরসহ।',
  },
  '/about': {
    name: 'আমাদের সম্পর্কে',
    title: 'আমাদের সম্পর্কে — About {site}',
    description: '{site} বাংলাদেশের একটি স্বাধীন সংবাদ অ্যাগ্রিগেশন প্ল্যাটফর্ম। আমাদের লক্ষ্য, কাজের পদ্ধতি ও নীতিমালা সম্পর্কে জানুন।',
  },
  '/editorial-policy': {
    name: 'সম্পাদকীয় নীতি',
    title: 'সম্পাদকীয় নীতি — Editorial Policy | {site}',
    description: '{site} কীভাবে সংবাদ নির্বাচন, যাচাই, সারসংক্ষেপ ও মূল উৎস উল্লেখ করে।',
  },
  '/corrections': {
    name: 'সংশোধনী',
    title: 'সংশোধনী নীতি — Corrections | {site}',
    description: '{site}-এ প্রকাশিত তথ্যের সংশোধন ও ভুল জানানোর নীতি।',
  },
  '/privacy': {
    name: 'গোপনীয়তা নীতি',
    title: 'গোপনীয়তা নীতি — Privacy Policy | {site}',
    description: '{site} পাঠকের তথ্য কীভাবে সংগ্রহ, ব্যবহার ও সুরক্ষা করে।',
  },
  '/terms': {
    name: 'ব্যবহারের শর্তাবলি',
    title: 'ব্যবহারের শর্তাবলি — Terms and Conditions | {site}',
    description: '{site} ওয়েবসাইট ব্যবহারের শর্তাবলি।',
  },
  '/advertise': {
    name: 'বিজ্ঞাপন',
    title: 'বিজ্ঞাপন দিন — Advertise on {site}',
    description: 'বাংলাদেশের পাঠকদের কাছে পৌঁছাতে {site}-এ বিজ্ঞাপন দিন।',
  },
  '/contact': {
    name: 'যোগাযোগ',
    title: 'যোগাযোগ — Contact {site}',
    description: '{site}-এর সাথে যোগাযোগ করুন।',
  },
};

export const INDEXABLE_STATIC_PATHS = Object.keys(STATIC_PAGES);

function basePage(base: string, path: string, s: Record<string, string>, vars: Record<string, string | number>): SeoData {
  return {
    path,
    pageKind: 'page',
    title: fill(s.home_title, vars),
    description: fill(s.home_description, vars),
    canonical: `${base}${path === '/' ? '/' : path}`,
    type: 'website',
    image: absUrl(base, s.default_og_image),
    imageAlt: `${s.site_name} — ${s.tagline_bn}`,
    jsonLd: [organizationLd(base, s), websiteLd(base, s)],
    bodyHtml: '',
    status: 200,
  };
}

function buildAutoSeo(base: string, path: string): SeoData {
  const s = getSeoSettings();
  const vars = templateVars(s);
  const seo = basePage(base, path, s, vars);
  const homeCrumb = { name: 'প্রচ্ছদ', url: `${base}/` };

  if (path.startsWith('/admin')) {
    seo.pageKind = 'admin';
    seo.title = `Admin | ${s.site_name}`;
    seo.noindex = true;
    seo.jsonLd = [];
    return seo;
  }

  if (path === '/') {
    const articles = latestArticles(40);
    seo.pageKind = 'home';
    seo.keywords = s.home_keywords;
    seo.jsonLd.push(webPageLd(seo, base, 'CollectionPage'), itemListLd(base, articles));
    seo.bodyHtml = `<header><h1>${escapeHtml(fill(s.home_h1, vars))}</h1>${paragraphs(fill(s.home_intro, vars))}<p>${escapeHtml(
      s.tagline_bn
    )}</p>${navHtml(base)}</header><main><h2>আজকের সর্বশেষ সংবাদ</h2>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const articleMatch = path.match(/^\/article\/([^/]+)$/);
  if (articleMatch) {
    seo.pageKind = 'article';
    const id = articleMatch[1];
    const a = db
      .prepare(`SELECT ${ARTICLE_COLS} FROM articles WHERE (id = ? OR slug = ?) AND status = 'published' LIMIT 1`)
      .get(id, id) as ArticleRow | undefined;
    if (!a) {
      seo.pageKind = 'not_found';
      seo.title = `সংবাদটি পাওয়া যায়নি | ${s.site_name}`;
      seo.noindex = true;
      seo.status = 404;
      seo.bodyHtml = `<h1>সংবাদটি পাওয়া যায়নি</h1>${navHtml(base)}`;
      return seo;
    }
    const pub = db.prepare('SELECT slug, website_url FROM publishers WHERE id = ?').get(a.publisher_id) as
      | { slug: string | null; website_url: string }
      | undefined;
    const summary = (a.ai_summary || '').trim();
    const cat = categoryName(a.category_id);
    const canonical = `${base}/article/${a.id}`;
    const hasImage = Boolean(a.image_url && !a.image_broken);
    const image = hasImage ? (a.image_url as string) : absUrl(base, s.default_og_image);
    const imageAlt = a.image_caption || `${a.title} — ${a.publisher_name}`;
    const tvars = { ...vars, title: a.title, publisher: a.publisher_name, category: cat };
    let facts: string[] = [];
    try {
      const parsed = JSON.parse(a.key_facts_json || '[]');
      if (Array.isArray(parsed)) facts = parsed.map(String).slice(0, 6);
    } catch {
      // ignore
    }
    seo.title = truncate(fill(s.article_title_template, tvars), 120);
    seo.description = truncate(summary || fill(s.article_description_fallback, tvars), 160);
    seo.canonical = canonical;
    seo.type = 'article';
    seo.image = image;
    seo.imageAlt = imageAlt;
    seo.publishedTime = a.published_at;
    seo.modifiedTime = a.updated_at || a.published_at;
    seo.section = cat;
    if (s.noindex_thin_articles === '1' && !summary) seo.noindex = true;
    const crumbs = [
      homeCrumb,
      { name: cat, url: `${base}/category/${categorySlug(a.category_id)}` },
      { name: truncate(a.title, 60), url: canonical },
    ];
    seo.jsonLd = [
      organizationLd(base, s),
      {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        '@id': `${canonical}#article`,
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        headline: truncate(a.title, 110),
        description: seo.description,
        image: [image],
        datePublished: a.published_at,
        dateModified: a.updated_at || a.published_at,
        inLanguage: a.language === 'en' ? 'en' : 'bn-BD',
        articleSection: cat,
        // The reporting belongs to the original publisher; NEXT NEWS BD only
        // aggregates and links to it.
        author: {
          '@type': 'Organization',
          name: a.publisher_name,
          ...(pub?.website_url ? { url: pub.website_url } : {}),
        },
        publisher: { '@id': `${base}/#organization` },
        isBasedOn: a.original_url,
        citation: a.original_url,
        isAccessibleForFree: true,
      },
      breadcrumbLd(crumbs),
    ];
    const related = latestArticles(10, 'AND category_id = ? AND id != ?', [a.category_id, a.id]);
    const morePub = latestArticles(6, 'AND publisher_id = ? AND id != ?', [a.publisher_id, a.id]);
    seo.bodyHtml = `${navHtml(base)}${crumbsHtml(crumbs)}<main><article><h1>${escapeHtml(a.title)}</h1><p>সংবাদ সূত্র: ${
      pub?.slug
        ? `<a href="${base}/publishers/${escapeHtml(pub.slug)}">${escapeHtml(a.publisher_name)}</a>`
        : escapeHtml(a.publisher_name)
    } · <a href="${base}/category/${escapeHtml(categorySlug(a.category_id))}">${escapeHtml(cat)}</a> · <time datetime="${escapeHtml(
      a.published_at
    )}">${escapeHtml(a.published_at.slice(0, 16).replace('T', ' '))}</time></p>${
      hasImage ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(imageAlt)}" width="1200" height="675" loading="lazy" />` : ''
    }${summary ? `<p>${escapeHtml(summary)}</p>` : ''}${
      facts.length ? `<ul>${facts.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>` : ''
    }<p>মূল প্রতিবেদন পড়ুন: <a href="${escapeHtml(a.original_url)}" rel="noopener">${escapeHtml(
      a.publisher_name
    )}</a></p></article><aside><h2>আরও ${escapeHtml(cat)} সংবাদ</h2>${headlineListHtml(base, related)}${
      morePub.length ? `<h2>${escapeHtml(a.publisher_name)}-এর আরও খবর</h2>${headlineListHtml(base, morePub)}` : ''
    }</aside></main>`;
    return seo;
  }

  const categoryMatch = path.match(/^\/category\/([^/]+)$/);
  if (categoryMatch) {
    seo.pageKind = 'category';
    const slug = categoryMatch[1];
    const cat = getCategories().find((c) => c.slug === slug || c.id === slug);
    if (!cat) {
      seo.pageKind = 'not_found';
      seo.noindex = true;
      seo.status = 404;
      seo.title = `বিভাগটি পাওয়া যায়নি | ${s.site_name}`;
      seo.bodyHtml = `<h1>বিভাগটি পাওয়া যায়নি</h1>${navHtml(base)}`;
      return seo;
    }
    const articles =
      cat.id === 'latest' || cat.id === 'top' ? latestArticles(40) : latestArticles(40, 'AND category_id = ?', [cat.id]);
    const cvars = { ...vars, name_bn: cat.nameBn, name_en: cat.nameEn };
    seo.title = cat.seoTitle || fill(s.category_title_template, cvars);
    seo.description = truncate(
      cat.seoDescription ||
        cat.descriptionBn ||
        `${cat.nameBn}-এর আজকের সর্বশেষ খবর: বাংলাদেশের বিভিন্ন সংবাদমাধ্যমের ${cat.nameEn} news, মূল সূত্রসহ এক জায়গায় — ${s.site_name}।`,
      160
    );
    seo.canonical = `${base}/category/${cat.slug}`;
    const crumbs = [homeCrumb, { name: cat.nameBn, url: seo.canonical }];
    seo.jsonLd.push(webPageLd(seo, base, 'CollectionPage'), breadcrumbLd(crumbs), itemListLd(base, articles));
    seo.bodyHtml = `${navHtml(base)}${crumbsHtml(crumbs)}<main><h1>${escapeHtml(cat.nameBn)} সংবাদ — ${escapeHtml(
      cat.nameEn
    )} News</h1>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const publisherMatch = path.match(/^\/publishers\/([^/]+)$/);
  if (publisherMatch) {
    seo.pageKind = 'publisher';
    const slug = publisherMatch[1];
    const pub = db
      .prepare(
        `SELECT id, slug, name, name_bn, website_url, publisher_type, language, logo_url, last_success_at,
                (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published') AS article_count
         FROM publishers p WHERE slug = ? AND is_active = 1`
      )
      .get(slug) as
      | {
          id: string;
          slug: string;
          name: string;
          name_bn: string;
          website_url: string;
          publisher_type: string;
          language: string;
          logo_url: string | null;
          last_success_at: string | null;
          article_count: number;
        }
      | undefined;
    if (!pub) {
      seo.pageKind = 'not_found';
      seo.noindex = true;
      seo.status = 404;
      seo.title = `সংবাদমাধ্যমটি পাওয়া যায়নি | ${s.site_name}`;
      seo.bodyHtml = `<h1>সংবাদমাধ্যমটি পাওয়া যায়নি</h1>${navHtml(base)}`;
      return seo;
    }
    const articles = latestArticles(30, 'AND publisher_id = ?', [pub.id]);
    const pvars = { ...vars, name_bn: pub.name_bn, name_en: pub.name };
    const typeName = publisherTypeName(pub.publisher_type);
    const cats = db
      .prepare(
        `SELECT category_id, COUNT(*) AS n FROM articles WHERE publisher_id = ? AND status = 'published'
         GROUP BY category_id ORDER BY n DESC LIMIT 6`
      )
      .all(pub.id) as Array<{ category_id: string; n: number }>;
    const catNames = cats.map((c) => categoryName(c.category_id));
    seo.title = fill(s.publisher_title_template, pvars);
    seo.description = truncate(fill(s.publisher_description_template, pvars), 160);
    seo.canonical = `${base}/publishers/${pub.slug}`;

    seo.keywords = [
      `${pub.name_bn} সর্বশেষ খবর`,
      `${pub.name} News`,
      `${pub.name} Bangladesh`,
      `${pub.name_bn} আজকের সংবাদ`,
      `${pub.name_bn} অনলাইন খবর`,
    ].join(', ');
    const crumbs = [homeCrumb, { name: 'সংবাদমাধ্যমের তালিকা', url: `${base}/sources` }, { name: pub.name_bn, url: seo.canonical }];
    seo.jsonLd.push(
      {
        ...webPageLd(seo, base, 'CollectionPage'),
        about: {
          '@type': 'NewsMediaOrganization',
          name: pub.name,
          alternateName: pub.name_bn,
          url: pub.website_url,
          ...(pub.logo_url ? { logo: absUrl(base, pub.logo_url) } : {}),
        },
      },
      breadcrumbLd(crumbs),
      itemListLd(base, articles)
    );
    const intro = `${pub.name_bn} (${pub.name}) একটি ${typeName}${pub.language === 'en' ? ', যারা ইংরেজিতে সংবাদ প্রকাশ করে' : ''}। ${
      s.site_name
    }-এর এই পেজে ${pub.name_bn}-এ প্রকাশিত সর্বশেষ সংবাদ এক জায়গায় অনুসরণ করতে পারবেন${
      catNames.length ? `, যার মধ্যে রয়েছে ${catNames.join(', ')} বিভাগের খবর` : ''
    }। প্রতিটি সংবাদ উৎসের নাম, প্রকাশের সময় ও মূল প্রতিবেদনের লিংকসহ দেওয়া হয়।`;
    const disclaimer = `${s.site_name} ${pub.name_bn}-এর নিজস্ব প্রকাশনা, মালিকানাধীন বা অফিসিয়াল প্রতিনিধি নয়। এটি বিভিন্ন সংবাদমাধ্যমের প্রকাশিত খবর অনুসরণের একটি স্বাধীন সংবাদ অ্যাগ্রিগেশন প্ল্যাটফর্ম।`;
    seo.bodyHtml = `${navHtml(base)}${crumbsHtml(crumbs)}<main><header>${
      pub.logo_url ? `<img src="${escapeHtml(absUrl(base, pub.logo_url))}" alt="${escapeHtml(seo.imageAlt)}" width="160" height="60" />` : ''
    }<h1>${escapeHtml(pub.name_bn)} (${escapeHtml(pub.name)}) — সর্বশেষ সংবাদ ও আপডেট</h1><p>${escapeHtml(
      intro
    )}</p><p>মূল ওয়েবসাইট: <a href="${escapeHtml(pub.website_url)}" rel="noopener">${escapeHtml(pub.website_url)}</a> · মোট সংবাদ: ${
      pub.article_count
    }${pub.last_success_at ? ` · সর্বশেষ হালনাগাদ: <time datetime="${escapeHtml(pub.last_success_at)}">${escapeHtml(pub.last_success_at.slice(0, 16).replace('T', ' '))}</time>` : ''}</p><p><small>${escapeHtml(
      disclaimer
    )}</small></p></header><h2>${escapeHtml(pub.name_bn)}-এর সর্বশেষ খবর</h2>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const staticPage = STATIC_PAGES[path];
  if (staticPage) {
    seo.title = fill(staticPage.title, vars);
    seo.description = fill(staticPage.description, vars);
    const crumbs = [homeCrumb, { name: staticPage.name, url: seo.canonical }];
    seo.jsonLd.push(webPageLd(seo, base, path === '/about' ? 'AboutPage' : path === '/contact' ? 'ContactPage' : 'WebPage'), breadcrumbLd(crumbs));
    let list = '';
    if (path === '/latest-news') {
      list = headlineListHtml(base, latestArticles(50));
    } else if (path === '/districts') {
      list = headlineListHtml(base, latestArticles(40, 'AND district_id IS NOT NULL'));
      list += `<p>${BD_DISTRICTS.map((d) => escapeHtml(d.nameBn)).join(', ')}</p>`;
    } else if (path === '/sources') {
      const pubs = db
        .prepare(
          'SELECT slug, name, name_bn, publisher_type, website_url FROM publishers WHERE is_active = 1 AND slug IS NOT NULL ORDER BY logo_display_order, name'
        )
        .all() as Array<{ slug: string; name: string; name_bn: string; publisher_type: string; website_url: string }>;
      list = `<ul>${pubs
        .map(
          (p) =>
            `<li><a href="${base}/publishers/${escapeHtml(p.slug)}">${escapeHtml(p.name_bn)} (${escapeHtml(p.name)})</a> — ${escapeHtml(
              publisherTypeName(p.publisher_type)
            )}</li>`
        )
        .join('')}</ul>`;
    }
    seo.bodyHtml = `${navHtml(base)}${crumbsHtml(crumbs)}<main><h1>${escapeHtml(staticPage.name)}</h1><p>${escapeHtml(
      seo.description
    )}</p>${list}</main>`;
    return seo;
  }

  // Unknown route: the SPA shows its own not-found view.
  seo.pageKind = 'not_found';
  seo.title = `পৃষ্ঠাটি পাওয়া যায়নি | ${s.site_name}`;
  seo.noindex = true;
  seo.status = 404;
  seo.jsonLd = [];
  seo.bodyHtml = `<h1>পৃষ্ঠাটি পাওয়া যায়নি</h1>${navHtml(base)}`;
  return seo;
}

/** Per-route SEO with any Super Admin override applied on top. */
export function buildSeoForPath(base: string, rawPath: string): SeoData {
  const path = normalizePath(rawPath);
  const seo = buildAutoSeo(base, path);
  if (seo.status !== 200 || seo.pageKind === 'admin') return seo;
  const o = getOverride(path);
  if (!o) return seo;
  seo.overridden = true;
  if (o.title) seo.title = o.title;
  if (o.description) seo.description = o.description;
  if (o.keywords) seo.keywords = o.keywords;
  if (o.canonical) seo.canonical = absUrl(base, o.canonical);
  if (o.og_image) seo.image = absUrl(base, o.og_image);
  if (o.image_alt) seo.imageAlt = o.image_alt;
  if (o.noindex) seo.noindex = true;
  // Keep JSON-LD in sync with the edited title/description.
  for (const ld of seo.jsonLd) {
    if (ld['@type'] === 'NewsArticle') {
      if (o.title) ld.headline = truncate(o.title, 110);
      if (o.description) ld.description = o.description;
      if (o.og_image) ld.image = [seo.image];
    } else if (String(ld['@id'] || '').endsWith('#webpage')) {
      ld.name = seo.title;
      ld.description = seo.description;
    }
  }
  if (o.h1 || o.intro) {
    const extra = `<section>${o.h1 ? `<h1>${escapeHtml(o.h1)}</h1>` : ''}${o.intro ? paragraphs(o.intro) : ''}</section>`;
    // Replace the generated H1 so the page keeps a single H1.
    seo.bodyHtml = o.h1 ? seo.bodyHtml.replace(/<h1>[\s\S]*?<\/h1>/, '') : seo.bodyHtml;
    seo.bodyHtml = extra + seo.bodyHtml;
  }
  return seo;
}

// ---------- Head rendering ----------

function analyticsTags(s: Record<string, string>): string[] {
  const tags: string[] = [];
  const ga = s.ga4_measurement_id.trim();
  const gtm = s.gtm_container_id.trim();
  const adsense = s.adsense_publisher_id.trim();
  if (!ga && !gtm && !adsense) return tags;
  // Consent Mode v2 (region-based, as Google recommends):
  //  - EEA, UK and Switzerland: analytics and ad signals stay denied until the
  //    reader accepts the site's consent banner (AdSense then shows limited ads).
  //  - Everywhere else (incl. Bangladesh): analytics and ads are on by default;
  //    choosing "Decline" on the banner turns them off.
  // The banner choice is stored in localStorage (nextnews_analytics_consent).
  tags.push(
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}var __c=null;try{__c=localStorage.getItem('nextnews_analytics_consent')}catch(e){}gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',region:['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']});var __g=__c==='denied'?'denied':'granted';gtag('consent','default',{analytics_storage:__g,ad_storage:__g,ad_user_data:__g,ad_personalization:__g});if(__c==='granted'||__c==='denied'){gtag('consent','update',{analytics_storage:__c,ad_storage:__c,ad_user_data:__c,ad_personalization:__c});}</script>`
  );
  if (gtm && /^GTM-[A-Z0-9]+$/i.test(gtm)) {
    tags.push(
      `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');</script>`
    );
  }
  if (ga && /^G-[A-Z0-9]+$/i.test(ga)) {
    tags.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>`,
      `<script>gtag('js',new Date());gtag('config','${ga}');</script>`
    );
  }
  if (/^ca-pub-\d{10,20}$/.test(adsense)) {
    // Site ownership tag for AdSense review + Auto ads (placements are chosen
    // by AdSense; configure formats in the AdSense dashboard).
    tags.push(
      `<meta name="google-adsense-account" content="${adsense}" />`,
      `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsense}" crossorigin="anonymous"></script>`
    );
  }
  return tags;
}

/** ads.txt: AdSense line from the publisher ID plus any extra network lines. */
export function adsTxt(): string {
  const s = getSeoSettings();
  const lines: string[] = [];
  const m = s.adsense_publisher_id.trim().match(/^ca-pub-(\d{10,20})$/);
  if (m) lines.push(`google.com, pub-${m[1]}, DIRECT, f08c47fec0942fa0`);
  for (const l of s.ads_txt_extra.split('\n').map((x) => x.trim()).filter(Boolean)) lines.push(l);
  if (!lines.length) lines.push('# No ad networks configured yet');
  return `${lines.join('\n')}\n`;
}

export function renderHeadTags(seo: SeoData, base: string): string {
  const s = getSeoSettings();
  const t = escapeHtml(seo.title);
  const d = escapeHtml(seo.description);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    seo.keywords ? `<meta name="keywords" content="${escapeHtml(seo.keywords)}" />` : '',
    `<meta name="robots" content="${
      seo.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    }" />`,
    seo.noindex ? '' : `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(s.site_name)} — সর্বশেষ সংবাদ" href="${base}/rss.xml" />`,
    `<meta property="og:type" content="${seo.type}" />`,
    `<meta property="og:site_name" content="${escapeHtml(s.site_name)}" />`,
    `<meta property="og:locale" content="bn_BD" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(seo.image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(seo.imageAlt)}" />`,
    seo.image.endsWith('/og-share.jpg')
      ? `<meta property="og:image:secure_url" content="${escapeHtml(seo.image)}" />\n    <meta property="og:image:type" content="image/jpeg" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />`
      : '',
    s.facebook_app_id ? `<meta property="fb:app_id" content="${escapeHtml(s.facebook_app_id)}" />` : '',
    seo.publishedTime ? `<meta property="article:published_time" content="${escapeHtml(seo.publishedTime)}" />` : '',
    seo.modifiedTime ? `<meta property="article:modified_time" content="${escapeHtml(seo.modifiedTime)}" />` : '',
    seo.section ? `<meta property="article:section" content="${escapeHtml(seo.section)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    s.twitter_handle ? `<meta name="twitter:site" content="${escapeHtml(s.twitter_handle)}" />` : '',
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${escapeHtml(seo.image)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(seo.imageAlt)}" />`,
    s.google_site_verification ? `<meta name="google-site-verification" content="${escapeHtml(s.google_site_verification)}" />` : '',
    s.bing_site_verification ? `<meta name="msvalidate.01" content="${escapeHtml(s.bing_site_verification)}" />` : '',
    s.yandex_site_verification ? `<meta name="yandex-verification" content="${escapeHtml(s.yandex_site_verification)}" />` : '',
    ...seo.jsonLd.map((ld) => `<script type="application/ld+json">${jsonForScript(ld)}</script>`),
    ...(seo.pageKind === 'admin' ? [] : analyticsTags(s)),
  ];
  return tags.filter(Boolean).join('\n    ');
}

/** Replace the SEO placeholders in index.html with per-route tags and crawlable body. */
export function injectSeo(template: string, seo: SeoData, base: string): string {
  return template
    .replace(/<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/, renderHeadTags(seo, base))
    .replace('<div id="root"></div>', `<div id="root">${seo.bodyHtml}</div>`);
}

// ---------- Feeds & sitemaps ----------

export function robotsTxt(base: string): string {
  const s = getSeoSettings();
  const extra = s.robots_extra
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/admin/',
    ...extra,
    '',
    `Sitemap: ${base}/sitemap.xml`,
    `Sitemap: ${base}/news-sitemap.xml`,
    '',
  ].join('\n');
}

function noindexPaths(): Set<string> {
  const rows = db.prepare('SELECT path FROM seo_overrides WHERE noindex = 1').all() as Array<{ path: string }>;
  return new Set(rows.map((r) => r.path));
}

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
  image?: string;
  imageTitle?: string;
}

export function sitemapEntries(base: string): SitemapEntry[] {
  const s = getSeoSettings();
  const skip = noindexPaths();
  const now = new Date().toISOString();
  const latest =
    (db.prepare("SELECT MAX(published_at) as m FROM articles WHERE status = 'published'").get() as { m: string | null }).m || now;
  const entries: SitemapEntry[] = [
    { loc: '/', lastmod: latest, changefreq: 'always', priority: '1.0' },
    { loc: '/latest-news', lastmod: latest, changefreq: 'always', priority: '0.9' },
    { loc: '/sources', lastmod: latest, changefreq: 'daily', priority: '0.8' },
    { loc: '/districts', lastmod: latest, changefreq: 'hourly', priority: '0.8' },
    ...listedCategories().map((c) => ({
      loc: `/category/${c.slug}`,
      lastmod: latest,
      changefreq: 'hourly',
      priority: '0.8',
    })),
    ...['/about', '/editorial-policy', '/corrections', '/privacy', '/terms', '/advertise', '/contact'].map((p) => ({
      loc: p,
      changefreq: 'monthly',
      priority: '0.3',
    })),
  ];
  const pubs = db
    .prepare(
      `SELECT p.slug, (SELECT MAX(published_at) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published') AS last
       FROM publishers p WHERE p.is_active = 1 AND p.slug IS NOT NULL`
    )
    .all() as Array<{ slug: string; last: string | null }>;
  for (const p of pubs) {
    entries.push({ loc: `/publishers/${p.slug}`, lastmod: p.last || undefined, changefreq: 'hourly', priority: '0.7' });
  }
  const limit = Math.min(Math.max(Number(s.sitemap_article_limit) || 5000, 100), 45000);
  const thin = s.noindex_thin_articles === '1' ? "AND ai_summary IS NOT NULL AND TRIM(ai_summary) != ''" : '';
  const articles = db
    .prepare(
      `SELECT id, title, published_at, updated_at, image_url, image_broken FROM articles
       WHERE status = 'published' ${thin} ORDER BY published_at DESC LIMIT ?`
    )
    .all(limit) as Array<{ id: string; title: string; published_at: string; updated_at: string; image_url: string | null; image_broken: number }>;
  for (const a of articles) {
    entries.push({
      loc: `/article/${a.id}`,
      lastmod: a.updated_at || a.published_at,
      priority: '0.6',
      ...(a.image_url && !a.image_broken ? { image: a.image_url, imageTitle: a.title } : {}),
    });
  }
  return entries.filter((e) => !skip.has(e.loc)).map((e) => ({ ...e, loc: `${base}${e.loc === '/' ? '/' : e.loc}` }));
}

export function sitemapXml(base: string): string {
  const entries = sitemapEntries(base);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries
  .map(
    (e) =>
      `  <url><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : ''}${
        e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ''
      }${e.priority ? `<priority>${e.priority}</priority>` : ''}${
        e.image ? `<image:image><image:loc>${escapeXml(e.image)}</image:loc></image:image>` : ''
      }</url>`
  )
  .join('\n')}
</urlset>`;
}

/** Google News sitemap: only recent articles (max 48 hours), max 1000. */
export function newsSitemapRows(): Array<{ id: string; title: string; language: string; published_at: string }> {
  const s = getSeoSettings();
  const hours = Math.min(Math.max(Number(s.news_sitemap_hours) || 48, 1), 48);
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const skip = noindexPaths();
  const rows = db
    .prepare(
      `SELECT id, title, language, published_at FROM articles
       WHERE status = 'published' AND published_at >= ? ORDER BY published_at DESC LIMIT 1000`
    )
    .all(since) as Array<{ id: string; title: string; language: string; published_at: string }>;
  return rows.filter((r) => !skip.has(`/article/${r.id}`));
}

export function newsSitemapXml(base: string): string {
  const s = getSeoSettings();
  const rows = newsSitemapRows();
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${rows
  .map(
    (a) => `  <url>
    <loc>${escapeXml(`${base}/article/${a.id}`)}</loc>
    <news:news>
      <news:publication><news:name>${escapeXml(s.site_name)}</news:name><news:language>${a.language === 'en' ? 'en' : 'bn'}</news:language></news:publication>
      <news:publication_date>${escapeXml(a.published_at)}</news:publication_date>
      <news:title>${escapeXml(a.title)}</news:title>
    </news:news>
  </url>`
  )
  .join('\n')}
</urlset>`;
}

export function rssXml(base: string): string {
  const s = getSeoSettings();
  const vars = templateVars(s);
  const articles = latestArticles(60);
  const now = new Date().toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(s.site_name)} — বাংলাদেশের সর্বশেষ খবর</title>
  <link>${base}/</link>
  <atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml" />
  <description>${escapeXml(fill(s.home_description, vars))}</description>
  <language>bn-BD</language>
  <lastBuildDate>${now}</lastBuildDate>
  <image><url>${escapeXml(absUrl(base, s.logo_url))}</url><title>${escapeXml(s.site_name)}</title><link>${base}/</link></image>
${articles
  .map(
    (a) => `  <item>
    <title>${escapeXml(a.title)}</title>
    <link>${base}/article/${escapeXml(a.id)}</link>
    <guid isPermaLink="true">${base}/article/${escapeXml(a.id)}</guid>
    <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>
    <category>${escapeXml(categoryName(a.category_id))}</category>
    <source url="${escapeXml(a.original_url)}">${escapeXml(a.publisher_name)}</source>
    ${a.ai_summary ? `<description>${escapeXml(truncate(a.ai_summary, 400))}</description>` : ''}
  </item>`
  )
  .join('\n')}
</channel>
</rss>`;
}

// ---------- Audit (real data only) ----------

export function seoAudit(base: string) {
  const s = getSeoSettings();
  const one = <T>(sql: string, ...p: unknown[]) => db.prepare(sql).get(...p) as T;
  const published = one<{ c: number }>("SELECT COUNT(*) c FROM articles WHERE status = 'published'").c;
  const noSummary = one<{ c: number }>(
    "SELECT COUNT(*) c FROM articles WHERE status = 'published' AND (ai_summary IS NULL OR TRIM(ai_summary) = '')"
  ).c;
  const noImage = one<{ c: number }>(
    "SELECT COUNT(*) c FROM articles WHERE status = 'published' AND (image_url IS NULL OR image_broken = 1)"
  ).c;
  const dupTitles = db
    .prepare(
      "SELECT title, COUNT(*) n FROM articles WHERE status = 'published' GROUP BY title HAVING n > 1 ORDER BY n DESC LIMIT 20"
    )
    .all() as Array<{ title: string; n: number }>;
  const longTitles = one<{ c: number }>("SELECT COUNT(*) c FROM articles WHERE status = 'published' AND LENGTH(title) > 110").c;
  const publishers = db
    .prepare(
      `SELECT p.slug, p.name, p.name_bn, p.logo_url, p.website_url,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published') AS article_count,
              (SELECT COUNT(*) FROM seo_overrides o WHERE o.path = '/publishers/' || p.slug) AS has_override
       FROM publishers p WHERE p.is_active = 1 ORDER BY article_count DESC`
    )
    .all();
  const overrides = one<{ c: number }>('SELECT COUNT(*) c FROM seo_overrides').c;
  const noindexOverrides = one<{ c: number }>('SELECT COUNT(*) c FROM seo_overrides WHERE noindex = 1').c;
  const redirects = one<{ c: number }>('SELECT COUNT(*) c FROM seo_redirects').c;
  const notFound = db.prepare('SELECT * FROM seo_not_found ORDER BY hits DESC, last_seen DESC LIMIT 50').all();
  const backlinksByStatus = db
    .prepare('SELECT status, COUNT(*) n FROM seo_backlinks GROUP BY status')
    .all() as Array<{ status: string; n: number }>;
  const referringDomainsLive = one<{ c: number }>(
    "SELECT COUNT(DISTINCT source_domain) c FROM seo_backlinks WHERE status = 'live'"
  ).c;
  const sitemapCount = sitemapEntries(base).length;
  const newsSitemapCount = newsSitemapRows().length;
  const checks = [
    { id: 'gsc', ok: Boolean(s.google_site_verification), label: 'Google Search Console verified (meta tag or DNS TXT record)' },
    { id: 'bing', ok: Boolean(s.bing_site_verification), label: 'Bing Webmaster verification code set' },
    { id: 'ga4', ok: Boolean(s.ga4_measurement_id || s.gtm_container_id), label: 'Google Analytics 4 or Tag Manager configured' },
    { id: 'social', ok: socialProfiles(s).length > 0, label: 'Official social profiles added (sameAs)' },
    { id: 'contact', ok: Boolean(s.contact_email), label: 'Contact email added to Organization schema' },
    { id: 'news_sitemap', ok: newsSitemapCount > 0, label: 'News sitemap has articles from the last 48 hours' },
    {
      id: 'appurl',
      ok: base.startsWith('https://'),
      label: 'Public site URL resolves to https (an invalid APP_URL is ignored automatically)',
    },
  ];
  return {
    siteUrl: base,
    sitemaps: {
      sitemap: `${base}/sitemap.xml`,
      newsSitemap: `${base}/news-sitemap.xml`,
      rss: `${base}/rss.xml`,
      robots: `${base}/robots.txt`,
      sitemapUrlCount: sitemapCount,
      newsSitemapUrlCount: newsSitemapCount,
    },
    content: { published, noSummary, noImage, longTitles, duplicateTitles: dupTitles },
    publishers,
    overrides: { total: overrides, noindex: noindexOverrides },
    redirects,
    notFound,
    backlinks: { byStatus: backlinksByStatus, referringDomainsLive },
    checks,
    searchConsole: {
      connected: false,
      note: 'Search impressions, clicks, positions and indexed-page counts come from Google Search Console. They are not shown here until a Search Console API connection is set up; no estimated or simulated numbers are displayed.',
    },
  };
}
