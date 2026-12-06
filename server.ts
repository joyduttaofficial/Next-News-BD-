import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  type AdAnimationStyle,
  type AdCreativeItem,
  validateAdImageUpload,
} from './src/shared/adHelpers';
import { BD_DISTRICTS, BD_DIVISIONS, NEWS_CATEGORIES, RBAC_ROLES } from './src/shared/bangladeshData';
import { scoreSearchMatch } from './src/shared/newsIntelligence';
import {
  analyzeArticleWithAi,
  comparePublisherReportsWithAi,
  fetchLiveGoogleSearchNews,
} from './src/server/aiEngine';
import { buildAdminOpsRouter, verifyImageMagicBytes } from './src/server/adminOpsRoutes';
import {
  checkLoginRateLimit,
  createAdminSession,
  getAdminByToken,
  hashPassword,
  isSetupRequired,
  logAdminAudit,
  recordLoginAttempt,
  requireAdminAuth,
  requireSuperAdmin,
  verifyPassword,
} from './src/server/auth';
import { db, initDatabase } from './src/server/db';
import {
  checkBrokenArticleImages,
  collectAllActivePublishers,
  collectFromPublisher,
  startBackgroundNewsWorker,
  validateSafeFeedUrl,
} from './src/server/rssCollector';
import { seedInitialData } from './src/server/seed';
import { buildOtpAuthUri, generateBase32Secret, verifyTotpCode } from './src/server/totp';
import { getDhakaDateString, isAdWithinSchedule } from './src/shared/platformHelpers';
import {
  buildSeoForPath,
  findRedirect,
  getSiteUrl,
  initSeoTables,
  injectSeo,
  adsTxt,
  newsSitemapXml,
  recordNotFound,
  robotsTxt,
  rssXml,
  sitemapXml,
} from './src/server/seo';
import { getIndexNowKey, startIndexNowWorker } from './src/server/indexNow';
import { registerSeoAdminRoutes } from './src/server/seoAdmin';

dotenv.config();

initDatabase();
initSeoTables();
seedInitialData();

const AD_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'ad-uploads');
fs.mkdirSync(AD_UPLOAD_DIR, { recursive: true });

const app = express();
app.set('trust proxy', 1);
app.use('/ad-uploads', express.static(AD_UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.json({ limit: '8mb' }));

let recent5xxCount = 0;

// Security headers compatible with iframe embedding in AI Studio preview
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Google Analytics / Tag Manager and AdSense (configured in the SEO panel)
  // load scripts from Google's ad and tag domains. The ad service worker (/sw.js) imports its code from
  // 3nbf4.com, which is allowed for that one file only, not for pages.
  const scriptSrc =
    req.path === '/sw.js'
      ? "script-src 'self' https://3nbf4.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.googleadservices.com https://adservice.google.com https://www.google.com https://*.gstatic.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com";
  res.setHeader(
    'Content-Security-Policy',
    `base-uri 'self'; object-src 'none'; img-src 'self' data: https: http:; ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com;`
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.on('finish', () => {
    if (res.statusCode >= 500) recent5xxCount++;
  });
  next();
});

function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 5000) hits.clear();
    next();
  };
}

const DAILY_PRIVACY_SALT = crypto.randomBytes(16).toString('hex');

function parseArticleRow(row: Record<string, unknown>) {
  const safeParse = (val: unknown, fallback: unknown) => {
    if (typeof val !== 'string') return fallback;
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  };
  return {
    ...row,
    key_facts: safeParse(row.key_facts_json, []),
    entities: safeParse(row.entities_json, []),
    review_reasons: safeParse(row.review_reasons_json, []),
    is_breaking: Boolean(row.is_breaking),
    is_featured: Boolean(row.is_featured),
    ai_labelled: Boolean(row.ai_labelled),
  };
}

function sanitizeAdCreatives(input: unknown): AdCreativeItem[] {
  if (!Array.isArray(input)) return [];
  const validDevices = new Set(['all', 'desktop', 'tablet', 'mobile']);
  const out: AdCreativeItem[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = String(rec.url || '').trim();
    if (!url.startsWith('/ad-uploads/') && !url.startsWith('/api/media/') && !/^https:\/\/.+/i.test(url)) continue;
    const width = Math.min(6000, Math.max(16, Math.round(Number(rec.width || 728))));
    const height = Math.min(6000, Math.max(16, Math.round(Number(rec.height || 90))));
    const device = validDevices.has(String(rec.device)) ? (String(rec.device) as AdCreativeItem['device']) : 'all';
    out.push({
      id: String(rec.id || `cr_${crypto.randomBytes(4).toString('hex')}`),
      url,
      sizePreset: String(rec.sizePreset || `${width}x${height}`),
      width,
      height,
      device,
      alt: rec.alt ? String(rec.alt).slice(0, 140) : undefined,
    });
  }
  return out.slice(0, 20);
}

function parseAdRow(row: Record<string, unknown>) {
  let creatives: AdCreativeItem[] = [];
  if (typeof row.creative_images_json === 'string') {
    try {
      creatives = sanitizeAdCreatives(JSON.parse(row.creative_images_json));
    } catch {
      creatives = [];
    }
  }
  return {
    ...row,
    creatives,
    animation_style: (row.animation_style as AdAnimationStyle) || 'fade_slide',
    slide_interval_ms: Number(row.slide_interval_ms || 4500),
  };
}

// Persistent media asset serving endpoint
app.get('/api/media/:id', (req, res) => {
  const row = db
    .prepare('SELECT mime_type, data, created_at FROM media_assets WHERE id = ?')
    .get(req.params.id) as { mime_type: string; data: Buffer; created_at: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Media asset not found' });
    return;
  }
  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('ETag', `"${req.params.id}"`);
  res.send(row.data);
});

registerSeoAdminRoutes(app);

// ============================
// PUBLIC SEO: SITEMAPS, FEEDS & ROBOTS
// ============================
// IndexNow key file (see src/server/indexNow.ts)
app.get(/^\/([a-f0-9]{32})\.txt$/, (req, res, next) => {
  const key = getIndexNowKey();
  if (req.path !== `/${key}.txt`) return next();
  res.type('text/plain').send(key);
});

app.get('/ads.txt', (_req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(adsTxt());
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(robotsTxt(getSiteUrl(req)));
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml').set('Cache-Control', 'public, max-age=600').send(sitemapXml(getSiteUrl(req)));
});

app.get('/news-sitemap.xml', (req, res) => {
  res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(newsSitemapXml(getSiteUrl(req)));
});

// Page SEO for in-app (client-side) navigation: same values the server renders.
app.get('/api/public/seo', (req, res) => {
  const base = getSiteUrl(req);
  const seo = buildSeoForPath(base, String(req.query.path || '/').slice(0, 500));
  res.set('Cache-Control', 'public, max-age=60').json({
    title: seo.title,
    description: seo.description,
    canonical: seo.canonical,
    image: seo.image,
    noindex: Boolean(seo.noindex),
  });
});

app.get(['/rss.xml', '/feed', '/rss'], (req, res) => {
  res.type('application/rss+xml').set('Cache-Control', 'public, max-age=300').send(rssXml(getSiteUrl(req)));
});

// ============================
// PUBLIC NEWS & DISCOVERY APIS
// ============================
app.get('/api/public/bootstrap', (_req, res) => {
  const published = db
    .prepare(
      `SELECT a.*, p.slug as publisher_slug, p.logo_text as publisher_logo, p.logo_url as publisher_logo_url,
              p.website_url as publisher_website, p.license_mode
       FROM articles a
       JOIN publishers p ON p.id = a.publisher_id
       WHERE a.status = 'published'
       ORDER BY a.published_at DESC
       LIMIT 160`
    )
    .all() as Array<Record<string, unknown>>;

  const clusters = db.prepare('SELECT * FROM story_clusters').all() as Array<Record<string, unknown>>;
  const clusterMap = new Map(clusters.map((c) => [c.id as string, c]));

  const articles = published.map((row) => {
    const parsed = parseArticleRow(row);
    const cluster = row.cluster_id ? clusterMap.get(row.cluster_id as string) : null;
    return {
      ...parsed,
      cluster_conflict_summary: cluster?.conflict_summary || null,
      cluster_topic_title: cluster?.topic_title_bn || null,
    };
  });

  const publishers = db
    .prepare(
      `SELECT p.id, p.slug, p.name, p.name_bn, p.website_url, p.publisher_type,
              p.logo_text, p.logo_url, p.logo_visible, p.logo_display_order, p.is_priority,
              p.language, p.license_mode, p.license_notes, p.connection_health,
              p.last_fetched_at, p.total_collected,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published') as published_articles_count,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.status = 'published' AND a.image_url IS NOT NULL AND a.image_broken = 0) as image_articles_count
       FROM publishers p
       WHERE p.is_active = 1
       ORDER BY p.is_priority DESC, p.logo_display_order ASC, p.name ASC`
    )
    .all();

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayIso = todayStart.toISOString();
  const last24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const totalConnectedPublishers = (
    db.prepare('SELECT COUNT(*) as cnt FROM publishers WHERE is_active = 1').get() as { cnt: number }
  ).cnt;
  const activeHealthySources = (
    db.prepare("SELECT COUNT(*) as cnt FROM publishers WHERE is_active = 1 AND connection_health = 'healthy'").get() as {
      cnt: number;
    }
  ).cnt;
  const newsCollectedToday = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published' AND created_at >= ?").get(todayIso) as {
      cnt: number;
    }
  ).cnt;
  const latestUpdatesLast24h = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published' AND published_at >= ?").get(last24hIso) as {
      cnt: number;
    }
  ).cnt;
  const totalPublishedArticles = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published'").get() as { cnt: number }
  ).cnt;
  const articlesWithOriginalImages = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published' AND image_url IS NOT NULL AND image_broken = 0")
      .get() as { cnt: number }
  ).cnt;

  const catRows = db
    .prepare('SELECT * FROM categories WHERE is_visible = 1 ORDER BY display_order ASC')
    .all() as Array<Record<string, unknown>>;
  const categories =
    catRows.length > 0
      ? catRows.map((c) => ({
          id: String(c.id),
          slug: String(c.slug),
          nameBn: String(c.name_bn),
          nameEn: String(c.name_en),
          descriptionBn: String(c.description_bn || ''),
          descriptionEn: String(c.description_en || ''),
          showInTopNav: Boolean(c.show_in_top_nav),
          isVisible: Boolean(c.is_visible),
          displayOrder: Number(c.display_order || 10),
          seoTitle: String(c.seo_title || ''),
          seoDescription: String(c.seo_description || ''),
        }))
      : NEWS_CATEGORIES;

  const coverageStats = {
    totalConnectedPublishers,
    activeHealthySources,
    newsCollectedToday,
    latestUpdatesLast24h,
    totalPublishedArticles,
    availableCategories: categories.filter((c) => c.id !== 'latest' && c.id !== 'top').length,
    articlesWithOriginalImages,
  };

  const settingsRows = db
    .prepare(
      "SELECT key, value FROM site_settings WHERE key NOT IN ('ad_notify_email', 'staff_login_enabled', 'session_timeout_hours')"
    )
    .all() as Array<{ key: string; value: string }>;
  const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));

  const todayDhaka = getDhakaDateString();
  const activeAdsRaw = db
    .prepare(
      `SELECT c.id, c.title, c.placement_id, c.target_url, c.banner_image_url,
              c.creative_images_json, c.animation_style, c.slide_interval_ms,
              c.headline_bn, c.headline_en, c.cta_label_bn, c.cta_label_en,
              c.start_date, c.end_date, c.is_sponsored_content, adv.company_name
       FROM ad_campaigns c
       JOIN advertisers adv ON adv.id = c.advertiser_id
       JOIN ad_placements pl ON pl.id = c.placement_id
       WHERE c.is_active = 1 AND pl.is_enabled = 1`
    )
    .all() as Array<Record<string, unknown>>;

  const activeAds = activeAdsRaw
    .filter((row) => isAdWithinSchedule(row.start_date as string | null, row.end_date as string | null, todayDhaka))
    .map(parseAdRow);

  const promoCampaigns = db
    .prepare('SELECT id, name, promo_banner_text, target_path FROM marketing_campaigns WHERE is_active = 1 AND promo_banner_text IS NOT NULL')
    .all();

  const founderRow = db
    .prepare('SELECT * FROM founder_profiles WHERE is_enabled = 1 ORDER BY display_order ASC LIMIT 1')
    .get() as Record<string, unknown> | undefined;

  let founderProfile = null;
  if (founderRow) {
    let socialLinks = {};
    try {
      socialLinks = JSON.parse(String(founderRow.social_links_json || '{}'));
    } catch {
      socialLinks = {};
    }
    founderProfile = {
      ...founderRow,
      is_enabled: Boolean(founderRow.is_enabled),
      social_links: socialLinks,
    };
  }

  const aboutSections = (
    db.prepare('SELECT * FROM about_content WHERE is_visible = 1 ORDER BY display_order ASC').all() as Array<
      Record<string, unknown>
    >
  ).map((s) => ({
    ...s,
    is_visible: Boolean(s.is_visible),
  }));

  res.json({
    articles,
    publishers,
    coverageStats,
    categories,
    divisions: BD_DIVISIONS,
    districts: BD_DISTRICTS,
    ads: activeAds,
    promoCampaigns,
    settings,
    founderProfile,
    aboutSections,
  });
});

