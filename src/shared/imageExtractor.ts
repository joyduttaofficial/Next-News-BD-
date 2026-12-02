export type ImageSourceType =
  | 'rss_enclosure'
  | 'media_content'
  | 'media_thumbnail'
  | 'rss_html_img'
  | 'og_image'
  | 'none';

export interface ExtractedImageInfo {
  imageUrl: string | null;
  imageSourceType: ImageSourceType;
  imageCaption: string | null;
  imageCredit: string | null;
}

const INVALID_IMAGE_PATTERNS = [
  /1x1\.(gif|png|jpg)/i,
  /pixel\.(gif|png)/i,
  /spacer\.(gif|png)/i,
  /doubleclick\.net/i,
  /googlesyndication\.com/i,
  /google_news\.svg/i,
  /favicon\.(ico|png)/i,
  /ds-logo-share/i,
  /logo-share\.(jpg|jpeg|png|webp)/i,
  /default-share\.(jpg|jpeg|png|webp)/i,
  /\/ads?\//i,
  /stat\.php/i,
];

export function normalizeSafeImageUrl(rawUrl: string | null | undefined, baseUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim().replace(/&amp;/g, '&');
  if (!trimmed || trimmed.startsWith('data:')) return null;

  let resolved = trimmed;
  if (resolved.startsWith('//')) {
    resolved = `https:${resolved}`;
  } else if (resolved.startsWith('/') && baseUrl) {
    try {
      resolved = new URL(resolved, baseUrl).toString();
    } catch {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(resolved);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const full = parsed.toString();
  if (INVALID_IMAGE_PATTERNS.some((rx) => rx.test(full))) {
    return null;
  }

  return full;
}

function getAttr(tag: string, attrName: string): string | null {
  const rx = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(rx);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : null;
}

export interface RssItemLike {
  link?: string;
  enclosure?: { url?: string; type?: string };
  mediaContent?: Array<{ $?: { url?: string; medium?: string; type?: string }; 'media:credit'?: unknown; 'media:title'?: unknown }>;
  mediaThumbnail?: Array<{ $?: { url?: string } }>;
  contentEncoded?: string;
  content?: string;
  summary?: string;
  mediaDescription?: string;
}

/**
 * Extracts the best available original publisher image metadata directly from
 * a parsed RSS/Atom item without fabricating or cross-matching images.
 */
export function extractImageFromRssItem(item: RssItemLike, publisherNameBn: string): ExtractedImageInfo {
  const baseUrl = item.link;

  // 1. Standard RSS enclosure
  if (item.enclosure?.url) {
    const type = (item.enclosure.type || '').toLowerCase();
    if (!type || type.startsWith('image/')) {
      const url = normalizeSafeImageUrl(item.enclosure.url, baseUrl);
      if (url) {
        return {
          imageUrl: url,
          imageSourceType: 'rss_enclosure',
          imageCaption: null,
          imageCredit: publisherNameBn,
        };
      }
    }
  }

  // 2. Media RSS <media:content>
  if (Array.isArray(item.mediaContent)) {
    for (const mc of item.mediaContent) {
      const rawUrl = mc?.$?.url;
      const type = (mc?.$?.type || '').toLowerCase();
      const medium = (mc?.$?.medium || '').toLowerCase();
      if (medium && medium !== 'image' && type && !type.startsWith('image/')) continue;
      const url = normalizeSafeImageUrl(rawUrl, baseUrl);
      if (url) {
        const rawCredit = typeof mc?.['media:credit'] === 'string' ? mc['media:credit'].trim() : null;
        const rawCaption = typeof mc?.['media:title'] === 'string' ? mc['media:title'].trim() : null;
        return {
          imageUrl: url,
          imageSourceType: 'media_content',
          imageCaption: rawCaption || null,
          imageCredit: rawCredit || publisherNameBn,
        };
      }
    }
  }

  // 3. Media RSS <media:thumbnail>
  if (Array.isArray(item.mediaThumbnail)) {
    for (const mt of item.mediaThumbnail) {
      const url = normalizeSafeImageUrl(mt?.$?.url, baseUrl);
      if (url) {
        return {
          imageUrl: url,
          imageSourceType: 'media_thumbnail',
          imageCaption: null,
          imageCredit: publisherNameBn,
        };
      }
    }
  }

  // 4. Embedded <img> inside <content:encoded>, <description>, or <summary>
  const htmlCandidates = [item.contentEncoded, item.content, item.summary, item.mediaDescription].filter(
    (x): x is string => typeof x === 'string' && x.length > 0
  );

  for (const html of htmlCandidates) {
    const imgTags = html.match(/<img\b[^>]*>/gi) || [];
    for (const tag of imgTags) {
      const src = getAttr(tag, 'data-src') || getAttr(tag, 'src');
      const url = normalizeSafeImageUrl(src, baseUrl);
      if (url) {
        const alt = getAttr(tag, 'alt');
        return {
          imageUrl: url,
          imageSourceType: 'rss_html_img',
          imageCaption: alt && alt.length > 3 ? alt : null,
          imageCredit: publisherNameBn,
        };
      }
    }
  }

  return {
    imageUrl: null,
    imageSourceType: 'none',
    imageCaption: null,
    imageCredit: null,
  };
}

/**
 * Extracts Open Graph / Twitter image meta tags from public HTML `<head>`
 * when an authorized publisher allows OG preview fallback.
 */
export function extractOgImageFromHtml(
  html: string,
  articleUrl: string,
  publisherNameBn: string
): ExtractedImageInfo {
  if (!html) {
    return { imageUrl: null, imageSourceType: 'none', imageCaption: null, imageCredit: null };
  }

  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  const head = headMatch ? headMatch[1] : html.slice(0, 24000);
  const metaTags = head.match(/<meta\b[^>]*>/gi) || [];

  let foundImage: string | null = null;
  let foundAlt: string | null = null;

  for (const tag of metaTags) {
    const prop = (getAttr(tag, 'property') || getAttr(tag, 'name') || '').toLowerCase();
    const content = getAttr(tag, 'content');
    if (!content) continue;

    if (
      !foundImage &&
      (prop === 'og:image:secure_url' ||
        prop === 'og:image' ||
        prop === 'og:image:url' ||
        prop === 'twitter:image' ||
        prop === 'twitter:image:src')
    ) {
      const normalized = normalizeSafeImageUrl(content, articleUrl);
      if (normalized) foundImage = normalized;
    }

    if (!foundAlt && (prop === 'og:image:alt' || prop === 'twitter:image:alt')) {
      foundAlt = content.trim() || null;
    }
  }

  if (!foundImage) {
    return { imageUrl: null, imageSourceType: 'none', imageCaption: null, imageCredit: null };
  }

  return {
    imageUrl: foundImage,
    imageSourceType: 'og_image',
    imageCaption: foundAlt,
    imageCredit: publisherNameBn,
  };
}
