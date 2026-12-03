export interface SubtopicDef {
  id: string;
  categoryId: 'technology' | 'education';
  nameBn: string;
  nameEn: string;
}

export const TECH_SUBTOPICS: SubtopicDef[] = [
  { id: 'ai', categoryId: 'technology', nameBn: 'এআই ও মেশিন লার্নিং', nameEn: 'AI & Machine Learning' },
  { id: 'science_research', categoryId: 'technology', nameBn: 'বিজ্ঞান ও গবেষণা', nameEn: 'Science & Research' },
  { id: 'cybersecurity', categoryId: 'technology', nameBn: 'সাইবার নিরাপত্তা', nameEn: 'Cybersecurity' },
  { id: 'software_innovation', categoryId: 'technology', nameBn: 'সফটওয়্যার ও উদ্ভাবন', nameEn: 'Software & Innovation' },
  { id: 'startups_ict', categoryId: 'technology', nameBn: 'স্টার্টআপ ও আইসিটি', nameEn: 'Startups & ICT' },
];

export const EDUCATION_SUBTOPICS: SubtopicDef[] = [
  { id: 'intl_education', categoryId: 'education', nameBn: 'আন্তর্জাতিক শিক্ষা', nameEn: 'International Education' },
  { id: 'global_universities', categoryId: 'education', nameBn: 'বিশ্ববিদ্যালয় সংবাদ', nameEn: 'Global Universities' },
  { id: 'scholarships', categoryId: 'education', nameBn: 'স্কলারশিপ ও উচ্চশিক্ষা', nameEn: 'Scholarships & Study Abroad' },
  { id: 'education_research', categoryId: 'education', nameBn: 'শিক্ষা ও গবেষণা', nameEn: 'Education Research' },
  { id: 'scientific_discoveries', categoryId: 'education', nameBn: 'বৈজ্ঞানিক আবিষ্কার', nameEn: 'Scientific Discoveries' },
  { id: 'national_exams', categoryId: 'education', nameBn: 'ভর্তি ও পরীক্ষা', nameEn: 'Exams & Campus' },
];

export const ALL_SUBTOPICS: SubtopicDef[] = [...TECH_SUBTOPICS, ...EDUCATION_SUBTOPICS];

export function getDhakaDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isAdWithinSchedule(
  startDate?: string | null,
  endDate?: string | null,
  currentDateDhaka: string = getDhakaDateString()
): boolean {
  const start = (startDate || '').trim();
  const end = (endDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && currentDateDhaka < start) {
    return false;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && currentDateDhaka > end) {
    return false;
  }
  return true;
}

export function inferTechEduSubtopic(
  categoryId: string,
  title: string,
  summary: string = '',
  url: string = ''
): string | null {
  const hay = `${title} ${summary} ${url}`.toLowerCase();

  if (categoryId === 'technology') {
    if (/কৃত্রিম বুদ্ধিমত্তা|মেশিন লার্নিং|\b(ai|artificial intelligence|llm|openai|gemini|chatgpt|machine learning|neural|deepmind)\b/i.test(hay)) {
      return 'ai';
    }
    if (/সাইবার|হ্যাকিং|ম্যালওয়্যার|তথ্য সুরক্ষা|ডেটা ফাঁস|\b(cyber|cybersecurity|ransomware|malware|phishing|breach|security flaw|encryption)\b/i.test(hay)) {
      return 'cybersecurity';
    }
    if (/বিজ্ঞান|গবেষণা|মহাকাশ|নাসা|কোয়ান্টাম|\b(science|research|space|nasa|quantum|physics|biotech|discovery)\b/i.test(hay)) {
      return 'science_research';
    }
    if (/সফটওয়্যার|অ্যাপ|ক্লাউড|প্রোগ্রামিং|উদ্ভাবন|রোবটিক্স|\b(software|developer|cloud|coding|robotics|innovation|open source|chip|semiconductor)\b/i.test(hay)) {
      return 'software_innovation';
    }
    return 'startups_ict';
  }

  if (categoryId === 'education') {
    if (/স্কলারশিপ|বৃত্তি|বিদেশে পড়াশোনা|\b(scholarship|study abroad|chevening|fulbright|erasmus)\b/i.test(hay)) {
      return 'scholarships';
    }
    if (/অক্সফোর্ড|হার্ভার্ড|ক্যামব্রিজ|এমআইটি|বিদেশি বিশ্ববিদ্যালয়|\b(harvard|oxford|cambridge|stanford|mit|qs ranking|times higher education|ivy league|global universit)\b/i.test(hay)) {
      return 'global_universities';
    }
    if (/ফেলোশিপ|\b(fellowship|grant)\b/i.test(hay)) {
      return 'scholarships';
    }
    if (/আবিষ্কার|মহাকাশ|নাসা|বিজ্ঞানী|জীবাশ্ম|জিনোম|\b(discover|discovery|scientists|breakthrough|astronomy|genome|laboratory)\b/i.test(hay)) {
      return 'scientific_discoveries';
    }
    if (/গবেষণা|থিসিস|পিএইচডি|জার্ণাল|জার্নাল|\b(research|phd|journal|academic study|findings)\b/i.test(hay)) {
      return 'education_research';
    }
    if (/আন্তর্জাতিক শিক্ষা|ইউনেস্কো|বিদেশ|\b(international education|unesco|oecd|global education|overseas)\b/i.test(hay)) {
      return 'intl_education';
    }
    return 'national_exams';
  }

  return null;
}

export interface HealthCheckInput {
  dbOk: boolean;
  dbLatencyMs: number;
  storageWritable: boolean;
  activePublishers: number;
  failedPublishers: number;
  recent5xxCount: number;
  rssWorkerStale: boolean;
}

