export interface CategoryDef {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  showInTopNav?: boolean;
  isVisible?: boolean;
  displayOrder?: number;
  seoTitle?: string;
  seoDescription?: string;
}

export const NEWS_CATEGORIES: CategoryDef[] = [
  { id: 'latest', slug: 'latest', nameBn: 'সর্বশেষ সংবাদ', nameEn: 'Latest', showInTopNav: false },
  { id: 'top', slug: 'top', nameBn: 'আজকের প্রধান খবর', nameEn: 'Top Stories', showInTopNav: false },
  { id: 'bangladesh', slug: 'bangladesh', nameBn: 'বাংলাদেশ', nameEn: 'Bangladesh', showInTopNav: true },
  { id: 'politics', slug: 'politics', nameBn: 'রাজনীতি', nameEn: 'Politics', showInTopNav: true },
  { id: 'economy', slug: 'economy', nameBn: 'অর্থনীতি ও বাণিজ্য', nameEn: 'Economy & Business', showInTopNav: true },
  { id: 'international', slug: 'international', nameBn: 'আন্তর্জাতিক', nameEn: 'International', showInTopNav: true },
  { id: 'sports', slug: 'sports', nameBn: 'খেলাধুলা', nameEn: 'Sports', showInTopNav: true },
  { id: 'entertainment', slug: 'entertainment', nameBn: 'বিনোদন', nameEn: 'Entertainment', showInTopNav: false },
  { id: 'technology', slug: 'technology', nameBn: 'প্রযুক্তি', nameEn: 'Technology', showInTopNav: true },
  { id: 'education', slug: 'education', nameBn: 'শিক্ষা', nameEn: 'Education', showInTopNav: false },
  { id: 'health', slug: 'health', nameBn: 'স্বাস্থ্য', nameEn: 'Health', showInTopNav: false },
  { id: 'crime', slug: 'crime', nameBn: 'অপরাধ ও নিরাপত্তা', nameEn: 'Crime & Security', showInTopNav: false },
  { id: 'districts', slug: 'districts', nameBn: '৬৪ জেলার সংবাদ', nameEn: 'District News', showInTopNav: false },
  { id: 'opinion', slug: 'opinion', nameBn: 'মতামত ও বিশ্লেষণ', nameEn: 'Opinion & Analysis', showInTopNav: false },
];

export interface DistrictDef {
  id: string;
  nameBn: string;
  nameEn: string;
  divisionId: string;
  aliases: string[];
}

export interface DivisionDef {
  id: string;
  nameBn: string;
  nameEn: string;
  mapX: number;
  mapY: number;
}

export const BD_DIVISIONS: DivisionDef[] = [
  { id: 'dhaka', nameBn: 'ঢাকা বিভাগ', nameEn: 'Dhaka', mapX: 165, mapY: 165 },
  { id: 'chattogram', nameBn: 'চট্টগ্রাম বিভাগ', nameEn: 'Chattogram', mapX: 245, mapY: 235 },
  { id: 'rajshahi', nameBn: 'রাজশাহী বিভাগ', nameEn: 'Rajshahi', mapX: 90, mapY: 140 },
  { id: 'khulna', nameBn: 'খুলনা বিভাগ', nameEn: 'Khulna', mapX: 105, mapY: 235 },
  { id: 'sylhet', nameBn: 'সিলেট বিভাগ', nameEn: 'Sylhet', mapX: 250, mapY: 115 },
  { id: 'barishal', nameBn: 'বরিশাল বিভাগ', nameEn: 'Barishal', mapX: 165, mapY: 255 },
  { id: 'rangpur', nameBn: 'রংপুর বিভাগ', nameEn: 'Rangpur', mapX: 100, mapY: 65 },
  { id: 'mymensingh', nameBn: 'ময়মনসিংহ বিভাগ', nameEn: 'Mymensingh', mapX: 170, mapY: 105 },
];

