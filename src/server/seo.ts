// Server-side SEO for NEXT NEWS BD.
//
// The app is a client-rendered React SPA, so without this every URL would
// return the same <head>. Here we render per-route <title>, description,
// canonical, Open Graph / Twitter tags and schema.org JSON-LD, plus a small
// crawlable HTML body (headlines with links) inside #root that React replaces
// on load. Also builds sitemap.xml, news-sitemap.xml, rss.xml and robots.txt.
import type { Request } from 'express';
import { BD_DISTRICTS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import { db } from './db';

export const SITE_NAME = 'NEXT NEWS BD';
export const SITE_NAME_BN = 'নেক্সট নিউজ বিডি';
const DEFAULT_SITE_URL = 'https://nextnews.moderninnovix.com';

const HOME_TITLE = 'NEXT NEWS BD | Bangladesh News, BD News, আজকের সর্বশেষ বাংলা খবর';
const HOME_DESCRIPTION =
  'NEXT NEWS BD (নেক্সট নিউজ বিডি) — বাংলাদেশের সর্বশেষ খবর এক জায়গায়। BD News, Bangladesh News ও Today News: জাতীয়, রাজনীতি, অর্থনীতি, খেলা, আন্তর্জাতিক ও ৬৪ জেলার আজকের সংবাদ, প্রতি মিনিটে হালনাগাদ।';
const HOME_KEYWORDS =
  'Next News BD, NextNewsBD, নেক্সট নিউজ বিডি, bd news, news, Bangladesh news, today news, bangla news, বাংলা খবর, আজকের খবর, সর্বশেষ সংবাদ, বাংলাদেশের খবর, breaking news Bangladesh';

export interface SeoData {
  title: string;
  description: string;
  canonical: string;
  type: 'website' | 'article';
  image: string;
  imageAlt: string;
  keywords?: string;
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  jsonLd: Record<string, unknown>[];
  bodyHtml: string;
  status: number;
}

interface ArticleRow {
  id: string;
  title: string;
  ai_summary: string | null;
  key_facts_json: string | null;
  publisher_name: string;
  original_url: string;
  image_url: string | null;
  image_broken: number;
  language: string;
  category_id: string;
  district_id: string | null;
  published_at: string;
  updated_at: string;
}

export function getSiteUrl(req: Request): string {
  // Only trust APP_URL when it is a plain http(s) origin. Anything else (a
  // pasted command, a value with spaces or credentials) is ignored so it can
  // never be echoed into public pages, sitemaps or robots.txt.
  const fromEnv = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) {
    try {
      const u = new URL(fromEnv);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password && !/\s/.test(fromEnv)) {
        return u.origin;
      }
    } catch {
      // fall through to the request host
    }
  }
  const host = req.get('host') || '';
  if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/.test(host)) {
    return host ? `${req.protocol}://${host}` : DEFAULT_SITE_URL;
  }
  // Always advertise https for the public site, even behind a proxy.
  return `https://${host.replace(/^www\./, '')}`;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const escapeXml = escapeHtml;

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function categoryName(id: string): string {
  return NEWS_CATEGORIES.find((c) => c.id === id)?.nameBn || 'সংবাদ';
}

function organizationLd(base: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsMediaOrganization',
    '@id': `${base}/#organization`,
    name: SITE_NAME,
    alternateName: [SITE_NAME_BN, 'Next News BD', 'NextNewsBD'],
    url: `${base}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${base}/logo-512.png`,
      width: 512,
      height: 512,
    },
    description: 'Bangladesh news aggregation platform: latest BD news, today news and 64-district coverage in Bangla.',
    areaServed: { '@type': 'Country', name: 'Bangladesh' },
    inLanguage: ['bn-BD', 'en'],
    publishingPrinciples: `${base}/editorial-policy`,
    correctionsPolicy: `${base}/corrections`,
    ...(process.env.SOCIAL_PROFILE_URLS
      ? {
          sameAs: process.env.SOCIAL_PROFILE_URLS.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }
      : {}),
  };
}