app.get('/api/news/latest', (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(6, Number(req.query.limit || 24)));
  const mode = String(req.query.mode || 'latest');
  const category = String(req.query.category || '').trim();
  const subtopic = String(req.query.subtopic || '').trim();
  const district = String(req.query.district || '').trim();
  const division = String(req.query.division || '').trim();
  const publisher = String(req.query.publisher || '').trim();
  const hasImage = String(req.query.hasImage || '').trim() === 'true';
  const q = String(req.query.q || '').trim();

  const rows = db
    .prepare(
      `SELECT a.*, p.slug as publisher_slug, p.logo_text as publisher_logo, p.logo_url as publisher_logo_url, p.website_url as publisher_website
       FROM articles a
       JOIN publishers p ON p.id = a.publisher_id
       WHERE a.status = 'published'
       ORDER BY a.published_at DESC
       LIMIT 600`
    )
    .all() as Array<Record<string, unknown>>;

  let filtered = rows.map(parseArticleRow) as Array<Record<string, unknown>>;

  if (mode === 'breaking') {
    filtered = filtered.filter((a) => Boolean(a.is_breaking) || Number(a.breaking_priority || 0) > 0);
  } else if (mode === 'district') {
    filtered = filtered.filter((a) => Boolean(a.district_id) || a.category_id === 'districts');
  } else if (mode === 'most_read') {
    filtered.sort((a, b) => Number(b.view_count || 0) - Number(a.view_count || 0) || String(b.published_at).localeCompare(String(a.published_at)));
  } else if (mode === 'trending') {
    filtered.sort((a, b) => {
      const scoreA = Number(a.view_count || 0) * 2 + Number(a.share_count || 0) * 4 + (a.cluster_id ? 10 : 0);
      const scoreB = Number(b.view_count || 0) * 2 + Number(b.share_count || 0) * 4 + (b.cluster_id ? 10 : 0);
      return scoreB - scoreA || String(b.published_at).localeCompare(String(a.published_at));
    });
  }

  if (category && category !== 'all' && category !== 'latest' && category !== 'top') {
    filtered = filtered.filter((a) => a.category_id === category);
  }
  if (subtopic && subtopic !== 'all') {
    filtered = filtered.filter((a) => a.subtopic === subtopic);
  }
  if (district) {
    filtered = filtered.filter((a) => a.district_id === district);
  }
  if (division) {
    filtered = filtered.filter((a) => a.division_id === division);
  }
  if (publisher) {
    filtered = filtered.filter((a) => a.publisher_id === publisher || a.publisher_slug === publisher);
  }
  if (hasImage) {
    filtered = filtered.filter((a) => Boolean(a.image_url) && !Number(a.image_broken || 0));
  }

  if (q) {
    filtered = filtered
      .map((a) => ({
        article: a,
        score: scoreSearchMatch(q, {
          title: String(a.title || ''),
          summary: String(a.ai_summary || ''),
          publisher: String(a.publisher_name || ''),
          category: String(a.category_id || ''),
          district: String(a.district_id || ''),
        }),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.article);
  }

  const total = filtered.length;
  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit);
  const hasMore = offset + items.length < total;

  res.json({
    items,
    total,
    page,
    limit,
    hasMore,
    nextPage: hasMore ? page + 1 : null,
  });
});

app.get('/api/publishers/:slug', (req, res) => {
  const slugOrId = String(req.params.slug || '').trim();
  const pub = db
    .prepare(
      `SELECT id, slug, name, name_bn, website_url, publisher_type, logo_text, logo_url,
              logo_visible, logo_display_order, language, license_mode, license_notes,
              connection_health, last_fetched_at, last_success_at, total_collected
       FROM publishers
       WHERE (slug = ? OR id = ?) AND is_active = 1`
    )
    .get(slugOrId, slugOrId) as Record<string, unknown> | undefined;

  if (!pub) {
    res.status(404).json({ error: 'Publisher not found' });
    return;
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(6, Number(req.query.limit || 20)));
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();

  const allRows = (
    db
      .prepare(
        `SELECT a.*, p.slug as publisher_slug, p.logo_text as publisher_logo, p.logo_url as publisher_logo_url, p.website_url as publisher_website
         FROM articles a
         JOIN publishers p ON p.id = a.publisher_id
         WHERE a.publisher_id = ? AND a.status = 'published'
         ORDER BY a.published_at DESC
         LIMIT 300`
      )
      .all(pub.id as string) as Array<Record<string, unknown>>
  ).map(parseArticleRow) as Array<Record<string, unknown>>;

  const categoryCounts: Record<string, number> = {};
  for (const r of allRows) {
    const cid = String(r.category_id || 'bangladesh');
    categoryCounts[cid] = (categoryCounts[cid] || 0) + 1;
  }

  let filtered = allRows;
  if (category && category !== 'all') {
    filtered = filtered.filter((a) => a.category_id === category);
  }
  if (q) {
    filtered = filtered
      .map((a) => ({
        article: a,
        score: scoreSearchMatch(q, {
          title: String(a.title || ''),
          summary: String(a.ai_summary || ''),
          publisher: String(a.publisher_name || ''),
          category: String(a.category_id || ''),
          district: String(a.district_id || ''),
        }),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.article);
  }

  const total = filtered.length;
  const offset = (page - 1) * limit;
  const articles = filtered.slice(offset, offset + limit);
  const hasMore = offset + articles.length < total;

  res.json({
    publisher: pub,
    articles,
    total,
    page,
    limit,
    hasMore,
    categoryCounts,
  });
});

app.get('/api/news/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const subtopic = String(req.query.subtopic || '').trim();
  const district = String(req.query.district || '').trim();
  const division = String(req.query.division || '').trim();
  const publisher = String(req.query.publisher || '').trim();
  const dateFrom = String(req.query.dateFrom || '').trim();

  const rows = db
    .prepare(
      `SELECT a.*, p.logo_text as publisher_logo, p.website_url as publisher_website
       FROM articles a
       JOIN publishers p ON p.id = a.publisher_id
       WHERE a.status = 'published'
       ORDER BY a.published_at DESC
       LIMIT 250`
    )
    .all() as Array<Record<string, unknown>>;

  let filtered = rows.map(parseArticleRow);

  if (category && category !== 'latest' && category !== 'top' && category !== 'all') {
    filtered = filtered.filter((a: Record<string, unknown>) => a.category_id === category);
  }
  if (subtopic && subtopic !== 'all') {
    filtered = filtered.filter((a: Record<string, unknown>) => a.subtopic === subtopic);
  }
  if (district) {
    filtered = filtered.filter((a: Record<string, unknown>) => a.district_id === district);
  }
  if (division) {
    filtered = filtered.filter((a: Record<string, unknown>) => a.division_id === division);
  }
  if (publisher) {
    filtered = filtered.filter((a: Record<string, unknown>) => a.publisher_id === publisher);
  }
  if (dateFrom) {
    filtered = filtered.filter((a: Record<string, unknown>) => String(a.published_at) >= dateFrom);
  }

  if (q) {
    const scored = filtered
      .map((a: Record<string, unknown>) => ({
        article: a,
        score: scoreSearchMatch(q, {
          title: String(a.title || ''),
          summary: String(a.ai_summary || ''),
          publisher: String(a.publisher_name || ''),
          category: String(a.category_id || ''),
          district: String(a.district_id || ''),
        }),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.article);
    res.json({ results: scored, total: scored.length });
    return;
  }

  res.json({ results: filtered, total: filtered.length });
});

app.get('/api/news/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT a.*, p.logo_text as publisher_logo, p.website_url as publisher_website, p.license_mode, p.license_notes
       FROM articles a
       JOIN publishers p ON p.id = a.publisher_id
       WHERE a.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!row || row.status !== 'published') {
    res.status(404).json({ error: 'Article not found' });
    return;
  }

  const article = parseArticleRow(row);
  let clusterSources: Array<Record<string, unknown>> = [];
  let clusterInfo: Record<string, unknown> | null = null;

  if (row.cluster_id) {
    clusterInfo =
      (db.prepare('SELECT * FROM story_clusters WHERE id = ?').get(row.cluster_id as string) as Record<
        string,
        unknown
      >) || null;
    clusterSources = (
      db
        .prepare(
          `SELECT a.id, a.title, a.ai_summary, a.publisher_id, a.publisher_name, a.original_url, a.published_at, p.logo_text as publisher_logo
           FROM articles a
           JOIN publishers p ON p.id = a.publisher_id
           WHERE a.cluster_id = ? AND a.status = 'published'
           ORDER BY a.published_at DESC`
        )
        .all(row.cluster_id as string) as Array<Record<string, unknown>>
    ).map(parseArticleRow);
  }

  const related = (
    db
      .prepare(
        `SELECT a.*, p.logo_text as publisher_logo
         FROM articles a
         JOIN publishers p ON p.id = a.publisher_id
         WHERE a.status = 'published' AND a.id != ? AND a.category_id = ?
         ORDER BY a.published_at DESC LIMIT 6`
      )
      .all(req.params.id, row.category_id as string) as Array<Record<string, unknown>>
  ).map(parseArticleRow);

  const versions = db
    .prepare('SELECT * FROM article_versions WHERE article_id = ? ORDER BY recorded_at DESC')
    .all(req.params.id);

  res.json({
    article,
    clusterInfo,
    clusterSources,
    related,
    versions,
  });
});

// Live Google Search Grounding Briefing using gemini-4-hydrogen
app.post('/api/ai/live-search', createRateLimiter(60_000, 12), async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query || query.length < 2) {
    res.status(400).json({ error: 'অনুসন্ধানের বিষয় লিখুন (Query must be at least 2 characters)' });
    return;
  }
  try {
    const result = await fetchLiveGoogleSearchNews(query);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Live search grounding failed';
    res.status(502).json({ error: message });
  }
});

