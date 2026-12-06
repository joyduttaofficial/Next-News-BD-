// Super Admin SEO APIs: settings, per-page overrides, redirects, 404 log,
// live SEO preview and the backlink / outreach registry.
//
// Reads need `settings:read`; every write needs Super Admin (`*`) and is
// recorded in admin_audit_logs.
import dns from 'dns';
import type { Express, Request, Response } from 'express';
import { logAdminAudit, requireAdminAuth } from './auth';
import { db } from './db';
import { getIndexNowStatus } from './indexNow';
import { validateSafeFeedUrl } from './rssCollector';
import {
  SEO_SETTING_DEFS,
  buildSeoForPath,
  getSeoSettings,
  getSiteUrl,
  invalidateRedirectCache,
  normalizePath,
  renderHeadTags,
  saveSeoSettings,
  seoAudit,
  validateSeoSettings,
} from './seo';

const BACKLINK_STATUSES = ['planned', 'outreach', 'live', 'nofollow', 'lost', 'broken', 'rejected'] as const;
const BACKLINK_CATEGORIES = [
  'tech_blog',
  'business_directory',
  'startup_community',
  'digital_media_blog',
  'news_blog',
  'professional_profile',
  'social_media',
  'partner',
  'guest_article',
  'local_directory',
  'other',
] as const;

function str(v: unknown, max = 2000): string {
  return String(v ?? '').trim().slice(0, max);
}

