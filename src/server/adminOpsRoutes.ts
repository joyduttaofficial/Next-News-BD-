import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import { analyzeArticleWithAi } from './aiEngine';
import { getAdminByToken, logAdminAudit, requireAdminAuth, requireSuperAdmin } from './auth';
import { db } from './db';
import {
  createVerifiedBackup,
  getRealSystemHealth,
  resolveBackupFilePath,
  verifySqliteFileIntegrity,
} from './maintenanceAndBackup';
import { getWorkerStatusSnapshot } from './rssCollector';
import { buildOtpAuthUri, generateBase32Secret } from './totp';
import {
  computeAiPipelineStats,
  computeCategoryDistribution,
  computePendingActionCounts,
} from '../shared/adminMetrics';
import { escapeCsvCell, getDhakaDateString } from '../shared/platformHelpers';

export function verifyImageMagicBytes(buf: Buffer, mimeType: string): { valid: boolean; ext: string } {
  const mime = mimeType.toLowerCase();
  if (mime === 'image/png' && buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { valid: true, ext: 'png' };
  }
  if ((mime === 'image/jpeg' || mime === 'image/jpg') && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, ext: 'jpg' };
  }
  if (mime === 'image/gif' && buf.length >= 4 && buf.subarray(0, 3).toString('ascii') === 'GIF') {
    return { valid: true, ext: 'gif' };
  }
  if (
    mime === 'image/webp' &&
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, ext: 'webp' };
  }
  if (mime === 'image/avif' && buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { valid: true, ext: 'avif' };
  }
  return { valid: false, ext: '' };
}

function sanitizeSafeUrl(raw: unknown, allowRelative = true): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (allowRelative && (trimmed.startsWith('/api/media/') || trimmed.startsWith('/ad-uploads/') || trimmed.startsWith('/logos/'))) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function requireAnyPermission(perms: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const admin = getAdminByToken(match[1].trim());
    if (!admin) {
      res.status(401).json({ error: 'Session invalid or expired' });
      return;
    }
    const allowed =
      admin.permissions.includes('*') || perms.some((p) => admin.permissions.includes(p));
    if (!allowed) {
      res.status(403).json({ error: `Permission denied: requires one of ${perms.join(', ')}` });
      return;
    }
    req.adminUser = admin;
    next();
  };
}

function resolveDhakaDateRange(preset: string, fromParam: string, toParam: string): { startIso: string; endIso: string; label: string } {
  const todayDhaka = getDhakaDateString();
  const dhakaDayStartUtc = (ymd: string) => new Date(`${ymd}T00:00:00+06:00`);
  const dhakaDayEndUtc = (ymd: string) => new Date(`${ymd}T23:59:59.999+06:00`);

  if (preset === 'yesterday') {
    const d = dhakaDayStartUtc(todayDhaka);
    d.setUTCDate(d.getUTCDate() - 1);
    const ymd = getDhakaDateString(new Date(d.getTime() + 6 * 3600 * 1000));
    return {
      startIso: dhakaDayStartUtc(ymd).toISOString(),
      endIso: dhakaDayEndUtc(ymd).toISOString(),
      label: `Yesterday (${ymd} Asia/Dhaka)`,
    };
  }

  if (preset === 'weekly') {
    const end = dhakaDayEndUtc(todayDhaka);
    const start = dhakaDayStartUtc(todayDhaka);
    start.setUTCDate(start.getUTCDate() - 6);
    return { startIso: start.toISOString(), endIso: end.toISOString(), label: 'Last 7 Days (Asia/Dhaka)' };
  }

  if (preset === 'monthly') {
    const end = dhakaDayEndUtc(todayDhaka);
    const start = dhakaDayStartUtc(todayDhaka);
    start.setUTCDate(start.getUTCDate() - 29);
    return { startIso: start.toISOString(), endIso: end.toISOString(), label: 'Last 30 Days (Asia/Dhaka)' };
  }

  if (preset === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(fromParam) && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    const start = dhakaDayStartUtc(fromParam);
    const end = dhakaDayEndUtc(toParam);
    return { startIso: start.toISOString(), endIso: end.toISOString(), label: `${fromParam} to ${toParam}` };
  }

  return {
    startIso: dhakaDayStartUtc(todayDhaka).toISOString(),
    endIso: dhakaDayEndUtc(todayDhaka).toISOString(),
    label: `Today (${todayDhaka} Asia/Dhaka)`,
  };
}

