export type PublisherType =
  | 'national_newspaper'
  | 'online_portal'
  | 'tv_portal'
  | 'digital_native'
  | 'regional_district'
  | 'business_economy'
  | 'sports'
  | 'technology'
  | 'entertainment'
  | 'english_portal'
  | 'international';

export interface Article {
  id: string;
  slug: string;
  title: string;
  ai_summary: string | null;
  key_facts: string[];
  entities: string[];
  publisher_id: string;
  publisher_name: string;
  publisher_slug?: string;
  publisher_logo?: string;
  publisher_logo_url?: string | null;
  publisher_website?: string;
  original_url: string;
  image_url: string | null;
  image_credit: string | null;
  image_source_type?: string;
  image_caption?: string | null;
  image_broken?: number;
  language: string;
  category_id: string;
  subtopic?: string | null;
  division_id: string | null;
  district_id: string | null;
  cluster_id: string | null;
  cluster_conflict_summary?: string | null;
  cluster_topic_title?: string | null;
  event_date: string | null;
  published_at: string;
  updated_at: string;
  is_breaking: boolean;
  breaking_priority: number;
  is_featured: boolean;
  verification_status: string;
  confidence_score: number;
  review_reasons: string[];
  status: string;
  view_count: number;
  share_count: number;
  reading_time_minutes: number;
  ai_labelled: boolean;
  license_mode?: string;
  license_notes?: string;
}

export interface Publisher {
  id: string;
  slug: string;
  name: string;
  name_bn: string;
  website_url: string;
  feed_url?: string;
  feed_type?: string;
  publisher_type?: PublisherType | string;
  logo_text: string;
  logo_url?: string | null;
  logo_visible?: number;
  logo_display_order?: number;
  is_priority?: number;
  image_permission?: string;
  language: string;
  categories_json?: string;
  license_mode: string;
  license_notes?: string;
  poll_interval_minutes?: number;
  is_active?: number;
  connection_health: string;
  requires_reauth?: number;
  last_fetched_at: string | null;
  last_success_at?: string | null;
  latest_article_at?: string | null;
  created_at?: string | null;
  last_error?: string | null;
  retry_count?: number;
  total_collected: number;
  published_articles_count?: number;
  image_articles_count?: number;
}

export interface CoverageStats {
  totalConnectedPublishers: number;
  activeHealthySources: number;
  newsCollectedToday: number;
  latestUpdatesLast24h: number;
  totalPublishedArticles: number;
  availableCategories: number;
  articlesWithOriginalImages: number;
}

export interface AdCreativeImage {
  id: string;
  url: string;
  sizePreset: string;
  width: number;
  height: number;
  device: 'all' | 'desktop' | 'tablet' | 'mobile';
  alt?: string;
}

export interface AdCampaignPublic {
  id: string;
  title: string;
  placement_id: string;
  target_url: string;
  banner_image_url: string | null;
  creatives?: AdCreativeImage[];
  animation_style?: 'fade_slide' | 'ken_burns' | 'pulse_glow' | 'flip_cards';
  slide_interval_ms?: number;
  headline_bn: string;
  headline_en?: string | null;
  cta_label_bn: string;
  cta_label_en?: string | null;
  is_sponsored_content: number;
  company_name: string;
}

export interface AdInquiry {
  id: string;
  company_name: string;
  contact_name: string;
  contact_email: string;
  phone: string | null;
  website_url: string | null;
  placement_id: string;
  preferred_size: string;
  headline: string | null;
  message: string;
  duration_days: number;
  budget_bdt: number;
  status: string;
  email_notified: number;
  notify_recipient: string | null;
  created_at: string;
}

export interface PromoCampaign {
  id: string;
  name: string;
  promo_banner_text: string | null;
  target_path: string;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  twoFactorEnabled: boolean;
}

export interface FounderProfile {
  id: string;
  full_name: string;
  full_name_bn: string;
  designation: string;
  designation_bn: string;
  short_bio: string;
  short_bio_bn: string;
  detailed_bio: string;
  detailed_bio_bn: string;
  background: string;
  background_bn: string;
  vision: string;
  vision_bn: string;
  image_url: string | null;
  image_alt: string;
  crop_position: string;
  frame_style: 'rounded' | 'circle' | 'square';
  social_links: {
    linkedin?: string;
    facebook?: string;
    x?: string;
    email?: string;
    website?: string;
  };
  is_enabled: boolean;
  display_order: number;
  updated_at: string;
}

export interface AboutSectionItem {
  id: string;
  section_key: string;
  title_bn: string;
  title_en: string;
  body_bn: string;
  body_en: string;
  is_visible: boolean;
  display_order: number;
  updated_at: string;
}

export interface CategoryItem {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  descriptionBn?: string;
  descriptionEn?: string;
  showInTopNav?: boolean;
  isVisible?: boolean;
  displayOrder?: number;
  seoTitle?: string;
  seoDescription?: string;
}

export interface MediaAsset {
  id: string;
  filename: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  category: string;
  alt_text: string;
  attribution: string;
  license_info: string;
  crop_position: string;
  url: string;
  created_at: string;
}

export interface PublicBootstrapData {
  articles: Article[];
  publishers: Publisher[];
  coverageStats: CoverageStats;
  categories: CategoryItem[];
  divisions: Array<{ id: string; nameBn: string; nameEn: string; mapX: number; mapY: number }>;
  districts: Array<{ id: string; nameBn: string; nameEn: string; divisionId: string; aliases: string[] }>;
  ads: AdCampaignPublic[];
  promoCampaigns: PromoCampaign[];
  settings: Record<string, string>;
  founderProfile: FounderProfile | null;
  aboutSections: AboutSectionItem[];
}