function websiteLd(base: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    name: SITE_NAME,
    alternateName: [SITE_NAME_BN, 'Next News BD'],
    url: `${base}/`,
    inLanguage: 'bn-BD',
    publisher: { '@id': `${base}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${base}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

function breadcrumbLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function latestArticles(limit: number, where = '', params: unknown[] = []): ArticleRow[] {
  return db
    .prepare(
      `SELECT id, title, ai_summary, key_facts_json, publisher_name, original_url, image_url, image_broken,
              language, category_id, district_id, published_at, updated_at
       FROM articles
       WHERE status = 'published' ${where}
       ORDER BY published_at DESC
       LIMIT ?`
    )
    .all(...params, limit) as ArticleRow[];
}

function headlineListHtml(base: string, articles: ArticleRow[]): string {
  if (!articles.length) return '';
  return `<ul>${articles
    .map(
      (a) =>
        `<li><a href="${base}/article/${escapeHtml(a.id)}">${escapeHtml(a.title)}</a> — <span>${escapeHtml(
          a.publisher_name
        )}</span> <time datetime="${escapeHtml(a.published_at)}">${escapeHtml(a.published_at.slice(0, 10))}</time></li>`
    )
    .join('')}</ul>`;
}

function navHtml(base: string): string {
  const cats = NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top')
    .map((c) => `<a href="${base}/category/${c.slug}">${escapeHtml(c.nameBn)}</a>`)
    .join(' | ');
  return `<nav><a href="${base}/">প্রচ্ছদ</a> | <a href="${base}/latest-news">সর্বশেষ সংবাদ</a> | <a href="${base}/districts">৬৪ জেলার সংবাদ</a> | ${cats}</nav>`;
}

function itemListLd(base: string, articles: ArticleRow[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: articles.slice(0, 20).map((a, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${base}/article/${a.id}`,
      name: a.title,
    })),
  };
}

function basePage(base: string, path: string): SeoData {
  return {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    canonical: `${base}${path === '/' ? '/' : path}`,
    type: 'website',
    image: `${base}/og-image.png`,
    imageAlt: 'NEXT NEWS BD — বাংলাদেশের সর্বশেষ খবর',
    jsonLd: [organizationLd(base), websiteLd(base)],
    bodyHtml: '',
    status: 200,
  };
}

const STATIC_PAGES: Record<string, { title: string; description: string; name: string }> = {
  '/latest-news': {
    name: 'সর্বশেষ সংবাদ',
    title: 'সর্বশেষ সংবাদ — Latest BD News Today | NEXT NEWS BD',
    description:
      'বাংলাদেশের আজকের সর্বশেষ সংবাদ লাইভ: শীর্ষ সংবাদমাধ্যমের ব্রেকিং নিউজ, রাজনীতি, অর্থনীতি, খেলা ও জেলার খবর প্রতি মিনিটে হালনাগাদ — NEXT NEWS BD।',
  },
  '/districts': {
    name: '৬৪ জেলার সংবাদ',
    title: '৬৪ জেলার সংবাদ — Bangladesh District News | NEXT NEWS BD',
    description: 'ঢাকা, চট্টগ্রাম, রাজশাহী, খুলনা, সিলেট, বরিশাল, রংপুর ও ময়মনসিংহ বিভাগের ৬৪ জেলার আজকের সর্বশেষ খবর এক জায়গায়।',
  },
  '/search': {
    name: 'সংবাদ খুঁজুন',
    title: 'সংবাদ খুঁজুন — Search Bangladesh News | NEXT NEWS BD',
    description: 'বাংলাদেশের শীর্ষ সংবাদমাধ্যমের খবর বিষয়, জেলা বা কীওয়ার্ড দিয়ে খুঁজুন।',
  },
  '/sources': {
    name: 'সংবাদ উৎস',
    title: 'সংবাদ উৎস ও প্রকাশক | NEXT NEWS BD',
    description: 'NEXT NEWS BD যে সব বাংলাদেশি ও আন্তর্জাতিক সংবাদমাধ্যম থেকে খবর সংগ্রহ করে তাদের তালিকা।',
  },
  '/about': {
    name: 'আমাদের সম্পর্কে',
    title: 'আমাদের সম্পর্কে — About NEXT NEWS BD',
    description: 'NEXT NEWS BD বাংলাদেশের সংবাদ সংকলন ও মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম। আমাদের লক্ষ্য, কাজের পদ্ধতি ও দল সম্পর্কে জানুন।',
  },
  '/editorial-policy': {
    name: 'সম্পাদকীয় নীতি',
    title: 'সম্পাদকীয় নীতি — Editorial Policy | NEXT NEWS BD',
    description: 'NEXT NEWS BD কীভাবে সংবাদ নির্বাচন, যাচাই, এআই সারসংক্ষেপ ও উৎস উল্লেখ করে।',
  },
  '/corrections': {
    name: 'সংশোধনী',
    title: 'সংশোধনী নীতি — Corrections | NEXT NEWS BD',
    description: 'NEXT NEWS BD-তে প্রকাশিত তথ্যের সংশোধন ও ভুল জানানোর নীতি।',
  },
  '/privacy': {
    name: 'গোপনীয়তা নীতি',
    title: 'গোপনীয়তা নীতি — Privacy Policy | NEXT NEWS BD',
    description: 'NEXT NEWS BD পাঠকের তথ্য কীভাবে সংগ্রহ ও সুরক্ষা করে।',
  },
  '/terms': {
    name: 'ব্যবহারের শর্তাবলি',
    title: 'ব্যবহারের শর্তাবলি — Terms | NEXT NEWS BD',
    description: 'NEXT NEWS BD ব্যবহারের শর্তাবলি।',
  },
  '/advertise': {
    name: 'বিজ্ঞাপন',
    title: 'বিজ্ঞাপন দিন — Advertise on NEXT NEWS BD',
    description: 'বাংলাদেশের পাঠকদের কাছে পৌঁছাতে NEXT NEWS BD-তে বিজ্ঞাপন দিন।',
  },
  '/contact': {
    name: 'যোগাযোগ',
    title: 'যোগাযোগ — Contact NEXT NEWS BD',
    description: 'NEXT NEWS BD-এর সাথে যোগাযোগ করুন।',
  },
};

