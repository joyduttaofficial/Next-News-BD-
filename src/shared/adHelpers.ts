export type AdAnimationStyle = 'fade_slide' | 'ken_burns' | 'pulse_glow' | 'flip_cards';

export type AdDeviceTarget = 'all' | 'desktop' | 'tablet' | 'mobile';

export interface AdSizePreset {
  id: string;
  labelBn: string;
  labelEn: string;
  width: number;
  height: number;
  device: AdDeviceTarget;
}

export const AD_SIZE_PRESETS: AdSizePreset[] = [
  { id: '728x90', labelBn: '৭২৮×৯০ (ডেস্কটপ লিডারবোর্ড)', labelEn: '728×90 (Desktop Leaderboard)', width: 728, height: 90, device: 'desktop' },
  { id: '970x250', labelBn: '৯৭০×২৫০ (হিরো বিলবোর্ড)', labelEn: '970×250 (Hero Billboard)', width: 970, height: 250, device: 'desktop' },
  { id: '300x250', labelBn: '৩০০×২৫০ (সাইডবার / আর্টিকেল)', labelEn: '300×250 (Sidebar / Article)', width: 300, height: 250, device: 'all' },
  { id: '970x90', labelBn: '৯৭০×৯০ (ফুটার ওয়াইড)', labelEn: '970×90 (Footer Wide)', width: 970, height: 90, device: 'desktop' },
  { id: '320x100', labelBn: '৩২০×১০০ (মোবাইল ব্যানার)', labelEn: '320×100 (Mobile Banner)', width: 320, height: 100, device: 'mobile' },
  { id: '1200x628', labelBn: '১২০০×৬২৮ (নেটিভ স্পন্সরড)', labelEn: '1200×628 (Native Sponsored)', width: 1200, height: 628, device: 'all' },
];

export const AD_ANIMATION_OPTIONS: Array<{
  id: AdAnimationStyle;
  labelBn: string;
  labelEn: string;
}> = [
  { id: 'fade_slide', labelBn: 'স্মুথ স্লাইড ও ক্রসফেড', labelEn: 'Smooth Slide & Crossfade' },
  { id: 'ken_burns', labelBn: 'সিনেমাটিক জুম ও প্যান', labelEn: 'Cinematic Ken Burns Zoom' },
  { id: 'pulse_glow', labelBn: 'অ্যাকসেন্ট শিমার ও ফ্লোট', labelEn: 'Editorial Shimmer & Float' },
  { id: 'flip_cards', labelBn: 'ডাইনামিক কার্ড রিভিল', labelEn: 'Dynamic Card Reveal' },
];

export interface AdCreativeItem {
  id: string;
  url: string;
  sizePreset: string;
  width: number;
  height: number;
  device: AdDeviceTarget;
  alt?: string;
}

export const ALLOWED_AD_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const MAX_AD_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateAdImageUpload(input: {
  mimeType: string;
  byteLength: number;
  width?: number;
  height?: number;
}): { ok: true } | { ok: false; error: string } {
  const mime = String(input.mimeType || '').toLowerCase().trim();
  if (!ALLOWED_AD_IMAGE_MIMES.has(mime)) {
    return { ok: false, error: 'Only PNG, JPEG, WEBP, GIF, or AVIF images are allowed.' };
  }
  if (!Number.isFinite(input.byteLength) || input.byteLength <= 0) {
    return { ok: false, error: 'Image file is empty.' };
  }
  if (input.byteLength > MAX_AD_IMAGE_BYTES) {
    return { ok: false, error: 'Image exceeds 5 MB limit.' };
  }
  if (input.width !== undefined && (input.width < 16 || input.width > 6000)) {
    return { ok: false, error: 'Image width out of valid range.' };
  }
  if (input.height !== undefined && (input.height < 16 || input.height > 6000)) {
    return { ok: false, error: 'Image height out of valid range.' };
  }
  return { ok: true };
}

export function selectCreativesForViewport(
  creatives: AdCreativeItem[] | undefined | null,
  isMobile: boolean
): AdCreativeItem[] {
  if (!Array.isArray(creatives) || creatives.length === 0) return [];
  const clean = creatives.filter(
    (c) => c && typeof c.url === 'string' && (c.url.startsWith('/ad-uploads/') || c.url.startsWith('https://'))
  );
  if (clean.length === 0) return [];

  const targetDevice: AdDeviceTarget = isMobile ? 'mobile' : 'desktop';
  const exactOrAll = clean.filter((c) => c.device === targetDevice || c.device === 'all');
  if (exactOrAll.length > 0) return exactOrAll;
  return clean;
}

export function formatLiveHeaderDateTime(
  date: Date,
  lang: 'bn' | 'en'
): { dateLabel: string; timeLabel: string } {
  const locale = lang === 'en' ? 'en-US' : 'bn-BD';
  try {
    const dateLabel = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Dhaka',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);

    const timeLabel = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);

    return { dateLabel, timeLabel };
  } catch {
    return {
      dateLabel: date.toISOString().slice(0, 10),
      timeLabel: date.toISOString().slice(11, 19),
    };
  }
}