// Public Contact Inquiry Endpoint
app.post('/api/contact', createRateLimiter(15 * 60_000, 6), (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  const email = String(req.body?.email || '').trim().slice(0, 160);
  const subject = String(req.body?.subject || '').trim().slice(0, 180);
  const message = String(req.body?.message || '').trim().slice(0, 4000);

  if (!name || !email || !email.includes('@') || !subject || message.length < 5) {
    res.status(400).json({ error: 'Name, valid email, subject, and message are required.' });
    return;
  }

  const id = `msg_${crypto.randomBytes(5).toString('hex')}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO contact_messages (id, name, email, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, name, email, subject, message, 'unread', nowIso);

  db.prepare('INSERT INTO system_logs (level, module, message, created_at) VALUES (?, ?, ?, ?)').run(
    'info',
    'contact',
    `New public contact message ${id} from ${name} <${email}>`,
    nowIso
  );

  res.status(201).json({ id, status: 'received' });
});

// Corrections & Publisher Takedown Request
app.get('/api/corrections', (_req, res) => {
  const rows = db
    .prepare('SELECT id, article_id, publisher_name, request_type, details, status, resolution_note, created_at FROM corrections_requests ORDER BY created_at DESC LIMIT 30')
    .all();
  res.json({ corrections: rows });
});

app.post('/api/corrections', createRateLimiter(15 * 60_000, 8), (req, res) => {
  const publisherName = String(req.body?.publisherName || '').trim();
  const requesterEmail = String(req.body?.requesterEmail || '').trim();
  const requestType = String(req.body?.requestType || 'correction').trim();
  const details = String(req.body?.details || '').trim();
  const articleId = req.body?.articleId ? String(req.body.articleId).trim() : null;

  if (!publisherName || !requesterEmail || !details) {
    res.status(400).json({ error: 'Publisher/Organization, email, and details are required' });
    return;
  }

  const id = `corr_${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(
    'INSERT INTO corrections_requests (id, article_id, publisher_name, requester_email, request_type, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, articleId, publisherName, requesterEmail, requestType, details, 'pending', new Date().toISOString());

  res.status(201).json({ id, status: 'pending' });
});

// Privacy-Preserving Real Visitor Analytics & Ad Tracking
app.post('/api/analytics/collect', createRateLimiter(60_000, 120), (req, res) => {
  const eventType = String(req.body?.eventType || 'pageview');
  const pagePath = String(req.body?.pagePath || '/').slice(0, 200);
  const articleId = req.body?.articleId ? String(req.body.articleId) : null;
  const categoryId = req.body?.categoryId ? String(req.body.categoryId) : null;
  const publisherId = req.body?.publisherId ? String(req.body.publisherId) : null;
  const divisionId = req.body?.divisionId ? String(req.body.divisionId) : null;
  const districtId = req.body?.districtId ? String(req.body.districtId) : null;
  const scrollDepth = Math.min(100, Math.max(0, Number(req.body?.scrollDepth || 0)));
  const durationSeconds = Math.min(3600, Math.max(0, Number(req.body?.durationSeconds || 0)));
  const utmCampaign = req.body?.utmCampaign ? String(req.body.utmCampaign).slice(0, 80) : null;
  const clientAnonId = String(req.body?.clientSessionId || req.ip || 'anon');

  // Privacy-first: hash session using daily rotating server salt; never store raw IP
  const sessionHash = crypto
    .createHash('sha256')
    .update(`${DAILY_PRIVACY_SALT}:${clientAnonId}`)
    .digest('hex')
    .slice(0, 24);

  const ua = (req.headers['user-agent'] || '').toLowerCase();
  const deviceType = /mobile|android|iphone/i.test(ua) ? 'mobile' : /ipad|tablet/i.test(ua) ? 'tablet' : 'desktop';

  const rawRef = String(req.body?.referrer || req.headers.referer || '');
  let referrerSource = 'Direct';
  if (/facebook|fb\.com/i.test(rawRef)) referrerSource = 'Facebook';
  else if (/google\./i.test(rawRef)) referrerSource = 'Google';
  else if (/t\.co|twitter|x\.com/i.test(rawRef)) referrerSource = 'X / Twitter';
  else if (/youtube/i.test(rawRef)) referrerSource = 'YouTube';
  else if (rawRef && !rawRef.includes(String(req.headers.host || ''))) referrerSource = 'Referral';

  const rawTargetUrl = req.body?.targetUrl ? String(req.body.targetUrl).trim().slice(0, 400) : null;
  const targetUrl =
    rawTargetUrl && (rawTargetUrl.startsWith('/') || /^https?:\/\//i.test(rawTargetUrl)) ? rawTargetUrl : null;

  const nowIso = new Date().toISOString();

  // Deduplicate article view_count increment within a 15-minute window per sessionHash + articleId
  let shouldIncrementViewCount = false;
  if (articleId && eventType === 'article_view') {
    const windowIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const recentDup = db
      .prepare(
        "SELECT id FROM analytics_events WHERE session_hash = ? AND article_id = ? AND event_type = 'article_view' AND created_at >= ? LIMIT 1"
      )
      .get(sessionHash, articleId, windowIso);
    shouldIncrementViewCount = !recentDup;
  }

  db.prepare(
    `INSERT INTO analytics_events (
      session_hash, event_type, page_path, article_id, category_id, publisher_id,
      division_id, district_id, device_type, referrer_source, utm_campaign,
      scroll_depth, duration_seconds, target_url, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionHash,
    eventType,
    pagePath,
    articleId,
    categoryId,
    publisherId,
    divisionId,
    districtId,
    deviceType,
    referrerSource,
    utmCampaign,
    scrollDepth,
    durationSeconds,
    targetUrl,
    nowIso
  );

  if (shouldIncrementViewCount && articleId) {
    db.prepare('UPDATE articles SET view_count = view_count + 1 WHERE id = ?').run(articleId);
  }
  if (articleId && eventType === 'article_share') {
    db.prepare('UPDATE articles SET share_count = share_count + 1 WHERE id = ?').run(articleId);
  }
  if (utmCampaign) {
    db.prepare('UPDATE marketing_campaigns SET visits = visits + 1 WHERE utm_campaign = ?').run(utmCampaign);
  }

  res.json({ ok: true });
});

app.post('/api/ads/track', (req, res) => {
  const adId = String(req.body?.adId || '');
  const action = req.body?.action === 'click' ? 'click' : 'impression';
  if (!adId) {
    res.status(400).json({ error: 'adId required' });
    return;
  }
  if (action === 'click') {
    db.prepare('UPDATE ad_campaigns SET clicks = clicks + 1 WHERE id = ?').run(adId);
  } else {
    db.prepare('UPDATE ad_campaigns SET impressions = impressions + 1 WHERE id = ?').run(adId);
  }
  res.json({ ok: true });
});

app.post('/api/ads/inquiries', createRateLimiter(15 * 60_000, 6), async (req, res) => {
  const companyName = String(req.body?.companyName || '').trim();
  const contactName = String(req.body?.contactName || '').trim();
  const contactEmail = String(req.body?.contactEmail || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const websiteUrl = String(req.body?.websiteUrl || '').trim();
  const placementId = String(req.body?.placementId || 'homepage_hero_ad').trim();
  const preferredSize = String(req.body?.preferredSize || '970x250').trim();
  const headline = String(req.body?.headline || '').trim();
  const message = String(req.body?.message || '').trim();
  const durationDays = Math.min(365, Math.max(1, Number(req.body?.durationDays || 30)));
  const budgetBdt = Math.max(0, Number(req.body?.budgetBdt || 0));

  if (!companyName || !contactName || !contactEmail || !contactEmail.includes('@') || !message) {
    res.status(400).json({ error: 'Company name, contact name, valid email, and campaign details are required.' });
    return;
  }

  if (websiteUrl && !/^https?:\/\/.+/i.test(websiteUrl)) {
    res.status(400).json({ error: 'Website URL must start with http:// or https://' });
    return;
  }

  const recipientRow = db
    .prepare("SELECT value FROM site_settings WHERE key = 'ad_notify_email'")
    .get() as { value: string } | undefined;
  const notifyRecipient = (recipientRow?.value || process.env.AD_NOTIFY_EMAIL || 'modernclothstore1983@gmail.com').trim();

  let emailNotified = 0;
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey && notifyRecipient.includes('@')) {
    try {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || 'NEXT NEWS BD Ads <onboarding@resend.dev>',
          to: [notifyRecipient],
          reply_to: contactEmail,
          subject: `[NEXT NEWS BD Ad Inquiry] ${companyName} — ${preferredSize} (${placementId})`,
          text: [
            `New Advertisement Request on NEXT NEWS BD`,
            `Company: ${companyName}`,
            `Contact: ${contactName} <${contactEmail}>`,
            `Phone: ${phone || 'N/A'}`,
            `Website: ${websiteUrl || 'N/A'}`,
            `Placement: ${placementId} (${preferredSize})`,
            `Duration: ${durationDays} days | Budget: ${budgetBdt} BDT`,
            `Headline: ${headline || 'N/A'}`,
            ``,
            `Details:`,
            message,
          ].join('\n'),
        }),
      });
      if (emailRes.ok) {
        emailNotified = 1;
      }
    } catch {
      emailNotified = 0;
    }
  }

  const id = `inq_${crypto.randomBytes(5).toString('hex')}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO ad_inquiries (
      id, company_name, contact_name, contact_email, phone, website_url,
      placement_id, preferred_size, headline, message, duration_days, budget_bdt,
      status, email_notified, notify_recipient, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
  ).run(
    id,
    companyName,
    contactName,
    contactEmail,
    phone || null,
    websiteUrl || null,
    placementId,
    preferredSize,
    headline || null,
    message,
    durationDays,
    budgetBdt,
    emailNotified,
    notifyRecipient,
    nowIso
  );

  db.prepare('INSERT INTO system_logs (level, module, message, created_at) VALUES (?, ?, ?, ?)').run(
    'info',
    'ads_inquiry',
    `New ad inquiry ${id} from ${companyName} (${contactEmail}) -> notify ${notifyRecipient} (${emailNotified ? 'email sent' : 'queued in console'})`,
    nowIso
  );

  res.status(201).json({
    id,
    emailNotified: Boolean(emailNotified),
    notifyRecipient,
  });
});

// ============================
// ADMIN AUTHENTICATION & SETUP
// ============================
app.get('/api/admin/auth/status', (req, res) => {
  const needsSetup = isSetupRequired();
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  let user = null;
  if (match) {
    user = getAdminByToken(match[1].trim());
  }
  res.json({ needsSetup, authenticated: Boolean(user), user });
});

app.post('/api/admin/auth/setup', (req, res) => {
  if (!isSetupRequired()) {
    res.status(403).json({ error: 'Initial Super Admin account has already been configured' });
    return;
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim();
  const password = String(req.body?.password || '');

  if (!email || !email.includes('@') || !fullName || password.length < 8) {
    res.status(400).json({ error: 'Valid email, full name, and password (min 8 chars) required' });
    return;
  }

  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO admin_users (
      id, email, full_name, role_id, custom_permissions_json, password_hash, password_salt,
      two_factor_enabled, is_active, last_login_at, created_at
    ) VALUES (?, ?, ?, 'super_admin', '["*"]', ?, ?, 0, 1, ?, ?)`
  ).run(id, email, fullName, hash, salt, nowIso, nowIso);

  const session = createAdminSession(id, req.headers['user-agent']);
  logAdminAudit({ id, email }, 'super_admin_initial_claim', 'admin_user', id, 'Claimed initial Super Admin');

  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id,
      email,
      fullName,
      roleId: 'super_admin',
      roleName: 'Super Admin',
      permissions: ['*'],
      twoFactorEnabled: false,
    },
  });
});

app.post('/api/admin/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const twoFactorCode = String(req.body?.twoFactorCode || '').trim();

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const rate = checkLoginRateLimit(email);
  if (!rate.allowed) {
    res.status(429).json({ error: `Too many failed attempts. Retry in ${rate.retryAfterSec}s` });
    return;
  }

  const timeoutRow = db.prepare("SELECT value FROM site_settings WHERE key = 'session_timeout_hours'").get() as
    | { value: string }
    | undefined;
  const ttlHours = Number(timeoutRow?.value || 12);

  // Check optional environment passcode override for Super Admin
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (envPasscode && password === envPasscode && (!envEmail || email === envEmail)) {
    let superUser = db
      .prepare("SELECT * FROM admin_users WHERE role_id = 'super_admin' LIMIT 1")
      .get() as { id: string; email: string; full_name: string } | undefined;

    if (!superUser) {
      const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
      const { hash, salt } = hashPassword(password);
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO admin_users (id, email, full_name, role_id, custom_permissions_json, password_hash, password_salt, is_active, last_login_at, created_at)
         VALUES (?, ?, 'Platform Super Admin', 'super_admin', '["*"]', ?, ?, 1, ?, ?)`
      ).run(id, email, hash, salt, nowIso, nowIso);
      superUser = { id, email, full_name: 'Platform Super Admin' };
    }

    recordLoginAttempt(email, true);
    const session = createAdminSession(superUser.id, req.headers['user-agent'], req.ip, ttlHours);
    logAdminAudit({ id: superUser.id, email: superUser.email }, 'admin_login_env', 'session', superUser.id);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: superUser.id,
        email: superUser.email,
        fullName: superUser.full_name,
        roleId: 'super_admin',
        roleName: 'Super Admin',
        permissions: ['*'],
        twoFactorEnabled: false,
      },
    });
    return;
  }

  const user = db
    .prepare(
      `SELECT u.*, r.name as role_name, r.permissions_json
       FROM admin_users u
       JOIN admin_roles r ON r.id = u.role_id
       WHERE LOWER(u.email) = ?`
    )
    .get(email) as
    | {
        id: string;
        email: string;
        full_name: string;
        role_id: string;
        role_name: string;
        permissions_json: string;
        custom_permissions_json: string;
        password_hash: string;
        password_salt: string;
        two_factor_enabled: number;
        two_factor_secret: string | null;
        is_active: number;
      }
    | undefined;

  if (!user || !user.is_active || !verifyPassword(password, user.password_hash, user.password_salt)) {
    recordLoginAttempt(email, false);
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const staffEnabledRow = db
    .prepare("SELECT value FROM site_settings WHERE key = 'staff_login_enabled'")
    .get() as { value: string } | undefined;
  const staffLoginEnabled = staffEnabledRow?.value !== 'false';

  if (user.role_id !== 'super_admin' && !staffLoginEnabled) {
    recordLoginAttempt(email, false);
    logAdminAudit({ id: user.id, email: user.email }, 'staff_login_disabled_block', 'session', user.id);
    res.status(403).json({ error: 'Staff sign-in is currently paused by Super Admin policy.' });
    return;
  }

  if (user.two_factor_enabled) {
    if (!twoFactorCode) {
      res.status(200).json({ requires2FA: true });
      return;
    }
    if (!verifyTotpCode(user.two_factor_secret, twoFactorCode)) {
      recordLoginAttempt(email, false);
      res.status(401).json({ error: 'Invalid 2FA verification code' });
      return;
    }
  }

  recordLoginAttempt(email, true);
  db.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);

  const session = createAdminSession(user.id, req.headers['user-agent'], req.ip, ttlHours);
  logAdminAudit({ id: user.id, email: user.email }, 'admin_login', 'session', user.id);

  let perms: string[] = [];
  try {
    perms = Array.from(
      new Set([
        ...(JSON.parse(user.permissions_json || '[]') as string[]),
        ...(JSON.parse(user.custom_permissions_json || '[]') as string[]),
      ])
    );
  } catch {
    perms = [];
  }

  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      roleId: user.role_id,
      roleName: user.role_name,
      permissions: perms,
      twoFactorEnabled: Boolean(user.two_factor_enabled),
    },
  });
});

