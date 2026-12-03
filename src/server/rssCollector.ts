import crypto from 'crypto';
import net from 'net';
import Parser from 'rss-parser';
import {
  extractImageFromRssItem,
  extractOgImageFromHtml,
  type ExtractedImageInfo,
  type RssItemLike,
} from '../shared/imageExtractor';
import {
  computeHeadlineSimilarity,
  detectExplicitDistrict,
  evaluateEditorialGate,
} from '../shared/newsIntelligence';
import { inferTechEduSubtopic } from '../shared/platformHelpers';
import { db } from './db';

const rssParser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail', { keepArray: true }],
      ['content:encoded', 'contentEncoded'],
      ['media:description', 'mediaDescription'],
    ],
  },
});

/**
 * Validates outbound feed/article/image URLs against SSRF (blocks non-HTTP(S),
 * loopback, link-local metadata, and private RFC1918 IP addresses).
 */
export function validateSafeFeedUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP/HTTPS publisher URLs are permitted');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or loopback feed hosts are blocked');
  }

  if (net.isIPv4(host)) {
    const parts = host.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 169 && parts[1] === 254)
    ) {
      throw new Error('Private IPv4 ranges are blocked');
    }
  }
  return parsed;
}

async function fetchWithTimeout(url: string, timeoutMs = 8000, accept = '*/*'): Promise<Response> {
  const safe = validateSafeFeedUrl(url);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(safe.toString(), {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NextNewsBD-Aggregator/1.0)',
        Accept: accept,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAuthorizedOgImage(articleUrl: string, publisherNameBn: string): Promise<ExtractedImageInfo | null> {
  try {
    const res = await fetchWithTimeout(articleUrl, 3500, 'text/html,application/xhtml+xml');
    if (!res.ok) return null;
    const html = await res.text();
    const extracted = extractOgImageFromHtml(html, articleUrl, publisherNameBn);
    return extracted.imageUrl ? extracted : null;
  } catch {
    return null;
  }
}

function extractRssText(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.map(extractRssText).filter(Boolean).join(' ').trim();
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj._ === 'string') return obj._.trim();
    if (obj.a) return extractRssText(obj.a);
    for (const key of Object.keys(obj)) {
      if (key === '$') continue;
      const nested = extractRssText(obj[key]);
      if (nested) return nested;
    }
  }
  return '';
}

