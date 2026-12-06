// IndexNow: tells Bing, Yandex, Seznam, Naver and other IndexNow engines about
// new articles within minutes instead of waiting for the next crawl.
// https://www.indexnow.org/documentation
//
// - A random key is generated once and stored in seo_settings (internal row).
// - The key file is served at /<key>.txt (see server.ts).
// - Every 10 minutes, articles published since the last successful ping are
//   submitted in one batch (max 10,000 URLs per request; we send up to 1,000).
// Runs only in production so local development never pings search engines.
import crypto from 'crypto';
import { db } from './db';

const KEY_ROW = '_indexnow_key';
const LAST_ROW = '_indexnow_last_published_at';
const STATUS_ROW = '_indexnow_last_status';
const DEFAULT_SITE = 'https://nextnews.moderninnovix.com';

function getRow(key: string): string | null {
  const r = db.prepare('SELECT value FROM seo_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return r?.value ?? null;
}

function setRow(key: string, value: string): void {
  db.prepare(
    'INSERT INTO seo_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  ).run(key, value, new Date().toISOString(), 'indexnow');
}

export function getIndexNowKey(): string {
  let key = getRow(KEY_ROW);
  if (!key || !/^[a-f0-9]{32}$/.test(key)) {
    key = crypto.randomBytes(16).toString('hex');
    setRow(KEY_ROW, key);
  }
  return key;
}

/** Public site origin without a request (APP_URL if valid, else site_url setting, else default). */
export function configuredSiteOrigin(): string {
  const candidates = [process.env.APP_URL || ''];
  try {
    const row = db.prepare("SELECT value FROM site_settings WHERE key = 'site_url'").get() as { value: string } | undefined;
    candidates.push(row?.value || '');
  } catch {
    // table may not exist yet
  }
  for (const c of candidates) {
    const v = c.trim();
    if (!v || /\s/.test(v)) continue;
    try {
      const u = new URL(v);
      if (u.protocol === 'https:' && !u.username && !u.password && !/^(localhost|127\.)/.test(u.hostname)) return u.origin;
    } catch {
      // ignore
    }
  }
  return DEFAULT_SITE;
}

export function getIndexNowStatus(): { key: string; lastPublishedAt: string | null; lastStatus: string | null } {
  return { key: getIndexNowKey(), lastPublishedAt: getRow(LAST_ROW), lastStatus: getRow(STATUS_ROW) };
}

export async function pingIndexNow(): Promise<string> {
  const origin = configuredSiteOrigin();
  const host = new URL(origin).hostname;
  const key = getIndexNowKey();
  // First run: only announce the last 48 hours.
  const since = getRow(LAST_ROW) || new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const rows = db
    .prepare(
      `SELECT id, published_at FROM articles WHERE status = 'published' AND published_at > ?
       ORDER BY published_at ASC LIMIT 1000`
    )
    .all(since) as Array<{ id: string; published_at: string }>;
  if (!rows.length) return 'nothing new';
  const urlList = rows.map((r) => `${origin}/article/${r.id}`);
  urlList.push(`${origin}/`, `${origin}/latest-news`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, keyLocation: `${origin}/${key}.txt`, urlList }),
      signal: ctrl.signal,
    });
    const status = `${new Date().toISOString()} HTTP ${res.status} (${urlList.length} URLs)`;
    setRow(STATUS_ROW, status);
    // 200 = accepted, 202 = accepted pending key check. Anything else: retry next time.
    if (res.status === 200 || res.status === 202) setRow(LAST_ROW, rows[rows.length - 1].published_at);
    return status;
  } catch (err) {
    const status = `${new Date().toISOString()} error: ${err instanceof Error ? err.message : 'failed'}`;
    setRow(STATUS_ROW, status);
    return status;
  } finally {
    clearTimeout(timer);
  }
}

export function startIndexNowWorker(): void {
  if (process.env.NODE_ENV !== 'production' || process.env.INDEXNOW_DISABLED === '1') return;
  getIndexNowKey();
  const run = () => {
    pingIndexNow().catch(() => undefined);
  };
  setTimeout(run, 60 * 1000); // after the site is up and the key file is reachable
  setInterval(run, 10 * 60 * 1000);
}