app.post('/api/admin/auth/logout', requireAdminAuth(), (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
  logAdminAudit(req.adminUser, 'admin_logout');
  res.json({ ok: true });
});

app.use('/api/admin', buildAdminOpsRouter(() => recent5xxCount));

// ============================
// PROTECTED ADMIN DASHBOARD API
// ============================
app.get('/api/admin/overview', requireAdminAuth(), (req, res) => {
  const days = Math.min(365, Math.max(1, Number(req.query.days || 7)));
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayIso = todayStart.toISOString();
  const rangeStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const totalVisitorsToday = (
    db.prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?').get(todayIso) as {
      cnt: number;
    }
  ).cnt;
  const activeRealtimeVisitors = (
    db
      .prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?')
      .get(fifteenMinsAgo) as { cnt: number }
  ).cnt;
  const totalPageViews = (
    db.prepare('SELECT COUNT(*) as cnt FROM analytics_events WHERE created_at >= ?').get(rangeStart) as { cnt: number }
  ).cnt;
  const publishedNewsCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published'").get() as { cnt: number }
  ).cnt;
  const collectedTodayCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM articles WHERE created_at >= ?').get(todayIso) as { cnt: number }
  ).cnt;
  const connectedPublishers = (
    db.prepare('SELECT COUNT(*) as cnt FROM publishers WHERE is_active = 1').get() as { cnt: number }
  ).cnt;
  const failedPublishers = (
    db.prepare("SELECT COUNT(*) as cnt FROM publishers WHERE is_active = 1 AND connection_health != 'healthy'").get() as {
      cnt: number;
    }
  ).cnt;
  const pendingReviews = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'editorial_review'").get() as { cnt: number }
  ).cnt;
  const breakingCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published' AND is_breaking = 1").get() as {
      cnt: number;
    }
  ).cnt;

  const adTotals = db
    .prepare(
      'SELECT COALESCE(SUM(impressions),0) as impressions, COALESCE(SUM(clicks),0) as clicks, COALESCE(SUM(manual_revenue_bdt),0) as manualRev FROM ad_campaigns'
    )
    .get() as { impressions: number; clicks: number; manualRev: number };

  const trendingStories = (
    db
      .prepare(
        `SELECT id, title, publisher_name, category_id, view_count, share_count, published_at
         FROM articles WHERE status = 'published'
         ORDER BY view_count DESC, published_at DESC LIMIT 8`
      )
      .all()
  );

  // Real time-series by day for chart
  const dailyTraffic = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, COUNT(*) as pageviews, COUNT(DISTINCT session_hash) as visitors
       FROM analytics_events
       WHERE created_at >= ?
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC`
    )
    .all(rangeStart);

  res.json({
    metrics: {
      totalVisitorsToday,
      activeRealtimeVisitors,
      totalPageViews,
      publishedNewsCount,
      collectedTodayCount,
      connectedPublishers,
      failedPublishers,
      pendingReviews,
      breakingCount,
      adImpressions: adTotals.impressions,
      adClicks: adTotals.clicks,
      estimatedRevenueBdt: adTotals.manualRev,
    },
    trendingStories,
    dailyTraffic,
  });
});

// Admin News & Editorial Review Management
app.get('/api/admin/news', requireAdminAuth('news:read'), (req, res) => {
  const status = String(req.query.status || 'all');
  const rows =
    status === 'all'
      ? (db.prepare('SELECT * FROM articles ORDER BY created_at DESC LIMIT 150').all() as Array<Record<string, unknown>>)
      : (db
          .prepare('SELECT * FROM articles WHERE status = ? ORDER BY created_at DESC LIMIT 150')
          .all(status) as Array<Record<string, unknown>>);

  const clusters = db.prepare('SELECT * FROM story_clusters ORDER BY updated_at DESC').all();
  res.json({ articles: rows.map(parseArticleRow), clusters });
});

app.patch('/api/admin/news/:id', requireAdminAuth('news:write'), (req, res) => {
  const existing = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Article not found' });
    return;
  }

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title);
  const aiSummary =
    req.body?.ai_summary !== undefined ? String(req.body.ai_summary).trim() : (existing.ai_summary as string | null);
  const categoryId = req.body?.category_id ? String(req.body.category_id) : String(existing.category_id);
  const subtopic = req.body?.subtopic !== undefined ? (req.body.subtopic ? String(req.body.subtopic) : null) : (existing.subtopic as string | null);
  const status = req.body?.status ? String(req.body.status) : String(existing.status);
  const isBreaking = req.body?.is_breaking !== undefined ? (req.body.is_breaking ? 1 : 0) : Number(existing.is_breaking);
  const breakingPriority =
    req.body?.breaking_priority !== undefined ? Number(req.body.breaking_priority) : Number(existing.breaking_priority);
  const isFeatured = req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : Number(existing.is_featured);
  const verificationStatus = req.body?.verification_status
    ? String(req.body.verification_status)
    : status === 'published' && existing.verification_status === 'pending_human_review'
      ? 'editor_verified'
      : String(existing.verification_status);

  const nowIso = new Date().toISOString();

  if (title !== existing.title || aiSummary !== existing.ai_summary) {
    db.prepare(
      'INSERT INTO article_versions (article_id, previous_title, previous_summary, change_note, recorded_at) VALUES (?, ?, ?, ?, ?)'
    ).run(
      req.params.id,
      String(existing.title),
      existing.ai_summary as string | null,
      `Edited by ${req.adminUser?.email}`,
      nowIso
    );
  }

  db.prepare(
    `UPDATE articles
     SET title = ?, ai_summary = ?, category_id = ?, subtopic = ?, status = ?, is_breaking = ?,
         breaking_priority = ?, is_featured = ?, verification_status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title,
    aiSummary,
    categoryId,
    subtopic,
    status,
    isBreaking,
    breakingPriority,
    isFeatured,
    verificationStatus,
    nowIso,
    req.params.id
  );

  logAdminAudit(req.adminUser, 'article_updated', 'article', req.params.id, `Status: ${status}, Breaking: ${isBreaking}`);
  res.json({ ok: true });
});