function inferCategoryFromText(text: string, linkUrl: string, defaultCategory: string): string {
  const lowerUrl = linkUrl.toLowerCase();
  const lowerText = text.toLowerCase();

  // 1. Prioritize explicit URL section paths first
  if (/\/(sport|sports|cricket|football)\b/.test(lowerUrl)) return 'sports';
  if (/\/(business|economy|stock-market|finance|banking)\b/.test(lowerUrl)) return 'economy';
  if (/\/(tech|technology|tech-startup|science-tech|ict)\b/.test(lowerUrl)) return 'technology';
  if (/\/(entertainment|showbiz|culture|arts|lifestyle)\b/.test(lowerUrl)) return 'entertainment';
  if (/\/(education|campus|youth)\b/.test(lowerUrl)) return 'education';
  if (/\/health\b/.test(lowerUrl)) return 'health';
  if (/\/politics\b/.test(lowerUrl)) return 'politics';
  if (/\/(world|international|global)\b/.test(lowerUrl)) return 'international';
  if (/\/(crime|laws-rights)\b/.test(lowerUrl)) return 'crime';
  if (/\/(opinion|editorial|views)\b/.test(lowerUrl)) return 'opinion';
  if (/\/(country|district|districts|bangladesh)\b/.test(lowerUrl)) return 'bangladesh';

  // 2. Match Bengali keywords or whole-word ASCII English tokens (\b)
  if (/ক্রিকেট|ফুটবল|খেলা|টাইগার|ম্যাচ|টুর্নামেন্ট|\b(cricket|football|sports?|bcb|fifa|odi|test match)\b/i.test(lowerText)) {
    return 'sports';
  }
  if (/অর্থনীতি|ব্যাংক|রপ্তানি|শেয়ার|বাণিজ্য|বাজেট|মূল্যস্ফীতি|\b(dollar|economy|economic|bank|banking|trade|rmg|remittance|market|insurance)\b/i.test(lowerText)) {
    return 'economy';
  }
  if (/প্রযুক্তি|কৃত্রিম বুদ্ধিমত্তা|সফটওয়্যার|ইন্টারনেট|টেলিকম|সাইবার|\b(tech|technology|startup|ai|software|cyber|digital|smartphone)\b/i.test(lowerText)) {
    return 'technology';
  }
  if (/বিনোদন|সিনেমা|নাটক|সংগীত|চলচ্চিত্র|অভিনেতা|অভিনেত্রী|\b(entertainment|film|cinema|music|showbiz|actor|actress)\b/i.test(lowerText)) {
    return 'entertainment';
  }
  if (/শিক্ষা|বিশ্ববিদ্যালয়|পরীক্ষা|স্কুল|কলেজ|ভর্তি|বৃত্তি|\b(education|university|exam|hsc|ssc|campus|student)\b/i.test(lowerText)) {
    return 'education';
  }
  if (/স্বাস্থ্য|হাসপাতাল|ডেঙ্গু|চিকিৎসা|ওষুধ|রোগ|টিকা|\b(health|hospital|medical|clinic|doctor|disease)\b/i.test(lowerText)) {
    return 'health';
  }
  if (/রাজনীতি|সংসদ|নির্বাচন|সরকার|মন্ত্রণালয়|বিএনপি|জামায়াত|আওয়ামী|\b(politics|political|parliament|election|minister|cabinet)\b/i.test(lowerText)) {
    return 'politics';
  }
  if (/আন্তর্জাতিক|যুক্তরাষ্ট্র|চীন|ভারত|পাকিস্তান|জাতিসংঘ|ইসরায়েল|ইউক্রেন|\b(international|global|world|gaza|ukraine|trump|washington|beijing|delhi)\b/i.test(lowerText)) {
    return 'international';
  }
  if (/পুলিশ|গ্রেপ্তার|মামলা|র‍্যাব|নিরাপত্তা|অপরাধ|দুর্নীতি|\b(police|crime|arrest|court|fraud|murder|killed)\b/i.test(lowerText)) {
    return 'crime';
  }
  if (/মতামত|বিশ্লেষণ|সম্পাদকীয়|কলাম|\b(opinion|editorial|analysis|column)\b/i.test(lowerText)) {
    return 'opinion';
  }
  return defaultCategory || 'bangladesh';
}

function makeSlug(title: string, idSuffix: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `${ascii || 'news'}-${idSuffix}`;
}

export interface CollectionRunSummary {
  publisherId: string;
  publisherName: string;
  status: 'ok' | 'error';
  fetched: number;
  inserted: number;
  updated: number;
  imagesAttached: number;
  queuedForReview: number;
  message: string;
}

