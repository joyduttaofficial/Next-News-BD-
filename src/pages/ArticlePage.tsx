import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  ExternalLink,
  History,
  Layers,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { AdSlotBanner } from '../components/AdSlotBanner';
import { ArticleCard } from '../components/ArticleCard';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import type { AdCampaignPublic, Article } from '../types/news';
import { navigateTo, trackAnalyticsEvent, trackLinkClick } from '../utils/clientApi';

interface ArticlePageProps {
  articleId: string;
  ads: AdCampaignPublic[];
}

interface ArticleDetailResponse {
  article: Article;
  clusterInfo: { id: string; topic_title_bn: string; conflict_summary: string | null } | null;
  clusterSources: Article[];
  related: Article[];
  versions: Array<{ id: number; previous_title: string; change_note: string; recorded_at: string }>;
}

export const ArticlePage: React.FC<ArticlePageProps> = ({ articleId, ads }) => {
  const { lang, t, num, formatTime } = useLanguage();
  const [detail, setDetail] = useState<ArticleDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/news/${encodeURIComponent(articleId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(t('প্রতিবেদনটি খুঁজে পাওয়া যায়নি', 'Article not found'));
        return res.json();
      })
      .then((json: ArticleDetailResponse) => {
        if (!active) return;
        setDetail(json);
        document.title = `${json.article.title} | NEXT NEWS BD`;
        void trackAnalyticsEvent({
          eventType: 'article_view',
          pagePath: `/article/${articleId}`,
          articleId: json.article.id,
          categoryId: json.article.category_id,
          publisherId: json.article.publisher_id,
          divisionId: json.article.division_id,
          districtId: json.article.district_id,
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : t('লোড করতে সমস্যা হয়েছে', 'Failed to load article'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [articleId, t]);

  useEffect(() => {
    const startMs = Date.now();
    let maxScroll = 0;

    const onScroll = () => {
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      if (docH > 0) {
        const pct = Math.min(100, Math.round((window.scrollY / docH) * 100));
        if (pct > maxScroll) maxScroll = pct;
        setScrollProgress(pct);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      const elapsedSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
      if (detail?.article) {
        void trackAnalyticsEvent({
          eventType: 'engagement',
          pagePath: `/article/${detail.article.id}`,
          articleId: detail.article.id,
          categoryId: detail.article.category_id,
          scrollDepth: maxScroll,
          durationSeconds: elapsedSec,
          keepalive: true,
        });
      }
    };
  }, [detail]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-3/4 animate-pulse" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">
          {error || t('সংবাদটি পাওয়া যায়নি', 'News article not found')}
        </h1>
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] rounded-md"
        >
          {t('প্রচ্ছদে ফিরে যান', 'Back to Home')}
        </button>
      </div>
    );
  }

  const { article, clusterInfo, clusterSources, related, versions } = detail;
  const catMeta = NEWS_CATEGORIES.find((c) => c.id === article.category_id);
  const catName = catMeta ? (lang === 'en' ? catMeta.nameEn : catMeta.nameBn) : article.category_id;
  const distMeta = BD_DISTRICTS.find((d) => d.id === article.district_id);
  const districtName = distMeta ? (lang === 'en' ? distMeta.nameEn : distMeta.nameBn) : undefined;

  const handleShare = async (channel: 'copy' | 'facebook' | 'x') => {
    const shareUrl = window.location.href;
    void trackAnalyticsEvent({
      eventType: 'article_share',
      pagePath: `/article/${article.id}`,
      articleId: article.id,
      categoryId: article.category_id,
    });
    if (channel === 'copy') {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // ignore clipboard denial
      }
    }
  };

  // Schema.org NewsArticle JSON-LD
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.title,
    datePublished: article.published_at,
    dateModified: article.updated_at,
    image: article.image_url ? [article.image_url] : undefined,
    author: {
      '@type': 'Organization',
      name: article.publisher_name,
    },
    publisher: {
      '@type': 'Organization',
      name: article.publisher_name,
      url: article.publisher_website || article.original_url,
    },
    mainEntityOfPage: window.location.href,
    isBasedOn: article.original_url,
    description: article.ai_summary || article.title,
  };

  return (
    <>
      {/* Reading Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed top-16 left-0 right-0 h-1 bg-slate-200 dark:bg-slate-800 z-30"
      >
        <div
          className="h-full bg-[#C8102E] transition-transform duration-150 origin-left"
          style={{ transform: `scaleX(${scrollProgress / 100})` }}
        />
      </div>

      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Article Column (8 cols) */}
          <article className="lg:col-span-8">
            <nav aria-label={t('ব্রেডক্রাম্ব', 'Breadcrumb')} className="text-xs text-slate-500 dark:text-slate-400 mb-3 flex flex-wrap items-center gap-2">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/');
                }}
                className="hover:text-[#C8102E]"
              >
                {t('প্রচ্ছদ', 'Home')}
              </a>
              <span>/</span>
              <a
                href={`/category/${article.category_id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(`/category/${article.category_id}`);
                }}
                className="hover:text-[#C8102E]"
              >
                {catName}
              </a>
              {districtName && (
                <>
                  <span>/</span>
                  <a
                    href={`/districts?district=${article.district_id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(`/districts?district=${article.district_id}`);
                    }}
                    className="hover:text-[#C8102E]"
                  >
                    {districtName}
                  </a>
                </>
              )}
            </nav>

            <h1 className="text-2xl md:text-4xl font-bold text-slate-900 dark:text-white leading-tight headline-balance mb-4">
              {article.title}
            </h1>

            {/* Attribution & Timestamp Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg mb-6">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <a
                    href={`/publishers/${article.publisher_slug || article.publisher_id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo(`/publishers/${article.publisher_slug || article.publisher_id}`);
                    }}
                    className="font-bold text-[#0B192C] dark:text-white hover:text-[#C8102E] transition-colors"
                  >
                    {t('মূল সূত্র:', 'Original Source:')} {article.publisher_name}
                  </a>
                  <span aria-hidden="true">·</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    {article.verification_status === 'multi_source'
                      ? t('একাধিক উৎসে যাচাইকৃত', 'Verified Across Multiple Sources')
                      : article.verification_status === 'editor_verified'
                        ? t('সম্পাদকীয়ভাবে যাচাইকৃত', 'Editorially Verified')
                        : t('মূল প্রকাশক উদ্ধৃত', 'Original Publisher Cited')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('প্রকাশ:', 'Published:')} {formatTime(article.published_at, 'full')}
                  </span>
                  {article.updated_at !== article.published_at && (
                    <span>
                      {t('হালনাগাদ:', 'Updated:')} {formatTime(article.updated_at, 'short')}
                    </span>
                  )}
                  <span>
                    {t('পড়ার সময়:', 'Read time:')} {num(article.reading_time_minutes)} {t('মিনিট', 'min')}
                  </span>
                </div>
              </div>

              <a
                href={article.original_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackLinkClick({
                    targetUrl: article.original_url,
                    articleId: article.id,
                    publisherId: article.publisher_id,
                    categoryId: article.category_id,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('মূল সংবাদ পড়ুন', 'Read Original Article')}</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            {article.image_url && !article.image_broken && !imgError && (
              <figure className="mb-6">
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 aspect-video">
                  <img
                    src={article.image_url}
                    alt={article.image_caption || article.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
                {(article.image_caption || article.image_credit) && (
                  <figcaption className="text-xs text-slate-500 dark:text-slate-400 mt-2 italic">
                    {t('ছবি:', 'Photo:')} {article.image_caption ? `${article.image_caption} · ` : ''}
                    {t('সূত্র:', 'Credit:')} {article.image_credit || article.publisher_name}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Clearly Labelled AI Summary Box (Never pretends to be original full text) */}
            <section
              aria-label={t('এআই-উৎপাদিত সারসংক্ষেপ', 'AI-Generated Summary')}
              className="p-5 md:p-6 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg mb-6"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold tracking-wide text-[#0B192C] dark:text-slate-200">
                  {t(
                    'এআই-উৎপাদিত সারসংক্ষেপ (AI Summary — মূল প্রতিবেদনের বিকল্প নয়)',
                    'AI-Generated Summary — Not a substitute for the original report'
                  )}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t('সূত্র:', 'Source:')} {article.publisher_name}
                </span>
              </div>
              <p className="text-base md:text-lg text-slate-800 dark:text-slate-200 leading-relaxed mb-4">
                {article.ai_summary}
              </p>

              {article.key_facts.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                    {t('গুরুত্বপূর্ণ তথ্য ও মূল পয়েন্ট:', 'Key Facts & Highlights:')}
                  </h2>
                  <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {article.key_facts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                </div>
              )}

              {article.entities.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 mr-2">
                    {t('সংশ্লিষ্ট বিষয় ও প্রতিষ্ঠান:', 'Related Entities & Topics:')}
                  </span>
                  {article.entities.join(' · ')}
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'কপিরাইট ও প্রকাশক স্বীকৃতি নীতিমালা অনুযায়ী সম্পূর্ণ প্রতিবেদন পড়তে মূল প্রকাশকের ওয়েবসাইট ভিজিট করুন।',
                    'Visit the original publisher website to read the complete full-length report.'
                  )}
                </p>
                <a
                  href={article.original_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackLinkClick({
                      targetUrl: article.original_url,
                      articleId: article.id,
                      publisherId: article.publisher_id,
                      categoryId: article.category_id,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors whitespace-nowrap"
                >
                  <span>
                    {t(`${article.publisher_name}-এ মূল সংবাদ পড়ুন`, `Read Full Story on ${article.publisher_name}`)}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </section>

            {/* Share Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-slate-200 dark:border-slate-800 mb-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>{t('প্রতিবেদন শেয়ার করুন:', 'Share Report:')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleShare('copy')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : null}
                  <span>{copied ? t('লিংক কপি হয়েছে', 'Link Copied') : t('লিংক কপি করুন', 'Copy Link')}</span>
                </button>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void handleShare('facebook');
                    trackLinkClick({
                      targetUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
                      articleId: article.id,
                    });
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                >
                  Facebook
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(article.title)}&url=${encodeURIComponent(window.location.href)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void handleShare('x');
                    trackLinkClick({
                      targetUrl: `https://twitter.com/intent/tweet?url=${encodeURIComponent(window.location.href)}`,
                      articleId: article.id,
                    });
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                >
                  X / Twitter
                </a>
              </div>
            </div>

            {/* Multi-Source Comparison & Conflicting Reports */}
            {clusterSources.length > 1 && (
              <section
                aria-label={t('অন্যান্য সংবাদমাধ্যমে একই ঘটনা', 'Coverage in Other Publishers')}
                className="mb-8 p-5 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Layers className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {t('অন্যান্য সংবাদমাধ্যমের প্রতিবেদন ও তথ্য তুলনা', 'Multi-Publisher Coverage & Comparison')}
                  </h2>
                </div>

                {clusterInfo?.conflict_summary && (
                  <div className="p-3.5 mb-4 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong className="block mb-0.5">{t('ভিন্নমত বা তথ্যের পার্থক্য:', 'Reporting Differences:')}</strong>
                      {clusterInfo.conflict_summary}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {clusterSources.map((src) => (
                    <div
                      key={src.id}
                      className="p-3 rounded-md border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mb-0.5">
                          <span className="font-bold text-slate-800 dark:text-slate-200">{src.publisher_name}</span> ·{' '}
                          {formatTime(src.published_at, 'short')}
                        </div>
                        <a
                          href={`/article/${src.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateTo(`/article/${src.id}`);
                          }}
                          className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[#C8102E]"
                        >
                          {src.title}
                        </a>
                      </div>
                      <a
                        href={src.original_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          trackLinkClick({
                            targetUrl: src.original_url,
                            articleId: src.id,
                            publisherId: src.publisher_id,
                            categoryId: src.category_id,
                          })
                        }
                        className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap shrink-0"
                      >
                        {t('মূল প্রতিবেদন →', 'Original Report →')}
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Version / Update Tracking Log */}
            {versions.length > 0 && (
              <section className="mb-8 p-4 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <History className="w-4 h-4" aria-hidden="true" />
                  <span>{t('প্রতিবেদন হালনাগাদ ইতিহাস', 'Article Update History')}</span>
                </div>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-400 tabular-nums">
                  {versions.map((v) => (
                    <li key={v.id}>
                      {formatTime(v.recorded_at, 'short')} — {v.change_note} ({t('পূর্ববর্তী শিরোনাম:', 'Previous headline:')} {v.previous_title})
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <AdSlotBanner placementId="after_article_content" ads={ads} />

            {/* Related Articles */}
            {related.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white pb-2 mb-4 border-b border-slate-200 dark:border-slate-800">
                  {t('সংশ্লিষ্ট আরও সংবাদ', 'Related Stories')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                  {related.slice(0, 4).map((rel) => (
                    <ArticleCard key={rel.id} article={rel} />
                  ))}
                </div>
                <AdSlotBanner placementId="between_related_news" ads={ads} />
              </section>
            )}
          </article>

          {/* Right Sidebar (4 cols) */}
          <aside className="lg:col-span-4 space-y-6">
            <AdSlotBanner placementId="article_page_ad" ads={ads} compact />

            <div className="p-5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('স্বচ্ছতা ও কপিরাইট তথ্য', 'Transparency & Copyright Notice')}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  'এই পাতায় প্রদর্শিত সারসংক্ষেপটি মূল প্রকাশকের অনুমতি/আরএসএস নীতিমালা মেনে তৈরি করা হয়েছে। কোনো ভুল তথ্য বা সংশোধনের প্রয়োজন হলে ',
                  'This summary is generated under authorized RSS/publisher attribution guidelines. For factual corrections or takedown requests, please '
                )}
                <a
                  href="/corrections"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/corrections');
                  }}
                  className="underline font-semibold text-[#C8102E]"
                >
                  {t('সংশোধন আবেদন করুন', 'submit a correction request')}
                </a>
                {t('।', '.')}
              </p>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
};