app.delete('/api/admin/news/:id', requireAdminAuth('news:approve'), (req, res) => {
  db.prepare('DELETE FROM articles WHERE id = ?').run(req.params.id);
  logAdminAudit(req.adminUser, 'article_removed', 'article', req.params.id);
  res.json({ ok: true });
});

// AI Editorial Assistant Endpoints (uses gemini-4-hydrogen)
app.post('/api/admin/ai/analyze/:id', requireAdminAuth('ai:assist'), async (req, res) => {
  const article = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; ai_summary: string | null; publisher_name: string; language: string }
    | undefined;
  if (!article) {
    res.status(404).json({ error: 'Article not found' });
    return;
  }

  try {
    const analysis = await analyzeArticleWithAi({
      title: article.title,
      contentSnippet: article.ai_summary || '',
      publisherName: article.publisher_name,
      language: article.language,
    });

    db.prepare(
      `UPDATE articles
       SET ai_summary = ?, key_facts_json = ?, entities_json = ?, ai_labelled = 1, updated_at = ?
       WHERE id = ?`
    ).run(
      analysis.summaryBn,
      JSON.stringify(analysis.keyFacts),
      JSON.stringify(analysis.entities),
      new Date().toISOString(),
      article.id
    );

    logAdminAudit(req.adminUser, 'ai_editorial_analysis', 'article', article.id);
    res.json({ analysis });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI analysis failed' });
  }
});

app.post('/api/admin/ai/compare-cluster/:clusterId', requireAdminAuth('ai:assist'), async (req, res) => {
  const items = db
    .prepare('SELECT publisher_name, title, ai_summary, published_at FROM articles WHERE cluster_id = ?')
    .all(req.params.clusterId) as Array<{
    publisher_name: string;
    title: string;
    ai_summary: string | null;
    published_at: string;
  }>;

  if (items.length < 2) {
    res.status(400).json({ error: 'At least 2 publisher reports in the cluster are required for comparison' });
    return;
  }

  try {
    const result = await comparePublisherReportsWithAi(
      items.map((i) => ({
        publisherName: i.publisher_name,
        title: i.title,
        summary: i.ai_summary || '',
        publishedAt: i.published_at,
      }))
    );

    const conflictText =
      result.conflictingPoints.length > 0
        ? `${result.comparisonBn} বৈসাদৃশ্য: ${result.conflictingPoints.join(' | ')}`
        : result.comparisonBn;

    db.prepare('UPDATE story_clusters SET conflict_summary = ?, updated_at = ? WHERE id = ?').run(
      conflictText,
      new Date().toISOString(),
      req.params.clusterId
    );
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Cluster comparison failed' });
  }
});

// Admin Publisher, Logo Slider & Coverage Management
app.get('/api/admin/publishers', requireAdminAuth('publishers:read'), (_req, res) => {
  const publishers = db
    .prepare(
      `SELECT p.*,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id) as published_articles_count,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.image_url IS NOT NULL AND a.image_broken = 0) as image_articles_count,
              (SELECT MAX(a.created_at) FROM articles a WHERE a.publisher_id = p.id) as latest_article_at
       FROM publishers p
       ORDER BY p.logo_display_order ASC, p.name ASC`
    )
    .all();
  const logs = db
    .prepare(
      `SELECT l.*, p.name_bn as publisher_name
       FROM publisher_logs l
       JOIN publishers p ON p.id = l.publisher_id
       ORDER BY l.created_at DESC LIMIT 120`
    )
    .all();
  const lastRow = db
    .prepare('SELECT MAX(created_at) as lastArticleAt FROM articles')
    .get() as { lastArticleAt: string | null };
  const lastSyncRow = db
    .prepare('SELECT MAX(last_success_at) as lastSuccessAt FROM publishers')
    .get() as { lastSuccessAt: string | null };
  res.json({
    publishers,
    logs,
    lastCollectedAt: lastRow?.lastArticleAt || lastSyncRow?.lastSuccessAt || null,
    lastSyncAt: lastSyncRow?.lastSuccessAt || null,
  });
});

