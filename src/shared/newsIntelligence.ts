import { BD_DISTRICTS, BD_DIVISIONS } from './bangladeshData';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliNumerals(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

/**
 * Normalizes Bengali & English text so readers can locate articles despite
 * common spelling variations (য/জ, শ/ষ/স, ণ/ন, ঈ/ই, ঊ/উ, য়/য়, ড়/ড়).
 */
export function normalizeBengaliSearchText(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u09AF\u09BC/g, '\u09DF') // য় -> য়
    .replace(/\u09A1\u09BC/g, '\u09DC') // ড + ় -> ড়
    .replace(/\u09A2\u09BC/g, '\u09DD') // ঢ + ় -> ঢ়
    .replace(/[\u09AF]/g, 'জ') // য -> জ
    .replace(/[শষ]/g, 'স')
    .replace(/[ণ]/g, 'ন')
    .replace(/[ঈ]/g, 'ই')
    .replace(/[ী]/g, 'ি')
    .replace(/[ঊ]/g, 'উ')
    .replace(/[ূ]/g, 'ু')
    .replace(/[ঋ]/g, 'রি')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreSearchMatch(
  query: string,
  fields: { title: string; summary?: string | null; publisher?: string | null; category?: string | null; district?: string | null }
): number {
  const normQ = normalizeBengaliSearchText(query);
  if (!normQ) return 0;

  const tokens = normQ.split(' ').filter((t) => t.length > 0);
  if (tokens.length === 0) return 0;

  const normTitle = normalizeBengaliSearchText(fields.title || '');
  const normSummary = normalizeBengaliSearchText(fields.summary || '');
  const normMeta = normalizeBengaliSearchText(
    `${fields.publisher || ''} ${fields.category || ''} ${fields.district || ''}`
  );

  let score = 0;
  if (normTitle.includes(normQ)) score += 100;
  if (normSummary.includes(normQ)) score += 45;
  if (normMeta.includes(normQ)) score += 30;

  let matchedTokens = 0;
  for (const token of tokens) {
    let hit = false;
    if (normTitle.includes(token)) {
      score += 25;
      hit = true;
    }
    if (normSummary.includes(token)) {
      score += 10;
      hit = true;
    }
    if (normMeta.includes(token)) {
      score += 12;
      hit = true;
    }
    if (hit) matchedTokens++;
  }

  // Boost when all query tokens match
  if (matchedTokens === tokens.length) {
    score += 35;
  }

  return score;
}

/**
 * Computes headline similarity (0..1) using word Jaccard + character trigram overlap
 * to group duplicate or same-event coverage across multiple Bangladeshi publishers.
 */
export function computeHeadlineSimilarity(a: string, b: string): number {
  const normA = normalizeBengaliSearchText(a);
  const normB = normalizeBengaliSearchText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const wordsA = new Set(normA.split(' ').filter((w) => w.length > 1));
  const wordsB = new Set(normB.split(' ').filter((w) => w.length > 1));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let wordIntersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) wordIntersection++;
  }
  const wordUnion = new Set([...wordsA, ...wordsB]).size;
  const wordJaccard = wordIntersection / wordUnion;

  const trigrams = (s: string) => {
    const clean = s.replace(/\s+/g, '');
    const set = new Set<string>();
    for (let i = 0; i <= clean.length - 3; i++) {
      set.add(clean.slice(i, i + 3));
    }
    return set;
  };
  const triA = trigrams(normA);
  const triB = trigrams(normB);
  let triInter = 0;
  for (const t of triA) {
    if (triB.has(t)) triInter++;
  }
  const triUnion = new Set([...triA, ...triB]).size || 1;
  const triJaccard = triInter / triUnion;

  return Number((wordJaccard * 0.6 + triJaccard * 0.4).toFixed(3));
}