export async function collectFromPublisher(publisherId: string): Promise<CollectionRunSummary> {
  const pub = db
    .prepare('SELECT * FROM publishers WHERE id = ?')
    .get(publisherId) as
    | {
        id: string;
        name: string;
        name_bn: string;
        feed_url: string;
        language: string;
        categories_json: string;
        license_mode: string;
        image_permission: string;
        is_active: number;
        retry_count: number;
      }
    | undefined;

  if (!pub) {
    throw new Error('Publisher not found');
  }

  const nowIso = new Date().toISOString();

  try {
    let response = await fetchWithTimeout(
      pub.feed_url,
      8000,
      'application/rss+xml, application/atom+xml, application/xml, text/xml'
    );

    // Single automatic retry for transient 5xx responses
    if (response.status >= 500) {
      await new Promise((r) => setTimeout(r, 600));
      response = await fetchWithTimeout(
        pub.feed_url,
        8000,
        'application/rss+xml, application/atom+xml, application/xml, text/xml'
      );
    }

    if (response.status === 401 || response.status === 403) {
      const msg = `HTTP ${response.status} — Feed requires partner authorization or header allowlist`;
      db.prepare(
        `UPDATE publishers
         SET connection_health = 'requires_reauth', requires_reauth = 1, last_fetched_at = ?, last_error = ?, retry_count = retry_count + 1
         WHERE id = ?`
      ).run(nowIso, msg, pub.id);
      db.prepare(
        'INSERT INTO publisher_logs (publisher_id, status, items_fetched, items_inserted, message, created_at) VALUES (?, ?, 0, 0, ?, ?)'
      ).run(pub.id, 'error', msg, nowIso);
      return {
        publisherId: pub.id,
        publisherName: pub.name_bn,
        status: 'error',
        fetched: 0,
        inserted: 0,
        updated: 0,
        imagesAttached: 0,
        queuedForReview: 0,
        message: msg,
      };
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching feed`);
    }

    const xml = await response.text();
    const feed = await rssParser.parseString(xml);
    // Collect all available eligible items (cap at 60 per poll cycle to keep memory & DB bounded)
    const items = (feed.items || []).slice(0, 60);

    let defaultCat = 'bangladesh';
    try {
      const cats = JSON.parse(pub.categories_json || '[]');
      if (Array.isArray(cats) && cats.length > 0) defaultCat = cats[0];
    } catch {
      defaultCat = 'bangladesh';
    }

    const recentArticles = db
      .prepare('SELECT id, title, cluster_id, category_id FROM articles ORDER BY published_at DESC LIMIT 120')
      .all() as Array<{ id: string; title: string; cluster_id: string | null; category_id: string }>;

    let inserted = 0;
    let updated = 0;
    let imagesAttached = 0;
    let queuedForReview = 0;
    let ogFetchBudget = 16;

    for (const rawItem of items) {
      const item = rawItem as typeof rawItem & RssItemLike;
      const title = extractRssText(item.title);
      const link = extractRssText(item.link);
      if (!title || !link) continue;

      const rawSnippet = extractRssText(item.contentSnippet || item.summary || item.content)
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 340);

      const pubDate = item.isoDate || item.pubDate;
      let parsedPub = nowIso;
      if (pubDate) {
        const dt = new Date(pubDate);
        if (!Number.isNaN(dt.getTime())) {
          parsedPub = dt.getTime() > Date.now() + 5 * 60 * 1000 ? nowIso : dt.toISOString();
        }
      }

      // Extract original publisher photo directly from RSS item
      let imageInfo = extractImageFromRssItem(item, pub.name_bn);

      // Check existing article for deduplication + image/title backfill
      const existing = db
        .prepare('SELECT id, title, ai_summary, image_url FROM articles WHERE original_url = ? OR (publisher_id = ? AND title = ?)')
        .get(link, pub.id, title) as
        | { id: string; title: string; ai_summary: string | null; image_url: string | null }
        | undefined;

      if (existing) {
        if (existing.title !== title) {
          db.prepare(
            'INSERT INTO article_versions (article_id, previous_title, previous_summary, change_note, recorded_at) VALUES (?, ?, ?, ?, ?)'
          ).run(existing.id, existing.title, existing.ai_summary, 'Publisher updated headline in feed', nowIso);
          db.prepare('UPDATE articles SET title = ?, updated_at = ? WHERE id = ?').run(title, nowIso, existing.id);
          updated++;
        }
        // Backfill original image if an earlier collection missed it
        if (!existing.image_url) {
          if (!imageInfo.imageUrl && pub.image_permission === 'og_permitted' && ogFetchBudget > 0) {
            ogFetchBudget--;
            const og = await fetchAuthorizedOgImage(link, pub.name_bn);
            if (og) imageInfo = og;
          }
          if (imageInfo.imageUrl) {
            db.prepare(
              'UPDATE articles SET image_url = ?, image_credit = ?, image_source_type = ?, image_caption = ?, image_checked_at = ?, image_broken = 0 WHERE id = ?'
            ).run(
              imageInfo.imageUrl,
              imageInfo.imageCredit,
              imageInfo.imageSourceType,
              imageInfo.imageCaption,
              nowIso,
              existing.id
            );
            imagesAttached++;
          }
        }
        continue;
      }

      // For brand-new articles without inline RSS image, fetch authorized og:image within per-run budget
      if (!imageInfo.imageUrl && pub.image_permission === 'og_permitted' && ogFetchBudget > 0) {
        ogFetchBudget--;
        const og = await fetchAuthorizedOgImage(link, pub.name_bn);
        if (og) imageInfo = og;
      }

      if (imageInfo.imageUrl) {
        imagesAttached++;
      }

      const categoryId = inferCategoryFromText(`${title} ${rawSnippet}`, link, defaultCat);
      const subtopic = inferTechEduSubtopic(categoryId, title, rawSnippet, link);
      const geo = detectExplicitDistrict(`${title} ${rawSnippet}`);
      const gate = evaluateEditorialGate({
        title,
        summary: rawSnippet,
        categoryId,
        isBreaking: false,
      });

      // Duplicate / same-event cluster detection
      let clusterId: string | null = null;
      for (const candidate of recentArticles) {
        if (computeHeadlineSimilarity(title, candidate.title) >= 0.42) {
          if (candidate.cluster_id) {
            clusterId = candidate.cluster_id;
          } else {
            clusterId = `cluster_${crypto.randomBytes(4).toString('hex')}`;
            db.prepare(
              'INSERT INTO story_clusters (id, topic_title_bn, category_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
            ).run(clusterId, candidate.title, candidate.category_id, nowIso, nowIso);
            db.prepare('UPDATE articles SET cluster_id = ? WHERE id = ?').run(clusterId, candidate.id);
          }
          break;
        }
      }

      const id = `art_${crypto.randomBytes(6).toString('hex')}`;
      const slug = makeSlug(title, id.slice(-6));
      const status = gate.requiresHumanReview ? 'editorial_review' : 'published';
      if (gate.requiresHumanReview) queuedForReview++;

      // Respect publisher copyright: store only brief metadata snippet/summary, never full unlicensed article
      const permittedSummary =
        pub.license_mode === 'headline_link'
          ? `${pub.name_bn} প্রকাশিত প্রতিবেদন — বিস্তারিত পড়তে মূল সংবাদ লিংকে যান।`
          : rawSnippet || `${pub.name_bn} থেকে সংগৃহীত সংবাদ সারসংক্ষেপ।`;

      db.prepare(
        `INSERT INTO articles (
          id, slug, title, ai_summary, key_facts_json, entities_json,
          publisher_id, publisher_name, original_url,
          image_url, image_credit, image_source_type, image_caption, image_checked_at, image_broken,
          language, category_id, subtopic, division_id, district_id, cluster_id,
          event_date, published_at, updated_at, is_breaking, breaking_priority,
          is_featured, verification_status, confidence_score, review_reasons_json,
          status, reading_time_minutes, ai_labelled, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, 2, 0, ?)`
      ).run(
        id,
        slug,
        title,
        permittedSummary,
        JSON.stringify([]),
        JSON.stringify([]),
        pub.id,
        pub.name_bn,
        link,
        imageInfo.imageUrl,
        imageInfo.imageCredit,
        imageInfo.imageSourceType,
        imageInfo.imageCaption,
        imageInfo.imageUrl ? nowIso : null,
        pub.language,
        categoryId,
        subtopic,
        geo.divisionId,
        geo.districtId,
        clusterId,
        parsedPub,
        parsedPub,
        nowIso,
        clusterId ? 'multi_source' : 'attributed',
        clusterId ? 0.85 : 0.72,
        JSON.stringify(gate.reasons),
        status,
        nowIso
      );

      if (status === 'published') {
        recentArticles.unshift({ id, title, cluster_id: clusterId, category_id: categoryId });
      }
      inserted++;
    }

    db.prepare(
      `UPDATE publishers
       SET connection_health = 'healthy', requires_reauth = 0, last_fetched_at = ?, last_success_at = ?,
           last_error = NULL, retry_count = 0, total_collected = total_collected + ?
       WHERE id = ?`
    ).run(nowIso, nowIso, inserted, pub.id);

    const msg = `Collected ${items.length} items (${inserted} new, ${updated} updated, ${imagesAttached} original images, ${queuedForReview} queued)`;
    db.prepare(
      'INSERT INTO publisher_logs (publisher_id, status, items_fetched, items_inserted, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(pub.id, 'success', items.length, inserted, msg, nowIso);

    return {
      publisherId: pub.id,
      publisherName: pub.name_bn,
      status: 'ok',
      fetched: items.length,
      inserted,
      updated,
      imagesAttached,
      queuedForReview,
      message: msg,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Feed fetch failed';
    db.prepare(
      `UPDATE publishers SET connection_health = 'degraded', last_fetched_at = ?, last_error = ?, retry_count = retry_count + 1 WHERE id = ?`
    ).run(nowIso, errMsg, pub.id);

    db.prepare(
      'INSERT INTO publisher_logs (publisher_id, status, items_fetched, items_inserted, message, created_at) VALUES (?, ?, 0, 0, ?, ?)'
    ).run(pub.id, 'error', errMsg, nowIso);

    return {
      publisherId: pub.id,
      publisherName: pub.name_bn,
      status: 'error',
      fetched: 0,
      inserted: 0,
      updated: 0,
      imagesAttached: 0,
      queuedForReview: 0,
      message: errMsg,
    };
  }
}

let isBulkCollecting = false;
let workerStartedAt: string | null = null;
let lastWorkerHeartbeatAt: string | null = null;
let lastBulkSyncAt: string | null = null;

export function getWorkerStatusSnapshot() {
  return {
    isBulkCollecting,
    startedAt: workerStartedAt,
    lastHeartbeatAt: lastWorkerHeartbeatAt,
    lastBulkSyncAt,
  };
}

export async function collectAllActivePublishers(triggerType: 'auto' | 'manual' | 'startup' = 'manual'): Promise<CollectionRunSummary[]> {
  if (isBulkCollecting) return [];
  isBulkCollecting = true;
  const startedMs = Date.now();
  try {
    const activePubs = db
      .prepare('SELECT id FROM publishers WHERE is_active = 1 ORDER BY is_priority DESC, logo_display_order ASC')
      .all() as Array<{ id: string }>;

    const results: CollectionRunSummary[] = [];
    // Run in batches of 4 concurrently so collection finishes quickly without saturating network
    for (let i = 0; i < activePubs.length; i += 4) {
      const batch = activePubs.slice(i, i + 4);
      const batchResults = await Promise.all(batch.map((p) => collectFromPublisher(p.id)));
      results.push(...batchResults);
    }

    const insertedTotal = results.reduce((sum, r) => sum + r.inserted, 0);
    const errorsCount = results.filter((r) => r.status === 'error').length;
    const durationMs = Date.now() - startedMs;
    const nowIso = new Date().toISOString();
    lastBulkSyncAt = nowIso;
    lastWorkerHeartbeatAt = nowIso;

    db.prepare(
      `INSERT INTO rss_job_history (trigger_type, publishers_checked, items_inserted, errors_count, duration_ms, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      triggerType,
      results.length,
      insertedTotal,
      errorsCount,
      durationMs,
      `Checked ${results.length} active feeds (${insertedTotal} new, ${errorsCount} errors) in ${Math.round(durationMs / 1000)}s`,
      nowIso
    );

    return results;
  } finally {
    isBulkCollecting = false;
  }
}

export async function checkBrokenArticleImages(limit = 30): Promise<{ checked: number; broken: number; healthy: number }> {
  const rows = db
    .prepare(
      `SELECT id, image_url FROM articles
       WHERE status = 'published' AND image_url IS NOT NULL AND image_broken = 0
       ORDER BY COALESCE(image_checked_at, '') ASC, published_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{ id: string; image_url: string }>;

  let broken = 0;
  let healthy = 0;
  const nowIso = new Date().toISOString();

  await Promise.all(
    rows.map(async (row) => {
      try {
        validateSafeFeedUrl(row.image_url);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        try {
          const res = await fetch(row.image_url, {
            method: 'HEAD',
            signal: ctrl.signal,
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NextNewsBD-ImageCheck/1.0)' },
          });
          if (res.status === 404 || res.status === 410 || res.status >= 500) {
            db.prepare('UPDATE articles SET image_broken = 1, image_checked_at = ? WHERE id = ?').run(nowIso, row.id);
            broken++;
          } else {
            db.prepare('UPDATE articles SET image_broken = 0, image_checked_at = ? WHERE id = ?').run(nowIso, row.id);
            healthy++;
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        db.prepare('UPDATE articles SET image_checked_at = ? WHERE id = ?').run(nowIso, row.id);
      }
    })
  );

  return { checked: rows.length, broken, healthy };
}

let schedulerTimer: NodeJS.Timeout | null = null;

function reclassifyExistingCategories(): void {
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.ai_summary, a.original_url, a.category_id, a.subtopic, p.categories_json
       FROM articles a
       JOIN publishers p ON p.id = a.publisher_id
       WHERE a.category_id IN ('technology', 'education')`
    )
    .all() as Array<{
    id: string;
    title: string;
    ai_summary: string | null;
    original_url: string;
    category_id: string;
    subtopic: string | null;
    categories_json: string;
  }>;

  const updateCatStmt = db.prepare('UPDATE articles SET category_id = ?, subtopic = ? WHERE id = ?');
  const updateSubStmt = db.prepare('UPDATE articles SET subtopic = ? WHERE id = ?');
  for (const row of rows) {
    let defaultCat = 'bangladesh';
    try {
      const cats = JSON.parse(row.categories_json || '[]');
      if (Array.isArray(cats) && cats.length > 0) defaultCat = cats[0];
    } catch {
      defaultCat = 'bangladesh';
    }
    const nextCat =
      row.category_id === 'technology'
        ? inferCategoryFromText(`${row.title} ${row.ai_summary || ''}`, row.original_url, defaultCat)
        : row.category_id;
    const nextSub = inferTechEduSubtopic(nextCat, row.title, row.ai_summary || '', row.original_url);
    if (nextCat !== row.category_id) {
      updateCatStmt.run(nextCat, nextSub, row.id);
    } else if (!row.subtopic && nextSub) {
      updateSubStmt.run(nextSub, row.id);
    }
  }
}

export function startBackgroundNewsWorker(): void {
  if (schedulerTimer) return;
  workerStartedAt = new Date().toISOString();
  lastWorkerHeartbeatAt = workerStartedAt;

  // Fix any previously misclassified categories and trigger initial background sync 2s after startup
  setTimeout(() => {
    try {
      reclassifyExistingCategories();
    } catch {
      // ignore migration hiccup
    }
    void collectAllActivePublishers('startup');
  }, 2000);

  // Check every 60 seconds which active publishers are due based on their poll_interval_minutes
  schedulerTimer = setInterval(async () => {
    lastWorkerHeartbeatAt = new Date().toISOString();
    try {
      const overrideRow = db
        .prepare("SELECT value FROM site_settings WHERE key = 'rss_global_interval_override'")
        .get() as { value: string } | undefined;
      const globalOverrideMin = Number(overrideRow?.value || 0);

      const activePubs = db
        .prepare('SELECT id, poll_interval_minutes, last_fetched_at FROM publishers WHERE is_active = 1 ORDER BY is_priority DESC')
        .all() as Array<{ id: string; poll_interval_minutes: number; last_fetched_at: string | null }>;

      const now = Date.now();
      let checked = 0;
      let inserted = 0;
      let errors = 0;
      const cycleStart = Date.now();

      for (const pub of activePubs) {
        const lastMs = pub.last_fetched_at ? new Date(pub.last_fetched_at).getTime() : 0;
        const effectiveMin = globalOverrideMin > 0 ? globalOverrideMin : pub.poll_interval_minutes;
        const intervalMs = Math.max(1, effectiveMin) * 60 * 1000;
        if (now - lastMs >= intervalMs) {
          checked++;
          const res = await collectFromPublisher(pub.id);
          inserted += res.inserted;
          if (res.status === 'error') errors++;
        }
      }

      if (checked > 0) {
        db.prepare(
          `INSERT INTO rss_job_history (trigger_type, publishers_checked, items_inserted, errors_count, duration_ms, summary, created_at)
           VALUES ('scheduled', ?, ?, ?, ?, ?, ?)`
        ).run(
          checked,
          inserted,
          errors,
          Date.now() - cycleStart,
          `Scheduled check: ${checked} feeds (${inserted} new, ${errors} errors)`,
          new Date().toISOString()
        );
      }
    } catch (err) {
      db.prepare('INSERT INTO system_logs (level, module, message, created_at) VALUES (?, ?, ?, ?)').run(
        'error',
        'rss_worker',
        err instanceof Error ? err.message : 'Worker cycle error',
        new Date().toISOString()
      );
    }
  }, 60 * 1000);
}