export const BD_DISTRICTS: DistrictDef[] = [
  // Dhaka Division (13)
  { id: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka', divisionId: 'dhaka', aliases: ['ঢাকা', 'dhaka', 'মিরপুর', 'উত্তরা', 'মতিঝিল', 'ধানমন্ডি'] },
  { id: 'gazipur', nameBn: 'গাজীপুর', nameEn: 'Gazipur', divisionId: 'dhaka', aliases: ['গাজীপুর', 'gazipur', 'টঙ্গী'] },
  { id: 'narayanganj', nameBn: 'নারায়ণগঞ্জ', nameEn: 'Narayanganj', divisionId: 'dhaka', aliases: ['নারায়ণগঞ্জ', 'নারায়ণগঞ্জ', 'narayanganj'] },
  { id: 'tangail', nameBn: 'টাঙ্গাইল', nameEn: 'Tangail', divisionId: 'dhaka', aliases: ['টাঙ্গাইল', 'tangail'] },
  { id: 'narsingdi', nameBn: 'নরসিংদী', nameEn: 'Narsingdi', divisionId: 'dhaka', aliases: ['নরসিংদী', 'narsingdi'] },
  { id: 'manikganj', nameBn: 'মানিকগঞ্জ', nameEn: 'Manikganj', divisionId: 'dhaka', aliases: ['মানিকগঞ্জ', 'manikganj'] },
  { id: 'munshiganj', nameBn: 'মুন্সিগঞ্জ', nameEn: 'Munshiganj', divisionId: 'dhaka', aliases: ['মুন্সিগঞ্জ', 'মুন্সীগঞ্জ', 'munshiganj'] },
  { id: 'faridpur', nameBn: 'ফরিদপুর', nameEn: 'Faridpur', divisionId: 'dhaka', aliases: ['ফরিদপুর', 'faridpur'] },
  { id: 'gopalganj', nameBn: 'গোপালগঞ্জ', nameEn: 'Gopalganj', divisionId: 'dhaka', aliases: ['গোপালগঞ্জ', 'gopalganj'] },
  { id: 'madaripur', nameBn: 'মাদারীপুর', nameEn: 'Madaripur', divisionId: 'dhaka', aliases: ['মাদারীপুর', 'madaripur'] },
  { id: 'shariatpur', nameBn: 'শরীয়তপুর', nameEn: 'Shariatpur', divisionId: 'dhaka', aliases: ['শরীয়তপুর', 'শরীয়তপুর', 'shariatpur'] },
  { id: 'rajbari', nameBn: 'রাজবাড়ী', nameEn: 'Rajbari', divisionId: 'dhaka', aliases: ['রাজবাড়ী', 'রাজবাড়ী', 'rajbari'] },
  { id: 'kishoreganj', nameBn: 'কিশোরগঞ্জ', nameEn: 'Kishoreganj', divisionId: 'dhaka', aliases: ['কিশোরগঞ্জ', 'kishoreganj'] },

  // Chattogram Division (11)
  { id: 'chattogram', nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', divisionId: 'chattogram', aliases: ['চট্টগ্রাম', 'chattogram', 'chittagong'] },
  { id: 'coxsbazar', nameBn: 'কক্সবাজার', nameEn: "Cox's Bazar", divisionId: 'chattogram', aliases: ['কক্সবাজার', "cox's bazar", 'coxsbazar'] },
  { id: 'cumilla', nameBn: 'কুমিল্লা', nameEn: 'Cumilla', divisionId: 'chattogram', aliases: ['কুমিল্লা', 'cumilla', 'comilla'] },
  { id: 'feni', nameBn: 'ফেনী', nameEn: 'Feni', divisionId: 'chattogram', aliases: ['ফেনী', 'feni'] },
  { id: 'brahmanbaria', nameBn: 'ব্রাহ্মণবাড়িয়া', nameEn: 'Brahmanbaria', divisionId: 'chattogram', aliases: ['ব্রাহ্মণবাড়িয়া', 'ব্রাহ্মণবাড়িয়া', 'brahmanbaria'] },
  { id: 'noakhali', nameBn: 'নোয়াখালী', nameEn: 'Noakhali', divisionId: 'chattogram', aliases: ['নোয়াখালী', 'নোয়াখালী', 'noakhali'] },
  { id: 'lakshmipur', nameBn: 'লক্ষ্মীপুর', nameEn: 'Lakshmipur', divisionId: 'chattogram', aliases: ['লক্ষ্মীপুর', 'lakshmipur'] },
  { id: 'chandpur', nameBn: 'চাঁদপুর', nameEn: 'Chandpur', divisionId: 'chattogram', aliases: ['চাঁদপুর', 'chandpur'] },
  { id: 'rangamati', nameBn: 'রাঙ্গামাটি', nameEn: 'Rangamati', divisionId: 'chattogram', aliases: ['রাঙ্গামাটি', 'রাঙামাটি', 'rangamati'] },
  { id: 'khagrachhari', nameBn: 'খাগড়াছড়ি', nameEn: 'Khagrachhari', divisionId: 'chattogram', aliases: ['খাগড়াছড়ি', 'খাগড়াছড়ি', 'khagrachhari'] },
  { id: 'bandarban', nameBn: 'বান্দরবান', nameEn: 'Bandarban', divisionId: 'chattogram', aliases: ['বান্দরবান', 'bandarban'] },

  // Rajshahi Division (8)
  { id: 'rajshahi', nameBn: 'রাজশাহী', nameEn: 'Rajshahi', divisionId: 'rajshahi', aliases: ['রাজশাহী', 'rajshahi'] },
  { id: 'bogura', nameBn: 'বগুড়া', nameEn: 'Bogura', divisionId: 'rajshahi', aliases: ['বগুড়া', 'বগুড়া', 'bogura', 'bogra'] },
  { id: 'pabna', nameBn: 'পাবনা', nameEn: 'Pabna', divisionId: 'rajshahi', aliases: ['পাবনা', 'pabna'] },
  { id: 'sirajganj', nameBn: 'সিরাজগঞ্জ', nameEn: 'Sirajganj', divisionId: 'rajshahi', aliases: ['সিরাজগঞ্জ', 'sirajganj'] },
  { id: 'naogaon', nameBn: 'নওগাঁ', nameEn: 'Naogaon', divisionId: 'rajshahi', aliases: ['নওগাঁ', 'naogaon'] },
  { id: 'natore', nameBn: 'নাটোর', nameEn: 'Natore', divisionId: 'rajshahi', aliases: ['নাটোর', 'natore'] },
  { id: 'chapainawabganj', nameBn: 'চাঁপাইনবাবগঞ্জ', nameEn: 'Chapainawabganj', divisionId: 'rajshahi', aliases: ['চাঁপাইনবাবগঞ্জ', 'chapainawabganj'] },
  { id: 'joypurhat', nameBn: 'জয়পুরহাট', nameEn: 'Joypurhat', divisionId: 'rajshahi', aliases: ['জয়পুরহাট', 'জয়পুরহাট', 'joypurhat'] },

  // Khulna Division (10)
  { id: 'khulna', nameBn: 'খুলনা', nameEn: 'Khulna', divisionId: 'khulna', aliases: ['খুলনা', 'khulna'] },
  { id: 'jashore', nameBn: 'যশোর', nameEn: 'Jashore', divisionId: 'khulna', aliases: ['যশোর', 'jashore', 'jessore'] },
  { id: 'satkhira', nameBn: 'সাতক্ষীরা', nameEn: 'Satkhira', divisionId: 'khulna', aliases: ['সাতক্ষীরা', 'satkhira'] },
  { id: 'bagerhat', nameBn: 'বাগেরহাট', nameEn: 'Bagerhat', divisionId: 'khulna', aliases: ['বাগেরহাট', 'bagerhat'] },
  { id: 'kushtia', nameBn: 'কুষ্টিয়া', nameEn: 'Kushtia', divisionId: 'khulna', aliases: ['কুষ্টিয়া', 'কুষ্টিয়া', 'kushtia'] },
  { id: 'chuadanga', nameBn: 'চুয়াডাঙ্গা', nameEn: 'Chuadanga', divisionId: 'khulna', aliases: ['চুয়াডাঙ্গা', 'চুয়াডাঙ্গা', 'chuadanga'] },
  { id: 'jhenaidah', nameBn: 'ঝিনাইদহ', nameEn: 'Jhenaidah', divisionId: 'khulna', aliases: ['ঝিনাইদহ', 'jhenaidah'] },
  { id: 'magura', nameBn: 'মাগুরা', nameEn: 'Magura', divisionId: 'khulna', aliases: ['মাগুরা', 'magura'] },
  { id: 'meherpur', nameBn: 'মেহেরপুর', nameEn: 'Meherpur', divisionId: 'khulna', aliases: ['মেহেরপুর', 'meherpur'] },
  { id: 'narail', nameBn: 'নড়াইল', nameEn: 'Narail', divisionId: 'khulna', aliases: ['নড়াইল', 'নড়াইল', 'narail'] },

  // Sylhet Division (4)
  { id: 'sylhet', nameBn: 'সিলেট', nameEn: 'Sylhet', divisionId: 'sylhet', aliases: ['সিলেট', 'sylhet'] },
  { id: 'moulvibazar', nameBn: 'মৌলভীবাজার', nameEn: 'Moulvibazar', divisionId: 'sylhet', aliases: ['মৌলভীবাজার', 'moulvibazar'] },
  { id: 'habiganj', nameBn: 'হবিগঞ্জ', nameEn: 'Habiganj', divisionId: 'sylhet', aliases: ['হবিগঞ্জ', 'habiganj'] },
  { id: 'sunamganj', nameBn: 'সুনামগঞ্জ', nameEn: 'Sunamganj', divisionId: 'sylhet', aliases: ['সুনামগঞ্জ', 'sunamganj'] },

  // Barishal Division (6)
  { id: 'barishal', nameBn: 'বরিশাল', nameEn: 'Barishal', divisionId: 'barishal', aliases: ['বরিশাল', 'barishal', 'barisal'] },
  { id: 'patuakhali', nameBn: 'পটুয়াখালী', nameEn: 'Patuakhali', divisionId: 'barishal', aliases: ['পটুয়াখালী', 'পটুয়াখালী', 'patuakhali'] },
  { id: 'bhola', nameBn: 'ভোলা', nameEn: 'Bhola', divisionId: 'barishal', aliases: ['ভোলা', 'bhola'] },
  { id: 'pirojpur', nameBn: 'পিরোজপুর', nameEn: 'Pirojpur', divisionId: 'barishal', aliases: ['পিরোজপুর', 'pirojpur'] },
  { id: 'barguna', nameBn: 'বরগুনা', nameEn: 'Barguna', divisionId: 'barishal', aliases: ['বরগুনা', 'barguna'] },
  { id: 'jhalokati', nameBn: 'ঝালকাঠি', nameEn: 'Jhalokati', divisionId: 'barishal', aliases: ['ঝালকাঠি', 'jhalokati'] },

  // Rangpur Division (8)
  { id: 'rangpur', nameBn: 'রংপুর', nameEn: 'Rangpur', divisionId: 'rangpur', aliases: ['রংপুর', 'rangpur'] },
  { id: 'dinajpur', nameBn: 'দিনাজপুর', nameEn: 'Dinajpur', divisionId: 'rangpur', aliases: ['দিনাজপুর', 'dinajpur'] },
  { id: 'kurigram', nameBn: 'কুড়িগ্রাম', nameEn: 'Kurigram', divisionId: 'rangpur', aliases: ['কুড়িগ্রাম', 'কুড়িগ্রাম', 'kurigram'] },
  { id: 'gaibandha', nameBn: 'গাইবান্ধা', nameEn: 'Gaibandha', divisionId: 'rangpur', aliases: ['গাইবান্ধা', 'gaibandha'] },
  { id: 'nilphamari', nameBn: 'নীলফামারী', nameEn: 'Nilphamari', divisionId: 'rangpur', aliases: ['নীলফামারী', 'nilphamari'] },
  { id: 'lalmonirhat', nameBn: 'লালমনিরহাট', nameEn: 'Lalmonirhat', divisionId: 'rangpur', aliases: ['লালমনিরহাট', 'lalmonirhat'] },
  { id: 'thakurgaon', nameBn: 'ঠাকুরগাঁও', nameEn: 'Thakurgaon', divisionId: 'rangpur', aliases: ['ঠাকুরগাঁও', 'thakurgaon'] },
  { id: 'panchagarh', nameBn: 'পঞ্চগড়', nameEn: 'Panchagarh', divisionId: 'rangpur', aliases: ['পঞ্চগড়', 'পঞ্চগড়', 'panchagarh'] },

  // Mymensingh Division (4)
  { id: 'mymensingh', nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', divisionId: 'mymensingh', aliases: ['ময়মনসিংহ', 'ময়মনসিংহ', 'mymensingh'] },
  { id: 'jamalpur', nameBn: 'জামালপুর', nameEn: 'Jamalpur', divisionId: 'mymensingh', aliases: ['জামালপুর', 'jamalpur'] },
  { id: 'netrokona', nameBn: 'নেত্রকোণা', nameEn: 'Netrokona', divisionId: 'mymensingh', aliases: ['নেত্রকোণা', 'নেত্রকোনা', 'netrokona'] },
  { id: 'sherpur', nameBn: 'শেরপুর', nameEn: 'Sherpur', divisionId: 'mymensingh', aliases: ['শেরপুর', 'sherpur'] },
];

export const AD_PLACEMENTS = [
  { id: 'top_header_banner', name: 'Top Header Banner', size: '728x90 / Responsive', location: 'Header' },
  { id: 'homepage_hero_ad', name: 'Homepage Hero Advertisement', size: '970x250 / 320x100', location: 'Hero' },
  { id: 'between_news_cards', name: 'Between News Cards', size: '728x90 / Native', location: 'Feed' },
  { id: 'homepage_sidebar_ad', name: 'Homepage Sidebar Advertisement', size: '300x250', location: 'Sidebar' },
  { id: 'category_page_banner', name: 'Category Page Banner', size: '728x90', location: 'Category' },
  { id: 'between_related_news', name: 'Between Related News Sections', size: '728x90', location: 'Article' },
  { id: 'article_page_ad', name: 'News Article Page Advertisement', size: '300x250', location: 'Article' },
  { id: 'after_article_content', name: 'After Article Content', size: '728x90', location: 'Article' },
  { id: 'footer_advertisement', name: 'Footer Advertisement', size: '970x90', location: 'Footer' },
  { id: 'mobile_responsive_ad', name: 'Mobile Responsive Advertisement', size: '320x100', location: 'Mobile' },
] as const;

export const RBAC_ROLES = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full unrestricted control over platform, staff, AI engine, security, backups, and settings.',
    permissions: ['*'],
  },
  {
    id: 'admin',
    name: 'Admin',
    description: 'General platform management across news, publishers, website content, and operations.',
    permissions: [
      'news:read',
      'news:write',
      'news:approve',
      'publishers:read',
      'publishers:write',
      'categories:write',
      'about:write',
      'media:read',
      'media:write',
      'analytics:read',
      'ads:read',
      'settings:read',
      'health:read',
    ],
  },
  {
    id: 'chief_editor',
    name: 'Chief Editor',
    description: 'Lead newsroom editorial authority over breaking news, clusters, categories, and About/Editorial policy.',
    permissions: ['news:read', 'news:write', 'news:approve', 'categories:write', 'about:write', 'media:read', 'media:write', 'ai:assist'],
  },
  {
    id: 'news_editor',
    name: 'News Editor',
    description: 'Review, edit permitted summaries, categorize, and manage breaking status.',
    permissions: ['news:read', 'news:write', 'news:approve', 'media:read', 'ai:assist'],
  },
  {
    id: 'news_reviewer',
    name: 'News Reviewer',
    description: 'Verify claims, inspect multi-source conflicts, and approve editorial queue items.',
    permissions: ['news:read', 'news:approve', 'ai:assist'],
  },
  {
    id: 'publisher_manager',
    name: 'Publisher Manager',
    description: 'Onboard Bangladeshi & international publishers, verify priority sources, and manage logos.',
    permissions: ['publishers:read', 'publishers:write', 'news:read', 'media:read', 'media:write'],
  },
  {
    id: 'source_manager',
    name: 'Source Manager',
    description: 'Configure RSS/API feeds, licensing permissions, poll intervals, and ingestion health.',
    permissions: ['publishers:read', 'publishers:write', 'news:read', 'health:read'],
  },
  {
    id: 'marketing_manager',
    name: 'Marketing Manager',
    description: 'Manage promotional banners, UTM links, SEO campaigns, and growth analytics.',
    permissions: ['marketing:read', 'marketing:write', 'analytics:read', 'settings:read'],
  },
  {
    id: 'ad_manager',
    name: 'Advertisement Manager',
    description: 'Manage ad placements, direct advertisers, creative uploads, budgets, and revenue reports.',
    permissions: ['ads:read', 'ads:write', 'media:read', 'media:write', 'analytics:read'],
  },
  {
    id: 'analytics_manager',
    name: 'Analytics Manager',
    description: 'Inspect real-time visitor intelligence, division maps, daily reports, and export CSV reports.',
    permissions: ['analytics:read', 'analytics:export'],
  },
  {
    id: 'tech_admin',
    name: 'Technical Administrator',
    description: 'Monitor system health, RSS worker jobs, media storage, and feed diagnostics.',
    permissions: ['publishers:read', 'publishers:write', 'health:read', 'media:read', 'media:write', 'settings:read', 'analytics:read'],
  },
] as const;

export const PUBLISHER_TYPES = [
  { id: 'national_newspaper', nameBn: 'জাতীয় দৈনিক', nameEn: 'National Newspaper' },
  { id: 'online_portal', nameBn: 'অনলাইন নিউজ পোর্টাল', nameEn: 'Online News Portal' },
  { id: 'tv_portal', nameBn: 'টেলিভিশন নিউজ পোর্টাল', nameEn: 'TV Channel News Portal' },
  { id: 'digital_native', nameBn: 'ডিজিটাল-নেটিভ মিডিয়া', nameEn: 'Digital-Native News' },
  { id: 'regional_district', nameBn: 'আঞ্চলিক ও জেলা পত্রিকা', nameEn: 'Regional & District Newspaper' },
  { id: 'business_economy', nameBn: 'অর্থনীতি ও বাণিজ্য', nameEn: 'Business & Economy Portal' },
  { id: 'sports', nameBn: 'ক্রীড়া সংবাদ মাধ্যম', nameEn: 'Sports Platform' },
  { id: 'technology', nameBn: 'প্রযুক্তি সংবাদ', nameEn: 'Technology Publisher' },
  { id: 'entertainment', nameBn: 'বিনোদন ও লাইফস্টাইল', nameEn: 'Entertainment Publisher' },
  { id: 'english_portal', nameBn: 'ইংরেজি সংবাদমাধ্যম', nameEn: 'English-Language Portal' },
  { id: 'international', nameBn: 'আন্তর্জাতিক ও বাংলা সম্প্রচার', nameEn: 'International / Broadcaster' },
] as const;