const SENSITIVE_PATTERNS: Array<{ reason: string; patterns: RegExp[] }> = [
  {
    reason: 'নির্বাচন বা রাজনৈতিক সংবেদনশীলতা (Election / Sensitive Political Claim)',
    patterns: [/নির্বাচন/i, /ভোট/i, /election/i, /ballot/i, /সংঘর্ষ/i, /হরতাল/i, /অবরোধ/i],
  },
  {
    reason: 'সাম্প্রদায়িক বা ধর্মীয় সংবেদনশীলতা (Communal Sensitivity)',
    patterns: [/সাম্প্রদায়িক/i, /মন্দির/i, /মসজিদ/i, /গির্জা/i, /communal/i],
  },
  {
    reason: 'অপরাধ, মৃত্যু বা গুরুতর অভিযোগ (Crime Allegation / Fatality)',
    patterns: [/হত্যা/i, /নিহত/i, /মৃত্যু/i, /গ্রেপ্তার/i, /ধর্ষণ/i, /মামলা/i, /killed/i, /murder/i, /arrested/i],
  },
  {
    reason: 'জনস্বাস্থ্য বা জাতীয় জরুরি অবস্থা (Public Health / National Emergency)',
    patterns: [/ডেঙ্গু/i, /মহামারি/i, /জরুরি অবস্থা/i, /বন্যা/i, /ঘূর্ণিঝড়/i, /cyclone/i, /outbreak/i, /emergency/i],
  },
];

/**
 * Determines whether an incoming story must go through human editorial review
 * before publication instead of auto-publishing.
 */
export function evaluateEditorialGate(input: {
  title: string;
  summary?: string;
  categoryId?: string;
  isBreaking?: boolean;
}): { requiresHumanReview: boolean; reasons: string[] } {
  const combined = `${input.title} ${input.summary || ''}`;
  const reasons: string[] = [];

  if (input.isBreaking) {
    reasons.push('ব্রেকিং নিউজের জন্য সম্পাদকীয় অনুমোদন প্রয়োজন (Breaking News Rule)');
  }
  if (input.categoryId === 'crime') {
    reasons.push('অপরাধ ও নিরাপত্তা ক্যাটাগরির জন্য অতিরিক্ত যাচাই প্রয়োজন (Crime Policy)');
  }

  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.patterns.some((rx) => rx.test(combined))) {
      reasons.push(rule.reason);
    }
  }

  return {
    requiresHumanReview: reasons.length > 0,
    reasons,
  };
}

/**
 * Strictly establishes district and division only if explicitly mentioned in the
 * verified headline or content. Never guesses a district without textual evidence.
 */
export function detectExplicitDistrict(text: string): {
  districtId: string | null;
  districtNameBn: string | null;
  divisionId: string | null;
  divisionNameBn: string | null;
} {
  const lower = text.normalize('NFC').toLowerCase();
  for (const district of BD_DISTRICTS) {
    for (const alias of district.aliases) {
      const normAlias = alias.normalize('NFC').toLowerCase();
      // For ASCII aliases require word boundary; for Bengali check whitespace/punctuation boundary
      const isAscii = /^[\x00-\x7F]+$/.test(normAlias);
      if (isAscii) {
        const rx = new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (rx.test(lower)) {
          const div = BD_DIVISIONS.find((d) => d.id === district.divisionId);
          return {
            districtId: district.id,
            districtNameBn: district.nameBn,
            divisionId: district.divisionId,
            divisionNameBn: div?.nameBn ?? null,
          };
        }
      } else {
        if (lower.includes(normAlias)) {
          const div = BD_DIVISIONS.find((d) => d.id === district.divisionId);
          return {
            districtId: district.id,
            districtNameBn: district.nameBn,
            divisionId: district.divisionId,
            divisionNameBn: div?.nameBn ?? null,
          };
        }
      }
    }
  }
  return { districtId: null, districtNameBn: null, divisionId: null, divisionNameBn: null };
}

export function formatBangladeshTime(isoDate: string | Date, mode: 'full' | 'time' | 'short' = 'full'): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(date.getTime())) return '';

  try {
    if (mode === 'time') {
      return new Intl.DateTimeFormat('bn-BD', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    if (mode === 'short') {
      return new Intl.DateTimeFormat('bn-BD', {
        timeZone: 'Asia/Dhaka',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date) + ' (BST)';
  } catch {
    return date.toISOString();
  }
}

export function classifyArticleFreshness(
  publishedAtIso: string,
  updatedAtIso?: string | null,
  nowMs: number = Date.now()
): 'fresh' | 'updated' | 'archive' {
  const pubMs = new Date(publishedAtIso).getTime();
  const updMs = updatedAtIso ? new Date(updatedAtIso).getTime() : pubMs;
  if (Number.isNaN(pubMs)) return 'archive';

  const ageHours = (nowMs - pubMs) / (1000 * 60 * 60);
  if (updMs - pubMs > 15 * 60 * 1000 && (nowMs - updMs) / (1000 * 60 * 60) <= 24) {
    return 'updated';
  }
  if (ageHours <= 24) {
    return 'fresh';
  }
  return 'archive';
}