export function computeSystemHealthStatus(input: HealthCheckInput): {
  status: 'healthy' | 'degraded' | 'critical';
  warnings: string[];
} {
  const warnings: string[] = [];

  if (!input.dbOk) {
    warnings.push('Database connection check failed.');
  }
  if (!input.storageWritable) {
    warnings.push('Backup or media storage path is not writable.');
  }
  if (input.dbLatencyMs > 250) {
    warnings.push(`Elevated database response latency (${input.dbLatencyMs}ms).`);
  }
  if (input.activePublishers > 0 && input.failedPublishers >= Math.ceil(input.activePublishers * 0.5)) {
    warnings.push(`${input.failedPublishers} of ${input.activePublishers} active publisher feeds are failing.`);
  } else if (input.failedPublishers > 0) {
    warnings.push(`${input.failedPublishers} publisher feed(s) reported degraded/reauth state.`);
  }
  if (input.recent5xxCount > 0) {
    warnings.push(`${input.recent5xxCount} HTTP 5xx server error(s) recorded since boot.`);
  }
  if (input.rssWorkerStale) {
    warnings.push('Background RSS worker has not completed a scheduled sync recently.');
  }

  if (!input.dbOk || !input.storageWritable || input.recent5xxCount >= 10) {
    return { status: 'critical', warnings };
  }
  if (warnings.length > 0) {
    return { status: 'degraded', warnings };
  }
  return { status: 'healthy', warnings };
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface HomepageSectionConfig {
  id: string;
  labelEn: string;
  labelBn: string;
  enabled: boolean;
}

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionConfig[] = [
  { id: 'logo_slider', labelEn: 'Connected Publishers Strip', labelBn: 'সংযুক্ত সংবাদমাধ্যম স্লাইডার', enabled: true },
  { id: 'hero', labelEn: 'Lead Story & Featured Grid', labelBn: 'প্রধান সংবাদ ও শীর্ষ খবর', enabled: true },
  { id: 'breaking_ticker', labelEn: 'Breaking News Ticker', labelBn: 'ব্রেকিং নিউজ টিকার', enabled: true },
  { id: 'live_search', labelEn: 'AI Live News Grounding Search', labelBn: 'এআই লাইভ সংবাদ অনুসন্ধান', enabled: true },
  { id: 'multi_source', labelEn: 'Multi-Source Story Clusters', labelBn: 'বহুমুখী উৎস যাচাই ক্লাস্টার', enabled: true },
  { id: 'category_sections', labelEn: 'Category & Tech/Education Spotlights', labelBn: 'ক্যাটাগরি ও প্রযুক্তি-শিক্ষা বিভাগ', enabled: true },
  { id: 'more_publishers', labelEn: 'Expanded Publisher Directory Strip', labelBn: 'আরও প্রকাশক ডিরেক্টরি', enabled: true },
  { id: 'coverage_stats', labelEn: 'Live Coverage Metrics Banner', labelBn: 'লাইভ কভারেজ পরিসংখ্যান', enabled: true },
  { id: 'quick_actions', labelEn: 'Latest News & 64 Districts Action Bar', labelBn: 'সর্বশেষ ও ৬৪ জেলা কুইক অ্যাকশন', enabled: true },
];

export function parseHomepageSections(rawJson?: string | null): HomepageSectionConfig[] {
  const defaultMap = new Map(DEFAULT_HOMEPAGE_SECTIONS.map((s) => [s.id, s]));
  if (!rawJson) return DEFAULT_HOMEPAGE_SECTIONS;
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return DEFAULT_HOMEPAGE_SECTIONS;
    const seen = new Set<string>();
    const out: HomepageSectionConfig[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const id = String((item as Record<string, unknown>).id || '');
      const base = defaultMap.get(id);
      if (!base || seen.has(id)) continue;
      seen.add(id);
      out.push({
        ...base,
        enabled: (item as Record<string, unknown>).enabled !== false,
      });
    }
    for (const base of DEFAULT_HOMEPAGE_SECTIONS) {
      if (!seen.has(base.id)) out.push(base);
    }
    return out;
  } catch {
    return DEFAULT_HOMEPAGE_SECTIONS;
  }
}

export function sanitizeHexColor(input: string | undefined | null, fallback: string): string {
  const val = (input || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

export function getPortraitCropClass(cropPosition?: string | null): string {
  switch ((cropPosition || '').trim()) {
    case '50% 0%':
      return 'object-top';
    case '50% 50%':
      return 'object-center';
    case '50% 80%':
      return 'object-[50%_80%]';
    case '25% 25%':
      return 'object-[25%_25%]';
    case '75% 25%':
      return 'object-[75%_25%]';
    case '50% 20%':
    default:
      return 'object-[50%_20%]';
  }
}

export function resolveBengaliFontStack(preset?: string | null): string {
  switch ((preset || '').trim()) {
    case 'noto':
      return "'Noto Sans Bengali', 'Hind Siliguri', system-ui, -apple-system, sans-serif";
    case 'system':
      return "system-ui, -apple-system, 'Noto Sans Bengali', sans-serif";
    case 'hind':
    default:
      return "'Hind Siliguri', 'Noto Sans Bengali', system-ui, -apple-system, sans-serif";
  }
}

export function resolveEnglishFontStack(preset?: string | null): string {
  switch ((preset || '').trim()) {
    case 'inter':
      return "Inter, 'Plus Jakarta Sans', 'Hind Siliguri', sans-serif";
    case 'serif':
      return "Georgia, 'Times New Roman', serif";
    case 'jakarta':
    default:
      return "'Plus Jakarta Sans', 'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
  }
}