app.get('/api/admin/coverage', requireAdminAuth('publishers:read'), (_req, res) => {
  const publishers = db
    .prepare(
      `SELECT p.*,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id) as article_count,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.image_url IS NOT NULL AND a.image_broken = 0) as image_count,
              (SELECT COUNT(*) FROM articles a WHERE a.publisher_id = p.id AND a.image_broken = 1) as broken_image_count
       FROM publishers p
       ORDER BY article_count DESC, p.logo_display_order ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const totalPublishers = publishers.length;
  const healthyCount = publishers.filter((p) => p.connection_health === 'healthy' && Number(p.is_active) === 1).length;
  const reauthCount = publishers.filter((p) => Number(p.requires_reauth) === 1 || p.connection_health === 'requires_reauth').length;
  const failedCount = publishers.filter((p) => p.connection_health === 'degraded').length;

  const totals = db
    .prepare(
      `SELECT COUNT(*) as totalArticles,
              SUM(CASE WHEN image_url IS NOT NULL AND image_broken = 0 THEN 1 ELSE 0 END) as withImages,
              SUM(CASE WHEN image_broken = 1 THEN 1 ELSE 0 END) as brokenImages
       FROM articles`
    )
    .get() as { totalArticles: number; withImages: number; brokenImages: number };

  const imageAvailabilityRate =
    totals.totalArticles > 0 ? Number(((totals.withImages / totals.totalArticles) * 100).toFixed(1)) : 0;

  const errorLogs = db
    .prepare(
      `SELECT l.*, p.name_bn as publisher_name
       FROM publisher_logs l
       JOIN publishers p ON p.id = l.publisher_id
       WHERE l.status = 'error'
       ORDER BY l.created_at DESC LIMIT 30`
    )
    .all();

  res.json({
    summary: {
      totalPublishers,
      healthyCount,
      failedCount,
      reauthCount,
      totalArticles: totals.totalArticles,
      withImages: totals.withImages || 0,
      brokenImages: totals.brokenImages || 0,
      imageAvailabilityRate,
    },
    publishers,
    errorLogs,
  });
});

app.post('/api/admin/publishers', requireAdminAuth('publishers:write'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const nameBn = String(req.body?.name_bn || name).trim();
  const websiteUrl = String(req.body?.website_url || '').trim();
  const feedUrl = String(req.body?.feed_url || '').trim();
  const publisherType = String(req.body?.publisher_type || 'online_portal').trim();
  const logoUrl = req.body?.logo_url ? String(req.body.logo_url).trim() : null;
  const logoOrder = Math.max(1, Number(req.body?.logo_display_order || 50));
  const imagePermission = String(req.body?.image_permission || 'og_permitted');
  const language = req.body?.language === 'en' ? 'en' : 'bn';
  const licenseMode = String(req.body?.license_mode || 'summary_only');
  const pollInterval = Math.min(120, Math.max(1, Number(req.body?.poll_interval_minutes || 5)));

  if (!name || !websiteUrl || !feedUrl) {
    res.status(400).json({ error: 'Publisher name, website URL, and feed URL are required' });
    return;
  }

  try {
    validateSafeFeedUrl(feedUrl);
    validateSafeFeedUrl(websiteUrl);
    if (logoUrl && !logoUrl.startsWith('/logos/')) validateSafeFeedUrl(logoUrl);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid URL' });
    return;
  }

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `pub_${crypto.randomBytes(5).toString('hex')}`;
  const slug = `${slugBase || 'publisher'}-${id.slice(-4)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO publishers (
      id, slug, name, name_bn, website_url, feed_url, feed_type, publisher_type,
      logo_text, logo_url, logo_visible, logo_display_order, image_permission,
      language, categories_json, license_mode, poll_interval_minutes,
      is_active, connection_health, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'rss', ?, ?, ?, 1, ?, ?, ?, '["bangladesh"]', ?, ?, 1, 'pending', ?)`
  ).run(
    id,
    slug,
    name,
    nameBn,
    websiteUrl,
    feedUrl,
    publisherType,
    name.slice(0, 3).toUpperCase(),
    logoUrl,
    logoOrder,
    imagePermission,
    language,
    licenseMode,
    pollInterval,
    nowIso
  );

  logAdminAudit(req.adminUser, 'publisher_added', 'publisher', id, name);
  res.status(201).json({ id, slug });
});

app.patch('/api/admin/publishers/:id', requireAdminAuth('publishers:write'), (req, res) => {
  const pub = db.prepare('SELECT * FROM publishers WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!pub) {
    res.status(404).json({ error: 'Publisher not found' });
    return;
  }

  const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(pub.is_active);
  const pollInterval = req.body?.poll_interval_minutes
    ? Math.min(120, Math.max(1, Number(req.body.poll_interval_minutes)))
    : Number(pub.poll_interval_minutes);
  const licenseMode = req.body?.license_mode ? String(req.body.license_mode) : String(pub.license_mode);
  const feedUrl = req.body?.feed_url ? String(req.body.feed_url).trim() : String(pub.feed_url);
  const publisherType = req.body?.publisher_type ? String(req.body.publisher_type) : String(pub.publisher_type || 'online_portal');
  const logoUrl =
    req.body?.logo_url !== undefined
      ? req.body.logo_url
        ? String(req.body.logo_url).trim()
        : null
      : (pub.logo_url as string | null);
  const logoVisible =
    req.body?.logo_visible !== undefined ? (req.body.logo_visible ? 1 : 0) : Number(pub.logo_visible ?? 1);
  const logoOrder =
    req.body?.logo_display_order !== undefined
      ? Math.max(1, Number(req.body.logo_display_order))
      : Number(pub.logo_display_order ?? 100);
  const isPriority =
    req.body?.is_priority !== undefined ? (req.body.is_priority ? 1 : 0) : Number(pub.is_priority ?? 0);
  const imagePermission = req.body?.image_permission
    ? String(req.body.image_permission)
    : String(pub.image_permission || 'og_permitted');

  try {
    validateSafeFeedUrl(feedUrl);
    if (logoUrl && !logoUrl.startsWith('/logos/') && !logoUrl.startsWith('/api/media/')) validateSafeFeedUrl(logoUrl);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid URL' });
    return;
  }

  db.prepare(
    `UPDATE publishers
     SET is_active = ?, poll_interval_minutes = ?, license_mode = ?, feed_url = ?,
         publisher_type = ?, logo_url = ?, logo_visible = ?, logo_display_order = ?, is_priority = ?, image_permission = ?
     WHERE id = ?`
  ).run(
    isActive,
    pollInterval,
    licenseMode,
    feedUrl,
    publisherType,
    logoUrl,
    logoVisible,
    logoOrder,
    isPriority,
    imagePermission,
    req.params.id
  );
  logAdminAudit(req.adminUser, 'publisher_updated', 'publisher', req.params.id);
  res.json({ ok: true });
});

app.post('/api/admin/publishers/collect-all', requireAdminAuth('publishers:write'), async (req, res) => {
  try {
    const results = await collectAllActivePublishers('manual');
    const inserted = results.reduce((sum, r) => sum + r.inserted, 0);
    const imagesAttached = results.reduce((sum, r) => sum + r.imagesAttached, 0);
    logAdminAudit(req.adminUser, 'bulk_feed_collection', 'publishers', 'all', `Inserted ${inserted}, Images ${imagesAttached}`);
    res.json({ results, totalInserted: inserted, totalImagesAttached: imagesAttached });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk collection failed' });
  }
});

app.post('/api/admin/publishers/:id/collect', requireAdminAuth('publishers:write'), async (req, res) => {
  try {
    const summary = await collectFromPublisher(req.params.id);
    logAdminAudit(req.adminUser, 'manual_feed_collection', 'publisher', req.params.id, summary.message);
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Collection failed' });
  }
});

app.post('/api/admin/images/check', requireAdminAuth('publishers:write'), async (req, res) => {
  try {
    const result = await checkBrokenArticleImages(30);
    logAdminAudit(req.adminUser, 'image_health_check', 'articles', 'batch', `Checked ${result.checked}, Broken ${result.broken}`);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Image health check failed' });
  }
});

// Admin Analytics & Bangladesh Geographic Intelligence
app.get('/api/admin/analytics', requireAdminAuth('analytics:read'), (req, res) => {
  const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const totalEvents = (
    db.prepare('SELECT COUNT(*) as cnt FROM analytics_events WHERE created_at >= ?').get(sinceIso) as { cnt: number }
  ).cnt;
  const uniqueSessions = (
    db.prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?').get(sinceIso) as {
      cnt: number;
    }
  ).cnt;
  const avgStats = db
    .prepare(
      'SELECT COALESCE(AVG(duration_seconds), 0) as avgDuration, COALESCE(AVG(scroll_depth), 0) as avgScroll FROM analytics_events WHERE created_at >= ? AND duration_seconds > 0'
    )
    .get(sinceIso) as { avgDuration: number; avgScroll: number };

  const byDevice = db
    .prepare(
      'SELECT device_type as label, COUNT(*) as count FROM analytics_events WHERE created_at >= ? GROUP BY device_type ORDER BY count DESC'
    )
    .all(sinceIso);

  const byReferrer = db
    .prepare(
      'SELECT referrer_source as label, COUNT(*) as count FROM analytics_events WHERE created_at >= ? GROUP BY referrer_source ORDER BY count DESC'
    )
    .all(sinceIso);

  const byDivision = db
    .prepare(
      'SELECT division_id as divisionId, COUNT(*) as count FROM analytics_events WHERE created_at >= ? AND division_id IS NOT NULL GROUP BY division_id ORDER BY count DESC'
    )
    .all(sinceIso);

  const byCategory = db
    .prepare(
      'SELECT category_id as categoryId, COUNT(*) as count FROM analytics_events WHERE created_at >= ? AND category_id IS NOT NULL GROUP BY category_id ORDER BY count DESC'
    )
    .all(sinceIso);

  const topPages = db
    .prepare(
      'SELECT page_path as path, COUNT(*) as views FROM analytics_events WHERE created_at >= ? GROUP BY page_path ORDER BY views DESC LIMIT 10'
    )
    .all(sinceIso);

  const publisherPerformance = db
    .prepare(
      `SELECT p.name_bn as publisherName, COUNT(a.id) as articleCount, COALESCE(SUM(a.view_count), 0) as totalViews
       FROM publishers p
       LEFT JOIN articles a ON a.publisher_id = p.id
       GROUP BY p.id
       ORDER BY totalViews DESC`
    )
    .all();

  res.json({
    summary: {
      totalEvents,
      uniqueSessions,
      pagesPerSession: uniqueSessions > 0 ? Number((totalEvents / uniqueSessions).toFixed(2)) : 0,
      avgDurationSeconds: Math.round(avgStats.avgDuration),
      avgScrollDepth: Math.round(avgStats.avgScroll),
    },
    byDevice,
    byReferrer,
    byDivision,
    byCategory,
    topPages,
    publisherPerformance,
  });
});

// Super Admin Live Reader Activity: What news users view, which links they click, and time spent
app.get('/api/admin/reader-activity', requireAdminAuth('*'), (req, res) => {
  const days = Math.min(90, Math.max(1, Number(req.query.days || 7)));
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const activeVisitors15m = (
    db
      .prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?')
      .get(fifteenMinsAgo) as { cnt: number }
  ).cnt;

  const uniqueSessions = (
    db
      .prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?')
      .get(sinceIso) as { cnt: number }
  ).cnt;

  const totalNewsViews = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE created_at >= ? AND event_type = 'article_view'")
      .get(sinceIso) as { cnt: number }
  ).cnt;

  const totalLinkClicks = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM analytics_events WHERE created_at >= ? AND event_type = 'link_click'")
      .get(sinceIso) as { cnt: number }
  ).cnt;

  const timeTotals = db
    .prepare(
      `SELECT COALESCE(SUM(duration_seconds), 0) as totalDuration,
              COALESCE(AVG(CASE WHEN duration_seconds > 0 THEN duration_seconds END), 0) as avgDuration
       FROM analytics_events
       WHERE created_at >= ?`
    )
    .get(sinceIso) as { totalDuration: number; avgDuration: number };

  const viewedNews = db
    .prepare(
      `SELECT a.id, a.title, a.publisher_name, a.category_id, a.view_count,
              COUNT(e.id) as recent_views,
              COALESCE(AVG(CASE WHEN e.duration_seconds > 0 THEN e.duration_seconds END), 0) as avg_duration_seconds,
              MAX(e.created_at) as last_viewed_at
       FROM analytics_events e
       JOIN articles a ON a.id = e.article_id
       WHERE e.created_at >= ? AND e.article_id IS NOT NULL
       GROUP BY a.id
       ORDER BY last_viewed_at DESC
       LIMIT 30`
    )
    .all(sinceIso);

  const clickedLinks = db
    .prepare(
      `SELECT COALESCE(e.target_url, e.page_path) as target_url,
              e.page_path,
              a.title as article_title,
              COALESCE(a.publisher_name, p.name_bn) as publisher_name,
              COUNT(*) as clicks,
              MAX(e.created_at) as last_clicked_at
       FROM analytics_events e
       LEFT JOIN articles a ON a.id = e.article_id
       LEFT JOIN publishers p ON p.id = e.publisher_id
       WHERE e.created_at >= ? AND e.event_type = 'link_click'
       GROUP BY COALESCE(e.target_url, e.page_path), e.page_path
       ORDER BY last_clicked_at DESC
       LIMIT 30`
    )
    .all(sinceIso);

  const recentEvents = db
    .prepare(
      `SELECT e.id, e.session_hash, e.event_type, e.page_path, e.target_url,
              e.duration_seconds, e.device_type, e.referrer_source, e.created_at,
              a.title as article_title, COALESCE(a.publisher_name, p.name_bn) as publisher_name
       FROM analytics_events e
       LEFT JOIN articles a ON a.id = e.article_id
       LEFT JOIN publishers p ON p.id = e.publisher_id
       WHERE e.created_at >= ?
       ORDER BY e.created_at DESC
       LIMIT 50`
    )
    .all(sinceIso);

  const sessions = db
    .prepare(
      `SELECT session_hash,
              MAX(device_type) as device_type,
              MAX(referrer_source) as referrer_source,
              COUNT(*) as total_events,
              COUNT(DISTINCT page_path) as pages_visited,
              COALESCE(SUM(duration_seconds), 0) as total_duration_seconds,
              MAX(page_path) as last_path,
              MAX(created_at) as last_seen_at
       FROM analytics_events
       WHERE created_at >= ?
       GROUP BY session_hash
       ORDER BY last_seen_at DESC
       LIMIT 35`
    )
    .all(sinceIso);

  res.json({
    summary: {
      activeVisitors15m,
      uniqueSessions,
      totalNewsViews,
      totalLinkClicks,
      totalDurationSeconds: Math.round(timeTotals.totalDuration || 0),
      avgDurationSeconds: Math.round(timeTotals.avgDuration || 0),
    },
    viewedNews,
    clickedLinks,
    recentEvents,
    sessions,
  });
});

app.get('/api/admin/analytics/export.csv', requireAdminAuth('analytics:export'), (_req, res) => {
  const rows = db
    .prepare(
      'SELECT event_type, page_path, category_id, division_id, district_id, device_type, referrer_source, scroll_depth, duration_seconds, created_at FROM analytics_events ORDER BY created_at DESC LIMIT 2000'
    )
    .all() as Array<Record<string, unknown>>;

  const header = 'event_type,page_path,category_id,division_id,district_id,device_type,referrer_source,scroll_depth,duration_seconds,created_at';
  const lines = rows.map((r) =>
    [
      r.event_type,
      `"${String(r.page_path || '').replace(/"/g, '""')}"`,
      r.category_id || '',
      r.division_id || '',
      r.district_id || '',
      r.device_type || '',
      r.referrer_source || '',
      r.scroll_depth || 0,
      r.duration_seconds || 0,
      r.created_at || '',
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="next-news-bd-analytics.csv"');
  res.send([header, ...lines].join('\n'));
});