function nullable(v: unknown, max = 2000): string | null {
  const s = str(v, max);
  return s ? s : null;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

// ---------- Backlink checker ----------

async function fetchPageSafely(rawUrl: string): Promise<{ status: number; html: string; finalUrl: string }> {
  let url = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    const safe = validateSafeFeedUrl(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(safe.toString(), {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NextNewsBD-LinkChecker/1.0)', Accept: 'text/html,*/*' },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location') as string, safe).toString();
        continue;
      }
      const reader = res.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder();
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          total += value.length;
          html += decoder.decode(value, { stream: true });
          if (total > 3_000_000) {
            await reader.cancel();
            break;
          }
        }
      }
      return { status: res.status, html, finalUrl: url };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}

export async function checkBacklink(id: number, siteHost: string): Promise<Record<string, unknown>> {
  const row = db.prepare('SELECT * FROM seo_backlinks WHERE id = ?').get(id) as
    | { id: number; source_url: string; target_url: string; status: string }
    | undefined;
  if (!row) throw new Error('Backlink not found');
  const now = new Date().toISOString();
  const host = (domainOf(row.target_url) || siteHost).replace(/^www\./, '');
  let result: { found: boolean; rel: string; httpStatus?: number; anchor?: string; error?: string };
  try {
    const page = await fetchPageSafely(row.source_url);
    if (page.status >= 400) {
      result = { found: false, rel: 'unknown', httpStatus: page.status, error: `Source page returned HTTP ${page.status}` };
    } else {
      const re = /<a\b([^>]*?)href\s*=\s*["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;
      let m: RegExpExecArray | null;
      result = { found: false, rel: 'unknown', httpStatus: page.status };
      while ((m = re.exec(page.html))) {
        let href = m[2];
        try {
          href = new URL(href, page.finalUrl).toString();
        } catch {
          continue;
        }
        if (domainOf(href) === host) {
          const attrs = `${m[1]} ${m[3]}`;
          const relMatch = attrs.match(/rel\s*=\s*["']([^"']*)["']/i);
          const rel = relMatch ? relMatch[1].toLowerCase() : '';
          result = {
            found: true,
            httpStatus: page.status,
            rel: /nofollow|ugc|sponsored/.test(rel) ? 'nofollow' : 'dofollow',
            anchor: m[4].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 200),
          };
          if (result.rel === 'dofollow') break;
        }
      }
    }
  } catch (err) {
    result = { found: false, rel: 'unknown', error: err instanceof Error ? err.message : 'Fetch failed' };
  }
  let status = row.status;
  if (result.found) status = result.rel === 'nofollow' ? 'nofollow' : 'live';
  else if (row.status === 'live' || row.status === 'nofollow') status = result.error ? 'broken' : 'lost';
  db.prepare(
    `UPDATE seo_backlinks SET status = ?, link_rel = ?, last_checked_at = ?, last_check_result = ?, updated_at = ?,
       anchor_text = COALESCE(?, anchor_text) WHERE id = ?`
  ).run(status, result.rel, now, JSON.stringify(result), now, result.anchor || null, id);
  return { id, status, ...result, checkedAt: now };
}

// ---------- CSV ----------

const CSV_COLUMNS = ['source_url', 'target_url', 'anchor_text', 'category', 'status', 'link_rel', 'contact', 'notes', 'last_checked_at'];

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

// ---------- Routes ----------

export function registerSeoAdminRoutes(app: Express): void {
  const read = requireAdminAuth('settings:read');
  const write = requireAdminAuth('*');

  app.get('/api/admin/seo/overview', read, async (req, res) => {
    const base = getSiteUrl(req);
    const audit = seoAudit(base);
    // Search Console can also be verified with a DNS TXT record (no meta tag).
    try {
      const txt = (await dns.promises.resolveTxt(new URL(base).hostname)).flat();
      if (txt.some((t) => t.startsWith('google-site-verification='))) {
        const gsc = audit.checks.find((c) => c.id === 'gsc');
        if (gsc) gsc.ok = true;
      }
    } catch {
      // DNS lookup failed; keep the meta-tag based result
    }
    res.json({
      indexNow: getIndexNowStatus(),
      audit,
      settingDefs: SEO_SETTING_DEFS,
      settings: getSeoSettings(),
      backlinkStatuses: BACKLINK_STATUSES,
      backlinkCategories: BACKLINK_CATEGORIES,
    });
  });

  app.put('/api/admin/seo/settings', write, (req, res) => {
    const entries = req.body?.settings;
    if (!entries || typeof entries !== 'object') {
      res.status(400).json({ error: 'Invalid settings payload' });
      return;
    }
    const err = validateSeoSettings(entries);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    const changed = saveSeoSettings(entries, req.adminUser?.email);
    logAdminAudit(req.adminUser, 'seo_settings_updated', 'seo_settings', undefined, changed.join(', '));
    res.json({ ok: true, settings: getSeoSettings() });
  });

  // Live preview of what crawlers receive for a path.
  app.get('/api/admin/seo/preview', read, (req, res) => {
    const base = getSiteUrl(req);
    const path = normalizePath(str(req.query.path) || '/');
    const seo = buildSeoForPath(base, path);
    const override = db.prepare('SELECT * FROM seo_overrides WHERE path = ?').get(path) || null;
    res.json({
      path,
      status: seo.status,
      pageKind: seo.pageKind,
      title: seo.title,
      titleLength: seo.title.length,
      description: seo.description,
      descriptionLength: seo.description.length,
      canonical: seo.canonical,
      noindex: Boolean(seo.noindex),
      image: seo.image,
      imageAlt: seo.imageAlt,
      keywords: seo.keywords || '',
      jsonLdTypes: seo.jsonLd.map((l) => l['@type']),
      headHtml: renderHeadTags(seo, base),
      override,
    });
  });

  app.get('/api/admin/seo/overrides', read, (req, res) => {
    const q = str(req.query.q, 200);
    const rows = q
      ? db.prepare('SELECT * FROM seo_overrides WHERE path LIKE ? OR title LIKE ? ORDER BY updated_at DESC LIMIT 200').all(`%${q}%`, `%${q}%`)
      : db.prepare('SELECT * FROM seo_overrides ORDER BY updated_at DESC LIMIT 200').all();
    res.json({ overrides: rows });
  });

  app.put('/api/admin/seo/overrides', write, (req, res) => {
    const b = req.body || {};
    const path = normalizePath(str(b.path, 500));
    if (!path || path.startsWith('/admin') || path.startsWith('/api')) {
      res.status(400).json({ error: 'Choose a public page path such as /publishers/prothom-alo' });
      return;
    }
    const canonical = nullable(b.canonical, 500);
    if (canonical && !/^(https:\/\/|\/)/.test(canonical)) {
      res.status(400).json({ error: 'Canonical must be an https URL or a path starting with /' });
      return;
    }
    const ogImage = nullable(b.og_image, 1000);
    if (ogImage && !/^(https:\/\/|\/)/.test(ogImage)) {
      res.status(400).json({ error: 'Image must be an https URL or a path starting with /' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO seo_overrides (path, title, description, keywords, h1, intro, canonical, og_image, image_alt, noindex, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(path) DO UPDATE SET title = excluded.title, description = excluded.description, keywords = excluded.keywords,
         h1 = excluded.h1, intro = excluded.intro, canonical = excluded.canonical, og_image = excluded.og_image,
         image_alt = excluded.image_alt, noindex = excluded.noindex, updated_at = excluded.updated_at, updated_by = excluded.updated_by`
    ).run(
      path,
      nullable(b.title, 200),
      nullable(b.description, 500),
      nullable(b.keywords, 1000),
      nullable(b.h1, 200),
      nullable(b.intro, 5000),
      canonical,
      ogImage,
      nullable(b.image_alt, 300),
      b.noindex ? 1 : 0,
      now,
      req.adminUser?.email ?? null
    );
    logAdminAudit(req.adminUser, 'seo_override_saved', 'seo_override', path, b.noindex ? 'noindex' : 'index');
    res.json({ ok: true, path });
  });

  app.delete('/api/admin/seo/overrides', write, (req, res) => {
    const path = normalizePath(str(req.query.path, 500));
    db.prepare('DELETE FROM seo_overrides WHERE path = ?').run(path);
    logAdminAudit(req.adminUser, 'seo_override_deleted', 'seo_override', path);
    res.json({ ok: true });
  });

  // Articles with their SEO status, for manual editing.
  app.get('/api/admin/seo/articles', read, (req, res) => {
    const q = str(req.query.q, 200);
    const where = q ? 'AND (a.title LIKE ? OR a.id = ? OR a.publisher_name LIKE ?)' : '';
    const params = q ? [`%${q}%`, q, `%${q}%`] : [];
    const rows = db
      .prepare(
        `SELECT a.id, a.title, a.publisher_name, a.category_id, a.published_at,
                (a.ai_summary IS NOT NULL AND TRIM(a.ai_summary) != '') AS has_summary,
                (a.image_url IS NOT NULL AND a.image_broken = 0) AS has_image,
                o.title AS seo_title, o.noindex AS seo_noindex
         FROM articles a LEFT JOIN seo_overrides o ON o.path = '/article/' || a.id
         WHERE a.status = 'published' ${where}
         ORDER BY a.published_at DESC LIMIT 50`
      )
      .all(...params);
    res.json({ articles: rows });
  });

  // ----- Redirects -----
  app.get('/api/admin/seo/redirects', read, (_req, res) => {
    res.json({ redirects: db.prepare('SELECT * FROM seo_redirects ORDER BY created_at DESC').all() });
  });

  app.post('/api/admin/seo/redirects', write, (req, res) => {
    const from = normalizePath(str(req.body?.from_path, 500));
    const to = str(req.body?.to_url, 1000);
    const code = Number(req.body?.status_code) === 302 ? 302 : 301;
    if (!from || from === '/' || from.startsWith('/api') || from.startsWith('/admin')) {
      res.status(400).json({ error: 'From path must be a public path other than /' });
      return;
    }
    if (!/^(https?:\/\/|\/)/.test(to)) {
      res.status(400).json({ error: 'Target must be a path starting with / or an http(s) URL' });
      return;
    }
    if (normalizePath(to) === from) {
      res.status(400).json({ error: 'A redirect cannot point to itself' });
      return;
    }
    try {
      db.prepare('INSERT INTO seo_redirects (from_path, to_url, status_code, created_at, created_by) VALUES (?, ?, ?, ?, ?)').run(
        from,
        to,
        code,
        new Date().toISOString(),
        req.adminUser?.email ?? null
      );
    } catch {
      res.status(409).json({ error: 'A redirect for this path already exists' });
      return;
    }
    db.prepare('DELETE FROM seo_not_found WHERE path = ?').run(from);
    invalidateRedirectCache();
    logAdminAudit(req.adminUser, 'seo_redirect_created', 'seo_redirect', from, `${code} -> ${to}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/seo/redirects/:id', write, (req, res) => {
    db.prepare('DELETE FROM seo_redirects WHERE id = ?').run(Number(req.params.id));
    invalidateRedirectCache();
    logAdminAudit(req.adminUser, 'seo_redirect_deleted', 'seo_redirect', req.params.id);
    res.json({ ok: true });
  });

  // ----- 404 log -----
  app.delete('/api/admin/seo/not-found', write, (req, res) => {
    const path = str(req.query.path, 500);
    if (path) db.prepare('DELETE FROM seo_not_found WHERE path = ?').run(normalizePath(path));
    else db.prepare('DELETE FROM seo_not_found').run();
    logAdminAudit(req.adminUser, 'seo_404_cleared', 'seo_not_found', path || 'all');
    res.json({ ok: true });
  });

  // ----- Backlinks -----
  app.get('/api/admin/seo/backlinks', read, (_req, res) => {
    res.json({ backlinks: db.prepare('SELECT * FROM seo_backlinks ORDER BY updated_at DESC').all() });
  });

  const saveBacklink = (req: Request, res: Response, id?: number) => {
    const b = req.body || {};
    const source = str(b.source_url, 1000);
    const target = str(b.target_url, 1000) || `${getSiteUrl(req)}/`;
    try {
      validateSafeFeedUrl(source);
      new URL(target);
    } catch {
      res.status(400).json({ error: 'Source and target must be public http(s) URLs' });
      return;
    }
    const status = (BACKLINK_STATUSES as readonly string[]).includes(b.status) ? b.status : 'planned';
    const category = (BACKLINK_CATEGORIES as readonly string[]).includes(b.category) ? b.category : 'other';
    const now = new Date().toISOString();
    if (id) {
      db.prepare(
        `UPDATE seo_backlinks SET source_url = ?, source_domain = ?, target_url = ?, anchor_text = ?, category = ?, status = ?,
           contact = ?, notes = ?, updated_at = ? WHERE id = ?`
      ).run(source, domainOf(source), target, nullable(b.anchor_text, 300), category, status, nullable(b.contact, 300), nullable(b.notes, 2000), now, id);
      logAdminAudit(req.adminUser, 'seo_backlink_updated', 'seo_backlink', String(id), source);
    } else {
      const r = db
        .prepare(
          `INSERT INTO seo_backlinks (source_url, source_domain, target_url, anchor_text, category, status, contact, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(source, domainOf(source), target, nullable(b.anchor_text, 300), category, status, nullable(b.contact, 300), nullable(b.notes, 2000), now, now);
      logAdminAudit(req.adminUser, 'seo_backlink_created', 'seo_backlink', String(r.lastInsertRowid), source);
    }
    res.json({ ok: true });
  };

  app.post('/api/admin/seo/backlinks', write, (req, res) => saveBacklink(req, res));
  app.put('/api/admin/seo/backlinks/:id', write, (req, res) => saveBacklink(req, res, Number(req.params.id)));

  app.delete('/api/admin/seo/backlinks/:id', write, (req, res) => {
    db.prepare('DELETE FROM seo_backlinks WHERE id = ?').run(Number(req.params.id));
    logAdminAudit(req.adminUser, 'seo_backlink_deleted', 'seo_backlink', req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/seo/backlinks/:id/check', write, async (req, res) => {
    try {
      const host = new URL(getSiteUrl(req)).hostname;
      res.json(await checkBacklink(Number(req.params.id), host));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Check failed' });
    }
  });

  app.post('/api/admin/seo/backlinks/check-all', write, async (req, res) => {
    const host = new URL(getSiteUrl(req)).hostname;
    const rows = db
      .prepare("SELECT id FROM seo_backlinks WHERE status IN ('outreach','live','nofollow','lost','broken') ORDER BY last_checked_at ASC NULLS FIRST LIMIT 40")
      .all() as Array<{ id: number }>;
    const results = [];
    for (const r of rows) {
      try {
        results.push(await checkBacklink(r.id, host));
      } catch {
        // skip
      }
    }
    logAdminAudit(req.adminUser, 'seo_backlinks_checked', 'seo_backlink', undefined, `${results.length} checked`);
    res.json({ checked: results.length, results });
  });

  app.get('/api/admin/seo/backlinks/export.csv', read, (_req, res) => {
    const rows = db.prepare('SELECT * FROM seo_backlinks ORDER BY id').all() as Array<Record<string, unknown>>;
    const csv = [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(','))].join('\n');
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="nextnews-backlinks.csv"').send(`﻿${csv}`);
  });

  app.post('/api/admin/seo/backlinks/import', write, (req, res) => {
    const text = str(req.body?.csv, 2_000_000).replace(/^﻿/, '');
    const rows = parseCsv(text);
    if (rows.length < 2) {
      res.status(400).json({ error: 'CSV needs a header row and at least one data row' });
      return;
    }
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const idx = (name: string) => header.indexOf(name);
    if (idx('source_url') < 0) {
      res.status(400).json({ error: 'CSV must have a source_url column' });
      return;
    }
    const base = getSiteUrl(req);
    const now = new Date().toISOString();
    const insert = db.prepare(
      `INSERT INTO seo_backlinks (source_url, source_domain, target_url, anchor_text, category, status, contact, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    let imported = 0;
    const errors: string[] = [];
    const tx = db.transaction(() => {
      rows.slice(1, 2001).forEach((r, i) => {
        const get = (name: string) => (idx(name) >= 0 ? (r[idx(name)] || '').trim() : '');
        const source = get('source_url');
        try {
          validateSafeFeedUrl(source);
        } catch {
          errors.push(`Row ${i + 2}: invalid source_url`);
          return;
        }
        const status = (BACKLINK_STATUSES as readonly string[]).includes(get('status')) ? get('status') : 'planned';
        const category = (BACKLINK_CATEGORIES as readonly string[]).includes(get('category')) ? get('category') : 'other';
        insert.run(source, domainOf(source), get('target_url') || `${base}/`, get('anchor_text') || null, category, status, get('contact') || null, get('notes') || null, now, now);
        imported++;
      });
    });
    tx();
    logAdminAudit(req.adminUser, 'seo_backlinks_imported', 'seo_backlink', undefined, `${imported} rows`);
    res.json({ ok: true, imported, errors: errors.slice(0, 50) });
  });
}
