import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

/**
 * Where the SQLite database lives.
 *
 * Hostinger runs every deploy from a fresh folder
 * (…/hbuilds/versions/<build-id>/nodejs), so a database inside the project
 * folder would be replaced by the copy committed to git on every deploy,
 * losing admin accounts, collected news and SEO settings. In that layout the
 * database is kept in a persistent folder next to hbuilds instead. Set
 * DATABASE_PATH to choose the location explicitly.
 */
function resolveDbPath(): string {
  const explicit = (process.env.DATABASE_PATH || '').trim();
  if (explicit) return path.resolve(explicit);
  const cwd = process.cwd();
  const bundled = path.resolve(cwd, 'nextnews.db');
  const m = cwd.match(/^(.*)[\\/]hbuilds[\\/]versions[\\/][^\\/]+[\\/]nodejs$/);
  if (!m) return bundled;

  const dataDir = path.join(m[1], 'nextnews-data');
  const target = path.join(dataDir, 'nextnews.db');
  if (fs.existsSync(target)) return target;

  fs.mkdirSync(dataDir, { recursive: true });
  // First start with persistent storage: carry over the most recently used
  // database from earlier build folders, falling back to the bundled copy.
  const versionsDir = path.join(m[1], 'hbuilds', 'versions');
  let source = bundled;
  let newest = 0;
  try {
    for (const dir of fs.readdirSync(versionsDir)) {
      const candidate = path.join(versionsDir, dir, 'nodejs', 'nextnews.db');
      if (candidate === bundled || !fs.existsSync(candidate)) continue;
      const mtime = fs.statSync(candidate).mtimeMs;
      if (mtime > newest) {
        newest = mtime;
        source = candidate;
      }
    }
  } catch {
    // no earlier versions readable
  }
  if (fs.existsSync(source)) {
    // VACUUM INTO makes a consistent copy even if another process has it open.
    const src = new Database(source, { readonly: true, fileMustExist: true });
    try {
      src.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    } finally {
      src.close();
    }
    console.log(`[db] Persistent database created at ${target} from ${source}`);
  }
  return target;
}

export const DB_PATH = resolveDbPath();

export const db = new Database(DB_PATH);

db.pragma('busy_timeout = 5000');
db.pragma('journal_mode = TRUNCATE');
db.pragma('foreign_keys = ON');