// Admin Advertisements & Revenue (Full Super Admin Control)
app.get('/api/admin/ads', requireAdminAuth('ads:read'), (_req, res) => {
  const placements = db.prepare('SELECT * FROM ad_placements').all();
  const advertisers = db.prepare('SELECT * FROM advertisers ORDER BY company_name ASC').all();
  const campaignsRaw = db
    .prepare(
      `SELECT c.*, adv.company_name, pl.name as placement_name
       FROM ad_campaigns c
       JOIN advertisers adv ON adv.id = c.advertiser_id
       JOIN ad_placements pl ON pl.id = c.placement_id
       ORDER BY c.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  const campaigns = campaignsRaw.map(parseAdRow);
  const inquiries = db.prepare('SELECT * FROM ad_inquiries ORDER BY created_at DESC LIMIT 100').all();
  const settingRows = db
    .prepare("SELECT key, value FROM site_settings WHERE key IN ('ad_notify_email', 'ad_google_form_url')")
    .all() as Array<{ key: string; value: string }>;
  const adSettings = Object.fromEntries(settingRows.map((s) => [s.key, s.value]));
  res.json({ placements, advertisers, campaigns, inquiries, adSettings });
});

app.post('/api/admin/ads/upload-image', requireAdminAuth('ads:write'), (req, res) => {
  const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
  const rawBase64 = String(req.body?.dataBase64 || '').trim();
  const sizePreset = String(req.body?.sizePreset || '728x90').trim();
  const width = Math.min(6000, Math.max(16, Math.round(Number(req.body?.width || 728))));
  const height = Math.min(6000, Math.max(16, Math.round(Number(req.body?.height || 90))));
  const validDevices = new Set(['all', 'desktop', 'tablet', 'mobile']);
  const device = validDevices.has(String(req.body?.device)) ? String(req.body.device) : 'all';
  const alt = String(req.body?.alt || '').trim().slice(0, 140);

  const stripped = rawBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
  if (!stripped) {
    res.status(400).json({ error: 'Image payload missing' });
    return;
  }

  const buffer = Buffer.from(stripped, 'base64');
  const check = validateAdImageUpload({ mimeType, byteLength: buffer.length, width, height });
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const magic = verifyImageMagicBytes(buffer, mimeType);
  if (!magic.valid) {
    res.status(400).json({ error: 'Uploaded file signature does not match declared image type.' });
    return;
  }

  const fileId = `ad_${crypto.randomBytes(8).toString('hex')}`;
  const fileName = `${fileId}.${magic.ext}`;
  const resolvedPath = path.resolve(AD_UPLOAD_DIR, fileName);
  if (!resolvedPath.startsWith(AD_UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination' });
    return;
  }

  fs.writeFileSync(resolvedPath, buffer);
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO media_assets (
      id, filename, mime_type, byte_size, width, height, category,
      alt_text, attribution, license_info, crop_position, data, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'ad_creative', ?, 'Advertiser Creative', 'Direct Ad Upload', '50% 50%', ?, ?)`
  ).run(fileId, fileName, mimeType, buffer.length, width, height, alt || sizePreset, buffer, nowIso);

  logAdminAudit(req.adminUser, 'ad_image_uploaded', 'ad_creative', fileId, `${sizePreset} (${width}x${height})`);

  res.status(201).json({
    id: fileId,
    url: `/api/media/${fileId}`,
    legacyUrl: `/ad-uploads/${fileName}`,
    sizePreset,
    width,
    height,
    device,
    alt: alt || undefined,
  });
});

