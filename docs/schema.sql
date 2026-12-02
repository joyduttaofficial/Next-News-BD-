-- NEXT NEWS BD — Production PostgreSQL / Supabase Migration Schema
-- Active runtime uses SQLite (nextnews.db) via src/server/db.ts for zero-config execution.
-- Use this schema when migrating to managed PostgreSQL / Supabase.

CREATE TABLE IF NOT EXISTS admin_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES admin_roles(id),
  custom_permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  two_factor_enabled BOOLEAN DEFAULT FALSE,
  two_factor_secret TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT REFERENCES admin_users(id),
  user_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS publishers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  website_url TEXT NOT NULL,
  feed_url TEXT NOT NULL,
  feed_type TEXT NOT NULL DEFAULT 'rss',
  logo_text TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'bn',
  categories_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  license_mode TEXT NOT NULL DEFAULT 'summary_only',
  license_notes TEXT,
  poll_interval_minutes INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  connection_health TEXT NOT NULL DEFAULT 'healthy',
  last_fetched_at TIMESTAMPTZ,
  last_error TEXT,
  total_collected INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS story_clusters (
  id TEXT PRIMARY KEY,
  topic_title_bn TEXT NOT NULL,
  category_id TEXT NOT NULL,
  conflict_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  ai_summary TEXT,
  key_facts_json JSONB DEFAULT '[]'::jsonb,
  entities_json JSONB DEFAULT '[]'::jsonb,
  publisher_id TEXT NOT NULL REFERENCES publishers(id),
  publisher_name TEXT NOT NULL,
  original_url TEXT NOT NULL,
  image_url TEXT,
  image_credit TEXT,
  language TEXT NOT NULL DEFAULT 'bn',
  category_id TEXT NOT NULL,
  division_id TEXT,
  district_id TEXT,
  cluster_id TEXT REFERENCES story_clusters(id),
  event_date TIMESTAMPTZ,
  published_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  is_breaking BOOLEAN NOT NULL DEFAULT FALSE,
  breaking_priority INTEGER NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'attributed',
  confidence_score REAL DEFAULT 0.75,
  review_reasons_json JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'published',
  view_count INTEGER NOT NULL DEFAULT 0,
  share_count INTEGER NOT NULL DEFAULT 0,
  reading_time_minutes INTEGER NOT NULL DEFAULT 2,
  ai_labelled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_articles_status_pub ON articles(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_district ON articles(district_id, published_at DESC);

CREATE TABLE IF NOT EXISTS ad_placements (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  size TEXT NOT NULL,
  location TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  network_provider TEXT NOT NULL DEFAULT 'direct'
);

CREATE TABLE IF NOT EXISTS advertisers (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  industry TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id TEXT PRIMARY KEY,
  advertiser_id TEXT NOT NULL REFERENCES advertisers(id),
  title TEXT NOT NULL,
  placement_id TEXT NOT NULL REFERENCES ad_placements(id),
  target_url TEXT NOT NULL,
  headline_bn TEXT NOT NULL,
  cta_label_bn TEXT NOT NULL DEFAULT 'বিস্তারিত দেখুন',
  budget_bdt NUMERIC(12,2) NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  manual_revenue_bdt NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_sponsored_content BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL PRIMARY KEY,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at DESC);