export function buildSeoForPath(base: string, rawPath: string): SeoData {
  const path = rawPath.replace(/\/+$/, '') || '/';
  const seo = basePage(base, path);
  const homeCrumb = { name: 'প্রচ্ছদ', url: `${base}/` };

  if (path.startsWith('/admin')) {
    seo.title = `Admin | ${SITE_NAME}`;
    seo.noindex = true;
    seo.jsonLd = [];
    return seo;
  }

  if (path === '/') {
    const articles = latestArticles(40);
    seo.keywords = HOME_KEYWORDS;
    seo.jsonLd.push(itemListLd(base, articles));
    seo.bodyHtml = `<header><h1>NEXT NEWS BD — বাংলাদেশের সর্বশেষ খবর (Bangladesh News, BD News, Today News)</h1><p>${escapeHtml(
      HOME_DESCRIPTION
    )}</p>${navHtml(base)}</header><main><h2>আজকের সর্বশেষ সংবাদ</h2>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const articleMatch = path.match(/^\/article\/([^/]+)$/);
  if (articleMatch) {
    const id = decodeURIComponent(articleMatch[1]);
    const a = db
      .prepare(
        `SELECT id, title, ai_summary, key_facts_json, publisher_name, original_url, image_url, image_broken,
                language, category_id, district_id, published_at, updated_at
         FROM articles WHERE (id = ? OR slug = ?) AND status = 'published' LIMIT 1`
      )
      .get(id, id) as ArticleRow | undefined;
    if (!a) {
      seo.title = `সংবাদটি পাওয়া যায়নি | ${SITE_NAME}`;
      seo.noindex = true;
      seo.status = 404;
      seo.bodyHtml = `<h1>সংবাদটি পাওয়া যায়নি</h1>${navHtml(base)}`;
      return seo;
    }
    const summary = (a.ai_summary || '').trim();
    const cat = categoryName(a.category_id);
    const canonical = `${base}/article/${a.id}`;
    const image = a.image_url && !a.image_broken ? a.image_url : `${base}/og-image.png`;
    let facts: string[] = [];
    try {
      const parsed = JSON.parse(a.key_facts_json || '[]');
      if (Array.isArray(parsed)) facts = parsed.map(String).slice(0, 6);
    } catch {
      // ignore
    }
    seo.title = `${truncate(a.title, 80)} | ${SITE_NAME}`;
    seo.description = truncate(summary || `${a.title} — ${a.publisher_name}-এর খবর, ${cat}। NEXT NEWS BD-তে পড়ুন।`, 160);
    seo.canonical = canonical;
    seo.type = 'article';
    seo.image = image;
    seo.imageAlt = a.title;
    seo.publishedTime = a.published_at;
    seo.modifiedTime = a.updated_at || a.published_at;
    seo.section = cat;
    seo.jsonLd = [
      organizationLd(base),
      {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        '@id': `${canonical}#article`,
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        headline: truncate(a.title, 110),
        description: seo.description,
        image: [image],
        datePublished: a.published_at,
        dateModified: a.updated_at || a.published_at,
        inLanguage: a.language === 'en' ? 'en' : 'bn-BD',
        articleSection: cat,
        author: { '@type': 'Organization', name: a.publisher_name },
        publisher: { '@id': `${base}/#organization` },
        isBasedOn: a.original_url,
        isAccessibleForFree: true,
      },
      breadcrumbLd([
        homeCrumb,
        { name: cat, url: `${base}/category/${a.category_id}` },
        { name: truncate(a.title, 60), url: canonical },
      ]),
    ];
    const related = latestArticles(10, 'AND category_id = ? AND id != ?', [a.category_id, a.id]);
    seo.bodyHtml = `${navHtml(base)}<main><article><h1>${escapeHtml(a.title)}</h1><p><span>${escapeHtml(
      a.publisher_name
    )}</span> · <a href="${base}/category/${escapeHtml(a.category_id)}">${escapeHtml(cat)}</a> · <time datetime="${escapeHtml(
      a.published_at
    )}">${escapeHtml(a.published_at.slice(0, 16).replace('T', ' '))}</time></p>${
      summary ? `<p>${escapeHtml(summary)}</p>` : ''
    }${facts.length ? `<ul>${facts.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>` : ''}<p><a href="${escapeHtml(
      a.original_url
    )}" rel="noopener">মূল সংবাদ পড়ুন: ${escapeHtml(a.publisher_name)}</a></p></article><aside><h2>আরও ${escapeHtml(
      cat
    )} সংবাদ</h2>${headlineListHtml(base, related)}</aside></main>`;
    return seo;
  }

  const categoryMatch = path.match(/^\/category\/([^/]+)$/);
  if (categoryMatch) {
    const slug = decodeURIComponent(categoryMatch[1]);
    const cat = NEWS_CATEGORIES.find((c) => c.slug === slug || c.id === slug);
    if (!cat) {
      seo.noindex = true;
      seo.status = 404;
      seo.title = `বিভাগটি পাওয়া যায়নি | ${SITE_NAME}`;
      return seo;
    }
    const articles =
      cat.id === 'latest' || cat.id === 'top' ? latestArticles(40) : latestArticles(40, 'AND category_id = ?', [cat.id]);
    seo.title = `${cat.nameBn} — ${cat.nameEn} News Bangladesh | ${SITE_NAME}`;
    seo.description = truncate(
      `${cat.nameBn}-এর আজকের সর্বশেষ খবর: বাংলাদেশের শীর্ষ সংবাদমাধ্যম থেকে ${cat.nameEn} news, প্রতি মিনিটে হালনাগাদ — NEXT NEWS BD।`,
      160
    );
    seo.canonical = `${base}/category/${cat.slug}`;
    seo.jsonLd.push(
      breadcrumbLd([homeCrumb, { name: cat.nameBn, url: seo.canonical }]),
      itemListLd(base, articles)
    );
    seo.bodyHtml = `${navHtml(base)}<main><h1>${escapeHtml(cat.nameBn)} — ${escapeHtml(
      cat.nameEn
    )} News</h1>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const publisherMatch = path.match(/^\/publishers\/([^/]+)$/);
  if (publisherMatch) {
    const slug = decodeURIComponent(publisherMatch[1]);
    const pub = db
      .prepare('SELECT id, slug, name, name_bn, website_url FROM publishers WHERE slug = ? AND is_active = 1')
      .get(slug) as { id: string; slug: string; name: string; name_bn: string; website_url: string } | undefined;
    if (!pub) {
      seo.noindex = true;
      seo.status = 404;
      seo.title = `প্রকাশক পাওয়া যায়নি | ${SITE_NAME}`;
      return seo;
    }
    const articles = latestArticles(30, 'AND publisher_id = ?', [pub.id]);
    seo.title = `${pub.name_bn} (${pub.name}) সর্বশেষ খবর | ${SITE_NAME}`;
    seo.description = truncate(`${pub.name_bn} (${pub.name})-এর আজকের সর্বশেষ সংবাদ ও শিরোনাম এক জায়গায় — NEXT NEWS BD।`, 160);
    seo.canonical = `${base}/publishers/${pub.slug}`;
    seo.jsonLd.push(
      breadcrumbLd([homeCrumb, { name: 'সংবাদ উৎস', url: `${base}/sources` }, { name: pub.name_bn, url: seo.canonical }])
    );
    seo.bodyHtml = `${navHtml(base)}<main><h1>${escapeHtml(pub.name_bn)} (${escapeHtml(
      pub.name
    )}) — সর্বশেষ খবর</h1>${headlineListHtml(base, articles)}</main>`;
    return seo;
  }

  const staticPage = STATIC_PAGES[path];
  if (staticPage) {
    seo.title = staticPage.title;
    seo.description = staticPage.description;
    seo.jsonLd.push(breadcrumbLd([homeCrumb, { name: staticPage.name, url: seo.canonical }]));
    let list = '';
    if (path === '/latest-news') {
      list = headlineListHtml(base, latestArticles(50));
    } else if (path === '/districts') {
      list = headlineListHtml(base, latestArticles(40, 'AND district_id IS NOT NULL'));
      list += `<p>${BD_DISTRICTS.map((d) => escapeHtml(d.nameBn)).join(', ')}</p>`;
    }
    seo.bodyHtml = `${navHtml(base)}<main><h1>${escapeHtml(staticPage.name)}</h1><p>${escapeHtml(
      staticPage.description
    )}</p>${list}</main>`;
    return seo;
  }

  // Unknown route: the SPA shows its own not-found view.
  seo.title = `পৃষ্ঠাটি পাওয়া যায়নি | ${SITE_NAME}`;
  seo.noindex = true;
  seo.status = 404;
  seo.bodyHtml = `<h1>পৃষ্ঠাটি পাওয়া যায়নি</h1>${navHtml(base)}`;
  return seo;
}

export function renderHeadTags(seo: SeoData, base: string): string {
  const t = escapeHtml(seo.title);
  const d = escapeHtml(seo.description);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    seo.keywords ? `<meta name="keywords" content="${escapeHtml(seo.keywords)}" />` : '',
    `<meta name="robots" content="${
      seo.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    }" />`,
    seo.noindex ? '' : `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<link rel="alternate" hreflang="bn-BD" href="${escapeHtml(seo.canonical)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(seo.canonical)}" />`,
    `<link rel="alternate" type="application/rss+xml" title="NEXT NEWS BD — সর্বশেষ সংবাদ" href="${base}/rss.xml" />`,
    `<meta property="og:type" content="${seo.type}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="bn_BD" />`,
    `<meta property="og:locale:alternate" content="en_US" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(seo.image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(seo.imageAlt)}" />`,
    seo.publishedTime ? `<meta property="article:published_time" content="${escapeHtml(seo.publishedTime)}" />` : '',
    seo.modifiedTime ? `<meta property="article:modified_time" content="${escapeHtml(seo.modifiedTime)}" />` : '',
    seo.section ? `<meta property="article:section" content="${escapeHtml(seo.section)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${escapeHtml(seo.image)}" />`,
    process.env.GOOGLE_SITE_VERIFICATION
      ? `<meta name="google-site-verification" content="${escapeHtml(process.env.GOOGLE_SITE_VERIFICATION)}" />`
      : '',
    process.env.BING_SITE_VERIFICATION
      ? `<meta name="msvalidate.01" content="${escapeHtml(process.env.BING_SITE_VERIFICATION)}" />`
      : '',
    ...seo.jsonLd.map((ld) => `<script type="application/ld+json">${jsonForScript(ld)}</script>`),
  ];
  return tags.filter(Boolean).join('\n    ');
}

