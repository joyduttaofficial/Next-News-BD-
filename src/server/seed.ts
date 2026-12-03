import { AD_PLACEMENTS, NEWS_CATEGORIES, RBAC_ROLES } from '../shared/bangladeshData';
import { DEFAULT_HOMEPAGE_SECTIONS, inferTechEduSubtopic } from '../shared/platformHelpers';
import { db } from './db';

export function seedInitialData(): void {
  const now = new Date();
  const iso = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60 * 1000).toISOString();

  // 1. Seed / Synchronize RBAC Roles (10+ roles)
  const upsertRole = db.prepare(
    `INSERT INTO admin_roles (id, name, description, permissions_json) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, permissions_json = excluded.permissions_json`
  );
  for (const role of RBAC_ROLES) {
    upsertRole.run(role.id, role.name, role.description, JSON.stringify(role.permissions));
  }

  // 2. Seed Ad Placements
  const insertPlacement = db.prepare(
    'INSERT OR IGNORE INTO ad_placements (id, name, size, location, is_enabled, network_provider) VALUES (?, ?, ?, ?, 1, ?)'
  );
  for (const slot of AD_PLACEMENTS) {
    insertPlacement.run(slot.id, slot.name, slot.size, slot.location, 'direct');
  }

  // 3. Upsert Comprehensive Bangladeshi & International News Publisher Directory (23 Sources across 11 Publisher Types)
  const publishers = [
    {
      id: 'pub_prothomalo',
      slug: 'prothom-alo',
      name: 'Prothom Alo',
      nameBn: 'প্রথম আলো',
      websiteUrl: 'https://www.prothomalo.com',
      feedUrl: 'https://www.prothomalo.com/feed',
      publisherType: 'national_newspaper',
      logoText: 'PA',
      logoOrder: 1,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['bangladesh', 'politics', 'economy', 'sports', 'entertainment'],
      licenseMode: 'summary_only',
      licenseNotes: 'RSS headline + original photo metadata & concise summary with mandatory link-back.',
      interval: 2,
    },
    {
      id: 'pub_dailystar',
      slug: 'the-daily-star',
      name: 'The Daily Star',
      nameBn: 'দ্য ডেইলি স্টার',
      websiteUrl: 'https://www.thedailystar.net',
      feedUrl: 'https://www.thedailystar.net/frontpage/rss.xml',
      publisherType: 'english_portal',
      logoText: 'DS',
      logoOrder: 2,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['bangladesh', 'economy', 'international', 'opinion'],
      licenseMode: 'summary_only',
      licenseNotes: 'Attributed metadata & neutral digest; full text remains on publisher site.',
      interval: 5,
    },
    {
      id: 'pub_banglatribune',
      slug: 'bangla-tribune',
      name: 'Bangla Tribune',
      nameBn: 'বাংলা ট্রিবিউন',
      websiteUrl: 'https://www.banglatribune.com',
      feedUrl: 'https://www.banglatribune.com/feed/',
      publisherType: 'online_portal',
      logoText: 'BT',
      logoOrder: 3,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['bangladesh', 'politics', 'districts', 'entertainment'],
      licenseMode: 'summary_only',
      licenseNotes: 'Official RSS feed with embedded original thumbnails and source attribution.',
      interval: 2,
    },
    {
      id: 'pub_dhakatribune',
      slug: 'dhaka-tribune',
      name: 'Dhaka Tribune',
      nameBn: 'ঢাকা ট্রিবিউন',
      websiteUrl: 'https://www.dhakatribune.com',
      feedUrl: 'https://www.dhakatribune.com/feed/',
      publisherType: 'national_newspaper',
      logoText: 'DT',
      logoOrder: 4,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['bangladesh', 'economy', 'sports', 'technology'],
      licenseMode: 'summary_only',
      licenseNotes: 'RSS summary + multi-source verification.',
      interval: 5,
    },
    {
      id: 'pub_jagonews24',
      slug: 'jagonews24',
      name: 'Jagonews24',
      nameBn: 'জাগো নিউজ২৪',
      websiteUrl: 'https://www.jagonews24.com',
      feedUrl: 'https://www.jagonews24.com/rss/rss.xml',
      publisherType: 'online_portal',
      logoText: 'JN24',
      logoOrder: 5,
      imagePermission: 'rss_only',
      language: 'bn',
      categories: ['bangladesh', 'districts', 'politics', 'sports'],
      licenseMode: 'summary_only',
      licenseNotes: 'High-frequency national and 64-district breaking RSS feed.',
      interval: 2,
    },
    {
      id: 'pub_channeli',
      slug: 'channel-i-online',
      name: 'Channel i Online',
      nameBn: 'চ্যানেল আই অনলাইন',
      websiteUrl: 'https://www.channelionline.com',
      feedUrl: 'https://www.channelionline.com/feed/',
      publisherType: 'tv_portal',
      logoText: 'CHi',
      logoOrder: 6,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['bangladesh', 'entertainment', 'sports', 'politics'],
      licenseMode: 'summary_only',
      licenseNotes: 'Television broadcast digital newsroom RSS feed.',
      interval: 5,
    },
    {
      id: 'pub_sarabangla',
      slug: 'sarabangla',
      name: 'Sarabangla.net',
      nameBn: 'সারাবাংলা.নেট',
      websiteUrl: 'https://sarabangla.net',
      feedUrl: 'https://sarabangla.net/feed/',
      publisherType: 'digital_native',
      logoText: 'SB',
      logoOrder: 7,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['bangladesh', 'politics', 'economy', 'opinion'],
      licenseMode: 'summary_only',
      licenseNotes: 'Digital-native Bangladeshi news portal RSS feed.',
      interval: 5,
    },
    {
      id: 'pub_arthosuchak',
      slug: 'arthosuchak',
      name: 'Arthosuchak',
      nameBn: 'অর্থসূচক',
      websiteUrl: 'https://www.arthosuchak.com',
      feedUrl: 'https://www.arthosuchak.com/feed/',
      publisherType: 'business_economy',
      logoText: 'AS',
      logoOrder: 8,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['economy', 'bangladesh', 'technology'],
      licenseMode: 'summary_only',
      licenseNotes: 'Capital market, banking, and economic news portal.',
      interval: 5,
    },
    {
      id: 'pub_prothomalo_en',
      slug: 'prothom-alo-english',
      name: 'Prothom Alo English',
      nameBn: 'প্রথম আলো ইংরেজি',
      websiteUrl: 'https://en.prothomalo.com',
      feedUrl: 'https://en.prothomalo.com/feed',
      publisherType: 'english_portal',
      logoText: 'PAE',
      logoOrder: 9,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['bangladesh', 'international', 'economy', 'sports'],
      licenseMode: 'summary_only',
      licenseNotes: 'English edition RSS feed with direct link-back.',
      interval: 5,
    },
    {
      id: 'pub_dailystar_biz',
      slug: 'daily-star-business',
      name: 'The Daily Star Business',
      nameBn: 'ডেইলি স্টার বিজনেস',
      websiteUrl: 'https://www.thedailystar.net/business',
      feedUrl: 'https://www.thedailystar.net/business/rss.xml',
      publisherType: 'business_economy',
      logoText: 'DSB',
      logoOrder: 10,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['economy', 'bangladesh'],
      licenseMode: 'summary_only',
      licenseNotes: 'Dedicated economy & trade section feed.',
      interval: 5,
    },
    {
      id: 'pub_dailystar_sports',
      slug: 'daily-star-sports',
      name: 'The Daily Star Sports',
      nameBn: 'ডেইলি স্টার স্পোর্টস',
      websiteUrl: 'https://www.thedailystar.net/sports',
      feedUrl: 'https://www.thedailystar.net/sports/rss.xml',
      publisherType: 'sports',
      logoText: 'DSS',
      logoOrder: 11,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['sports'],
      licenseMode: 'summary_only',
      licenseNotes: 'Cricket, football, and national sports desk feed.',
      interval: 5,
    },
    {
      id: 'pub_dailystar_tech',
      slug: 'daily-star-tech',
      name: 'The Daily Star Tech',
      nameBn: 'ডেইলি স্টার টেক',
      websiteUrl: 'https://www.thedailystar.net/tech-startup',
      feedUrl: 'https://www.thedailystar.net/tech-startup/rss.xml',
      publisherType: 'technology',
      logoText: 'DST',
      logoOrder: 12,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['technology', 'education'],
      licenseMode: 'summary_only',
      licenseNotes: 'Startup, ICT, and technology desk feed.',
      interval: 10,
    },
    {
      id: 'pub_azadi',
      slug: 'dainik-azadi',
      name: 'Dainik Azadi',
      nameBn: 'দৈনিক আজাদী',
      websiteUrl: 'https://dainikazadi.net',
      feedUrl: 'https://dainikazadi.net/feed/',
      publisherType: 'regional_district',
      logoText: 'AZ',
      logoOrder: 13,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['districts', 'bangladesh', 'education', 'health'],
      licenseMode: 'summary_only',
      licenseNotes: 'Chattogram regional daily newspaper RSS feed.',
      interval: 10,
    },
    {
      id: 'pub_purbokone',
      slug: 'dainik-purbokone',
      name: 'Dainik Purbokone',
      nameBn: 'দৈনিক পূর্বকোণ',
      websiteUrl: 'https://dainikpurbokone.net',
      feedUrl: 'https://dainikpurbokone.net/feed/',
      publisherType: 'regional_district',
      logoText: 'PK',
      logoOrder: 14,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['districts', 'bangladesh', 'economy'],
      licenseMode: 'summary_only',
      licenseNotes: 'Chattogram division regional daily RSS feed.',
      interval: 10,
    },
    {
      id: 'pub_bd24live_bn',
      slug: 'bd24live-bangla',
      name: 'BD24Live Bangla',
      nameBn: 'বিডি২৪লাইভ',
      websiteUrl: 'https://www.bd24live.com/bangla',
      feedUrl: 'https://www.bd24live.com/bangla/feed/',
      publisherType: 'digital_native',
      logoText: 'BD24',
      logoOrder: 15,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['bangladesh', 'entertainment', 'technology'],
      licenseMode: 'summary_only',
      licenseNotes: 'Digital news portal RSS feed.',
      interval: 5,
    },
    {
      id: 'pub_zoombangla',
      slug: 'zoombangla-news',
      name: 'ZoomBangla News',
      nameBn: 'জুমবাংলা নিউজ',
      websiteUrl: 'https://inews.zoombangla.com',
      feedUrl: 'https://inews.zoombangla.com/feed/',
      publisherType: 'entertainment',
      logoText: 'ZB',
      logoOrder: 16,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['entertainment', 'education', 'health', 'technology'],
      licenseMode: 'summary_only',
      licenseNotes: 'Entertainment, lifestyle, education, and technology RSS feed.',
      interval: 10,
    },
    {
      id: 'pub_bbcbangla',
      slug: 'bbc-news-bangla',
      name: 'BBC News Bangla',
      nameBn: 'বিবিসি বাংলা',
      websiteUrl: 'https://www.bbc.com/bengali',
      feedUrl: 'https://feeds.bbci.co.uk/bengali/rss.xml',
      publisherType: 'international',
      logoText: 'BBC',
      logoOrder: 17,
      imagePermission: 'rss_only',
      language: 'bn',
      categories: ['international', 'bangladesh', 'health', 'technology'],
      licenseMode: 'summary_only',
      licenseNotes: 'International public broadcaster RSS feed with direct link-back.',
      interval: 5,
    },
    {
      id: 'pub_voabangla',
      slug: 'voa-bangla',
      name: 'VOA Bangla',
      nameBn: 'ভয়েস অব আমেরিকা বাংলা',
      websiteUrl: 'https://www.voabangla.com',
      feedUrl: 'https://www.voabangla.com/api/epiqq',
      publisherType: 'international',
      logoText: 'VOA',
      logoOrder: 18,
      imagePermission: 'rss_only',
      language: 'bn',
      categories: ['international', 'bangladesh', 'health', 'education'],
      licenseMode: 'summary_only',
      licenseNotes: 'VOA Bangla official syndicated RSS feed.',
      interval: 10,
    },
    {
      id: 'pub_dwbangla',
      slug: 'dw-bangla',
      name: 'DW Bangla',
      nameBn: 'ডয়চে ভেলে বাংলা',
      websiteUrl: 'https://www.dw.com/bn',
      feedUrl: 'https://rss.dw.com/rdf/rss-ben-all',
      publisherType: 'international',
      logoText: 'DW',
      logoOrder: 19,
      imagePermission: 'og_permitted',
      language: 'bn',
      categories: ['international', 'technology', 'education', 'health'],
      licenseMode: 'summary_only',
      licenseNotes: 'Deutsche Welle Bengali official RSS feed.',
      interval: 10,
    },
    {
      id: 'pub_aljazeera',
      slug: 'al-jazeera',
      name: 'Al Jazeera',
      nameBn: 'আল জাজিরা',
      websiteUrl: 'https://www.aljazeera.com',
      feedUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
      publisherType: 'international',
      logoText: 'AJ',
      logoOrder: 20,
      imagePermission: 'og_permitted',
      language: 'en',
      categories: ['international', 'economy', 'politics'],
      licenseMode: 'summary_only',
      licenseNotes: 'Global RSS headlines with OG attribution.',
      interval: 10,
    },
    {
      id: 'pub_bdnews24',
      slug: 'bdnews24',
      name: 'bdnews24.com',
      nameBn: 'বিডিনিউজ২৪',
      websiteUrl: 'https://bangla.bdnews24.com',
      feedUrl: 'https://bangla.bdnews24.com/?widgetName=rssfeed&widgetId=1151&getXmlFeed=true',
      publisherType: 'online_portal',
      logoText: 'BN24',
      logoOrder: 21,
      imagePermission: 'rss_only',
      language: 'bn',
      categories: ['bangladesh', 'politics', 'crime', 'health'],
      licenseMode: 'summary_only',
      licenseNotes: 'Requires partner XML feed / API configuration.',
      interval: 10,
    },
    {
      id: 'pub_jugantor',
      slug: 'jugantor',
      name: 'Jugantor',
      nameBn: 'যুগান্তর',
      websiteUrl: 'https://www.jugantor.com',
      feedUrl: 'https://www.jugantor.com/feed/rss.xml',
      publisherType: 'national_newspaper',
      logoText: 'JG',
      logoOrder: 22,
      imagePermission: 'headline_only',
      language: 'bn',
      categories: ['bangladesh', 'districts', 'education', 'entertainment'],
      licenseMode: 'headline_link',
      licenseNotes: 'Partner authorization required when Cloudflare/WAF restricts direct feed fetch.',
      interval: 10,
    },
    {
      id: 'pub_ittefaq',
      slug: 'daily-ittefaq',
      name: 'The Daily Ittefaq',
      nameBn: 'দৈনিক ইত্তেফাক',
      websiteUrl: 'https://www.ittefaq.com.bd',
      feedUrl: 'https://www.ittefaq.com.bd/rss.xml',
      publisherType: 'national_newspaper',
      logoText: 'IT',
      logoOrder: 23,
      imagePermission: 'headline_only',
      language: 'bn',
      categories: ['bangladesh', 'politics', 'districts', 'opinion'],
      licenseMode: 'summary_only',
      licenseNotes: 'National & district reporting attribution; requires partner RSS token if restricted.',
      interval: 10,
    },
  ];

  const LOCAL_LOGO_BY_SLUG: Record<string, string> = {
    'prothom-alo': '/logos/prothom-alo.svg',
    'the-daily-star': '/logos/the-daily-star.svg',
    'bangla-tribune': '/logos/bangla-tribune.png',
    'dhaka-tribune': '/logos/dhaka-tribune.png',
    'jagonews24': '/logos/jagonews24.png',
    'channel-i-online': '/logos/channel-i-online.png',
    'sarabangla': '/logos/sarabangla.png',
    'arthosuchak': '/logos/arthosuchak.png',
    'prothom-alo-english': '/logos/prothom-alo-english.png',
    'daily-star-business': '/logos/daily-star-business.svg',
    'daily-star-sports': '/logos/daily-star-sports.svg',
    'daily-star-tech': '/logos/daily-star-tech.svg',
    'dainik-azadi': '/logos/dainik-azadi.png',
    'dainik-purbokone': '/logos/dainik-purbokone.png',
    'bd24live-bangla': '/logos/bd24live-bangla.png',
    'zoombangla-news': '/logos/zoombangla-news.png',
    'bbc-news-bangla': '/logos/bbc-news-bangla.png',
    'voa-bangla': '/logos/voa-bangla.svg',
    'dw-bangla': '/logos/dw-bangla.png',
    'al-jazeera': '/logos/al-jazeera.png',
    'bdnews24': '/logos/bdnews24.png',
    'jugantor': '/logos/jugantor.png',
    'daily-ittefaq': '/logos/daily-ittefaq.png',
  };

  const upsertPub = db.prepare(
    `INSERT INTO publishers (
      id, slug, name, name_bn, website_url, feed_url, feed_type, publisher_type, logo_text, logo_url,
      logo_visible, logo_display_order, image_permission, language,
      categories_json, license_mode, license_notes, poll_interval_minutes,
      is_active, connection_health, last_fetched_at, total_collected, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'rss', ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', NULL, 0, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = COALESCE(publishers.slug, excluded.slug),
      publisher_type = excluded.publisher_type,
      image_permission = excluded.image_permission,
      logo_url = COALESCE(NULLIF(publishers.logo_url, ''), excluded.logo_url),
      logo_display_order = CASE WHEN publishers.logo_display_order = 100 THEN excluded.logo_display_order ELSE publishers.logo_display_order END,
      feed_url = CASE
        WHEN publishers.id = 'pub_dhakatribune' AND publishers.feed_url = 'https://www.dhakatribune.com/feed' THEN excluded.feed_url
        ELSE publishers.feed_url
      END`
  );
  for (const p of publishers) {
    upsertPub.run(
      p.id,
      p.slug,
      p.name,
      p.nameBn,
      p.websiteUrl,
      p.feedUrl,
      p.publisherType,
      p.logoText,
      LOCAL_LOGO_BY_SLUG[p.slug] || null,
      p.logoOrder,
      p.imagePermission,
      p.language,
      JSON.stringify(p.categories),
      p.licenseMode,
      p.licenseNotes,
      p.interval,
      iso(120)
    );
  }

  // Seed default Priority 10 flags if none marked yet
  const priorityCount = (db.prepare('SELECT COUNT(*) as cnt FROM publishers WHERE is_priority = 1').get() as { cnt: number }).cnt;
  if (priorityCount === 0) {
    db.prepare('UPDATE publishers SET is_priority = 1 WHERE logo_display_order <= 10').run();
  }

  // Seed dynamic categories table idempotently
  const insertCategory = db.prepare(
    `INSERT OR IGNORE INTO categories (
      id, slug, name_bn, name_en, description_bn, description_en, show_in_top_nav, is_visible, display_order, updated_at
    ) VALUES (?, ?, ?, ?, '', '', ?, 1, ?, ?)`
  );
  NEWS_CATEGORIES.forEach((c, idx) => {
    insertCategory.run(c.id, c.slug, c.nameBn, c.nameEn, c.showInTopNav ? 1 : 0, idx + 1, iso(500));
  });

  // Backfill subtopics on existing technology & education rows
  const subRows = db
    .prepare("SELECT id, category_id, title, ai_summary, original_url FROM articles WHERE category_id IN ('technology', 'education') AND subtopic IS NULL")
    .all() as Array<{ id: string; category_id: string; title: string; ai_summary: string | null; original_url: string }>;
  const subStmt = db.prepare('UPDATE articles SET subtopic = ? WHERE id = ?');
  for (const sr of subRows) {
    const st = inferTechEduSubtopic(sr.category_id, sr.title, sr.ai_summary || '', sr.original_url);
    if (st) subStmt.run(st, sr.id);
  }

  // Seed default site settings idempotently
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  const defaultSettings: Array<[string, string]> = [
    ['site_name', 'NEXT NEWS BD'],
    ['site_title', 'NEXT NEWS BD — বাংলাদেশের এআই-চালিত জাতীয় সংবাদ প্ল্যাটফর্ম'],
    ['site_tagline_bn', 'দ্রুত, নির্ভুল ও বহু-উৎস যাচাইকৃত জাতীয় ও আন্তর্জাতিক সংবাদ'],
    ['site_tagline_en', 'AI-Powered National & International News Aggregation Platform'],
    ['seo_description', 'জাতীয়, রাজনীতি, অর্থনীতি, খেলাধুলা, আন্তর্জাতিক ও ৬৪ জেলার সর্বশেষ সংবাদ ও যাচাইকৃত বিশ্লেষণ।'],
    ['seo_title_template', '{title} | NEXT NEWS BD'],
    ['site_url', ''],
    ['contact_email', 'newsdesk@nextnewsbd.com'],
    ['contact_phone', ''],
    ['office_address_bn', 'ঢাকা, বাংলাদেশ'],
    ['office_address_en', 'Dhaka, Bangladesh'],
    ['footer_copyright_bn', '© ২০২৬ NEXT NEWS BD — সর্বস্বত্ব সংরক্ষিত। সকল প্রকাশিত সংবাদের মূল স্বত্ব সংশ্লিষ্ট সংবাদমাধ্যমের।'],
    ['footer_copyright_en', '© 2026 NEXT NEWS BD — All rights reserved. Original journalism remains property of respective publishers.'],
    ['social_facebook', ''],
    ['social_x', ''],
    ['social_youtube', ''],
    ['social_linkedin', ''],
    ['brand_logo_url', ''],
    ['favicon_url', ''],
    ['brand_primary_color', '#0B192C'],
    ['brand_accent_color', '#C8102E'],
    ['font_bengali', 'Hind Siliguri'],
    ['font_english', 'Plus Jakarta Sans'],
    ['font_size_base', '16px'],
    ['header_show_clock', 'true'],
    ['header_show_search', 'true'],
    ['header_show_lang_toggle', 'true'],
    ['header_show_theme_toggle', 'true'],
    ['footer_show_publishers', 'true'],
    ['footer_show_powered_by', 'true'],
    ['homepage_sections_json', JSON.stringify(DEFAULT_HOMEPAGE_SECTIONS)],
    ['articles_per_page', '24'],
    ['maintenance_mode', 'false'],
    ['maintenance_message_bn', 'প্ল্যাটফর্মের জরুরি কারিগরি উন্নয়ন চলছে। কিছুক্ষণের মধ্যেই আমরা ফিরছি।'],
    ['maintenance_message_en', 'Scheduled maintenance is currently underway. NEXT NEWS BD will return shortly.'],
    ['staff_login_enabled', 'true'],
    ['session_timeout_hours', '12'],
    ['rss_global_interval_override', '0'],
    ['notify_on_feed_failure', 'true'],
    ['notify_on_ad_inquiry', 'true'],
    ['notify_on_contact', 'true'],
    ['notify_on_correction', 'true'],
    ['breaking_ticker_enabled', 'true'],
    ['ai_auto_summarize', 'true'],
    ['analytics_retention_days', '90'],
    ['ads_enabled', 'true'],
    ['logo_slider_enabled', 'true'],
    ['logo_slider_speed', '38'],
    ['logo_slider_pause_hover', 'true'],
    ['ad_notify_email', process.env.AD_NOTIFY_EMAIL || 'modernclothstore1983@gmail.com'],
    ['ad_google_form_url', ''],
  ];
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v, iso(500));
  }

  // Upgrade legacy default homepage section order once (if admin has not customized it)
  try {
    const existingHomeOrder = db
      .prepare("SELECT value FROM site_settings WHERE key = 'homepage_sections_json'")
      .get() as { value: string } | undefined;
    if (existingHomeOrder?.value) {
      const parsed = JSON.parse(existingHomeOrder.value) as Array<{ id: string }>;
      const legacyIds = 'logo_slider,hero,breaking_ticker,quick_actions,coverage_stats,live_search,multi_source,category_sections,more_publishers';
      if (Array.isArray(parsed) && parsed.map((p) => p.id).join(',') === legacyIds) {
        db.prepare("UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'homepage_sections_json'").run(
          JSON.stringify(DEFAULT_HOMEPAGE_SECTIONS),
          new Date().toISOString()
        );
      }
    }
  } catch {
    // ignore malformed JSON
  }

  // Seed default Founder Profile idempotently (editable in Super Admin -> Website Content -> About Us -> Founder Profile)
  db.prepare(
    `INSERT OR IGNORE INTO founder_profiles (
      id, full_name, full_name_bn, designation, designation_bn,
      short_bio, short_bio_bn, detailed_bio, detailed_bio_bn,
      background, background_bn, vision, vision_bn,
      image_url, image_alt, crop_position, frame_style, social_links_json,
      is_enabled, display_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
  ).run(
    'founder_primary',
    'Joy Dutta',
    'জয় দত্ত',
    'Founder & Lead Technology Architect — Modern Innovix',
    'প্রযুক্তিগত নির্মাতা, প্রতিষ্ঠাতা ও প্রধান সফটওয়্যার আর্কিটেক্ট — Modern Innovix',
    'Founder of NEXT NEWS BD and Lead Architect at Modern Innovix, building transparent Bangladeshi digital media intelligence.',
    'NEXT NEWS BD-এর প্রযুক্তিগত নির্মাতা ও Modern Innovix-এর প্রতিষ্ঠাতা। বাংলাদেশের ডিজিটাল সংবাদ ও প্রযুক্তিকে স্বচ্ছ ও গতিশীল করতে কাজ করছেন।',
    'Joy Dutta leads Modern Innovix with a focus on real-time Bengali & English journalism aggregation, ethical publisher attribution, AI-assisted fact clustering, and high-availability web platforms tailored for Bangladesh.',
    'জয় দত্ত বাংলাদেশের তথ্যপ্রযুক্তি ও ডিজিটাল গণমাধ্যম অবকাঠামো উন্নয়নে কাজ করছেন। তাঁর নেতৃত্বে Modern Innovix তৈরি করেছে NEXT NEWS BD — যেখানে মূল প্রকাশকের স্বত্ব ও লিংক অক্ষুণ্ণ রেখে দ্রুততম সময়ে যাচাইকৃত সংবাদ পাঠকের কাছে পৌঁছানো হয়।',
    'Software Architecture, Newsroom Automation, Full-Stack Web Engineering & Applied AI Systems',
    'সফটওয়্যার আর্কিটেকচার, নিউজরুম অটোমেশন, ফুল-স্ট্যাক ওয়েব ইঞ্জিনিয়ারিং এবং এআই সিস্টেম ডিজাইন',
    'Building a fast, trustworthy, publisher-respecting news discovery ecosystem connecting Dhaka, all 64 districts, and global science & education.',
    'ঢাকা থেকে ৬৪ জেলা এবং আন্তর্জাতিক বিজ্ঞান, প্রযুক্তি ও শিক্ষাকে যুক্ত করে বাংলাদেশের জন্য একটি বিশ্বস্ত, স্বচ্ছ ও আধুনিক ডিজিটাল সংবাদ ইকোসিস্টেম গড়ে তোলা।',
    null,
    'জয় দত্ত — প্রতিষ্ঠাতা ও প্রযুক্তিগত নির্মাতা, NEXT NEWS BD',
    '50% 20%',
    'rounded',
    JSON.stringify({ email: 'newsdesk@nextnewsbd.com', website: '' }),
    iso(500)
  );

  // Seed default About Us sections idempotently
  const insertAbout = db.prepare(
    `INSERT OR IGNORE INTO about_content (
      id, section_key, title_bn, title_en, body_bn, body_en, is_visible, display_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  const aboutSeed: Array<[string, string, string, string, string, string, number]> = [
    [
      'about_hero',
      'hero',
      'তথ্যের নতুন দিগন্ত: দ্রুত, নির্ভুল ও যাচাইকৃত সংবাদের আধুনিক প্ল্যাটফর্ম',
      'A New Horizon of Information: Fast, Accurate & Verified Digital News Intelligence',
      'বর্তমান ডিজিটাল যুগে প্রতিদিন অসংখ্য তথ্যের ভিড়ে আসল ও নির্ভরযোগ্য সংবাদ খুঁজে পাওয়া বেশ চ্যালেঞ্জিং। পাঠকদের এই সমস্যার আধুনিক ও প্রযুক্তিগত সমাধান হিসেবে যাত্রা শুরু করেছে Next News BD (নেক্সট নিউজ বিডি)। এটি বাংলাদেশের অন্যতম আধুনিক, স্বচ্ছ এবং এআই-সমর্থিত সংবাদ এগ্রিগেশন ও মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম।',
      'In today’s fast-moving digital era, finding verified and reliable news amid information overload is challenging. NEXT NEWS BD is Bangladesh’s modern, transparent, AI-assisted news aggregation and media intelligence platform.',
      1,
    ],
    [
      'about_mission',
      'mission',
      'আমাদের লক্ষ্য ও উদ্দেশ্য (Mission)',
      'Our Mission',
      'আমাদের মূল লক্ষ্য হলো দেশের শীর্ষস্থানীয় জাতীয় দৈনিক, টেলিভিশন চ্যানেল, অনলাইন নিউজ পোর্টাল এবং আন্তর্জাতিক সংবাদমাধ্যমগুলোর খবরকে একক প্ল্যাটফর্মে সুশৃঙ্খলভাবে উপস্থাপন করা — যাতে পাঠকরা সহজেই মূল প্রকাশকের সূত্র যাচাই করে নির্ভরযোগ্য সংবাদ পড়তে পারেন।',
      'Our mission is to bring trusted national dailies, TV digital portals, regional outlets, and international newsrooms together cleanly while always linking directly back to the original publisher.',
      2,
    ],
    [
      'about_vision',
      'vision',
      'আমাদের দৃষ্টিভঙ্গি (Vision)',
      'Our Vision',
      'গুজবমুক্ত ও তথ্যসমৃদ্ধ সমাজ বিনির্মাণে পাঠকদের হাতে এমন একটি ডিজিটাল মাধ্যম তুলে দেওয়া, যা বাংলাদেশের ৬৪ জেলা থেকে শুরু করে বিশ্ব অঙ্গনের অর্থনীতি, প্রযুক্তি ও শিক্ষার সংবাদ মুহূর্তেই তুলে ধরে।',
      'To empower readers across all 64 districts of Bangladesh and the diaspora with instant, rumor-free access to national, regional, technology, and global education news.',
      3,
    ],
    [
      'about_coverage',
      'coverage',
      'আমাদের প্রযুক্তি ও সংবাদ কভারেজ',
      'Technology, 64 Districts & Global Coverage',
      'সারা দেশের ৬৪ জেলা, ৮ বিভাগ, জাতীয় রাজনীতি, অর্থনীতি, খেলাধুলা, প্রযুক্তি (AI, বিজ্ঞান, সাইবার নিরাপত্তা) এবং আন্তর্জাতিক শিক্ষা ও গবেষণা — প্রতিটি বিষয় স্বয়ংক্রিয়ভাবে সুশৃঙ্খল ও বহু-উৎস যাচাই কাঠামোয় সংযুক্ত রয়েছে।',
      'Covering all 64 Bangladeshi districts, 8 divisions, politics, economy, sports, technology (AI, science, cybersecurity), and international education & research.',
      4,
    ],
    [
      'about_pledge',
      'pledge',
      'সত্যতা ও কপিরাইটের প্রতি অঙ্গীকার',
      'Accuracy, Attribution & Copyright Commitment',
      'আমরা মূল সংবাদমাধ্যমের কপিরাইট ও মেধাস্বত্বকে সর্বোচ্চ সম্মান করি। প্রতিটি সংবাদের মূল ছবির স্বত্ব সংশ্লিষ্ট প্রকাশকের নামে উল্লেখ থাকে এবং বিস্তারিত পড়ার জন্য পাঠকদের সরাসরি মূল সংবাদ লিংকে পাঠানো হয়।',
      'We strictly respect publisher copyright: headlines, original image credits, and concise metadata link directly to the original publisher without scraping full unlicensed articles.',
      5,
    ],
    [
      'about_powered_by',
      'powered_by',
      'আধুনিক ও বুদ্ধিবৃত্তিক কারিগরি পরিচালনায়: Modern Innovix',
      'Technology & Operations: Modern Innovix',
      'Next News BD সম্পূর্ণরূপে Modern Innovix-এর তত্ত্বাবধানে পরিচালিত একটি প্রযুক্তিগত উদ্যোগ। হাই-অ্যাভেইলেবিলিটি অবকাঠামো, বাংলা-ইংরেজি দ্বিভাষিক সিস্টেম এবং এআই-সহায়ক তথ্য ক্লাস্টারিংয়ের মাধ্যমে প্ল্যাটফর্মটি পরিচালিত হচ্ছে।',
      'NEXT NEWS BD is engineered and operated under Modern Innovix with bilingual Bengali/English support, ethical aggregation pipelines, and real-time analytics.',
      6,
    ],
  ];
  for (const [id, key, tBn, tEn, bBn, bEn, order] of aboutSeed) {
    insertAbout.run(id, key, tBn, tEn, bBn, bEn, order, iso(500));
  }
}

