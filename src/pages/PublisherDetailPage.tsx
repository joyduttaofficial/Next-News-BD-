import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Newspaper, Search } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard';
import { useLanguage } from '../contexts/LanguageContext';
import { NEWS_CATEGORIES, PUBLISHER_TYPES } from '../shared/bangladeshData';
import type { Article, Publisher } from '../types/news';
import { navigateTo, trackLinkClick } from '../utils/clientApi';

interface PublisherDetailPageProps {
  slug: string;
}

export const PublisherDetailPage: React.FC<PublisherDetailPageProps> = ({ slug }) => {
  const { lang, t, num, formatTime } = useLanguage();
  const [publisher, setPublisher] = useState<Publisher | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const catLookup = useMemo(
    () => new Map(NEWS_CATEGORIES.map((c) => [c.id, lang === 'en' ? c.nameEn : c.nameBn])),
    [lang]
  );
  const typeLookup = useMemo(
    () => new Map<string, string>(PUBLISHER_TYPES.map((pt) => [pt.id, lang === 'en' ? pt.nameEn : pt.nameBn])),
    [lang]
  );

  const loadPublisher = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!append) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ page: String(targetPage), limit: '18' });
        if (category !== 'all') params.set('category', category);
        if (query.trim()) params.set('q', query.trim());

        const res = await fetch(`/api/publishers/${encodeURIComponent(slug)}?${params.toString()}`);
        if (!res.ok) {
          throw new Error(t('প্রকাশক পাওয়া যায়নি', 'Publisher not found'));
        }
        const json = (await res.json()) as {
          publisher: Publisher;
          articles: Article[];
          total: number;
          page: number;
          hasMore: boolean;
          categoryCounts: Record<string, number>;
        };
        setPublisher(json.publisher);
        setArticles((prev) => (append ? [...prev, ...json.articles] : json.articles));
        setTotal(json.total);
        setPage(json.page);
        setHasMore(json.hasMore);
        setCategoryCounts(json.categoryCounts || {});
        document.title = `${json.publisher.name_bn} (${json.publisher.name}) | NEXT NEWS BD`;
      } catch (err) {
        setError(err instanceof Error ? err.message : t('লোড করতে সমস্যা হয়েছে', 'Failed to load publisher'));
      } finally {
        setLoading(false);
      }
    },
    [slug, category, query, t]
  );

  useEffect(() => {
    void loadPublisher(1, false);
  }, [loadPublisher]);

  if (loading && !publisher) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-10 space-y-4">
        <div className="h-32 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  if (error || !publisher) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {error || t('প্রকাশক পাওয়া যায়নি', 'Publisher not found')}
        </h1>
        <button
          type="button"
          onClick={() => navigateTo('/sources')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] rounded-md"
        >
          {t('সংবাদ সূত্র ডিরেক্টরি দেখুন', 'View Publisher Directory')}
        </button>
      </main>
    );
  }

  const typeLabel = typeLookup.get(publisher.publisher_type || '') || t('সংবাদমাধ্যম', 'News Publisher');
  const showLogoImg = Boolean(publisher.logo_url && !logoFailed);
  const primaryPubName = lang === 'en' ? publisher.name : publisher.name_bn;
  const secondaryPubName = lang === 'en' ? publisher.name_bn : publisher.name;

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      {/* Publisher Masthead Card */}
      <section className="p-6 md:p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start sm:items-center gap-5">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center shrink-0 overflow-hidden p-2 shadow-2xs">
            {showLogoImg ? (
              <img
                src={publisher.logo_url!}
                alt={publisher.name}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center text-[#0B192C]">
                <Newspaper className="w-5 h-5 text-[#C8102E] mb-1" aria-hidden="true" />
                <span className="font-display font-extrabold text-sm">{publisher.logo_text}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#C8102E] dark:text-rose-400">{typeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{publisher.language === 'bn' ? t('বাংলা সংস্করণ', 'Bangla Edition') : t('ইংরেজি সংস্করণ', 'English Edition')}</span>
              <span aria-hidden="true">·</span>
              <span className={publisher.connection_health === 'healthy' ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                {publisher.connection_health === 'healthy' ? t('সচল ফিড', 'Healthy Feed') : publisher.connection_health}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              {primaryPubName} <span className="text-lg font-medium text-slate-500">({secondaryPubName})</span>
            </h1>

            {publisher.license_notes && (
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                {publisher.license_notes}
              </p>
            )}

            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums pt-0.5">
              {t('মোট সংগৃহীত সংবাদ:', 'Total Collected Articles:')}{' '}
              <strong className="text-slate-800 dark:text-slate-200">{num(total)}</strong>
              {t('টি', '')}
              {publisher.last_fetched_at && (
                <> · {t('সর্বশেষ সিঙ্ক:', 'Last Sync:')} {formatTime(publisher.last_fetched_at, 'short')}</>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href={publisher.website_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackLinkClick({
                targetUrl: publisher.website_url,
                publisherId: publisher.id,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md transition-colors whitespace-nowrap"
          >
            <span>{t('মূল ওয়েবসাইট ভিজিট করুন', 'Visit Official Website')}</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Search & Category Breakdown */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              category === 'all'
                ? 'bg-[#0B192C] text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t('সকল', 'All')} ({num(Object.values(categoryCounts).reduce((a, b) => a + b, 0))})
          </button>
          {Object.entries(categoryCounts).map(([cid, cnt]) => (
            <button
              key={cid}
              type="button"
              onClick={() => setCategory(cid)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                category === cid
                  ? 'bg-[#C8102E] text-white'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
              }`}
            >
              {catLookup.get(cid) || cid} ({num(cnt)})
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(`${publisher.name_bn}-এর সংবাদে খুঁজুন...`, `Search ${publisher.name} articles...`)}
            aria-label={t('প্রকাশকের সংবাদে খুঁজুন', 'Search publisher articles')}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>
      </div>

      {/* Articles Grid */}
      {articles.length === 0 ? (
        <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-slate-500">
          {t(
            'এই প্রকাশকের অধীনে নির্বাচিত ফিল্টারে এখনো কোনো প্রকাশিত সংবাদ নেই।',
            'No published articles found under this publisher with the selected filter.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles.map((art) => (
            <ArticleCard
              key={art.id}
              article={art}
              categoryLabel={catLookup.get(art.category_id)}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => void loadPublisher(page + 1, true)}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors"
          >
            {t('আরও সংবাদ দেখুন', 'Load More News')}
          </button>
        </div>
      )}
    </main>
  );
};