/** Replace the SEO placeholders in index.html with per-route tags and crawlable body. */
export function injectSeo(template: string, seo: SeoData, base: string): string {
  return template
    .replace(/<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/, renderHeadTags(seo, base))
    .replace('<div id="root"></div>', `<div id="root">${seo.bodyHtml}</div>`);
}

// ---------- Feeds & sitemaps ----------

export function robotsTxt(base: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/admin/',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    `Sitemap: ${base}/news-sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(base: string): string {
  const now = new Date().toISOString();
  const latest = (db.prepare("SELECT MAX(published_at) as m FROM articles WHERE status = 'published'").get() as {
    m: string | null;
  }).m || now;
  const entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> = [
    { loc: `${base}/`, lastmod: latest, changefreq: 'always', priority: '1.0' },
    { loc: `${base}/latest-news`, lastmod: latest, changefreq: 'always', priority: '0.9' },
    { loc: `${base}/districts`, lastmod: latest, changefreq: 'hourly', priority: '0.8' },
    ...NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top').map((c) => ({
      loc: `${base}/category/${c.slug}`,
      lastmod: latest,
      changefreq: 'hourly',
      priority: '0.8',
    })),
    ...['/sources', '/about', '/editorial-policy', '/corrections', '/privacy', '/terms', '/advertise', '/contact'].map(
      (p) => ({ loc: `${base}${p}`, changefreq: 'monthly', priority: '0.3' })
    ),
  ];
  const pubs = db.prepare('SELECT slug FROM publishers WHERE is_active = 1 AND slug IS NOT NULL').all() as Array<{
    slug: string;
  }>;
  for (const p of pubs) entries.push({ loc: `${base}/publishers/${p.slug}`, changefreq: 'hourly', priority: '0.5' });
  const articles = db
    .prepare(
      "SELECT id, published_at, updated_at FROM articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 5000"
    )
    .all() as Array<{ id: string; published_at: string; updated_at: string }>;
  for (const a of articles) {
    entries.push({ loc: `${base}/article/${a.id}`, lastmod: a.updated_at || a.published_at, priority: '0.6' });
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) =>
      `  <url><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : ''}${
        e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ''
      }${e.priority ? `<priority>${e.priority}</priority>` : ''}</url>`
  )
  .join('\n')}