export function buildAdminOpsRouter(recent5xxGetter: () => number): express.Router {
  const router = express.Router();

  // ============================
  // CENTRALIZED MEDIA LIBRARY
  // ============================
  router.get('/media', requireAnyPermission(['media:read', 'ads:read', 'about:write', 'publishers:read']), (req, res) => {
    const category = String(req.query.category || '').trim();
    const rows = (
      category
        ? db
            .prepare(
              `SELECT id, filename, mime_type, byte_size, width, height, category, alt_text, attribution, license_info, crop_position, created_at
               FROM media_assets WHERE category = ? ORDER BY created_at DESC LIMIT 120`
            )
            .all(category)
        : db
            .prepare(
              `SELECT id, filename, mime_type, byte_size, width, height, category, alt_text, attribution, license_info, crop_position, created_at
               FROM media_assets ORDER BY created_at DESC LIMIT 120`
            )
            .all()
    ) as Array<Record<string, unknown>>;

    res.json({
      assets: rows.map((r) => ({
        ...r,
        url: `/api/media/${r.id}`,
      })),
    });
  });

  router.post('/media', requireAnyPermission(['media:write', 'ads:write', 'about:write', 'publishers:write']), (req, res) => {
    const mimeType = String(req.body?.mimeType || '').trim().toLowerCase();
    const rawBase64 = String(req.body?.dataBase64 || '').trim();
    const filename = String(req.body?.filename || 'upload-image').trim().slice(0, 120);
    const category = String(req.body?.category || 'general').trim().slice(0, 40);
    const altText = String(req.body?.alt_text || '').trim().slice(0, 200);
    const attribution = String(req.body?.attribution || '').trim().slice(0, 200);
    const licenseInfo = String(req.body?.license_info || '').trim().slice(0, 200);
    const cropPosition = String(req.body?.crop_position || '50% 50%').trim().slice(0, 40);
    const width = Math.min(6000, Math.max(0, Math.round(Number(req.body?.width || 0))));
    const height = Math.min(6000, Math.max(0, Math.round(Number(req.body?.height || 0))));

    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/avif']);
    if (!allowedMimes.has(mimeType)) {
      res.status(400).json({ error: 'Only PNG, JPG/JPEG, WEBP, GIF, and AVIF images are allowed.' });
      return;
    }

    const stripped = rawBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (!stripped) {
      res.status(400).json({ error: 'Image payload missing' });
      return;
    }

    const buffer = Buffer.from(stripped, 'base64');
    if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be between 1 byte and 4 MB.' });
      return;
    }

    const magic = verifyImageMagicBytes(buffer, mimeType);
    if (!magic.valid) {
      res.status(400).json({ error: 'Uploaded file signature does not match declared image format.' });
      return;
    }

    const id = `med_${crypto.randomBytes(8).toString('hex')}`;
    const safeFilename = `${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}.${magic.ext}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO media_assets (
        id, filename, mime_type, byte_size, width, height, category,
        alt_text, attribution, license_info, crop_position, data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, safeFilename, mimeType, buffer.length, width, height, category, altText, attribution, licenseInfo, cropPosition, buffer, nowIso);

    logAdminAudit(req.adminUser, 'media_uploaded', 'media_asset', id, `${category} (${safeFilename}, ${buffer.length} bytes)`);

    res.status(201).json({
      id,
      filename: safeFilename,
      mime_type: mimeType,
      byte_size: buffer.length,
      width,
      height,
      category,
      alt_text: altText,
      attribution,
      license_info: licenseInfo,
      crop_position: cropPosition,
      url: `/api/media/${id}`,
      created_at: nowIso,
    });
  });

  router.delete('/media/:id', requireAnyPermission(['media:write']), (req, res) => {
    db.prepare('DELETE FROM media_assets WHERE id = ?').run(req.params.id);
    logAdminAudit(req.adminUser, 'media_deleted', 'media_asset', req.params.id);
    res.json({ ok: true });
  });

  // ============================
  // ABOUT US & FOUNDER PROFILE
  // ============================
  router.get('/about', requireAnyPermission(['about:write', 'settings:read']), (_req, res) => {
    const foundersRaw = db.prepare('SELECT * FROM founder_profiles ORDER BY display_order ASC').all() as Array<
      Record<string, unknown>
    >;
    const founders = foundersRaw.map((f) => {
      let social = {};
      try {
        social = JSON.parse(String(f.social_links_json || '{}'));
      } catch {
        social = {};
      }
      return {
        ...f,
        is_enabled: Boolean(f.is_enabled),
        social_links: social,
      };
    });
    const sectionsRaw = db.prepare('SELECT * FROM about_content ORDER BY display_order ASC').all() as Array<
      Record<string, unknown>
    >;
    const sections = sectionsRaw.map((s) => ({
      ...s,
      is_visible: Boolean(s.is_visible),
    }));
    res.json({ founders, sections });
  });

  router.put('/about/founder/:id', requireAnyPermission(['about:write']), (req, res) => {
    const existing = db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Founder profile not found' });
      return;
    }

    const body = req.body || {};
    const imageUrl =
      body.image_url !== undefined
        ? body.image_url
          ? sanitizeSafeUrl(body.image_url, true)
          : null
        : (existing.image_url as string | null);

    if (body.image_url && !imageUrl) {
      res.status(400).json({ error: 'Invalid founder portrait URL' });
      return;
    }

    const socialIn = body.social_links && typeof body.social_links === 'object' ? body.social_links : {};
    const socialClean: Record<string, string> = {};
    for (const key of ['linkedin', 'facebook', 'x', 'website']) {
      if (socialIn[key]) {
        const u = sanitizeSafeUrl(socialIn[key], false);
        if (u) socialClean[key] = u;
      }
    }
    if (typeof socialIn.email === 'string' && socialIn.email.includes('@')) {
      socialClean.email = socialIn.email.trim().slice(0, 120);
    }

    const frameStyle = ['rounded', 'circle', 'square'].includes(String(body.frame_style))
      ? String(body.frame_style)
      : String(existing.frame_style || 'rounded');

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE founder_profiles SET
        full_name = ?, full_name_bn = ?, designation = ?, designation_bn = ?,
        short_bio = ?, short_bio_bn = ?, detailed_bio = ?, detailed_bio_bn = ?,
        background = ?, background_bn = ?, vision = ?, vision_bn = ?,
        image_url = ?, image_alt = ?, crop_position = ?, frame_style = ?,
        social_links_json = ?, is_enabled = ?, display_order = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      String(body.full_name ?? existing.full_name).trim(),
      String(body.full_name_bn ?? existing.full_name_bn).trim(),
      String(body.designation ?? existing.designation).trim(),
      String(body.designation_bn ?? existing.designation_bn).trim(),
      String(body.short_bio ?? existing.short_bio).trim(),
      String(body.short_bio_bn ?? existing.short_bio_bn).trim(),
      String(body.detailed_bio ?? existing.detailed_bio).trim(),
      String(body.detailed_bio_bn ?? existing.detailed_bio_bn).trim(),
      String(body.background ?? existing.background).trim(),
      String(body.background_bn ?? existing.background_bn).trim(),
      String(body.vision ?? existing.vision).trim(),
      String(body.vision_bn ?? existing.vision_bn).trim(),
      imageUrl,
      String(body.image_alt ?? existing.image_alt ?? 'Founder Portrait').trim().slice(0, 180),
      String(body.crop_position ?? existing.crop_position ?? '50% 20%').trim().slice(0, 40),
      frameStyle,
      JSON.stringify(socialClean),
      body.is_enabled !== undefined ? (body.is_enabled ? 1 : 0) : Number(existing.is_enabled),
      Math.max(1, Number(body.display_order ?? existing.display_order ?? 1)),
      nowIso,
      req.params.id
    );

    logAdminAudit(req.adminUser, 'founder_profile_updated', 'founder_profile', req.params.id);
    res.json({ ok: true });
  });

  router.put('/about/sections/:id', requireAnyPermission(['about:write']), (req, res) => {
    const existing = db.prepare('SELECT * FROM about_content WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'About section not found' });
      return;
    }
    const body = req.body || {};
    db.prepare(
      `UPDATE about_content SET
        title_bn = ?, title_en = ?, body_bn = ?, body_en = ?, is_visible = ?, display_order = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      String(body.title_bn ?? existing.title_bn).trim(),
      String(body.title_en ?? existing.title_en).trim(),
      String(body.body_bn ?? existing.body_bn).trim(),
      String(body.body_en ?? existing.body_en).trim(),
      body.is_visible !== undefined ? (body.is_visible ? 1 : 0) : Number(existing.is_visible),
      Math.max(1, Number(body.display_order ?? existing.display_order ?? 10)),
      new Date().toISOString(),
      req.params.id
    );
    logAdminAudit(req.adminUser, 'about_section_updated', 'about_content', req.params.id);
    res.json({ ok: true });
  });

  router.post('/about/sections', requireAnyPermission(['about:write']), (req, res) => {
    const body = req.body || {};
    const sectionKey = String(body.section_key || `custom_${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_');
    const titleBn = String(body.title_bn || '').trim();
    const titleEn = String(body.title_en || titleBn).trim();
    const bodyBn = String(body.body_bn || '').trim();
    const bodyEn = String(body.body_en || bodyBn).trim();
    if (!titleBn || !bodyBn) {
      res.status(400).json({ error: 'Title and body are required' });
      return;
    }
    const id = `about_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO about_content (id, section_key, title_bn, title_en, body_bn, body_en, is_visible, display_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(id, sectionKey, titleBn, titleEn, bodyBn, bodyEn, Math.max(1, Number(body.display_order || 20)), new Date().toISOString());
    logAdminAudit(req.adminUser, 'about_section_created', 'about_content', id);
    res.status(201).json({ id });
  });

  // ============================
  // CATEGORY MANAGEMENT
  // ============================
  router.get('/categories', requireAdminAuth(), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM articles a WHERE a.category_id = c.id AND a.status = 'published') as article_count
         FROM categories c
         ORDER BY c.display_order ASC, c.name_en ASC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      categories: rows.map((r) => ({
        ...r,
        show_in_top_nav: Boolean(r.show_in_top_nav),
        is_visible: Boolean(r.is_visible),
      })),
    });
  });

  router.post('/categories', requireAnyPermission(['categories:write']), (req, res) => {
    const nameBn = String(req.body?.name_bn || '').trim();
    const nameEn = String(req.body?.name_en || '').trim();
    const rawSlug = String(req.body?.slug || nameEn)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!nameBn || !nameEn || !rawSlug) {
      res.status(400).json({ error: 'Bengali name, English name, and URL slug are required' });
      return;
    }
    const existing = db.prepare('SELECT id FROM categories WHERE id = ? OR slug = ?').get(rawSlug, rawSlug);
    if (existing) {
      res.status(409).json({ error: 'Category slug already exists' });
      return;
    }
    db.prepare(
      `INSERT INTO categories (
        id, slug, name_bn, name_en, description_bn, description_en, show_in_top_nav, is_visible, display_order, seo_title, seo_description, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      rawSlug,
      rawSlug,
      nameBn,
      nameEn,
      String(req.body?.description_bn || ''),
      String(req.body?.description_en || ''),
      req.body?.show_in_top_nav ? 1 : 0,
      req.body?.is_visible === false ? 0 : 1,
      Math.max(1, Number(req.body?.display_order || 20)),
      String(req.body?.seo_title || ''),
      String(req.body?.seo_description || ''),
      new Date().toISOString()
    );
    logAdminAudit(req.adminUser, 'category_created', 'category', rawSlug, nameEn);
    res.status(201).json({ id: rawSlug });
  });

  router.patch('/categories/:id', requireAnyPermission(['categories:write']), (req, res) => {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    const b = req.body || {};
    db.prepare(
      `UPDATE categories SET
        name_bn = ?, name_en = ?, description_bn = ?, description_en = ?,
        show_in_top_nav = ?, is_visible = ?, display_order = ?, seo_title = ?, seo_description = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      String(b.name_bn ?? existing.name_bn).trim(),
      String(b.name_en ?? existing.name_en).trim(),
      String(b.description_bn ?? existing.description_bn ?? '').trim(),
      String(b.description_en ?? existing.description_en ?? '').trim(),
      b.show_in_top_nav !== undefined ? (b.show_in_top_nav ? 1 : 0) : Number(existing.show_in_top_nav),
      b.is_visible !== undefined ? (b.is_visible ? 1 : 0) : Number(existing.is_visible),
      Math.max(1, Number(b.display_order ?? existing.display_order ?? 10)),
      String(b.seo_title ?? existing.seo_title ?? '').trim(),
      String(b.seo_description ?? existing.seo_description ?? '').trim(),
      new Date().toISOString(),
      req.params.id
    );
    logAdminAudit(req.adminUser, 'category_updated', 'category', req.params.id);
    res.json({ ok: true });
  });

  // ============================
  // DAILY OPERATIONAL REPORT
  // ============================
  function buildDailyReportPayload(preset: string, fromParam: string, toParam: string) {
    const range = resolveDhakaDateRange(preset, fromParam, toParam);
    const { startIso, endIso, label } = range;

    const newArticles = (
      db.prepare('SELECT COUNT(*) as cnt FROM articles WHERE created_at >= ? AND created_at <= ?').get(startIso, endIso) as {
        cnt: number;
      }
    ).cnt;
    const publishedInWindow = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published' AND created_at >= ? AND created_at <= ?")
        .get(startIso, endIso) as { cnt: number }
    ).cnt;
    const reviewQueueCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'editorial_review'").get() as { cnt: number }
    ).cnt;
    const missingImagesCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM articles WHERE created_at >= ? AND created_at <= ? AND (image_url IS NULL OR image_url = '')")
        .get(startIso, endIso) as { cnt: number }
    ).cnt;
    const brokenImagesCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM articles WHERE image_broken = 1').get() as { cnt: number }
    ).cnt;
    const clusteredDuplicates = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM articles WHERE created_at >= ? AND created_at <= ? AND cluster_id IS NOT NULL')
        .get(startIso, endIso) as { cnt: number }
    ).cnt;

    const byPublisher = db
      .prepare(
        `SELECT p.id, p.name_bn, p.name, p.connection_health,
                COUNT(a.id) as new_articles,
                SUM(CASE WHEN a.image_url IS NOT NULL AND a.image_broken = 0 THEN 1 ELSE 0 END) as with_images
         FROM publishers p
         LEFT JOIN articles a ON a.publisher_id = p.id AND a.created_at >= ? AND a.created_at <= ?
         WHERE p.is_active = 1
         GROUP BY p.id
         ORDER BY new_articles DESC, p.logo_display_order ASC`
      )
      .all(startIso, endIso);

    const byCategory = db
      .prepare(
        `SELECT category_id, COUNT(*) as count
         FROM articles
         WHERE created_at >= ? AND created_at <= ?
         GROUP BY category_id
         ORDER BY count DESC`
      )
      .all(startIso, endIso);

    const traffic = db
      .prepare(
        `SELECT COUNT(*) as pageviews,
                COUNT(DISTINCT session_hash) as uniqueVisitors,
                SUM(CASE WHEN event_type = 'article_view' THEN 1 ELSE 0 END) as articleViews,
                SUM(CASE WHEN event_type = 'link_click' THEN 1 ELSE 0 END) as outboundClicks
         FROM analytics_events
         WHERE created_at >= ? AND created_at <= ?`
      )
      .get(startIso, endIso) as {
      pageviews: number;
      uniqueVisitors: number;
      articleViews: number;
      outboundClicks: number;
    };

    const adTotals = db
      .prepare(
        'SELECT COALESCE(SUM(impressions),0) as impressions, COALESCE(SUM(clicks),0) as clicks, COALESCE(SUM(manual_revenue_bdt),0) as revenueBdt FROM ad_campaigns WHERE is_active = 1'
      )
      .get() as { impressions: number; clicks: number; revenueBdt: number };

    const failedLogins = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM login_attempts WHERE success = 0 AND attempted_at >= ? AND attempted_at <= ?')
        .get(startIso, endIso) as { cnt: number }
    ).cnt;

    const auditActions = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM admin_audit_logs WHERE created_at >= ? AND created_at <= ?')
        .get(startIso, endIso) as { cnt: number }
    ).cnt;

    const newContacts = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM contact_messages WHERE created_at >= ? AND created_at <= ?')
        .get(startIso, endIso) as { cnt: number }
    ).cnt;

    const newAdInquiries = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM ad_inquiries WHERE created_at >= ? AND created_at <= ?')
        .get(startIso, endIso) as { cnt: number }
    ).cnt;

    const recentErrors = db
      .prepare("SELECT level, module, message, created_at FROM system_logs WHERE level = 'error' AND created_at >= ? AND created_at <= ? ORDER BY created_at DESC LIMIT 20")
      .all(startIso, endIso);

    return {
      period: { preset, label, startIso, endIso },
      generatedAt: new Date().toISOString(),
      news: {
        newArticles,
        publishedInWindow,
        reviewQueueCount,
        missingImagesCount,
        brokenImagesCount,
        clusteredDuplicates,
      },
      traffic: {
        uniqueVisitors: traffic.uniqueVisitors || 0,
        pageviews: traffic.pageviews || 0,
        articleViews: traffic.articleViews || 0,
        outboundClicks: traffic.outboundClicks || 0,
      },
      ads: {
        activeImpressions: adTotals.impressions || 0,
        activeClicks: adTotals.clicks || 0,
        revenueBdt: adTotals.revenueBdt || 0,
        newInquiries: newAdInquiries,
      },
      operations: {
        failedLogins,
        auditActions,
        newContacts,
        systemErrorsCount: recentErrors.length,
      },
      byPublisher,
      byCategory,
      recentErrors,
    };
  }

  router.get('/reports/daily', requireAnyPermission(['analytics:read']), (req, res) => {
    const preset = String(req.query.preset || 'today');
    const fromParam = String(req.query.from || '');
    const toParam = String(req.query.to || '');
    res.json(buildDailyReportPayload(preset, fromParam, toParam));
  });

  router.get('/reports/daily.csv', requireAnyPermission(['analytics:export', 'analytics:read']), (req, res) => {
    const preset = String(req.query.preset || 'today');
    const fromParam = String(req.query.from || '');
    const toParam = String(req.query.to || '');
    const report = buildDailyReportPayload(preset, fromParam, toParam);

    const rows: string[] = [
      ['Metric', 'Value', 'Period'].map(escapeCsvCell).join(','),
      ['Report Label', report.period.label, report.generatedAt].map(escapeCsvCell).join(','),
      ['New Articles Collected', report.news.newArticles, report.period.label].map(escapeCsvCell).join(','),
      ['Published in Window', report.news.publishedInWindow, report.period.label].map(escapeCsvCell).join(','),
      ['Pending Editorial Review', report.news.reviewQueueCount, report.period.label].map(escapeCsvCell).join(','),
      ['Articles Missing Image', report.news.missingImagesCount, report.period.label].map(escapeCsvCell).join(','),
      ['Clustered Multi-Source Stories', report.news.clusteredDuplicates, report.period.label].map(escapeCsvCell).join(','),
      ['Unique Visitors', report.traffic.uniqueVisitors, report.period.label].map(escapeCsvCell).join(','),
      ['Pageviews', report.traffic.pageviews, report.period.label].map(escapeCsvCell).join(','),
      ['Outbound Publisher Clicks', report.traffic.outboundClicks, report.period.label].map(escapeCsvCell).join(','),
      ['Failed Logins', report.operations.failedLogins, report.period.label].map(escapeCsvCell).join(','),
      ['Contact Inquiries', report.operations.newContacts, report.period.label].map(escapeCsvCell).join(','),
      ['Ad Inquiries', report.ads.newInquiries, report.period.label].map(escapeCsvCell).join(','),
      '',
      ['Publisher', 'Health', 'New Articles', 'With Original Images'].map(escapeCsvCell).join(','),
      ...(report.byPublisher as Array<Record<string, unknown>>).map((p) =>
        [p.name_bn || p.name, p.connection_health, p.new_articles || 0, p.with_images || 0].map(escapeCsvCell).join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nextnewsbd-report-${preset}.csv"`);
    res.send(rows.join('\n'));
  });

  // ============================
  // REAL SYSTEM HEALTH MONITOR
  // ============================
  router.get('/health', requireAnyPermission(['health:read']), (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.json(getRealSystemHealth(recent5xxGetter(), isHttps));
  });

  // ============================
  // BACKUP & RECOVERY (SUPER ADMIN)
  // ============================
  router.get('/backups', requireSuperAdmin(), (_req, res) => {
    const rows = db.prepare('SELECT * FROM backups_log ORDER BY created_at DESC LIMIT 30').all() as Array<
      Record<string, unknown>
    >;
    const backups = rows.map((r) => {
      let existsOnDisk = false;
      try {
        existsOnDisk = fs.existsSync(resolveBackupFilePath(String(r.filename)));
      } catch {
        existsOnDisk = false;
      }
      return { ...r, existsOnDisk };
    });
    res.json({ backups });
  });

  router.post('/backups', requireSuperAdmin(), async (req, res) => {
    try {
      const retention = Math.min(30, Math.max(2, Number(req.body?.retentionKeep || 10)));
      const record = await createVerifiedBackup(req.adminUser?.email || 'super_admin', retention);
      logAdminAudit(req.adminUser, 'database_backup_created', 'backup', record.id, `${record.filename} (${record.integrity_status})`);
      res.status(201).json({ backup: { ...record, existsOnDisk: true } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Backup creation failed' });
    }
  });

  router.post('/backups/:id/verify', requireSuperAdmin(), (req, res) => {
    const row = db.prepare('SELECT * FROM backups_log WHERE id = ?').get(req.params.id) as
      | { id: string; filename: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Backup record not found' });
      return;
    }
    try {
      const filePath = resolveBackupFilePath(row.filename);
      if (!fs.existsSync(filePath)) {
        db.prepare("UPDATE backups_log SET integrity_status = 'missing_file' WHERE id = ?").run(row.id);
        res.status(404).json({ error: 'Backup file is missing on disk' });
        return;
      }
      const result = verifySqliteFileIntegrity(filePath);
      db.prepare('UPDATE backups_log SET integrity_status = ?, articles_count = ?, publishers_count = ? WHERE id = ?').run(
        result.integrityStatus,
        result.articlesCount,
        result.publishersCount,
        row.id
      );
      logAdminAudit(req.adminUser, 'database_backup_verified', 'backup', row.id, result.integrityStatus);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Verification failed' });
    }
  });

  router.get('/backups/:id/download', requireSuperAdmin(), (req, res) => {
    const row = db.prepare('SELECT * FROM backups_log WHERE id = ?').get(req.params.id) as
      | { id: string; filename: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Backup record not found' });
      return;
    }
    try {
      const filePath = resolveBackupFilePath(row.filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Backup file no longer exists on disk' });
        return;
      }
      logAdminAudit(req.adminUser, 'database_backup_downloaded', 'backup', row.id, row.filename);
      res.download(filePath, row.filename);
    } catch {
      res.status(400).json({ error: 'Invalid backup file path' });
    }
  });

  // ============================
  // SECURITY, SESSIONS & 2FA TOTP
  // ============================
  router.get('/security', requireSuperAdmin(), (req, res) => {
    const currentToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const sessionsRaw = db
      .prepare(
        `SELECT substr(s.token, 1, 16) as token_prefix,
                (s.token = ?) as is_current,
                s.user_id, u.email, u.full_name, u.role_id,
                s.created_at, s.expires_at, s.user_agent, s.ip_hash
         FROM admin_sessions s
         JOIN admin_users u ON u.id = s.user_id
         WHERE COALESCE(s.revoked, 0) = 0
         ORDER BY s.created_at DESC
         LIMIT 50`
      )
      .all(currentToken);

    const loginAttempts = db
      .prepare('SELECT id, identifier, success, attempted_at FROM login_attempts ORDER BY attempted_at DESC LIMIT 60')
      .all();

    const settingRows = db
      .prepare("SELECT key, value FROM site_settings WHERE key IN ('staff_login_enabled', 'session_timeout_hours')")
      .all() as Array<{ key: string; value: string }>;

    res.json({
      sessions: sessionsRaw,
      loginAttempts,
      securitySettings: Object.fromEntries(settingRows.map((r) => [r.key, r.value])),
    });
  });

  router.delete('/security/sessions/:prefix', requireSuperAdmin(), (req, res) => {
    const prefix = String(req.params.prefix || '').trim();
    if (!/^[a-f0-9]{12,16}$/i.test(prefix)) {
      res.status(400).json({ error: 'Invalid session prefix' });
      return;
    }
    const info = db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE substr(token, 1, 16) = ?').run(prefix);
    logAdminAudit(req.adminUser, 'session_revoked', 'admin_session', prefix);
    res.json({ ok: true, revokedCount: info.changes });
  });

  router.post('/users/:id/2fa', requireSuperAdmin(), (req, res) => {
    const user = db.prepare('SELECT id, email FROM admin_users WHERE id = ?').get(req.params.id) as
      | { id: string; email: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const enable = req.body?.enabled !== false;
    if (!enable) {
      db.prepare('UPDATE admin_users SET two_factor_enabled = 0, two_factor_secret = NULL WHERE id = ?').run(user.id);
      logAdminAudit(req.adminUser, 'user_2fa_disabled', 'admin_user', user.id, user.email);
      res.json({ twoFactorEnabled: false });
      return;
    }

    const secret = generateBase32Secret(20);
    db.prepare('UPDATE admin_users SET two_factor_enabled = 1, two_factor_secret = ? WHERE id = ?').run(secret, user.id);
    logAdminAudit(req.adminUser, 'user_2fa_enabled', 'admin_user', user.id, user.email);

    res.json({
      twoFactorEnabled: true,
      secret,
      otpauthUri: buildOtpAuthUri(user.email, 'NEXT NEWS BD', secret),
    });
  });

  // ============================
  // CONTACT MESSAGES INBOX
  // ============================
  router.get('/contacts', requireAdminAuth(), (_req, res) => {
    const messages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100').all();
    res.json({ messages });
  });

  router.patch('/contacts/:id', requireAdminAuth(), (req, res) => {
    const allowed = new Set(['unread', 'read', 'replied', 'archived']);
    const status = allowed.has(String(req.body?.status)) ? String(req.body.status) : 'read';
    const note = req.body?.admin_note !== undefined ? String(req.body.admin_note).slice(0, 500) : null;
    db.prepare('UPDATE contact_messages SET status = ?, admin_note = COALESCE(?, admin_note) WHERE id = ?').run(
      status,
      note,
      req.params.id
    );
    logAdminAudit(req.adminUser, 'contact_message_updated', 'contact_message', req.params.id, status);
    res.json({ ok: true });
  });

  router.delete('/contacts/:id', requireSuperAdmin(), (req, res) => {
    db.prepare('DELETE FROM contact_messages WHERE id = ?').run(req.params.id);
    logAdminAudit(req.adminUser, 'contact_message_deleted', 'contact_message', req.params.id);
    res.json({ ok: true });
  });

  // ============================
  // INTEGRATIONS STATUS & LOGS
  // ============================
  router.get('/integrations', requireSuperAdmin(), (_req, res) => {
    const notifyRow = db
      .prepare("SELECT value FROM site_settings WHERE key = 'ad_notify_email'")
      .get() as { value: string } | undefined;

    res.json({
      integrations: [
        {
          id: 'gemini_ai',
          name: 'Gemini AI Grounding & Summarization',
          configured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
          envVar: 'GEMINI_API_KEY',
          scope: 'Server-side AI summary, multi-source conflict check & live search',
        },
        {
          id: 'resend_email',
          name: 'Resend Transactional Email',
          configured: Boolean((process.env.RESEND_API_KEY || '').trim()),
          envVar: 'RESEND_API_KEY',
          scope: `Ad & contact notifications (recipient: ${notifyRow?.value || 'configured in settings'})`,
        },
        {
          id: 'admin_passcode_override',
          name: 'Environment Admin Passcode Override',
          configured: Boolean((process.env.ADMIN_PASSCODE || '').trim()),
          envVar: 'ADMIN_PASSCODE',
          scope: 'Server-side emergency Super Admin unlock override',
        },
        {
          id: 'app_url',
          name: 'Canonical Application URL',
          configured: Boolean((process.env.APP_URL || '').trim()),
          envVar: 'APP_URL',
          scope: process.env.APP_URL ? 'Configured for sitemap & canonical metadata' : 'Using dynamic request host',
        },
      ],
    });
  });

  router.get('/system-logs', requireSuperAdmin(), (_req, res) => {
    const systemLogs = db.prepare('SELECT * FROM system_logs ORDER BY created_at DESC LIMIT 80').all();
    const auditLogs = db.prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100').all();
    const rssHistory = db.prepare('SELECT * FROM rss_job_history ORDER BY created_at DESC LIMIT 30').all();
    res.json({ systemLogs, auditLogs, rssHistory });
  });

  // ============================
  // LIVE EXECUTIVE PULSE (10s AUTO-SYNC)
  // ============================
  router.get('/live-pulse', requireAdminAuth(), (_req, res) => {
    const nowMs = Date.now();
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayIso = todayStart.toISOString();
    const fifteenMinsAgo = new Date(nowMs - 15 * 60 * 1000).toISOString();
    const oneHourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString();

    const activeVisitors15m = (
      db.prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?').get(fifteenMinsAgo) as {
        cnt: number;
      }
    ).cnt;
    const visitorsToday = (
      db.prepare('SELECT COUNT(DISTINCT session_hash) as cnt FROM analytics_events WHERE created_at >= ?').get(todayIso) as {
        cnt: number;
      }
    ).cnt;
    const articlesLastHour = (
      db.prepare('SELECT COUNT(*) as cnt FROM articles WHERE created_at >= ?').get(oneHourAgo) as { cnt: number }
    ).cnt;
    const totalPublishedArticles = (
      db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'published'").get() as { cnt: number }
    ).cnt;

    const pendingReviews = (
      db.prepare("SELECT COUNT(*) as cnt FROM articles WHERE status = 'editorial_review'").get() as { cnt: number }
    ).cnt;
    const unreadContacts = (
      db.prepare("SELECT COUNT(*) as cnt FROM contact_messages WHERE status = 'unread'").get() as { cnt: number }
    ).cnt;
    const pendingAdInquiries = (
      db.prepare("SELECT COUNT(*) as cnt FROM ad_inquiries WHERE status = 'pending'").get() as { cnt: number }
    ).cnt;
    const pendingCorrections = (
      db.prepare("SELECT COUNT(*) as cnt FROM corrections_requests WHERE status = 'pending'").get() as { cnt: number }
    ).cnt;
    const degradedFeeds = (
      db.prepare("SELECT COUNT(*) as cnt FROM publishers WHERE is_active = 1 AND connection_health != 'healthy'").get() as {
        cnt: number;
      }
    ).cnt;

    const lastCollectedRow = db.prepare('SELECT MAX(created_at) as ts FROM articles').get() as { ts: string | null };
    const lastSyncRow = db.prepare('SELECT MAX(last_success_at) as ts FROM publishers').get() as { ts: string | null };

    res.json({
      serverTime: new Date(nowMs).toISOString(),
      rssWorker: getWorkerStatusSnapshot(),
      lastCollectedAt: lastCollectedRow?.ts || lastSyncRow?.ts || null,
      lastSyncAt: lastSyncRow?.ts || null,
      activeVisitors15m,
      visitorsToday,
      articlesLastHour,
      totalPublishedArticles,
      actionCounts: computePendingActionCounts({
        pendingReviews,
        unreadContacts,
        pendingAdInquiries,
        pendingCorrections,
        degradedFeeds,
      }),
    });
  });

  // ============================
  // AI NEWSROOM & AUTO-CURATION HUB
  // ============================
  router.get('/ai/overview', requireAnyPermission(['ai:assist', 'news:read']), (_req, res) => {
    const totals = db
      .prepare(
        `SELECT COUNT(*) as totalArticles,
                SUM(CASE WHEN ai_labelled = 1 THEN 1 ELSE 0 END) as aiSummarizedCount,
                SUM(CASE WHEN image_url IS NOT NULL AND image_broken = 0 THEN 1 ELSE 0 END) as withImagesCount
         FROM articles
         WHERE status IN ('published', 'editorial_review')`
      )
      .get() as { totalArticles: number; aiSummarizedCount: number; withImagesCount: number };

    const multiSourceRow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM (
          SELECT cluster_id FROM articles WHERE cluster_id IS NOT NULL GROUP BY cluster_id HAVING COUNT(*) >= 2
        )`
      )
      .get() as { cnt: number };

    const categoryRows = db
      .prepare(
        `SELECT category_id, COUNT(*) as count
         FROM articles
         WHERE status = 'published'
         GROUP BY category_id
         ORDER BY count DESC`
      )
      .all() as Array<{ category_id: string; count: number }>;

    const unSummarizedQueue = db
      .prepare(
        `SELECT id, title, publisher_name, category_id, language, status, published_at, ai_summary
         FROM articles
         WHERE status IN ('published', 'editorial_review') AND ai_labelled = 0
         ORDER BY published_at DESC
         LIMIT 20`
      )
      .all();

    const multiSourceClusters = db
      .prepare(
        `SELECT c.id, c.topic_title_bn, c.category_id, c.conflict_summary, c.updated_at,
                COUNT(a.id) as article_count
         FROM story_clusters c
         JOIN articles a ON a.cluster_id = c.id
         GROUP BY c.id
         HAVING article_count >= 2
         ORDER BY c.updated_at DESC
         LIMIT 16`
      )
      .all();

    res.json({
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      stats: computeAiPipelineStats({
        totalArticles: totals.totalArticles || 0,
        aiSummarizedCount: totals.aiSummarizedCount || 0,
        withImagesCount: totals.withImagesCount || 0,
        multiSourceClustersCount: multiSourceRow.cnt || 0,
      }),
      categoryBreakdown: computeCategoryDistribution(categoryRows, 12),
      unSummarizedQueue,
      multiSourceClusters,
    });
  });

  router.post('/ai/batch-enrich', requireAnyPermission(['ai:assist']), async (req, res) => {
    const limit = Math.min(5, Math.max(1, Number(req.body?.limit || 3)));
    const categoryId = String(req.body?.categoryId || '').trim();

    const candidates = (
      categoryId
        ? db
            .prepare(
              `SELECT id, title, ai_summary, publisher_name, language
               FROM articles
               WHERE status IN ('published', 'editorial_review') AND ai_labelled = 0 AND category_id = ?
               ORDER BY published_at DESC
               LIMIT ?`
            )
            .all(categoryId, limit)
        : db
            .prepare(
              `SELECT id, title, ai_summary, publisher_name, language
               FROM articles
               WHERE status IN ('published', 'editorial_review') AND ai_labelled = 0
               ORDER BY published_at DESC
               LIMIT ?`
            )
            .all(limit)
    ) as Array<{ id: string; title: string; ai_summary: string | null; publisher_name: string; language: string }>;

    if (candidates.length === 0) {
      res.json({ enrichedCount: 0, enrichedIds: [], errors: [], message: 'All eligible articles already have AI briefs.' });
      return;
    }

    const enrichedIds: string[] = [];
    const errors: Array<{ id: string; error: string }> = [];

    for (const art of candidates) {
      try {
        const analysis = await analyzeArticleWithAi({
          title: art.title,
          contentSnippet: art.ai_summary || '',
          publisherName: art.publisher_name,
          language: art.language,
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
          art.id
        );
        enrichedIds.push(art.id);
      } catch (err) {
        errors.push({ id: art.id, error: err instanceof Error ? err.message : 'AI enrichment failed' });
      }
    }

    logAdminAudit(
      req.adminUser,
      'ai_batch_enrich',
      'articles',
      enrichedIds.join(','),
      `Enriched ${enrichedIds.length}/${candidates.length}`
    );

    if (enrichedIds.length === 0 && errors.length > 0) {
      res.status(502).json({ error: errors[0].error, enrichedCount: 0, enrichedIds, errors });
      return;
    }

    res.json({ enrichedCount: enrichedIds.length, enrichedIds, errors });
  });

  return router;
}