function ensureColumn(tableName: string, columnName: string, columnDef: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role_id TEXT NOT NULL REFERENCES admin_roles(id),
      custom_permissions_json TEXT DEFAULT '[]',
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      two_factor_enabled INTEGER DEFAULT 0,
      two_factor_secret TEXT,
      is_active INTEGER DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_agent TEXT
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT NOT NULL,
      success INTEGER NOT NULL,
      attempted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      user_email TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS publishers (
      id TEXT PRIMARY KEY,
      slug TEXT,
      name TEXT NOT NULL,
      name_bn TEXT NOT NULL,
      website_url TEXT NOT NULL,
      feed_url TEXT NOT NULL,
      feed_type TEXT NOT NULL DEFAULT 'rss',
      publisher_type TEXT NOT NULL DEFAULT 'online_portal',
      logo_text TEXT NOT NULL,
      logo_url TEXT,
      logo_visible INTEGER NOT NULL DEFAULT 1,
      logo_display_order INTEGER NOT NULL DEFAULT 100,
      image_permission TEXT NOT NULL DEFAULT 'og_permitted',
      language TEXT NOT NULL DEFAULT 'bn',
      categories_json TEXT NOT NULL DEFAULT '[]',
      license_mode TEXT NOT NULL DEFAULT 'summary_only',
      license_notes TEXT,
      poll_interval_minutes INTEGER NOT NULL DEFAULT 5,
      is_active INTEGER NOT NULL DEFAULT 1,
      connection_health TEXT NOT NULL DEFAULT 'healthy',
      requires_reauth INTEGER NOT NULL DEFAULT 0,
      last_fetched_at TEXT,
      last_success_at TEXT,
      last_error TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      total_collected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS publisher_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      publisher_id TEXT NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      items_fetched INTEGER NOT NULL DEFAULT 0,
      items_inserted INTEGER NOT NULL DEFAULT 0,
      message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS story_clusters (
      id TEXT PRIMARY KEY,
      topic_title_bn TEXT NOT NULL,
      category_id TEXT NOT NULL,
      conflict_summary TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      ai_summary TEXT,
      key_facts_json TEXT DEFAULT '[]',
      entities_json TEXT DEFAULT '[]',
      publisher_id TEXT NOT NULL REFERENCES publishers(id),
      publisher_name TEXT NOT NULL,
      original_url TEXT NOT NULL,
      image_url TEXT,
      image_credit TEXT,
      image_source_type TEXT NOT NULL DEFAULT 'none',
      image_caption TEXT,
      image_checked_at TEXT,
      image_broken INTEGER NOT NULL DEFAULT 0,
      language TEXT NOT NULL DEFAULT 'bn',
      category_id TEXT NOT NULL,
      division_id TEXT,
      district_id TEXT,
      cluster_id TEXT REFERENCES story_clusters(id),
      event_date TEXT,
      published_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_breaking INTEGER NOT NULL DEFAULT 0,
      breaking_priority INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL DEFAULT 'attributed',
      confidence_score REAL DEFAULT 0.75,
      review_reasons_json TEXT DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published',
      view_count INTEGER NOT NULL DEFAULT 0,
      share_count INTEGER NOT NULL DEFAULT 0,
      reading_time_minutes INTEGER NOT NULL DEFAULT 2,
      ai_labelled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_articles_status_pub ON articles(status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category_id, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_district ON articles(district_id, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_cluster ON articles(cluster_id);
    CREATE INDEX IF NOT EXISTS idx_articles_publisher ON articles(publisher_id, published_at DESC);

    CREATE TABLE IF NOT EXISTS article_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
      previous_title TEXT NOT NULL,
      previous_summary TEXT,
      change_note TEXT,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS corrections_requests (
      id TEXT PRIMARY KEY,
      article_id TEXT,
      publisher_name TEXT NOT NULL,
      requester_email TEXT NOT NULL,
      request_type TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      resolution_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_placements (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      size TEXT NOT NULL,
      location TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      network_provider TEXT NOT NULL DEFAULT 'direct'
    );

    CREATE TABLE IF NOT EXISTS advertisers (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      industry TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_campaigns (
      id TEXT PRIMARY KEY,
      advertiser_id TEXT NOT NULL REFERENCES advertisers(id),
      title TEXT NOT NULL,
      placement_id TEXT NOT NULL REFERENCES ad_placements(id),
      target_url TEXT NOT NULL,
      banner_image_url TEXT,
      headline_bn TEXT NOT NULL,
      cta_label_bn TEXT NOT NULL DEFAULT 'বিস্তারিত দেখুন',
      package_name TEXT NOT NULL DEFAULT 'Standard Sponsorship',
      budget_bdt REAL NOT NULL DEFAULT 0,
      cpm_bdt REAL NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      manual_revenue_bdt REAL NOT NULL DEFAULT 0,
      is_sponsored_content INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marketing_campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      channel TEXT NOT NULL,
      utm_source TEXT NOT NULL,
      utm_medium TEXT NOT NULL,
      utm_campaign TEXT NOT NULL,
      target_path TEXT NOT NULL DEFAULT '/',
      promo_banner_text TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      visits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_hash TEXT NOT NULL,
      event_type TEXT NOT NULL,
      page_path TEXT NOT NULL,
      article_id TEXT,
      category_id TEXT,
      publisher_id TEXT,
      division_id TEXT,
      district_id TEXT,
      device_type TEXT NOT NULL DEFAULT 'desktop',
      referrer_source TEXT NOT NULL DEFAULT 'Direct',
      utm_campaign TEXT,
      scroll_depth INTEGER DEFAULT 0,
      duration_seconds INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_analytics_event_type ON analytics_events(event_type, created_at DESC);

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_inquiries (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      phone TEXT,
      website_url TEXT,
      placement_id TEXT NOT NULL,
      preferred_size TEXT NOT NULL,
      headline TEXT,
      message TEXT NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 30,
      budget_bdt REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      email_notified INTEGER NOT NULL DEFAULT 0,
      notify_recipient TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      module TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS founder_profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      full_name_bn TEXT NOT NULL,
      designation TEXT NOT NULL,
      designation_bn TEXT NOT NULL,
      short_bio TEXT NOT NULL,
      short_bio_bn TEXT NOT NULL,
      detailed_bio TEXT NOT NULL,
      detailed_bio_bn TEXT NOT NULL,
      background TEXT NOT NULL,
      background_bn TEXT NOT NULL,
      vision TEXT NOT NULL,
      vision_bn TEXT NOT NULL,
      image_url TEXT,
      image_alt TEXT NOT NULL DEFAULT 'Founder Portrait',
      crop_position TEXT NOT NULL DEFAULT '50% 20%',
      frame_style TEXT NOT NULL DEFAULT 'rounded',
      social_links_json TEXT NOT NULL DEFAULT '{}',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS about_content (
      id TEXT PRIMARY KEY,
      section_key TEXT UNIQUE NOT NULL,
      title_bn TEXT NOT NULL,
      title_en TEXT NOT NULL,
      body_bn TEXT NOT NULL,
      body_en TEXT NOT NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'general',
      alt_text TEXT NOT NULL DEFAULT '',
      attribution TEXT NOT NULL DEFAULT '',
      license_info TEXT NOT NULL DEFAULT '',
      crop_position TEXT NOT NULL DEFAULT '50% 50%',
      data BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backups_log (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      byte_size INTEGER NOT NULL DEFAULT 0,
      integrity_status TEXT NOT NULL DEFAULT 'pending',
      articles_count INTEGER NOT NULL DEFAULT 0,
      publishers_count INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unread',
      admin_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name_bn TEXT NOT NULL,
      name_en TEXT NOT NULL,
      description_bn TEXT DEFAULT '',
      description_en TEXT DEFAULT '',
      show_in_top_nav INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 10,
      seo_title TEXT DEFAULT '',
      seo_description TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rss_job_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_type TEXT NOT NULL,
      publishers_checked INTEGER NOT NULL DEFAULT 0,
      items_inserted INTEGER NOT NULL DEFAULT 0,
      errors_count INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      summary TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Idempotent migrations for pre-existing nextnews.db databases
  ensureColumn('publishers', 'slug', 'TEXT');
  ensureColumn('publishers', 'publisher_type', "TEXT NOT NULL DEFAULT 'online_portal'");
  ensureColumn('publishers', 'logo_url', 'TEXT');
  ensureColumn('publishers', 'logo_visible', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('publishers', 'logo_display_order', 'INTEGER NOT NULL DEFAULT 100');
  ensureColumn('publishers', 'is_priority', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('publishers', 'image_permission', "TEXT NOT NULL DEFAULT 'og_permitted'");
  ensureColumn('publishers', 'requires_reauth', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('publishers', 'last_success_at', 'TEXT');
  ensureColumn('publishers', 'retry_count', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('articles', 'subtopic', 'TEXT');
  ensureColumn('articles', 'image_source_type', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn('articles', 'image_caption', 'TEXT');
  ensureColumn('articles', 'image_checked_at', 'TEXT');
  ensureColumn('articles', 'image_broken', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('analytics_events', 'target_url', 'TEXT');

  ensureColumn('admin_sessions', 'ip_hash', 'TEXT');
  ensureColumn('admin_sessions', 'revoked', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('ad_campaigns', 'creative_images_json', "TEXT DEFAULT '[]'");
  ensureColumn('ad_campaigns', 'animation_style', "TEXT NOT NULL DEFAULT 'fade_slide'");
  ensureColumn('ad_campaigns', 'slide_interval_ms', 'INTEGER NOT NULL DEFAULT 4500');
  ensureColumn('ad_campaigns', 'headline_en', 'TEXT');
  ensureColumn('ad_campaigns', 'cta_label_en', 'TEXT');

  db.exec('CREATE INDEX IF NOT EXISTS idx_publishers_slug ON publishers(slug)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_articles_subtopic ON articles(category_id, subtopic, published_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_analytics_session ON analytics_events(session_hash, article_id, event_type, created_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_media_category ON media_assets(category, created_at DESC)');

  // Never display AI-generated local artwork or unresolvable generic share-logo placeholders as news photographs
  db.prepare(
    "UPDATE articles SET image_url = NULL, image_credit = NULL, image_source_type = 'none', image_broken = 0 WHERE image_url LIKE '/src/assets/images/%' OR image_url LIKE '%ds-logo-share%'"
  ).run();

  // Clamp any future-dated print-edition timestamps so real-time breaking items stay at the top
  const maxAllowedIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const nowClampIso = new Date().toISOString();
  db.prepare('UPDATE articles SET published_at = ? WHERE published_at > ?').run(nowClampIso, maxAllowedIso);
}