</urlset>`;
}

/** Google News sitemap: only articles from the last 48 hours, max 1000. */
export function newsSitemapXml(base: string): string {
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const articles = db
    .prepare(
      `SELECT id, title, language, published_at FROM articles
       WHERE status = 'published' AND published_at >= ?
       ORDER BY published_at DESC LIMIT 1000`
    )
    .all(since) as Array<{ id: string; title: string; language: string; published_at: string }>;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${articles
  .map(
    (a) => `  <url>
    <loc>${escapeXml(`${base}/article/${a.id}`)}</loc>
    <news:news>
      <news:publication><news:name>${SITE_NAME}</news:name><news:language>${a.language === 'en' ? 'en' : 'bn'}</news:language></news:publication>
      <news:publication_date>${escapeXml(a.published_at)}</news:publication_date>
      <news:title>${escapeXml(a.title)}</news:title>
    </news:news>
  </url>`
  )
  .join('\n')}
</urlset>`;
}

export function rssXml(base: string): string {
  const articles = latestArticles(60);
  const now = new Date().toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>NEXT NEWS BD — বাংলাদেশের সর্বশেষ খবর</title>
  <link>${base}/</link>
  <atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml" />
  <description>${escapeXml(HOME_DESCRIPTION)}</description>
  <language>bn-BD</language>
  <lastBuildDate>${now}</lastBuildDate>
  <image><url>${base}/logo-512.png</url><title>NEXT NEWS BD</title><link>${base}/</link></image>
${articles
  .map(
    (a) => `  <item>
    <title>${escapeXml(a.title)}</title>
    <link>${base}/article/${escapeXml(a.id)}</link>
    <guid isPermaLink="true">${base}/article/${escapeXml(a.id)}</guid>
    <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>
    <category>${escapeXml(categoryName(a.category_id))}</category>
    <source url="${escapeXml(a.original_url)}">${escapeXml(a.publisher_name)}</source>
    ${a.ai_summary ? `<description>${escapeXml(truncate(a.ai_summary, 400))}</description>` : ''}
  </item>`
  )
  .join('\n')}
</channel>
</rss>`;
}