app.post('/api/admin/ads/campaigns', requireAdminAuth('ads:write'), (req, res) => {
  const title = String(req.body?.title || '').trim();
  const companyName = String(req.body?.company_name || '').trim();
  const placementId = String(req.body?.placement_id || 'homepage_hero_ad');
  const headlineBn = String(req.body?.headline_bn || '').trim();
  const headlineEn = String(req.body?.headline_en || '').trim() || null;
  const ctaLabelBn = String(req.body?.cta_label_bn || 'বিস্তারিত দেখুন').trim();
  const ctaLabelEn = String(req.body?.cta_label_en || 'Learn More').trim();
  const targetUrl = String(req.body?.target_url || '/advertise').trim();
  const budgetBdt = Number(req.body?.budget_bdt || 0);
  const manualRevenueBdt = Number(req.body?.manual_revenue_bdt || budgetBdt);
  const isSponsored = req.body?.is_sponsored_content ? 1 : 0;
  const creatives = sanitizeAdCreatives(req.body?.creatives);
  const allowedAnimations = new Set(['fade_slide', 'ken_burns', 'pulse_glow', 'flip_cards']);
  const animationStyle = allowedAnimations.has(String(req.body?.animation_style))
    ? String(req.body.animation_style)
    : 'fade_slide';
  const slideIntervalMs = Math.min(20000, Math.max(1500, Number(req.body?.slide_interval_ms || 4500)));

  if (!title || !companyName || !headlineBn) {
    res.status(400).json({ error: 'Campaign title, company name, and headline are required' });
    return;
  }
  if (!targetUrl.startsWith('/') && !/^https?:\/\/.+/i.test(targetUrl)) {
    res.status(400).json({ error: 'Target URL must start with / or http(s)://' });
    return;
  }

  const nowIso = new Date().toISOString();
  let advertiser = db.prepare('SELECT id FROM advertisers WHERE LOWER(company_name) = ?').get(companyName.toLowerCase()) as
    | { id: string }
    | undefined;

  if (!advertiser) {
    const advId = `adv_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare('INSERT INTO advertisers (id, company_name, contact_email, created_at) VALUES (?, ?, ?, ?)').run(
      advId,
      companyName,
      String(req.body?.contact_email || 'contact@advertiser.example'),
      nowIso
    );
    advertiser = { id: advId };
  }

  const id = `ad_${crypto.randomBytes(5).toString('hex')}`;
  const bannerImageUrl = creatives[0]?.url || null;
  db.prepare(
    `INSERT INTO ad_campaigns (
      id, advertiser_id, title, placement_id, target_url, banner_image_url,
      creative_images_json, animation_style, slide_interval_ms,
      headline_bn, headline_en, cta_label_bn, cta_label_en,
      package_name, budget_bdt, cpm_bdt, start_date, end_date, is_active,
      manual_revenue_bdt, is_sponsored_content, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 150, ?, ?, 1, ?, ?, ?)`
  ).run(
    id,
    advertiser.id,
    title,
    placementId,
    targetUrl,
    bannerImageUrl,
    JSON.stringify(creatives),
    animationStyle,
    slideIntervalMs,
    headlineBn,
    headlineEn,
    ctaLabelBn,
    ctaLabelEn,
    String(req.body?.package_name || 'Direct Sponsorship'),
    budgetBdt,
    String(req.body?.start_date || nowIso.slice(0, 10)),
    String(req.body?.end_date || '2026-12-31'),
    manualRevenueBdt,
    isSponsored,
    nowIso
  );

  logAdminAudit(req.adminUser, 'ad_campaign_created', 'ad_campaign', id, `${title} (${creatives.length} creatives)`);
  res.status(201).json({ id });
});

app.put('/api/admin/ads/campaigns/:id', requireAdminAuth('ads:write'), (req, res) => {
  const existing = db.prepare('SELECT * FROM ad_campaigns WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }

  const title = String(req.body?.title || existing.title).trim();
  const placementId = String(req.body?.placement_id || existing.placement_id);
  const headlineBn = String(req.body?.headline_bn || existing.headline_bn).trim();
  const headlineEn = req.body?.headline_en !== undefined ? (String(req.body.headline_en).trim() || null) : existing.headline_en;
  const ctaLabelBn = String(req.body?.cta_label_bn || existing.cta_label_bn || 'বিস্তারিত দেখুন').trim();
  const ctaLabelEn = String(req.body?.cta_label_en || existing.cta_label_en || 'Learn More').trim();
  const targetUrl = String(req.body?.target_url || existing.target_url).trim();
  const budgetBdt = req.body?.budget_bdt !== undefined ? Number(req.body.budget_bdt) : Number(existing.budget_bdt);
  const isSponsored = req.body?.is_sponsored_content !== undefined ? (req.body.is_sponsored_content ? 1 : 0) : Number(existing.is_sponsored_content);
  const creatives = req.body?.creatives !== undefined ? sanitizeAdCreatives(req.body.creatives) : parseAdRow(existing).creatives;
  const allowedAnimations = new Set(['fade_slide', 'ken_burns', 'pulse_glow', 'flip_cards']);
  const animationStyle = allowedAnimations.has(String(req.body?.animation_style))
    ? String(req.body.animation_style)
    : String(existing.animation_style || 'fade_slide');
  const slideIntervalMs = Math.min(20000, Math.max(1500, Number(req.body?.slide_interval_ms || existing.slide_interval_ms || 4500)));

  if (!targetUrl.startsWith('/') && !/^https?:\/\/.+/i.test(targetUrl)) {
    res.status(400).json({ error: 'Target URL must start with / or http(s)://' });
    return;
  }

  db.prepare(
    `UPDATE ad_campaigns SET
      title = ?, placement_id = ?, target_url = ?, banner_image_url = ?,
      creative_images_json = ?, animation_style = ?, slide_interval_ms = ?,
      headline_bn = ?, headline_en = ?, cta_label_bn = ?, cta_label_en = ?,
      budget_bdt = ?, manual_revenue_bdt = ?, is_sponsored_content = ?
     WHERE id = ?`
  ).run(
    title,
    placementId,
    targetUrl,
    creatives[0]?.url || null,
    JSON.stringify(creatives),
    animationStyle,
    slideIntervalMs,
    headlineBn,
    headlineEn,
    ctaLabelBn,
    ctaLabelEn,
    budgetBdt,
    budgetBdt,
    isSponsored,
    req.params.id
  );

  logAdminAudit(req.adminUser, 'ad_campaign_updated', 'ad_campaign', req.params.id, `${title} (${creatives.length} creatives)`);
  res.json({ ok: true });
});

app.delete('/api/admin/ads/campaigns/:id', requireAdminAuth('ads:write'), (req, res) => {
  db.prepare('DELETE FROM ad_campaigns WHERE id = ?').run(req.params.id);
  logAdminAudit(req.adminUser, 'ad_campaign_deleted', 'ad_campaign', req.params.id);
  res.json({ ok: true });
});

app.patch('/api/admin/ads/campaigns/:id', requireAdminAuth('ads:write'), (req, res) => {
  const isActive = req.body?.is_active ? 1 : 0;
  db.prepare('UPDATE ad_campaigns SET is_active = ? WHERE id = ?').run(isActive, req.params.id);
  logAdminAudit(req.adminUser, 'ad_campaign_toggled', 'ad_campaign', req.params.id, `Active: ${isActive}`);
  res.json({ ok: true });
});

app.patch('/api/admin/ads/placements/:id', requireAdminAuth('ads:write'), (req, res) => {
  const isEnabled = req.body?.is_enabled ? 1 : 0;
  const networkProvider = String(req.body?.network_provider || 'direct');
  db.prepare('UPDATE ad_placements SET is_enabled = ?, network_provider = ? WHERE id = ?').run(
    isEnabled,
    networkProvider,
    req.params.id
  );
  res.json({ ok: true });
});

app.patch('/api/admin/ads/inquiries/:id', requireAdminAuth('ads:write'), (req, res) => {
  const allowed = new Set(['pending', 'approved', 'converted', 'archived']);
  const status = allowed.has(String(req.body?.status)) ? String(req.body.status) : 'approved';
  db.prepare('UPDATE ad_inquiries SET status = ? WHERE id = ?').run(status, req.params.id);
  logAdminAudit(req.adminUser, 'ad_inquiry_status', 'ad_inquiry', req.params.id, status);
  res.json({ ok: true });
});

// Admin Marketing & UTM Builder
app.get('/api/admin/marketing', requireAdminAuth('marketing:read'), (_req, res) => {
  const campaigns = db.prepare('SELECT * FROM marketing_campaigns ORDER BY created_at DESC').all();
  res.json({ campaigns });
});

app.post('/api/admin/marketing', requireAdminAuth('marketing:write'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const channel = String(req.body?.channel || 'Social').trim();
  const utmSource = String(req.body?.utm_source || '').trim();
  const utmMedium = String(req.body?.utm_medium || '').trim();
  const utmCampaign = String(req.body?.utm_campaign || '').trim();
  const targetPath = String(req.body?.target_path || '/').trim();
  const promoBannerText = req.body?.promo_banner_text ? String(req.body.promo_banner_text).trim() : null;

  if (!name || !utmSource || !utmCampaign) {
    res.status(400).json({ error: 'Name, utm_source, and utm_campaign are required' });
    return;
  }

  const id = `mkt_${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(
    `INSERT INTO marketing_campaigns (
      id, name, channel, utm_source, utm_medium, utm_campaign, target_path, promo_banner_text, is_active, visits, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
  ).run(id, name, channel, utmSource, utmMedium || 'campaign', utmCampaign, targetPath, promoBannerText, new Date().toISOString());

  logAdminAudit(req.adminUser, 'marketing_campaign_created', 'marketing', id, name);
  res.status(201).json({ id });
});

// Admin Users, Roles & Audit Logs (Super Admin strictly enforced)
app.get('/api/admin/users', requireSuperAdmin(), (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role_id, r.name as role_name, u.custom_permissions_json,
              u.two_factor_enabled, u.is_active, u.last_login_at, u.created_at
       FROM admin_users u
       JOIN admin_roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC`
    )
    .all();
  const logs = db.prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 80').all();
  res.json({ users, roles: RBAC_ROLES, logs });
});

app.post('/api/admin/users', requireSuperAdmin(), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.full_name || '').trim();
  const roleId = String(req.body?.role_id || 'news_editor');
  const password = String(req.body?.password || '');
  const twoFactorEnabled = req.body?.two_factor_enabled ? 1 : 0;
  const twoFactorSecret = twoFactorEnabled ? generateBase32Secret(20) : null;
  const customPerms = Array.isArray(req.body?.custom_permissions) ? req.body.custom_permissions.map(String) : [];

  if (!email || !fullName || password.length < 8) {
    res.status(400).json({ error: 'Valid email, full name, and password (min 8 chars) are required' });
    return;
  }

  const validRole = RBAC_ROLES.some((r) => r.id === roleId);
  if (!validRole) {
    res.status(400).json({ error: 'Invalid role selected' });
    return;
  }

  const existing = db.prepare('SELECT id FROM admin_users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An admin user with this email already exists' });
    return;
  }

  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const { hash, salt } = hashPassword(password);
  db.prepare(
    `INSERT INTO admin_users (
      id, email, full_name, role_id, custom_permissions_json, password_hash, password_salt,
      two_factor_enabled, two_factor_secret, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(id, email, fullName, roleId, JSON.stringify(customPerms), hash, salt, twoFactorEnabled, twoFactorSecret, new Date().toISOString());

  logAdminAudit(req.adminUser, 'staff_user_created', 'admin_user', id, `${email} (${roleId})`);
  res.status(201).json({
    id,
    twoFactorSetup: twoFactorSecret
      ? { secret: twoFactorSecret, otpauthUri: buildOtpAuthUri(email, 'NEXT NEWS BD', twoFactorSecret) }
      : null,
  });
});

app.patch('/api/admin/users/:id', requireSuperAdmin(), (req, res) => {
  const target = db.prepare('SELECT id, role_id, is_active FROM admin_users WHERE id = ?').get(req.params.id) as
    | { id: string; role_id: string; is_active: number }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : undefined;
  const roleId = req.body?.role_id ? String(req.body.role_id) : undefined;
  const fullName = req.body?.full_name ? String(req.body.full_name).trim() : undefined;
  const newPassword = req.body?.password ? String(req.body.password) : undefined;
  const customPerms = Array.isArray(req.body?.custom_permissions)
    ? req.body.custom_permissions.map(String)
    : undefined;

  // Prevent locking out the last active Super Admin
  if (target.role_id === 'super_admin' && ((isActive !== undefined && isActive === 0) || (roleId && roleId !== 'super_admin'))) {
    const activeSupers = (
      db.prepare("SELECT COUNT(*) as cnt FROM admin_users WHERE role_id = 'super_admin' AND is_active = 1").get() as {
        cnt: number;
      }
    ).cnt;
    if (activeSupers <= 1) {
      res.status(400).json({ error: 'Cannot deactivate or demote the last active Super Admin.' });
      return;
    }
  }

  if (isActive !== undefined) {
    db.prepare('UPDATE admin_users SET is_active = ? WHERE id = ?').run(isActive, req.params.id);
    if (!isActive) {
      db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE user_id = ?').run(req.params.id);
    }
  }
  if (roleId && RBAC_ROLES.some((r) => r.id === roleId)) {
    db.prepare('UPDATE admin_users SET role_id = ? WHERE id = ?').run(roleId, req.params.id);
  }
  if (fullName) {
    db.prepare('UPDATE admin_users SET full_name = ? WHERE id = ?').run(fullName, req.params.id);
  }
  if (customPerms !== undefined) {
    db.prepare('UPDATE admin_users SET custom_permissions_json = ? WHERE id = ?').run(JSON.stringify(customPerms), req.params.id);
  }
  if (newPassword && newPassword.length >= 8) {
    const { hash, salt } = hashPassword(newPassword);
    db.prepare('UPDATE admin_users SET password_hash = ?, password_salt = ? WHERE id = ?').run(hash, salt, req.params.id);
  }

  logAdminAudit(req.adminUser, 'staff_user_updated', 'admin_user', req.params.id);
  res.json({ ok: true });
});

app.delete('/api/admin/users/:id', requireSuperAdmin(), (req, res) => {
  const target = db.prepare('SELECT id, role_id, email FROM admin_users WHERE id = ?').get(req.params.id) as
    | { id: string; role_id: string; email: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (target.role_id === 'super_admin') {
    res.status(400).json({ error: 'Super Admin accounts cannot be deleted.' });
    return;
  }
  db.prepare('DELETE FROM admin_users WHERE id = ?').run(req.params.id);
  logAdminAudit(req.adminUser, 'staff_user_deleted', 'admin_user', req.params.id, target.email);
  res.json({ ok: true });
});

// Admin Website Settings & Corrections Queue
app.get('/api/admin/settings', requireAdminAuth('settings:read'), (_req, res) => {
  const settings = db.prepare('SELECT key, value, updated_at FROM site_settings').all();
  const corrections = db.prepare('SELECT * FROM corrections_requests ORDER BY created_at DESC LIMIT 50').all();
  res.json({ settings, corrections });
});

app.put('/api/admin/settings', requireSuperAdmin(), (req, res) => {
  const entries = req.body?.settings as Record<string, string> | undefined;
  if (!entries || typeof entries !== 'object') {
    res.status(400).json({ error: 'Invalid settings payload' });
    return;
  }
  const nowIso = new Date().toISOString();
  const stmt = db.prepare(
    'INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  for (const [k, v] of Object.entries(entries)) {
    stmt.run(k, String(v), nowIso);
  }
  logAdminAudit(req.adminUser, 'site_settings_updated', 'site_settings', 'bulk', `Updated ${Object.keys(entries).length} keys`);
  res.json({ ok: true });
});

app.patch('/api/admin/corrections/:id', requireAdminAuth('news:approve'), (req, res) => {
  const status = String(req.body?.status || 'resolved');
  const note = String(req.body?.resolution_note || '');
  db.prepare('UPDATE corrections_requests SET status = ?, resolution_note = ? WHERE id = ?').run(
    status,
    note,
    req.params.id
  );
  logAdminAudit(req.adminUser, 'correction_updated', 'correction', req.params.id, status);
  res.json({ ok: true });
});

// Start background RSS collection worker
startBackgroundNewsWorker();

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  // Every page response gets per-route SEO tags and crawlable HTML injected
  // into index.html (see src/server/seo.ts).
  const sendPage = (req: express.Request, res: express.Response, template: string) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const redirect = findRedirect(req.path);
    if (redirect) {
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      res.redirect(redirect.status_code, redirect.to_url.includes('?') ? redirect.to_url : redirect.to_url + qs);
      return;
    }
    const base = getSiteUrl(req);
    const seo = buildSeoForPath(base, req.path);
    if (seo.status === 404) {
      try {
        recordNotFound(req.path, req.get('referer'), req.get('user-agent'));
      } catch {
        // never block a page on logging
      }
    }
    res
      .status(seo.status)
      .set('Content-Type', 'text/html; charset=utf-8')
      .set('Cache-Control', 'public, max-age=60')
      .send(injectSeo(template, seo, base));
  };

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const raw = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const template = await vite.transformIndexHtml(req.originalUrl, raw);
        sendPage(req, res, template);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const template = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
    app.use(express.static(distPath, { index: false, maxAge: '7d' }));
    app.get('*', (req, res) => sendPage(req, res, template));
  }

  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`NEXT NEWS BD server running on http://0.0.0.0:${port}`);
  });
  startIndexNowWorker();

  const shutdown = () => {
    httpServer.close(() => {
      try {
        db.close();
      } catch {
        // ignore
      }
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
